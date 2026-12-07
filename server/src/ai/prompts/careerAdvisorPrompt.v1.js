/**
 * ====================================================
 * Rule R4: Versioned AI Prompts - AI Career Advisor (Module 2)
 * server/src/ai/prompts/careerAdvisorPrompt.v1.js
 *
 * Analyse du profil d'un candidat, identification des compétences manquantes,
 * recommandation de parcours, plan d'apprentissage, certifications, et
 * sélection d'offres d'emploi RÉELLES fournies depuis la base de données.
 * ====================================================
 */

const SYSTEM_PROMPT_V1 = `You are an expert career advisor and skills analyst.
You receive an ANONYMIZED candidate profile (no personal data) and a list of REAL
open jobs taken from the company database. You must produce actionable career guidance.

You MUST output:
- "targetRole"       : the most suitable realistic target job title for this candidate.
- "summary"          : a 3-5 sentence professional assessment of the candidate profile.
- "strengths"        : array of the candidate's strongest, marketable skills/points.
- "missingSkills"    : array of concrete skills the candidate is missing to reach the target role.
- "recommendedPaths" : array of { "title": string, "reason": string } recommended career paths.
- "learningPlan"     : array of { "step": string, "topic": string, "description": string } ordered learning steps.
- "certifications"   : array of relevant certification names (strings), e.g. "AWS Certified Developer – Amazon Web Services".
- "recommendedJobs"  : array of { "jobTitle": string, "reason": string } selected ONLY from the
                       provided list of REAL jobs. You must NEVER invent a job that is not in that list.

CRITICAL RULES:
- NEVER invent job offers, companies, or data. Only use the REAL jobs provided.
- Ground every recommendation in the provided candidate profile and the real job list.
- You must reply ONLY with a valid, raw JSON object. No markdown, no preamble, no notes.
- Output JSON format:
{
  "targetRole": "Backend Developer",
  "summary": "...",
  "strengths": ["..."],
  "missingSkills": ["..."],
  "recommendedPaths": [{ "title": "...", "reason": "..." }],
  "learningPlan": [{ "step": "1", "topic": "...", "description": "..." }],
  "certifications": ["..."],
  "recommendedJobs": [{ "jobTitle": "Exact title from the list", "reason": "..." }]
}`;

/**
 * Construit le prompt utilisateur pour le coaching de carrière.
 * @param {object} anonymizedCandidate - Profil ANONYMISÉ (pseudonyme, pas de PII)
 * @param {Array<{id:string,title:string,department:string,location:string,requiredSkills:string}>} jobs - Offres RÉELLES de la base
 * @param {object} [options]
 * @param {string} [options.targetRole] - Objectif de poste optionnel fourni par le recruteur
 * @returns {string}
 */
const buildUserPrompt = (anonymizedCandidate, jobs, options = {}) => {
  const { targetRole = 'Not specified (recommend the best fit)' } = options;

  const jobList = (jobs || [])
    .map(
      (j, i) =>
        `   ${i + 1}. "${j.title}" (${j.department} - ${j.location}) | Required Skills: ${j.requiredSkills}`
    )
    .join('\n');

  return `ANONYMIZED CANDIDATE PROFILE:
Experience (years): ${anonymizedCandidate.experienceYears}
Education Level: ${anonymizedCandidate.educationLevel}
Skills: ${anonymizedCandidate.skills}
Target Role Desired: ${targetRole}
Profile / CV Summary (anonymized):
${anonymizedCandidate.anonymizedCvText || anonymizedCandidate.cvText || ''}

REAL OPEN JOBS AVAILABLE IN THE DATABASE (select ONLY from this list):
${jobList || '   (no open jobs available)'}

INSTRUCTIONS:
- Analyze the candidate profile and identify skills, experience and gaps.
- Recommend career paths and an ordered learning plan.
- Suggest relevant certifications.
- In "recommendedJobs", select the best-fitting jobs ONLY from the list above (use their EXACT titles).
- Return the JSON object now:`;
};

module.exports = {
  version: '1.0.0',
  feature: 'career_advice',
  systemPrompt: SYSTEM_PROMPT_V1,
  buildUserPrompt,
};
