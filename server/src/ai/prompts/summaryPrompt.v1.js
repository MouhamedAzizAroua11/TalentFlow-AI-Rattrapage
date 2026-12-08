/**
 * ====================================================
 * Rule R4: Versioned AI Prompts - Feature 1
 * server/src/ai/prompts/summaryPrompt.v1.js
 *
 * System Prompt & User Prompt Template for Candidate Summary
 * ====================================================
 */

const SYSTEM_PROMPT_V1 = `You are an expert HR recruitment specialist.
Analyze the anonymized candidate profile (experience, skills, education, sanitized CV).
Write a professional 3-sentence executive summary covering:
1. Professional identity, seniority and years of experience.
2. Primary technical competencies, frameworks and domain strengths.
3. Value proposition, impact or education.
Also extract 4 to 8 technical and soft-skill keywords.
Reply ONLY with a raw JSON object (no markdown, no preamble):
{
  "summary": "First sentence here. Second sentence here. Third sentence here.",
  "keywords": ["Skill 1", "Skill 2", "Skill 3", "Skill 4"]
}`;

const buildUserPrompt = (anonymizedCandidate) => {
  return `Candidate Identifier: ${anonymizedCandidate.identifier}
Years of Experience: ${anonymizedCandidate.experienceYears}
Education Level: ${anonymizedCandidate.educationLevel}
Stated Skills: ${anonymizedCandidate.skills}

Anonymized Resume Background:
${anonymizedCandidate.anonymizedCvText}

Generate the 3-sentence summary and keywords JSON now:`;
};

module.exports = {
  version: '1.0.0',
  feature: 'candidate_summary',
  systemPrompt: SYSTEM_PROMPT_V1,
  buildUserPrompt,
};
