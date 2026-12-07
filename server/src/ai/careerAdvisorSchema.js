/**
 * ====================================================
 * Rule R2: Zod Output Validation - AI Career Advisor (Module 2)
 * server/src/ai/careerAdvisorSchema.js
 * ====================================================
 */
const { z } = require('zod');

const recommendedPathSchema = z.object({
  title: z.string().trim().min(2),
  reason: z.string().trim().min(5),
});

const learningStepSchema = z.object({
  step: z.string().trim().min(1),
  topic: z.string().trim().min(2),
  description: z.string().trim().min(5),
});

const recommendedJobSchema = z.object({
  jobTitle: z.string().trim().min(2),
  reason: z.string().trim().min(3),
});

// Réponse IA d'analyse de carrière
const careerAdvisorResponseSchema = z.object({
  targetRole: z.string().trim().min(2),
  summary: z.string().trim().min(20),
  strengths: z.array(z.string().trim().min(2)).min(1),
  missingSkills: z.array(z.string().trim().min(1)),
  recommendedPaths: z.array(recommendedPathSchema).min(1),
  learningPlan: z.array(learningStepSchema).min(1),
  certifications: z.array(z.string().trim().min(2)).min(1),
  // Peut être vide si aucune offre réelle n'est disponible dans la base.
  recommendedJobs: z.array(recommendedJobSchema),
});

// Corps de requête d'analyse
const analyzeRequestSchema = z.object({
  candidateId: z.string().min(1),
  targetRole: z.string().trim().max(120).optional(),
});

// Corps de sauvegarde d'un plan de carrière
const savePlanRequestSchema = z.object({
  candidateId: z.string().min(1),
  targetRole: z.string().trim().max(120).optional(),
  summary: z.string().trim().min(10),
  strengths: z.array(z.string()).optional().default([]),
  missingSkills: z.array(z.string()).optional().default([]),
  recommendedPaths: z.array(recommendedPathSchema).optional().default([]),
  learningPlan: z.array(learningStepSchema).optional().default([]),
  certifications: z.array(z.string()).optional().default([]),
  matchingJobs: z.array(z.any()).optional().default([]),
});

module.exports = {
  recommendedPathSchema,
  learningStepSchema,
  recommendedJobSchema,
  careerAdvisorResponseSchema,
  analyzeRequestSchema,
  savePlanRequestSchema,
};
