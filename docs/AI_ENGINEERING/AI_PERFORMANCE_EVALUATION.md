# Évaluation des Performances et des Limites de l'IA

> **Projet** : TalentFlow AI — ESPRIT, « AI for Software Engineering », Session de Rattrapage 2026/2027
> **Mission** : 5 / 5 — Mesure des performances et des limites
> **Livrable** : `docs/AI_ENGINEERING/AI_PERFORMANCE_EVALUATION.md`
> **Date** : 2026-12-08
> **Modèle** : `openai/gpt-oss-120b` via Groq (`https://api.groq.com/openai/v1`)

---

## 1. Protocole

- **Campagne principale** : **20 requêtes Groq réelles**, séquentielles, couvrant les 6 fonctionnalités IA.
- **Campagne de reprise** : **3 requêtes réelles supplémentaires** ciblant les fonctionnalités ayant subi
  un plafond de débit (attente de réinitialisation du quota + espacement).
- Chaque appel reproduit **exactement** les paramètres de `executeGroqCompletion`
  (même modèle, même `temperature`, même `max_completion_tokens`, mêmes prompts, même validation Zod).
- Mesures capturées : **latence** (ms), **tokens** (`prompt` / `completion` / `total`, dont
  `reasoning_tokens`), **statut HTTP** et **conformité au schéma** (validation Zod).
- **Aucune base de données** n'a été lue ou écrite. Aucun résultat n'est simulé.

---

## 2. Résultats — campagne principale (20 requêtes)

| Indicateur | Valeur |
|---|---|
| Requêtes exécutées | **20** |
| Requêtes valides (Zod PASS) | **13** |
| Requêtes rejetées (HTTP 429) | **7** |
| Taux de succès brut | **65,0 %** |
| Latence (valides) — min / moy / max | 622 ms / 1387 ms / 3727 ms |
| Tokens prompt (valides) | 5 016 |
| Tokens completion (valides) | 7 135 |
| Tokens total (valides) | 12 151 |
| Tokens moyen / requête valide | **935** |

### Détail par fonctionnalité (campagne principale)

| Fonctionnalité | Appels | OK | Latence moy. (ms) | Observation |
|---|---|---|---|---|
| Candidate Summary | 4 | 4 | **751** | Rapide, stable |
| Candidate ↔ Job Matching | 3 | 3 | **842** | Rapide, stable |
| Interview Questions (5) | 3 | 3 | **1 889** | Latence moyenne |
| Job Offer Generator | 3 | 2 | **1 555** | 1 × 429 (quota) |
| Interview Assistant | 4 | 1 | 3 727 | 3 × 429 (quota) |
| Career Advisor | 3 | 0 | — | 3 × 429 (quota) |

> Les échecs de la campagne principale sont **exclusivement** des HTTP **429** (plafond de débit),
> **aucun** échec de validation JSON/schéma : la qualité de sortie est de **100 %** parmi les appels
> ayant abouti.

---

## 3. Résultats — campagne de reprise (3 requêtes)

Après attente de la fenêtre de quota (65 s) et espacement (20 s), les fonctionnalités lourdes ont
abouti :

| Fonctionnalité | Statut | Latence (ms) | Tokens total |
|---|---|---|---|
| Job Offer Generator | OK (Zod PASS) | 2 205 | 1 363 |
| Interview Assistant | OK (Zod PASS) | **7 801** | 3 144 |
| Career Advisor | OK (Zod PASS) | 2 604 | 1 755 |

**Bilan consolidé** : **16 appels valides / 23 appels réels**. Latence moyenne consolidée ≈ **1 915 ms**
(min 622 ms, max 7 801 ms).

---

## 4. Analyse

### 4.1 Latence

- Les fonctionnalités **court texte** (résumé, matching) sont **sub-seconde à ~0,8 s** : excellentes
  pour un usage interactif.
- Les fonctionnalités **à sortie riche** sont plus lentes : `interview_questions` ~1,9 s,
  `interview_assistant` jusqu'à **7,8 s** (8 questions avec réponse modèle + critères, ~2 600 tokens de sortie).
- Le **timeout R3 (15 s)** offre une marge suffisante : aucune requête n'a atteint le plafond.

### 4.2 Tokens et surcoût de « raisonnement »

`gpt-oss-120b` est un **modèle de raisonnement** : une partie des `completion_tokens` est consommée
en `reasoning_tokens`, invisibles dans la réponse finale.

| Fonctionnalité | completion_tokens | dont reasoning | Part raisonnement |
|---|---|---|---|
| Candidate Summary | 259 | 135 | **52 %** |
| Candidate ↔ Job Matching | 408 | 317 | **78 %** |
| Interview Assistant | 1652 | 331 | 20 % |
| Job Offer Generator | 720 | 354 | 49 % |

**Conséquence d'optimisation** : une part notable du budget est « dépensée » en raisonnement.
C'est un levier important pour la maîtrise des coûts (voir Mission 4).

### 4.3 Limites observées — plafond de débit (evidence réelle)

Les réponses HTTP 429 sont explicites et fournissent la limite exacte du **tier gratuit** :

```
429 Rate limit reached for model `openai/gpt-oss-120b` ... service tier `on_demand`
on tokens per minute (TPM): Limit 8000, Used 6822, Requested 1264.
```

**Interprétation :**
- Le tier gratuit impose **8 000 tokens/minute (TPM)**. Un utilisateur abusant des endpoints IA
  épuiserait ce quota en quelques requêtes (surtout les fonctionnalités à `max_completion_tokens=4000`).
- Cela **confirme concrètement VULN-03** (absence de limitation de débit) pointé en Mission 2.
- Le client mappe correctement ce cas : `AI_QUOTA_EXCEEDED` → HTTP **429** (règle R3).

---

## 5. Limites de l'évaluation

- **Tier gratuit** : les mesures reflètent un quota gratuit (TPM = 8 000), pas un tier payant.
- **Échantillon réduit** : 16 appels valides — suffisant pour un ordre de grandeur, non pour une
  garantie statistique.
- **Variabilité** : la latence dépend de la charge du fournisseur (files d'attente observées
  `queue_time` jusqu'à 0,28 s).
- Aucune mesure de **qualité sémantique** automatique (pertinence des réponses) n'est incluse :
  elle a été vérifiée manuellement sur des échantillons (ex. offre « Développeur Flutter » cohérente
  en français).

---

## 6. Recommandations

1. **Limitation de débit** (VULN-03) : indispensable vu le plafond TPM observé.
2. **Réduire `max_completion_tokens`** de `interview_assistant`/`career_advisor` (4000 → ~2500)
   après observation des longueurs réelles, pour élargir le nombre de requêtes/minutes.
3. **Cache de réponses** sur les consultations répétées (matching).
4. **Retry avec backoff** (déjà partiellement présent en R2 pour le JSON ; à étendre au 429) pour
   lisser les pics, ou **file d'attente** côté serveur.
5. **Passage au tier payant** si l'usage dépasse les besoins de démonstration.

---

## 7. Conclusion

Le service IA de TalentFlow est **rapide et fiable** (0 % d'échec de validation sur les appels
aboutis), mais **borné par le quota du tier gratuit de Groq** (8 000 TPM), ce qui rend la
**limitation de débit** et la **réduction des budgets de tokens** prioritaires.

## 8. Conformité au MASTER PROMPT

- Campagne de **20 requêtes réelles** exécutée (+ 3 reprises), chiffres bruts reportés tels quels.
- **Aucun résultat inventé** ; les échecs (429) sont documentés, non masqués.
- Aucune donnée SQLite touchée ; aucun commit ni push. Le script de campagne a été supprimé après usage.
