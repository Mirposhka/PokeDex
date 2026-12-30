import { jest } from '@jest/globals';

// Mock axios before importing the repository
const mockAxios = {
  get: jest.fn()
};

jest.unstable_mockModule('axios', () => ({
  default: mockAxios
}));

// Import after mocking
const pokemonRepository = await import('../src/repositories/pokemonRepository.js');
const { config } = await import('../src/config/index.js');

describe('Pokemon Repository', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    pokemonRepository.clearCache();
  });

  describe('getAllPokemon', () => {
    it('should fetch all pokemon with default pagination', async () => {
      const mockResponse = {
        data: {
          count: 1000,
          results: [
            { name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' },
            { name: 'ivysaur', url: 'https://pokeapi.co/api/v2/pokemon/2/' }
          ]
        }
      };
      mockAxios.get.mockResolvedValue(mockResponse);

      const result = await pokemonRepository.getAllPokemon();

      expect(mockAxios.get).toHaveBeenCalledWith('https://pokeapi.co/api/v2/pokemon', {
        params: { limit: 12, offset: 0 },
        timeout: 5000
      });
      expect(result).toEqual(mockResponse.data);
    });

    it('should fetch pokemon with custom pagination', async () => {
      const mockResponse = {
        data: { count: 1000, results: [] }
      };
      mockAxios.get.mockResolvedValue(mockResponse);

      await pokemonRepository.getAllPokemon(10, 20);

      expect(mockAxios.get).toHaveBeenCalledWith('https://pokeapi.co/api/v2/pokemon', {
        params: { limit: 10, offset: 20 },
        timeout: 5000
      });
    });

    it('should throw error when API fails', async () => {
      mockAxios.get.mockRejectedValue(new Error('Network Error'));

      await expect(pokemonRepository.getAllPokemon()).rejects.toThrow(
        'Failed to fetch Pokemon list'
      );
    });

    it('should tag upstream failures with status 503', async () => {
      mockAxios.get.mockRejectedValue({ response: { status: 429 } });

      await expect(pokemonRepository.getAllPokemon()).rejects.toMatchObject({ status: 503 });
    });
  });

  describe('getPokemonByNameOrId', () => {
    it('should fetch pokemon by name', async () => {
      const mockPokemon = {
        data: {
          id: 25,
          name: 'pikachu',
          sprites: { front_default: 'sprite.png' }
        }
      };
      mockAxios.get.mockResolvedValue(mockPokemon);

      const result = await pokemonRepository.getPokemonByNameOrId('pikachu');

      expect(mockAxios.get).toHaveBeenCalledWith('https://pokeapi.co/api/v2/pokemon/pikachu', {
        timeout: 5000
      });
      expect(result).toEqual(mockPokemon.data);
    });

    it('should fetch pokemon by id', async () => {
      const mockPokemon = {
        data: { id: 25, name: 'pikachu' }
      };
      mockAxios.get.mockResolvedValue(mockPokemon);

      const result = await pokemonRepository.getPokemonByNameOrId(25);

      expect(mockAxios.get).toHaveBeenCalledWith('https://pokeapi.co/api/v2/pokemon/25', {
        timeout: 5000
      });
      expect(result).toEqual(mockPokemon.data);
    });

    it('should return null for 404 errors', async () => {
      mockAxios.get.mockRejectedValue({ response: { status: 404 } });

      const result = await pokemonRepository.getPokemonByNameOrId('nonexistent');

      expect(result).toBeNull();
    });

    it('should throw error for other API failures', async () => {
      mockAxios.get.mockRejectedValue(new Error('Server Error'));

      await expect(pokemonRepository.getPokemonByNameOrId('pikachu')).rejects.toThrow(
        'Failed to fetch Pokemon'
      );
    });
  });

  describe('getPokemonSpecies', () => {
    it('should fetch pokemon species', async () => {
      const mockSpecies = {
        data: {
          id: 25,
          name: 'pikachu',
          color: { name: 'yellow' }
        }
      };
      mockAxios.get.mockResolvedValue(mockSpecies);

      const result = await pokemonRepository.getPokemonSpecies('pikachu');

      expect(mockAxios.get).toHaveBeenCalledWith(
        'https://pokeapi.co/api/v2/pokemon-species/pikachu',
        { timeout: 5000 }
      );
      expect(result).toEqual(mockSpecies.data);
    });

    it('should return null for 404 errors', async () => {
      mockAxios.get.mockRejectedValue({ response: { status: 404 } });

      const result = await pokemonRepository.getPokemonSpecies('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('searchPokemon', () => {
    it('should search and filter pokemon by query', async () => {
      const mockResponse = {
        data: {
          results: [
            { name: 'pikachu', url: 'url1' },
            { name: 'pichu', url: 'url2' },
            { name: 'bulbasaur', url: 'url3' }
          ]
        }
      };
      mockAxios.get.mockResolvedValue(mockResponse);

      const result = await pokemonRepository.searchPokemon('pik');

      expect(mockAxios.get).toHaveBeenCalledWith('https://pokeapi.co/api/v2/pokemon', {
        params: { limit: config.pagination.maxSearchLimit, offset: 0 },
        timeout: 5000
      });
      expect(config.pagination.maxSearchLimit).toBeGreaterThan(1351);
      expect(result.count).toBe(1);
      expect(result.results).toHaveLength(1);
      expect(result.results[0].name).toBe('pikachu');
    });
  });

  describe('getPokemonTypes', () => {
    it('should fetch all pokemon types', async () => {
      const mockTypes = {
        data: {
          results: [
            { name: 'fire', url: 'url1' },
            { name: 'water', url: 'url2' }
          ]
        }
      };
      mockAxios.get.mockResolvedValue(mockTypes);

      const result = await pokemonRepository.getPokemonTypes();

      expect(mockAxios.get).toHaveBeenCalledWith('https://pokeapi.co/api/v2/type', {
        timeout: 5000
      });
      expect(result).toEqual(mockTypes.data.results);
    });
  });

  describe('getPokemonByType', () => {
    it('should fetch pokemon by type', async () => {
      const mockTypeData = {
        data: {
          pokemon: [
            { pokemon: { name: 'charmander', url: 'url1' } },
            { pokemon: { name: 'charmeleon', url: 'url2' } }
          ]
        }
      };
      mockAxios.get.mockResolvedValue(mockTypeData);

      const result = await pokemonRepository.getPokemonByType('fire');

      expect(mockAxios.get).toHaveBeenCalledWith('https://pokeapi.co/api/v2/type/fire', {
        timeout: 5000
      });
      expect(result).toHaveLength(2);
      expect(result[0].name).toBe('charmander');
    });

    it('should return null for 404 errors', async () => {
      mockAxios.get.mockRejectedValue({ response: { status: 404 } });

      const result = await pokemonRepository.getPokemonByType('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('getEvolutionChain', () => {
    it('should fetch the chain by absolute URL', async () => {
      const url = 'https://pokeapi.co/api/v2/evolution-chain/10/';
      mockAxios.get.mockResolvedValue({ data: { chain: { species: { name: 'pichu' } } } });

      const result = await pokemonRepository.getEvolutionChain(url);

      expect(mockAxios.get).toHaveBeenCalledWith(url, { timeout: 5000 });
      expect(result.chain.species.name).toBe('pichu');
    });
  });

  describe('getTypeRelations', () => {
    it('should return damage relations for a type', async () => {
      const relations = {
        double_damage_from: [{ name: 'water' }],
        half_damage_from: [],
        no_damage_from: []
      };
      mockAxios.get.mockResolvedValue({ data: { damage_relations: relations } });

      const result = await pokemonRepository.getTypeRelations('electric');

      expect(mockAxios.get).toHaveBeenCalledWith('https://pokeapi.co/api/v2/type/electric', {
        timeout: 5000
      });
      expect(result).toEqual(relations);
    });
  });

  describe('getGenerations', () => {
    it('should fetch generation list', async () => {
      const results = [{ name: 'generation-i', url: 'https://pokeapi.co/api/v2/generation/1/' }];
      mockAxios.get.mockResolvedValue({ data: { results } });

      const data = await pokemonRepository.getGenerations();

      expect(mockAxios.get).toHaveBeenCalledWith('https://pokeapi.co/api/v2/generation', {
        timeout: 5000
      });
      expect(data).toEqual(results);
    });
  });

  describe('getGenerationById', () => {
    it('should fetch generation details and return null for 404', async () => {
      const payload = { id: 1, name: 'generation-i', pokemon_species: [] };
      mockAxios.get.mockResolvedValueOnce({ data: payload });
      expect(await pokemonRepository.getGenerationById(1)).toEqual(payload);

      mockAxios.get.mockRejectedValueOnce({ response: { status: 404 } });
      expect(await pokemonRepository.getGenerationById(99)).toBeNull();
    });
  });

  describe('getAbilityByName and getMoveByName', () => {
    it('should fetch ability and move data and return null on 404', async () => {
      mockAxios.get.mockResolvedValueOnce({ data: { name: 'static' } });
      expect(await pokemonRepository.getAbilityByName('static')).toEqual({ name: 'static' });

      mockAxios.get.mockRejectedValueOnce({ response: { status: 404 } });
      expect(await pokemonRepository.getMoveByName('missing-move')).toBeNull();
    });

    it('should fetch color and habitat groups', async () => {
      mockAxios.get.mockResolvedValueOnce({ data: { name: 'red' } });
      expect(await pokemonRepository.getPokemonByColor('red')).toEqual({ name: 'red' });

      mockAxios.get.mockResolvedValueOnce({ data: { name: 'forest' } });
      expect(await pokemonRepository.getPokemonByHabitat('forest')).toEqual({ name: 'forest' });

      mockAxios.get.mockResolvedValueOnce({ data: { name: 'fairy' } });
      expect(await pokemonRepository.getEggGroupByName('fairy')).toEqual({ name: 'fairy' });
    });

    it('should serve repeated fetches from TTL cache until cleared', async () => {
      mockAxios.get.mockResolvedValue({ data: { id: 25, name: 'pikachu' } });

      const first = await pokemonRepository.getPokemonByNameOrId('pikachu');
      const second = await pokemonRepository.getPokemonByNameOrId('pikachu');

      expect(first).toEqual(second);
      expect(mockAxios.get).toHaveBeenCalledTimes(1);

      pokemonRepository.clearCache();
      await pokemonRepository.getPokemonByNameOrId('pikachu');
      expect(mockAxios.get).toHaveBeenCalledTimes(2);
    });

    it('should negatively cache 404 lookups and fetch species count', async () => {
      mockAxios.get.mockRejectedValue({ response: { status: 404 } });
      expect(await pokemonRepository.getPokemonByNameOrId('missingno')).toBeNull();
      expect(await pokemonRepository.getPokemonByNameOrId('missingno')).toBeNull();
      expect(mockAxios.get).toHaveBeenCalledTimes(1);

      mockAxios.get.mockResolvedValueOnce({ data: { count: 1025 } });
      expect(await pokemonRepository.getSpeciesCount()).toBe(1025);

      mockAxios.get.mockResolvedValueOnce({ data: { name: 'thunder-stone' } });
      expect(await pokemonRepository.getItemByName('thunder-stone')).toEqual({
        name: 'thunder-stone'
      });

      mockAxios.get.mockResolvedValueOnce({
        data: [{ location_area: { name: 'viridian-forest' } }]
      });
      expect(await pokemonRepository.getPokemonEncounters(25)).toHaveLength(1);

      mockAxios.get.mockResolvedValueOnce({ data: { count: 1, results: [{ name: 'tackle' }] } });
      expect((await pokemonRepository.getMoveList(10, 0)).results[0].name).toBe('tackle');

      mockAxios.get.mockResolvedValueOnce({ data: { name: 'cheri' } });
      expect((await pokemonRepository.getBerryByName('cheri')).name).toBe('cheri');

      mockAxios.get.mockResolvedValueOnce({ data: { id: 1, name: 'kanto', locations: [] } });
      expect((await pokemonRepository.getRegionById(1)).name).toBe('kanto');
    });
  });

  describe('Configuration', () => {
    it('should expose parsed, in-range settings', () => {
      expect(Number.isInteger(config.port)).toBe(true);
      expect(config.port).toBeGreaterThanOrEqual(1);
      expect(config.port).toBeLessThanOrEqual(65535);
      expect(config.pagination.defaultLimit).toBeGreaterThanOrEqual(1);
      expect(config.pagination.defaultLimit).toBeLessThanOrEqual(100);
      expect(Number.isInteger(config.pagination.maxSearchLimit)).toBe(true);
    });
  });
});
