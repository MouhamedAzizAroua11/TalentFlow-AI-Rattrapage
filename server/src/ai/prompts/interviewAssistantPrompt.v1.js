/**
 * ====================================================
 * Rule R4: Versioned AI Prompts - AI Interview Assistant (Module 1)
 * server/src/ai/prompts/interviewAssistantPrompt.v1.js
 *
 * Génération de questions d'entretien par OFFR E D'EMPLOI (sans candidat),
 * réparties en 4 catégories imposées, avec difficulté, réponse suggérée,
 * critères d'évaluation et compétence liée.
 * ====================================================
 */

const SYSTEM_PROMPT_V1 = `You are a senior technical recruiter and hiring manager.
A recruiter has selected a JOB OFFER only (no candidate profile is provided).
Your task is to generate personalized, high-quality interview questions tailored
strictly to that job offer (title, description, required technical skills, seniority).

Distribute the questions across EXACTLY these four categories:
- "Technical"   : hands-on technical knowledge of the required stack.
- "Behavioral"  : past behavior, teamwork, communication, culture fit.
- "Situational" : hypothetical scenarios (deadlines, conflict, trade-offs).
- "HR"          : motivation, career goals, salary/availability, soft skills.

For EVERY question you MUST provide:
- "question"           : the precise question to ask.
- "category"           : one of exactly ["Technical","Behavioral","Situational","HR"].
- "difficulty"         : one of exactly ["Easy","Medium","Hard"].
- "suggestedAnswer"    : a strong model answer the interviewer can compare against.
- "evaluationCriteria" : what to listen for to score the answer (a short checklist).
- "relatedSkill"       : the specific skill / competency the question targets.

CRITICAL INSTRUCTIONS:
- Questions MUST be relevant to the selected job offer and its required skills.
- Cover the required skills listed in the job offer; do not invent unrelated topics.
- You must reply ONLY with a valid, raw JSON object. No markdown, no preamble, no notes.
- Output JSON format:
{
  "questions": [
    {
      "question": "Question text here?",
      "category": "Technical",
      "difficulty": "Medium",
      "suggestedAnswer": "A strong answer would explain ...",
      "evaluationCriteria": "Look for: ...",
      "relatedSkill": "Spring Boot"
    }
  ]
}`;

/**
 * Construit le prompt utilisateur pour la génération de questions par offre.
 * @param {object} job - Offre issue de la base de données
 * @param {object} [options]
 * @param {number} [options.numQuestions=8]
 * @param {string[]} [options.categories]
 * @param {string}  [options.difficulty='Mixed']
 * @param {string}  [options.experienceLevel='Not specified']
 * @param {string[]} [options.excludeQuestions] - questions déjà présentes (éviter les doublons)
 * @returns {string}
 */
const buildUserPrompt = (job, options = {}) => {
  const {
    numQuestions = 8,
    categories = ['Technical', 'Behavioral', 'Situational', 'HR'],
    difficulty = 'Mixed',
    experienceLevel = 'Not specified',
    excludeQuestions = [],
  } = options;

  return `JOB OFFER:
Title: ${job.title}
Department: ${job.department}
Location: ${job.location}
Required Skills: ${job.requiredSkills}
Experience Level: ${experienceLevel}
Job Description:
${job.description}

INSTRUCTIONS:
- Generate EXACTLY ${numQuestions} interview questions.
- Target categories (may repeat): ${categories.join(', ')}.
- Target difficulty: ${difficulty}.
- The questions must be directly relevant to the required skills above.
${
  excludeQuestions.length > 0
    ? `- DO NOT repeat or paraphrase any of these already-generated questions:\n${excludeQuestions
        .map((q) => `   * ${q}`)
        .join('\n')}`
    : ''
}

Return the JSON object with the "questions" array now:`;
};

module.exports = {
  version: '1.0.0',
  feature: 'interview_assistant_questions',
  systemPrompt: SYSTEM_PROMPT_V1,
  buildUserPrompt,
};
