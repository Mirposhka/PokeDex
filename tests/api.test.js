import { jest } from '@jest/globals';
import request from 'supertest';

// Mock the pokemon service
const mockPokemonService = {
  getAllPokemon: jest.fn(),
  getPokemonDetails: jest.fn(),
  searchPokemon: jest.fn(),
  getPokemonTypes: jest.fn(),
  getPokemonByType: jest.fn()
};

jest.unstable_mockModule('../src/services/pokemonService.js', () => mockPokemonService);

// Import app after mocking
const { default: app } = await import('../src/app.js');

beforeAll(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterAll(() => {
  jest.restoreAllMocks();
});

describe('Pokemon API Endpoints', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/pokemon', () => {
    it('should return pokemon list with pagination', async () => {
      const mockData = {
        pokemon: [
          { id: 1, name: 'bulbasaur', displayName: 'Bulbasaur', types: ['grass', 'poison'] }
        ],
        totalCount: 1000,
        currentPage: 1,
        totalPages: 50,
        hasNextPage: true,
        hasPrevPage: false
      };
      mockPokemonService.getAllPokemon.mockResolvedValue(mockData);

      const response = await request(app).get('/api/pokemon');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.pokemon).toHaveLength(1);
      expect(response.body.data.currentPage).toBe(1);
    });

    it('should accept page and limit query params', async () => {
      const mockData = {
        pokemon: [],
        totalCount: 1000,
        currentPage: 2,
        totalPages: 100,
        hasNextPage: true,
        hasPrevPage: true
      };
      mockPokemonService.getAllPokemon.mockResolvedValue(mockData);

      const response = await request(app).get('/api/pokemon?page=2&limit=10');

      expect(response.status).toBe(200);
      expect(mockPokemonService.getAllPokemon).toHaveBeenCalledWith(2, 10);
    });

    it('should return 500 on service error', async () => {
      mockPokemonService.getAllPokemon.mockRejectedValue(new Error('Service error'));

      const response = await request(app).get('/api/pokemon');

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBeDefined();
      expect(response.body.error).not.toContain('Service error');
    });

    it('should return 503 without leaking upstream details', async () => {
      const upstreamError = new Error('connect ECONNREFUSED secret-host');
      upstreamError.status = 503;
      mockPokemonService.getAllPokemon.mockRejectedValue(upstreamError);

      const response = await request(app).get('/api/pokemon');

      expect(response.status).toBe(503);
      expect(response.body.success).toBe(false);
      expect(response.body.error).not.toContain('secret-host');
    });
  });

  describe('GET /api/pokemon/:nameOrId', () => {
    it('should return pokemon details by name', async () => {
      const mockPokemon = {
        id: 25,
        name: 'pikachu',
        displayName: 'Pikachu',
        types: ['electric'],
        stats: []
      };
      mockPokemonService.getPokemonDetails.mockResolvedValue(mockPokemon);

      const response = await request(app).get('/api/pokemon/pikachu');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe('pikachu');
    });

    it('should return pokemon details by id', async () => {
      const mockPokemon = {
        id: 25,
        name: 'pikachu',
        displayName: 'Pikachu',
        types: ['electric']
      };
      mockPokemonService.getPokemonDetails.mockResolvedValue(mockPokemon);

      const response = await request(app).get('/api/pokemon/25');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(25);
    });

    it('should return 404 for non-existent pokemon', async () => {
      mockPokemonService.getPokemonDetails.mockResolvedValue(null);

      const response = await request(app).get('/api/pokemon/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it('should return 500 on service error', async () => {
      mockPokemonService.getPokemonDetails.mockRejectedValue(new Error('Service error'));

      const response = await request(app).get('/api/pokemon/pikachu');

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/pokemon/search', () => {
    it('should search pokemon by query', async () => {
      const mockData = {
        pokemon: [{ id: 25, name: 'pikachu', displayName: 'Pikachu', types: ['electric'] }],
        totalCount: 1
      };
      mockPokemonService.searchPokemon.mockResolvedValue(mockData);

      const response = await request(app).get('/api/pokemon/search?q=pika');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.pokemon).toHaveLength(1);
      expect(mockPokemonService.searchPokemon).toHaveBeenCalledWith('pika', 1, 20);
    });

    it('should trim the query and pass pagination to the service', async () => {
      mockPokemonService.searchPokemon.mockResolvedValue({ pokemon: [], totalCount: 0 });

      const response = await request(app).get('/api/pokemon/search?q=%20pika%20&page=2&limit=5');

      expect(response.status).toBe(200);
      expect(mockPokemonService.searchPokemon).toHaveBeenCalledWith('pika', 2, 5);
    });

    it('should treat non-string queries as empty', async () => {
      mockPokemonService.searchPokemon.mockResolvedValue({ pokemon: [], totalCount: 0 });

      const response = await request(app).get('/api/pokemon/search?q[]=pika');

      expect(response.status).toBe(200);
      expect(mockPokemonService.searchPokemon).toHaveBeenCalledWith('', 1, 20);
    });

    it('should return empty results for no matches', async () => {
      mockPokemonService.searchPokemon.mockResolvedValue({
        pokemon: [],
        totalCount: 0
      });

      const response = await request(app).get('/api/pokemon/search?q=xyz123');

      expect(response.status).toBe(200);
      expect(response.body.data.pokemon).toHaveLength(0);
    });

    it('should handle missing query parameter', async () => {
      mockPokemonService.searchPokemon.mockResolvedValue({
        pokemon: [],
        totalCount: 0
      });

      const response = await request(app).get('/api/pokemon/search');

      expect(response.status).toBe(200);
      expect(mockPokemonService.searchPokemon).toHaveBeenCalledWith('', 1, 20);
    });
  });

  describe('GET /api/types', () => {
    it('should return all pokemon types', async () => {
      const mockTypes = [
        { name: 'fire', displayName: 'Fire' },
        { name: 'water', displayName: 'Water' },
        { name: 'grass', displayName: 'Grass' }
      ];
      mockPokemonService.getPokemonTypes.mockResolvedValue(mockTypes);

      const response = await request(app).get('/api/types');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(3);
    });

    it('should return 500 on service error', async () => {
      mockPokemonService.getPokemonTypes.mockRejectedValue(new Error('Service error'));

      const response = await request(app).get('/api/types');

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/types/:type', () => {
    it('should return pokemon by type', async () => {
      const mockData = {
        pokemon: [{ id: 4, name: 'charmander', displayName: 'Charmander', types: ['fire'] }],
        type: 'fire',
        totalCount: 100,
        currentPage: 1,
        totalPages: 5
      };
      mockPokemonService.getPokemonByType.mockResolvedValue(mockData);

      const response = await request(app).get('/api/types/fire');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.type).toBe('fire');
    });

    it('should accept page parameter', async () => {
      const mockData = {
        pokemon: [],
        type: 'water',
        totalCount: 100,
        currentPage: 2,
        totalPages: 5
      };
      mockPokemonService.getPokemonByType.mockResolvedValue(mockData);

      const response = await request(app).get('/api/types/water?page=2');

      expect(response.status).toBe(200);
      expect(mockPokemonService.getPokemonByType).toHaveBeenCalledWith('water', 2, 20);
    });

    it('should normalise the type and accept a limit parameter', async () => {
      mockPokemonService.getPokemonByType.mockResolvedValue({
        pokemon: [],
        type: 'fire',
        totalCount: 0,
        currentPage: 1,
        totalPages: 0
      });

      const response = await request(app).get('/api/types/FIRE?limit=5');

      expect(response.status).toBe(200);
      expect(mockPokemonService.getPokemonByType).toHaveBeenCalledWith('fire', 1, 5);
    });

    it('should return 404 for non-existent type', async () => {
      mockPokemonService.getPokemonByType.mockResolvedValue(null);

      const response = await request(app).get('/api/types/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('Input validation', () => {
    it.each([
      '/api/pokemon?page=-1',
      '/api/pokemon?page=abc',
      '/api/pokemon?page=1.5',
      '/api/pokemon?limit=0',
      '/api/pokemon?limit=101',
      '/api/pokemon?limit=100000',
      '/api/types/fire?limit=500',
      '/api/pokemon/search?q=pika&page=-2'
    ])('should return 400 JSON for %s', async (url) => {
      const response = await request(app).get(url);

      expect(response.status).toBe(400);
      expect(response.type).toBe('application/json');
      expect(response.body.success).toBe(false);
      expect(
        mockPokemonService.getAllPokemon.mock.calls.length +
          mockPokemonService.getPokemonByType.mock.calls.length +
          mockPokemonService.searchPokemon.mock.calls.length
      ).toBe(0);
    });

    it('should default empty page and limit params', async () => {
      mockPokemonService.getAllPokemon.mockResolvedValue({ pokemon: [], totalCount: 0 });

      const response = await request(app).get('/api/pokemon?page=&limit=');

      expect(response.status).toBe(200);
      expect(mockPokemonService.getAllPokemon).toHaveBeenCalledWith(1, 20);
    });
  });
});

describe('View Endpoints', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /', () => {
    it('should render home page with pokemon list', async () => {
      mockPokemonService.getAllPokemon.mockResolvedValue({
        pokemon: [{ id: 1, name: 'bulbasaur', displayName: 'Bulbasaur', types: ['grass'] }],
        totalCount: 1000,
        currentPage: 1,
        totalPages: 50,
        hasNextPage: true,
        hasPrevPage: false
      });
      mockPokemonService.getPokemonTypes.mockResolvedValue([{ name: 'fire', displayName: 'Fire' }]);

      const response = await request(app).get('/');

      expect(response.status).toBe(200);
      expect(response.type).toBe('text/html');
      expect(response.text).toContain('limit=20');
      expect(response.text).toContain('aria-current="page"');
    });

    it('should return 400 for invalid pagination', async () => {
      const response = await request(app).get('/?page=-1&limit=2');

      expect(response.status).toBe(400);
      expect(response.type).toBe('text/html');
      expect(mockPokemonService.getAllPokemon).not.toHaveBeenCalled();
    });
  });

  describe('GET /pokemon/:nameOrId', () => {
    it('should render pokemon detail page', async () => {
      mockPokemonService.getPokemonDetails.mockResolvedValue({
        id: 25,
        name: 'pikachu',
        displayName: 'Pikachu',
        types: ['electric'],
        stats: [],
        abilities: [],
        description: 'Test',
        genus: 'Mouse Pokemon'
      });

      const response = await request(app).get('/pokemon/pikachu');

      expect(response.status).toBe(200);
      expect(response.type).toBe('text/html');
    });

    it('should render error page for non-existent pokemon', async () => {
      mockPokemonService.getPokemonDetails.mockResolvedValue(null);

      const response = await request(app).get('/pokemon/nonexistent');

      expect(response.status).toBe(404);
      expect(response.type).toBe('text/html');
    });

    it('should keep a safe back target and reject external ones', async () => {
      mockPokemonService.getPokemonDetails.mockResolvedValue({
        id: 25,
        name: 'pikachu',
        displayName: 'Pikachu',
        types: ['electric'],
        stats: [],
        abilities: [],
        description: 'Test',
        genus: 'Mouse Pokemon'
      });

      const safe = await request(app).get('/pokemon/pikachu?back=%2Ftype%2Ffire%3Fpage%3D2');
      expect(safe.status).toBe(200);
      expect(safe.text).toContain('href="/type/fire?page=2"');

      const unsafe = await request(app).get('/pokemon/pikachu?back=%2F%2Fevil.example');
      expect(unsafe.status).toBe(200);
      expect(unsafe.text).not.toContain('evil.example');
      expect(unsafe.text).toContain('href="/"');
    });
  });

  describe('GET /search', () => {
    it('should render search results', async () => {
      mockPokemonService.searchPokemon.mockResolvedValue({
        pokemon: [{ id: 25, name: 'pikachu', displayName: 'Pikachu', types: ['electric'] }],
        totalCount: 1
      });
      mockPokemonService.getPokemonTypes.mockResolvedValue([]);

      const response = await request(app).get('/search?q=pika');

      expect(response.status).toBe(200);
      expect(response.type).toBe('text/html');
      expect(response.text).toContain('1 result');
    });

    it('should distinguish an empty search from no results', async () => {
      mockPokemonService.searchPokemon.mockResolvedValue({
        pokemon: [],
        totalCount: 0,
        currentPage: 1,
        totalPages: 0,
        hasNextPage: false,
        hasPrevPage: false
      });
      mockPokemonService.getPokemonTypes.mockResolvedValue([]);

      const response = await request(app).get('/search?q=');

      expect(response.status).toBe(200);
      expect(response.text).toContain('Enter a Pokemon name or ID to search.');
      expect(mockPokemonService.searchPokemon).toHaveBeenCalledWith('', 1, 20);
    });

    it('should handle non-string queries and padded queries', async () => {
      mockPokemonService.searchPokemon.mockResolvedValue({
        pokemon: [],
        totalCount: 0,
        currentPage: 1,
        totalPages: 0,
        hasNextPage: false,
        hasPrevPage: false
      });
      mockPokemonService.getPokemonTypes.mockResolvedValue([]);

      const arrayQuery = await request(app).get('/search?q[]=pika');
      expect(arrayQuery.status).toBe(200);
      expect(mockPokemonService.searchPokemon).toHaveBeenCalledWith('', 1, 20);

      const padded = await request(app).get('/search?q=%20pikachu%20');
      expect(padded.status).toBe(200);
      expect(mockPokemonService.searchPokemon).toHaveBeenCalledWith('pikachu', 1, 20);
    });

    it('should paginate search results in the view', async () => {
      mockPokemonService.searchPokemon.mockResolvedValue({
        pokemon: [{ id: 25, name: 'pikachu', displayName: 'Pikachu', types: ['electric'] }],
        totalCount: 30,
        currentPage: 1,
        totalPages: 2,
        hasNextPage: true,
        hasPrevPage: false
      });
      mockPokemonService.getPokemonTypes.mockResolvedValue([]);

      const response = await request(app).get('/search?q=pika');

      expect(response.status).toBe(200);
      expect(response.text).toContain('/search?q=pika&amp;page=2&amp;limit=20');
      expect(response.text).toContain('Page 1 of 2');
    });
  });

  describe('GET /type/:type', () => {
    it('should render pokemon filtered by type', async () => {
      mockPokemonService.getPokemonByType.mockResolvedValue({
        pokemon: [{ id: 4, name: 'charmander', displayName: 'Charmander', types: ['fire'] }],
        type: 'fire',
        totalCount: 100,
        currentPage: 1,
        totalPages: 5,
        hasNextPage: true,
        hasPrevPage: false
      });
      mockPokemonService.getPokemonTypes.mockResolvedValue([{ name: 'fire', displayName: 'Fire' }]);

      const response = await request(app).get('/type/fire');

      expect(response.status).toBe(200);
      expect(response.type).toBe('text/html');
    });

    it('should render error page for non-existent type', async () => {
      mockPokemonService.getPokemonByType.mockResolvedValue(null);
      mockPokemonService.getPokemonTypes.mockResolvedValue([]);

      const response = await request(app).get('/type/nonexistent');

      expect(response.status).toBe(404);
      expect(response.type).toBe('text/html');
    });
  });
});

describe('404 Handler', () => {
  it('should return 404 for unknown routes', async () => {
    const response = await request(app).get('/unknown-route');

    expect(response.status).toBe(404);
    expect(response.type).toBe('text/html');
  });

  it('should return JSON 404 for unknown API routes', async () => {
    const response = await request(app).get('/api/unknown');

    expect(response.status).toBe(404);
    expect(response.type).toBe('application/json');
    expect(response.body).toEqual({ success: false, error: 'API endpoint not found' });
  });
});
