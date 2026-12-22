import dotenv from 'dotenv';

// Load environment variables from .env file
dotenv.config();

// Parse an integer env var, falling back when missing, non-numeric or out of range
const intInRange = (value, fallback, min, max) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
};

export const config = {
  // Server settings
  port: intInRange(process.env.PORT, 3000, 1, 65535),
  nodeEnv: process.env.NODE_ENV || 'development',

  // PokeAPI settings
  pokeapi: {
    baseUrl: process.env.POKEAPI_BASE_URL || 'https://pokeapi.co/api/v2'
  },

  // Pagination settings
  pagination: {
    defaultLimit: intInRange(process.env.DEFAULT_PAGE_LIMIT, 20, 1, 100),
    maxSearchLimit: intInRange(process.env.MAX_SEARCH_LIMIT, 10000, 1, 100000)
  }
};
