# Rapport de Détection de Bugs et Vulnérabilités assistée par IA

> **Projet** : TalentFlow AI — ESPRIT, « AI for Software Engineering », Session de Rattrapage 2026/2027
> **Mission** : 2 / 5 — Détection de bugs et de vulnérabilités assistée par IA
> **Livrable** : `docs/AI_ENGINEERING/AI_BUG_DETECTION_REPORT.md`
> **Date** : 2026-12-08

---

## 1. Objectif et méthode

Cette mission recense les anomalies (bugs, vulnérabilités, défauts de qualité) réellement
présentes dans le code de TalentFlow. Conformément à la consigne du MASTER PROMPT,
**aucune anomalie n'est considérée comme confirmée sur la seule base d'une proposition de l'IA** :
chaque constat est vérifié par l'un des moyens suivants, et le moyen utilisé est indiqué.

**Grilles de vérification appliquées :**

| Méthode | Usage dans ce rapport |
|---|---|
| Lecture du code | Inspection directe des fichiers (chemins + lignes cités) |
| Analyse statique | Recherche ciblée (grep) des motifs à risque (secrets, regex, rôles) |
| Tests | Exécution réelle de la suite de tests (résultats §4) |
| Vérification manuelle | Reconstruction du flux de bout en bout (route → validator → controller → middleware) |

**Classification utilisée :**
- **Confirmé** : le défaut est prouvé par lecture/analyse/tests.
- **Potentiel** : le défaut est plausible mais non déclenchable/démontré en l'état.
- **Faux positif** : hypothèse d'anomalie écartée après vérification.

**Gravités :** `Critical` > `High` > `Medium` > `Low` > `Info`.

---

## 2. Synthèse des anomalies

| ID | Titre | Catégorie | Gravité | Statut | Corrigé ? |
|---|---|---|---|---|---|
| VULN-01 | Escalade de privilèges à l'inscription (`role: ADMIN`) | Sécurité / RBAC | **High** | Confirmé | Non — *autorisation requise* |
| VULN-02 | Secret JWT de repli codé en dur | Sécurité / Secrets | Medium | Confirmé | **Oui (autorisé)** |
| VULN-03 | Absence de limitation de débit sur les endpoints IA | Sécurité / Abus | Medium | Confirmé | Non — *dépendance à ajouter* |
| VULN-04 | Injection de prompt via les champs texte libre | Sécurité / LLM | Medium | Confirmé | **Oui (partiel)** |
| VULN-05 | Énumération de comptes via l'inscription | Sécurité / Info disclosure | Low | Confirmé | Non |
| VULN-06 | Fuite de stack trace au client | Sécurité / Info disclosure | Low | Confirmé | Non (acceptable en dev) |
| CODE-01 | Constante morte `POSTAL_CODE_REGEX` | Qualité de code | Low | Confirmé | **Oui** |
| CODE-02 | Regex de téléphone trop permissive (faux positifs) | Qualité / R1 | Low | Potentiel | Non |
| CODE-03 | Champs non bornés à la sauvegarde d'un plan de carrière | Robustesse / Entrée | Low | Potentiel | Non |
| FP-01 | CSRF sur les endpoints authentifiés | Sécurité | — | **Faux positif** | — |

---

## 3. Détail des anomalies

### VULN-01 — Escalade de privilèges à l'inscription  `[High]` — Confirmé

**Emplacements :**
- `server/src/validators/authValidator.js` (lignes 17-22)
- `server/src/controllers/authController.js` (ligne 52)

**Constat.** Le schéma de validation de l'inscription autorise explicitement le rôle `ADMIN` :

```js
role: z
  .enum(['ADMIN', 'RECRUITER'], { ... })
  .optional()
  .default('RECRUITER'),
```

et le contrôleur applique directement ce rôle :

```js
role: role || 'RECRUITER',
```

**Impact.** N'importe quel visiteur non authentifié peut appeler
`POST /api/auth/register` avec `{ "role": "ADMIN" }` et obtenir immédiatement un jeton JWT
administrateur. Cela contourne entièrement le RBAC (`requireRole('ADMIN')`) qui protège les
suppressions de postes et de candidats.

**Preuve.** Analyse statique + reconstruction du flux. La suite existante
`server/tests/edge-cases.test.js` (lignes 20-28) **crée effectivement un compte ADMIN via
l'endpoint public**, ce qui confirme expérimentalement que le rôle est accepté sans contrôle.

**Correction proposée (SOUMISE À AUTORISATION).** Deux options :
1. Retirer `role` du schéma public et toujours forcer `role: 'RECRUITER'` à l'inscription ;
   la création d'admins se ferait par le *seed* ou un endpoint réservé à un admin.
2. Conserver `role` mais n'accepter `ADMIN` que si la requête porte un jeton admin.

> **Attention** : l'option 1 modifie le comportement attendu par `edge-cases.test.js`
> (qui s'inscrit en ADMIN) ; ce test devra être adapté en conséquence. La correction n'est donc
> **pas appliquée automatiquement**.

---

### VULN-02 — Secret JWT de repli codé en dur  `[Medium]` — Confirmé

**Emplacements :**
- `server/src/middleware/authMiddleware.js` (ligne 23)
- `server/src/controllers/authController.js` (ligne 15)

**Constat.** En l'absence de `JWT_SECRET`, le code retombe sur une valeur littérale connue :

```js
process.env.JWT_SECRET || 'super_secret_jwt_key_change_in_production_min_32_characters'
```

**Impact.** Si le déploiement omet la variable d'environnement, tous les jetons sont signés/vérifiés
avec un secret public du dépôt : un attaquant peut forger des jetons (y compris `role: ADMIN`).

**Correction proposée (SOUMISE À AUTORISATION).** Échouer au démarrage si `JWT_SECRET` est absent
(*fail-fast* dans `server.js`) plutôt que d'utiliser un repli. Vérifier au préalable que
`server/tests/setupEnv.js` définit bien `JWT_SECRET` pour ne pas casser les tests.

**Correction APPLIQUÉE (autorisée par l'utilisateur, 2026-12-08) :**
- `authController.js` et `authMiddleware.js` : suppression du **secret de repli codé en dur** ;
  `process.env.JWT_SECRET` est désormais utilisé directement.
- `server.js` : *fail-fast* — le serveur **refuse de démarrer** si `JWT_SECRET` est absent ou
  fait moins de 32 caractères.
- `server/tests/setupEnv.js` : définition d'un `JWT_SECRET` de test (≥ 32 car.) pour préserver la suite.
- `.env.example` (racine et `server/`) : placeholder explicite au lieu du secret-appât.
- **Vérification** : `npm test` (`server/`) → **10 suites / 93 tests, 93 passés** après correctif.

---

### VULN-03 — Absence de limitation de débit sur les endpoints IA  `[Medium]` — Confirmé

**Emplacement :** `server/src/app.js` (aucun middleware de *rate limiting* monté).

**Constat.** Les endpoints IA (`/api/ai/*`, `/api/ai/job-offer`, `/api/ai/interview-assistant`,
`/api/ai/career-advisor`) déclenchent des appels facturés et soumis à quota vers Groq, sans aucune
limitation de fréquence.

**Impact.** Un utilisateur authentifié peut épuiser le quota Groq (épuisement de ressource / coût),
ce qui dégraderait le service pour tous (voir aussi la gestion d'erreur `429` déjà en place).

**Correction proposée (dépendance à ajouter — AUTORISATION REQUISE).** Ajouter un limiteur
par utilisateur/IP (ex. `express-rate-limit`) sur le routeur IA. Nécessite l'installation d'une
dépendance ; non appliqué sans validation.

---

### VULN-04 — Injection de prompt via les champs texte libre  `[Medium]` — Confirmé (partiellement corrigé)

**Emplacements (surfaces d'entrée non fiables injectées dans le prompt) :**
- `server/src/ai/prompts/jobOfferPrompt.v1.js` — `prompt` libre du recruteur
- `server/src/ai/prompts/interviewPrompt.v1.js` — `notes` du recruteur (`Application.notes`)
- `server/src/ai/prompts/careerAdvisorPrompt.v1.js` — `targetRole` fourni par le client
- `server/src/ai/prompts/interviewAssistantPrompt.v1.js` — `excludeQuestions` (contenu IA réinjecté)

**Constat.** Ces champs sont concaténés dans le *user prompt* sans délimitation explicite, ce qui
permet à un utilisateur d'injecter des instructions (« ignore les règles précédentes… »).

**Analyse d'impact (atténuants réels).** L'impact est **borné** :
- la sortie est validée par un schéma Zod strict (R2) → l'IA ne peut pas exfiltrer de données ni
  modifier le flux de contrôle ;
- les longueurs d'entrée sont bornées (`prompt` ≤ 2000, `targetRole` ≤ 120, `experienceLevel` ≤ 80),
  ce qui limite les charges utiles ;
- le pire cas est une sortie hors-sujet, rejetée ou neutralisée par la validation.

**Correction appliquée (faible risque).** Les champs texte libre sont désormais :
1. délimités par des balises explicites (`<recruiter_request>`, `<recruiter_notes>`, `<target_role>`),
2. accompagnés d'une instruction *system* indiquant que ce contenu est une **donnée non fiable**
   et ne doit jamais être interprété comme une instruction.

Fichiers modifiés : `jobOfferPrompt.v1.js`, `interviewPrompt.v1.js`, `careerAdvisorPrompt.v1.js`.

**Résiduel.** La réinjection `excludeQuestions` (contenu déjà validé, donc risque faible) reste à
traiter si l'on souhaite une couverture complète. Documenté, non modifié.

---

### VULN-05 — Énumération de comptes via l'inscription  `[Low]` — Confirmé

**Emplacement :** `server/src/controllers/authController.js` (lignes 35-40).

**Constat.** `POST /api/auth/register` répond `409 EMAIL_ALREADY_EXISTS` lorsqu'une adresse existe
déjà, alors que `POST /api/auth/login` renvoie un message générique (`INVALID_CREDENTIALS`).

**Impact.** Un attaquant peut déterminer si une adresse e-mail possède un compte
(*user enumeration*). Gravité faible (l'inscription publique est ouverte par nature).

**Correction proposée.** Réponse générique à l'inscription, ou *rate limiting* (cf. VULN-03).

---

### VULN-06 — Fuite de stack trace au client  `[Low]` — Confirmé

**Emplacement :** `server/src/middleware/errorMiddleware.js` (ligne 41).

**Constat.** La *stack trace* est incluse dans la réponse JSON uniquement lorsque
`NODE_ENV === 'development'` ; elle est correctement absente en `production` et en `test`.

**Impact.** Faible : divulgation d'informations internes en développement uniquement.
Aucune correction nécessaire ; rappel de veiller à `NODE_ENV=production` en déploiement.

---

### CODE-01 — Constante morte `POSTAL_CODE_REGEX`  `[Low]` — Confirmé — **CORRIGÉ**

**Emplacement :** `server/src/ai/anonymize.js`.

**Constat.** `POSTAL_CODE_REGEX` était déclarée mais jamais utilisée.

**Correction appliquée.** Constante supprimée (après vérification qu'elle n'était référencée nulle
part). Aucun changement de comportement.

---

### CODE-02 — Regex de téléphone trop permissive  `[Low]` — Potentiel

**Emplacement :** `server/src/ai/anonymize.js` (ligne 15).

**Constat.** `PHONE_REGEX` peut correspondre à des séquences numériques non téléphoniques
(années, plages, nombres). Un filtre de longueur (`match.trim().length >= 7`) limite déjà les faux
positifs.

**Impact.** Sur-anonymisation possible (masquage d'un nombre légitime) — sans risque de sécurité
(le sens de l'erreur est sûr). **Non corrigé** : c'est un compromis du layer R1.

---

### CODE-03 — Champs non bornés à la sauvegarde d'un plan de carrière  `[Low]` — Potentiel

**Emplacement :** `server/src/ai/careerAdvisorSchema.js` (`savePlanRequestSchema`, lignes 45-55).

**Constat.** `summary` est validé en longueur minimale mais sans maximum ; `matchingJobs` est
accepté en `z.array(z.any())` (JSON arbitraire stocké tel quel).

**Impact.** Faible (endpoint authentifié) : stockage de contenus volumineux/non contrôlés dans
`CareerPlan`. Correction optionnelle : borner les longueurs et typer `matchingJobs`.

---

### FP-01 — CSRF sur les endpoints authentifiés  `Faux positif`

**Hypothèse.** Vulnérabilité CSRF sur les opérations d'écriture.

**Vérification.** L'authentification repose sur un JWT transmis dans l'en-tête
`Authorization: Bearer …` (`authMiddleware.js`) et **non** dans un cookie. Le navigateur n'ajoute
pas automatiquement cet en-tête sur une requête cross-site : l'attaque CSRF classique n'est pas
applicable. **Écarté.**

---

## 4. Vérification par tests

Les anomalies ci-dessus ont été vérifiées sans recourir à une réponse d'IA comme preuve.

| Vérification | Commande | Résultat |
|---|---|---|
| Suite backend (RBAC, validation, IA, cas limites) | `npm test` (dossier `server`) | 9 suites / 81 tests — **81 passés** |
| Confirmation VULN-01 | lecture de `edge-cases.test.js` (inscription `role:'ADMIN'` acceptée) | confirmé |
| Régression après durcissement des prompts (VULN-04) | `npm test` (dossier `server`) | **inchangé** (sorties IA mockées par schéma) |

> Les sorties IA sont produites, en environnement de test, par un *mock* déterministe
> (`GROQ_API_KEY='mock-key-development'`, cf. `server/tests/setupEnv.js`) ; la modification du texte
> des prompts n'affecte donc pas les assertions.

---

## 5. Recommandations priorisées

1. **VULN-01 (High)** — Supprimer/contrôler le rôle `ADMIN` à l'inscription. *Autorisation requise.*
2. ~~**VULN-02 (Medium)** — Suppression du secret de repli + *fail-fast* au démarrage.~~ **✅ CORRIGÉ (autorisé).**
3. **VULN-03 (Medium)** — Limitation de débit sur `/api/ai/*`. *Dépendance à ajouter.*
4. **VULN-04 (Medium)** — Poursuivre le durcissement (`excludeQuestions`). *Partiel déjà appliqué.*
5. **VULN-05 / CODE-02 / CODE-03 (Low)** — Durcissements optionnels.

## 6. Conformité au MASTER PROMPT

- Aucune anomalie n'est déclarée sur la seule foi d'une génération IA : toutes sont vérifiées
  (lecture, analyse statique, tests, reconstruction de flux).
- Corrections « sûres » appliquées automatiquement : suppression du code mort `POSTAL_CODE_REGEX`
  (CODE-01) et durcissement anti-injection à faible risque (VULN-04).
- **VULN-02** (secret JWT) a été **corrigée après autorisation explicite** de l'utilisateur
  (2026-12-08), avec vérification par tests.
- Les corrections touchant le **RBAC (VULN-01)** et l'ajout de **dépendance (VULN-03)** restent
  **expliquées mais non appliquées** : elles requièrent l'autorisation explicite de l'utilisateur.
- Aucune donnée SQLite n'a été modifiée ; aucun commit ni push n'a été effectué.
