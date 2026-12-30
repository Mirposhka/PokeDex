// Pure game formulas shared across Safari, Shiny Hunt, Pokedle, Damage Calc, and Battle.
// Exposed on globalThis.PokeMath so both browser scripts and Node tests run the exact same code.
(function (root) {
  'use strict';

  const GEN_NUM = {
    'generation i': 1,
    'generation ii': 2,
    'generation iii': 3,
    'generation iv': 4,
    'generation v': 5,
    'generation vi': 6,
    'generation vii': 7,
    'generation viii': 8,
    'generation ix': 9
  };
  const parseGen = (label) => GEN_NUM[String(label || '').toLowerCase()] || 0;

  const catchChance = (rate, ballMult = 1) => {
    const base = Math.max(15, Math.min(255, Number(rate) || 45));
    return Math.min(0.97, Math.pow(base / 255, 0.55) * 0.72 * ballMult);
  };

  const cumulativeShinyOdds = (count, denom) => {
    const n = Math.max(0, Number(count) || 0);
    const d = Math.max(1, Number(denom) || 4096);
    return (1 - Math.pow(1 - 1 / d, n)) * 100;
  };

  const calcHP = (base, level) => Math.floor(((2 * base + 31) * level) / 100) + level + 10;

  const calcStat = (base, level) => Math.floor(((2 * base + 31) * level) / 100) + 5;

  const calcStatFull = (
    base,
    { level = 50, iv = 31, ev = 0, isHP = false, natureMult = 1 } = {}
  ) => {
    const lv = Math.max(1, Math.min(100, Math.floor(Number(level) || 50)));
    const ivN = Math.max(0, Math.min(31, Math.floor(Number(iv) || 0)));
    const evN = Math.max(0, Math.min(252, Math.floor(Number(ev) || 0)));
    const core = Math.floor(((2 * base + ivN + Math.floor(evN / 4)) * lv) / 100);
    if (isHP) {
      return base === 1 ? 1 : core + lv + 10;
    }
    return Math.floor((core + 5) * (Number(natureMult) || 1));
  };

  const statRadarSVG = (series) => {
    if (!Array.isArray(series) || !series.length) {
      return '';
    }
    const labels = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe'];
    const keys = ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];
    const cx = 130;
    const cy = 122;
    const radius = 84;
    const allVals = series.flatMap((s) =>
      keys.map((k) => Number(s.stats?.find((x) => x.name === k)?.value || 0))
    );
    const scaleMax = Math.max(160, ...allVals);

    const point = (idx, r) => {
      const angle = (Math.PI * 2 * idx) / 6 - Math.PI / 2;
      return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
    };

    const rings = [0.33, 0.66, 1]
      .map((f) => {
        const pts = labels.map((_, i) =>
          point(i, radius * f)
            .map((n) => n.toFixed(1))
            .join(',')
        );
        return `<polygon class="radar-ring" points="${pts.join(' ')}"/>`;
      })
      .join('');

    const axes = labels
      .map((lbl, i) => {
        const [x, y] = point(i, radius);
        const [lx, ly] = point(i, radius + 19);
        return (
          `<line class="radar-axis" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>` +
          `<text class="radar-label" x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="middle">${lbl}</text>`
        );
      })
      .join('');

    const polys = series
      .map((s) => {
        const pts = keys.map((k, i) => {
          const v = Number(s.stats?.find((x) => x.name === k)?.value || 0);
          return point(i, (Math.min(v, scaleMax) / scaleMax) * radius);
        });
        const str = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
        const dots = pts
          .map(
            ([x, y]) =>
              `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="${s.color || '#cc0022'}"/>`
          )
          .join('');
        return `<polygon class="radar-poly" points="${str}" fill="${s.color || '#cc0022'}" stroke="${s.color || '#cc0022'}"/>${dots}`;
      })
      .join('');

    return `<svg class="radar-svg" viewBox="0 0 260 244" role="img" aria-label="Base stat radar chart">${rings}${axes}${polys}</svg>`;
  };

  const calcDamageRange = ({
    level = 50,
    power,
    attack,
    defense,
    stab = 1,
    effectiveness = 1,
    crit = 1
  }) => {
    if (!power || effectiveness === 0) {
      return { min: 0, max: 0 };
    }
    const base = Math.floor(
      Math.floor((Math.floor((2 * level) / 5 + 2) * power * attack) / Math.max(1, defense)) / 50 + 2
    );
    const mod = stab * effectiveness * crit;
    return {
      min: Math.max(1, Math.floor(Math.floor(base * 0.85) * mod)),
      max: Math.max(1, Math.floor(base * mod))
    };
  };

  const hashDate = (str) => {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  const bst = (p) => (p.stats || []).reduce((sum, s) => sum + Number(s.value || 0), 0);

  const dir = (a, b) => (a === b ? 'exact' : a < b ? 'up' : 'down');

  const comparePokedleGuess = (guess, target) => {
    const t1 = guess.types?.[0] || 'none';
    const t2 = guess.types?.[1] || 'none';
    const tt1 = target.types?.[0] || 'none';
    const tt2 = target.types?.[1] || 'none';

    const type1 = t1 === tt1 ? 'exact' : t1 === tt2 ? 'partial' : 'miss';
    const type2 = t2 === tt2 ? 'exact' : t2 !== 'none' && t2 === tt1 ? 'partial' : 'miss';
    const color = guess.color === target.color ? 'exact' : 'miss';
    const gNum = parseGen(guess.generation);
    const tgNum = parseGen(target.generation);
    const gen =
      gNum && tgNum ? dir(gNum, tgNum) : guess.generation === target.generation ? 'exact' : 'miss';
    const height = dir(Number(guess.height), Number(target.height));
    const weight = dir(Number(guess.weight), Number(target.weight));
    const total = dir(bst(guess), bst(target));

    const toEmoji = (s) => (s === 'exact' ? '🟩' : s === 'partial' ? '🟨' : '⬜');
    const emojiRow = [type1, type2, gen, color, height, weight, total].map(toEmoji).join('');

    return { type1, type2, gen, color, height, weight, bst: total, gNum, emojiRow };
  };

  const calcBallOdds = ({
    captureRate = 45,
    hpPct = 100,
    statusMult = 1,
    turn = 1,
    darkOrCave = false,
    types = [],
    alreadyCaught = false,
    inWater = false
  } = {}) => {
    const rate = Math.max(3, Math.min(255, Number(captureRate) || 45));
    const hpRatio = Math.max(0.01, Math.min(1, Number(hpPct) / 100));
    const hpFactor = (3 - 2 * hpRatio) / 3;
    const t = Math.max(1, Math.floor(Number(turn) || 1));
    const isNet = types.includes('water') || types.includes('bug');

    const probFor = (mult) => {
      const a = hpFactor * rate * mult * (Number(statusMult) || 1);
      if (a >= 255) {
        return 100;
      }
      const b = 65536 / Math.pow(255 / Math.max(1, a), 0.1875);
      const p = Math.pow(Math.min(1, b / 65536), 4);
      return Math.round(p * 1000) / 10;
    };

    const balls = [
      { id: 'poke', name: 'Poke Ball', mult: 1, note: 'Standard 1×' },
      { id: 'great', name: 'Great Ball', mult: 1.5, note: '1.5×' },
      { id: 'ultra', name: 'Ultra Ball', mult: 2, note: '2×' },
      {
        id: 'quick',
        name: 'Quick Ball',
        mult: t === 1 ? 5 : 1,
        note: t === 1 ? 'Turn 1: 5×' : 'Turn 2+: 1×'
      },
      {
        id: 'dusk',
        name: 'Dusk Ball',
        mult: darkOrCave ? 3 : 1,
        note: darkOrCave ? 'Cave/Night: 3×' : 'Daylight: 1×'
      },
      {
        id: 'timer',
        name: 'Timer Ball',
        mult: Math.min(4, 1 + (t - 1) * 0.3),
        note: `Turn ${t}: ${Math.min(4, 1 + (t - 1) * 0.3).toFixed(1)}×`
      },
      {
        id: 'net',
        name: 'Net Ball',
        mult: isNet ? 3.5 : 1,
        note: isNet ? 'Water/Bug: 3.5×' : 'Other: 1×'
      },
      {
        id: 'repeat',
        name: 'Repeat Ball',
        mult: alreadyCaught ? 3.5 : 1,
        note: alreadyCaught ? 'Owned: 3.5×' : 'New: 1×'
      },
      {
        id: 'dive',
        name: 'Dive Ball',
        mult: inWater ? 3.5 : 1,
        note: inWater ? 'Water: 3.5×' : 'Land: 1×'
      },
      { id: 'master', name: 'Master Ball', mult: 255, note: 'Guaranteed' }
    ];

    return balls.map((b) => ({
      ...b,
      pct: b.id === 'master' ? 100 : probFor(b.mult)
    }));
  };

  const checkBreeding = (a, b) => {
    const groupsA = (a.eggGroups || []).map((g) => g.name);
    const groupsB = (b.eggGroups || []).map((g) => g.name);
    const isDittoA = a.name === 'ditto' || groupsA.includes('ditto');
    const isDittoB = b.name === 'ditto' || groupsB.includes('ditto');
    const noEggA = !groupsA.length || groupsA.includes('no-eggs');
    const noEggB = !groupsB.length || groupsB.includes('no-eggs');

    if (noEggA || noEggB) {
      return {
        compatible: false,
        reason: 'Pokemon in the Undiscovered (No Eggs) group cannot breed.',
        sharedGroups: []
      };
    }
    if (isDittoA && isDittoB) {
      return {
        compatible: false,
        reason: 'Two Ditto cannot breed with each other.',
        sharedGroups: []
      };
    }
    if (isDittoA || isDittoB) {
      const parent = isDittoA ? b : a;
      const steps = parent.hatchSteps || 5100;
      return {
        compatible: true,
        reason: `Ditto can breed with ${parent.displayName}.`,
        sharedGroups: ['ditto'],
        eggParent: parent.displayName,
        hatchSteps: steps,
        flameBodySteps: Math.ceil(steps / 2)
      };
    }

    const gA = a.genderRatio || '';
    const gB = b.genderRatio || '';
    if (gA === 'Genderless' || gB === 'Genderless') {
      return {
        compatible: false,
        reason: 'Genderless Pokemon can only breed with Ditto.',
        sharedGroups: []
      };
    }
    if (
      (gA === '100% Male' && gB === '100% Male') ||
      (gA === '100% Female' && gB === '100% Female')
    ) {
      return {
        compatible: false,
        reason: `Both parents are ${gA} — pair with Ditto or opposite gender.`,
        sharedGroups: []
      };
    }

    const shared = groupsA.filter((g) => groupsB.includes(g));
    if (!shared.length) {
      return {
        compatible: false,
        reason: 'No shared egg groups.',
        sharedGroups: []
      };
    }
    const mother = gA === '100% Female' ? a : gB === '100% Female' ? b : b;
    const steps = mother.hatchSteps || a.hatchSteps || 5100;
    return {
      compatible: true,
      reason: `Compatible via shared egg group: ${shared.join(', ')}.`,
      sharedGroups: shared,
      eggParent:
        gA === '100% Female'
          ? a.displayName
          : gB === '100% Female'
            ? b.displayName
            : 'Female parent species',
      hatchSteps: steps,
      flameBodySteps: Math.ceil(steps / 2)
    };
  };

  const STAT_SHORT = {
    HP: 'HP',
    Attack: 'Atk',
    Defense: 'Def',
    'Sp. Atk': 'SpA',
    'Sp. Def': 'SpD',
    Speed: 'Spe'
  };

  const exportShowdownSet = ({
    displayName,
    ability = '',
    level = 50,
    nature = '',
    evs = {},
    ivs = {},
    moves = []
  }) => {
    const lines = [displayName];
    if (ability) {
      lines.push(`Ability: ${ability}`);
    }
    if (level && level !== 100) {
      lines.push(`Level: ${level}`);
    }
    const evParts = Object.entries(evs)
      .filter(([, v]) => Number(v) > 0)
      .map(([k, v]) => `${v} ${STAT_SHORT[k] || k}`);
    if (evParts.length) {
      lines.push(`EVs: ${evParts.join(' / ')}`);
    }
    if (nature) {
      lines.push(`${nature} Nature`);
    }
    const ivParts = Object.entries(ivs)
      .filter(([, v]) => v !== '' && Number(v) < 31)
      .map(([k, v]) => `${v} ${STAT_SHORT[k] || k}`);
    if (ivParts.length) {
      lines.push(`IVs: ${ivParts.join(' / ')}`);
    }
    moves.slice(0, 4).forEach((m) => {
      const name = typeof m === 'string' ? m : m?.name;
      if (name) {
        lines.push(`- ${name}`);
      }
    });
    return lines.join('\n');
  };

  const parseShowdown = (text) => {
    const blocks = String(text || '')
      .trim()
      .split(/\r?\n\s*\r?\n/)
      .filter(Boolean);
    return blocks
      .map((block) => {
        const lines = block
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (!lines.length) {
          return null;
        }
        // Header: "Nickname (Species) (M) @ Item" or "Species @ Item"
        const [left, itemPart] = lines[0].split('@');
        let head = left.replace(/\s*\([MF]\)\s*$/i, '').trim();
        const parenMatch = head.match(/\(([^()]+)\)\s*$/);
        if (parenMatch) {
          head = parenMatch[1].trim();
        }
        const slug = head
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        if (!slug) {
          return null;
        }
        const entry = {
          species: head,
          slug,
          item: itemPart ? itemPart.trim() : '',
          ability: '',
          level: 50,
          nature: '',
          moves: []
        };
        for (const line of lines.slice(1)) {
          if (/^Ability:/i.test(line)) {
            entry.ability = line.replace(/^Ability:\s*/i, '').trim();
          } else if (/^Level:/i.test(line)) {
            entry.level = Math.max(1, Math.min(100, Number(line.replace(/^Level:\s*/i, '')) || 50));
          } else if (/Nature$/i.test(line)) {
            entry.nature = line.replace(/\s*Nature$/i, '').trim();
          } else if (line.startsWith('-')) {
            const mv = line.replace(/^-\s*/, '').trim();
            if (mv && entry.moves.length < 4) {
              entry.moves.push(mv);
            }
          }
        }
        return entry;
      })
      .filter(Boolean);
  };

  const calcEffectiveSpeed = (
    baseSpeed,
    {
      level = 50,
      iv = 31,
      ev = 0,
      natureMult = 1,
      stage = 0,
      scarf = false,
      tailwind = false,
      paralyzed = false
    } = {}
  ) => {
    const raw = calcStatFull(baseSpeed, { level, iv, ev, isHP: false, natureMult });
    const s = Math.max(-6, Math.min(6, Math.floor(Number(stage) || 0)));
    const stageMult = s >= 0 ? (2 + s) / 2 : 2 / (2 - s);
    let speed = Math.floor(raw * stageMult);
    if (scarf) {
      speed = Math.floor(speed * 1.5);
    }
    if (tailwind) {
      speed = Math.floor(speed * 2);
    }
    if (paralyzed) {
      speed = Math.floor(speed * 0.5);
    }
    return Math.max(1, speed);
  };

  const matchesGridRule = (pokemon, rule) => {
    if (!pokemon || !rule) {
      return false;
    }
    const types = pokemon.types || [];
    if (rule.kind === 'type') {
      return types.includes(rule.value);
    }
    if (rule.kind === 'gen') {
      return parseGen(pokemon.generation) === rule.value;
    }
    if (rule.kind === 'color') {
      return pokemon.color === rule.value;
    }
    if (rule.kind === 'monotype') {
      return types.length === 1;
    }
    if (rule.kind === 'dualtype') {
      return types.length >= 2;
    }
    if (rule.kind === 'bstMin') {
      return bst(pokemon) >= rule.value;
    }
    if (rule.kind === 'noEvo') {
      return (pokemon.evolutionChain || []).length <= 1;
    }
    return false;
  };

  const GROWTH_RATES = [
    { id: 'slow-then-very-fast', label: 'Erratic', lv100: 600000, color: '#16a34a' },
    { id: 'fast', label: 'Fast', lv100: 800000, color: '#2563eb' },
    { id: 'medium', label: 'Medium Fast', lv100: 1000000, color: '#7c3aed' },
    { id: 'medium-slow', label: 'Medium Slow', lv100: 1059860, color: '#d97706' },
    { id: 'slow', label: 'Slow', lv100: 1250000, color: '#dc2626' },
    { id: 'fast-then-very-slow', label: 'Fluctuating', lv100: 1640000, color: '#db2777' }
  ];

  const expForLevel = (rateId, level) => {
    const n = Math.max(1, Math.min(100, Math.floor(Number(level) || 1)));
    if (n <= 1) {
      return 0;
    }
    if (rateId === 'fast') {
      return Math.floor((4 * n * n * n) / 5);
    }
    if (rateId === 'medium') {
      return n * n * n;
    }
    if (rateId === 'medium-slow') {
      return Math.max(0, Math.floor(1.2 * n * n * n - 15 * n * n + 100 * n - 140));
    }
    if (rateId === 'slow') {
      return Math.floor((5 * n * n * n) / 4);
    }
    if (rateId === 'slow-then-very-fast') {
      if (n < 50) {
        return Math.floor((n * n * n * (100 - n)) / 50);
      }
      if (n < 68) {
        return Math.floor((n * n * n * (150 - n)) / 100);
      }
      if (n < 98) {
        return Math.floor((n * n * n * Math.floor((1911 - 10 * n) / 3)) / 500);
      }
      return Math.floor((n * n * n * (160 - n)) / 100);
    }
    // fast-then-very-slow (Fluctuating)
    if (n < 15) {
      return Math.floor((n * n * n * (Math.floor((n + 1) / 3) + 24)) / 50);
    }
    if (n < 36) {
      return Math.floor((n * n * n * (n + 14)) / 50);
    }
    return Math.floor((n * n * n * (Math.floor(n / 2) + 32)) / 50);
  };

  const expCurveSVG = (activeRate = 'medium') => {
    const w = 640;
    const h = 280;
    const padL = 62;
    const padR = 16;
    const padT = 16;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxExp = 1640000;

    const toX = (lv) => padL + ((lv - 1) / 99) * plotW;
    const toY = (exp) => padT + plotH - (exp / maxExp) * plotH;

    const grid = [0, 400000, 800000, 1200000, 1600000]
      .map((v) => {
        const y = toY(v).toFixed(1);
        return (
          `<line class="radar-axis" x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}"/>` +
          `<text class="radar-label" x="${padL - 8}" y="${Number(y) + 4}" text-anchor="end">${(v / 1000).toFixed(0)}k</text>`
        );
      })
      .join('');

    const xTicks = [1, 25, 50, 75, 100]
      .map(
        (lv) =>
          `<text class="radar-label" x="${toX(lv).toFixed(1)}" y="${h - 10}" text-anchor="middle">Lv.${lv}</text>`
      )
      .join('');

    const paths = GROWTH_RATES.map((rate) => {
      const pts = [];
      for (let lv = 1; lv <= 100; lv += 3) {
        pts.push(`${toX(lv).toFixed(1)},${toY(expForLevel(rate.id, lv)).toFixed(1)}`);
      }
      pts.push(`${toX(100).toFixed(1)},${toY(expForLevel(rate.id, 100)).toFixed(1)}`);
      const active = rate.id === activeRate;
      return `<polyline fill="none" stroke="${rate.color}" stroke-width="${active ? 3.5 : 1.7}" opacity="${active ? 1 : 0.45}" points="${pts.join(' ')}"/>`;
    }).join('');

    return `<svg class="exp-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Pokemon growth rate EXP curves from level 1 to 100">${grid}${xTicks}${paths}</svg>`;
  };

  root.PokeMath = {
    GEN_NUM,
    GROWTH_RATES,
    catchChance,
    cumulativeShinyOdds,
    calcHP,
    calcStat,
    calcStatFull,
    calcEffectiveSpeed,
    expForLevel,
    expCurveSVG,
    statRadarSVG,
    calcDamageRange,
    calcBallOdds,
    checkBreeding,
    exportShowdownSet,
    parseShowdown,
    matchesGridRule,
    hashDate,
    bst,
    comparePokedleGuess
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
