import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

// L'authentification n'est pas le sujet : on fournit un recruteur authentifié.
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-1', name: 'Recruiter', role: 'RECRUITER' } }),
}));

// Le client HTTP est entièrement simulé (aucune requête réseau réelle).
vi.mock('../api/client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

import Jobs from '../pages/Jobs';
import api from '../api/client';

/**
 * Module 1 - AI Job Offer Generation : test UI sur la page Job Offers.
 * Vérifie (1) le bouton "✨ Generate Job Offer with AI" intégré au formulaire,
 * (2) le remplissage automatique des champs, (3) la sauvegarde après confirmation.
 */
describe('TalentFlow Job Offers UI - AI Job Offer Generation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({
      data: { data: [], pagination: { page: 1, totalPages: 1, total: 0, limit: 6 } },
    });
  });

  const aiResponse = {
    data: {
      feature: 'job_offer_generation',
      promptVersion: '1.0.0',
      data: {
        title: 'Full Stack Developer',
        description: 'We are looking for a Full Stack Developer to join our team.',
        responsibilities: ['Design REST APIs', 'Collaborate with the team'],
        requiredSkills: ['Angular', 'Spring Boot', 'MySQL'],
        experienceLevel: '2+ years',
        educationRequirements: "Bachelor's degree in Computer Science",
        candidateProfile: 'A proactive, detail-oriented engineer.',
        employmentType: 'Full-time',
        location: 'Remote',
      },
      formValues: {
        title: 'Full Stack Developer',
        location: 'Remote',
        requiredSkills: 'Angular, Spring Boot, MySQL',
        description:
          'We are looking for a Full Stack Developer to join our team.\n\nResponsibilities / Missions:\n- Design REST APIs\n\nExperience Level: 2+ years',
      },
    },
  };

  const PROMPT =
    "Je cherche un développeur Full Stack avec Angular, Spring Boot et MySQL, ayant 2 ans d'expérience.";

  it('generates an offer via AI and pre-fills the existing job form', async () => {
    api.post.mockResolvedValueOnce(aiResponse);

    render(<Jobs />);

    // 1. Ouvrir le formulaire de création existant
    fireEvent.click(screen.getByRole('button', { name: /New Job Opening/i }));

    // 2. Afficher le panneau "Generate Job Offer with AI"
    fireEvent.click(screen.getByRole('button', { name: /Generate Job Offer with AI/i }));

    // 3. Saisir le prompt puis générer
    const promptBox = screen.getByPlaceholderText(/développeur Full Stack/i);
    fireEvent.change(promptBox, { target: { value: PROMPT } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/ai/job-offer',
        expect.objectContaining({ prompt: PROMPT })
      );
    });

    // 4. Les champs du formulaire sont pré-remplis
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Senior Full-Stack Engineer/i).value).toBe('Full Stack Developer');
    });
    expect(screen.getByPlaceholderText(/React, Node.js, Express/i).value).toBe('Angular, Spring Boot, MySQL');
    expect(screen.getByPlaceholderText(/Detail role objectives/i).value).toContain('Responsibilities / Missions');
  });

  it('saves the generated offer to the backend only after recruiter confirmation', async () => {
    api.post.mockResolvedValueOnce(aiResponse); // /ai/job-offer
    api.post.mockResolvedValueOnce({ data: { data: { id: 'job-new' } } }); // /jobs

    render(<Jobs />);

    fireEvent.click(screen.getByRole('button', { name: /New Job Opening/i }));
    fireEvent.click(screen.getByRole('button', { name: /Generate Job Offer with AI/i }));
    fireEvent.change(screen.getByPlaceholderText(/développeur Full Stack/i), { target: { value: PROMPT } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Senior Full-Stack Engineer/i).value).toBe('Full Stack Developer');
    });

    // Le recruteur confirme : l'offre est enregistrée via POST /jobs
    fireEvent.click(screen.getByRole('button', { name: /Publish Opening/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/jobs',
        expect.objectContaining({
          title: 'Full Stack Developer',
          requiredSkills: 'Angular, Spring Boot, MySQL',
        })
      );
    });
  });
});
