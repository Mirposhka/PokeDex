import * as pokemonService from '../services/pokemonService.js';
import { config } from '../config/index.js';

const MAX_LIMIT = 100;

// Parse a 1..max integer query param: undefined when absent, NaN when invalid
const parseQueryInt = (value, max = Number.MAX_SAFE_INTEGER) => {
  if (value === undefined || value === '') {
    return undefined;
  }
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    return NaN;
  }
  const parsed = Number(value);
  return parsed >= 1 && parsed <= max ? parsed : NaN;
};

const getPagination = (query) => {
  const page = parseQueryInt(query.page);
  const limit = parseQueryInt(query.limit, MAX_LIMIT);
  if (Number.isNaN(page) || Number.isNaN(limit)) {
    return null;
  }
  return {
    page: page ?? 1,
    limit: limit ?? config.pagination.defaultLimit
  };
};

const INVALID_PAGINATION =
  'Invalid page or limit: page must be a whole number of at least 1 and limit a whole number from 1 to 100.';

const invalidPagination = (res, { api = false } = {}) => {
  if (api) {
    return res.status(400).json({ success: false, error: INVALID_PAGINATION });
  }
  return res.status(400).render('error', {
    pageTitle: 'Invalid request',
    message: 'Invalid request',
    error: INVALID_PAGINATION
  });
};

// Log the real error server-side and show only a generic message to the client
const sendError = (res, error, heading, { api = false } = {}) => {
  console.error(`${heading}:`, error);
  const status = error.status || 500;
  const message =
    status === 503
      ? 'The Pokemon service is temporarily unavailable. Please try again later.'
      : 'Something went wrong. Please try again later.';
  if (api) {
    return res.status(status).json({ success: false, error: message });
  }
  return res
    .status(status)
    .render('error', { pageTitle: 'Error', message: heading, error: message });
};

// ============================================
// VIEW CONTROLLERS (Return HTML via EJS)
// ============================================

/**
 * Home page - List all Pokemon with pagination
 */
export const getHomePage = async (req, res) => {
  const pagination = getPagination(req.query);
  if (!pagination) {
    return invalidPagination(res);
  }
  const { page, limit } = pagination;

  try {
    // Fetch data from services in parallel
    const [data, types] = await Promise.all([
      pokemonService.getAllPokemon(page, limit),
      pokemonService.getPokemonTypes()
    ]);

    // Render the index template
    res.render('index', {
      ...data,
      types,
      limit,
      searchQuery: '',
      selectedType: '',
      isSearchPage: false,
      currentUrl: req.originalUrl,
      pageTitle: page > 1 ? `Pokemon - Page ${page}` : 'Pokemon'
    });
  } catch (error) {
    sendError(res, error, 'Failed to load Pokemon');
  }
};

/**
 * Pokemon detail page
 */
export const getPokemonDetails = async (req, res) => {
  const { nameOrId } = req.params;
  // Only allow same-site paths as the back target (no open redirect)
  const back =
    typeof req.query.back === 'string' && /^\/(?![/\\])/.test(req.query.back)
      ? req.query.back
      : '/';

  try {
    const pokemon = await pokemonService.getPokemonDetails(nameOrId);

    if (!pokemon) {
      return res.status(404).render('error', {
        pageTitle: 'Not found',
        message: 'Pokemon not found',
        error: `No Pokemon found with name or ID: ${nameOrId}`
      });
    }

    res.render('pokemon', { pokemon, backUrl: back, pageTitle: pokemon.displayName });
  } catch (error) {
    sendError(res, error, 'Failed to load Pokemon details');
  }
};

/**
 * Search results page
 */
export const searchPokemon = async (req, res) => {
  const pagination = getPagination(req.query);
  if (!pagination) {
    return invalidPagination(res);
  }
  const { page, limit } = pagination;
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  try {
    const [data, types] = await Promise.all([
      pokemonService.searchPokemon(query, page, limit),
      pokemonService.getPokemonTypes()
    ]);

    res.render('index', {
      ...data,
      types,
      limit,
      searchQuery: query,
      selectedType: '',
      isSearchPage: true,
      currentPage: data.currentPage ?? page,
      totalPages: data.totalPages ?? 0,
      hasNextPage: data.hasNextPage ?? false,
      hasPrevPage: data.hasPrevPage ?? false,
      currentUrl: req.originalUrl,
      pageTitle: query ? `Search: ${query}` : 'Search'
    });
  } catch (error) {
    sendError(res, error, 'Search failed');
  }
};

/**
 * Filter by type page
 */
export const getPokemonByType = async (req, res) => {
  const pagination = getPagination(req.query);
  if (!pagination) {
    return invalidPagination(res);
  }
  const { page, limit } = pagination;
  const type = req.params.type.toLowerCase();

  try {
    const [data, types] = await Promise.all([
      pokemonService.getPokemonByType(type, page, limit),
      pokemonService.getPokemonTypes()
    ]);

    if (!data) {
      return res.status(404).render('error', {
        pageTitle: 'Not found',
        message: 'Type not found',
        error: `No Pokemon type found: ${type}`
      });
    }

    res.render('index', {
      ...data,
      types,
      limit,
      searchQuery: '',
      selectedType: type,
      isSearchPage: false,
      currentUrl: req.originalUrl,
      pageTitle: `${type.charAt(0).toUpperCase()}${type.slice(1)}-type Pokemon`
    });
  } catch (error) {
    sendError(res, error, 'Failed to load Pokemon by type');
  }
};

// ============================================
// API CONTROLLERS (Return JSON)
// ============================================

/**
 * API: Get all Pokemon
 */
export const apiGetAllPokemon = async (req, res) => {
  const pagination = getPagination(req.query);
  if (!pagination) {
    return invalidPagination(res, { api: true });
  }

  try {
    const data = await pokemonService.getAllPokemon(pagination.page, pagination.limit);
    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error, 'Failed to load Pokemon', { api: true });
  }
};

/**
 * API: Get Pokemon by name or ID
 */
export const apiGetPokemonDetails = async (req, res) => {
  try {
    const { nameOrId } = req.params;
    const pokemon = await pokemonService.getPokemonDetails(nameOrId);

    if (!pokemon) {
      return res.status(404).json({
        success: false,
        error: `Pokemon not found: ${nameOrId}`
      });
    }

    res.json({ success: true, data: pokemon });
  } catch (error) {
    sendError(res, error, 'Failed to load Pokemon details', { api: true });
  }
};

/**
 * API: Search Pokemon
 */
export const apiSearchPokemon = async (req, res) => {
  const pagination = getPagination(req.query);
  if (!pagination) {
    return invalidPagination(res, { api: true });
  }
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  try {
    const data = await pokemonService.searchPokemon(query, pagination.page, pagination.limit);
    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error, 'Search failed', { api: true });
  }
};

/**
 * API: Get all types
 */
export const apiGetTypes = async (req, res) => {
  try {
    const types = await pokemonService.getPokemonTypes();
    res.json({ success: true, data: types });
  } catch (error) {
    sendError(res, error, 'Failed to load Pokemon types', { api: true });
  }
};

/**
 * API: Get Pokemon by type
 */
export const apiGetPokemonByType = async (req, res) => {
  const pagination = getPagination(req.query);
  if (!pagination) {
    return invalidPagination(res, { api: true });
  }
  const type = req.params.type.toLowerCase();

  try {
    const data = await pokemonService.getPokemonByType(type, pagination.page, pagination.limit);

    if (!data) {
      return res.status(404).json({
        success: false,
        error: `Type not found: ${type}`
      });
    }

    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error, 'Failed to load Pokemon by type', { api: true });
  }
};
