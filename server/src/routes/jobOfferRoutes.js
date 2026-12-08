const express = require('express');
const router = express.Router();
const jobOfferController = require('../controllers/jobOfferController');
const { authenticateToken, requireRole } = require('../middleware/authMiddleware');

// AI Job Offer Generation : réservé aux recruteurs et admins authentifiés.
router.use(authenticateToken);
router.use(requireRole('RECRUITER', 'ADMIN'));

// Génération d'une offre d'emploi à partir d'un prompt (non persistée).
router.post('/', jobOfferController.generateJobOffer);

module.exports = router;
