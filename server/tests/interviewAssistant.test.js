const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/utils/prisma');
const {
  interviewAssistantResponseSchema,
  CATEGORIES,
  DIFFICULTIES,
} = require('../src/ai/interviewAssistantSchema');

/**
 * Module 1 - AI Interview Assistant : tests d'intégration
 * (génération, CRUD des questions, sessions sauvegardées, sécurité).
 */
describe('AI Interview Assistant Module (Module 1) - Integration Tests', () => {
  let authToken = '';
  let testJobId = '';
  let sessionId = '';

  const EMAIL = 'recruiter.interview@tf-module1.local';

  beforeAll(async () => {
    const authRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Interview Test Recruiter', email: EMAIL, password: 'password123', role: 'RECRUITER' });
    authToken = authRes.body.token;

    const jobRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        title: 'Backend Node.js Engineer',
        department: 'Engineering',
        location: 'Tunis',
        description: 'Design and build REST APIs with Node.js, Express and SQLite. Focus on scalability and security.',
        requiredSkills: 'Node.js, Express, SQLite, REST, Jest, Docker',
        status: 'OPEN',
      });
    testJobId = jobRes.body.data.id;
  });

  afterAll(async () => {
    await prisma.interviewQuestion.deleteMany();
    await prisma.interviewSession.deleteMany();
    await prisma.job.deleteMany({ where: { title: { contains: 'Backend Node.js Engineer' } } });
    await prisma.user.deleteMany({ where: { email: EMAIL } });
    await prisma.$disconnect();
  });

  // ----------------------------------------------------
  // Génération de questions
  // ----------------------------------------------------
  describe('POST /api/ai/interview-assistant/generate', () => {
    it('should generate schema-valid questions with category, difficulty, answer, criteria and skill', async () => {
      const res = await request(app)
        .post('/api/ai/interview-assistant/generate')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ jobId: testJobId, numQuestions: 6 });

      expect(res.statusCode).toBe(200);
      expect(res.body.job.id).toBe(testJobId);

      const validation = interviewAssistantResponseSchema.safeParse(res.body.data);
      expect(validation.success).toBe(true);
      expect(res.body.data.questions).toHaveLength(6);

      res.body.data.questions.forEach((q) => {
        expect(CATEGORIES).toContain(q.category);
        expect(DIFFICULTIES).toContain(q.difficulty);
        expect(q.suggestedAnswer.length).toBeGreaterThan(10);
        expect(q.evaluationCriteria.length).toBeGreaterThan(5);
        expect(q.relatedSkill.length).toBeGreaterThan(0);
      });
    });

    it('should return 400 when jobId is missing', async () => {
      const res = await request(app)
        .post('/api/ai/interview-assistant/generate')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ numQuestions: 4 });
      expect(res.statusCode).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('should return 404 when the job does not exist', async () => {
      const res = await request(app)
        .post('/api/ai/interview-assistant/generate')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ jobId: 'non-existent-job', numQuestions: 4 });
      expect(res.statusCode).toBe(404);
      expect(res.body.code).toBe('JOB_NOT_FOUND');
    });

    it('should require authentication (401 without token)', async () => {
      const res = await request(app)
        .post('/api/ai/interview-assistant/generate')
        .send({ jobId: testJobId });
      expect(res.statusCode).toBe(401);
    });
  });

  // ----------------------------------------------------
  // Sessions sauvegardées & CRUD
  // ----------------------------------------------------
  describe('Interview sessions and question CRUD', () => {
    it('should save a session with questions (201)', async () => {
      const res = await request(app)
        .post('/api/ai/interview-assistant/sessions')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          jobId: testJobId,
          title: 'Backend Interview #1',
          questions: [
            {
              question: 'Explain how you design a secure REST API with Node.js and Express.',
              category: 'Technical',
              difficulty: 'Hard',
              suggestedAnswer: 'Use input validation, JWT auth, rate limiting and least privilege.',
              evaluationCriteria: 'Look for: validation, auth strategy, error handling.',
              relatedSkill: 'Node.js',
            },
            {
              question: 'Tell me about a time you handled a production outage under pressure.',
              category: 'Behavioral',
              difficulty: 'Medium',
              suggestedAnswer: 'Describe the incident, your actions, communication and the post-mortem.',
              evaluationCriteria: 'Look for: ownership, communication, learning.',
              relatedSkill: 'Incident management',
            },
          ],
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.data.questions).toHaveLength(2);
      expect(res.body.data.jobTitle).toBe('Backend Node.js Engineer');
      sessionId = res.body.data.id;
    });

    it('should list saved sessions including the created one', async () => {
      const res = await request(app)
        .get('/api/ai/interview-assistant/sessions')
        .set('Authorization', `Bearer ${authToken}`);
      expect(res.statusCode).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.some((s) => s.id === sessionId)).toBe(true);
    });

    it('should retrieve a session with its questions', async () => {
      const res = await request(app)
        .get(`/api/ai/interview-assistant/sessions/${sessionId}`)
        .set('Authorization', `Bearer ${authToken}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.id).toBe(sessionId);
      expect(res.body.data.questions.length).toBeGreaterThanOrEqual(2);
    });

    it('should generate additional questions into the session', async () => {
      const res = await request(app)
        .post(`/api/ai/interview-assistant/sessions/${sessionId}/questions`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ numQuestions: 3 });
      expect(res.statusCode).toBe(201);
      expect(res.body.data.questions.length).toBe(5);
    });

    it('should update a question', async () => {
      const getRes = await request(app)
        .get(`/api/ai/interview-assistant/sessions/${sessionId}`)
        .set('Authorization', `Bearer ${authToken}`);
      const questionId = getRes.body.data.questions[0].id;

      const res = await request(app)
        .put(`/api/ai/interview-assistant/sessions/${sessionId}/questions/${questionId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ difficulty: 'Easy', question: 'What is the event loop in Node.js and how does it work?' });

      expect(res.statusCode).toBe(200);
      expect(res.body.data.difficulty).toBe('Easy');
      expect(res.body.data.question).toContain('event loop');
    });

    it('should regenerate a single question', async () => {
      const getRes = await request(app)
        .get(`/api/ai/interview-assistant/sessions/${sessionId}`)
        .set('Authorization', `Bearer ${authToken}`);
      const questionId = getRes.body.data.questions[1].id;

      const res = await request(app)
        .post(`/api/ai/interview-assistant/sessions/${sessionId}/questions/${questionId}/regenerate`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.data.id).toBe(questionId);
      expect(CATEGORIES).toContain(res.body.data.category);
    });

    it('should delete a question', async () => {
      const getRes = await request(app)
        .get(`/api/ai/interview-assistant/sessions/${sessionId}`)
        .set('Authorization', `Bearer ${authToken}`);
      const before = getRes.body.data.questions.length;
      const questionId = getRes.body.data.questions[getRes.body.data.questions.length - 1].id;

      const res = await request(app)
        .delete(`/api/ai/interview-assistant/sessions/${sessionId}/questions/${questionId}`)
        .set('Authorization', `Bearer ${authToken}`);
      expect(res.statusCode).toBe(200);

      const after = await request(app)
        .get(`/api/ai/interview-assistant/sessions/${sessionId}`)
        .set('Authorization', `Bearer ${authToken}`);
      expect(after.body.data.questions.length).toBe(before - 1);
    });

    it('should delete the session and then return 404', async () => {
      const del = await request(app)
        .delete(`/api/ai/interview-assistant/sessions/${sessionId}`)
        .set('Authorization', `Bearer ${authToken}`);
      expect(del.statusCode).toBe(200);

      const get = await request(app)
        .get(`/api/ai/interview-assistant/sessions/${sessionId}`)
        .set('Authorization', `Bearer ${authToken}`);
      expect(get.statusCode).toBe(404);
    });
  });
});
