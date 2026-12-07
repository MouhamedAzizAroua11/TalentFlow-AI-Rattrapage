# Architecture — TalentFlow AI (Rattrapage 2026/2027)

> Document technique décrivant l'architecture **réelle** du dépôt après ajout des deux modules IA.
> Périmètre : monorepo `TalentFlow-AI-Rattrapage` (backend `server` + frontend `client`).

---

## 1. Vue d'ensemble

Monorepo **npm workspaces** comportant deux applications :

| Application | Rôle | Stack |
|---|---|---|
| `server/` | API REST | Node.js, Express 4, Prisma 5, SQLite, JWT, Zod, `@anthropic-ai/sdk` |
| `client/` | SPA | React 18, Vite 5, Tailwind CSS 3, React Router 6, Axios |

```mermaid
graph TD
    Browser["Navigateur (React SPA)"]
    subgraph Frontend["client/ (Vite build)"]
      Pages["Pages + Composants"]
      Ctx["AuthContext + Axios client"]
    end
    subgraph Backend["server/ (Express)"]
      MW["Middlewares: cors, json, authMiddleware, errorMiddleware"]
      RT["Routes: auth, jobs, candidates, applications, dashboard, ai/*"]
      CTRL["Controllers"]
      AISRV["ai/claudeClient.js (R2/R3)"]
      ANON["ai/anonymize.js (R1)"]
    end
    DB[("SQLite (Prisma)")]
    Claude["Anthropic Claude API"]

    Browser --> Frontend
    Pages --> Ctx
    Ctx -->|"HTTP /api (JWT Bearer)"| MW
    MW --> RT --> CTRL
    CTRL --> DB
    CTRL --> AISRV
    CTRL --> ANON
    AISRV --> Claude
```

---

## 2. Structure du dépôt (extrait pertinent)

```
TalentFlow-AI-Rattrapage/
├── server/
│   ├── prisma/
│   │   ├── schema.prisma          # + 3 modèles additifs
│   │   └── seed.js
│   ├── src/
│   │   ├── app.js                 # + montage des 2 routeurs IA
│   │   ├── server.js
│   │   ├── middleware/
│   │   │   ├── authMiddleware.js  # authenticateToken, requireRole
│   │   │   └── errorMiddleware.js # errorHandler, notFoundHandler
│   │   ├── utils/prisma.js        # singleton Prisma
│   │   ├── ai/
│   │   │   ├── anonymize.js        # Règle R1 (existant)
│   │   │   ├── claudeClient.js     # Règles R2/R3 (modifié additivement)
│   │   │   ├── schemas.js          # (existant)
│   │   │   ├── interviewAssistantSchema.js   # NOUVEAU (R2)
│   │   │   ├── careerAdvisorSchema.js        # NOUVEAU (R2)
│   │   │   └── prompts/
│   │   │       ├── (prompts existants...)
│   │   │       ├── interviewAssistantPrompt.v1.js   # NOUVEAU (R4)
│   │   │       └── careerAdvisorPrompt.v1.js        # NOUVEAU (R4)
│   │   ├── controllers/
│   │   │   ├── interviewAssistantController.js      # NOUVEAU
│   │   │   └── careerAdvisorController.js           # NOUVEAU
│   │   └── routes/
│   │       ├── interviewAssistantRoutes.js          # NOUVEAU
│   │       └── careerAdvisorRoutes.js               # NOUVEAU
│   └── tests/
│       ├── setupEnv.js                              # NOUVEAU
│       ├── interviewAssistant.test.js               # NOUVEAU
│       └── careerAdvisor.test.js                    # NOUVEAU
└── client/
    ├── vercel.json
    └── src/
        ├── App.jsx                  # + 2 routes
        ├── components/Sidebar.jsx   # + section "AI Modules"
        ├── pages/
        │   ├── InterviewAssistant.jsx                   # NOUVEAU
        │   └── CareerAdvisor.jsx                        # NOUVEAU
        └── tests/new-modules-ui.test.jsx                # NOUVEAU
```

---

## 3. Architecture backend

### 3.1 Répartition des responsabilités
```
Requête HTTP
  → middleware (cors, express.json)
  → routeur (authMiddleware: authenticateToken + requireRole)
  → contrôleur (validation Zod d'entrée, logique, accès Prisma)
  → service IA (claudeClient: appel + validation Zod de sortie)
  → réponse JSON
  → errorMiddleware (gestion centralisée)
```

### 3.2 Montage des routeurs (ordre important)
Dans [app.js](file:///c:/Users/aziza/OneDrive/Bureau/TalentFlow-AI-Rattrapage/server/src/app.js), les deux nouveaux routeurs sont montés **avant** le routeur IA générique :

```js
app.use('/api/ai/interview-assistant', interviewAssistantRoutes);
app.use('/api/ai/career-advisor', careerAdvisorRoutes);
app.use('/api/ai', aiRoutes); // existant, inchangé
```

**Justification** : éviter un double passage d'authentification (les nouveaux routeurs appliquent déjà `authenticateToken` + `requireRole`), tout en gardant les endpoints existants `/api/ai/summary|match|questions` intacts.

### 3.3 Sécurité & autorisation
- **Authentification** : JWT via `authenticateToken` (middleware existant, inchangé).
- **Autorisation** : `requireRole('RECRUITER','ADMIN')` sur l'intégralité des deux routeurs. **Aucun rôle `CANDIDATE` ajouté.**
- **Cloisonnement** : `canAccessSession` / `canAccessPlan` — un `RECRUITER` n'accède qu'à ses propres ressources ; un `ADMIN` accède à toutes.
- **Règle R1** : Module 2 anonymise le candidat (`anonymizeCandidate`) avant tout appel au modèle.

### 3.4 Service IA réutilisé
`executeClaudeCompletion({ systemPrompt, userPrompt, outputSchema, featureName, temperature, maxTokens })` :
- détecte l'absence de clé → `503 AI_CONFIG_ERROR` ;
- clé `mock-key-development` → réponse simulée déterministe (tests uniquement) ;
- sinon appel Claude avec **timeout 15 s** (AbortController) et **retry unique** sur JSON invalide (R2) ;
- mappage des erreurs : `429 → AI_QUOTA_EXCEEDED`, `401 → AI_CONFIG_ERROR`, timeout → `504 AI_TIMEOUT`, réseau → `502`.

---

## 4. Architecture frontend

- **Conventions respectées** : composants `Modal`, `Layout`, `Pagination`, contexte `AuthContext`, client Axios `api/client.js` (baseURL `/api`, intercepteur JWT).
- **Navigation** : `Sidebar.jsx` scindée en deux sections — « Core Recruitment » (entrées existantes **inchangées**) et « AI Modules » (2 nouvelles entrées).
- **Routage** : `App.jsx` — ajout de `/interview-assistant` et `/career-advisor`.
- **États UI** : chargement, erreur, vide, succès — sur chaque page.

```mermaid
graph LR
    Login["Login"] --> App
    App --> Layout
    Layout --> Sidebar
    Layout --> Dashboard["Dashboard (existant)"]
    Layout --> Jobs["Jobs (existant)"]
    Layout --> Candidates["Candidates (existant)"]
    Layout --> Applications["Applications (existant)"]
    Layout --> IA["InterviewAssistant (nouveau)"]
    Layout --> CA["CareerAdvisor (nouveau)"]
```

---

## 5. Architecture de la base de données

### 5.1 Modèles existants (préservés, non modifiés)
`User`, `Job`, `Candidate`, `Application` (+ leurs relations).

### 5.2 Modèles ajoutés (additifs)
```mermaid
erDiagram
    InterviewSession ||--o{ InterviewQuestion : "questions (onDelete: Cascade)"
    Job ||..o{ InterviewSession : "jobId (scalaire, logique)"
    User ||..o{ InterviewSession : "createdById (scalaire, logique)"
    Candidate ||..o{ CareerPlan : "candidateId (scalaire, logique)"
    User ||..o{ CareerPlan : "createdById (scalaire, logique)"
```

**Choix d'implémentation** : `jobId`, `candidateId` et `createdById` sont stockés comme **scalaires** String (références logiques) et non comme relations Prisma. Objectif : **ne pas modifier** les modèles `Job`, `Candidate`, `User` (aucun champ inverse ajouté).

### 5.3 Détail des tables
| Table | Colonnes principales | Contraintes |
|---|---|---|
| `interview_sessions` | `id`, `title`, `jobId`, `jobTitle`, `createdById`, `createdAt`, `updatedAt` | PK `id` |
| `interview_questions` | `id`, `sessionId`, `question`, `category`, `difficulty`, `suggestedAnswer`, `evaluationCriteria`, `relatedSkill`, `createdAt`, `updatedAt` | FK `sessionId` → `interview_sessions.id` (Cascade) |
| `career_plans` | `id`, `candidateId`, `candidateName`, `targetRole`, `summary`, `strengths`, `missingSkills`, `recommendedPaths`, `learningPlan`, `certifications`, `recommendedJobs`, `createdById`, `createdAt`, `updatedAt` | PK `id` |

Les listes/objets IA sont stockés en **JSON sérialisé (String)**, conformément à la convention existante (ex. `Job.requiredSkills`).

### 5.4 Migration / application du schéma
- Le projet **n'utilise pas** de migrations Prisma (aucun dossier `server/prisma/migrations/`).
- Convention du dépôt : `npx prisma db push` (additif), utilisée dans `render.yaml`.
- Les 3 modèles étant **purement additifs**, `db push` crée les nouvelles tables sans toucher aux données existantes. Aucune table/colonne supprimée ou renommée.

---

## 6. Flux IA (défense en profondeur)

```mermaid
flowchart TD
    A["Entrée utilisateur validée (Zod)"] --> B{"Ressource existe ?"}
    B -- non --> E404["404 NOT_FOUND"]
    B -- oui --> C{"R1 : anonymiser ?"}
    C -- oui --> D["anonymizeCandidate()"]
    C -- non --> F
    D --> F["Construire le prompt versionné (R4)"]
    F --> G["executeClaudeCompletion()"]
    G --> H{"Clé mock ?"}
    H -- oui --> I["Réponse simulée déterministe (tests)"]
    H -- non --> J["Appel Claude (timeout 15s)"]
    J --> K{"JSON valide ? (R2)"}
    K -- non --> L["Retry unique"]
    K -- oui --> M["Zod.parse"]
    L --> M
    I --> M
    M --> N["Post-traitement (offres réelles)"]
    N --> O["200 OK"]
```

Points de garantie :
- **Anti-invention** : pour Module 2, la liste des offres est injectée dans le prompt et re-vérifiée côté serveur (`resolveMatchingJobs`).
- **Anti-fuite** : aucune PII transmise (R1) ; le `console.log` de l'anonymiseur journalise un **audit** (pseudonyme, champs retirés, compteurs), pas les valeurs personnelles.
- **Résilience** : timeout + retry + mappage d'erreurs explicites.

---

## 7. Points de non-régression (garanties)

| Garantie | Vérification |
|---|---|
| Endpoints IA existants intacts | `/api/ai/summary|match|questions` inchangés (tests `ai.test.js` toujours verts) |
| Tables existantes intactes | Aucune modification de `User`, `Job`, `Candidate`, `Application` |
| Authentification/RBAC intacts | `authMiddleware` non modifié ; pas de rôle ajouté |
| Design existant préservé | Pages existantes non modifiées ; Sidebar étendue sans altérer les entrées |
| Aucune dépendance mise à jour | `package.json` racine inchangé ; seule une entrée Jest `setupFiles` ajoutée |

---

## 8. Diagrammes complémentaires
Les diagrammes de cas d'utilisation, de classes et de séquence sont fournis dans le [rapport technique](./rapport-technique.md#chapitre-3--spécification-et-conception).
