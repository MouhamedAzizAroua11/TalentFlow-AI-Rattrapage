const express = require('express');
const router = express.Router();
const careerAdvisorController = require('../controllers/careerAdvisorController');
const { authenticateToken, requireRole } = require('../middleware/authMiddleware');

// Module 2 - AI Career Advisor : réservé aux recruteurs et admins authentifiés.
router.use(authenticateToken);
router.use(requireRole('RECRUITER', 'ADMIN'));

// Analyse de carrière d'un candidat existant (non persistée)
router.post('/analyze', careerAdvisorController.analyzeCareer);

// Plans de carrière sauvegardés
router.post('/plans', careerAdvisorController.savePlan);
router.get('/plans', careerAdvisorController.listPlans);
router.get('/plans/:id', careerAdvisorController.getPlan);
router.delete('/plans/:id', careerAdvisorController.deletePlan);

module.exports = router;
