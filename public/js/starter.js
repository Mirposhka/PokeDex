// Starter Personality Quiz: 6 quick questions matching across 27 canonical starters (Gen 1-9).
(function () {
  'use strict';

  const root = document.getElementById('starter-root');
  if (!root) {
    return;
  }

  const QUESTIONS = [
    {
      q: 'How do you handle a tough battle?',
      opts: [
        { label: 'All-out offense — strike first and fast', elem: 'fire', role: 'strike' },
        { label: 'Control the pace and outsmart the foe', elem: 'grass', role: 'tactic' },
        { label: 'Stay calm, tank hits, and counter', elem: 'water', role: 'tank' }
      ]
    },
    {
      q: 'Pick your ideal training spot:',
      opts: [
        { label: 'Volcanic ridge or sunlit canyon', elem: 'fire', era: 'classic' },
        { label: 'Quiet forest clearing by a trail', elem: 'grass', era: 'mid' },
        { label: 'Coastal cliffs or rain-soaked harbor', elem: 'water', era: 'modern' }
      ]
    },
    {
      q: 'Which era of Pokemon feels most like home?',
      opts: [
        { label: 'Classic (Kanto / Johto / Hoenn)', era: 'classic' },
        { label: 'Golden Middle (Sinnoh / Unova / Kalos)', era: 'mid' },
        { label: 'Modern (Alola / Galar / Paldea)', era: 'modern' }
      ]
    },
    {
      q: 'What vibe do you want in a partner?',
      opts: [
        { label: 'Fierce & bold showstopper', role: 'strike', elem: 'fire' },
        { label: 'Clever, stylish, a little mischievous', role: 'tactic', elem: 'grass' },
        { label: 'Loyal, sturdy, dependable friend', role: 'tank', elem: 'water' }
      ]
    },
    {
      q: 'A wild Legendary blocks the road. Your first move?',
      opts: [
        { label: 'Challenge it head-on immediately', role: 'strike' },
        { label: 'Study its typing and set up status', role: 'tactic' },
        { label: 'Hold the line and throw a Quick Ball', role: 'tank' }
      ]
    },
    {
      q: 'Pick a Saturday mood:',
      opts: [
        { label: 'Spontaneous road trip', elem: 'fire', era: 'modern' },
        { label: 'Cozy coffee + strategy games', elem: 'grass', era: 'classic' },
        { label: 'Long swim or chilled-out hike', elem: 'water', era: 'mid' }
      ]
    }
  ];

  // element -> era -> role -> starter slug
  const MATRIX = {
    grass: {
      classic: { strike: 'treecko', tactic: 'bulbasaur', tank: 'chikorita' },
      mid: { strike: 'snivy', tactic: 'turtwig', tank: 'chespin' },
      modern: { strike: 'sprigatito', tactic: 'rowlet', tank: 'grookey' }
    },
    fire: {
      classic: { strike: 'charmander', tactic: 'cyndaquil', tank: 'torchic' },
      mid: { strike: 'chimchar', tactic: 'fennekin', tank: 'tepig' },
      modern: { strike: 'scorbunny', tactic: 'litten', tank: 'fuecoco' }
    },
    water: {
      classic: { strike: 'totodile', tactic: 'squirtle', tank: 'mudkip' },
      mid: { strike: 'froakie', tactic: 'oshawott', tank: 'piplup' },
      modern: { strike: 'sobble', tactic: 'quaxly', tank: 'popplio' }
    }
  };

  const progressEl = document.getElementById('starter-progress');
  const qaEl = document.getElementById('starter-qa');
  const resEl = document.getElementById('starter-result');

  let step = 0;
  let scores = {
    elem: { grass: 0, fire: 0, water: 0 },
    era: { classic: 0, mid: 0, modern: 0 },
    role: { strike: 0, tactic: 0, tank: 0 }
  };

  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );

  const topKey = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1])[0][0];

  function renderQuestion() {
    qaEl.hidden = false;
    resEl.hidden = true;
    progressEl.textContent = `Question ${step + 1} / ${QUESTIONS.length}`;
    const item = QUESTIONS[step];
    qaEl.replaceChildren();
    const h = document.createElement('h2');
    h.className = 'starter-q';
    h.textContent = item.q;
    const list = document.createElement('div');
    list.className = 'starter-opts';
    item.opts.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tool-btn starter-opt-btn';
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        if (opt.elem) {
          scores.elem[opt.elem] += 1;
        }
        if (opt.era) {
          scores.era[opt.era] += 1;
        }
        if (opt.role) {
          scores.role[opt.role] += 1;
        }
        step += 1;
        if (step < QUESTIONS.length) {
          renderQuestion();
        } else {
          void showResult();
        }
      });
      list.append(btn);
    });
    qaEl.append(h, list);
  }

  async function showResult() {
    qaEl.hidden = true;
    resEl.hidden = false;
    progressEl.textContent = 'Match Found!';
    const elem = topKey(scores.elem);
    const era = topKey(scores.era);
    const role = topKey(scores.role);
    const slug = MATRIX[elem][era][role];

    resEl.innerHTML = '<p class="quick-view-loading">Calling Professor Oak…</p>';
    try {
      const res = await fetch(`/api/pokemon/${encodeURIComponent(slug)}`, {
        headers: { Accept: 'application/json' }
      });
      const body = await res.json();
      const p = body.data;
      if (p.cryUrl) {
        try {
          new Audio(p.cryUrl).play().catch(() => {});
        } catch {
          // audio blocked
        }
      }
      const radar = window.PokeMath
        ? window.PokeMath.statRadarSVG([{ stats: p.stats, color: '#cc0022' }])
        : '';
      resEl.innerHTML =
        `<div class="starter-match type-${esc(p.types[0])}">` +
        `<img src="${esc(p.image || p.sprite || '')}" alt="${esc(p.displayName)}" width="180" height="180">` +
        `<h2>Your partner is ${esc(p.displayName)}!</h2>` +
        `<p class="pokemon-genus">${esc(p.genus)} · ${esc(p.generation || '')}</p>` +
        `<p class="quick-view-desc">${esc(p.description)}</p>` +
        `<div class="stat-radar">${radar}</div>` +
        `<div class="quiz-actions">` +
        `<a href="/pokemon/${encodeURIComponent(p.name)}?back=%2Fstarter" class="page-btn">Open Pokedex Entry &rarr;</a>` +
        `<button type="button" class="tool-btn" id="starter-add-team">Add to Team</button>` +
        `<button type="button" class="tool-btn" id="starter-retry">Retake Quiz</button>` +
        `</div></div>`;

      document.getElementById('starter-add-team')?.addEventListener('click', (e) => {
        try {
          const team = JSON.parse(localStorage.getItem('pokedex:team')) || [];
          const clean = Array.isArray(team) ? team.filter((x) => typeof x === 'string') : [];
          if (!clean.includes(p.name) && clean.length < 6) {
            localStorage.setItem('pokedex:team', JSON.stringify([...clean, p.name]));
          }
          e.target.textContent = 'In Team!';
          e.target.disabled = true;
        } catch {
          // ignore
        }
      });
      document.getElementById('starter-retry')?.addEventListener('click', restart);
    } catch {
      resEl.innerHTML = `<p>Your starter is <strong>${esc(slug)}</strong>! <button type="button" class="tool-btn" id="starter-retry">Retake</button></p>`;
      document.getElementById('starter-retry')?.addEventListener('click', restart);
    }
  }

  function restart() {
    step = 0;
    scores = {
      elem: { grass: 0, fire: 0, water: 0 },
      era: { classic: 0, mid: 0, modern: 0 },
      role: { strike: 0, tactic: 0, tank: 0 }
    };
    renderQuestion();
  }

  renderQuestion();
})();
