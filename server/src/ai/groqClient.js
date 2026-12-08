/**
 * ====================================================
 * TalentFlow AI Client - Groq (API compatible OpenAI)
 * server/src/ai/groqClient.js
 *
 * Point d'entrée UNIQUE pour tous les appels IA de TalentFlow.
 * Fournisseur : Groq (https://api.groq.com/openai/v1) via le SDK `openai`.
 * Remplace l'ancien client Anthropic (server/src/ai/claudeClient.js).
 *
 * Règles du projet conservées :
 *   - R2 : validation Zod de la sortie + 1 seul retry si JSON invalide.
 *   - R3 : timeout 15s (AbortController) + gestion 429 / 401 / réseau.
 *   - R4 : prompts versionnés inchangés (src/ai/prompts).
 * ====================================================
 */
const OpenAI = require('openai');

const GROQ_BASE_URL = process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1';
const DEFAULT_MODEL = process.env.AI_MODEL || 'openai/gpt-oss-120b';
const TIMEOUT_MS = parseInt(process.env.AI_TIMEOUT_MS, 10) || 15000;

/**
 * Extracts and cleans JSON string from LLM completion text.
 */
const cleanJsonString = (raw) => {
  if (!raw) return '';
  let cleaned = raw.trim();
  // Strip markdown codeblocks ```json ... ``` if the model accidentally wrapped it
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.replace(/^```json\s*/, '').replace(/\s*```$/, '');
  } else if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```\s*/, '').replace(/\s*```$/, '');
  }
  return cleaned.trim();
};

/**
 * Deterministic fallback generator for development/demo when no real Groq key is active.
 * Extracts the candidate's actual qualifications from promptText to produce unique,
 * personalized assessments tailored to the specific candidate and job.
 */
const generateSimulatedResponse = (feature, promptText = '') => {
  // Extract candidate skills from prompt
  const skillsMatch = promptText.match(/Technical Skills:\s*([^\n\r]+)/i);
  const rawSkills = skillsMatch ? skillsMatch[1] : '';
  const skills = rawSkills
    ? rawSkills.split(',').map((s) => s.trim()).filter(Boolean)
    : ['Software Engineering', 'System Architecture', 'Agile'];

  // Extract years of experience
  const expMatch = promptText.match(/Years of Professional Experience:\s*(\d+)/i);
  const expYears = expMatch ? parseInt(expMatch[1], 10) : 3;

  // Extract education level
  const eduMatch = promptText.match(/Education Level:\s*([^\n\r]+)/i);
  const education = eduMatch ? eduMatch[1].trim() : "Bachelor's Degree";

  // Extract job info if matching or questions
  const jobTitleMatch = promptText.match(/(?:Target Job Title|Job Title):\s*([^\n\r]+)/i);
  const jobTitle = jobTitleMatch ? jobTitleMatch[1].trim() : 'Software Engineer';

  const jobSkillsMatch = promptText.match(/Required Skills:\s*([^\n\r]+)/i);
  const rawJobSkills = jobSkillsMatch ? jobSkillsMatch[1] : '';
  const jobSkills = rawJobSkills
    ? rawJobSkills.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  const topSkills = skills.slice(0, 4);
  const primarySkill = topSkills[0] || 'Modern Engineering';
  const secondarySkill = topSkills[1] || 'System Architecture';

  if (feature === 'candidate_summary') {
    const s1 = expYears > 5
      ? `Senior engineering profile offering ${expYears} years of progressive experience with strong specialization in ${primarySkill} and ${secondarySkill}.`
      : `Promising software engineer with ${expYears} years of practical experience focusing primarily on ${primarySkill} and ${secondarySkill}.`;
    const s2 = `Demonstrates consistent delivery across modern web systems, database design, and collaborative development environments.`;
    const s3 = `Holds a ${education} and exhibits the technical aptitude to make an immediate impact on core engineering objectives.`;

    const keywords = Array.from(new Set([...topSkills, primarySkill, secondarySkill, 'System Design', 'Agile Delivery'])).slice(0, 6);

    return {
      summary: `${s1} ${s2} ${s3}`,
      keywords,
    };
  }

  if (feature === 'candidate_job_matching') {
    // Calculate realistic dynamic score based on skill overlap
    const candidateSkillsLower = skills.map((s) => s.toLowerCase());
    const matchedSkills = jobSkills.filter((js) =>
      candidateSkillsLower.some((cs) => cs.includes(js.toLowerCase()) || js.toLowerCase().includes(cs))
    );
    const missingSkills = jobSkills.filter(
      (js) => !candidateSkillsLower.some((cs) => cs.includes(js.toLowerCase()) || js.toLowerCase().includes(cs))
    );

    const baseScore = jobSkills.length > 0
      ? Math.min(95, Math.max(55, Math.round((matchedSkills.length / jobSkills.length) * 100)))
      : Math.min(92, 70 + expYears * 3);

    const strengths = matchedSkills.length > 0
      ? [
          `Strong demonstrable background in ${matchedSkills.slice(0, 3).join(', ')} directly addressing role requirements.`,
          `${expYears} years of verified industry experience backed by a ${education}.`,
        ]
      : [
          `Solid foundation in ${primarySkill} and related web application patterns.`,
          `${expYears} years of hands-on experience and good problem-solving foundation.`,
        ];

    const gaps = missingSkills.length > 0
      ? [
          `Less declared production exposure to ${missingSkills.slice(0, 2).join(', ')}, which should be probed in technical rounds.`,
        ]
      : [
          `No critical skill gaps identified against declared prerequisites for ${jobTitle}.`,
        ];

    const recommendation = baseScore >= 75
      ? `Strong fit for ${jobTitle} with ${baseScore}% requirement coverage. Recommended to schedule immediate technical interview.`
      : `Moderate fit for ${jobTitle} (${baseScore}%). Recommended for exploratory technical screen focusing on skill gap areas.`;

    return {
      score: baseScore,
      strengths,
      gaps,
      recommendation,
    };
  }

  if (feature === 'interview_questions') {
    return {
      questions: [
        {
          question: `How have you leveraged ${primarySkill} in your past projects to architect resilient, scalable systems?`,
          category: 'Technical Architecture',
          rationale: `Directly assesses deep hands-on expertise in the candidate's primary domain of ${primarySkill}.`,
        },
        {
          question: `Can you walk us through a challenging debugging incident involving ${secondarySkill} or distributed data stores?`,
          category: 'Problem Solving',
          rationale: `Evaluates systematic troubleshooting methodology and technical composure under pressure.`,
        },
        {
          question: `What approach do you take when integrating new tools or requirements into a production ${jobTitle} workflow?`,
          category: 'Adaptability & Growth',
          rationale: `Probes speed of learning and engineering agility for requirements beyond core competencies.`,
        },
        {
          question: `How do you ensure data integrity, schema validation, and secure authentication across client-server boundaries?`,
          category: 'System Design & Security',
          rationale: `Tests security awareness, API contract discipline, and foundational system design standards.`,
        },
        {
          question: `Describe a scenario where you collaborated with cross-functional stakeholders to deliver an ambitious engineering milestone.`,
          category: 'Behavioral & Leadership',
          rationale: `Validates communication efficacy, teamwork ethic, and alignment with modern agile practices.`,
        },
      ],
    };
  }

  if (feature === 'interview_assistant_questions') {
    const jobTitleSelf = (promptText.match(/Title:\s*([^\n\r]+)/i) || [])[1] || jobTitle;
    const reqSkills = (promptText.match(/Required Skills:\s*([^\n\r]+)/i) || [])[1] || '';
    const skillList = reqSkills ? reqSkills.split(',').map((s) => s.trim()).filter(Boolean) : [];
    const countMatch = promptText.match(/Generate EXACTLY (\d+) interview questions/i);
    const count = countMatch ? Math.min(20, Math.max(1, parseInt(countMatch[1], 10))) : 8;
    const categoriesCycle = ['Technical', 'Behavioral', 'Situational', 'HR'];
    const diffCycle = ['Easy', 'Medium', 'Hard'];

    const questions = Array.from({ length: count }).map((_, i) => {
      const skill = skillList[i % (skillList.length || 1)] || 'core engineering';
      const category = categoriesCycle[i % categoriesCycle.length];
      const difficulty = diffCycle[i % diffCycle.length];
      const prompts = {
        Technical: `For the "${jobTitleSelf}" role, explain in depth how you apply ${skill} in production systems and the trade-offs you manage.`,
        Behavioral: `Tell us about a time you used ${skill} while collaborating in a team; what was your contribution and the outcome?`,
        Situational: `Imagine a tight deadline on a "${jobTitleSelf}" project requiring ${skill}. How would you prioritize and deliver?`,
        HR: `What motivates you to pursue the "${jobTitleSelf}" position, and how does ${skill} fit your career goals?`,
      };
      return {
        question: prompts[category],
        category,
        difficulty,
        suggestedAnswer: `A strong answer shows concrete, measurable experience with ${skill}: context, the specific actions taken, the trade-offs considered, and the quantified impact delivered.`,
        evaluationCriteria: `Look for: a real example involving ${skill}, structured reasoning (context/action/result), awareness of trade-offs, and measurable outcomes.`,
        relatedSkill: skill,
      };
    });

    return { questions };
  }

  if (feature === 'career_advice') {
    const candSkillsRaw = (promptText.match(/Skills:\s*([^\n\r]+)/i) || [])[1] || '';
    const candSkills = candSkillsRaw
      ? candSkillsRaw.split(',').map((s) => s.trim()).filter(Boolean)
      : skills;
    const expM = promptText.match(/Experience \(years\):\s*(\d+)/i);
    const exp = expM ? parseInt(expM[1], 10) : expYears;
    const eduM = promptText.match(/Education Level:\s*([^\n\r]+)/i);
    const edu = eduM ? eduM[1].trim() : education;

    // Parse the REAL jobs list injected into the prompt (never invent jobs)
    const jobRegex = /^\s*\d+\.\s*"([^"]+)"\s*\(([^)]*)\)\s*\|\s*Required Skills:\s*([^\n\r]+)/gim;
    const realJobs = [];
    let m;
    while ((m = jobRegex.exec(promptText)) !== null) {
      realJobs.push({
        title: m[1].trim(),
        meta: m[2].trim(),
        skills: m[3].split(',').map((s) => s.trim()).filter(Boolean),
      });
    }

    const candLower = candSkills.map((s) => s.toLowerCase());
    const jobSkillPool = [];
    realJobs.forEach((j) => j.skills.forEach((s) => { if (!jobSkillPool.includes(s)) jobSkillPool.push(s); }));
    const missing = jobSkillPool
      .filter((s) => !candLower.some((c) => c.includes(s.toLowerCase()) || s.toLowerCase().includes(c)))
      .slice(0, 5);

    const recommendedJobs = realJobs.slice(0, 3).map((j) => ({
      jobTitle: j.title,
      reason: `Your background in ${candSkills.slice(0, 2).join(' and ') || 'software engineering'} aligns with the required skills (${j.skills.slice(0, 3).join(', ')}).`,
    }));

    const target = realJobs[0] ? realJobs[0].title : (jobTitle || 'Senior Software Engineer');

    return {
      targetRole: target,
      summary: `Candidate has ${exp} years of experience with strengths in ${candSkills.slice(0, 3).join(', ') || 'software engineering'}, holding a ${edu}. The profile shows solid technical foundations with clear room to grow toward ${target}.`,
      strengths: candSkills.slice(0, 4).length ? candSkills.slice(0, 4) : ['Problem solving', 'Software delivery'],
      missingSkills: missing,
      recommendedPaths: [
        { title: `Advance toward ${target}`, reason: 'Directly matches the strongest skill overlap with the current open roles.' },
        { title: 'Broaden full-stack and cloud exposure', reason: 'Increases versatility and market value across the available positions.' },
      ],
      learningPlan: [
        { step: '1', topic: missing[0] || 'Advanced system architecture', description: `Build practical projects to master ${missing[0] || 'scalable system design'}.` },
        { step: '2', topic: missing[1] || 'Cloud & DevOps', description: `Get hands-on with ${missing[1] || 'CI/CD pipelines and cloud deployment'}.` },
        { step: '3', topic: 'Interview readiness', description: 'Prepare behavioral and system design interview narratives grounded in real impact.' },
      ],
      certifications: [
        'AWS Certified Developer – Amazon Web Services',
        'Professional Scrum Master I (PSM I)',
        'Docker Certified Associate',
      ],
      recommendedJobs,
    };
  }

  if (feature === 'job_offer_generation') {
    // Analyse uniquement la requête libre du recruteur (balises <recruiter_request>),
    // afin de produire une offre déterministe et cohérente.
    const reqMatch =
      promptText.match(/<recruiter_request>\s*([\s\S]*?)\s*<\/recruiter_request>/i) ||
      promptText.match(/RECRUITER REQUEST:\s*"([\s\S]*?)"/i);
    const reqText = reqMatch ? reqMatch[1] : promptText;
    const offerLower = reqText.toLowerCase();

    // 1) Titre du poste
    const titleRules = [
      { kw: ['full stack', 'fullstack', 'full-stack'], title: 'Full Stack Developer' },
      { kw: ['angular'], title: 'Angular Developer' },
      { kw: ['spring boot', 'spring'], title: 'Java Spring Boot Developer' },
      { kw: ['react'], title: 'React Developer' },
      { kw: ['devops', 'ci/cd'], title: 'DevOps Engineer' },
      { kw: ['data analyst', 'data analysis'], title: 'Data Analyst' },
      { kw: ['ui/ux', 'ux designer', 'ui designer'], title: 'UI/UX Designer' },
      { kw: ['flutter'], title: 'Mobile Flutter Developer' },
      { kw: ['cyber', 'sécurité', 'securite', 'security'], title: 'Cybersecurity Engineer' },
      { kw: ['tester', 'testeur', 'qa '], title: 'Software Tester' },
    ];
    let offerTitle = null;
    for (const rule of titleRules) {
      if (rule.kw.some((k) => offerLower.includes(k))) {
        offerTitle = rule.title;
        break;
      }
    }
    if (!offerTitle) {
      const roleMatch = reqText.match(/\b(developer|engineer|designer|analyst|architect|manager|consultant)\b/i);
      offerTitle = roleMatch
        ? `${roleMatch[1][0].toUpperCase()}${roleMatch[1].slice(1).toLowerCase()}`
        : 'Software Engineer';
    }

    // 2) Compétences détectées dans la requête
    const KNOWN_SKILLS = [
      'Angular', 'Spring Boot', 'Java', 'MySQL', 'React', 'Node.js', 'TypeScript', 'JavaScript',
      'Python', 'PostgreSQL', 'MongoDB', 'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP',
      'Flutter', 'Dart', 'Kotlin', 'Swift', 'Vue.js', 'Next.js', 'Express', 'NestJS',
      'GraphQL', 'REST', 'SQL', 'Redis', 'Git', 'CI/CD', 'Terraform', 'Linux',
      'Figma', 'Tailwind CSS', 'HTML', 'CSS', 'Hibernate', 'Microservices', 'Snowflake',
      'Spark', 'Airflow', 'Tableau', 'Power BI', 'Pandas', 'TensorFlow', 'PyTorch',
      'Selenium', 'Cypress', 'Jest', 'JUnit', 'Penetration Testing', 'SIEM', 'ISO 27001',
    ];
    const detectedSkills = KNOWN_SKILLS.filter((s) => offerLower.includes(s.toLowerCase()));
    const offerSkills = detectedSkills.length
      ? Array.from(new Set(detectedSkills))
      : ['Communication', 'Problem Solving', 'Teamwork'];

    // 3) Expérience requise
    const expReqMatch = offerLower.match(/(\d+)\s*\+?\s*(?:ans|an|years?|year)/);
    const offerYears = expReqMatch ? parseInt(expReqMatch[1], 10) : null;
    const offerExperienceLevel = offerYears ? `${offerYears}+ years` : 'Mid-level (2-4 years)';

    // 4) Lieu
    const cityMap = [
      { kw: ['tunis'], value: 'Tunis, Tunisia' },
      { kw: ['paris'], value: 'Paris, France' },
      { kw: ['london', 'londres'], value: 'London, UK' },
      { kw: ['berlin'], value: 'Berlin, Germany' },
      { kw: ['remote', 'télétravail', 'teletravail', 'distance'], value: 'Remote' },
    ];
    const cityHit = cityMap.find((c) => c.kw.some((k) => offerLower.includes(k)));
    const offerLocation = cityHit ? cityHit.value : 'Remote';

    // 5) Type de contrat
    const offerEmploymentType = offerLower.includes('stage') || offerLower.includes('intern')
      ? 'Internship'
      : offerLower.includes('freelance')
        ? 'Freelance'
        : offerLower.includes('part-time') || offerLower.includes('temps partiel')
          ? 'Part-time'
          : offerLower.includes('contract') || offerLower.includes('cdd')
            ? 'Contract'
            : 'Full-time';

    // 6) Niveau d'études
    const offerEducation = offerLower.includes('phd') || offerLower.includes('doctorat')
      ? 'PhD in a relevant field'
      : offerLower.includes('master')
        ? "Master's degree in Computer Science or equivalent"
        : offerLower.includes('ingénieur') || offerLower.includes('ingenieur')
          ? 'Engineering degree (Bac+5) or equivalent'
          : offerLower.includes('licence') || offerLower.includes('bachelor')
            ? "Bachelor's degree in Computer Science or equivalent"
            : "Bachelor's degree in Computer Science or equivalent";

    const topSkillText = offerSkills.slice(0, 3).join(', ');

    return {
      title: offerTitle,
      description: `We are looking for a ${offerTitle} to join our team${
        offerYears ? ` with at least ${offerYears} year(s) of experience` : ''
      }. You will work with ${topSkillText} and contribute to the delivery of high-quality, reliable software.`,
      responsibilities: [
        `Design, develop and maintain features as a ${offerTitle} using ${topSkillText}.`,
        'Collaborate with product managers, designers and engineers within an agile team.',
        'Write clean, tested and well-documented code following best practices.',
        'Participate in code reviews and continuously improve code quality.',
        'Troubleshoot, debug and upgrade existing systems.',
      ],
      requiredSkills: offerSkills,
      experienceLevel: offerExperienceLevel,
      educationRequirements: offerEducation,
      candidateProfile: `A proactive, detail-oriented ${offerTitle} with solid hands-on experience in ${topSkillText}. A strong team player, eager to learn, and committed to delivering reliable, well-tested software.`,
      employmentType: offerEmploymentType,
      location: offerLocation,
    };
  }

  throw new Error(`Unknown feature for simulation: ${feature}`);
};

/**
 * Execute a Groq chat completion with 15s AbortController timeout (R3) and a single
 * retry on invalid JSON (R2).
 *
 * @param {object} params
 * @param {string} params.systemPrompt
 * @param {string} params.userPrompt
 * @param {import('zod').ZodSchema} params.outputSchema
 * @param {string} params.featureName
 * @param {number} [params.temperature=0.2]
 * @param {number} [params.maxTokens=1000]
 * @returns {Promise<any>} Validated JSON response object
 */
const executeGroqCompletion = async ({
  systemPrompt,
  userPrompt,
  outputSchema,
  featureName,
  temperature = 0.2,
  maxTokens = 1000,
}) => {
  const apiKey = process.env.GROQ_API_KEY;

  // Rule R3: Detect missing API key
  const isKeyMissing = !apiKey || apiKey === 'your_groq_api_key_here';
  const isMockKey = apiKey === 'mock-key-development';

  if (isKeyMissing) {
    const error = new Error('Groq API key is not configured. Please configure GROQ_API_KEY in server/.env.');
    error.code = 'AI_CONFIG_ERROR';
    error.statusCode = 503;
    throw error;
  }

  // Development/test: return a validated, deterministic simulated response (no network call)
  if (isMockKey) {
    console.log(`[AI DEV SIMULATION] Generating deterministic schema-validated response for ${featureName}`);
    const simulated = generateSimulatedResponse(featureName, userPrompt);
    return outputSchema.parse(simulated);
  }

  const client = new OpenAI({
    apiKey,
    baseURL: GROQ_BASE_URL,
    maxRetries: 0,
  });
  const modelName = process.env.AI_MODEL || DEFAULT_MODEL;

  // Call Groq with a 15s AbortController timeout (Rule R3)
  const callWithTimeout = async (userContent) => {
    const controller = new AbortController();
    const timeoutHandle = setTimeout(() => {
      controller.abort();
    }, TIMEOUT_MS);

    try {
      const response = await client.chat.completions.create(
        {
          model: modelName,
          max_completion_tokens: maxTokens,
          temperature,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userContent },
          ],
        },
        { signal: controller.signal }
      );
      clearTimeout(timeoutHandle);
      return response;
    } catch (err) {
      clearTimeout(timeoutHandle);

      if (err.name === 'AbortError' || err.name === 'APIUserAbortError' || controller.signal.aborted) {
        const timeoutError = new Error(`AI request timed out after ${TIMEOUT_MS / 1000} seconds.`);
        timeoutError.code = 'AI_TIMEOUT';
        timeoutError.statusCode = 504;
        throw timeoutError;
      }

      const status = err.status || (err.response && err.response.status);

      if (status === 429) {
        const rateLimitError = new Error('Groq API rate limit or quota exceeded. Please try again shortly.');
        rateLimitError.code = 'AI_QUOTA_EXCEEDED';
        rateLimitError.statusCode = 429;
        throw rateLimitError;
      }

      if (status === 401 || status === 403) {
        const authError = new Error('Invalid Groq API key provided in server configuration.');
        authError.code = 'AI_CONFIG_ERROR';
        authError.statusCode = 502;
        throw authError;
      }

      const networkError = new Error(err.message || 'Groq API communication failure.');
      networkError.code = 'AI_NETWORK_ERROR';
      networkError.statusCode = 502;
      throw networkError;
    }
  };

  // Attempt 1: Call Groq API
  let rawText = '';
  const completion = await callWithTimeout(userPrompt);
  rawText = completion.choices?.[0]?.message?.content || '';

  // Rule R2: Parse and validate with Zod; retry ONCE on invalid JSON
  try {
    const cleaned = cleanJsonString(rawText);
    const parsed = JSON.parse(cleaned);
    return outputSchema.parse(parsed);
  } catch (initialError) {
    console.warn(`[RULE R2 RETRY] Attempt 1 produced invalid JSON output. Retrying once... Error: ${initialError.message}`);

    // Retry once with a corrective prompt (Rule R2)
    const correctivePrompt = `${userPrompt}\n\nIMPORTANT: Your previous output failed JSON validation: ${initialError.message}. Reply STRICTLY with raw JSON complying with the requested schema.`;

    try {
      const retryCompletion = await callWithTimeout(correctivePrompt);
      const retryRawText = retryCompletion.choices?.[0]?.message?.content || '';
      const retryCleaned = cleanJsonString(retryRawText);
      const retryParsed = JSON.parse(retryCleaned);
      return outputSchema.parse(retryParsed);
    } catch (retryError) {
      const finalError = new Error(
        `AI returned malformed or non-compliant output after retry: ${retryError.message}`
      );
      finalError.code = 'AI_INVALID_OUTPUT';
      finalError.statusCode = 502;
      throw finalError;
    }
  }
};

module.exports = {
  executeGroqCompletion,
  cleanJsonString,
  generateSimulatedResponse,
};
