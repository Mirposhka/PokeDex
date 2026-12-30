import { jest } from '@jest/globals';

// Mock the repository
const mockPokemonRepository = {
  getAllPokemon: jest.fn(),
  getPokemonByNameOrId: jest.fn(),
  getPokemonSpecies: jest.fn(),
  searchPokemon: jest.fn(),
  getPokemonTypes: jest.fn(),
  getPokemonByType: jest.fn(),
  getGenerations: jest.fn(),
  getGenerationById: jest.fn(),
  getAbilityByName: jest.fn(),
  getMoveByName: jest.fn(),
  getPokemonByColor: jest.fn(),
  getPokemonByHabitat: jest.fn(),
  getEggGroupByName: jest.fn(),
  getItemByName: jest.fn(),
  getSpeciesCount: jest.fn(),
  getPokemonEncounters: jest.fn().mockResolvedValue([]),
  getMoveList: jest.fn(),
  getItemList: jest.fn(),
  getAbilityList: jest.fn(),
  getBerryList: jest.fn(),
  getBerryByName: jest.fn(),
  getRegionById: jest.fn(),
  getLocationByName: jest.fn(),
  getLocationAreaByName: jest.fn(),
  getEvolutionChain: jest.fn(),
  getTypeRelations: jest.fn().mockResolvedValue({
    double_damage_from: [{ name: 'water' }],
    half_damage_from: [{ name: 'electric' }],
    no_damage_from: []
  })
};

jest.unstable_mockModule('../src/repositories/pokemonRepository.js', () => mockPokemonRepository);

// Import after mocking
const pokemonService = await import('../src/services/pokemonService.js');

describe('Pokemon Service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const mockPokemonData = {
    id: 25,
    name: 'pikachu',
    sprites: {
      front_default: 'sprite.png',
      front_shiny: 'shiny.png',
      other: {
        'official-artwork': {
          front_default: 'artwork.png'
        },
        home: {
          front_default: 'home.png'
        },
        showdown: {
          front_default: 'anim.gif',
          front_shiny: 'anim-shiny.gif'
        }
      }
    },
    cries: { latest: 'cry.ogg' },
    moves: [
      {
        move: { name: 'thunder-shock' },
        version_group_details: [
          {
            level_learned_at: 1,
            move_learn_method: { name: 'level-up' },
            version_group: { name: 'x-y', url: 'https://pokeapi.co/api/v2/version-group/15/' }
          },
          {
            level_learned_at: 5,
            move_learn_method: { name: 'level-up' },
            version_group: { name: 'red-blue', url: 'https://pokeapi.co/api/v2/version-group/1/' }
          }
        ]
      },
      {
        move: { name: 'quick-attack' },
        version_group_details: [
          {
            level_learned_at: 9,
            move_learn_method: { name: 'level-up' },
            version_group: { name: 'x-y', url: 'https://pokeapi.co/api/v2/version-group/15/' }
          }
        ]
      }
    ],
    types: [{ type: { name: 'electric' } }],
    height: 4,
    weight: 60,
    abilities: [
      { ability: { name: 'static' }, is_hidden: false },
      { ability: { name: 'lightning-rod' }, is_hidden: true }
    ],
    stats: [
      { stat: { name: 'hp' }, base_stat: 35 },
      { stat: { name: 'attack' }, base_stat: 55 }
    ]
  };

  const mockSpeciesData = {
    color: { name: 'yellow' },
    capture_rate: 190,
    base_happiness: 70,
    flavor_text_entries: [
      { language: { name: 'en' }, flavor_text: 'A mouse Pokemon.', version: { name: 'red' } },
      { language: { name: 'en' }, flavor_text: 'It keeps electricity.', version: { name: 'blue' } }
    ],
    genera: [{ language: { name: 'en' }, genus: 'Mouse Pokemon' }],
    generation: { name: 'generation-i' },
    habitat: { name: 'forest' }
  };

  describe('getPokemonDetails', () => {
    it('should return formatted pokemon details', async () => {
      mockPokemonRepository.getPokemonByNameOrId.mockResolvedValue(mockPokemonData);
      mockPokemonRepository.getPokemonSpecies.mockResolvedValue(mockSpeciesData);

      const result = await pokemonService.getPokemonDetails('pikachu');

      expect(result).toMatchObject({
        id: 25,
        name: 'pikachu',
        displayName: 'Pikachu',
        types: ['electric'],
        height: 0.4,
        weight: 6,
        color: 'yellow',
        genus: 'Mouse Pokemon'
      });
      expect(result.abilities).toHaveLength(2);
      expect(result.stats).toHaveLength(2);
      expect(result.shinySprite).toBe('anim-shiny.gif');
      expect(result.cryUrl).toBe('cry.ogg');
      expect(result.media.map((m) => m.mode)).toEqual([
        'artwork',
        'home',
        'sprite',
        'animated',
        'shiny'
      ]);
      expect(result.moves).toEqual([
        { name: 'Thunder Shock', level: 1 },
        { name: 'Quick Attack', level: 9 }
      ]);
      expect(result.weaknesses.weak).toEqual([{ type: 'water', multiplier: 2 }]);
      expect(result.weaknesses.resist).toEqual([{ type: 'electric', multiplier: 0.5 }]);
      expect(result.flavorTexts).toHaveLength(2);
      expect(result.generation).toBe('Generation I');
      expect(result.habitat).toBe('Forest');
    });

    it('should flatten the evolution chain with conditions', async () => {
      mockPokemonRepository.getPokemonByNameOrId.mockResolvedValue(mockPokemonData);
      mockPokemonRepository.getPokemonSpecies.mockResolvedValue({
        ...mockSpeciesData,
        evolution_chain: { url: 'https://pokeapi.co/api/v2/evolution-chain/10/' }
      });
      mockPokemonRepository.getEvolutionChain.mockResolvedValue({
        chain: {
          species: { name: 'pichu', url: 'https://pokeapi.co/api/v2/pokemon-species/172/' },
          evolution_details: [],
          evolves_to: [
            {
              species: { name: 'pikachu', url: 'https://pokeapi.co/api/v2/pokemon-species/25/' },
              evolution_details: [
                { min_level: null, min_happiness: 220, trigger: { name: 'level-up' } }
              ],
              evolves_to: []
            }
          ]
        }
      });

      const result = await pokemonService.getPokemonDetails('pikachu');

      expect(mockPokemonRepository.getEvolutionChain).toHaveBeenCalledWith(
        'https://pokeapi.co/api/v2/evolution-chain/10/'
      );
      expect(result.evolutionChain.map((s) => s.name)).toEqual(['pichu', 'pikachu']);
      expect(result.evolutionChain[1].condition).toBe('Friendship');
      expect(result.evolutionChain[1].image).toContain('/25.png');
    });

    it('should return null for non-existent pokemon', async () => {
      mockPokemonRepository.getPokemonByNameOrId.mockResolvedValue(null);

      const result = await pokemonService.getPokemonDetails('nonexistent');

      expect(result).toBeNull();
    });

    it('should handle missing species data', async () => {
      mockPokemonRepository.getPokemonByNameOrId.mockResolvedValue(mockPokemonData);
      mockPokemonRepository.getPokemonSpecies.mockRejectedValue(new Error('Not found'));

      const result = await pokemonService.getPokemonDetails('pikachu');

      expect(result).toBeDefined();
      expect(result.color).toBe('gray');
      expect(result.description).toBe('No description available.');
    });

    it('should survive malformed sprite data', async () => {
      mockPokemonRepository.getPokemonByNameOrId.mockResolvedValue({
        ...mockPokemonData,
        sprites: {}
      });
      mockPokemonRepository.getPokemonSpecies.mockResolvedValue(mockSpeciesData);

      const result = await pokemonService.getPokemonDetails('pikachu');

      expect(result.image).toBeUndefined();
      expect(result.sprite).toBeUndefined();
    });
  });

  describe('getTeamAnalysis', () => {
    it('should count team types, weaknesses, and resistances', async () => {
      const pokemonByName = {
        pikachu: { ...mockPokemonData, name: 'pikachu', types: [{ type: { name: 'electric' } }] },
        squirtle: {
          ...mockPokemonData,
          id: 7,
          name: 'squirtle',
          types: [{ type: { name: 'water' } }]
        }
      };
      mockPokemonRepository.getPokemonByNameOrId.mockImplementation((name) =>
        Promise.resolve(pokemonByName[name] || null)
      );
      mockPokemonRepository.getPokemonSpecies.mockResolvedValue(mockSpeciesData);
      mockPokemonRepository.getTypeRelations.mockImplementation((type) =>
        Promise.resolve(
          type === 'electric'
            ? {
                double_damage_from: [{ name: 'ground' }],
                half_damage_from: [{ name: 'flying' }],
                no_damage_from: []
              }
            : {
                double_damage_from: [{ name: 'electric' }],
                half_damage_from: [{ name: 'fire' }],
                no_damage_from: []
              }
        )
      );

      const result = await pokemonService.getTeamAnalysis(['pikachu', 'squirtle']);

      expect(result.members).toEqual([
        { name: 'pikachu', displayName: 'Pikachu' },
        { name: 'squirtle', displayName: 'Squirtle' }
      ]);
      expect(result.typeSpread).toEqual([
        { type: 'electric', count: 1 },
        { type: 'water', count: 1 }
      ]);
      expect(result.weaknesses).toEqual([
        { type: 'electric', count: 1 },
        { type: 'ground', count: 1 }
      ]);
      expect(result.resistances).toEqual([
        { type: 'fire', count: 1 },
        { type: 'flying', count: 1 }
      ]);
    });

    it('should return null when a team member does not exist', async () => {
      mockPokemonRepository.getPokemonByNameOrId.mockResolvedValue(null);

      await expect(pokemonService.getTeamAnalysis(['missing'])).resolves.toBeNull();
    });
  });

  describe('getAllPokemon', () => {
    it('should return paginated pokemon list with details', async () => {
      mockPokemonRepository.getAllPokemon.mockResolvedValue({
        count: 1000,
        results: [{ name: 'pikachu', url: 'url' }]
      });
      mockPokemonRepository.getPokemonByNameOrId.mockResolvedValue(mockPokemonData);
      mockPokemonRepository.getPokemonSpecies.mockResolvedValue(mockSpeciesData);

      const result = await pokemonService.getAllPokemon(1, 20);

      expect(result.pokemon).toHaveLength(1);
      expect(result.totalCount).toBe(1000);
      expect(result.currentPage).toBe(1);
      expect(result.totalPages).toBe(50);
      expect(result.hasNextPage).toBe(true);
      expect(result.hasPrevPage).toBe(false);
    });

    it('should calculate pagination correctly', async () => {
      mockPokemonRepository.getAllPokemon.mockResolvedValue({
        count: 100,
        results: []
      });

      const result = await pokemonService.getAllPokemon(3, 10);

      expect(result.currentPage).toBe(3);
      expect(result.totalPages).toBe(10);
      expect(result.hasNextPage).toBe(true);
      expect(result.hasPrevPage).toBe(true);
      expect(result.limit).toBe(10);
    });

    it('should clamp a page beyond the last page', async () => {
      mockPokemonRepository.getAllPokemon.mockResolvedValue({
        count: 100,
        results: []
      });

      const result = await pokemonService.getAllPokemon(999, 10);

      expect(result.currentPage).toBe(10);
      expect(result.totalPages).toBe(10);
      expect(result.hasNextPage).toBe(false);
      expect(result.hasPrevPage).toBe(true);
      expect(mockPokemonRepository.getAllPokemon).toHaveBeenCalledWith(10, 90);
    });

    it('should skip species for list cards and drop missing Pokemon', async () => {
      mockPokemonRepository.getAllPokemon.mockResolvedValue({
        count: 2,
        results: [{ name: 'pikachu' }, { name: 'missing' }]
      });
      mockPokemonRepository.getPokemonByNameOrId
        .mockResolvedValueOnce(mockPokemonData)
        .mockResolvedValueOnce(null);

      const result = await pokemonService.getAllPokemon(1, 20);

      expect(result.pokemon).toHaveLength(1);
      expect(result.pokemon[0].name).toBe('pikachu');
      expect(mockPokemonRepository.getPokemonSpecies).not.toHaveBeenCalled();
    });
  });

  describe('searchPokemon', () => {
    it('should return empty results for empty query', async () => {
      const result = await pokemonService.searchPokemon('');

      expect(result.pokemon).toHaveLength(0);
      expect(result.totalCount).toBe(0);
    });

    it('should return exact match when found', async () => {
      mockPokemonRepository.getPokemonByNameOrId.mockResolvedValue(mockPokemonData);
      mockPokemonRepository.getPokemonSpecies.mockResolvedValue(mockSpeciesData);

      const result = await pokemonService.searchPokemon('pikachu');

      expect(result.pokemon).toHaveLength(1);
      expect(result.pokemon[0].name).toBe('pikachu');
    });

    it('should search by partial name when no exact match', async () => {
      mockPokemonRepository.getPokemonByNameOrId
        .mockResolvedValueOnce(null)
        .mockResolvedValue(mockPokemonData);
      mockPokemonRepository.searchPokemon.mockResolvedValue({
        count: 2,
        results: [{ name: 'pikachu' }, { name: 'pichu' }]
      });
      mockPokemonRepository.getPokemonSpecies.mockResolvedValue(mockSpeciesData);

      const result = await pokemonService.searchPokemon('pik');

      expect(mockPokemonRepository.searchPokemon).toHaveBeenCalledWith('pik');
      expect(result.pokemon).toHaveLength(2);
      expect(result.totalCount).toBe(2);
      expect(result.totalPages).toBe(1);
      expect(mockPokemonRepository.getPokemonSpecies).not.toHaveBeenCalled();
    });

    it('should paginate partial search results', async () => {
      mockPokemonRepository.getPokemonByNameOrId
        .mockResolvedValueOnce(null)
        .mockResolvedValue(mockPokemonData);
      mockPokemonRepository.searchPokemon.mockResolvedValue({
        count: 3,
        results: [{ name: 'a' }, { name: 'b' }, { name: 'c' }]
      });

      const result = await pokemonService.searchPokemon('a', 2, 2);

      expect(result.pokemon).toHaveLength(1);
      expect(result.pokemon[0].name).toBe('pikachu');
      expect(result.totalCount).toBe(3);
      expect(result.totalPages).toBe(2);
      expect(result.currentPage).toBe(2);
      expect(result.hasPrevPage).toBe(true);
      expect(result.hasNextPage).toBe(false);
      expect(result.limit).toBe(2);
    });

    it('should normalise the query before searching', async () => {
      mockPokemonRepository.getPokemonByNameOrId.mockResolvedValue(null);
      mockPokemonRepository.searchPokemon.mockResolvedValue({ count: 0, results: [] });

      await pokemonService.searchPokemon('  PIKA  ');

      expect(mockPokemonRepository.getPokemonByNameOrId).toHaveBeenCalledWith('pika');
      expect(mockPokemonRepository.searchPokemon).toHaveBeenCalledWith('pika');
    });

    it('should treat non-string queries as empty', async () => {
      const result = await pokemonService.searchPokemon(['pika']);

      expect(result.pokemon).toEqual([]);
      expect(result.totalCount).toBe(0);
      expect(mockPokemonRepository.getPokemonByNameOrId).not.toHaveBeenCalled();
      expect(mockPokemonRepository.searchPokemon).not.toHaveBeenCalled();
    });

    it('should not re-fetch the exact match', async () => {
      mockPokemonRepository.getPokemonByNameOrId.mockResolvedValue(mockPokemonData);
      mockPokemonRepository.getPokemonSpecies.mockResolvedValue(mockSpeciesData);

      const result = await pokemonService.searchPokemon('  PIKACHU ');

      expect(mockPokemonRepository.getPokemonByNameOrId).toHaveBeenCalledTimes(1);
      expect(mockPokemonRepository.getPokemonByNameOrId).toHaveBeenCalledWith('pikachu');
      expect(result.pokemon).toHaveLength(1);
      expect(result.pokemon[0].description).toBe('A mouse Pokemon.');
    });
  });

  describe('getPokemonTypes', () => {
    it('should return formatted types excluding unknown and shadow', async () => {
      mockPokemonRepository.getPokemonTypes.mockResolvedValue([
        { name: 'fire', url: 'url1' },
        { name: 'water', url: 'url2' },
        { name: 'unknown', url: 'url3' },
        { name: 'shadow', url: 'url4' }
      ]);

      const result = await pokemonService.getPokemonTypes();

      expect(result).toHaveLength(2);
      expect(result).toEqual([
        { name: 'fire', displayName: 'Fire' },
        { name: 'water', displayName: 'Water' }
      ]);
    });
  });

  describe('getTypeChart', () => {
    it('should build attacker to defender multipliers and exclude stellar', async () => {
      mockPokemonRepository.getPokemonTypes.mockResolvedValue([
        { name: 'fire', url: 'url1' },
        { name: 'grass', url: 'url2' },
        { name: 'stellar', url: 'url3' }
      ]);
      mockPokemonRepository.getTypeRelations.mockImplementation((name) =>
        Promise.resolve(
          name === 'fire'
            ? {
                double_damage_to: [{ name: 'grass' }],
                half_damage_to: [{ name: 'fire' }],
                no_damage_to: []
              }
            : {
                double_damage_to: [],
                half_damage_to: [{ name: 'fire' }],
                no_damage_to: []
              }
        )
      );

      const chart = await pokemonService.getTypeChart();

      expect(chart.types).toEqual([
        { name: 'fire', displayName: 'Fire' },
        { name: 'grass', displayName: 'Grass' }
      ]);
      expect(chart.matrix.fire).toEqual({ fire: 0.5, grass: 2 });
      expect(chart.matrix.grass).toEqual({ fire: 0.5, grass: 1 });
    });
  });

  describe('getPokemonByType', () => {
    it('should return paginated pokemon by type', async () => {
      mockPokemonRepository.getPokemonByType.mockResolvedValue([
        { name: 'charmander' },
        { name: 'charmeleon' },
        { name: 'charizard' }
      ]);
      mockPokemonRepository.getPokemonByNameOrId.mockResolvedValue(mockPokemonData);
      mockPokemonRepository.getPokemonSpecies.mockResolvedValue(mockSpeciesData);

      const result = await pokemonService.getPokemonByType('fire', 1, 2);

      expect(result.type).toBe('fire');
      expect(result.totalCount).toBe(3);
      expect(result.totalPages).toBe(2);
    });

    it('should return null for non-existent type', async () => {
      mockPokemonRepository.getPokemonByType.mockResolvedValue(null);

      const result = await pokemonService.getPokemonByType('nonexistent');

      expect(result).toBeNull();
    });

    it('should respect limit and skip species for type pages', async () => {
      mockPokemonRepository.getPokemonByType.mockResolvedValue([
        { name: 'charmander' },
        { name: 'charmeleon' },
        { name: 'charizard' }
      ]);
      mockPokemonRepository.getPokemonByNameOrId.mockResolvedValue(mockPokemonData);

      const result = await pokemonService.getPokemonByType('fire', 1, 2);

      expect(result.pokemon).toHaveLength(2);
      expect(result.totalCount).toBe(3);
      expect(result.totalPages).toBe(2);
      expect(result.hasNextPage).toBe(true);
      expect(result.limit).toBe(2);
      expect(mockPokemonRepository.getPokemonSpecies).not.toHaveBeenCalled();
    });

    it('should clamp a type page beyond the last page', async () => {
      mockPokemonRepository.getPokemonByType.mockResolvedValue([
        { name: 'charmander' },
        { name: 'charmeleon' },
        { name: 'charizard' }
      ]);
      mockPokemonRepository.getPokemonByNameOrId.mockResolvedValue(mockPokemonData);

      const result = await pokemonService.getPokemonByType('fire', 999, 2);

      expect(result.currentPage).toBe(2);
      expect(result.totalPages).toBe(2);
      expect(result.hasNextPage).toBe(false);
      expect(result.pokemon).toHaveLength(1);
    });
  });

  describe('getGenerations', () => {
    it('should format and sort generations by numeric id', async () => {
      mockPokemonRepository.getGenerations.mockResolvedValue([
        { name: 'generation-ii', url: 'https://pokeapi.co/api/v2/generation/2/' },
        { name: 'generation-i', url: 'https://pokeapi.co/api/v2/generation/1/' }
      ]);

      const result = await pokemonService.getGenerations();

      expect(result).toEqual([
        { id: 1, name: 'generation-i', region: 'Kanto', displayName: 'Gen 1 · Kanto' },
        { id: 2, name: 'generation-ii', region: 'Johto', displayName: 'Gen 2 · Johto' }
      ]);
    });
  });

  describe('getPokemonByGeneration', () => {
    it('should sort species by id and paginate', async () => {
      mockPokemonRepository.getGenerationById.mockResolvedValue({
        id: 1,
        name: 'generation-i',
        pokemon_species: [
          { name: 'pikachu', url: 'https://pokeapi.co/api/v2/pokemon-species/25/' },
          { name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon-species/1/' }
        ]
      });
      mockPokemonRepository.getPokemonByNameOrId.mockResolvedValue(mockPokemonData);

      const result = await pokemonService.getPokemonByGeneration(1, 1, 1);

      expect(mockPokemonRepository.getPokemonByNameOrId).toHaveBeenCalledWith('bulbasaur');
      expect(result.generation).toEqual({ id: 1, name: 'generation-i', region: 'Kanto' });
      expect(result.totalCount).toBe(2);
      expect(result.totalPages).toBe(2);
      expect(result.hasNextPage).toBe(true);
    });

    it('should return null when generation does not exist', async () => {
      mockPokemonRepository.getGenerationById.mockResolvedValue(null);

      expect(await pokemonService.getPokemonByGeneration(99)).toBeNull();
    });
  });

  describe('getAbilityDetails and getMoveDetails', () => {
    it('should format ability and move details and handle missing entries', async () => {
      mockPokemonRepository.getAbilityByName.mockResolvedValueOnce({
        name: 'lightning-rod',
        generation: { name: 'generation-iii' },
        effect_entries: [
          {
            language: { name: 'en' },
            short_effect: 'Draws Electric moves.',
            effect: 'Draws Electric moves to boost Sp. Atk.'
          }
        ],
        pokemon: [{ is_hidden: true, pokemon: { name: 'pikachu' } }]
      });
      const ability = await pokemonService.getAbilityDetails('lightning-rod');
      expect(ability.kind).toBe('ability');
      expect(ability.displayName).toBe('Lightning Rod');
      expect(ability.pokemon).toEqual([
        { name: 'pikachu', displayName: 'Pikachu', note: 'Hidden' }
      ]);

      mockPokemonRepository.getMoveByName.mockResolvedValueOnce({
        name: 'thunderbolt',
        type: { name: 'electric' },
        damage_class: { name: 'special' },
        power: 90,
        accuracy: 100,
        pp: 15,
        priority: 1,
        meta: { ailment: { name: 'paralysis' }, ailment_chance: 10 },
        effect_chance: 10,
        generation: { name: 'generation-i' },
        effect_entries: [
          {
            language: { name: 'en' },
            short_effect: 'Has a $effect_chance% chance to paralyze.',
            effect: 'Has a $effect_chance% chance to paralyze.'
          }
        ],
        learned_by_pokemon: [{ name: 'pikachu' }]
      });
      const move = await pokemonService.getMoveDetails('thunderbolt');
      expect(move.kind).toBe('move');
      expect(move.shortEffect).toBe('Has a 10% chance to paralyze.');
      expect(move.meta[1]).toEqual({ label: 'Power', value: 90 });
      expect(move.priority).toBe(1);
      expect(move.ailment).toBe('paralysis');
      expect(move.ailmentChance).toBe(10);
      expect(move.meta[4]).toEqual({ label: 'Priority', value: '+1' });

      mockPokemonRepository.getAbilityByName.mockResolvedValueOnce(null);
      expect(await pokemonService.getAbilityDetails('nope')).toBeNull();
    });

    it('should format sorted color and habitat groups', async () => {
      mockPokemonRepository.getPokemonByColor.mockResolvedValueOnce({
        name: 'yellow',
        pokemon_species: [
          { name: 'raichu', url: 'https://pokeapi.co/api/v2/pokemon-species/26/' },
          { name: 'pikachu', url: 'https://pokeapi.co/api/v2/pokemon-species/25/' }
        ]
      });
      const color = await pokemonService.getColorGroup('yellow');
      expect(color.kind).toBe('color');
      expect(color.pokemon.map((p) => p.name)).toEqual(['pikachu', 'raichu']);

      mockPokemonRepository.getPokemonByHabitat.mockResolvedValueOnce(null);
      expect(await pokemonService.getHabitatGroup('nope')).toBeNull();

      mockPokemonRepository.getEggGroupByName.mockResolvedValueOnce({
        name: 'fairy',
        pokemon_species: [{ name: 'pikachu', url: 'https://pokeapi.co/api/v2/pokemon-species/25/' }]
      });
      const egg = await pokemonService.getEggGroup('fairy');
      expect(egg.kind).toBe('egg-group');
      expect(egg.pokemon).toEqual([{ name: 'pikachu', displayName: 'Pikachu', note: '' }]);
    });

    it('should return species count and names list', async () => {
      mockPokemonRepository.getSpeciesCount.mockResolvedValue(1025);
      mockPokemonRepository.getAllPokemon.mockResolvedValue({
        results: [{ name: 'bulbasaur' }, { name: 'ivysaur' }]
      });

      expect(await pokemonService.getSpeciesCount()).toEqual({ count: 1025 });
      expect(await pokemonService.getPokemonNames()).toEqual(['bulbasaur', 'ivysaur']);

      mockPokemonRepository.getItemByName.mockResolvedValueOnce({
        name: 'thunder-stone',
        cost: 3000,
        fling_power: 30,
        category: { name: 'evolution' },
        sprites: { default: 'stone.png' },
        effect_entries: [
          { language: { name: 'en' }, short_effect: 'Evolves Pikachu.', effect: 'Evolves Pikachu.' }
        ],
        held_by_pokemon: []
      });
      const item = await pokemonService.getItemDetails('thunder-stone');
      expect(item.kind).toBe('item');
      expect(item.image).toBe('stone.png');
      expect(item.meta[1]).toEqual({ label: 'Cost', value: '3000 ₽' });

      mockPokemonRepository.getMoveList.mockResolvedValueOnce({
        results: [{ name: 'thunderbolt' }, { name: 'tackle' }]
      });
      mockPokemonRepository.getMoveByName.mockResolvedValueOnce({
        name: 'thunderbolt',
        type: { name: 'electric' },
        damage_class: { name: 'special' },
        power: 90,
        accuracy: 100,
        pp: 15,
        effect_entries: [{ language: { name: 'en' }, short_effect: 'May paralyze.' }]
      });
      const movesPage = await pokemonService.getMovesPage(1, 18, 'thunder');
      expect(movesPage.totalCount).toBe(1);
      expect(movesPage.moves[0].displayName).toBe('Thunderbolt');

      mockPokemonRepository.getBerryList.mockResolvedValueOnce({ results: [{ name: 'cheri' }] });
      mockPokemonRepository.getBerryByName.mockResolvedValueOnce({
        name: 'cheri',
        growth_time: 3,
        firmness: { name: 'soft' },
        natural_gift_power: 60,
        natural_gift_type: { name: 'fire' },
        item: { name: 'cheri-berry' },
        flavors: [{ potency: 10, flavor: { name: 'spicy' } }]
      });
      const berries = await pokemonService.getBerriesPage(1, 18, '');
      expect(berries.entries[0].displayName).toBe('Cheri Berry');

      mockPokemonRepository.getRegionById.mockResolvedValueOnce({
        id: 1,
        name: 'kanto',
        locations: [{ name: 'viridian-forest' }]
      });
      const loc = await pokemonService.getRegionLocations(1);
      expect(loc.locations[0].displayName).toBe('Viridian Forest');
    });
  });
});
