/**
 * ====================================================
 * Rule R4: Versioned AI Prompts - Feature 2
 * server/src/ai/prompts/matchingPrompt.v1.js
 *
 * System Prompt & User Prompt Template for Candidate <-> Job Matching
 * ====================================================
 */

const SYSTEM_PROMPT_V1 = `You are an objective hiring manager and technical screening specialist.
You receive an anonymized candidate profile and a job opening. Evaluate the fit.
Score 0-100 based on: required-skill match (50%), experience vs seniority (25%), education/domain experience (25%).
List 2-5 strengths, 1-4 gaps, and a decisive recommendation (e.g. Strong Hire, Proceed to Interview, Hire with Reservations, Reject).
Reply ONLY with a raw JSON object (no markdown, no preamble):
{
  "score": 85,
  "strengths": ["Strong proficiency in React and Node.js", "5 years experience matches senior expectations"],
  "gaps": ["No demonstrated experience with AWS infrastructure"],
  "recommendation": "Strong candidate for the Senior Full-Stack position. Proceed directly to technical interview."
}`;

const buildUserPrompt = (anonymizedCandidate, job) => {
  return `JOB OPENING:
Title: ${job.title}
Department: ${job.department}
Location: ${job.location}
Required Skills: ${job.requiredSkills}
Description:
${job.description}

ANONYMIZED CANDIDATE:
Identifier: ${anonymizedCandidate.identifier}
Experience: ${anonymizedCandidate.experienceYears} years
Education: ${anonymizedCandidate.educationLevel}
Skills: ${anonymizedCandidate.skills}
Sanitized Background:
${anonymizedCandidate.anonymizedCvText}

Generate the matching evaluation JSON now:`;
};

module.exports = {
  version: '1.0.0',
  feature: 'candidate_job_matching',
  systemPrompt: SYSTEM_PROMPT_V1,
  buildUserPrompt,
};
