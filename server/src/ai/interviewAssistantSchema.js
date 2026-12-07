/**
 * ====================================================
 * Rule R2: Zod Output Validation - AI Interview Assistant (Module 1)
 * server/src/ai/interviewAssistantSchema.js
 *
 * Valide strictement la sortie JSON du modèle et normalise les
 * catégories / difficultés vers des valeurs canoniques.
 * ====================================================
 */
const { z } = require('zod');

const CATEGORIES = ['Technical', 'Behavioral', 'Situational', 'HR'];
const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];

/** Normalise une catégorie libre vers l'une des 4 catégories imposées. */
const normalizeCategory = (val) => {
  const v = String(val || '').toLowerCase();
  if (v.includes('tech') || v.includes('code') || v.includes('architect')) return 'Technical';
  if (v.includes('behav') || v.includes('leader') || v.includes('team') || v.includes('cultur')) return 'Behavioral';
  if (v.includes('situat') || v.includes('scenario') || v.includes('hypoth')) return 'Situational';
  if (v.includes('hr') || v.includes('human') || v.includes('motiv') || v.includes('salary')) return 'HR';
  return 'Technical';
};

/** Normalise une difficulté libre vers Easy / Medium / Hard. */
const normalizeDifficulty = (val) => {
  const v = String(val || '').toLowerCase();
  if (v.includes('hard') || v.includes('diffic') || v.includes('senior') || v.includes('expert')) return 'Hard';
  if (v.includes('medium') || v.includes('inter') || v.includes('mid')) return 'Medium';
  return 'Easy';
};

// Une question enrichie du module Interview Assistant
const interviewAssistantQuestionSchema = z.object({
  question: z.string().trim().min(10, 'question too short'),
  category: z.string().trim().min(2).transform(normalizeCategory),
  difficulty: z.string().trim().min(1).transform(normalizeDifficulty),
  suggestedAnswer: z.string().trim().min(10, 'suggestedAnswer too short'),
  evaluationCriteria: z.string().trim().min(5, 'evaluationCriteria too short'),
  relatedSkill: z.string().trim().min(1),
});

// Réponse IA de génération de questions
const interviewAssistantResponseSchema = z.object({
  questions: z.array(interviewAssistantQuestionSchema).min(1).max(20),
});

// Corps de requête de génération
const generateQuestionsRequestSchema = z.object({
  jobId: z.string().min(1),
  numQuestions: z.number().int().min(1).max(20).optional().default(8),
  categories: z.array(z.enum(CATEGORIES)).min(1).optional(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard', 'Mixed']).optional(),
  experienceLevel: z.string().trim().max(80).optional(),
});

// Corps de sauvegarde d'une session
const saveSessionRequestSchema = z.object({
  jobId: z.string().min(1),
  title: z.string().trim().min(2).max(150).optional(),
  questions: z.array(interviewAssistantQuestionSchema).min(1).max(20),
});

// Corps de mise à jour d'une question (édition partielle)
const updateQuestionRequestSchema = z
  .object({
    question: z.string().trim().min(10).optional(),
    category: z.string().trim().min(2).transform(normalizeCategory).optional(),
    difficulty: z.string().trim().min(1).transform(normalizeDifficulty).optional(),
    suggestedAnswer: z.string().trim().min(10).optional(),
    evaluationCriteria: z.string().trim().min(5).optional(),
    relatedSkill: z.string().trim().min(1).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

module.exports = {
  CATEGORIES,
  DIFFICULTIES,
  normalizeCategory,
  normalizeDifficulty,
  interviewAssistantQuestionSchema,
  interviewAssistantResponseSchema,
  generateQuestionsRequestSchema,
  saveSessionRequestSchema,
  updateQuestionRequestSchema,
};
