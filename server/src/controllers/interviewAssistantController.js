/**
 * ====================================================
 * AI Interview Assistant (Module 1) - Controller
 * server/src/controllers/interviewAssistantController.js
 *
 * Génère, édite, régénère et persiste des questions d'entretien par OFFR E
 * d'emploi (4 catégories, difficulté, réponse suggérée, critères, compétence).
 * N'affecte AUCUN endpoint IA existant.
 * ====================================================
 */
const prisma = require('../utils/prisma');
const { executeClaudeCompletion } = require('../ai/claudeClient');
const interviewAssistantPromptV1 = require('../ai/prompts/interviewAssistantPrompt.v1');
const {
  interviewAssistantResponseSchema,
  generateQuestionsRequestSchema,
  saveSessionRequestSchema,
  updateQuestionRequestSchema,
  CATEGORIES,
  DIFFICULTIES,
} = require('../ai/interviewAssistantSchema');

// Nombre de tokens généreux : les questions enrichies (réponse + critères) sont verbeuses.
const INTERVIEW_MAX_TOKENS = 4000;

/** Vérifie si l'utilisateur peut accéder à la session (propriétaire ou admin). */
const canAccessSession = (session, user) =>
  user.role === 'ADMIN' || session.createdById === user.id;

/** Construit le contexte d'offre pour le prompt (relit la base, sinon repli sur l'instantané). */
const buildJobContext = async (jobId, jobTitleFallback = '') => {
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (job) {
    return {
      title: job.title,
      department: job.department || 'General',
      location: job.location || 'Remote',
      description: job.description || '',
      requiredSkills: job.requiredSkills || '',
    };
  }
  // L'offre a été supprimée : on génère à partir de l'instantané conservé.
  return {
    title: jobTitleFallback || 'Selected position',
    department: 'General',
    location: 'Remote',
    description: '',
    requiredSkills: '',
  };
};

/** Répond à une erreur de validation Zod par un 400 standardisé. */
const sendValidationError = (res, error) =>
  res.status(400).json({
    code: 'VALIDATION_ERROR',
    message: 'Invalid request payload.',
    details: error.issues ? error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) : [error.message],
  });

/**
 * POST /api/ai/interview-assistant/generate
 * Génère des questions pour une offre (NON persistées).
 */
const generateQuestions = async (req, res, next) => {
  try {
    const parsed = generateQuestionsRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendValidationError(res, parsed.error);
    const { jobId, numQuestions, categories, difficulty, experienceLevel } = parsed.data;

    const job = await prisma.job.findUnique({ where: { id: jobId } });
    if (!job) {
      return res.status(404).json({
        code: 'JOB_NOT_FOUND',
        message: `Job offer with ID '${jobId}' was not found.`,
      });
    }

    const userPrompt = interviewAssistantPromptV1.buildUserPrompt(job, {
      numQuestions,
      categories: categories || CATEGORIES,
      difficulty: difficulty || 'Mixed',
      experienceLevel: experienceLevel || 'Not specified',
    });

    const result = await executeClaudeCompletion({
      systemPrompt: interviewAssistantPromptV1.systemPrompt,
      userPrompt,
      outputSchema: interviewAssistantResponseSchema,
      featureName: 'interview_assistant_questions',
      maxTokens: INTERVIEW_MAX_TOKENS,
    });

    res.status(200).json({
      feature: 'interview_assistant_questions',
      job: { id: job.id, title: job.title },
      promptVersion: interviewAssistantPromptV1.version,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/ai/interview-assistant/sessions
 * Sauvegarde une session d'entretien avec ses questions.
 */
const saveSession = async (req, res, next) => {
  try {
    const parsed = saveSessionRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendValidationError(res, parsed.error);
    const { jobId, title, questions } = parsed.data;

    const job = await prisma.job.findUnique({ where: { id: jobId } });
    if (!job) {
      return res.status(404).json({
        code: 'JOB_NOT_FOUND',
        message: `Job offer with ID '${jobId}' was not found.`,
      });
    }

    const session = await prisma.interviewSession.create({
      data: {
        title: title || `Interview - ${job.title}`,
        jobId: job.id,
        jobTitle: job.title,
        createdById: req.user.id,
        questions: { create: questions },
      },
      include: { questions: { orderBy: { createdAt: 'asc' } } },
    });

    res.status(201).json({
      message: 'Interview session saved successfully',
      data: session,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/ai/interview-assistant/sessions
 * Liste les sessions sauvegardées (propriétaire, ou toutes pour un admin).
 */
const listSessions = async (req, res, next) => {
  try {
    const where = req.user.role === 'ADMIN' ? {} : { createdById: req.user.id };

    const sessions = await prisma.interviewSession.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { questions: true } } },
    });

    res.status(200).json({ data: sessions });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/ai/interview-assistant/sessions/:id
 * Récupère une session et ses questions.
 */
const getSession = async (req, res, next) => {
  try {
    const session = await prisma.interviewSession.findUnique({
      where: { id: req.params.id },
      include: { questions: { orderBy: { createdAt: 'asc' } } },
    });

    if (!session) {
      return res.status(404).json({ code: 'SESSION_NOT_FOUND', message: 'Interview session not found.' });
    }
    if (!canAccessSession(session, req.user)) {
      return res.status(403).json({ code: 'FORBIDDEN', message: 'You cannot access this interview session.' });
    }

    res.status(200).json({ data: session });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/ai/interview-assistant/sessions/:id/questions
 * Génère des questions supplémentaires et les ajoute à la session.
 */
const generateMoreQuestions = async (req, res, next) => {
  try {
    const session = await prisma.interviewSession.findUnique({
      where: { id: req.params.id },
      include: { questions: true },
    });
    if (!session) {
      return res.status(404).json({ code: 'SESSION_NOT_FOUND', message: 'Interview session not found.' });
    }
    if (!canAccessSession(session, req.user)) {
      return res.status(403).json({ code: 'FORBIDDEN', message: 'You cannot modify this interview session.' });
    }

    const numQuestions = Math.min(10, Math.max(1, parseInt(req.body?.numQuestions, 10) || 4));
    const job = await buildJobContext(session.jobId, session.jobTitle);
    const userPrompt = interviewAssistantPromptV1.buildUserPrompt(job, {
      numQuestions,
      categories: CATEGORIES,
      difficulty: 'Mixed',
      excludeQuestions: session.questions.map((q) => q.question),
    });

    const result = await executeClaudeCompletion({
      systemPrompt: interviewAssistantPromptV1.systemPrompt,
      userPrompt,
      outputSchema: interviewAssistantResponseSchema,
      featureName: 'interview_assistant_questions',
      maxTokens: INTERVIEW_MAX_TOKENS,
    });

    await prisma.interviewSession.update({
      where: { id: session.id },
      data: { questions: { create: result.questions } },
    });

    const updated = await prisma.interviewSession.findUnique({
      where: { id: session.id },
      include: { questions: { orderBy: { createdAt: 'asc' } } },
    });

    res.status(201).json({ message: 'Additional questions generated', data: updated });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/ai/interview-assistant/sessions/:id/questions/:questionId
 * Édite une question.
 */
const updateQuestion = async (req, res, next) => {
  try {
    const session = await prisma.interviewSession.findUnique({ where: { id: req.params.id } });
    if (!session) {
      return res.status(404).json({ code: 'SESSION_NOT_FOUND', message: 'Interview session not found.' });
    }
    if (!canAccessSession(session, req.user)) {
      return res.status(403).json({ code: 'FORBIDDEN', message: 'You cannot modify this interview session.' });
    }

    const parsed = updateQuestionRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendValidationError(res, parsed.error);

    const question = await prisma.interviewQuestion.findUnique({ where: { id: req.params.questionId } });
    if (!question || question.sessionId !== session.id) {
      return res.status(404).json({ code: 'QUESTION_NOT_FOUND', message: 'Question not found in this session.' });
    }

    const updated = await prisma.interviewQuestion.update({
      where: { id: question.id },
      data: parsed.data,
    });

    res.status(200).json({ message: 'Question updated successfully', data: updated });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/ai/interview-assistant/sessions/:id/questions/:questionId/regenerate
 * Régénère une question individuelle.
 */
const regenerateQuestion = async (req, res, next) => {
  try {
    const session = await prisma.interviewSession.findUnique({
      where: { id: req.params.id },
      include: { questions: true },
    });
    if (!session) {
      return res.status(404).json({ code: 'SESSION_NOT_FOUND', message: 'Interview session not found.' });
    }
    if (!canAccessSession(session, req.user)) {
      return res.status(403).json({ code: 'FORBIDDEN', message: 'You cannot modify this interview session.' });
    }

    const question = session.questions.find((q) => q.id === req.params.questionId);
    if (!question) {
      return res.status(404).json({ code: 'QUESTION_NOT_FOUND', message: 'Question not found in this session.' });
    }

    const job = await buildJobContext(session.jobId, session.jobTitle);
    const userPrompt = interviewAssistantPromptV1.buildUserPrompt(job, {
      numQuestions: 1,
      categories: [question.category],
      difficulty: question.difficulty,
      excludeQuestions: session.questions.filter((q) => q.id !== question.id).map((q) => q.question),
    });

    const result = await executeClaudeCompletion({
      systemPrompt: interviewAssistantPromptV1.systemPrompt,
      userPrompt,
      outputSchema: interviewAssistantResponseSchema,
      featureName: 'interview_assistant_questions',
      maxTokens: INTERVIEW_MAX_TOKENS,
    });

    const regenerated = result.questions[0];
    const updated = await prisma.interviewQuestion.update({
      where: { id: question.id },
      data: {
        question: regenerated.question,
        category: regenerated.category,
        difficulty: regenerated.difficulty,
        suggestedAnswer: regenerated.suggestedAnswer,
        evaluationCriteria: regenerated.evaluationCriteria,
        relatedSkill: regenerated.relatedSkill,
      },
    });

    res.status(200).json({ message: 'Question regenerated successfully', data: updated });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/ai/interview-assistant/sessions/:id/questions/:questionId
 * Supprime une question.
 */
const deleteQuestion = async (req, res, next) => {
  try {
    const session = await prisma.interviewSession.findUnique({ where: { id: req.params.id } });
    if (!session) {
      return res.status(404).json({ code: 'SESSION_NOT_FOUND', message: 'Interview session not found.' });
    }
    if (!canAccessSession(session, req.user)) {
      return res.status(403).json({ code: 'FORBIDDEN', message: 'You cannot modify this interview session.' });
    }

    const question = await prisma.interviewQuestion.findUnique({ where: { id: req.params.questionId } });
    if (!question || question.sessionId !== session.id) {
      return res.status(404).json({ code: 'QUESTION_NOT_FOUND', message: 'Question not found in this session.' });
    }

    await prisma.interviewQuestion.delete({ where: { id: question.id } });

    res.status(200).json({ message: 'Question deleted successfully', id: question.id });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/ai/interview-assistant/sessions/:id
 * Supprime une session (et ses questions en cascade).
 */
const deleteSession = async (req, res, next) => {
  try {
    const session = await prisma.interviewSession.findUnique({ where: { id: req.params.id } });
    if (!session) {
      return res.status(404).json({ code: 'SESSION_NOT_FOUND', message: 'Interview session not found.' });
    }
    if (!canAccessSession(session, req.user)) {
      return res.status(403).json({ code: 'FORBIDDEN', message: 'You cannot delete this interview session.' });
    }

    await prisma.interviewSession.delete({ where: { id: session.id } });

    res.status(200).json({ message: 'Interview session deleted successfully', id: session.id });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  generateQuestions,
  saveSession,
  listSessions,
  getSession,
  generateMoreQuestions,
  updateQuestion,
  regenerateQuestion,
  deleteQuestion,
  deleteSession,
};
