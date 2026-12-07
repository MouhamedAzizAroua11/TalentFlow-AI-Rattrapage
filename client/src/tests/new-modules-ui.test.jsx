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
    delete: vi.fn(),
  },
}));

import InterviewAssistant from '../pages/InterviewAssistant';
import CareerAdvisor from '../pages/CareerAdvisor';
import api from '../api/client';

describe('TalentFlow New AI Modules UI - Interview Assistant & Career Advisor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ---------------------------------------------------------------
  // Module 1 - AI Interview Assistant
  // ---------------------------------------------------------------
  describe('InterviewAssistant page', () => {
    const mockJob = { id: 'job-1', title: 'Backend Engineer', department: 'Engineering' };

    const mockQuestions = [
      {
        question: 'Explain how you design scalable REST APIs with Node.js and Express.',
        category: 'Technical',
        difficulty: 'Medium',
        suggestedAnswer: 'A strong answer describes layered architecture, validation and error handling.',
        evaluationCriteria: 'Look for structured reasoning and awareness of trade-offs.',
        relatedSkill: 'Node.js',
      },
    ];

    beforeEach(() => {
      api.get.mockImplementation((url) => {
        if (url.includes('/jobs')) return Promise.resolve({ data: { data: [mockJob] } });
        if (url.includes('/sessions')) return Promise.resolve({ data: { data: [] } });
        return Promise.resolve({ data: { data: [] } });
      });
    });

    it('generates schema-valid questions and saves the session', async () => {
      api.post
        .mockResolvedValueOnce({
          data: {
            feature: 'interview_assistant_questions',
            job: { id: 'job-1', title: 'Backend Engineer' },
            promptVersion: '1.0.0',
            data: { questions: mockQuestions },
          },
        })
        .mockResolvedValueOnce({
          data: {
            message: 'Interview session saved successfully',
            data: {
              id: 'session-1',
              title: 'Interview - Backend Engineer',
              jobTitle: 'Backend Engineer',
              questions: mockQuestions,
            },
          },
        });

      render(<InterviewAssistant />);

      // Header rendered
      expect(screen.getByText(/AI Interview Assistant/i)).toBeInTheDocument();

      // Wait for the job offer to be loaded, then select it
      await waitFor(() => {
        expect(screen.getByRole('option', { name: /Backend Engineer/i })).toBeInTheDocument();
      });
      const jobSelect = screen.getAllByRole('combobox')[0];
      fireEvent.change(jobSelect, { target: { value: 'job-1' } });

      // Generate
      fireEvent.click(screen.getByRole('button', { name: /Generate Questions/i }));

      await waitFor(() => {
        expect(
          screen.getByText(/Explain how you design scalable REST APIs/i)
        ).toBeInTheDocument();
      });

      expect(screen.getAllByText('Technical').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Medium').length).toBeGreaterThan(0);
      expect(screen.getByText(/Suggested Answer/i)).toBeInTheDocument();
      expect(screen.getByText(/Evaluation Criteria/i)).toBeInTheDocument();

      // Save the session
      fireEvent.click(screen.getByRole('button', { name: /Save Session/i }));

      await waitFor(() => {
        expect(screen.getByText(/Interview session saved successfully/i)).toBeInTheDocument();
      });

      expect(api.post).toHaveBeenCalledWith(
        '/ai/interview-assistant/generate',
        expect.objectContaining({ jobId: 'job-1' })
      );
      expect(api.post).toHaveBeenCalledWith(
        '/ai/interview-assistant/sessions',
        expect.objectContaining({ jobId: 'job-1' })
      );
    });
  });

  // ---------------------------------------------------------------
  // Module 2 - AI Career Advisor
  // ---------------------------------------------------------------
  describe('CareerAdvisor page', () => {
    const mockCandidate = { id: 'cand-1', name: 'Sarah Connor', experienceYears: 6 };

    const analyzeResponse = {
      data: {
        feature: 'career_advice',
        candidate: { id: 'cand-1', name: 'Sarah Connor' },
        promptVersion: '1.0.0',
        jobsConsidered: 1,
        data: {
          targetRole: 'Senior Backend Engineer',
          summary:
            'Sarah is an experienced engineer with strong backend foundations and clear growth potential.',
          strengths: ['Node.js', 'React'],
          missingSkills: ['AWS'],
          recommendedPaths: [
            { title: 'Advance toward Senior Backend Engineer', reason: 'Strong skill overlap with open roles.' },
          ],
          learningPlan: [
            { step: '1', topic: 'Cloud & DevOps', description: 'Get hands-on with AWS and CI/CD.' },
          ],
          certifications: ['AWS Certified Developer'],
          recommendedJobs: [],
        },
        matchingJobs: [
          {
            id: 'job-1',
            title: 'Backend Engineer',
            department: 'Engineering',
            location: 'Remote',
            requiredSkills: 'Node.js',
            reason: 'Matches 1 of your declared skills (Node.js).',
          },
        ],
        anonymizationAudit: { pseudonym: 'Candidate A' },
        anonymizedDataSent: { identifier: 'Candidate A' },
      },
    };

    beforeEach(() => {
      api.get.mockImplementation((url) => {
        if (url.includes('/candidates')) return Promise.resolve({ data: { data: [mockCandidate] } });
        if (url.includes('/plans')) return Promise.resolve({ data: { data: [] } });
        return Promise.resolve({ data: { data: [] } });
      });
    });

    it('analyzes a candidate and renders the career plan with real matching jobs', async () => {
      api.post
        .mockResolvedValueOnce(analyzeResponse)
        .mockResolvedValueOnce({ data: { message: 'Career plan saved successfully', data: { id: 'plan-1' } } });

      render(<CareerAdvisor />);

      expect(screen.getByText(/AI Career Advisor/i)).toBeInTheDocument();

      await waitFor(() => {
        expect(screen.getByRole('option', { name: /Sarah Connor/i })).toBeInTheDocument();
      });
      fireEvent.change(screen.getByRole('combobox'), { target: { value: 'cand-1' } });

      fireEvent.click(screen.getByRole('button', { name: /Analyze Career/i }));

      await waitFor(() => {
        expect(screen.getByText(/experienced engineer with strong backend foundations/i)).toBeInTheDocument();
      });

      expect(screen.getByText('Senior Backend Engineer')).toBeInTheDocument();
      expect(screen.getByText('Node.js')).toBeInTheDocument();
      expect(screen.getByText('AWS')).toBeInTheDocument();
      expect(screen.getByText(/Cloud & DevOps/i)).toBeInTheDocument();
      expect(screen.getByText('AWS Certified Developer')).toBeInTheDocument();
      expect(screen.getAllByText(/Backend Engineer/).length).toBeGreaterThan(0);

      // Save the plan
      fireEvent.click(screen.getByRole('button', { name: /Save Plan/i }));

      await waitFor(() => {
        expect(screen.getByText(/Career plan saved successfully/i)).toBeInTheDocument();
      });

      expect(api.post).toHaveBeenCalledWith(
        '/ai/career-advisor/analyze',
        expect.objectContaining({ candidateId: 'cand-1' })
      );
      expect(api.post).toHaveBeenCalledWith(
        '/ai/career-advisor/plans',
        expect.objectContaining({ candidateId: 'cand-1' })
      );
    });
  });
});
