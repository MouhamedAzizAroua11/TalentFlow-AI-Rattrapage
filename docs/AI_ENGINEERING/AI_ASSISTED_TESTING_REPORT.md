# Rapport de Tests assistés par IA

> **Projet** : TalentFlow AI — ESPRIT, « AI for Software Engineering », Session de Rattrapage 2026/2027
> **Mission** : 3 / 5 — Tests assistés par IA
> **Livrable** : `docs/AI_ENGINEERING/AI_ASSISTED_TESTING_REPORT.md`
> **Date** : 2026-12-08

---

## 1. Objectif et démarche

Cette mission décrit l'usage de l'IA comme **assistant de test** : proposition de cas limites,
rédaction et revue d'assertions, priorisation des zones à risque. Conformément au MASTER PROMPT,
**aucun résultat n'est inventé** : chaque test listé ici a été **réellement exécuté** et son résultat
brut est reporté (§5).

**Rôle de l'IA (assistant, jamais preuve) :**
1. Générer des **cas limites** à partir de l'analyse du code (RBAC, validation, timeout, JSON invalide).
2. Proposer des **assertions** sur les garanties du projet (R1 anonymisation, R2 validation, R4 versionnage).
3. **Auditer** la couverture existante et identifier les trous (prompt security non couverte → nouveau fichier).

**Garantie de non-simulation :** en environnement de test, la clé `mock-key-development`
(`server/tests/setupEnv.js`) renvoie une sortie **déterministe et validée par Zod** : aucun appel
réseau réel n'est effectué par la suite de tests.

---

## 2. Inventaire des tests

### 2.1 Backend — `server/tests/` (Jest + Supertest)

| Fichier | Périmètre | Ce qu'il valide |
|---|---|---|
| `auth.test.js` | Authentification | Inscription, connexion, JWT, `/me`, doublons e-mail |
| `crud.test.js` | CRUD métier | Postes, candidats, candidatures |
| `e2e.flow.test.js` | Flux de bout en bout | Parcours complet recruteur → IA → résultat |
| `edge-cases.test.js` | Sécurité & cas limites | 401/403 RBAC, 400 validation, JSON malformé |
| `ai.test.js` | Features IA (R1-R4) | Summary, Match, Questions + audit d'anonymisation |
| `anonymize.test.js` | Rule R1 | Masquage PII (nom, e-mail, téléphone, adresse) |
| `jobOfferGeneration.test.js` | Module Job Offer | Schéma de sortie, `formValues`, 400 sur prompt invalide |
| `interviewAssistant.test.js` | Module Interview Assistant | Génération, régénération, sessions, persistance |
| `careerAdvisor.test.js` | Module Career Advisor | Analyse, sauvegarde/liste/suppression de plans |
| **`promptSecurity.test.js`** | **Mission 3 (nouveau)** | **Prompts, R1/R2/R4, anti-injection** |

### 2.2 Frontend — `client/src/tests/` (Vitest + React Testing Library)

| Fichier | Périmètre |
|---|---|
| `auth.test.jsx` | Écran d'authentification |
| `crud-ui.test.jsx` | Formulaires CRUD |
| `ai-ui.test.jsx` | Modales IA (résumé, matching) |
| `job-offer-ai-ui.test.jsx` | Remplissage auto du formulaire d'offre |
| `new-modules-ui.test.jsx` | Interview Assistant & Career Advisor |

---

## 3. Nouveaux tests ajoutés (Mission 3)

Fichier : [`server/tests/promptSecurity.test.js`](../../server/tests/promptSecurity.test.js) — **12 tests**, sans base de données ni réseau.

| # | Test | Garantie vérifiée |
|---|---|---|
| 1 | System prompt Job Offer marque la requête comme *donnée non fiable* | VULN-04 |
| 2 | Requête recruteur délimitée par `<recruiter_request>` | VULN-04 |
| 3 | Une tentative d'injection **reste encapsulée** dans les balises | VULN-04 |
| 4 | Notes recruteur délimitées par `<recruiter_notes>` | VULN-04 |
| 5 | Aucune section notes si `notes` absent | VULN-04 |
| 6 | `targetRole` délimité par `<target_role>` | VULN-04 |
| 7 | `sanitizeText` masque e-mail / téléphone / nom | R1 |
| 8 | `anonymizeCandidate` : zéro PII + audit R1 | R1 |
| 9 | Aucun prompt construit ne contient de PII | R1 |
| 10 | Chaque prompt expose une version sémantique | R4 |
| 11 | `jobOfferOutputSchema` rejette une sortie incomplète | R2 |
| 12 | `interviewAssistantResponseSchema` normalise catégorie/difficulté | R2 |

**Justification :** l'audit de couverture (§ Mission 2) a montré qu'aucun test ne vérifiait le
**contenu des prompts** (délimitation anti-injection) ni l'**absence de PII dans les prompts**
construits. Ces 12 tests comblent ce trou.

---

## 4. Zones à risque couvertes

| Risque | Test(s) de référence |
|---|---|
| Accès non authentifié / RBAC | `edge-cases.test.js` |
| Fuite de PII vers le LLM (R1) | `anonymize.test.js`, `promptSecurity.test.js` |
| Sortie IA non conforme (R2) | `ai.test.js`, `jobOfferGeneration.test.js`, `promptSecurity.test.js` |
| Injection de prompt | `promptSecurity.test.js` |
| Timeout / quota Groq (R3) | `ai.test.js` (chemin de la clé de simulation) |
| Régression du contrat d'API (formats JSON) | Toutes les suites d'intégration |

---

## 5. Résultats d'exécution (réels)

### Backend

```
Test Suites: 10 passed, 10 total
Tests:       93 passed, 93 total
Time:        21.243 s, estimated 70 s
```

Commande : `npm test` (dossier `server`).

| Suite | Statut |
|---|---|
| careerAdvisor.test.js | PASS |
| crud.test.js | PASS |
| jobOfferGeneration.test.js | PASS |
| auth.test.js | PASS |
| e2e.flow.test.js | PASS |
| interviewAssistant.test.js | PASS |
| edge-cases.test.js | PASS |
| ai.test.js | PASS |
| promptSecurity.test.js | PASS |
| anonymize.test.js | PASS |

### Frontend

Résultat détaillé reporté en **Phase 8 (tests de régression)** :
`npm test` (dossier `client`) — Vitest + React Testing Library.

---

## 6. Limites de cette campagne

- Les tests IA s'exécutent en **mode simulation** (déterministe) : ils valident le *contrat*
  (schémas, formats, sécurité des prompts) mais **pas** la qualité sémantique des réponses Groq.
  Cette dernière est mesurée par de **vrais appels** en Mission 5.
- Aucun test ne couvre encore la **limitation de débit** (VULN-03), non implémentée à ce stade.

## 7. Conformité au MASTER PROMPT

- Tests **réellement exécutés** ; résultats bruts reportés, non inventés.
- Les réponses de l'IA ne sont **jamais** utilisées comme preuve : les assertions vérifient des
  garanties statiques du code et des contrats, pas la sortie d'un modèle.
- Aucune donnée SQLite modifiée ; aucun commit ni push.
