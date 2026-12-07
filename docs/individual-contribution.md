# Contribution Individuelle — TalentFlow AI (Rattrapage 2026/2027)

> **Auteur** : Aziz Aroua — `azizaroua69@gmail.com`
> **Dépôt** : https://github.com/MouhamedAzizAroua11/TalentFlow-AI-Rattrapage
> **Périmètre** : 2 nouveaux modules IA (Interview Assistant + Career Advisor).
> **Principe** : ne revendiquer **que** le travail réellement réalisé ; les modules existants (développés en équipe) ne sont **pas** revendiqués.

---

## 1. Fonctionnalités implémentées (contribution personnelle)

| # | Fonctionnalité | Module |
|---|---|---|
| 1 | Génération de questions d'entretien par **offre** (4 catégories, difficulté, réponse suggérée, critères, compétence) | Interview Assistant |
| 2 | Ajout / régénération / édition / suppression de questions | Interview Assistant |
| 3 | Sauvegarde, consultation et suppression de **sessions** d'entretien | Interview Assistant |
| 4 | Analyse de carrière d'un **candidat en base** (forces, compétences manquantes) | Career Advisor |
| 5 | Recommandations de parcours, plan d'apprentissage, certifications | Career Advisor |
| 6 | Sélection d'**offres réelles** de la base (anti-invention) | Career Advisor |
| 7 | Sauvegarde, consultation et suppression de **plans** de carrière | Career Advisor |
| 8 | 2 pages React intégrées à la navigation existante | Frontend |
| 9 | Tests automatisés (20 backend + 2 frontend) | QA |

---

## 2. Fichiers créés (14)

### Backend
| Fichier | Rôle |
|---|---|
| `server/src/controllers/interviewAssistantController.js` | 9 handlers du Module 1 |
| `server/src/controllers/careerAdvisorController.js` | 5 handlers du Module 2 |
| `server/src/routes/interviewAssistantRoutes.js` | Routes Module 1 (RBAC) |
| `server/src/routes/careerAdvisorRoutes.js` | Routes Module 2 (RBAC) |
| `server/src/ai/interviewAssistantSchema.js` | Schémas Zod + normalisation (R2) |
| `server/src/ai/careerAdvisorSchema.js` | Schémas Zod (R2) |
| `server/src/ai/prompts/interviewAssistantPrompt.v1.js` | Prompt versionné Module 1 (R4) |
| `server/src/ai/prompts/careerAdvisorPrompt.v1.js` | Prompt versionné Module 2 (R4) |
| `server/tests/interviewAssistant.test.js` | 12 tests d'intégration |
| `server/tests/careerAdvisor.test.js` | 8 tests d'intégration |
| `server/tests/setupEnv.js` | Clé de simulation déterministe pour tests |

### Frontend
| Fichier | Rôle |
|---|---|
| `client/src/pages/InterviewAssistant.jsx` | Page Module 1 |
| `client/src/pages/CareerAdvisor.jsx` | Page Module 2 |
| `client/src/tests/new-modules-ui.test.jsx` | 2 tests UI |

### Documentation (6)
`docs/rapport-technique.md`, `docs/architecture.md`, `docs/ai-prompts.md`, `docs/testing-report.md`, `docs/deployment-guide.md`, `docs/individual-contribution.md`.

---

## 3. Fichiers modifiés (6) et justification

| Fichier | Modification | Justification (minimale) |
|---|---|---|
| `server/prisma/schema.prisma` | Ajout de 3 modèles (`InterviewSession`, `InterviewQuestion`, `CareerPlan`) | Persistance des nouvelles fonctionnalités. **Additif**, aucune table existante modifiée. |
| `server/src/app.js` | Montage de 2 routeurs AVANT le routeur IA générique | Exposer les nouvelles routes sans toucher aux endpoints existants. |
| `server/src/ai/claudeClient.js` | Ajout de 2 branches de simulation + paramètre `maxTokens` | Permettre des tests déterministes et des sorties plus longues, sans modifier la logique R2/R3. |
| `server/package.json` | Ajout de `setupFiles` (Jest) | Charger `setupEnv.js` pour des tests déterministes. Aucune version de dépendance modifiée. |
| `client/src/App.jsx` | Ajout de 2 routes | Exposer les 2 nouvelles pages. |
| `client/src/components/Sidebar.jsx` | Ajout d'une section « AI Modules » | Navigation vers les 2 nouvelles pages ; entrées existantes **inchangées**. |

> **Aucun fichier supprimé, renommé ou écrasé.**

---

## 4. Tests créés
- `server/tests/interviewAssistant.test.js` — 12 tests.
- `server/tests/careerAdvisor.test.js` — 8 tests.
- `client/src/tests/new-modules-ui.test.jsx` — 2 tests.
- `server/tests/setupEnv.js` — utilitaire de test (clé simulée conditionnelle).

Résultats réels : voir [testing-report.md](./testing-report.md).

---

## 5. Documentation produite
6 documents en français (liste §2), rédigés **après** implémentation et tests, à partir de résultats réels.

---

## 6. Commits Git prévus (locaux, **sans push**)

> Les commits sont préparés localement. **Aucun `git push` ne sera effectué sans accord explicite.**

| Ordre | Message de commit | Contenu |
|---|---|---|
| 1 | `test(ai): add deterministic AI mock key setup for Jest` | `server/tests/setupEnv.js`, `server/package.json` |
| 2 | `feat(ai): implement AI Interview Assistant backend` | `interviewAssistantController.js`, `interviewAssistantRoutes.js`, `interviewAssistantSchema.js`, `interviewAssistantPrompt.v1.js` |
| 3 | `feat(ai): implement AI Career Advisor backend` | `careerAdvisorController.js`, `careerAdvisorRoutes.js`, `careerAdvisorSchema.js`, `careerAdvisorPrompt.v1.js` |
| 4 | `feat(db): add additive Prisma models for AI modules` | `server/prisma/schema.prisma` |
| 5 | `feat(ai): wire new AI modules and simulation branches` | `server/src/app.js`, `server/src/ai/claudeClient.js` |
| 6 | `feat(ui): add Interview Assistant and Career Advisor pages` | `client/src/pages/*.jsx`, `client/src/App.jsx`, `client/src/components/Sidebar.jsx` |
| 7 | `test(ai): add integration and UI tests for new modules` | `server/tests/*.test.js`, `client/src/tests/new-modules-ui.test.jsx` |
| 8 | `docs: add French technical documentation` | `docs/*.md` |

### Règles respectées
- Branche : `main` (branche existante préservée).
- **Ne jamais committer** : `.env`, clés API, mots de passe, identifiants, données personnelles.
- Aucun `push` sans approbation ; aucun force-push.

---

## 7. Ce qui n'est PAS revendiqué
- L'authentification, le RBAC, le CRUD (Jobs/Candidates/Applications), le dashboard RH.
- Les 3 endpoints IA préexistants (`/api/ai/summary`, `/api/ai/match`, `/api/ai/questions`) et leur brique (anonymiseur, client Claude, prompts existants) — **réutilisés mais non développés** dans cette contribution.
- Les fichiers d'infrastructure `render.yaml` et `client/vercel.json`.

---

## 8. Déclaration d'honnêteté
- Les résultats de tests, compteurs et commandes proviennent d'exécutions réelles.
- Le décompte baseline backend (56) est explicitement marqué comme **reconstitué** dans le rapport de tests.
- Le mode simulation est restreint aux tests automatisés ; **aucune réponse IA n'a été simulée en environnement réel**.
