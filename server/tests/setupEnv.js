/**
 * ====================================================
 * Jest global test setup (backend)
 * server/tests/setupEnv.js
 *
 * Exécuté avant chaque suite de tests. Force l'utilisation de la clé de
 * simulation IA (`mock-key-development`) afin que les tests automatisés
 * soient déterministes et n'appellent JAMAIS la véritable API Groq.
 *
 * Conformément aux règles du projet :
 *   - les mocks sont autorisés UNIQUEMENT pour les tests automatisés ;
 *   - aucune fausse clé n'est utilisée en environnement réel.
 *
 * Si une clé est déjà fournie par l'environnement (ex. CI), elle est
 * respectée : ce fichier n'écrase jamais une valeur existante.
 * ====================================================
 */
if (!process.env.GROQ_API_KEY) {
  process.env.GROQ_API_KEY = 'mock-key-development';
}

// JWT_SECRET is mandatory (no hardcoded fallback in the app anymore, cf. VULN-02).
// Tests that exercise auth must have a secret available.
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = 'test_jwt_secret_for_automated_tests_min_32_chars';
}
