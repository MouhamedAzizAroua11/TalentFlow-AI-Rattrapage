# Architecture et Optimisation des Modèles IA

> **Projet** : TalentFlow AI — ESPRIT, « AI for Software Engineering », Session de Rattrapage 2026/2027
> **Mission** : 4 / 5 — Architecture et optimisation des modèles d'IA
> **Livrable** : `docs/AI_ENGINEERING/AI_ARCHITECTURE_AND_OPTIMIZATION.md`
> **Date** : 2026-12-08

---

## 1. Vue d'ensemble de l'architecture IA

TalentFlow applique une architecture **en couches** où toute la logique IA est isolée du reste de
l'application, avec un **point d'entrée unique** vers le fournisseur (Groq).

```
┌──────────────────────────────────────────────────────────────────────┐
│  Frontend React (Vite) — AUCUNE clé API, AUCUN appel direct au LLM     │
└───────────────────────────────┬──────────────────────────────────────┘
                                 │ HTTP (JWT Bearer)
┌───────────────────────────────▼──────────────────────────────────────┐
│  API Express — server/src/app.js                                       │
│   /api/ai/*                /api/ai/job-offer                          │
│   /api/ai/interview-assistant/*   /api/ai/career-advisor/*            │
└───────────────────────────────┬──────────────────────────────────────┘
                                 │
        ┌────────────────────────┼────────────────────────┐
        ▼                        ▼                        ▼
   authenticateToken      validate (Zod)            requireRole (RBAC)
        └────────────────────────┼────────────────────────┘
                                 ▼
┌──────────────────────────────────────────────────────────────────────┐
│  Controllers — orchestration métier                                   │
│  aiController · interviewAssistantController                           │
│  careerAdvisorController · jobOfferController                          │
└───────────────────────────────┬──────────────────────────────────────┘
                                 │
        ┌────────────────────────┼────────────────────────┐
        ▼                        ▼                        ▼
  anonymize (R1)         prompts versionnés (R4)      schemas Zod (R2)
  src/ai/anonymize.js    src/ai/prompts/*.v1.js       src/ai/*Schema.js
        └────────────────────────┼────────────────────────┘
                                 ▼
┌──────────────────────────────────────────────────────────────────────┐
│  src/ai/groqClient.js — CLIENT IA UNIQUE                              │
│   executeGroqCompletion({ systemPrompt, userPrompt, outputSchema,      │
│                           featureName, temperature, maxTokens })       │
│   • SDK `openai` + baseURL Groq   • timeout 15s (AbortController)      │
│   • retry unique sur JSON invalide   • mapping d'erreurs normalisé     │
└───────────────────────────────┬──────────────────────────────────────┘
                                 ▼
              Groq API — https://api.groq.com/openai/v1
              modèle : openai/gpt-oss-120b
```

### Principes structurants

1. **Point d'entrée unique** : 8 points d'appel IA passent tous par `executeGroqCompletion`
   (`groqClient.js`). Un seul endroit à modifier pour changer de modèle, de timeout ou de politique
   de retry.
2. **Isolation du secret** : `GROQ_API_KEY` n'existe que côté serveur (`server/.env`) ; le frontend
   n'appelle jamais Groq directement.
3. **Contrats avant tout** : l'entrée est validée (Zod) *avant* l'appel, la sortie est validée (Zod)
   *après* l'appel.
4. **Prompts comme artefacts versionnés** : chaque fonctionnalité a son module `*.v1.js`
   (`version`, `feature`, `systemPrompt`, `buildUserPrompt`).

---

## 2. Les quatre règles du projet (R1-R4)

| Règle | Nom | Implémentation | Fichier |
|---|---|---|---|
| **R1** | Zero Raw PII to External LLM | Masquage nom/e-mail/téléphone/adresse + pseudonyme `Candidate A` + journal d'audit | `src/ai/anonymize.js` |
| **R2** | Structured Output Validation | Validation Zod de la sortie + **1 seul retry** sur JSON invalide | `src/ai/*Schema.js`, `groqClient.js` |
| **R3** | Resilience | Timeout **15 s** (`AbortController`), mapping `429 / 401 / 403 / réseau` | `groqClient.js` |
| **R4** | Versioned Prompts | Modules `*.v1.js` avec version sémantique et builder séparé | `src/ai/prompts/` |

### Matrice de gestion des erreurs (R3)

| Situation | Code renvoyé | HTTP |
|---|---|---|
| Clé absente / placeholder | `AI_CONFIG_ERROR` | 503 |
| Clé invalide (401/403) | `AI_CONFIG_ERROR` | 502 |
| Dépassement de délai (15 s) | `AI_TIMEOUT` | 504 |
| Quota / débit (429) | `AI_QUOTA_EXCEEDED` | 429 |
| Échec réseau | `AI_NETWORK_ERROR` | 502 |
| Sortie non conforme après retry | `AI_INVALID_OUTPUT` | 502 |

---

## 3. Choix du modèle et paramétrage

| Paramètre | Valeur | Justification |
|---|---|---|
| Fournisseur | Groq | Latence très faible, API compatible OpenAI |
| Base URL | `https://api.groq.com/openai/v1` | Compatible SDK `openai` |
| SDK | `openai` (JS) | Réutilise une lib standard ; `signal` supporté pour l'annulation |
| Modèle | `openai/gpt-oss-120b` | Compromis qualité/coût ; bonnes performances en génération structurée |
| Token de sortie | `max_completion_tokens` | Nom attendu par l'API Groq (≠ `max_tokens`) |
| Température | **0.2** par défaut ; **0.4** pour le Job Offer | Basse = déterministe/factuel ; 0.4 laisse une marge rédactionnelle |

**Températures par fonctionnalité :**

| Fonctionnalité | Température | `max_completion_tokens` |
|---|---|---|
| Candidate Summary | 0.2 | 1000 |
| Candidate ↔ Job Matching | 0.2 | 1000 |
| Interview Questions (5) | 0.2 | 1000 |
| Job Offer Generator | 0.4 | 2500 |
| Interview Assistant | 0.2 | 4000 |
| Career Advisor | 0.2 | 4000 |

Le budget de tokens est **proportionné au volume de sortie** : les modules qui produisent des objets
riches (réponses modèles + critères, plan d'apprentissage) reçoivent 4000 ; les sorties courtes, 1000.

---

## 4. Optimisation des prompts et des tokens

### 4.1 Tailles mesurées des system prompts

Mesure **réelle** (via Node, longueur de chaîne / estimation tokens ≈ caractères ÷ 4) :

| Prompt | Caractères | Tokens (≈) |
|---|---|---|
| Candidate Summary | 624 | ~156 |
| Candidate ↔ Job Matching | 775 | ~194 |
| Interview Questions (5) | 929 | ~232 |
| Career Advisor | 1527 | ~382 |
| Interview Assistant | 1535 | ~384 |
| Job Offer Generator | 1627 | ~407 |

Ces valeurs, dans la fourchette 150-410 tokens, résultent de la **compression** opérée lors de la
migration Groq (exigence #7) : suppression des répétitions, consignes consolidées, exemples JSON
minimaux (*one-shot*).

### 4.2 Leviers d'optimisation appliqués

1. **System prompts compressés** : une seule occurrence de chaque consigne, exemple de sortie unique.
2. **Sortie strictement JSON** : `"Reply ONLY with a raw JSON object (no markdown, no preamble)"`
   évite le texte parasite (donc des tokens inutiles et du parsing fragile).
3. **Budget de sortie calibré** par fonctionnalité (§3) pour éviter la sur-génération.
4. **Un seul retry** (R2) : limite la consommation en cas d'échec, sans boucle coûteuse.
5. **Anonymisation en amont** (R1) : réduit la taille du texte sensible envoyé (masquage) et le
   risque de fuite.
6. **`cleanJsonString`** : tolère d'éventuels *code fences* sans coût supplémentaire d'appel.

### 4.3 Pistes d'optimisation futures (non implémentées)

- **Cache de réponses** par empreinte (hash) d'entrée pour les consultations répétées (matching).
- **Streaming** côté UI pour la perception de latence (sans réduire les tokens).
- **Prompt caching** si le fournisseur l'expose : le system prompt (fixe) est mis en cache.
- **Réduction du `max_completion_tokens`** après analyse empirique des longueurs de sortie réelles
  (voir Mission 5).

---

## 5. Sécurité et robustesse de la couche IA

| Mesure | Détail |
|---|---|
| Secret serveur uniquement | `GROQ_API_KEY` dans `server/.env` (jamais exposée au React) |
| Anonymisation obligatoire | R1 appliqué **avant** chaque `executeGroqCompletion` |
| Validation entrée + sortie | Zod (R2) des deux côtés de l'appel |
| Anti-injection de prompt | texte libre délimité (`<recruiter_request>`, `<recruiter_notes>`, `<target_role>`) + consigne « donnée non fiable » (VULN-04) |
| Anti-hallucination | Career Advisor : « select ONLY from the provided REAL jobs list », puis re-résolution en base (`resolveMatchingJobs`) |
| Timeout strict | 15 s via `AbortController` (R3) |
| Absence de simulation en prod | le *mock* n'est actif que pour `mock-key-development` |

---

## 6. Traçabilité et observabilité

- Chaque feature renvoie son `feature` + `promptVersion` → traçabilité de la version de prompt.
- L'audit R1 (`anonymizationAudit`) est renvoyé et journalisé (`[RULE R1 ANONYMIZER]`).
- Le mode simulation journalise `[AI DEV SIMULATION]` pour distinguer un test d'un appel réel.
- Les erreurs IA sont normalisées (codes + HTTP) et remontées au middleware central
  (`errorMiddleware.js`).

---

## 7. Conclusion

L'architecture IA de TalentFlow est **centralisée, isolée et défensive** : un seul client, quatre
règles transverses (R1-R4), un modèle unique correctement paramétré et des prompts courts.
Les principaux axes d'amélioration identifiés sont la **limitation de débit** (VULN-03) et le
**cache de réponses**, qui relèvent d'évolutions ultérieures.
