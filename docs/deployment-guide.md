# Guide de Déploiement — TalentFlow AI (Rattrapage 2026/2027)

> Ce guide décrit la préparation du déploiement en **préservant l'infrastructure existante** (Render + Vercel).
> **Aucun déploiement n'a été effectué** : il requiert l'autorisation explicite de l'étudiant.

---

## 1. Architecture de déploiement (existante, préservée)

```mermaid
graph LR
    User["Utilisateur"] --> Vercel["Vercel — SPA React (client)"]
    Vercel -->|"rewrite /api/*"| Render["Render — API Express (server)"]
    Render --> DB[("SQLite (persistant)")]
    Render --> Claude["Anthropic Claude API"]
```

- **Frontend** : Vercel — build statique Vite (`client/vercel.json`).
- **Backend** : Render — service web Node (`render.yaml`).
- **Base** : SQLite (fichier persistant).
- **Fichiers d'infra `render.yaml` et `client/vercel.json` : NON modifiés.**

### Rappel `client/vercel.json` (existant)
```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "framework": "vite",
  "rewrites": [
    { "source": "/api/(.*)", "destination": "https://talentflow-api.onrender.com/api/$1" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

### Rappel `render.yaml` (existant)
```yaml
services:
  - type: web
    name: talentflow-api
    env: node
    plan: free
    region: frankfurt
    rootDir: server
    buildCommand: npm install && npx prisma generate && npx prisma db push && npm run seed
    startCommand: npm start
    envVars:
      - key: NODE_ENV
        value: production
      - key: PORT
        value: 10000
      - key: DATABASE_URL
        value: file:./prod.db
      - key: JWT_SECRET
        generateValue: true
      - key: AI_MODEL
        value: claude-3-5-sonnet-20241022
      - key: ANTHROPIC_API_KEY
        sync: false   # à définir dans le dashboard Render
```

---

## 2. Variables d'environnement

### 2.1 Backend (`server`)
| Variable | Rôle | Valeur locale | Valeur prod |
|---|---|---|---|
| `PORT` | Port HTTP | `5000` | `10000` |
| `NODE_ENV` | Environnement | `development` | `production` |
| `CLIENT_URL` | CORS | `http://localhost:5173` | URL Vercel |
| `DATABASE_URL` | Base SQLite | `file:./dev.db` | `file:./prod.db` |
| `JWT_SECRET` | Signature JWT | (32+ caractères) | généré par Render |
| `JWT_EXPIRES_IN` | Expiration token | `24h` | `24h` |
| `ANTHROPIC_API_KEY` | Clé Claude | **à définir** | **à définir** |
| `AI_MODEL` | Modèle Claude | `claude-3-5-sonnet-20241022` | idem |
| `AI_TIMEOUT_MS` | Timeout IA | `15000` | `15000` |

### 2.2 Où configurer `ANTHROPIC_API_KEY` (sans jamais afficher sa valeur)

**En local** :
1. Copier `server/.env.example` vers `server/.env` (fichier **non committé**).
2. Remplacer la ligne `ANTHROPIC_API_KEY=your_anthropic_api_key_here` par la clé réelle.

**En production (Render)** :
1. Tableau de bord Render → service `talentflow-api` → **Environment**.
2. Ajouter la variable `ANTHROPIC_API_KEY` (valeur masquée, jamais affichée dans les logs).
3. Redéployer le service.

> ⚠️ La clé ne doit **jamais** être committée, ni affichée, ni copiée dans le frontend.
> Sans clé valide, les endpoints IA renvoient **`503 AI_CONFIG_ERROR`** (comportement attendu). Aucune réponse IA n'est simulée en production.

---

## 3. Base de données

- **Convention du projet** : `npx prisma db push` (le dépôt **ne contient pas** de dossier `prisma/migrations/`).
- Les 3 nouvelles tables (`interview_sessions`, `interview_questions`, `career_plans`) sont **purement additives** : `db push` les crée **sans modifier** les tables existantes ni leur contenu.
- **Vérification préalable (recommandée avant application prod)** :
  ```bash
  cd server
  npx prisma validate      # valide le schéma
  npx prisma db push       # applique de façon additive
  ```
- **Sauvegarde** : sauvegarder le fichier SQLite de production avant toute application de schéma.

> Alternative si le projet adoptait un jour les migrations Prisma : générer une migration additive et réversible
> (`npx prisma migrate dev --name add_ai_modules`) puis `npx prisma migrate deploy` en production. **Non retenue ici** car le projet n'utilise pas de migrations.

---

## 4. Commandes de build & de démarrage

### 4.1 Frontend (Vercel)
```bash
cd client
npm install
npm run build        # → dist/
```

### 4.2 Backend (Render)
```bash
cd server
npm install
npx prisma generate
npx prisma db push
npm run seed         # optionnel (données de démonstration)
npm start
```

---

## 5. Procédure de déploiement (à exécuter après autorisation)

1. **Vérifier** la non-régression : `cd server && npm test` puis `cd client && npm test`.
2. **Sauvegarder** la base de production.
3. **Configurer** les variables d'environnement Render (dont `ANTHROPIC_API_KEY`).
4. **Déployer le backend** : Render lit `render.yaml` (build + `db push` + seed).
5. **Déployer le frontend** : Vercel lit `client/vercel.json`.
6. **Vérifier** la production (voir §6).

---

## 6. Vérification de production (checklist)

| # | Vérification | Attendu |
|---|---|---|
| 1 | `GET /api/health` | `200 { status: "ok" }` |
| 2 | Connexion (login) | JWT valide |
| 3 | `POST /api/ai/interview-assistant/generate` avec un `jobId` | `200` (ou `503 AI_CONFIG_ERROR` si clé absente) |
| 4 | `POST /api/ai/career-advisor/analyze` avec un `candidateId` | `200` + `matchingJobs` réels |
| 5 | Accès sans token aux routes IA | `401` |
| 6 | Accès avec rôle non autorisé | `403` |
| 7 | Endpoints IA existants (`/api/ai/summary|match|questions`) | inchangés, fonctionnels |
| 8 | Persistance (session/plan) | créés et relus correctement |

---

## 7. Intégration continue (CI)

- Aucune configuration CI n'a été modifiée dans ce dépôt.
- Les tests sont exécutables manuellement :
  ```bash
  cd server && npm test
  cd client && npm test
  ```
- **Point de vigilance** : `@babel/types` n'apparaît pas dans `package-lock.json`. Si une CI réinstalle les dépendances « proprement », vérifier la résolution de `@babel/types` avant d'exécuter Jest.

---

## 8. Ce qui est prêt / ce qui manque

| Élément | Statut |
|---|---|
| Frontend prêt au build | ✅ (`npm run build` OK) |
| Backend prêt au démarrage | ✅ |
| Schéma DB additif | ✅ (validation recommandée avant prod) |
| Configuration Render/Vercel | ✅ préservée, non modifiée |
| `ANTHROPIC_API_KEY` | ⛔ **à définir par l'étudiant** (local + Render) |
| Déploiement effectif | ⛔ **en attente d'autorisation** |
