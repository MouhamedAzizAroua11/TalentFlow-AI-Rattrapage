/**
 * ====================================================
 * Rule R2: Zod Output Validation - AI Job Offer Generation
 * server/src/ai/jobOfferSchema.js
 *
 * Valide strictement la sortie JSON du modèle lors de la génération
 * d'une offre d'emploi, puis produit un objet prêt à injecter dans le
 * formulaire existant (mapping sans changement de schéma Prisma).
 * ====================================================
 */
const { z } = require('zod');

// Corps de la requête de génération
const generateJobOfferRequestSchema = z.object({
  prompt: z
    .string({ required_error: 'A prompt describing the desired position is required' })
    .trim()
    .min(10, 'Prompt must be at least 10 characters long')
    .max(2000, 'Prompt cannot exceed 2000 characters'),
});

// Sortie structurée attendue du modèle (les 9 champs demandés)
const jobOfferOutputSchema = z.object({
  title: z.string().trim().min(3, 'title too short').max(150, 'title too long'),
  description: z.string().trim().min(20, 'description too short'),
  responsibilities: z.array(z.string().trim().min(3)).min(1).max(12),
  requiredSkills: z.array(z.string().trim().min(1)).min(1).max(20),
  experienceLevel: z.string().trim().min(1).max(120),
  educationRequirements: z.string().trim().min(1).max(500),
  candidateProfile: z.string().trim().min(10).max(2000),
  employmentType: z.string().trim().min(2).max(60),
  location: z.string().trim().min(2).max(160),
});

/**
 * Compose le contenu structuré de l'offre dans le champ `description`
 * du modèle Job existant (aucun changement de schéma Prisma).
 * @param {object} offer - Sortie validée du modèle
 * @returns {string}
 */
const composeDescription = (offer) => {
  const responsibilities = offer.responsibilities
    .map((r) => `- ${r}`)
    .join('\n');

  return [
    offer.description,
    `Responsibilities / Missions:\n${responsibilities}`,
    `Experience Level: ${offer.experienceLevel}`,
    `Education Requirements: ${offer.educationRequirements}`,
    `Candidate Profile: ${offer.candidateProfile}`,
    `Employment Type: ${offer.employmentType}`,
  ].join('\n\n');
};

/**
 * Convertit la sortie IA en valeurs directement injectables dans le
 * formulaire Job Offer existant.
 * @param {object} offer - Sortie validée du modèle
 * @returns {{title:string, location:string, requiredSkills:string, description:string}}
 */
const toFormValues = (offer) => ({
  title: offer.title,
  location: offer.location,
  requiredSkills: offer.requiredSkills.join(', '),
  description: composeDescription(offer),
});

module.exports = {
  generateJobOfferRequestSchema,
  jobOfferOutputSchema,
  composeDescription,
  toFormValues,
};
