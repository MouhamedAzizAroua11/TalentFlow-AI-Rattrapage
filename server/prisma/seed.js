/**
 * ====================================================
 * TalentFlow Database Seeding (IDEMPOTENT & ADDITIF)
 * server/prisma/seed.js
 *
 * ⚠️  Ce seed est RÉEXÉCUTABLE SANS DOUBLONS et NE SUPPRIME AUCUNE DONNÉE.
 *     - Aucun `deleteMany` : les enregistrements existants sont préservés.
 *     - Utilisateurs : les comptes existants ne sont jamais modifiés
 *       (mot de passe inclus) ; seuls les comptes de démo manquants sont créés.
 *     - Offres (10), candidats (20) et candidatures (30) sont créés s'ils
 *       n'existent pas déjà (déduplication par titre / email / paire unique).
 *
 *     Peut donc être relancé autant de fois que nécessaire sans effet de bord.
 * ====================================================
 */
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

// ------------------------------------------------------------------
// 1. Utilisateurs de démonstration (ADMIN + RECRUITER)
//    Créés uniquement s'ils n'existent pas. Mots de passe jamais modifiés.
// ------------------------------------------------------------------
const DEMO_USERS = [
  {
    name: 'Eya Ezdine',
    email: 'admin@talentflow.com',
    password: 'admin123',
    role: 'ADMIN',
  },
  {
    name: 'Alex Mercer',
    email: 'recruiter@talentflow.com',
    password: 'recruiter123',
    role: 'RECRUITER',
  },
];

// ------------------------------------------------------------------
// 2. Les 10 offres d'emploi demandées
// ------------------------------------------------------------------
const JOB_DEFS = [
  {
    title: 'Full Stack Developer',
    department: 'Engineering',
    location: 'Remote',
    requiredSkills: 'JavaScript, React, Node.js, Express, SQL, REST APIs',
    status: 'OPEN',
    description:
      'Join our product team as a Full Stack Developer to design, build and ship end-to-end web features. You will work across the React front-end and the Node.js/Express back-end, modelling data in a relational database and exposing clean REST APIs used by thousands of users.',
  },
  {
    title: 'Angular Developer',
    department: 'Engineering',
    location: 'Hybrid (Tunis)',
    requiredSkills: 'Angular, TypeScript, RxJS, HTML, CSS, REST APIs',
    status: 'OPEN',
    description:
      'We are hiring an Angular Developer to craft rich, responsive single-page applications. You will build reusable components, manage complex application state with RxJS, and integrate secure REST APIs while collaborating closely with UX designers.',
  },
  {
    title: 'Java Spring Boot Developer',
    department: 'Engineering',
    location: 'On-site (Paris)',
    requiredSkills: 'Java, Spring Boot, Hibernate, MySQL, REST APIs, Docker',
    status: 'OPEN',
    description:
      'As a Java Spring Boot Developer you will design robust microservices and business APIs. You will model domain entities with Hibernate, optimise MySQL queries, and package services with Docker for reliable deployments.',
  },
  {
    title: 'React Developer',
    department: 'Engineering',
    location: 'Remote',
    requiredSkills: 'React, TypeScript, Tailwind CSS, Vite, Redux, Jest',
    status: 'OPEN',
    description:
      'We are looking for a React Developer passionate about performance and clean UI architecture. You will build modular component libraries with Tailwind CSS, optimize rendering, and write reliable unit tests.',
  },
  {
    title: 'DevOps Engineer',
    department: 'Infrastructure',
    location: 'Remote',
    requiredSkills: 'AWS, Kubernetes, Terraform, Docker, CI/CD, Linux',
    status: 'OPEN',
    description:
      'Drive our cloud platform as a DevOps Engineer. You will automate CI/CD pipelines, manage Kubernetes clusters on AWS, codify infrastructure with Terraform, and ensure high availability and rapid recovery.',
  },
  {
    title: 'Data Analyst',
    department: 'Data',
    location: 'Remote',
    requiredSkills: 'SQL, Python, Power BI, Excel, Statistics, ETL',
    status: 'OPEN',
    description:
      'As a Data Analyst you will transform raw data into actionable insights. You will write advanced SQL, build dashboards in Power BI, automate ETL jobs with Python and communicate findings to business stakeholders.',
  },
  {
    title: 'UI/UX Designer',
    department: 'Design',
    location: 'Hybrid (London)',
    requiredSkills: 'Figma, User Research, Design Systems, Prototyping, UI/UX Design',
    status: 'OPEN',
    description:
      'We are seeking a UI/UX Designer to shape intuitive experiences for our recruitment platform. You will run user research, build design systems in Figma and deliver high-fidelity prototypes ready for engineering.',
  },
  {
    title: 'Mobile Flutter Developer',
    department: 'Engineering',
    location: 'Remote',
    requiredSkills: 'Flutter, Dart, REST APIs, State Management, Firebase',
    status: 'OPEN',
    description:
      'Build delightful cross-platform mobile apps as a Flutter Developer. You will architect reusable widgets in Dart, integrate REST APIs, manage application state and ship to both iOS and Android stores.',
  },
  {
    title: 'Cybersecurity Engineer',
    department: 'Security',
    location: 'On-site (Berlin)',
    requiredSkills: 'Penetration Testing, SIEM, ISO 27001, Network Security, Linux',
    status: 'OPEN',
    description:
      'Protect our systems as a Cybersecurity Engineer. You will perform penetration tests, monitor threats through SIEM tooling, enforce ISO 27001 practices and harden both cloud and on-premise infrastructure.',
  },
  {
    title: 'Software Tester',
    department: 'Quality Assurance',
    location: 'Remote',
    requiredSkills: 'Selenium, Cypress, JUnit, Test Automation, SQL',
    status: 'OPEN',
    description:
      'Ensure the quality of our releases as a Software Tester. You will design test plans, automate end-to-end scenarios with Cypress and Selenium, and collaborate with developers to prevent regressions.',
  },
];

// ------------------------------------------------------------------
// 3. Les 20 candidats
//    Emails uniques et stables (déduplication).
// ------------------------------------------------------------------
const CANDIDATE_DEFS = [
  { name: 'Sarah Connor', email: 'sarah.connor@talentflow-demo.dev', phone: '+1-555-0144', experienceYears: 7, skills: 'React, Node.js, TypeScript, PostgreSQL, Docker, GraphQL', educationLevel: "Master's Degree", role: 'Senior Full Stack Engineer', city: 'San Francisco, USA' },
  { name: 'David Kim', email: 'david.kim@talentflow-demo.dev', phone: '+1-555-0288', experienceYears: 5, skills: 'AWS, Kubernetes, Terraform, Docker, CI/CD, Linux', educationLevel: "Bachelor's Degree", role: 'Cloud & DevOps Engineer', city: 'Seattle, USA' },
  { name: 'Elena Rostova', email: 'elena.rostova@talentflow-demo.dev', phone: '+44-20-7946-0192', experienceYears: 6, skills: 'Figma, UI/UX Design, Design Systems, User Research, Prototyping', educationLevel: "Master's Degree", role: 'Principal Product Designer', city: 'London, UK' },
  { name: 'Marcus Vance', email: 'marcus.vance@talentflow-demo.dev', phone: '+1-555-0391', experienceYears: 9, skills: 'Java, Spring Boot, Hibernate, PostgreSQL, Redis, Microservices', educationLevel: "Master's Degree", role: 'Backend Architect', city: 'Sacramento, USA' },
  { name: 'Chloe Dubois', email: 'chloe.dubois@talentflow-demo.dev', phone: '+33-1-42-68-55-00', experienceYears: 4, skills: 'React, Vite, Tailwind CSS, TypeScript, Redux, Jest', educationLevel: "Master's Degree", role: 'Front-End Developer', city: 'Paris, France' },
  { name: 'Tariq Al-Mansoor', email: 'tariq.mansoor@talentflow-demo.dev', phone: '+971-4-312-8899', experienceYears: 5, skills: 'Python, SQL, Power BI, Statistics, ETL, Pandas', educationLevel: 'PhD', role: 'Data Analyst & AI Researcher', city: 'Dubai, UAE' },
  { name: 'Amina Ben Salah', email: 'amina.bensalah@talentflow-demo.dev', phone: '+216-71-234-567', experienceYears: 3, skills: 'Angular, TypeScript, RxJS, HTML, CSS, REST APIs', educationLevel: "Master's Degree", role: 'Front-End Angular Developer', city: 'Tunis, Tunisia' },
  { name: 'Youssef Trabelsi', email: 'youssef.trabelsi@talentflow-demo.dev', phone: '+216-70-111-222', experienceYears: 6, skills: 'Java, Spring Boot, MySQL, Hibernate, Docker, REST APIs', educationLevel: "Engineering Diploma", role: 'Java Backend Engineer', city: 'Sousse, Tunisia' },
  { name: 'Lina Haddad', email: 'lina.haddad@talentflow-demo.dev', phone: '+961-1-345-678', experienceYears: 4, skills: 'Flutter, Dart, Firebase, REST APIs, State Management', educationLevel: "Bachelor's Degree", role: 'Mobile Flutter Developer', city: 'Beirut, Lebanon' },
  { name: 'Omar Cherif', email: 'omar.cherif@talentflow-demo.dev', phone: '+212-5-22-33-44', experienceYears: 8, skills: 'Penetration Testing, SIEM, ISO 27001, Linux, Network Security', educationLevel: "Master's Degree", role: 'Cybersecurity Engineer', city: 'Casablanca, Morocco' },
  { name: 'Sofia Moretti', email: 'sofia.moretti@talentflow-demo.dev', phone: '+39-06-1234-5678', experienceYears: 5, skills: 'Selenium, Cypress, JUnit, Test Automation, SQL', educationLevel: "Bachelor's Degree", role: 'QA Automation Engineer', city: 'Rome, Italy' },
  { name: 'Karim Bouazizi', email: 'karim.bouazizi@talentflow-demo.dev', phone: '+216-73-987-654', experienceYears: 2, skills: 'JavaScript, React, Node.js, Express, MongoDB, Git', educationLevel: "Bachelor's Degree", role: 'Full Stack Developer', city: 'Sfax, Tunisia' },
  { name: 'Hannah Weber', email: 'hannah.weber@talentflow-demo.dev', phone: '+49-30-1234-5678', experienceYears: 7, skills: 'AWS, Kubernetes, Terraform, Docker, CI/CD, Prometheus', educationLevel: "Master's Degree", role: 'Senior DevOps Engineer', city: 'Berlin, Germany' },
  { name: 'Diego Fernandez', email: 'diego.fernandez@talentflow-demo.dev', phone: '+34-91-123-4567', experienceYears: 3, skills: 'Python, SQL, Power BI, Excel, ETL, Tableau', educationLevel: "Bachelor's Degree", role: 'Data Analyst', city: 'Madrid, Spain' },
  { name: 'Priya Nair', email: 'priya.nair@talentflow-demo.dev', phone: '+91-22-1234-5678', experienceYears: 6, skills: 'React, Next.js, TypeScript, Tailwind CSS, GraphQL', educationLevel: "Master's Degree", role: 'Senior React Developer', city: 'Mumbai, India' },
  { name: 'Lucas Martin', email: 'lucas.martin@talentflow-demo.dev', phone: '+33-4-91-22-33-44', experienceYears: 5, skills: 'Figma, UI/UX Design, Wireframing, Prototyping, User Research', educationLevel: "Master's Degree", role: 'UI/UX Designer', city: 'Lyon, France' },
  { name: 'Nour El Houda', email: 'nour.elhouda@talentflow-demo.dev', phone: '+216-71-555-777', experienceYears: 4, skills: 'Flutter, Dart, Firebase, Kotlin, REST APIs', educationLevel: "Engineering Diploma", role: 'Mobile Engineer', city: 'Tunis, Tunisia' },
  { name: 'Adam Smith', email: 'adam.smith@talentflow-demo.dev', phone: '+1-202-555-0175', experienceYears: 10, skills: 'Java, Spring Boot, Microservices, Kafka, PostgreSQL, AWS', educationLevel: 'PhD', role: 'Principal Java Engineer', city: 'Washington, USA' },
  { name: 'Fatma Gharbi', email: 'fatma.gharbi@talentflow-demo.dev', phone: '+216-74-333-999', experienceYears: 2, skills: 'Angular, TypeScript, HTML, CSS, RxJS, Git', educationLevel: "Bachelor's Degree", role: 'Junior Angular Developer', city: 'Tunis, Tunisia' },
  { name: 'Mehdi Khelifi', email: 'mehdi.khelifi@talentflow-demo.dev', phone: '+216-75-444-888', experienceYears: 3, skills: 'Selenium, Cypress, Test Automation, SQL, JUnit', educationLevel: "Bachelor's Degree", role: 'Software Tester', city: 'Monastir, Tunisia' },
];

const APPLICATION_STATUSES = ['NEW', 'SCREENING', 'INTERVIEW', 'OFFER', 'REJECTED'];

const STATUS_NOTES = {
  NEW: 'Inbound application received via the careers portal. Resume uploaded.',
  SCREENING: 'Passed the initial recruiter screening call; salary expectations verified.',
  INTERVIEW: 'Technical interview completed with a strong system design score.',
  OFFER: 'Formal job offer extended; awaiting candidate sign-off.',
  REJECTED: 'Profile does not match the seniority band for this role.',
};

// Construit un texte de CV réaliste à partir des données du candidat.
const buildCvText = (c) => `${c.name}
Address: ${c.city}
Email: ${c.email} | Phone: ${c.phone}

PROFESSIONAL SUMMARY:
${c.role} with ${c.experienceYears} years of hands-on experience specializing in ${c.skills}.

KEY COMPETENCIES:
${c.skills}

EDUCATION:
${c.educationLevel}`;

async function main() {
  console.log('🌱 TalentFlow seed (idempotent, non destructif) — démarrage...');

  // 1. Utilisateurs de démo (création uniquement si absents ; jamais modifiés)
  for (const u of DEMO_USERS) {
    const existing = await prisma.user.findUnique({ where: { email: u.email } });
    if (existing) {
      console.log(`👤 Utilisateur déjà présent (inchangé) : ${u.email} [${existing.role}]`);
      continue;
    }
    const passwordHash = await bcrypt.hash(u.password, 10);
    await prisma.user.create({
      data: { name: u.name, email: u.email, password: passwordHash, role: u.role },
    });
    console.log(`👤 Utilisateur créé : ${u.email} [${u.role}]`);
  }

  // 2. Offres (déduplication par titre)
  const jobIdByTitle = {};
  for (const def of JOB_DEFS) {
    let job = await prisma.job.findFirst({ where: { title: def.title } });
    if (!job) {
      job = await prisma.job.create({ data: def });
      console.log(`💼 Offre créée : ${def.title}`);
    } else {
      console.log(`💼 Offre déjà présente (inchangée) : ${def.title}`);
    }
    jobIdByTitle[def.title] = job.id;
  }

  // 3. Candidats (déduplication par email)
  const candidateIdByEmail = {};
  for (const c of CANDIDATE_DEFS) {
    let cand = await prisma.candidate.findUnique({ where: { email: c.email } });
    if (!cand) {
      cand = await prisma.candidate.create({
        data: {
          name: c.name,
          email: c.email,
          phone: c.phone,
          experienceYears: c.experienceYears,
          skills: c.skills,
          educationLevel: c.educationLevel,
          cvText: buildCvText(c),
        },
      });
      console.log(`👥 Candidat créé : ${c.name}`);
    } else {
      console.log(`👥 Candidat déjà présent (inchangé) : ${c.name}`);
    }
    candidateIdByEmail[c.email] = cand.id;
  }

  // 4. Candidatures (30) — 3 candidats distincts par offre, statuts variés.
  //    Déduplication via la contrainte unique (candidateId, jobId).
  const createdJobTitles = Object.keys(jobIdByTitle);
  let appCreated = 0;
  let appSkipped = 0;
  let planIndex = 0;

  for (let jobIdx = 0; jobIdx < createdJobTitles.length; jobIdx++) {
    const jobTitle = createdJobTitles[jobIdx];
    const jobId = jobIdByTitle[jobTitle];

    for (let k = 0; k < 3; k++) {
      const candidate = CANDIDATE_DEFS[(jobIdx * 3 + k * 7) % CANDIDATE_DEFS.length];
      const candidateId = candidateIdByEmail[candidate.email];
      const status = APPLICATION_STATUSES[planIndex % APPLICATION_STATUSES.length];
      planIndex++;

      const exists = await prisma.application.findUnique({
        where: { candidateId_jobId: { candidateId, jobId } },
      });

      if (exists) {
        appSkipped++;
        continue;
      }

      await prisma.application.create({
        data: { candidateId, jobId, status, notes: STATUS_NOTES[status] },
      });
      appCreated++;
    }
  }

  console.log(`📋 Candidatures : ${appCreated} créées, ${appSkipped} déjà présentes.`);

  const counts = {
    users: await prisma.user.count(),
    jobs: await prisma.job.count(),
    candidates: await prisma.candidate.count(),
    applications: await prisma.application.count(),
  };
  console.log('📊 Totaux actuels:', counts);
  console.log('\n✨ Seed terminé sans aucune suppression de données.\n');
}

main()
  .catch((e) => {
    console.error('❌ Seed échoué :', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
