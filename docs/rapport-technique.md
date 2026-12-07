# Rapport Technique — TalentFlow AI (Session de Rattrapage 2026/2027)

> **Module** : AI for Software Engineering — ESPRIT — Année universitaire 2026/2027 — Session de Rattrapage
> **Projet** : TalentFlow — Plateforme web de recrutement augmentée par l'IA
> **Dépôt** : https://github.com/MouhamedAzizAroua11/TalentFlow-AI-Rattrapage
> **Contribution individuelle** : 2 modules IA (Interview Assistant + Career Advisor)
> **Auteur** : Aziz Aroua — `azizaroua69@gmail.com`

Ce document décrit le **code réellement écrit et testé** dans ce dépôt. Aucun résultat, prompt ou activité n'a été inventé. Les chiffres de tests sont issus d'exécutions réelles (voir [testing-report.md](./testing-report.md)).

---

## CHAPITRE 1 — INTRODUCTION

### 1.1 Présentation du projet
**TalentFlow** est une application web de gestion du recrutement développée en monorepo (backend `server` + frontend `client`). Elle couvre le cycle complet : publications d'offres (Jobs), profils candidats (Candidates), pipeline de candidatures (Applications) et tableau de bord RH (Dashboard), avec authentification JWT et contrôle d'accès par rôle (RBAC : `ADMIN`, `RECRUITER`).

### 1.2 Contexte
Le projet est un travail d'équipe initialement réalisé et maintenu par une collègue (voir [CONTRIBUTIONS.md](./CONTRIBUTIONS.md)). Dans le cadre de la **session de rattrapage** du module *AI for Software Engineering*, l'étudiant doit produire une **contribution individuelle** : **deux nouveaux modules IA**, sans dégrader ni dupliquer l'existant.

### 1.3 Problématique
Les recruteurs manquent d'outils pour :
1. préparer des **entretiens ciblés** adaptés à chaque offre ;
2. fournir un **coaching de carrière** aux candidats à partir de leur profil réel.

L'IA génératrice permet de produire ces contenus, mais introduit des risques : hallucinations (invention d'offres/compétences), fuite de données personnelles (PII), sorties JSON non conformes, et pannes d'API. La problématique est donc : **intégrer deux modules IA utiles, fiables et respectueux de la vie privée, en préservant intégralement l'application existante**.

### 1.4 Objectifs
- **Module 1 — AI Interview Assistant** : générer, éditer, régénérer et sauvegarder des questions d'entretien par offre.
- **Module 2 — AI Career Advisor** : analyser un candidat existant, recommander des parcours, un plan d'apprentissage, des certifications et **des offres réelles de la base**.
- Respecter les **règles IA du projet** : R1 (anonymisation PII), R2 (validation Zod + retry), R3 (timeout 15 s + gestion 429/401), R4 (prompts versionnés).
- **Ne rien casser** : préserver modules, endpoints, base de données et design existants.
- Livrer une application **testée, documentée et prête au déploiement**.

### 1.5 Intégration de l'IA dans le génie logiciel
La contribution illustre l'usage de l'IA **pendant** le développement (assistance au codage, débogage, génération de tests) **et comme fonctionnalité livrée** (les modules IA eux-mêmes). Le Chapitre 5 détaille l'usage réel de l'IA tout au long du cycle de vie.

---

## CHAPITRE 2 — ANALYSE DE L'EXISTANT

### 2.1 Présentation de TalentFlow
Monorepo **npm workspaces** :
- `server/` : API REST Node.js / Express / Prisma / SQLite.
- `client/` : SPA React 18 / Vite / Tailwind / React Router / Axios.

### 2.2 Architecture existante
```mermaid
graph TD
    A["React SPA (client)<br/>Vite + Tailwind"] -->|"axios /api"| B["Express API (server)"]
    B --> C["Prisma ORM"]
    C --> D[("SQLite")]
    B --> E["Service IA (claudeClient)"]
    E --> F["Anthropic Claude API"]
```

### 2.3 Technologies existantes
| Couche | Technologies |
|---|---|
| Frontend | React 18, Vite 5, Tailwind CSS 3, React Router 6, Axios, lucide-react |
| Backend | Node.js, Express 4, Prisma 5, SQLite, JWT (jsonwebtoken), bcryptjs, Zod 3, `@anthropic-ai/sdk` |
| Tests | Jest + Supertest (backend), Vitest + React Testing Library (frontend) |
| Déploiement | Render (`render.yaml`), Vercel (`client/vercel.json`) |

### 2.4 Modules existants (à préserver)
- **Authentification & RBAC** : `authController`, `authMiddleware` (`authenticateToken`, `requireRole`).
- **CRUD** : Offres, Candidats, Candidatures (+ pagination/filtres).
- **Dashboard RH** : KPI + graphiques.
- **3 endpoints IA existants** : `/api/ai/summary`, `/api/ai/match`, `/api/ai/questions` (assistant d'entretien **par candidat**, distinct du nouveau module).
- **Brique IA transverse** : `src/ai/anonymize.js` (R1), `src/ai/claudeClient.js` (R2/R3), `src/ai/schemas.js`, `src/ai/prompts/*` (R4).

### 2.5 Limites de l'existant
- Les questions d'entretien existantes dépendent d'un **candidat** (`/api/ai/questions`) et ne sont **pas persistées**.
- Aucun module de **conseil de carrière**.
- Aucune **sauvegarde** de sessions d'entretien ni de plans de carrière.

### 2.6 Besoins identifiés
| Besoin | Couvert par |
|---|---|
| Questions d'entretien par **offre** + persistance | Module 1 |
| Édition / régénération / suppression de questions | Module 1 |
| Coaching de carrière + offres réelles | Module 2 |
| Sauvegarde de sessions et de plans | Modules 1 & 2 |

### 2.7 Vérification anti-duplication
Les fonctionnalités demandées **n'existaient pas** : `/api/ai/questions` génère 5 questions **pour un candidat** sans persistance ; le nouveau Module 1 génère des questions **par offre** (4 catégories, difficulté, réponse suggérée, critères, compétence) **avec persistance**. Aucun doublon.

---

## CHAPITRE 3 — SPÉCIFICATION ET CONCEPTION

### 3.1 Besoins fonctionnels (nouveaux)
**Module 1 — Interview Assistant**
- Sélectionner une offre existante ; générer N questions (1–20) réparties en 4 catégories.
- Chaque question : texte, catégorie, difficulté, réponse suggérée, critères d'évaluation, compétence liée.
- Sauvegarder une session, la relire, ajouter/régénérer/éditer/supprimer des questions, supprimer la session.

**Module 2 — Career Advisor**
- Analyser un **candidat déjà en base** ; identifier forces et compétences manquantes.
- Recommander des parcours, un plan d'apprentissage ordonné, des certifications.
- Sélectionner des **offres réelles** de la base (jamais inventées).
- Sauvegarder / lister / relire / supprimer des plans de carrière.

### 3.2 Besoins non fonctionnels
| Code | Exigence |
|---|---|
| NFR-1 | Aucune PII (nom, email, téléphone) ne quitte le serveur vers l'IA (règle R1). |
| NFR-2 | Résilience IA : timeout 15 s, retry unique, gestion 429/401, dégradation propre (R2/R3). |
| NFR-3 | Isolation : accès réservé aux rôles `RECRUITER`/`ADMIN`, ressources cloisonnées par propriétaire. |
| NFR-4 | Compatibilité : aucune modification des endpoints IA existants, du schéma existant, du design. |

### 3.3 Architecture globale (vue logique)
```mermaid
graph LR
    subgraph Client
      UI1["InterviewAssistant.jsx"]
      UI2["CareerAdvisor.jsx"]
    end
    subgraph API["Express (server)"]
      R1["routes/interviewAssistantRoutes.js"]
      R2["routes/careerAdvisorRoutes.js"]
      C1["controllers/interviewAssistantController.js"]
      C2["controllers/careerAdvisorController.js"]
      SRV["ai/claudeClient.js"]
      AN["ai/anonymize.js"]
    end
    DB[("SQLite / Prisma")]
    CL["Anthropic Claude"]

    UI1 --> R1 --> C1
    UI2 --> R2 --> C2
    C1 --> SRV
    C2 --> AN --> SRV
    C1 --> DB
    C2 --> DB
    SRV --> CL
```

### 3.4 Architecture frontend
- Réutilisation des conventions existantes : composants `Modal`, `Layout`, `Pagination`, `AuthContext`, client Axios `api/client.js`.
- Deux nouvelles pages : `client/src/pages/InterviewAssistant.jsx`, `client/src/pages/CareerAdvisor.jsx`.
- Navigation : ajout d'une section « AI Modules » dans `Sidebar.jsx` (sans modifier les entrées existantes).
- Routage : deux routes ajoutées dans `App.jsx`.

### 3.5 Architecture backend
- **Aucune nouvelle couche** : on réutilise le modèle route → contrôleur → service IA → Prisma.
- Deux routeurs montés **avant** le routeur IA générique (voir §3.8) pour éviter un double passage d'authentification.
- Règle R1 appliquée à Module 2 via `anonymizeCandidate` avant tout appel au modèle.

### 3.6 Architecture IA
- Service IA réutilisé : `executeClaudeCompletion()` (prompt système + prompt utilisateur + schéma Zod + `featureName` + `maxTokens`).
- Deux **prompts versionnés** distincts (`v1`) — règle R4.
- Deux **schémas Zod** de sortie + schémas de validation d'entrée — règle R2.
- Nouvelle branche de simulation déterministe (`interview_assistant_questions`, `career_advice`) dans `generateSimulatedResponse` — **utilisée uniquement lorsque la clé vaut `mock-key-development`** (tests automatisés), jamais en production.

### 3.7 Architecture de la base de données
Trois **nouvelles tables additives** (voir [architecture.md](./architecture.md) pour l'UML) :
- `InterviewSession` (`interview_sessions`)
- `InterviewQuestion` (`interview_questions`) — relation `onDelete: Cascade` vers sa session
- `CareerPlan` (`career_plans`)

**Aucune table existante n'a été modifiée.** Les clés étrangères `jobId`, `candidateId`, `createdById` sont stockées comme **scalaires** (pas de relation Prisma) afin de ne pas toucher les modèles `Job` / `Candidate` / `User`.

### 3.8 Diagramme de cas d'utilisation
```mermaid
graph TD
    Rec["Recruteur (RECRUITER)"] --> UC1["Générer des questions par offre"]
    Rec --> UC2["Éditer / régénérer / supprimer une question"]
    Rec --> UC3["Sauvegarder / consulter / supprimer une session"]
    Rec --> UC4["Analyser un candidat (coaching)"]
    Rec --> UC5["Sauvegarder / consulter / supprimer un plan"]
    Adm["Admin (ADMIN)"] --> UC6["Accéder aux sessions et plans de tous les recruteurs"]
```

### 3.9 Diagramme de classes (domaine des nouveaux modules)
```mermaid
classDiagram
    class InterviewSession {
      +String id
      +String title
      +String jobId
      +String jobTitle
      +String createdById
      +DateTime createdAt
      +DateTime updatedAt
      +InterviewQuestion[] questions
    }
    class InterviewQuestion {
      +String id
      +String sessionId
      +String question
      +String category
      +String difficulty
      +String suggestedAnswer
      +String evaluationCriteria
      +String relatedSkill
    }
    class CareerPlan {
      +String id
      +String candidateId
      +String candidateName
      +String targetRole
      +String summary
      +String strengths
      +String missingSkills
      +String recommendedPaths
      +String learningPlan
      +String certifications
      +String recommendedJobs
      +String createdById
    }
    InterviewSession "1" --> "0..*" InterviewQuestion : contient
```

### 3.10 Diagramme de séquence — Module 1 (génération + sauvegarde)
```mermaid
sequenceDiagram
    actor R as Recruteur
    participant UI as InterviewAssistant.jsx
    participant API as Express
    participant C as interviewAssistantController
    participant S as claudeClient
    participant DB as Prisma/SQLite
    participant AI as Claude API

    R->>UI: Sélectionne une offre + paramètres
    UI->>API: POST /api/ai/interview-assistant/generate
    API->>C: generateQuestions (RBAC RECRUITER/ADMIN)
    C->>DB: prisma.job.findUnique(jobId)
    C->>S: executeClaudeCompletion(...)
    S->>AI: messages.create (timeout 15s, R3)
    AI-->>S: JSON brut
    S->>S: JSON.parse + Zod (R2, retry 1x)
    S-->>C: questions validées
    C-->>UI: 200 { data.questions }
    R->>UI: Clique "Save Session"
    UI->>API: POST /api/ai/interview-assistant/sessions
    C->>DB: interviewSession.create + questions
    C-->>UI: 201 { data.session }
```

### 3.11 Diagramme de séquence — Module 2 (analyse)
```mermaid
sequenceDiagram
    actor R as Recruteur
    participant UI as CareerAdvisor.jsx
    participant API as Express
    participant C as careerAdvisorController
    participant AN as anonymize.js (R1)
    participant S as claudeClient
    participant DB as Prisma/SQLite
    participant AI as Claude API

    R->>UI: Sélectionne un candidat + targetRole
    UI->>API: POST /api/ai/career-advisor/analyze
    API->>C: analyzeCareer
    C->>DB: candidate.findUnique(candidateId)
    C->>DB: job.findMany(status=OPEN)
    C->>AN: anonymizeCandidate(candidate)
    AN-->>C: profil anonymisé + audit
    C->>S: executeClaudeCompletion(prompt + offres réelles)
    S->>AI: messages.create
    AI-->>S: JSON brut
    S-->>C: réponse validée (Zod)
    C->>C: resolveMatchingJobs(offres réelles)
    C-->>UI: 200 { data, matchingJobs, anonymizationAudit }
```

---

## CHAPITRE 4 — RÉALISATION DES MODULES IA

### 4.1 Module 1 — AI Interview Assistant

**Objectif** : préparer des entretiens ciblés par offre, avec questions structurées et persistables.

**Fonctionnement** : le recruteur choisit une offre et des paramètres (nombre, catégories, difficulté, niveau d'expérience). Le backend relit l'offre, construit un prompt versionné, appelle Claude via le service IA réutilisé, valide la sortie, puis renvoie les questions. La sauvegarde crée une `InterviewSession` et ses `InterviewQuestion`.

**Interface** : `client/src/pages/InterviewAssistant.jsx` — formulaire de génération, liste de questions (badges catégorie/difficulté), édition, régénération, suppression, sessions sauvegardées, indicateurs de chargement/erreur/état vide.

**API** (préfixe `/api/ai/interview-assistant`, `authenticateToken` + `requireRole('RECRUITER','ADMIN')`) :
| Méthode | Route | Rôle |
|---|---|---|
| POST | `/generate` | Génération de questions (non persistée) |
| POST | `/sessions` | Sauvegarder une session |
| GET | `/sessions` | Lister les sessions (propriétaire ; toutes si ADMIN) |
| GET | `/sessions/:id` | Détail d'une session |
| DELETE | `/sessions/:id` | Supprimer une session (cascade) |
| POST | `/sessions/:id/questions` | Générer des questions supplémentaires |
| PUT | `/sessions/:id/questions/:questionId` | Éditer une question |
| POST | `/sessions/:id/questions/:questionId/regenerate` | Régénérer une question |
| DELETE | `/sessions/:id/questions/:questionId` | Supprimer une question |

**Modèles IA / Prompts** : `interviewAssistantPrompt.v1.js` (version `1.0.0`), `featureName = interview_assistant_questions`, `maxTokens = 4000`.

**Entrées** : `jobId` (requis), `numQuestions` (1–20, défaut 8), `categories`, `difficulty`, `experienceLevel`.
**Sorties** : `{ questions: [{ question, category, difficulty, suggestedAnswer, evaluationCriteria, relatedSkill }] }`.

**Validation (R2)** : `interviewAssistantSchema.js` — normalisation des catégories (`Technical`/`Behavioral`/`Situational`/`HR`) et difficultés (`Easy`/`Medium`/`Hard`) ; `generateQuestionsRequestSchema`, `saveSessionRequestSchema`, `updateQuestionRequestSchema`.

**Gestion des erreurs** : `400 VALIDATION_ERROR`, `404 JOB_NOT_FOUND` / `SESSION_NOT_FOUND` / `QUESTION_NOT_FOUND`, `403 FORBIDDEN` (session d'un autre recruteur), erreurs IA héritées de `claudeClient` (`503 AI_CONFIG_ERROR`, `504 AI_TIMEOUT`, `429 AI_QUOTA_EXCEEDED`, `502` réseau/format).

**Sécurité** : `canAccessSession()` — accès si `ADMIN` ou propriétaire (`createdById === user.id`).

### 4.2 Module 2 — AI Career Advisor

**Objectif** : produire un coaching de carrière actionnable à partir d'un **candidat existant**.

**Fonctionnement** : le recruteur choisit un candidat en base. Le backend charge le candidat et les **offres réelles ouvertes**, **anonymise** le profil (R1), construit un prompt versionné contenant la liste réelle des offres, appelle Claude, valide la sortie, puis **résout** les offres recommandées vers de vraies offres de la base (`resolveMatchingJobs`) — toute offre absente de la base est écartée.

**Interface** : `client/src/pages/CareerAdvisor.jsx` — sélection candidat + `targetRole`, analyse (résumé, forces, compétences manquantes, parcours, plan d'apprentissage, certifications), offres correspondantes réelles, plans sauvegardés avec suppression.

**API** (préfixe `/api/ai/career-advisor`, `authenticateToken` + `requireRole('RECRUITER','ADMIN')`) :
| Méthode | Route | Rôle |
|---|---|---|
| POST | `/analyze` | Analyser un candidat existant (non persisté) |
| POST | `/plans` | Sauvegarder un plan de carrière |
| GET | `/plans` | Lister les plans (propriétaire ; tous si ADMIN) |
| GET | `/plans/:id` | Détail d'un plan |
| DELETE | `/plans/:id` | Supprimer un plan |

**Modèles IA / Prompts** : `careerAdvisorPrompt.v1.js` (version `1.0.0`), `featureName = career_advice`, `maxTokens = 4000`.

**Entrées** : `candidateId` (requis), `targetRole` (optionnel).
**Sorties** : `{ targetRole, summary, strengths[], missingSkills[], recommendedPaths[], learningPlan[], certifications[], recommendedJobs[] }` + `matchingJobs` (offres réelles) + `anonymizationAudit`.

**Validation (R2)** : `careerAdvisorSchema.js` (`careerAdvisorResponseSchema`, `analyzeRequestSchema`, `savePlanRequestSchema`).

**Anti-invention** : le prompt impose au modèle de ne choisir des offres que dans la liste fournie ; `resolveMatchingJobs` garantit par construction que seules de vraies offres sont retournées, avec repli déterministe par recouvrement de compétences.

**Gestion des erreurs** : `400 VALIDATION_ERROR`, `404 CANDIDATE_NOT_FOUND` / `PLAN_NOT_FOUND`, `403 FORBIDDEN`, erreurs IA héritées.

**Sécurité** : `canAccessPlan()` (propriétaire ou ADMIN) ; anonymisation R1 avant tout envoi externe.

---

## CHAPITRE 5 — UTILISATION DE L'IA TOUT AU LONG DU CYCLE DE DÉVELOPPEMENT

> Cette section décrit **les interactions réelles** de cette session de développement. Aucun outil, prompt ou résultat n'a été inventé.

**Outil IA utilisé** : assistant de codage IA intégré à l'IDE (Trae) — agent *DeepSeek-V4.1-Flash*, piloté par le **MASTER EXECUTION PROMPT** rédigé par l'étudiant (voir [ai-prompts.md](./ai-prompts.md)).

| Phase | Outil IA | Prompt (résumé) | Résultat généré | Validation humaine |
|---|---|---|---|---|
| Analyse des besoins | Agent IA IDE | MASTER PROMPT §2 (audit) + décisions D1–D4 | Audit de l'existant, plan d'implémentation en 12 phases | Validation explicite des 4 décisions + conditions (RBAC, migration, tests, fournisseur IA) |
| Conception & architecture | Agent IA IDE | MASTER PROMPT §3–§6 | Schéma Prisma additif, arborescence route/contrôleur/prompt/schéma | Revue par l'étudiant (préservation des modèles existants, FK scalaires) |
| Génération de code | Agent IA IDE | MASTER PROMPT §3–§5 | Contrôleurs, routes, schémas Zod, prompts v1, pages React | Relecture, contraintes respectées (endpoints IA existants intacts) |
| Débogage | Agent IA IDE | Rapports d'erreurs réels | Correction Babel/Jest, régénération Prisma Client, `setupEnv.js` | Exécution réelle des tests par l'étudiant |
| Génération des tests | Agent IA IDE | MASTER PROMPT §7 | 20 tests d'intégration backend + 2 tests UI frontend | Exécution et vérification des résultats réels |
| Revue de code | Agent IA IDE | MASTER PROMPT §8 | Vérification R1↔R3, autorisations, absence de PII | Contrôle manuel des garanties de sécurité |
| Documentation | Agent IA IDE | MASTER PROMPT §10 | Ce rapport et les 6 documents FR | Relecture finale par l'étudiant |
| Déploiement | Agent IA IDE | MASTER PROMPT §9 | `deployment-guide.md`, préservation Render/Vercel | Aucun déploiement effectué sans autorisation |

**Validation humaine des résultats générés par l'IA (points clés)** :
1. **Contrainte de préservation** : l'étudiant a imposé de ne pas ajouter de rôle `CANDIDATE`, de ne pas modifier l'authentification/RBAC, et de ne pas toucher aux endpoints IA existants. Le code généré a été vérifié en ce sens.
2. **Base de données** : l'étudiant a exigé une approche additive. Constat réel : le projet **n'utilise pas** de migrations Prisma (aucun dossier `migrations/`, script `prisma db push` dans `render.yaml`). La convention `db push` additive a donc été retenue et **signalée explicitement**.
3. **Fournisseur IA** : Claude/Anthropic confirmé (`ANTHROPIC_API_KEY`, `AI_MODEL`). Aucune fausse clé créée ; aucune réponse IA simulée en environnement réel. Le mode simulation (`mock-key-development`) est restreint aux tests automatisés.
4. **Tests** : résultats **réels** consignés avant/après (voir Chapitre 6). Aucun échec masqué.

**Limites honnêtes** : le mode simulation déterministe est activé par la clé `mock-key-development` (utilisée dans `setupEnv.js` pour les tests). En environnement réel, la clé `ANTHROPIC_API_KEY` doit être configurée (voir [deployment-guide.md](./deployment-guide.md)) ; sans elle, l'API renvoie `503 AI_CONFIG_ERROR` (comportement voulu, jamais de fausse réponse).

---

## CHAPITRE 6 — TESTS ET VALIDATION

> Résumé. Détail complet et commandes : [testing-report.md](./testing-report.md).

### 6.1 Stratégie
- Tests **unitaires** (anonymiseur, service IA) — existants préservés.
- Tests **d'intégration** backend (Supertest) pour les deux nouveaux modules : génération, CRUD, persistance, sécurité (401/403), validation (400/404).
- Tests **frontend** (Vitest + RTL) pour les deux nouvelles pages (rendu, interaction, appels API, états).
- Tests **E2E** backend existants préservés (`e2e.flow.test.js`).

### 6.2 Résultats réels
| Périmètre | Avant (baseline) | Après | Statut |
|---|---|---|---|
| Backend (Jest + Supertest) | 56 tests / 6 suites* | **76 tests / 8 suites** | ✅ 76/76 |
| Frontend (Vitest) | 10 tests / 3 fichiers | **12 tests / 4 fichiers** | ✅ 12/12 |
| Build client (Vite) | OK | **OK** (`npm run build`) | ✅ |

\* Le décompte exact « avant » est reconstitué : total final 76 moins 20 nouveaux tests = 56 tests préexistants (fichiers `ai`, `anonymize`, `auth`, `crud`, `e2e.flow`, `edge-cases`).

### 6.3 Bugs identifiés et corrigés (réels)
1. **`TypeError: _getAssignmentIdentifiers is not a function`** — `@babel/types` absent des `node_modules` du projet (résolution vers un `node_modules` parasite trop ancien). Correctif : installation locale `@babel/types@^7.29.8 --no-save --no-package-lock`.
2. **`@prisma/client did not initialize yet`** — Correctif : `npx prisma generate` (v5.22.0).
3. **10 tests backend en échec (503)** — le `.env` contient le placeholder `your_anthropic_api_key_here`, et les tests n'importaient pas `dotenv`, provoquant une erreur de configuration IA au lieu d'une réponse simulée. Correctif : `server/tests/setupEnv.js` + `setupFiles` Jest (clé `mock-key-development` par défaut en test). Ce n'était **pas** une régression des endpoints existants.

### 6.4 Limites des tests
- Les tests backend s'exécutent en **mode simulation déterministe** (clé mock) : ils ne sollicitent pas l'API Anthropic réelle. La vérification de l'appel IA réel nécessite une clé valide.
- Le décompte « avant » du backend est **reconstitué** (le total réellement mesuré et consigné est celui d'après : 76).

---

## CHAPITRE 7 — DÉPLOIEMENT

> Détail complet : [deployment-guide.md](./deployment-guide.md). Aucun déploiement n'a été effectué (accord explicite requis).

- **Plateformes préservées** : Render (backend) et Vercel (frontend). Fichiers `render.yaml` et `client/vercel.json` **non modifiés**.
- **Base de données** : SQLite via Prisma ; la convention du projet est `npx prisma db push` (additif). Les 3 nouvelles tables sont créées sans altérer l'existant.
- **Variables d'environnement** : `DATABASE_URL`, `JWT_SECRET`, `ANTHROPIC_API_KEY` (à définir dans le tableau de bord Render — **jamais** committée), `AI_MODEL` (défaut `claude-3-5-sonnet-20241022`).
- **Build** : frontend `npm run build` (Vite) ; backend `npm start`.

---

## CHAPITRE 8 — CONTRIBUTION INDIVIDUELLE

> Détail complet (fichiers, commits) : [individual-contribution.md](./individual-contribution.md).

L'étudiant a contribué **uniquement** aux deux nouveaux modules IA et à leurs artefacts (tests, documentation, configuration de test). Aucun module préexistant (authentification, CRUD, dashboard, endpoints IA initialement présents) n'a été revendiqué ni modifié dans sa logique.

**Fichiers créés** : 14 (contrôleurs, routes, schémas, prompts, pages React, tests, `setupEnv.js`) + 6 documents FR.
**Fichiers modifiés** : 6 (`App.jsx`, `Sidebar.jsx`, `server/package.json`, `schema.prisma`, `claudeClient.js`, `app.js`) — modifications **additives et minimales** (voir justifications dans le document dédié).

---

## CHAPITRE 9 — CONCLUSION ET PERSPECTIVES

### 9.1 Résultats
- **Module 1** et **Module 2** implémentés, intégrés au frontend existant, et **testés** (20 tests backend + 2 tests frontend ajoutés).
- **Non-régression** : backend 76/76, frontend 12/12, build Vite OK.
- **Existant préservé** : aucun endpoint IA existant modifié ; aucune table/colonne existante touchée ; design et navigation conservés.

### 9.2 Objectifs atteints
| Objectif | Statut |
|---|---|
| Deux modules IA fonctionnels | ✅ |
| Respect des règles R1–R4 | ✅ |
| Sécurité (RBAC + cloisonnement par propriétaire) | ✅ |
| Anti-hallucination (offres réelles) | ✅ |
| Tests automatisés | ✅ |
| Prêt au déploiement (sans publier) | ✅ |

### 9.3 Limites
- Pas d'exécution réelle de l'API Claude dans les tests (mode simulation).
- Pas de migration Prisma (le projet utilise `db push`).
- Aucun déploiement réalisé (en attente d'autorisation).

### 9.4 Perspectives
- Ajouter des migrations Prisma formelles (rétro-compatibles) si la politique du projet change.
- Étendre l'Interview Assistant à des modèles de grille de notation exportables (PDF/CSV).
- Brancher un vrai suivi temporel des plans de carrière (progression du candidat).

---

## Annexe — Documents liés
- [architecture.md](./architecture.md) — architecture détaillée + UML/Mermaid
- [ai-prompts.md](./ai-prompts.md) — prompts réels versionnés
- [testing-report.md](./testing-report.md) — rapport de tests réel
- [deployment-guide.md](./deployment-guide.md) — guide de déploiement
- [individual-contribution.md](./individual-contribution.md) — contribution individuelle
