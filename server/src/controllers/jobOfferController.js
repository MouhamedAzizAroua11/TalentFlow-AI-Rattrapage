/**
 * ====================================================
 * AI Job Offer Generation - Controller
 * server/src/controllers/jobOfferController.js
 *
 * Génère une offre d'emploi structurée (9 champs) à partir d'un prompt
 * libre du recruteur, via Groq et la configuration existante.
 * N'affecte AUCUN endpoint IA existant.
 * ====================================================
 */
const { executeGroqCompletion } = require('../ai/groqClient');
const jobOfferPromptV1 = require('../ai/prompts/jobOfferPrompt.v1');
const {
  generateJobOfferRequestSchema,
  jobOfferOutputSchema,
  toFormValues,
} = require('../ai/jobOfferSchema');

// Les offres générées (9 champs + missions) sont verbeuses : tokens généreux.
const JOB_OFFER_MAX_TOKENS = 2500;

/**
 * POST /api/ai/job-offer
 * Génère une offre d'emploi (NON persistée) prête à remplir le formulaire.
 */
const generateJobOffer = async (req, res, next) => {
  try {
    const parsed = generateJobOfferRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload.',
        details: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      });
    }

    const { prompt } = parsed.data;
    const userPrompt = jobOfferPromptV1.buildUserPrompt(prompt);

    const result = await executeGroqCompletion({
      systemPrompt: jobOfferPromptV1.systemPrompt,
      userPrompt,
      outputSchema: jobOfferOutputSchema,
      featureName: 'job_offer_generation',
      temperature: 0.4,
      maxTokens: JOB_OFFER_MAX_TOKENS,
    });

    res.status(200).json({
      feature: 'job_offer_generation',
      promptVersion: jobOfferPromptV1.version,
      data: result,
      // Valeurs prêtes à injecter dans le formulaire Job Offer existant
      // (title / location / requiredSkills / description composé).
      formValues: toFormValues(result),
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  generateJobOffer,
};
