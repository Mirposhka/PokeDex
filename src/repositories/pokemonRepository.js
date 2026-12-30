import axios from 'axios';
import { config } from '../config/index.js';

const { baseUrl: BASE_URL } = config.pokeapi;
const REQUEST_TIMEOUT_MS = 5000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const NEGATIVE_TTL_MS = 60 * 1000;
const MAX_CACHE_ENTRIES = 500;

// ponytail: in-memory TTL cache per process; move to Redis only if horizontally scaled
const cache = new Map();

export const clearCache = () => cache.clear();

const cached = async (key, loader) => {
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.value;
  }
  const value = await loader();
  if (value !== undefined) {
    if (cache.size >= MAX_CACHE_ENTRIES) {
      cache.delete(cache.keys().next().value);
    }
    const ttl = value === null ? NEGATIVE_TTL_MS : CACHE_TTL_MS;
    cache.set(key, { value, expiresAt: Date.now() + ttl });
  }
  return value;
};

const upstreamError = (context, error) => {
  const wrapped = new Error(`${context}: ${error.message}`);
  wrapped.status = 503;
  return wrapped;
};

const fetchNamedResource = (endpoint, name, label) => {
  const slug = name.toString().toLowerCase();
  return cached(`${endpoint}:${slug}`, async () => {
    try {
      const response = await axios.get(`${BASE_URL}/${endpoint}/${slug}`, {
        timeout: REQUEST_TIMEOUT_MS
      });
      return response.data;
    } catch (error) {
      if (error.response && error.response.status === 404) {
        return null;
      }
      throw upstreamError(`Failed to fetch ${label}`, error);
    }
  });
};

export const getAllPokemon = (limit = config.pagination.defaultLimit, offset = 0) =>
  cached(`pokemon-list:${limit}:${offset}`, async () => {
    try {
      const response = await axios.get(`${BASE_URL}/pokemon`, {
        params: { limit, offset },
        timeout: REQUEST_TIMEOUT_MS
      });
      return response.data;
    } catch (error) {
      throw upstreamError('Failed to fetch Pokemon list', error);
    }
  });

export const getPokemonByNameOrId = (nameOrId) =>
  fetchNamedResource('pokemon', nameOrId, 'Pokemon');

export const getPokemonSpecies = (nameOrId) =>
  fetchNamedResource('pokemon-species', nameOrId, 'Pokemon species');

export const searchPokemon = async (query, limit = config.pagination.maxSearchLimit) => {
  // shortcut: local partial search scans only the first maxSearchLimit names (10,000)
  try {
    const data = await cached(`pokemon-list:${limit}:0`, async () => {
      const response = await axios.get(`${BASE_URL}/pokemon`, {
        params: { limit, offset: 0 },
        timeout: REQUEST_TIMEOUT_MS
      });
      return response.data;
    });
    const filtered = data.results.filter((pokemon) =>
      pokemon.name.toLowerCase().includes(query.toLowerCase())
    );
    return { count: filtered.length, results: filtered };
  } catch (error) {
    throw upstreamError('Failed to search Pokemon', error);
  }
};

export const getEvolutionChain = (url) =>
  cached(`evo:${url}`, async () => {
    try {
      const response = await axios.get(url, { timeout: REQUEST_TIMEOUT_MS });
      return response.data;
    } catch (error) {
      throw upstreamError('Failed to fetch evolution chain', error);
    }
  });

const getTypeData = (typeName) => {
  const slug = typeName.toString().toLowerCase();
  return cached(`type:${slug}`, async () => {
    const response = await axios.get(`${BASE_URL}/type/${slug}`, {
      timeout: REQUEST_TIMEOUT_MS
    });
    return response.data;
  });
};

export const getTypeRelations = async (typeName) => {
  try {
    const data = await getTypeData(typeName);
    return data.damage_relations;
  } catch (error) {
    throw upstreamError('Failed to fetch type relations', error);
  }
};

export const getPokemonTypes = () =>
  cached('types:all', async () => {
    try {
      const response = await axios.get(`${BASE_URL}/type`, { timeout: REQUEST_TIMEOUT_MS });
      return response.data.results;
    } catch (error) {
      throw upstreamError('Failed to fetch Pokemon types', error);
    }
  });

export const getPokemonByType = async (typeName) => {
  try {
    const data = await getTypeData(typeName);
    return data.pokemon.map((p) => p.pokemon);
  } catch (error) {
    if (error.response && error.response.status === 404) {
      return null;
    }
    throw upstreamError('Failed to fetch Pokemon by type', error);
  }
};

export const getGenerations = () =>
  cached('generations:all', async () => {
    try {
      const response = await axios.get(`${BASE_URL}/generation`, { timeout: REQUEST_TIMEOUT_MS });
      return response.data.results;
    } catch (error) {
      throw upstreamError('Failed to fetch Pokemon generations', error);
    }
  });

export const getGenerationById = (idOrName) =>
  fetchNamedResource('generation', idOrName, 'Pokemon generation');

export const getAbilityByName = (name) => fetchNamedResource('ability', name, 'ability');

export const getMoveByName = (name) => fetchNamedResource('move', name, 'move');

export const getPokemonByColor = (name) => fetchNamedResource('pokemon-color', name, 'color');

export const getPokemonByHabitat = (name) => fetchNamedResource('pokemon-habitat', name, 'habitat');

export const getEggGroupByName = (name) => fetchNamedResource('egg-group', name, 'egg group');

export const getItemByName = (name) => fetchNamedResource('item', name, 'item');

export const getSpeciesCount = () =>
  cached('species:count', async () => {
    try {
      const response = await axios.get(`${BASE_URL}/pokemon-species`, {
        params: { limit: 1, offset: 0 },
        timeout: REQUEST_TIMEOUT_MS
      });
      return response.data.count;
    } catch (error) {
      throw upstreamError('Failed to fetch species count', error);
    }
  });

export const getPokemonEncounters = (id) =>
  cached(`encounters:${id}`, async () => {
    try {
      const response = await axios.get(`${BASE_URL}/pokemon/${id}/encounters`, {
        timeout: REQUEST_TIMEOUT_MS
      });
      return Array.isArray(response.data) ? response.data : [];
    } catch (error) {
      if (error.response && error.response.status === 404) {
        return [];
      }
      throw upstreamError('Failed to fetch Pokemon encounters', error);
    }
  });

const getResourceList = (endpoint, limit = 1000, offset = 0) =>
  cached(`list:${endpoint}:${limit}:${offset}`, async () => {
    try {
      const response = await axios.get(`${BASE_URL}/${endpoint}`, {
        params: { limit, offset },
        timeout: REQUEST_TIMEOUT_MS
      });
      return response.data;
    } catch (error) {
      throw upstreamError(`Failed to fetch ${endpoint} list`, error);
    }
  });

export const getMoveList = (limit = 1000, offset = 0) => getResourceList('move', limit, offset);

export const getItemList = (limit = 1000, offset = 0) => getResourceList('item', limit, offset);

export const getAbilityList = (limit = 500, offset = 0) =>
  getResourceList('ability', limit, offset);

export const getBerryList = (limit = 100, offset = 0) => getResourceList('berry', limit, offset);

export const getBerryByName = (name) => fetchNamedResource('berry', name, 'berry');

export const getRegionById = (idOrName) => fetchNamedResource('region', idOrName, 'region');

export const getLocationByName = (name) => fetchNamedResource('location', name, 'location');

export const getLocationAreaByName = (name) =>
  fetchNamedResource('location-area', name, 'location area');
