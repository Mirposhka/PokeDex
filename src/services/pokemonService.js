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

const groupIdFromUrl = (url) => parseInt(String(url || '').match(/\/(\d+)\/?$/)?.[1] || '0', 10);

// Level-up moves from the newest version group that has level-up data
const levelUpMoves = (pokemon) => {
  const entries = [];
  for (const move of pokemon.moves || []) {
    for (const detail of move.version_group_details || []) {
      if (detail.move_learn_method?.name !== 'level-up' || !(detail.level_learned_at > 0)) {
        continue;
      }
      entries.push({
        name: move.move.name,
        level: detail.level_learned_at,
        groupId: groupIdFromUrl(detail.version_group?.url)
      });
    }
  }
  if (!entries.length) {
    return [];
  }
  const latest = Math.max(...entries.map((e) => e.groupId));
  return entries
    .filter((e) => e.groupId === latest)
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
    .map((e) => ({ name: formatName(e.name), level: e.level }));
};

const movesByMethod = (pokemon, method) => {
  const seen = new Set();
  for (const move of pokemon.moves || []) {
    if ((move.version_group_details || []).some((d) => d.move_learn_method?.name === method)) {
      seen.add(move.move.name);
    }
  }
  return [...seen].sort().map((slug) => ({ slug, name: formatName(slug) }));
};

const evolutionCondition = (detail) => {
  if (!detail) {
    return '';
  }
  if (detail.min_level) {
    return `Lv. ${detail.min_level}`;
  }
  if (detail.item) {
    return `Use ${formatName(detail.item.name)}`;
  }
  if (detail.min_happiness) {
    return 'Friendship';
  }
  if (detail.held_item) {
    return `Hold ${formatName(detail.held_item.name)}`;
  }
  if (detail.trigger?.name) {
    return formatName(detail.trigger.name);
  }
  return '';
};

const flattenEvolution = (node, depth = 0, out = []) => {
  if (!node?.species) {
    return out;
  }
  const id = groupIdFromUrl(node.species.url);
  const detail = node.evolution_details?.[0];
  out.push({
    name: node.species.name,
    displayName: formatName(node.species.name),
    id,
    depth,
    condition: depth > 0 ? evolutionCondition(detail) : '',
    conditionItem: depth > 0 ? detail?.item?.name || detail?.held_item?.name || null : null,
    // shortcut: official-artwork URLs are deterministic by id, avoiding one fetch per stage
    image: id
      ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`
      : null
  });
  for (const child of node.evolves_to || []) {
    flattenEvolution(child, depth + 1, out);
  }
  return out;
};

// Combine per-type damage relations into weak/resist/immune buckets for a type combination
const typeEffectiveness = async (types) => {
  const relations = await Promise.all(types.map((t) => pokemonRepository.getTypeRelations(t)));
  const multipliers = new Map();
  const apply = (list, factor) => {
    for (const entry of list || []) {
      multipliers.set(entry.name, (multipliers.get(entry.name) ?? 1) * factor);
    }
  };
  for (const rel of relations) {
    if (!rel) {
      continue;
    }
    apply(rel.double_damage_from, 2);
    apply(rel.half_damage_from, 0.5);
    apply(rel.no_damage_from, 0);
  }
  const bucket = (predicate) =>
    [...multipliers.entries()]
      .filter(([, m]) => predicate(m))
      .sort(([aName, aMult], [bName, bMult]) => bMult - aMult || aName.localeCompare(bName))
      .map(([type, multiplier]) => ({ type, multiplier }));
  return {
    weak: bucket((m) => m > 1),
    resist: bucket((m) => m > 0 && m < 1),
    immune: bucket((m) => m === 0)
  };
};

const emptyEffectiveness = () => ({ weak: [], resist: [], immune: [] });

const formatGenderRatio = (rate) => {
  if (rate === null || rate === undefined) {
    return null;
  }
  if (rate < 0) {
    return 'Genderless';
  }
  const female = (rate / 8) * 100;
  const male = 100 - female;
  if (female === 0) {
    return '100% Male';
  }
  if (male === 0) {
    return '100% Female';
  }
  return `${male}% Male / ${female}% Female`;
};

const SPRITE_VERSIONS = [
  ['generation-i', 'red-blue', 'Gen I · Red/Blue'],
  ['generation-ii', 'crystal', 'Gen II · Crystal'],
  ['generation-iii', 'emerald', 'Gen III · Emerald'],
  ['generation-iv', 'platinum', 'Gen IV · Platinum'],
  ['generation-v', 'black-white', 'Gen V · Black/White'],
  ['generation-vi', 'omegaruby-alphasapphire', 'Gen VI · ORAS'],
  ['generation-vii', 'ultra-sun-ultra-moon', 'Gen VII · USUM']
];

const extractSpriteHistory = (sprites) => {
  const out = [];
  const versions = sprites?.versions || {};
  for (const [gen, game, label] of SPRITE_VERSIONS) {
    const entry = versions[gen]?.[game];
    const anim = entry?.animated;
    const src = anim?.front_default || entry?.front_default || null;
    if (src) {
      out.push({
        label,
        src,
        shinySrc: anim?.front_shiny || entry?.front_shiny || null
      });
    }
  }
  if (sprites?.front_female) {
    out.push({
      label: 'Female Variant',
      src: sprites.front_female,
      shinySrc: sprites.front_shiny_female || null
    });
  }
  return out;
};

const formatEncounters = (raw) =>
  (Array.isArray(raw) ? raw : []).slice(0, 40).map((entry) => {
    const details = entry.version_details || [];
    const games = [
      ...new Set(details.map((v) => formatName(v.version?.name || '')).filter(Boolean))
    ];
    const allEnc = details.flatMap((v) => v.encounter_details || []);
    const mins = allEnc.map((e) => e.min_level).filter((n) => typeof n === 'number');
    const maxs = allEnc.map((e) => e.max_level).filter((n) => typeof n === 'number');
    const methods = [
      ...new Set(allEnc.map((e) => formatName(e.method?.name || '')).filter(Boolean))
    ];
    return {
      area: formatName((entry.location_area?.name || '').replace(/-area$/, '')),
      games,
      minLevel: mins.length ? Math.min(...mins) : null,
      maxLevel: maxs.length ? Math.max(...maxs) : null,
      methods
    };
  });

/**
 * Transform raw Pokemon data into display-ready format
 */
const formatPokemonData = (
  pokemon,
  species = null,
  evolutionChain = [],
  weaknesses = emptyEffectiveness(),
  encounters = []
) => {
  // Get English description from species data
  const description =
    species?.flavor_text_entries
      ?.find((entry) => entry.language.name === 'en')
      ?.flavor_text?.replace(/\f/g, ' ') || 'No description available.';

  // Get English genus (e.g., "Mouse Pokémon")
  const genus = species?.genera?.find((g) => g.language.name === 'en')?.genus || 'Unknown';

  const image =
    pokemon.sprites?.other?.['official-artwork']?.front_default || pokemon.sprites?.front_default;
  const sprite = pokemon.sprites?.front_default;
  const homeSprite = pokemon.sprites?.other?.home?.front_default || null;
  const animatedSprite = pokemon.sprites?.other?.showdown?.front_default || null;
  const animatedBackSprite =
    pokemon.sprites?.other?.showdown?.back_default || pokemon.sprites?.back_default || null;
  const shinySprite =
    pokemon.sprites?.other?.showdown?.front_shiny || pokemon.sprites?.front_shiny || null;

  const media = [];
  if (image) {
    media.push({ mode: 'artwork', label: 'Artwork', src: image });
  }
  if (homeSprite) {
    media.push({ mode: 'home', label: '3D', src: homeSprite });
  }
  if (sprite && sprite !== image) {
    media.push({ mode: 'sprite', label: 'Sprite', src: sprite });
  }
  if (animatedSprite) {
    media.push({ mode: 'animated', label: 'Animated', src: animatedSprite });
  }
  if (shinySprite) {
    media.push({ mode: 'shiny', label: '✨ Shiny', src: shinySprite });
  }

  const flavorTexts = (species?.flavor_text_entries || [])
    .filter((entry) => entry.language.name === 'en')
    .map((entry) => ({ version: entry.version.name, text: entry.flavor_text.replace(/\f/g, ' ') }));

  return {
    id: pokemon.id,
    name: pokemon.name,
    displayName: formatName(pokemon.name),

    // Get best available image
    image,
    sprite,
    animatedSprite,
    animatedBackSprite,
    shinySprite,
    cryUrl: pokemon.cries?.latest || null,
    media,
    spriteHistory: extractSpriteHistory(pokemon.sprites),
    evolutionChain,
    weaknesses,
    encounters,
    flavorTexts,
    moves: levelUpMoves(pokemon),
    extraMoves: {
      machine: movesByMethod(pokemon, 'machine'),
      egg: movesByMethod(pokemon, 'egg'),
      tutor: movesByMethod(pokemon, 'tutor')
    },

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
    baseHappiness: species?.base_happiness || 0,
    generation: species?.generation ? formatName(species.generation.name) : null,
    habitat: species?.habitat ? formatName(species.habitat.name) : null,
    growthRate: species?.growth_rate
      ? { name: species.growth_rate.name, displayName: formatName(species.growth_rate.name) }
      : null,
    eggGroups: (species?.egg_groups || []).map((g) => ({
      name: g.name,
      displayName: formatName(g.name)
    })),
    genderRatio: formatGenderRatio(species?.gender_rate),
    hatchSteps:
      species?.hatch_counter !== null && species?.hatch_counter !== undefined
        ? (species.hatch_counter + 1) * 255
        : null,
    varieties: (species?.varieties || [])
      .filter((v) => v?.pokemon?.name)
      .map((v) => ({
        name: v.pokemon.name,
        displayName: formatName(v.pokemon.name),
        isDefault: Boolean(v.is_default)
      }))
  };
};

// Fetch species (optional), its evolution chain, and type effectiveness, then format
const addSpecies = async (pokemon) => {
  let species = null;
  try {
    species = await pokemonRepository.getPokemonSpecies(pokemon.id);
  } catch (error) {
    // Species data is optional - continue without it, but don't fail silently
    console.error(`Failed to fetch species for Pokemon ${pokemon.id}:`, error);
  }

  let evolutionChain = [];
  if (species?.evolution_chain?.url) {
    try {
      const chain = await pokemonRepository.getEvolutionChain(species.evolution_chain.url);
      evolutionChain = flattenEvolution(chain.chain);
    } catch (error) {
      console.error(`Failed to fetch evolution chain for Pokemon ${pokemon.id}:`, error);
    }
  }

  let weaknesses = emptyEffectiveness();
  let encounters = [];
  await Promise.all([
    typeEffectiveness(pokemon.types.map((t) => t.type.name))
      .then((res) => {
        weaknesses = res;
      })
      .catch((error) => {
        console.error(`Failed to fetch type effectiveness for Pokemon ${pokemon.id}:`, error);
      }),
    typeof pokemonRepository.getPokemonEncounters === 'function'
      ? pokemonRepository
          .getPokemonEncounters(pokemon.id)
          .then((raw) => {
            encounters = formatEncounters(raw);
          })
          .catch((error) => {
            console.error(`Failed to fetch encounters for Pokemon ${pokemon.id}:`, error);
          })
      : Promise.resolve()
  ]);

  return formatPokemonData(pokemon, species, evolutionChain, weaknesses, encounters);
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

export const getTeamAnalysis = async (names) => {
  const team = await Promise.all(names.map(getPokemonDetails));
  if (team.some((pokemon) => !pokemon)) {
    return null;
  }

  const typeCounts = new Map();
  for (const pokemon of team) {
    for (const type of pokemon.types) {
      typeCounts.set(type, (typeCounts.get(type) || 0) + 1);
    }
  }

  const countRelations = (relation) => {
    const counts = new Map();
    for (const pokemon of team) {
      for (const { type } of pokemon.weaknesses[relation]) {
        counts.set(type, (counts.get(type) || 0) + 1);
      }
    }
    return [...counts]
      .sort(([a, aCount], [b, bCount]) => bCount - aCount || a.localeCompare(b))
      .map(([type, count]) => ({ type, count }));
  };

  return {
    members: team.map(({ name, displayName }) => ({ name, displayName })),
    typeSpread: [...typeCounts]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([type, count]) => ({ type, count })),
    weaknesses: countRelations('weak'),
    resistances: countRelations('resist')
  };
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

// Build the full attacker -> defender multiplier matrix for the interactive Type Lab
export const getTypeChart = async () => {
  const types = (await getPokemonTypes()).filter((t) => t.name !== 'stellar');
  const names = types.map((t) => t.name);
  const relations = await Promise.all(
    names.map((name) => pokemonRepository.getTypeRelations(name))
  );

  const matrix = {};
  names.forEach((attacker, i) => {
    const row = {};
    names.forEach((defender) => {
      row[defender] = 1;
    });
    const rel = relations[i];
    if (rel) {
      for (const entry of rel.double_damage_to || []) {
        if (entry.name in row) {
          row[entry.name] = 2;
        }
      }
      for (const entry of rel.half_damage_to || []) {
        if (entry.name in row) {
          row[entry.name] = 0.5;
        }
      }
      for (const entry of rel.no_damage_to || []) {
        if (entry.name in row) {
          row[entry.name] = 0;
        }
      }
    }
    matrix[attacker] = row;
  });

  return { types, matrix };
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

const REGION_LABELS = {
  1: 'Kanto',
  2: 'Johto',
  3: 'Hoenn',
  4: 'Sinnoh',
  5: 'Unova',
  6: 'Kalos',
  7: 'Alola',
  8: 'Galar',
  9: 'Paldea'
};

export const getGenerations = async () => {
  const list = await pokemonRepository.getGenerations();
  return list
    .map((g) => {
      const id = groupIdFromUrl(g.url);
      return {
        id,
        name: g.name,
        region: REGION_LABELS[id] || formatName(g.name),
        displayName: `Gen ${id} · ${REGION_LABELS[id] || formatName(g.name)}`
      };
    })
    .filter((g) => g.id > 0)
    .sort((a, b) => a.id - b.id);
};

export const getPokemonByGeneration = async (
  genId,
  page = 1,
  limit = config.pagination.defaultLimit
) => {
  const generation = await pokemonRepository.getGenerationById(genId);
  if (!generation) {
    return null;
  }

  const ordered = [...(generation.pokemon_species || [])]
    .map((s) => ({ name: s.name, id: groupIdFromUrl(s.url) }))
    .sort((a, b) => a.id - b.id);

  const totalPages = Math.ceil(ordered.length / limit);
  const currentPage = Math.min(page, Math.max(totalPages, 1));
  const offset = (currentPage - 1) * limit;
  const pokemon = await fetchListCards(ordered.slice(offset, offset + limit));
  const id = generation.id || Number(genId);

  return {
    pokemon,
    generation: {
      id,
      name: generation.name,
      region: REGION_LABELS[id] || formatName(generation.main_region?.name || generation.name)
    },
    totalCount: ordered.length,
    currentPage,
    totalPages,
    hasNextPage: currentPage < totalPages,
    hasPrevPage: currentPage > 1,
    limit
  };
};

const pickEnglish = (entries, field) =>
  entries?.find((e) => e.language?.name === 'en')?.[field]?.replace(/[\f\n]+/g, ' ') || '';

export const getAbilityDetails = async (name) => {
  const raw = await pokemonRepository.getAbilityByName(name);
  if (!raw) {
    return null;
  }
  const effect =
    pickEnglish(raw.effect_entries, 'effect') ||
    pickEnglish(raw.flavor_text_entries, 'flavor_text') ||
    'No description available.';
  const shortEffect = pickEnglish(raw.effect_entries, 'short_effect') || effect;

  return {
    kind: 'ability',
    name: raw.name,
    displayName: formatName(raw.name),
    effect,
    shortEffect,
    generation: raw.generation ? formatName(raw.generation.name) : null,
    meta: [],
    pokemon: (raw.pokemon || []).map((entry) => ({
      name: entry.pokemon.name,
      displayName: formatName(entry.pokemon.name),
      note: entry.is_hidden ? 'Hidden' : ''
    }))
  };
};

export const getMoveDetails = async (name) => {
  const raw = await pokemonRepository.getMoveByName(name);
  if (!raw) {
    return null;
  }
  const effect =
    pickEnglish(raw.effect_entries, 'effect').replace(
      /\$effect_chance/g,
      raw.effect_chance ?? ''
    ) ||
    pickEnglish(raw.flavor_text_entries, 'flavor_text') ||
    'No description available.';
  const shortEffect =
    pickEnglish(raw.effect_entries, 'short_effect').replace(
      /\$effect_chance/g,
      raw.effect_chance ?? ''
    ) || effect;

  const priority = Number(raw.priority) || 0;
  const meta = [
    { label: 'Class', value: raw.damage_class ? formatName(raw.damage_class.name) : '—' },
    { label: 'Power', value: raw.power ?? '—' },
    {
      label: 'Accuracy',
      value: raw.accuracy !== null && raw.accuracy !== undefined ? `${raw.accuracy}%` : '—'
    },
    { label: 'PP', value: raw.pp ?? '—' }
  ];
  if (priority !== 0) {
    meta.push({ label: 'Priority', value: priority > 0 ? `+${priority}` : String(priority) });
  }

  return {
    kind: 'move',
    name: raw.name,
    displayName: formatName(raw.name),
    type: raw.type?.name || null,
    priority,
    ailment: raw.meta?.ailment?.name || null,
    ailmentChance: Number(raw.meta?.ailment_chance ?? raw.effect_chance) || 0,
    effect,
    shortEffect,
    generation: raw.generation ? formatName(raw.generation.name) : null,
    meta,
    pokemon: (raw.learned_by_pokemon || []).map((entry) => ({
      name: entry.name,
      displayName: formatName(entry.name),
      note: ''
    }))
  };
};

const formatSpeciesGroup = (raw, kind, summary) => {
  if (!raw) {
    return null;
  }
  const ordered = [...(raw.pokemon_species || [])]
    .sort((a, b) => groupIdFromUrl(a.url) - groupIdFromUrl(b.url))
    .map((entry) => ({
      name: entry.name,
      displayName: formatName(entry.name),
      note: ''
    }));
  return {
    kind,
    name: raw.name,
    displayName: formatName(raw.name),
    shortEffect: summary(formatName(raw.name)),
    effect: '',
    generation: null,
    meta: [],
    pokemon: ordered
  };
};

export const getColorGroup = async (name) =>
  formatSpeciesGroup(
    await pokemonRepository.getPokemonByColor(name),
    'color',
    (label) => `Pokemon categorized as ${label} in the Pokedex.`
  );

export const getHabitatGroup = async (name) =>
  formatSpeciesGroup(
    await pokemonRepository.getPokemonByHabitat(name),
    'habitat',
    (label) => `Pokemon commonly found in ${label} habitats.`
  );

export const getEggGroup = async (name) =>
  formatSpeciesGroup(
    await pokemonRepository.getEggGroupByName(name),
    'egg-group',
    (label) => `Pokemon belonging to the ${label} egg group (can breed with each other or Ditto).`
  );

export const getItemDetails = async (name) => {
  const raw = await pokemonRepository.getItemByName(name);
  if (!raw) {
    return null;
  }
  const effect =
    pickEnglish(raw.effect_entries, 'effect') ||
    pickEnglish(raw.flavor_text_entries, 'text') ||
    'No description available.';
  const shortEffect = pickEnglish(raw.effect_entries, 'short_effect') || effect;

  return {
    kind: 'item',
    name: raw.name,
    displayName: formatName(raw.name),
    image: raw.sprites?.default || null,
    effect,
    shortEffect,
    generation: null,
    meta: [
      { label: 'Category', value: raw.category ? formatName(raw.category.name) : '—' },
      { label: 'Cost', value: raw.cost ? `${raw.cost} ₽` : '—' },
      { label: 'Fling Power', value: raw.fling_power ?? '—' }
    ],
    pokemon: (raw.held_by_pokemon || []).map((entry) => ({
      name: entry.pokemon.name,
      displayName: formatName(entry.pokemon.name),
      note: 'Held'
    }))
  };
};

export const getSpeciesCount = async () => {
  const count = await pokemonRepository.getSpeciesCount();
  return { count };
};

export const getPokemonNames = async () => {
  const count = (await pokemonRepository.getSpeciesCount()) || 1025;
  const data = await pokemonRepository.getAllPokemon(count, 0);
  return (data.results || []).map((p) => p.name);
};

export const getMovesPage = async (page = 1, limit = 18, query = '') => {
  const data = await pokemonRepository.getMoveList(1000, 0);
  const q = typeof query === 'string' ? query.trim().toLowerCase() : '';
  const all = data.results || [];
  const filtered = q
    ? all.filter((m) => m.name.includes(q) || formatName(m.name).toLowerCase().includes(q))
    : all;

  const totalCount = filtered.length;
  const totalPages = Math.ceil(totalCount / limit);
  const currentPage = Math.min(page, Math.max(totalPages, 1));
  const offset = (currentPage - 1) * limit;
  const slice = filtered.slice(offset, offset + limit);
  const detailed = (await Promise.all(slice.map((m) => getMoveDetails(m.name)))).filter(Boolean);

  return {
    moves: detailed.map((m) => ({
      name: m.name,
      displayName: m.displayName,
      type: m.type || 'normal',
      damageClass: m.meta.find((x) => x.label === 'Class')?.value || 'Status',
      power: m.meta.find((x) => x.label === 'Power')?.value ?? '—',
      accuracy: m.meta.find((x) => x.label === 'Accuracy')?.value ?? '—',
      pp: m.meta.find((x) => x.label === 'PP')?.value ?? '—',
      shortEffect: m.shortEffect
    })),
    totalCount,
    currentPage,
    totalPages,
    hasNextPage: currentPage < totalPages,
    hasPrevPage: currentPage > 1,
    limit
  };
};

const paginateNames = (results, page, limit, query) => {
  const q = typeof query === 'string' ? query.trim().toLowerCase() : '';
  const all = results || [];
  const filtered = q
    ? all.filter((e) => e.name.includes(q) || formatName(e.name).toLowerCase().includes(q))
    : all;
  const totalCount = filtered.length;
  const totalPages = Math.ceil(totalCount / limit);
  const currentPage = Math.min(page, Math.max(totalPages, 1));
  const offset = (currentPage - 1) * limit;
  return {
    slice: filtered.slice(offset, offset + limit),
    totalCount,
    currentPage,
    totalPages,
    hasNextPage: currentPage < totalPages,
    hasPrevPage: currentPage > 1,
    limit
  };
};

export const getItemsPage = async (page = 1, limit = 18, query = '') => {
  const list = await pokemonRepository.getItemList(1000, 0);
  const pg = paginateNames(list.results, page, limit, query);
  const items = (await Promise.all(pg.slice.map((e) => getItemDetails(e.name)))).filter(Boolean);
  return {
    entries: items.map((it) => ({
      name: it.name,
      displayName: it.displayName,
      href: `/item/${encodeURIComponent(it.name)}`,
      image: it.image,
      badges: it.meta.map((m) => `${m.label}: ${m.value}`),
      summary: it.shortEffect
    })),
    ...pg
  };
};

export const getAbilitiesPage = async (page = 1, limit = 18, query = '') => {
  const list = await pokemonRepository.getAbilityList(500, 0);
  const pg = paginateNames(list.results, page, limit, query);
  const abilities = (await Promise.all(pg.slice.map((e) => getAbilityDetails(e.name)))).filter(
    Boolean
  );
  return {
    entries: abilities.map((ab) => ({
      name: ab.name,
      displayName: ab.displayName,
      href: `/ability/${encodeURIComponent(ab.name)}`,
      image: null,
      badges: [...(ab.generation ? [ab.generation] : []), `${ab.pokemon.length} Pokemon`],
      summary: ab.shortEffect
    })),
    ...pg
  };
};

export const getBerriesPage = async (page = 1, limit = 18, query = '') => {
  const list = await pokemonRepository.getBerryList(100, 0);
  const pg = paginateNames(list.results, page, limit, query);
  const rawBerries = (
    await Promise.all(pg.slice.map((e) => pokemonRepository.getBerryByName(e.name)))
  ).filter(Boolean);
  return {
    entries: rawBerries.map((b) => {
      const flavors = (b.flavors || [])
        .filter((f) => f.potency > 0)
        .map((f) => `${formatName(f.flavor.name)} ${f.potency}`);
      const itemName = b.item?.name || `${b.name}-berry`;
      return {
        name: b.name,
        displayName: `${formatName(b.name)} Berry`,
        href: `/item/${encodeURIComponent(itemName)}`,
        image: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${itemName}.png`,
        type: b.natural_gift_type?.name || null,
        badges: [
          `Growth ${b.growth_time}h`,
          b.firmness ? formatName(b.firmness.name) : '—',
          `Gift ${b.natural_gift_power || 0}`
        ],
        summary: flavors.length ? `Flavors: ${flavors.join(' · ')}` : 'Neutral flavor profile.'
      };
    }),
    ...pg
  };
};

export const getRegionLocations = async (regionId = 1) => {
  const raw = await pokemonRepository.getRegionById(regionId);
  if (!raw) {
    return null;
  }
  return {
    id: raw.id || Number(regionId),
    name: raw.name,
    displayName: formatName(raw.name),
    locations: (raw.locations || [])
      .map((loc) => ({ name: loc.name, displayName: formatName(loc.name) }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
  };
};

export const getLocationEncounters = async (locationName) => {
  const loc = await pokemonRepository.getLocationByName(locationName);
  if (!loc) {
    return null;
  }
  const areaNames = (loc.areas || []).slice(0, 4).map((a) => a.name);
  const areas = (
    await Promise.all(areaNames.map((a) => pokemonRepository.getLocationAreaByName(a)))
  ).filter(Boolean);

  const byMon = new Map();
  for (const area of areas) {
    for (const enc of area.pokemon_encounters || []) {
      const slug = enc.pokemon?.name;
      if (!slug) {
        continue;
      }
      const prev = byMon.get(slug) || {
        name: slug,
        displayName: formatName(slug),
        games: new Set()
      };
      for (const vd of enc.version_details || []) {
        if (vd.version?.name) {
          prev.games.add(formatName(vd.version.name));
        }
      }
      byMon.set(slug, prev);
    }
  }

  return {
    name: loc.name,
    displayName: formatName(loc.name),
    region: loc.region ? formatName(loc.region.name) : null,
    areasCount: (loc.areas || []).length,
    pokemon: [...byMon.values()]
      .map((p) => ({ ...p, games: [...p.games].slice(0, 6) }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
  };
};
