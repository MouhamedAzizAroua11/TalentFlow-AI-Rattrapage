/**
 * ====================================================
 * Jest global test setup (backend)
 * server/tests/setupEnv.js
 *
 * Exécuté avant chaque suite de tests. Force l'utilisation de la clé de
 * simulation IA (`mock-key-development`) afin que les tests automatisés
 * soient déterministes et n'appellent JAMAIS la véritable API Anthropic.
 *
 * Conformément aux règles du projet :
 *   - les mocks sont autorisés UNIQUEMENT pour les tests automatisés ;
 *   - aucune fausse clé n'est utilisée en environnement réel.
 *
 * Si une clé est déjà fournie par l'environnement (ex. CI), elle est
 * respectée : ce fichier n'écrase jamais une valeur existante.
 * ====================================================
 */
if (!process.env.ANTHROPIC_API_KEY) {
  process.env.ANTHROPIC_API_KEY = 'mock-key-development';
}
