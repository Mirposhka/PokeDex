import * as pokemonRepository from '../repositories/pokemonRepository.js';
import { config } from '../config/index.js';

/**
 * Format Pokemon name for display
 * "mr-mime" → "Mr Mime"
 */
const formatName = (name) => {
  return name
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

/**
 * Format stat names for display
 */
const formatStatName = (name) => {
  const statNames = {
    hp: 'HP',
    attack: 'Attack',
    defense: 'Defense',
    'special-attack': 'Sp. Atk',
    'special-defense': 'Sp. Def',
    speed: 'Speed'
  };
  return statNames[name] || formatName(name);
};

/**
 * Transform raw Pokemon data into display-ready format
 */
const formatPokemonData = (pokemon, species = null) => {
  // Get English description from species data
  const description =
    species?.flavor_text_entries
      ?.find((entry) => entry.language.name === 'en')
      ?.flavor_text?.replace(/\f/g, ' ') || 'No description available.';

  // Get English genus (e.g., "Mouse Pokémon")
  const genus = species?.genera?.find((g) => g.language.name === 'en')?.genus || 'Unknown';

  return {
    id: pokemon.id,
    name: pokemon.name,
    displayName: formatName(pokemon.name),

    // Get best available image
    image:
      pokemon.sprites?.other?.['official-artwork']?.front_default || pokemon.sprites?.front_default,
    sprite: pokemon.sprites?.front_default,

    // Simplify types array
    types: pokemon.types.map((t) => t.type.name),

    // Convert units
    height: pokemon.height / 10, // decimeters → meters
    weight: pokemon.weight / 10, // hectograms → kilograms

    // Format abilities
    abilities: pokemon.abilities.map((a) => ({
      name: formatName(a.ability.name),
      isHidden: a.is_hidden
    })),

    // Format stats
    stats: pokemon.stats.map((s) => ({
      name: formatStatName(s.stat.name),
      value: s.base_stat
    })),

    // Add species data
    description,
    genus,
    color: species?.color?.name || 'gray',
    captureRate: species?.capture_rate || 0,
    baseHappiness: species?.base_happiness || 0
  };
};

// Fetch species (optional) then format a single Pokemon
const addSpecies = async (pokemon) => {
  let species = null;
  try {
    species = await pokemonRepository.getPokemonSpecies(pokemon.id);
  } catch (error) {
    // Species data is optional - continue without it, but don't fail silently
    console.error(`Failed to fetch species for Pokemon ${pokemon.id}:`, error);
  }
  return formatPokemonData(pokemon, species);
};

// List cards only show id/name/image/types, so skip the species fetch per card
const formatListCard = async (name) => {
  const pokemon = await pokemonRepository.getPokemonByNameOrId(name);
  return pokemon ? formatPokemonData(pokemon) : null;
};

const fetchListCards = async (entries) => {
  const cards = await Promise.all(entries.map((entry) => formatListCard(entry.name)));
  return cards.filter(Boolean);
};

export const getPokemonDetails = async (nameOrId) => {
  // Get basic Pokemon data
  const pokemon = await pokemonRepository.getPokemonByNameOrId(nameOrId);

  if (!pokemon) {
    return null; // Not found
  }

  // Format and return
  return addSpecies(pokemon);
};

export const getAllPokemon = async (page = 1, limit = config.pagination.defaultLimit) => {
  // Get list of Pokemon
  let data = await pokemonRepository.getAllPokemon(limit, (page - 1) * limit);

  // Clamp an out-of-range page to the last page instead of echoing it back empty
  const totalPages = Math.ceil(data.count / limit);
  const currentPage = Math.min(page, Math.max(totalPages, 1));
  if (currentPage !== page) {
    data = await pokemonRepository.getAllPokemon(limit, (currentPage - 1) * limit);
  }

  // Fetch details for each Pokemon
  const pokemon = await fetchListCards(data.results);

  // Return with pagination info
  return {
    pokemon,
    totalCount: data.count,
    currentPage,
    totalPages,
    hasNextPage: currentPage < totalPages,
    hasPrevPage: currentPage > 1,
    limit
  };
};

export const searchPokemon = async (query, page = 1, limit = config.pagination.defaultLimit) => {
  // Normalise once: non-string query params count as an empty search
  const normalized = typeof query === 'string' ? query.trim().toLowerCase() : '';

  if (!normalized) {
    return {
      pokemon: [],
      totalCount: 0,
      currentPage: 1,
      totalPages: 0,
      hasNextPage: false,
      hasPrevPage: false,
      limit
    };
  }

  // First try exact match (faster)
  const exactMatch = await pokemonRepository.getPokemonByNameOrId(normalized);
  if (exactMatch) {
    const formatted = await addSpecies(exactMatch);
    return {
      pokemon: [formatted],
      totalCount: 1,
      currentPage: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
      limit
    };
  }

  // If no exact match, search by partial name
  const searchResults = await pokemonRepository.searchPokemon(normalized);

  // Paginate the matches the same way as type results, clamping out-of-range pages
  const totalPages = Math.ceil(searchResults.count / limit);
  const currentPage = Math.min(page, Math.max(totalPages, 1));
  const offset = (currentPage - 1) * limit;
  const pokemon = await fetchListCards(searchResults.results.slice(offset, offset + limit));

  return {
    pokemon,
    totalCount: searchResults.count,
    currentPage,
    totalPages,
    hasNextPage: currentPage < totalPages,
    hasPrevPage: currentPage > 1,
    limit
  };
};

export const getPokemonTypes = async () => {
  const types = await pokemonRepository.getPokemonTypes();

  return (
    types
      // Remove special types
      .filter((t) => t.name !== 'unknown' && t.name !== 'shadow')
      // Format for display
      .map((t) => ({
        name: t.name,
        displayName: formatName(t.name)
      }))
  );
};

export const getPokemonByType = async (
  typeName,
  page = 1,
  limit = config.pagination.defaultLimit
) => {
  const pokemonList = await pokemonRepository.getPokemonByType(typeName);

  if (!pokemonList) {
    return null; // Type not found
  }

  // Manual pagination (API returns all at once), clamping out-of-range pages
  const totalPages = Math.ceil(pokemonList.length / limit);
  const currentPage = Math.min(page, Math.max(totalPages, 1));
  const offset = (currentPage - 1) * limit;
  const paginatedList = pokemonList.slice(offset, offset + limit);

  // Get details for this page
  const pokemon = await fetchListCards(paginatedList);

  return {
    pokemon,
    type: typeName,
    totalCount: pokemonList.length,
    currentPage,
    totalPages,
    hasNextPage: currentPage < totalPages,
    hasPrevPage: currentPage > 1,
    limit
  };
};
