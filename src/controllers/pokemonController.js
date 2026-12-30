import * as pokemonService from '../services/pokemonService.js';
import { config } from '../config/index.js';

const MAX_LIMIT = 24;
const MAX_TEAM_SIZE = 6;
const SLUG_RE = /^[a-z0-9-]{1,64}$/i;

const isValidSlug = (value) => typeof value === 'string' && SLUG_RE.test(value.trim());

const invalidSlug = (res, label, { api = false } = {}) => {
  const message = `Invalid ${label}: use letters, numbers, and hyphens only (max 64 characters).`;
  if (api) {
    return res.status(400).json({ success: false, error: message });
  }
  return res.status(400).render('error', {
    pageTitle: 'Invalid request',
    message: 'Invalid request',
    error: message
  });
};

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
  'Invalid page or limit: page must be a whole number of at least 1 and limit a whole number from 1 to 24.';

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
 * Quiz page - the game itself runs client-side over the JSON API
 */
export const getQuizPage = (req, res) => {
  res.render('quiz', { pageTitle: "Who's That Pokemon?" });
};

/**
 * Type Lab page - interactive 18x18 battle chart + dual-type & move coverage calculator
 */
export const getTypeChartPage = async (req, res) => {
  try {
    const chart = await pokemonService.getTypeChart();
    res.render('types', { ...chart, pageTitle: 'Type Lab' });
  } catch (error) {
    sendError(res, error, 'Failed to load type chart');
  }
};

export const getSafariPage = (req, res) => {
  res.render('safari', { pageTitle: 'Safari Zone' });
};

export const getDuelPage = (req, res) => {
  res.render('duel', { pageTitle: 'Stat Duel' });
};

export const getSizePage = (req, res) => {
  res.render('size', { pageTitle: 'Size Lineup' });
};

export const getPokedlePage = (req, res) => {
  res.render('pokedle', { pageTitle: 'Pokedle' });
};

export const getHuntPage = (req, res) => {
  res.render('hunt', { pageTitle: 'Shiny Hunt Counter' });
};

export const getCalcPage = (req, res) => {
  res.render('calc', { pageTitle: 'Damage Calculator' });
};

export const getBattlePage = (req, res) => {
  res.render('battle', { pageTitle: '3v3 Mini Battle' });
};

export const getNaturesPage = (req, res) => {
  res.render('natures', { pageTitle: 'Nature & Stat Lab' });
};

export const getNuzlockePage = (req, res) => {
  res.render('nuzlocke', { pageTitle: 'Nuzlocke Tracker' });
};

export const getCatchPage = (req, res) => {
  res.render('catch', { pageTitle: 'Catch Rate Calculator' });
};

export const getBreedPage = (req, res) => {
  res.render('breed', { pageTitle: 'Breeding Checker' });
};

export const getTierListPage = (req, res) => {
  res.render('tierlist', { pageTitle: 'Tier List Maker' });
};

export const getPacksPage = (req, res) => {
  res.render('packs', { pageTitle: 'Booster Packs' });
};

export const getSpeedPage = (req, res) => {
  res.render('speed', { pageTitle: 'Speed Tier Comparator' });
};

export const getGridPage = (req, res) => {
  res.render('grid', { pageTitle: 'Pokemon Grid (3x3)' });
};

export const getCriesPage = (req, res) => {
  res.render('cries', { pageTitle: 'Cry Soundboard & Marathon' });
};

export const getStarterPage = (req, res) => {
  res.render('starter', { pageTitle: 'Starter Personality Quiz' });
};

export const getExpPage = (req, res) => {
  res.render('exp', { pageTitle: 'Growth Rate & EXP Curves' });
};

export const getItemsPage = async (req, res) => {
  const pagination = getPagination({ page: req.query.page, limit: req.query.limit || '18' });
  if (!pagination) {
    return invalidPagination(res);
  }
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  try {
    const data = await pokemonService.getItemsPage(pagination.page, pagination.limit, query);
    res.render('directory', {
      ...data,
      searchQuery: query,
      basePath: '/items',
      dirTitle: 'Item Dex',
      dirSubtitle: 'Held items, Pokeballs, evolution stones, and medicines.',
      pageTitle: 'Item Dex'
    });
  } catch (error) {
    sendError(res, error, 'Failed to load Item Dex');
  }
};

export const getAbilitiesPage = async (req, res) => {
  const pagination = getPagination({ page: req.query.page, limit: req.query.limit || '18' });
  if (!pagination) {
    return invalidPagination(res);
  }
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  try {
    const data = await pokemonService.getAbilitiesPage(pagination.page, pagination.limit, query);
    res.render('directory', {
      ...data,
      searchQuery: query,
      basePath: '/abilities',
      dirTitle: 'Ability Dex',
      dirSubtitle: 'Browse passive Pokemon abilities and see which species have them.',
      pageTitle: 'Ability Dex'
    });
  } catch (error) {
    sendError(res, error, 'Failed to load Ability Dex');
  }
};

export const getBerriesPage = async (req, res) => {
  const pagination = getPagination({ page: req.query.page, limit: req.query.limit || '18' });
  if (!pagination) {
    return invalidPagination(res);
  }
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  try {
    const data = await pokemonService.getBerriesPage(pagination.page, pagination.limit, query);
    res.render('directory', {
      ...data,
      searchQuery: query,
      basePath: '/berries',
      dirTitle: 'Berry Dex',
      dirSubtitle: 'Growth times, firmness, flavor profiles, and Natural Gift power.',
      pageTitle: 'Berry Dex'
    });
  } catch (error) {
    sendError(res, error, 'Failed to load Berry Dex');
  }
};

export const getLocationsPage = async (req, res) => {
  const regionId = parseQueryInt(req.query.region || '1', 99);
  if (!regionId || Number.isNaN(regionId)) {
    return invalidPagination(res);
  }
  try {
    const region = await pokemonService.getRegionLocations(regionId);
    if (!region) {
      return res.status(404).render('error', {
        pageTitle: 'Not found',
        message: 'Region not found',
        error: `No region found: ${req.query.region}`
      });
    }
    res.render('locations', { region, pageTitle: `${region.displayName} Locations` });
  } catch (error) {
    sendError(res, error, 'Failed to load region locations');
  }
};

export const getMovesPage = async (req, res) => {
  const pagination = getPagination({ page: req.query.page, limit: req.query.limit || '18' });
  if (!pagination) {
    return invalidPagination(res);
  }
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  try {
    const data = await pokemonService.getMovesPage(pagination.page, pagination.limit, query);
    res.render('moves', { ...data, searchQuery: query, pageTitle: 'Move Dex' });
  } catch (error) {
    sendError(res, error, 'Failed to load Move Dex');
  }
};

export const getItemDetails = async (req, res) => {
  if (!isValidSlug(req.params.name)) {
    return invalidSlug(res, 'item name');
  }
  try {
    const entry = await pokemonService.getItemDetails(req.params.name);
    if (!entry) {
      return res.status(404).render('error', {
        pageTitle: 'Not found',
        message: 'Item not found',
        error: `No item found: ${req.params.name}`
      });
    }
    res.render('lookup', { entry, pageTitle: `${entry.displayName} (Item)` });
  } catch (error) {
    sendError(res, error, 'Failed to load item');
  }
};

export const getEggGroupDetails = async (req, res) => {
  if (!isValidSlug(req.params.name)) {
    return invalidSlug(res, 'egg group name');
  }
  try {
    const entry = await pokemonService.getEggGroup(req.params.name);
    if (!entry) {
      return res.status(404).render('error', {
        pageTitle: 'Not found',
        message: 'Egg group not found',
        error: `No egg group found: ${req.params.name}`
      });
    }
    res.render('lookup', { entry, pageTitle: `${entry.displayName} Egg Group` });
  } catch (error) {
    sendError(res, error, 'Failed to load egg group');
  }
};

export const getColorDetails = async (req, res) => {
  if (!isValidSlug(req.params.name)) {
    return invalidSlug(res, 'color name');
  }
  try {
    const entry = await pokemonService.getColorGroup(req.params.name);
    if (!entry) {
      return res.status(404).render('error', {
        pageTitle: 'Not found',
        message: 'Color not found',
        error: `No Pokemon color found: ${req.params.name}`
      });
    }
    res.render('lookup', { entry, pageTitle: `${entry.displayName} Pokemon` });
  } catch (error) {
    sendError(res, error, 'Failed to load color group');
  }
};

export const getHabitatDetails = async (req, res) => {
  if (!isValidSlug(req.params.name)) {
    return invalidSlug(res, 'habitat name');
  }
  try {
    const entry = await pokemonService.getHabitatGroup(req.params.name);
    if (!entry) {
      return res.status(404).render('error', {
        pageTitle: 'Not found',
        message: 'Habitat not found',
        error: `No Pokemon habitat found: ${req.params.name}`
      });
    }
    res.render('lookup', { entry, pageTitle: `${entry.displayName} Habitat` });
  } catch (error) {
    sendError(res, error, 'Failed to load habitat group');
  }
};

export const getTeamPage = (req, res) => {
  res.render('team', { pageTitle: 'Team Builder' });
};

export const getTrainerPage = (req, res) => {
  res.render('trainer', { pageTitle: 'Trainer Card' });
};

export const getAbilityDetails = async (req, res) => {
  if (!isValidSlug(req.params.name)) {
    return invalidSlug(res, 'ability name');
  }
  try {
    const entry = await pokemonService.getAbilityDetails(req.params.name);
    if (!entry) {
      return res.status(404).render('error', {
        pageTitle: 'Not found',
        message: 'Ability not found',
        error: `No ability found: ${req.params.name}`
      });
    }
    res.render('lookup', { entry, pageTitle: `${entry.displayName} (Ability)` });
  } catch (error) {
    sendError(res, error, 'Failed to load ability');
  }
};

export const getMoveDetails = async (req, res) => {
  if (!isValidSlug(req.params.name)) {
    return invalidSlug(res, 'move name');
  }
  try {
    const entry = await pokemonService.getMoveDetails(req.params.name);
    if (!entry) {
      return res.status(404).render('error', {
        pageTitle: 'Not found',
        message: 'Move not found',
        error: `No move found: ${req.params.name}`
      });
    }
    res.render('lookup', { entry, pageTitle: `${entry.displayName} (Move)` });
  } catch (error) {
    sendError(res, error, 'Failed to load move');
  }
};

/**
 * Generation / Region Dex page - reuses the index template
 */
export const getPokemonByGeneration = async (req, res) => {
  const pagination = getPagination(req.query);
  if (!pagination) {
    return invalidPagination(res);
  }
  const genId = parseQueryInt(req.params.id, 99);
  if (!genId || Number.isNaN(genId)) {
    return res.status(404).render('error', {
      pageTitle: 'Not found',
      message: 'Region not found',
      error: `No Pokemon generation found: ${req.params.id}`
    });
  }
  const { page, limit } = pagination;

  try {
    const [data, types, generations] = await Promise.all([
      pokemonService.getPokemonByGeneration(genId, page, limit),
      pokemonService.getPokemonTypes(),
      pokemonService.getGenerations()
    ]);

    if (!data) {
      return res.status(404).render('error', {
        pageTitle: 'Not found',
        message: 'Region not found',
        error: `No Pokemon generation found: ${req.params.id}`
      });
    }

    res.render('index', {
      ...data,
      types,
      generations,
      selectedGen: String(data.generation.id),
      selectedRegion: data.generation.region,
      limit,
      searchQuery: '',
      selectedType: '',
      isSearchPage: false,
      currentUrl: req.originalUrl,
      pageTitle: `${data.generation.region} (Gen ${data.generation.id})`
    });
  } catch (error) {
    sendError(res, error, 'Failed to load generation');
  }
};

/**
 * Pokemon detail page
 */
export const getPokemonDetails = async (req, res) => {
  const { nameOrId } = req.params;
  if (!isValidSlug(nameOrId)) {
    return invalidSlug(res, 'Pokemon name or ID');
  }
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
  if (!isValidSlug(req.params.type)) {
    return invalidSlug(res, 'type name');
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

export const apiGetTeamAnalysis = async (req, res) => {
  const names =
    typeof req.query.names === 'string'
      ? req.query.names.split(',').map((name) => name.trim().toLowerCase())
      : [];
  if (
    names.length < 1 ||
    names.length > MAX_TEAM_SIZE ||
    names.some((name) => !/^[a-z0-9-]{1,32}$/.test(name)) ||
    new Set(names).size !== names.length
  ) {
    return res.status(400).json({
      success: false,
      error: `Provide 1 to ${MAX_TEAM_SIZE} unique Pokemon names.`
    });
  }

  try {
    const data = await pokemonService.getTeamAnalysis(names);
    if (!data) {
      return res.status(404).json({
        success: false,
        error: 'One or more team Pokemon were not found.'
      });
    }
    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error, 'Failed to analyze Pokemon team', { api: true });
  }
};

/**
 * API: Get Pokemon by name or ID
 */
export const apiGetPokemonDetails = async (req, res) => {
  if (!isValidSlug(req.params.nameOrId)) {
    return invalidSlug(res, 'Pokemon name or ID', { api: true });
  }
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
 * API: Get full 18x18 type matchup matrix
 */
export const apiGetTypeChart = async (req, res) => {
  try {
    const chart = await pokemonService.getTypeChart();
    res.json({ success: true, data: chart });
  } catch (error) {
    sendError(res, error, 'Failed to load type chart', { api: true });
  }
};

export const apiGetGenerations = async (req, res) => {
  try {
    const generations = await pokemonService.getGenerations();
    res.json({ success: true, data: generations });
  } catch (error) {
    sendError(res, error, 'Failed to load generations', { api: true });
  }
};

export const apiGetPokemonByGeneration = async (req, res) => {
  const pagination = getPagination(req.query);
  if (!pagination) {
    return invalidPagination(res, { api: true });
  }
  const genId = parseQueryInt(req.params.id, 99);
  if (!genId || Number.isNaN(genId)) {
    return res.status(404).json({
      success: false,
      error: `Generation not found: ${req.params.id}`
    });
  }

  try {
    const data = await pokemonService.getPokemonByGeneration(
      genId,
      pagination.page,
      pagination.limit
    );
    if (!data) {
      return res.status(404).json({
        success: false,
        error: `Generation not found: ${req.params.id}`
      });
    }
    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error, 'Failed to load generation', { api: true });
  }
};

export const apiGetSpeciesCount = async (req, res) => {
  try {
    const data = await pokemonService.getSpeciesCount();
    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error, 'Failed to load species count', { api: true });
  }
};

export const apiGetPokemonNames = async (req, res) => {
  try {
    const names = await pokemonService.getPokemonNames();
    res.json({ success: true, data: names });
  } catch (error) {
    sendError(res, error, 'Failed to load Pokemon names', { api: true });
  }
};

export const apiGetAbilityDetails = async (req, res) => {
  if (!isValidSlug(req.params.name)) {
    return invalidSlug(res, 'ability name', { api: true });
  }
  try {
    const entry = await pokemonService.getAbilityDetails(req.params.name);
    if (!entry) {
      return res
        .status(404)
        .json({ success: false, error: `Ability not found: ${req.params.name}` });
    }
    res.json({ success: true, data: entry });
  } catch (error) {
    sendError(res, error, 'Failed to load ability', { api: true });
  }
};

export const apiGetMoveDetails = async (req, res) => {
  if (!isValidSlug(req.params.name)) {
    return invalidSlug(res, 'move name', { api: true });
  }
  try {
    const entry = await pokemonService.getMoveDetails(req.params.name);
    if (!entry) {
      return res.status(404).json({ success: false, error: `Move not found: ${req.params.name}` });
    }
    res.json({ success: true, data: entry });
  } catch (error) {
    sendError(res, error, 'Failed to load move', { api: true });
  }
};

export const apiGetColorDetails = async (req, res) => {
  if (!isValidSlug(req.params.name)) {
    return invalidSlug(res, 'color name', { api: true });
  }
  try {
    const entry = await pokemonService.getColorGroup(req.params.name);
    if (!entry) {
      return res.status(404).json({ success: false, error: `Color not found: ${req.params.name}` });
    }
    res.json({ success: true, data: entry });
  } catch (error) {
    sendError(res, error, 'Failed to load color group', { api: true });
  }
};

export const apiGetHabitatDetails = async (req, res) => {
  if (!isValidSlug(req.params.name)) {
    return invalidSlug(res, 'habitat name', { api: true });
  }
  try {
    const entry = await pokemonService.getHabitatGroup(req.params.name);
    if (!entry) {
      return res
        .status(404)
        .json({ success: false, error: `Habitat not found: ${req.params.name}` });
    }
    res.json({ success: true, data: entry });
  } catch (error) {
    sendError(res, error, 'Failed to load habitat group', { api: true });
  }
};

export const apiGetEggGroupDetails = async (req, res) => {
  if (!isValidSlug(req.params.name)) {
    return invalidSlug(res, 'egg group name', { api: true });
  }
  try {
    const entry = await pokemonService.getEggGroup(req.params.name);
    if (!entry) {
      return res
        .status(404)
        .json({ success: false, error: `Egg group not found: ${req.params.name}` });
    }
    res.json({ success: true, data: entry });
  } catch (error) {
    sendError(res, error, 'Failed to load egg group', { api: true });
  }
};

export const apiGetItemDetails = async (req, res) => {
  if (!isValidSlug(req.params.name)) {
    return invalidSlug(res, 'item name', { api: true });
  }
  try {
    const entry = await pokemonService.getItemDetails(req.params.name);
    if (!entry) {
      return res.status(404).json({ success: false, error: `Item not found: ${req.params.name}` });
    }
    res.json({ success: true, data: entry });
  } catch (error) {
    sendError(res, error, 'Failed to load item', { api: true });
  }
};

export const apiGetMoves = async (req, res) => {
  const pagination = getPagination({ page: req.query.page, limit: req.query.limit || '18' });
  if (!pagination) {
    return invalidPagination(res, { api: true });
  }
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  try {
    const data = await pokemonService.getMovesPage(pagination.page, pagination.limit, query);
    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error, 'Failed to load moves', { api: true });
  }
};

export const apiGetItems = async (req, res) => {
  const pagination = getPagination({ page: req.query.page, limit: req.query.limit || '18' });
  if (!pagination) {
    return invalidPagination(res, { api: true });
  }
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  try {
    const data = await pokemonService.getItemsPage(pagination.page, pagination.limit, query);
    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error, 'Failed to load items', { api: true });
  }
};

export const apiGetAbilities = async (req, res) => {
  const pagination = getPagination({ page: req.query.page, limit: req.query.limit || '18' });
  if (!pagination) {
    return invalidPagination(res, { api: true });
  }
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  try {
    const data = await pokemonService.getAbilitiesPage(pagination.page, pagination.limit, query);
    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error, 'Failed to load abilities', { api: true });
  }
};

export const apiGetBerries = async (req, res) => {
  const pagination = getPagination({ page: req.query.page, limit: req.query.limit || '18' });
  if (!pagination) {
    return invalidPagination(res, { api: true });
  }
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  try {
    const data = await pokemonService.getBerriesPage(pagination.page, pagination.limit, query);
    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error, 'Failed to load berries', { api: true });
  }
};

export const apiGetLocationEncounters = async (req, res) => {
  if (!isValidSlug(req.params.name)) {
    return invalidSlug(res, 'location name', { api: true });
  }
  try {
    const data = await pokemonService.getLocationEncounters(req.params.name);
    if (!data) {
      return res
        .status(404)
        .json({ success: false, error: `Location not found: ${req.params.name}` });
    }
    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error, 'Failed to load location encounters', { api: true });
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
  if (!isValidSlug(req.params.type)) {
    return invalidSlug(res, 'type name', { api: true });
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
