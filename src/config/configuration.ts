export default () => ({
  port: parseInt(process.env.PORT, 10) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  database: {
    url: process.env.DATABASE_URL,
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY,
    apiBaseUrl: process.env.GEMINI_API_BASE_URL || 'https://generativelanguage.googleapis.com',
    model: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  },
  ai: {
    rateLimitRpm: parseInt(process.env.AI_RATE_LIMIT_RPM, 10) || 20,
    cacheTtlSec: parseInt(process.env.AI_CACHE_TTL_SEC, 10) || 300,
  },
});