# Rapport Final — AI for Software Engineering

> **Projet** : TalentFlow AI — ESPRIT, « AI for Software Engineering », Session de Rattrapage 2026/2027
> **Livrable** : `docs/AI_ENGINEERING/AI_ENGINEERING_FINAL_REPORT.md`
> **Date** : 2026-12-08
> **Fournisseur IA** : Groq — modèle `openai/gpt-oss-120b` (API compatible OpenAI)

---

## 1. Contexte et objectif

Ce rapport clôture les **5 missions** de la composante « AI for Software Engineering » du projet
TalentFlow AI (ATS augmenté par l'IA). Il synthétise les livrables produits, les vérifications
effectuées et l'état du projet, conformément à la méthode de travail en **9 phases** imposée par le
MASTER PROMPT.

Le projet s'appuie sur un **client IA unique** (`server/src/ai/groqClient.js`) et **4 règles
transverses** :

| Règle | Intitulé | Fichier clé |
|---|---|---|
| R1 | Zero Raw PII to External LLM | `src/ai/anonymize.js` |
| R2 | Structured Output Validation (Zod + 1 retry) | `src/ai/*Schema.js`, `groqClient.js` |
| R3 | Resilience (timeout 15 s, 429/401/403/réseau) | `groqClient.js` |
| R4 | Versioned Prompts | `src/ai/prompts/*.v1.js` |

---

## 2. Méthode de travail (9 phases) — état d'achèvement

| Phase | Intitulé | État |
|---|---|---|
| 1 | Audit complet (architecture, appels IA, dépendances) | ✅ fait |
| 2 | Problèmes identifiés + plan | ✅ fait |
| 3 | Documentation des prompts (Mission 1) | ✅ fait |
| 4 | Détection de bugs/vulnérabilités (Mission 2) | ✅ fait |
| 5 | Tests assistés par IA (Mission 3) | ✅ fait |
| 6 | Architecture & optimisation (Mission 4) | ✅ fait |
| 7 | Mesure des performances & limites (Mission 5) | ✅ fait |
| 8 | Tests de régression complets | ✅ fait |
| 9 | Documentation finale | ✅ fait (ce document) |

---

## 3. Livrables

| Mission | Livrable | Contenu |
|---|---|---|
| 1 | [AI_PROMPTS_DOCUMENTATION.md](./AI_PROMPTS_DOCUMENTATION.md) | 6 fiches prompt (12 points), techniques de prompt engineering utilisées/non utilisées, tailles mesurées |
| 2 | [AI_BUG_DETECTION_REPORT.md](./AI_BUG_DETECTION_REPORT.md) | 10 anomalies classées (gravité, statut confirmé/potentiel/faux positif), preuves, correctifs |
| 3 | [AI_ASSISTED_TESTING_REPORT.md](./AI_ASSISTED_TESTING_REPORT.md) | Inventaire des tests + 12 nouveaux tests, résultats bruts |
| 4 | [AI_ARCHITECTURE_AND_OPTIMIZATION.md](./AI_ARCHITECTURE_AND_OPTIMIZATION.md) | Architecture en couches, R1-R4, choix modèle, optimisation tokens |
| 5 | [AI_PERFORMANCE_EVALUATION.md](./AI_PERFORMANCE_EVALUATION.md) | Campagne **20 requêtes Groq réelles** (+3 reprises), latence/tokens/limites |
| Final | AI_ENGINEERING_FINAL_REPORT.md | Ce document |

---

## 4. Synthèse par mission

### Mission 1 — Documentation des prompts
6 fonctionnalités documentées : Candidate Summary, Matching, Interview Questions, Job Offer Generator,
Interview Assistant, Career Advisor. Tailles de system prompts mesurées : **156 à 407 tokens**.
Techniques réellement utilisées : *role prompting*, *zero-shot / one-shot*, *output formatting*,
*constraints*, *context prompting*, *grounding*. Non utilisées : *few-shot*, *Chain-of-Thought*, *RAG*,
*fine-tuning*.

### Mission 2 — Bugs et vulnérabilités
**10 constats** documentés avec preuves :

| ID | Gravité | Résumé | Statut |
|---|---|---|---|
| VULN-01 | **High** | Escalade de privilèges (`role: ADMIN` à l'inscription) | Confirmé — *autorisation requise* |
| VULN-02 | Medium | Secret JWT de repli codé en dur | **Corrigé (autorisé)** |
| VULN-03 | Medium | Pas de limitation de débit sur `/api/ai/*` | Confirmé — *dépendance* |
| VULN-04 | Medium | Injection de prompt via texte libre | **Corrigé (partiel)** |
| VULN-05/06 | Low | Énumération de comptes ; stack trace en dev | Confirmé |
| CODE-01 | Low | Constante morte `POSTAL_CODE_REGEX` | **Corrigé** |
| CODE-02/03 | Low | Regex téléphone ; champs non bornés | Potentiel |
| FP-01 | — | CSRF | **Faux positif** |

### Mission 3 — Tests assistés par IA
Nouveau fichier `server/tests/promptSecurity.test.js` (**12 tests**) couvrant le durcissement
anti-injection et les règles R1/R2/R4. Couverture : RBAC, validation, PII, sortie Zod, injection.

### Mission 4 — Architecture & optimisation
Architecture en couches centralisée sur `executeGroqCompletion`. Modèle `openai/gpt-oss-120b`,
température 0.2 (0.4 pour le Job Offer), budgets de tokens calibrés (1000 à 4000). Leviers
d'optimisation : prompts compressés, sortie JSON stricte, anonymity en amont, retry unique.

### Mission 5 — Performances & limites
**16 appels valides / 23 réels**. Latence moyenne ≈ **1,9 s** (0,6 s à 7,8 s). **0 % d'échec de
validation** sur les appels aboutis. Limite réelle mesurée : **8 000 tokens/minute** (tier gratuit
Groq), cause de 7 × HTTP 429. Le modèle consomme une part notable de tokens en *raisonnement*
(jusqu'à 78 % pour le matching).

---

## 5. Tests de régression (Phase 8) — résultats réels

| Vérification | Commande | Résultat |
|---|---|---|
| Tests backend | `npm test` (`server/`) | **10 suites / 93 tests — 93 passés** |
| Tests frontend | `npm test` (`client/`) | **5 fichiers / 14 tests — 14 passés** |
| Build frontend | `npm run build` (`client/`) | **OK — 1 578 modules**, `dist/` généré |

Aucune régression introduite par les modifications de cette session.

---

## 6. Fichiers modifiés / créés (session AI Engineering)

### Code source

| Fichier | Nature |
|---|---|
| `server/src/ai/anonymize.js` | Retrait du code mort `POSTAL_CODE_REGEX` |
| `server/src/ai/prompts/jobOfferPrompt.v1.js` | Anti-injection (`<recruiter_request>` + consigne « donnée non fiable ») |
| `server/src/ai/prompts/interviewPrompt.v1.js` | Anti-injection notes (`<recruiter_notes>`) |
| `server/src/ai/prompts/careerAdvisorPrompt.v1.js` | Anti-injection (`<target_role>`) |
| `server/src/ai/groqClient.js` | Alignement du *mock* sur les nouveaux délimiteurs |
| `server/src/server.js` | **VULN-02** — *fail-fast* si `JWT_SECRET` absent ou < 32 caractères |
| `server/src/controllers/authController.js` | **VULN-02** — suppression du secret de repli codé en dur |
| `server/src/middleware/authMiddleware.js` | **VULN-02** — suppression du secret de repli codé en dur |
| `server/tests/setupEnv.js` | **VULN-02** — `JWT_SECRET` de test (≥ 32 caractères) |
| `server/.env.example`, `.env.example` | **VULN-02** — placeholder explicite `JWT_SECRET` (≥ 32 car.) |
| `server/tests/promptSecurity.test.js` | **Nouveau** — 12 tests |

### Documentation

`docs/AI_ENGINEERING/` : les 5 rapports de mission + ce rapport final.

---

## 7. Correctifs appliqués et actions en attente

### 7.1 Correctifs appliqués (avec autorisation explicite)

**VULN-02 (Medium) — Secret JWT de repli codé en dur — ✅ CORRIGÉ**

Après autorisation de l'utilisateur : suppression du secret de repli dans `authController.js` et
`authMiddleware.js`, ajout d'un *fail-fast* dans `server.js` (refus de démarrer si `JWT_SECRET` est
absent ou < 32 caractères), `JWT_SECRET` de test ajouté dans `server/tests/setupEnv.js`, placeholders
explicites dans les `.env.example`. Vérifié : tests backend **93/93**, aucune régression.

Autres correctifs appliqués sans risque et sans changement de comportement : CODE-01 (code mort) et
durcissement anti-injection partiel VULN-04.

### 7.2 En attente d'autorisation

Conformément au MASTER PROMPT (« ne corriger qu'après avoir expliqué », « aucune suppression sans
autorisation »), les corrections suivantes sont **expliquées mais non appliquées** :

1. **VULN-01 (High)** — Empêcher l'inscription avec `role: 'ADMIN'`.
   *Impact : modifie le comportement attendu par `edge-cases.test.js` (inscription ADMIN) → test à adapter.*
2. **VULN-03 (Medium)** — Ajouter une limitation de débit sur `/api/ai/*`.
   *Impact : ajout d'une dépendance (`express-rate-limit`).*

---

## 8. Conclusion

Les 5 missions sont complètes et documentées. La couche IA de TalentFlow est **centralisée, testée et
sécurisée** (R1-R4), et ses performances réelles sont désormais **mesurées**. Le correctif du secret JWT
de repli (VULN-02) a été appliqué après autorisation. Les points prioritaires restants (escalade de
privilèges VULN-01, absence de limitation de débit VULN-03) sont documentés et prêts à être corrigés, en
attente de validation.

**Conformité finale au MASTER PROMPT** : aucun commit, aucun push, aucune donnée SQLite modifiée ;
aucun résultat inventé ; chaque anomalie vérifiée par lecture, analyse statique, tests ou
reconstruction de flux.
