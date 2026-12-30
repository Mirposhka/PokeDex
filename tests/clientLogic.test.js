import fs from 'fs';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(join(__dirname, '../public/js/gameMath.js'), 'utf8');
const sandbox = {};
vm.runInNewContext(source, sandbox);
const PokeMath = sandbox.PokeMath;

describe('Client gameMath formulas', () => {
  describe('catchChance', () => {
    it('scales with capture rate and ball multiplier, clamped below 0.97', () => {
      const low = PokeMath.catchChance(3, 1);
      const high = PokeMath.catchChance(255, 1);
      const ultra = PokeMath.catchChance(255, 2);

      expect(low).toBeGreaterThan(0);
      expect(high).toBeGreaterThan(low);
      expect(ultra).toBe(0.97);
    });
  });

  describe('cumulativeShinyOdds', () => {
    it('computes binomial cumulative probability cleanly', () => {
      expect(PokeMath.cumulativeShinyOdds(0, 4096)).toBe(0);
      // At n = odds, 1 - (1 - 1/n)^n approaches 1 - 1/e (~63.2%)
      expect(PokeMath.cumulativeShinyOdds(4096, 4096)).toBeCloseTo(63.21, 1);
      expect(PokeMath.cumulativeShinyOdds(683, 683)).toBeCloseTo(63.24, 1);
    });
  });

  describe('calcHP, calcStat, and calcDamageRange', () => {
    it('calculates Lv.50 stats and Gen-standard damage ranges', () => {
      expect(PokeMath.calcHP(78, 50)).toBe(153);
      expect(PokeMath.calcStat(109, 50)).toBe(129);

      const range = PokeMath.calcDamageRange({
        level: 50,
        power: 90,
        attack: 129,
        defense: 120,
        stab: 1.5,
        effectiveness: 2,
        crit: 1
      });
      expect(range.min).toBeGreaterThan(0);
      expect(range.max).toBeGreaterThanOrEqual(range.min);

      expect(
        PokeMath.calcDamageRange({
          level: 50,
          power: 90,
          attack: 100,
          defense: 100,
          effectiveness: 0
        })
      ).toEqual({ min: 0, max: 0 });
    });

    it('calculates full IV/EV/Nature stats including Shedinja 1 HP and renders SVG radar', () => {
      // Lv.100 Garchomp Attack (base 130), 31 IV, 252 EV, Jolly (1.0) = 359; Adamant (1.1) = 394
      expect(PokeMath.calcStatFull(130, { level: 100, iv: 31, ev: 252, natureMult: 1 })).toBe(359);
      expect(PokeMath.calcStatFull(130, { level: 100, iv: 31, ev: 252, natureMult: 1.1 })).toBe(
        394
      );
      // Shedinja base HP 1 always stays 1
      expect(PokeMath.calcStatFull(1, { level: 100, iv: 31, ev: 252, isHP: true })).toBe(1);

      const svg = PokeMath.statRadarSVG([
        {
          color: '#cc0022',
          stats: [
            { name: 'HP', value: 108 },
            { name: 'Attack', value: 130 },
            { name: 'Defense', value: 95 },
            { name: 'Sp. Atk', value: 80 },
            { name: 'Sp. Def', value: 85 },
            { name: 'Speed', value: 102 }
          ]
        }
      ]);
      expect(svg).toContain('<svg class="radar-svg"');
      expect(svg).toContain('class="radar-poly"');
    });
  });

  describe('comparePokedleGuess and hashDate', () => {
    const target = {
      types: ['fire', 'flying'],
      generation: 'Generation I',
      color: 'red',
      height: 1.7,
      weight: 90.5,
      stats: [{ value: 100 }, { value: 100 }]
    };

    it('detects exact matches, swapped types, and higher/lower directions', () => {
      const exact = PokeMath.comparePokedleGuess(target, target);
      expect(exact.emojiRow).toBe('🟩🟩🟩🟩🟩🟩🟩');

      const partial = PokeMath.comparePokedleGuess(
        {
          types: ['flying', 'water'],
          generation: 'Generation III',
          color: 'blue',
          height: 0.5,
          weight: 200,
          stats: [{ value: 50 }]
        },
        target
      );
      expect(partial.type1).toBe('partial');
      expect(partial.type2).toBe('miss');
      expect(partial.gen).toBe('down');
      expect(partial.height).toBe('up');
      expect(partial.weight).toBe('down');
      expect(partial.bst).toBe('up');
      expect(partial.emojiRow).toBe('🟨⬜⬜⬜⬜⬜⬜');
    });

    it('hashes identical dates deterministically', () => {
      expect(PokeMath.hashDate('pokedle-2026-12-27')).toBe(PokeMath.hashDate('pokedle-2026-12-27'));
      expect(PokeMath.hashDate('pokedle-2026-12-27')).not.toBe(
        PokeMath.hashDate('pokedle-2026-12-28')
      );
    });
  });

  describe('calcBallOdds and checkBreeding', () => {
    it('computes 10 Pokeball catch probabilities including Quick/Master/Sleep boosts', () => {
      const turn1 = PokeMath.calcBallOdds({
        captureRate: 45,
        hpPct: 100,
        statusMult: 1,
        turn: 1
      });
      expect(turn1).toHaveLength(10);
      const quick = turn1.find((b) => b.id === 'quick');
      const poke = turn1.find((b) => b.id === 'poke');
      const master = turn1.find((b) => b.id === 'master');
      expect(quick.pct).toBeGreaterThan(poke.pct);
      expect(master.pct).toBe(100);

      const asleep = PokeMath.calcBallOdds({
        captureRate: 45,
        hpPct: 1,
        statusMult: 2.5,
        turn: 10
      });
      expect(asleep.find((b) => b.id === 'ultra').pct).toBeGreaterThan(poke.pct);
    });

    it('checks breeding compatibility for shared egg groups, Ditto, and Undiscovered', () => {
      const pikachu = {
        name: 'pikachu',
        displayName: 'Pikachu',
        eggGroups: [{ name: 'ground' }, { name: 'fairy' }],
        genderRatio: '50% Male / 50% Female',
        hatchSteps: 2805
      };
      const eevee = {
        name: 'eevee',
        displayName: 'Eevee',
        eggGroups: [{ name: 'ground' }],
        genderRatio: '87.5% Male / 12.5% Female',
        hatchSteps: 9180
      };
      const ditto = {
        name: 'ditto',
        displayName: 'Ditto',
        eggGroups: [{ name: 'ditto' }],
        genderRatio: 'Genderless'
      };
      const mewtwo = {
        name: 'mewtwo',
        displayName: 'Mewtwo',
        eggGroups: [{ name: 'no-eggs' }],
        genderRatio: 'Genderless'
      };

      const pair = PokeMath.checkBreeding(pikachu, eevee);
      expect(pair.compatible).toBe(true);
      expect(pair.sharedGroups).toEqual(['ground']);
      expect(pair.flameBodySteps).toBe(Math.ceil(pair.hatchSteps / 2));

      expect(PokeMath.checkBreeding(pikachu, ditto).compatible).toBe(true);
      expect(PokeMath.checkBreeding(ditto, ditto).compatible).toBe(false);
      expect(PokeMath.checkBreeding(mewtwo, ditto).compatible).toBe(false);
    });
  });

  describe('Showdown parser/exporter and calcEffectiveSpeed', () => {
    it('exports and parses Showdown team pastes cleanly', () => {
      const exported = PokeMath.exportShowdownSet({
        displayName: 'Garchomp',
        ability: 'Rough Skin',
        level: 50,
        nature: 'Jolly',
        evs: { Attack: 252, Speed: 252 },
        moves: ['Earthquake', 'Dragon Claw']
      });
      expect(exported).toContain('Garchomp');
      expect(exported).toContain('EVs: 252 Atk / 252 Spe');
      expect(exported).toContain('Jolly Nature');

      const parsed = PokeMath.parseShowdown(
        'Chompy (Garchomp) (M) @ Rocky Helmet\nAbility: Rough Skin\nLevel: 50\nJolly Nature\n- Earthquake\n\nPikachu @ Light Ball\n- Thunderbolt'
      );
      expect(parsed).toHaveLength(2);
      expect(parsed[0]).toMatchObject({
        slug: 'garchomp',
        item: 'Rocky Helmet',
        ability: 'Rough Skin',
        nature: 'Jolly',
        moves: ['Earthquake']
      });
      expect(parsed[1].slug).toBe('pikachu');
    });

    it('computes effective speed with stages, Scarf, Tailwind, and Paralysis', () => {
      const base = PokeMath.calcEffectiveSpeed(102, {
        level: 50,
        iv: 31,
        ev: 252,
        natureMult: 1.1
      });
      expect(base).toBe(169);
      expect(
        PokeMath.calcEffectiveSpeed(102, {
          level: 50,
          iv: 31,
          ev: 252,
          natureMult: 1.1,
          scarf: true
        })
      ).toBe(Math.floor(169 * 1.5));
      expect(
        PokeMath.calcEffectiveSpeed(102, {
          level: 50,
          iv: 31,
          ev: 252,
          natureMult: 1.1,
          tailwind: true,
          paralyzed: true
        })
      ).toBe(169);
    });

    it('validates 3x3 Pokemon Grid rules accurately', () => {
      const charizard = {
        types: ['fire', 'flying'],
        generation: 'Generation I',
        color: 'red',
        stats: [{ value: 534 }]
      };
      expect(PokeMath.matchesGridRule(charizard, { kind: 'type', value: 'fire' })).toBe(true);
      expect(PokeMath.matchesGridRule(charizard, { kind: 'gen', value: 1 })).toBe(true);
      expect(PokeMath.matchesGridRule(charizard, { kind: 'dualtype', value: true })).toBe(true);
      expect(PokeMath.matchesGridRule(charizard, { kind: 'monotype', value: true })).toBe(false);
      expect(PokeMath.matchesGridRule(charizard, { kind: 'bstMin', value: 500 })).toBe(true);
    });

    it('computes canonical Lv.100 EXP totals and renders SVG EXP curves', () => {
      expect(PokeMath.expForLevel('fast', 100)).toBe(800000);
      expect(PokeMath.expForLevel('medium', 100)).toBe(1000000);
      expect(PokeMath.expForLevel('medium-slow', 100)).toBe(1059860);
      expect(PokeMath.expForLevel('slow', 100)).toBe(1250000);
      expect(PokeMath.expForLevel('slow-then-very-fast', 100)).toBe(600000);
      expect(PokeMath.expForLevel('fast-then-very-slow', 100)).toBe(1640000);

      const svg = PokeMath.expCurveSVG('slow');
      expect(svg).toContain('<svg class="exp-svg"');
      expect(svg).toContain('<polyline');
    });
  });
});
