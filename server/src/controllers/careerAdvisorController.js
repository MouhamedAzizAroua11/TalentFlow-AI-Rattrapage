/**
 * ====================================================
 * AI Career Advisor (Module 2) - Controller
 * server/src/controllers/careerAdvisorController.js
 *
 * Analyse le profil d'un candidat DÉJÀ EN BASE (accès RECRUITER/ADMIN uniquement),
 * identifie les compétences manquantes, recommande des parcours, un plan
 * d'apprentissage et des certifications, et sélectionne des offres RÉELLES
 * issues de la base TalentFlow (jamais inventées).
 * N'affecte AUCUN endpoint IA existant.
 * ====================================================
 */
const prisma = require('../utils/prisma');
const { anonymizeCandidate } = require('../ai/anonymize');
const { executeClaudeCompletion } = require('../ai/claudeClient');
const careerAdvisorPromptV1 = require('../ai/prompts/careerAdvisorPrompt.v1');
const {
  careerAdvisorResponseSchema,
  analyzeRequestSchema,
  savePlanRequestSchema,
} = require('../ai/careerAdvisorSchema');

const CAREER_MAX_TOKENS = 4000;

const sendValidationError = (res, error) =>
  res.status(400).json({
    code: 'VALIDATION_ERROR',
    message: 'Invalid request payload.',
    details: error.issues ? error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) : [error.message],
  });

const canAccessPlan = (plan, user) => user.role === 'ADMIN' || plan.createdById === user.id;

/** Normalise une liste de compétences (string CSV ou JSON). */
const toSkillList = (raw) => {
  if (!raw) return [];
  let value = raw;
  if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      value = JSON.parse(raw);
    } catch (_) {
      value = raw;
    }
  }
  if (Array.isArray(value)) return value.map((s) => String(s).trim()).filter(Boolean);
  return String(value).split(',').map((s) => s.trim()).filter(Boolean);
};

/**
 * Résout les offres recommandées par l'IA vers de VRAIES offres de la base.
 * Toute offre non présente en base est écartée (garantie anti-invention).
 * En l'absence de correspondance, un repli déterministe par recouvrement de
 * compétences est utilisé.
 */
const resolveMatchingJobs = (aiRecommended, dbJobs, candidateSkills) => {
  const matches = [];
  const seen = new Set();

  const findJob = (title) => {
    const t = String(title || '').trim().toLowerCase();
    return (
      dbJobs.find((j) => j.title.toLowerCase() === t) ||
      dbJobs.find((j) => j.title.toLowerCase().includes(t) || t.includes(j.title.toLowerCase()))
    );
  };

  (aiRecommended || []).forEach((rec) => {
    const job = findJob(rec.jobTitle);
    if (job && !seen.has(job.id)) {
      seen.add(job.id);
      matches.push({
        id: job.id,
        title: job.title,
        department: job.department,
        location: job.location,
        requiredSkills: job.requiredSkills,
        reason: rec.reason,
      });
    }
  });

  if (matches.length === 0 && dbJobs.length > 0) {
    const candLower = candidateSkills.map((s) => s.toLowerCase());
    const scored = dbJobs
      .map((job) => {
        const req = toSkillList(job.requiredSkills);
        const overlap = req.filter((r) => candLower.some((c) => c.includes(r.toLowerCase()) || r.toLowerCase().includes(c)));
        return { job, overlap, req };
      })
      .sort((a, b) => b.overlap.length - a.overlap.length)
      .slice(0, 3);

    scored.forEach(({ job, overlap, req }) => {
      matches.push({
        id: job.id,
        title: job.title,
        department: job.department,
        location: job.location,
        requiredSkills: job.requiredSkills,
        reason:
          overlap.length > 0
            ? `Matches ${overlap.length} of your declared skills (${overlap.slice(0, 3).join(', ')}).`
            : `Open position whose requirements (${req.slice(0, 3).join(', ') || 'general'}) are adjacent to your profile.`,
      });
    });
  }

  return matches;
};

/**
 * POST /api/ai/career-advisor/analyze
 * Analyse la carrière d'un candidat existant (non persisté).
 */
const analyzeCareer = async (req, res, next) => {
  try {
    const parsed = analyzeRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendValidationError(res, parsed.error);
    const { candidateId, targetRole } = parsed.data;

    const candidate = await prisma.candidate.findUnique({ where: { id: candidateId } });
    if (!candidate) {
      return res.status(404).json({
        code: 'CANDIDATE_NOT_FOUND',
        message: `Candidate with ID '${candidateId}' was not found.`,
      });
    }

    // Rule R1: anonymisation obligatoire avant tout envoi à l'IA
    const { anonymized, auditLog } = anonymizeCandidate(candidate);

    // Offres RÉELLES de la base (jamais inventées)
    const jobs = await prisma.job.findMany({
      where: { status: 'OPEN' },
      select: { id: true, title: true, department: true, location: true, requiredSkills: true },
      orderBy: { createdAt: 'desc' },
    });

    const userPrompt = careerAdvisorPromptV1.buildUserPrompt(anonymized, jobs, { targetRole });

    const result = await executeClaudeCompletion({
      systemPrompt: careerAdvisorPromptV1.systemPrompt,
      userPrompt,
      outputSchema: careerAdvisorResponseSchema,
      featureName: 'career_advice',
      maxTokens: CAREER_MAX_TOKENS,
    });

    const matchingJobs = resolveMatchingJobs(result.recommendedJobs, jobs, toSkillList(candidate.skills));

    res.status(200).json({
      feature: 'career_advice',
      candidate: { id: candidate.id, name: candidate.name },
      promptVersion: careerAdvisorPromptV1.version,
      jobsConsidered: jobs.length,
      data: result,
      matchingJobs,
      anonymizationAudit: auditLog,
      anonymizedDataSent: anonymized,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/ai/career-advisor/plans
 * Sauvegarde un plan de carrière.
 */
const savePlan = async (req, res, next) => {
  try {
    const parsed = savePlanRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendValidationError(res, parsed.error);
    const body = parsed.data;

    const candidate = await prisma.candidate.findUnique({ where: { id: body.candidateId } });
    if (!candidate) {
      return res.status(404).json({
        code: 'CANDIDATE_NOT_FOUND',
        message: `Candidate with ID '${body.candidateId}' was not found.`,
      });
    }

    const plan = await prisma.careerPlan.create({
      data: {
        candidateId: candidate.id,
        candidateName: candidate.name,
        targetRole: body.targetRole || null,
        summary: body.summary,
        strengths: JSON.stringify(body.strengths || []),
        missingSkills: JSON.stringify(body.missingSkills || []),
        recommendedPaths: JSON.stringify(body.recommendedPaths || []),
        learningPlan: JSON.stringify(body.learningPlan || []),
        certifications: JSON.stringify(body.certifications || []),
        recommendedJobs: JSON.stringify(body.matchingJobs || []),
        createdById: req.user.id,
      },
    });

    res.status(201).json({ message: 'Career plan saved successfully', data: plan });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/ai/career-advisor/plans
 * Liste les plans sauvegardés (propriétaire, ou tous pour un admin).
 */
const listPlans = async (req, res, next) => {
  try {
    const where = req.user.role === 'ADMIN' ? {} : { createdById: req.user.id };
    const plans = await prisma.careerPlan.findMany({ where, orderBy: { createdAt: 'desc' } });
    res.status(200).json({ data: plans });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/ai/career-advisor/plans/:id
 * Récupère un plan sauvegardé.
 */
const getPlan = async (req, res, next) => {
  try {
    const plan = await prisma.careerPlan.findUnique({ where: { id: req.params.id } });
    if (!plan) {
      return res.status(404).json({ code: 'PLAN_NOT_FOUND', message: 'Career plan not found.' });
    }
    if (!canAccessPlan(plan, req.user)) {
      return res.status(403).json({ code: 'FORBIDDEN', message: 'You cannot access this career plan.' });
    }
    res.status(200).json({ data: plan });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/ai/career-advisor/plans/:id
 * Supprime un plan sauvegardé.
 */
const deletePlan = async (req, res, next) => {
  try {
    const plan = await prisma.careerPlan.findUnique({ where: { id: req.params.id } });
    if (!plan) {
      return res.status(404).json({ code: 'PLAN_NOT_FOUND', message: 'Career plan not found.' });
    }
    if (!canAccessPlan(plan, req.user)) {
      return res.status(403).json({ code: 'FORBIDDEN', message: 'You cannot delete this career plan.' });
    }
    await prisma.careerPlan.delete({ where: { id: plan.id } });
    res.status(200).json({ message: 'Career plan deleted successfully', id: plan.id });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  analyzeCareer,
  savePlan,
  listPlans,
  getPlan,
  deletePlan,
};
