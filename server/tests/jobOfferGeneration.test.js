const request = require('supertest');
const app = require('../src/app');
const { jobOfferOutputSchema } = require('../src/ai/jobOfferSchema');

/**
 * AI Job Offer Generation : tests d'intégration
 * (endpoint POST /api/ai/job-offer, remplissage auto du formulaire, sécurité).
 *
 * La clé `mock-key-development` (tests/setupEnv.js) renvoie une sortie
 * déterministe et validée par le schéma Zod : aucun appel réseau réel.
 */
describe('AI Job Offer Generation - Integration Tests', () => {
  let authToken = '';
  const EMAIL = 'recruiter.joboffer@tf-module-joboffer.local';

  beforeAll(async () => {
    const authRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Job Offer Test Recruiter', email: EMAIL, password: 'password123', role: 'RECRUITER' });
    authToken = authRes.body.token;
  });

  afterAll(async () => {
    const prisma = require('../src/utils/prisma');
    await prisma.user.deleteMany({ where: { email: EMAIL } });
    await prisma.$disconnect();
  });

  describe('POST /api/ai/job-offer', () => {
    it('should generate a schema-valid offer with ready-to-use form values', async () => {
      const res = await request(app)
        .post('/api/ai/job-offer')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          prompt:
            "Je cherche un développeur Full Stack avec Angular, Spring Boot et MySQL, ayant 2 ans d'expérience.",
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.feature).toBe('job_offer_generation');
      expect(res.body).toHaveProperty('promptVersion');

      // R2 : la sortie IA respecte strictement les 9 champs demandés.
      const validation = jobOfferOutputSchema.safeParse(res.body.data);
      expect(validation.success).toBe(true);

      // Valeurs prêtes à injecter dans le formulaire Job Offer existant.
      expect(res.body.formValues).toHaveProperty('title');
      expect(res.body.formValues).toHaveProperty('location');
      expect(res.body.formValues).toHaveProperty('requiredSkills');
      expect(res.body.formValues).toHaveProperty('description');
    });

    it('should reflect the recruiter request (title, skills, experience)', async () => {
      const res = await request(app)
        .post('/api/ai/job-offer')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          prompt:
            "Je cherche un développeur Full Stack avec Angular, Spring Boot et MySQL, ayant 2 ans d'expérience.",
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.formValues.title).toBe('Full Stack Developer');
      expect(res.body.formValues.requiredSkills).toContain('Angular');
      expect(res.body.formValues.requiredSkills).toContain('Spring Boot');
      expect(res.body.formValues.requiredSkills).toContain('MySQL');

      // Les champs non présents dans le formulaire sont composés dans description.
      expect(res.body.formValues.description).toContain('Responsibilities / Missions');
      expect(res.body.formValues.description).toContain('Experience Level: 2+ years');
    });

    it('should return 400 VALIDATION_ERROR when the prompt is too short', async () => {
      const res = await request(app)
        .post('/api/ai/job-offer')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ prompt: 'short' });

      expect(res.statusCode).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('should return 400 VALIDATION_ERROR when the prompt is missing', async () => {
      const res = await request(app)
        .post('/api/ai/job-offer')
        .set('Authorization', `Bearer ${authToken}`)
        .send({});

      expect(res.statusCode).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('should require authentication (401 without token)', async () => {
      const res = await request(app)
        .post('/api/ai/job-offer')
        .send({ prompt: 'A valid prompt describing a backend position.' });

      expect(res.statusCode).toBe(401);
    });
  });
});
