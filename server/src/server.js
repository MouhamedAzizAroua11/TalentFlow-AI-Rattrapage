require('dotenv').config();
const app = require('./app');
const prisma = require('./utils/prisma');

const PORT = process.env.PORT || 5000;

// Mandatory Startup Validation (Rule R3 & R5)
const checkEnvironment = () => {
  console.log('----------------------------------------------------');
  console.log('TalentFlow Backend Service Initialization');
  console.log('----------------------------------------------------');

  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    console.error('[FATAL] JWT_SECRET is not set or shorter than 32 characters. Refusing to start.');
    console.error('        Set a strong JWT_SECRET (>= 32 characters) in server/.env.');
    process.exit(1);
  }
  console.log('[SECURITY] JWT_SECRET detected.');

  // Rule R3: Detect Groq API Key presence at startup with clear messaging
  if (!process.env.GROQ_API_KEY || process.env.GROQ_API_KEY === 'your_groq_api_key_here') {
    console.warn('[AI WARNING] GROQ_API_KEY is not configured in .env.');
    console.warn('[AI WARNING] AI features will operate in simulated or disabled mode until a valid key is provided.');
  } else {
    console.log(`[AI INFO] Groq API Key detected. Provider: ${process.env.AI_PROVIDER || 'groq'}. Configured model: ${process.env.AI_MODEL || 'openai/gpt-oss-120b'}`);
  }
};

// Start Server & Test Database Connection
const startServer = async () => {
  try {
    checkEnvironment();

    // Verify database connection
    await prisma.$connect();
    console.log('[DATABASE] SQLite connection established successfully via Prisma.');

    app.listen(PORT, () => {
      console.log(`[SERVER] TalentFlow API running on http://localhost:${PORT}`);
      console.log(`[HEALTH] Health check available at http://localhost:${PORT}/api/health`);
      console.log('----------------------------------------------------');
    });
  } catch (error) {
    console.error('[FATAL] Failed to start server:', error);
    process.exit(1);
  }
};

startServer();
