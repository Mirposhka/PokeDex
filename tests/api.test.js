import { jest } from '@jest/globals';
import request from 'supertest';

// Mock the pokemon service
const mockPokemonService = {
  getAllPokemon: jest.fn(),
  getTeamAnalysis: jest.fn(),
  getPokemonDetails: jest.fn(),
  searchPokemon: jest.fn(),
  getPokemonTypes: jest.fn(),
  getTypeChart: jest.fn(),
  getGenerations: jest.fn(),
  getPokemonByGeneration: jest.fn(),
  getAbilityDetails: jest.fn(),
  getMoveDetails: jest.fn(),
  getColorGroup: jest.fn(),
  getHabitatGroup: jest.fn(),
  getEggGroup: jest.fn(),
  getItemDetails: jest.fn(),
  getMovesPage: jest.fn(),
  getItemsPage: jest.fn(),
  getAbilitiesPage: jest.fn(),
  getBerriesPage: jest.fn(),
  getRegionLocations: jest.fn(),
  getLocationEncounters: jest.fn(),
  getSpeciesCount: jest.fn(),
  getPokemonNames: jest.fn(),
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

  describe('GET /api/pokemon/team-analysis', () => {
    it('should return analysis for a valid team', async () => {
      const analysis = { members: [], typeSpread: [], weaknesses: [], resistances: [] };
      mockPokemonService.getTeamAnalysis.mockResolvedValue(analysis);

      const response = await request(app).get('/api/pokemon/team-analysis?names=pikachu,squirtle');

      expect(response.status).toBe(200);
      expect(response.body.data).toEqual(analysis);
      expect(mockPokemonService.getTeamAnalysis).toHaveBeenCalledWith(['pikachu', 'squirtle']);
    });

    it.each([
      '/api/pokemon/team-analysis',
      '/api/pokemon/team-analysis?names=a,b,c,d,e,f,g',
      '/api/pokemon/team-analysis?names=pikachu,pikachu',
      '/api/pokemon/team-analysis?names=not-a-pokemon!'
    ])('should reject invalid team input: %s', async (url) => {
      const response = await request(app).get(url);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(mockPokemonService.getTeamAnalysis).not.toHaveBeenCalled();
    });

    it('should return 404 if a team member does not exist', async () => {
      mockPokemonService.getTeamAnalysis.mockResolvedValue(null);

      const response = await request(app).get('/api/pokemon/team-analysis?names=missing');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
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
      expect(mockPokemonService.searchPokemon).toHaveBeenCalledWith('pika', 1, 12);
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
      expect(mockPokemonService.searchPokemon).toHaveBeenCalledWith('', 1, 12);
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
      expect(mockPokemonService.searchPokemon).toHaveBeenCalledWith('', 1, 12);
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
      expect(mockPokemonService.getPokemonByType).toHaveBeenCalledWith('water', 2, 12);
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
      expect(mockPokemonService.getAllPokemon).toHaveBeenCalledWith(1, 12);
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
      expect(response.text).toContain('limit=12');
      expect(response.text).toContain('aria-current="page"');
      expect(response.text).toContain('card-quick-actions');
      expect(response.text).toContain('sort-select');
      expect(response.text).toContain('caught-filter-btn');
      expect(response.text).toContain('dex-toast');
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
      expect(response.text).toContain('pokemon-notes-section');
      expect(response.text).toContain('stat-mode-tabs');
      expect(response.text).toContain('/natures?mon=pikachu');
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

  describe('GET /api/type-chart', () => {
    it('should return the type matchup matrix', async () => {
      const chart = {
        types: [{ name: 'fire', displayName: 'Fire' }],
        matrix: { fire: { fire: 0.5 } }
      };
      mockPokemonService.getTypeChart.mockResolvedValue(chart);

      const response = await request(app).get('/api/type-chart');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ success: true, data: chart });
    });
  });

  describe('GET /quiz', () => {
    it('should render the quiz page', async () => {
      const response = await request(app).get('/quiz');

      expect(response.status).toBe(200);
      expect(response.type).toBe('text/html');
      expect(response.text).toContain('quiz-root');
    });
  });

  describe('GET /types', () => {
    it('should return 404 for unknown generation', async () => {
      mockPokemonService.getPokemonByGeneration.mockResolvedValue(null);
      mockPokemonService.getPokemonTypes.mockResolvedValue([]);
      mockPokemonService.getGenerations.mockResolvedValue([]);

      const response = await request(app).get('/gen/99');

      expect(response.status).toBe(404);
      expect(response.type).toBe('text/html');
    });

    it('should render the interactive Type Lab page', async () => {
      mockPokemonService.getTypeChart.mockResolvedValue({
        types: [
          { name: 'fire', displayName: 'Fire' },
          { name: 'grass', displayName: 'Grass' }
        ],
        matrix: {
          fire: { fire: 0.5, grass: 2 },
          grass: { fire: 0.5, grass: 0.5 }
        }
      });

      const response = await request(app).get('/types');

      expect(response.status).toBe(200);
      expect(response.type).toBe('text/html');
      expect(response.text).toContain('type-lab');
      expect(response.text).toContain('type-chart-data');
    });
  });

  describe('GET /api/generations', () => {
    it('should return generations list', async () => {
      const gens = [{ id: 1, name: 'generation-i', region: 'Kanto', displayName: 'Gen 1 · Kanto' }];
      mockPokemonService.getGenerations.mockResolvedValue(gens);

      const response = await request(app).get('/api/generations');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ success: true, data: gens });
    });

    it('should return paginated Pokemon for a generation and reject invalid id', async () => {
      const payload = {
        pokemon: [{ id: 1, name: 'bulbasaur', displayName: 'Bulbasaur', types: ['grass'] }],
        generation: { id: 1, name: 'generation-i', region: 'Kanto' },
        totalCount: 151,
        currentPage: 1,
        totalPages: 13,
        hasNextPage: true,
        hasPrevPage: false,
        limit: 12
      };
      mockPokemonService.getPokemonByGeneration.mockResolvedValue(payload);

      const ok = await request(app).get('/api/generations/1');
      expect(ok.status).toBe(200);
      expect(ok.body.data.generation.region).toBe('Kanto');

      const bad = await request(app).get('/api/generations/abc');
      expect(bad.status).toBe(404);
      expect(bad.body.success).toBe(false);
    });
  });

  describe('New interactive view routes', () => {
    it.each([
      ['/safari', 'safari-root'],
      ['/duel', 'duel-root'],
      ['/size', 'size-root'],
      ['/team', 'team-root'],
      ['/trainer', 'trainer-root'],
      ['/pokedle', 'pokedle-root'],
      ['/hunt', 'hunt-root'],
      ['/calc', 'calc-root'],
      ['/battle', 'battle-root'],
      ['/natures', 'natures-root'],
      ['/nuzlocke', 'nuzlocke-root'],
      ['/catch', 'catch-root'],
      ['/breed', 'breed-root'],
      ['/tierlist', 'tier-root'],
      ['/packs', 'packs-root'],
      ['/speed', 'speed-root'],
      ['/grid', 'grid-root'],
      ['/cries', 'cries-root'],
      ['/starter', 'starter-root'],
      ['/exp', 'exp-root']
    ])('should render %s', async (route, marker) => {
      const response = await request(app).get(route);

      expect(response.status).toBe(200);
      expect(response.type).toBe('text/html');
      expect(response.text).toContain(marker);
      if (route === '/battle') {
        expect(response.text).toContain('foe-hp-trail');
        expect(response.text).toContain('you-hp-trail');
        expect(response.text).toContain('battle-fx');
        expect(response.text).toContain('battle-item');
        expect(response.text).toContain('foe-status');
      }
    });

    it('should render /gen/1 using the index template', async () => {
      mockPokemonService.getPokemonByGeneration.mockResolvedValue({
        pokemon: [{ id: 1, name: 'bulbasaur', displayName: 'Bulbasaur', types: ['grass'] }],
        generation: { id: 1, name: 'generation-i', region: 'Kanto' },
        totalCount: 151,
        currentPage: 1,
        totalPages: 13,
        hasNextPage: true,
        hasPrevPage: false
      });
      mockPokemonService.getPokemonTypes.mockResolvedValue([
        { name: 'grass', displayName: 'Grass' }
      ]);
      mockPokemonService.getGenerations.mockResolvedValue([{ id: 1, region: 'Kanto' }]);

      const response = await request(app).get('/gen/1');

      expect(response.status).toBe(200);
      expect(response.text).toContain('Kanto (Gen 1)');
      expect(response.text).toContain('/gen/1?page=2&amp;limit=12');
    });

    it('should render ability and move lookup pages and APIs', async () => {
      const ability = {
        kind: 'ability',
        name: 'static',
        displayName: 'Static',
        shortEffect: 'May paralyze on contact.',
        effect: 'May paralyze on contact.',
        generation: 'Generation III',
        meta: [],
        pokemon: [{ name: 'pikachu', displayName: 'Pikachu', note: '' }]
      };
      mockPokemonService.getAbilityDetails.mockResolvedValue(ability);
      mockPokemonService.getMoveDetails.mockResolvedValue(null);

      const abView = await request(app).get('/ability/static');
      expect(abView.status).toBe(200);
      expect(abView.text).toContain('Static');

      const abApi = await request(app).get('/api/ability/static');
      expect(abApi.status).toBe(200);
      expect(abApi.body.data.name).toBe('static');

      const mvMiss = await request(app).get('/api/move/nope');
      expect(mvMiss.status).toBe(404);
      expect(mvMiss.body.success).toBe(false);
    });

    it('should render color and habitat lookup pages and APIs', async () => {
      const group = {
        kind: 'color',
        name: 'yellow',
        displayName: 'Yellow',
        shortEffect: 'Yellow Pokemon.',
        effect: '',
        generation: null,
        meta: [],
        pokemon: [{ name: 'pikachu', displayName: 'Pikachu', note: '' }]
      };
      mockPokemonService.getColorGroup.mockResolvedValue(group);
      mockPokemonService.getHabitatGroup.mockResolvedValue(null);

      const cView = await request(app).get('/color/yellow');
      expect(cView.status).toBe(200);
      expect(cView.text).toContain('Yellow');

      const cApi = await request(app).get('/api/color/yellow');
      expect(cApi.status).toBe(200);
      expect(cApi.body.data.kind).toBe('color');

      const hMiss = await request(app).get('/api/habitat/nope');
      expect(hMiss.status).toBe(404);
      expect(hMiss.body.success).toBe(false);

      mockPokemonService.getEggGroup.mockResolvedValue({
        ...group,
        kind: 'egg-group',
        name: 'fairy',
        displayName: 'Fairy'
      });
      const eggView = await request(app).get('/egg/fairy');
      expect(eggView.status).toBe(200);
      expect(eggView.text).toContain('jump-palette');

      const eggApi = await request(app).get('/api/egg/fairy');
      expect(eggApi.status).toBe(200);
      expect(eggApi.body.data.kind).toBe('egg-group');
    });

    it('should serve species count, pokemon names, validate slugs, and set static cache headers', async () => {
      mockPokemonService.getSpeciesCount.mockResolvedValue({ count: 1025 });
      mockPokemonService.getPokemonNames.mockResolvedValue(['bulbasaur', 'pikachu']);

      const countRes = await request(app).get('/api/species-count');
      expect(countRes.status).toBe(200);
      expect(countRes.body).toEqual({ success: true, data: { count: 1025 } });

      const namesRes = await request(app).get('/api/pokemon/names');
      expect(namesRes.status).toBe(200);
      expect(namesRes.body).toEqual({ success: true, data: ['bulbasaur', 'pikachu'] });

      const badApi = await request(app).get('/api/move/bad!slug');
      expect(badApi.status).toBe(400);
      expect(badApi.body.success).toBe(false);

      const badView = await request(app).get('/ability/bad!slug');
      expect(badView.status).toBe(400);

      const cssRes = await request(app).get('/css/style.css');
      expect(cssRes.status).toBe(200);
      expect(cssRes.headers['cache-control']).toContain('max-age=86400');

      const swRes = await request(app).get('/sw.js');
      expect(swRes.status).toBe(200);
      expect(swRes.headers['cache-control']).toBe('no-cache');
      expect(swRes.text).toContain('pokedex-media-v2');
      expect(swRes.text).toContain('pokedex-data-v2');

      mockPokemonService.getItemDetails.mockResolvedValue({
        kind: 'item',
        name: 'fire-stone',
        displayName: 'Fire Stone',
        image: 'fire-stone.png',
        shortEffect: 'Evolves Fire Pokemon.',
        effect: 'Evolves Fire Pokemon.',
        generation: null,
        meta: [{ label: 'Cost', value: '3000 ₽' }],
        pokemon: []
      });
      const itemView = await request(app).get('/item/fire-stone');
      expect(itemView.status).toBe(200);
      expect(itemView.text).toContain('Fire Stone');

      const itemApi = await request(app).get('/api/item/fire-stone');
      expect(itemApi.status).toBe(200);
      expect(itemApi.body.data.kind).toBe('item');

      mockPokemonService.getMovesPage.mockResolvedValue({
        moves: [
          {
            name: 'thunderbolt',
            displayName: 'Thunderbolt',
            type: 'electric',
            damageClass: 'Special',
            power: 90,
            accuracy: '100%',
            pp: 15,
            shortEffect: 'May paralyze.'
          }
        ],
        totalCount: 1,
        currentPage: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
        limit: 18
      });
      const movesView = await request(app).get('/moves?q=thunder');
      expect(movesView.status).toBe(200);
      expect(movesView.text).toContain('Thunderbolt');

      const movesApi = await request(app).get('/api/moves?q=thunder');
      expect(movesApi.status).toBe(200);
      expect(movesApi.body.data.moves[0].name).toBe('thunderbolt');

      const dirMock = {
        entries: [
          {
            name: 'cheri',
            displayName: 'Cheri Berry',
            href: '/item/cheri-berry',
            image: null,
            badges: ['Growth 3h'],
            summary: 'Spicy 10'
          }
        ],
        totalCount: 1,
        currentPage: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
        limit: 18
      };
      mockPokemonService.getItemsPage.mockResolvedValue(dirMock);
      mockPokemonService.getAbilitiesPage.mockResolvedValue(dirMock);
      mockPokemonService.getBerriesPage.mockResolvedValue(dirMock);
      expect((await request(app).get('/items')).status).toBe(200);
      expect((await request(app).get('/abilities')).status).toBe(200);
      expect((await request(app).get('/berries')).status).toBe(200);
      expect((await request(app).get('/api/berries')).body.data.entries).toHaveLength(1);

      mockPokemonService.getRegionLocations.mockResolvedValue({
        id: 1,
        name: 'kanto',
        displayName: 'Kanto',
        locations: [{ name: 'viridian-forest', displayName: 'Viridian Forest' }]
      });
      mockPokemonService.getLocationEncounters.mockResolvedValue({
        name: 'viridian-forest',
        displayName: 'Viridian Forest',
        region: 'Kanto',
        areasCount: 1,
        pokemon: [{ name: 'pikachu', displayName: 'Pikachu', games: ['Red'] }]
      });
      const locView = await request(app).get('/locations?region=1');
      expect(locView.status).toBe(200);
      expect(locView.text).toContain('Viridian Forest');

      const locApi = await request(app).get('/api/location/viridian-forest');
      expect(locApi.status).toBe(200);
      expect(locApi.body.data.pokemon[0].name).toBe('pikachu');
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
      expect(mockPokemonService.searchPokemon).toHaveBeenCalledWith('', 1, 12);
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
      expect(mockPokemonService.searchPokemon).toHaveBeenCalledWith('', 1, 12);

      const padded = await request(app).get('/search?q=%20pikachu%20');
      expect(padded.status).toBe(200);
      expect(mockPokemonService.searchPokemon).toHaveBeenCalledWith('pikachu', 1, 12);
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
      expect(response.text).toContain('/search?q=pika&amp;page=2&amp;limit=12');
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
