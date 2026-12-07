const express = require('express');
const router = express.Router();
const interviewAssistantController = require('../controllers/interviewAssistantController');
const { authenticateToken, requireRole } = require('../middleware/authMiddleware');

// Module 1 - AI Interview Assistant : réservé aux recruteurs et admins authentifiés.
router.use(authenticateToken);
router.use(requireRole('RECRUITER', 'ADMIN'));

// Génération de questions par offre (non persistée)
router.post('/generate', interviewAssistantController.generateQuestions);

// Sessions d'entretien sauvegardées
router.post('/sessions', interviewAssistantController.saveSession);
router.get('/sessions', interviewAssistantController.listSessions);
router.get('/sessions/:id', interviewAssistantController.getSession);
router.delete('/sessions/:id', interviewAssistantController.deleteSession);

// Questions au sein d'une session
router.post('/sessions/:id/questions', interviewAssistantController.generateMoreQuestions);
router.put('/sessions/:id/questions/:questionId', interviewAssistantController.updateQuestion);
router.post('/sessions/:id/questions/:questionId/regenerate', interviewAssistantController.regenerateQuestion);
router.delete('/sessions/:id/questions/:questionId', interviewAssistantController.deleteQuestion);

module.exports = router;
