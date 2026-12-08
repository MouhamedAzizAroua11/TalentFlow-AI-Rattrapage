const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/utils/prisma');
const { careerAdvisorResponseSchema } = require('../src/ai/careerAdvisorSchema');

/**
 * Module 2 - AI Career Advisor : tests d'intégration
 * (analyse, offres réelles, anonymisation, plans sauvegardés, sécurité).
 */
describe('AI Career Advisor Module (Module 2) - Integration Tests', () => {
  let authToken = '';
  let candidateId = '';
  let planId = '';
  const createdJobIds = [];

  const EMAIL = 'recruiter.career@tf-module2.local';
  const CAND_EMAIL = 'amine.career@tf-module2.local';

  beforeAll(async () => {
    const authRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Career Test Recruiter', email: EMAIL, password: 'password123', role: 'RECRUITER' });
    authToken = authRes.body.token;

    const job1 = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        title: 'Senior React Developer',
        department: 'Engineering',
        location: 'Remote',
        description: 'Build modern front-end applications with React and TypeScript.',
        requiredSkills: 'React, TypeScript, Redux, Jest',
        status: 'OPEN',
      });
    createdJobIds.push(job1.body.data.id);

    const job2 = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        title: 'DevOps Engineer',
        department: 'Platform',
        location: 'Hybrid',
        description: 'Manage CI/CD pipelines and cloud infrastructure.',
        requiredSkills: 'Docker, Kubernetes, AWS, Terraform',
        status: 'OPEN',
      });
    createdJobIds.push(job2.body.data.id);

    const cand = await request(app)
      .post('/api/candidates')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        name: 'Amine Ben Salah',
        email: CAND_EMAIL,
        phone: '+216 22 333 444',
        experienceYears: 3,
        skills: 'React, JavaScript, Redux, HTML, CSS',
        educationLevel: "Bachelor's Degree",
        cvText: `Amine Ben Salah
Email: amine.career@tf-module2.local | Phone: +216 22 333 444
Front-end developer with 3 years of experience in React and Redux.`,
      });
    candidateId = cand.body.data.id;
  });

  afterAll(async () => {
    await prisma.careerPlan.deleteMany();
    await prisma.candidate.deleteMany({ where: { email: CAND_EMAIL } });
    await prisma.job.deleteMany({ where: { id: { in: createdJobIds } } });
    await prisma.user.deleteMany({ where: { email: EMAIL } });
    await prisma.$disconnect();
  });

  // ----------------------------------------------------
  // Analyse
  // ----------------------------------------------------
  describe('POST /api/ai/career-advisor/analyze', () => {
    it('should analyze a candidate, return validated data, real DB jobs and anonymization audit', async () => {
      const res = await request(app)
        .post('/api/ai/career-advisor/analyze')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ candidateId });

      expect(res.statusCode).toBe(200);
      expect(res.body.candidate.id).toBe(candidateId);

      // Rule R2: validation du schéma
      const validation = careerAdvisorResponseSchema.safeParse(res.body.data);
      expect(validation.success).toBe(true);

      // Rule R1: aucune PII transmise
      expect(res.body.anonymizedDataSent).not.toHaveProperty('name');
      expect(res.body.anonymizedDataSent).not.toHaveProperty('email');
      expect(res.body.anonymizedDataSent.anonymizedCvText).not.toContain('Amine Ben Salah');
      expect(res.body.anonymizedDataSent.anonymizedCvText).not.toContain(CAND_EMAIL);
      expect(res.body).toHaveProperty('anonymizationAudit');

      // Offres RÉELLES de la base uniquement (jamais inventées).
      // On vérifie que chaque offre renvoyée existe bien en base (le module
      // sélectionne parmi TOUTES les offres OPEN, y compris les données seedées).
      expect(Array.isArray(res.body.matchingJobs)).toBe(true);
      expect(res.body.matchingJobs.length).toBeGreaterThan(0);
      const allDbJobs = await prisma.job.findMany({ select: { id: true } });
      const allDbJobIds = allDbJobs.map((j) => j.id);
      res.body.matchingJobs.forEach((job) => {
        expect(allDbJobIds).toContain(job.id);
      });
    });

    it('should return 404 for an unknown candidate', async () => {
      const res = await request(app)
        .post('/api/ai/career-advisor/analyze')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ candidateId: 'unknown-candidate-id' });
      expect(res.statusCode).toBe(404);
      expect(res.body.code).toBe('CANDIDATE_NOT_FOUND');
    });

    it('should return 400 when candidateId is missing', async () => {
      const res = await request(app)
        .post('/api/ai/career-advisor/analyze')
        .set('Authorization', `Bearer ${authToken}`)
        .send({});
      expect(res.statusCode).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('should require authentication (401 without token)', async () => {
      const res = await request(app)
        .post('/api/ai/career-advisor/analyze')
        .send({ candidateId });
      expect(res.statusCode).toBe(401);
    });
  });

  // ----------------------------------------------------
  // Plans de carrière sauvegardés
  // ----------------------------------------------------
  describe('Career plans persistence', () => {
    it('should save a career plan (201)', async () => {
      const res = await request(app)
        .post('/api/ai/career-advisor/plans')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          candidateId,
          targetRole: 'Senior React Developer',
          summary: 'Front-end profile with strong React skills, ready to grow into a senior role.',
          strengths: ['React', 'Redux'],
          missingSkills: ['TypeScript', 'Testing'],
          recommendedPaths: [{ title: 'Senior React Developer', reason: 'Strong overlap with current skills.' }],
          learningPlan: [{ step: '1', topic: 'TypeScript', description: 'Learn TypeScript deeply.' }],
          certifications: ['Meta Front-End Developer Certificate'],
          matchingJobs: [{ id: createdJobIds[0], title: 'Senior React Developer', reason: 'Strong overlap.' }],
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.data.candidateName).toBe('Amine Ben Salah');
      planId = res.body.data.id;
    });

    it('should list saved plans', async () => {
      const res = await request(app)
        .get('/api/ai/career-advisor/plans')
        .set('Authorization', `Bearer ${authToken}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.some((p) => p.id === planId)).toBe(true);
    });

    it('should retrieve a plan by id', async () => {
      const res = await request(app)
        .get(`/api/ai/career-advisor/plans/${planId}`)
        .set('Authorization', `Bearer ${authToken}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.id).toBe(planId);
      expect(JSON.parse(res.body.data.strengths)).toContain('React');
    });

    it('should delete a plan', async () => {
      const del = await request(app)
        .delete(`/api/ai/career-advisor/plans/${planId}`)
        .set('Authorization', `Bearer ${authToken}`);
      expect(del.statusCode).toBe(200);

      const get = await request(app)
        .get(`/api/ai/career-advisor/plans/${planId}`)
        .set('Authorization', `Bearer ${authToken}`);
      expect(get.statusCode).toBe(404);
    });
  });
});
