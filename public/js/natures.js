// Nature 5x5 matrix + live IV/EV Gen-3+ stat calculator (max 510 EVs).
(function () {
  'use strict';

  const root = document.getElementById('natures-root');
  if (!root) {
    return;
  }

  const AXES = ['Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];
  const ALL_STATS = ['HP', ...AXES];
  // Rows = +10% stat, Columns = -10% stat (diagonal = neutral)
  const NATURES = [
    ['Hardy', 'Lonely', 'Adamant', 'Naughty', 'Brave'],
    ['Bold', 'Docile', 'Impish', 'Lax', 'Relaxed'],
    ['Modest', 'Mild', 'Bashful', 'Rash', 'Quiet'],
    ['Calm', 'Gentle', 'Careful', 'Quirky', 'Sassy'],
    ['Timid', 'Hasty', 'Jolly', 'Naive', 'Serious']
  ];
  const MAX_TOTAL_EV = 510;

  const tbody = document.getElementById('nature-tbody');
  const activeEl = document.getElementById('nature-active');
  const form = document.getElementById('ev-form');
  const input = document.getElementById('ev-input');
  const msgEl = document.getElementById('ev-msg');
  const metaEl = document.getElementById('ev-mon-meta');
  const levelInput = document.getElementById('ev-level');
  const remainingEl = document.getElementById('ev-remaining');
  const rowsEl = document.getElementById('ev-rows');
  const sideEl = document.getElementById('ev-side');

  let selectedNature = { name: 'Jolly', up: 'Speed', down: 'Sp. Atk' };
  let pokemon = null;
  const ivs = Object.fromEntries(ALL_STATS.map((s) => [s, 31]));
  let evs = Object.fromEntries(ALL_STATS.map((s) => [s, 0]));

  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const slugify = (s) =>
    s
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  const totalEV = () => ALL_STATS.reduce((sum, s) => sum + (evs[s] || 0), 0);
  const natureMult = (stat) => {
    if (selectedNature.up === selectedNature.down) {
      return 1;
    }
    if (stat === selectedNature.up) {
      return 1.1;
    }
    if (stat === selectedNature.down) {
      return 0.9;
    }
    return 1;
  };

  const showMsg = (text) => {
    msgEl.textContent = text;
    msgEl.hidden = !text;
  };

  function renderNatureTable() {
    tbody.replaceChildren(
      ...NATURES.map((row, rIdx) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.scope = 'row';
        th.textContent = `+${AXES[rIdx]}`;
        tr.append(th);
        row.forEach((name, cIdx) => {
          const td = document.createElement('td');
          const btn = document.createElement('button');
          const neutral = rIdx === cIdx;
          const active = selectedNature.name === name;
          btn.type = 'button';
          btn.className = `nature-cell${neutral ? ' is-neutral' : ''}${active ? ' is-active' : ''}`;
          btn.textContent = name;
          btn.setAttribute('aria-pressed', String(active));
          btn.addEventListener('click', () => {
            selectedNature = { name, up: AXES[rIdx], down: AXES[cIdx] };
            renderNatureTable();
            renderStats();
          });
          td.append(btn);
          tr.append(td);
        });
        return tr;
      })
    );
    const neutral = selectedNature.up === selectedNature.down;
    activeEl.textContent = neutral
      ? `Nature: ${selectedNature.name} (Neutral)`
      : `Nature: ${selectedNature.name} (+${selectedNature.up} / −${selectedNature.down})`;
  }

  function renderStats() {
    const left = Math.max(0, MAX_TOTAL_EV - totalEV());
    remainingEl.textContent = `EVs Left: ${left} / ${MAX_TOTAL_EV}`;
    if (!pokemon) {
      return;
    }
    const level = Math.max(1, Math.min(100, Number(levelInput.value) || 50));
    const computed = [];

    rowsEl.replaceChildren(
      ...ALL_STATS.map((stat) => {
        const base = Number(pokemon.stats?.find((s) => s.name === stat)?.value ?? 50);
        const mult = stat === 'HP' ? 1 : natureMult(stat);
        const finalVal = window.PokeMath
          ? window.PokeMath.calcStatFull(base, {
              level,
              iv: ivs[stat],
              ev: evs[stat],
              isHP: stat === 'HP',
              natureMult: mult
            })
          : base;
        computed.push({ name: stat, value: finalVal });

        const row = document.createElement('div');
        row.className = 'ev-row';
        const modTag = mult > 1 ? ' +' : mult < 1 ? ' −' : '';
        const modCls = mult > 1 ? 'is-up' : mult < 1 ? 'is-down' : '';

        row.innerHTML =
          `<span class="ev-stat-name mono ${modCls}">${esc(stat)}${modTag}</span>` +
          `<span class="ev-base mono">Base ${base}</span>` +
          `<label class="ev-ctrl"><span class="mono">IV</span><input type="number" class="ev-num mono" data-kind="iv" data-stat="${esc(stat)}" min="0" max="31" value="${ivs[stat]}"></label>` +
          `<label class="ev-ctrl ev-slider-wrap"><span class="mono">EV ${evs[stat]}</span><input type="range" class="ev-range" data-kind="ev" data-stat="${esc(stat)}" min="0" max="252" step="4" value="${evs[stat]}"></label>` +
          `<strong class="ev-final mono">${finalVal}</strong>`;
        return row;
      })
    );

    const radar = window.PokeMath
      ? window.PokeMath.statRadarSVG([{ stats: pokemon.stats, color: '#cc0022' }])
      : '';
    sideEl.innerHTML =
      `<img src="${esc(pokemon.image || pokemon.sprite || '')}" alt="${esc(pokemon.displayName)}" width="128" height="128">` +
      `<strong>${esc(pokemon.displayName)}</strong>` +
      `<span class="mono">Lv.${level} · ${esc(selectedNature.name)}</span>` +
      radar;
  }

  async function loadPokemon(query) {
    const slug = slugify(query);
    if (!slug) {
      return;
    }
    showMsg('');
    try {
      const res = await fetch(`/api/pokemon/${encodeURIComponent(slug)}`, {
        headers: { Accept: 'application/json' }
      });
      if (res.status === 404 || res.status === 400) {
        showMsg(`No Pokemon found for "${query}".`);
        return;
      }
      const body = await res.json();
      if (!body.success) {
        throw new Error(body.error);
      }
      pokemon = body.data;
      metaEl.textContent = `Showing ${pokemon.displayName} (#${String(pokemon.id).padStart(3, '0')}) — adjust Level, IVs (0–31), and EVs (max 510 total).`;
      renderStats();
    } catch {
      showMsg('Could not load that Pokemon. Try again.');
    }
  }

  rowsEl.addEventListener('input', (e) => {
    const el = e.target;
    const stat = el.dataset?.stat;
    if (!stat) {
      return;
    }
    if (el.dataset.kind === 'iv') {
      ivs[stat] = Math.max(0, Math.min(31, Number(el.value) || 0));
      renderStats();
    } else if (el.dataset.kind === 'ev') {
      const otherSum = totalEV() - (evs[stat] || 0);
      const maxAllowed = Math.min(252, MAX_TOTAL_EV - otherSum);
      evs[stat] = Math.max(0, Math.min(maxAllowed, Number(el.value) || 0));
      el.value = String(evs[stat]);
      renderStats();
    }
  });

  levelInput.addEventListener('input', renderStats);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void loadPokemon(input.value);
  });

  const applyPreset = (preset) => {
    evs = Object.fromEntries(ALL_STATS.map((s) => [s, preset[s] || 0]));
    renderStats();
  };
  document
    .getElementById('ev-preset-phys')
    ?.addEventListener('click', () => applyPreset({ Attack: 252, Speed: 252, HP: 4 }));
  document
    .getElementById('ev-preset-spec')
    ?.addEventListener('click', () => applyPreset({ 'Sp. Atk': 252, Speed: 252, HP: 4 }));
  document
    .getElementById('ev-preset-bulk')
    ?.addEventListener('click', () => applyPreset({ HP: 252, Defense: 252, 'Sp. Def': 4 }));
  document.getElementById('ev-preset-reset')?.addEventListener('click', () => applyPreset({}));
  document.getElementById('ev-copy-showdown')?.addEventListener('click', async () => {
    if (!pokemon || !window.PokeMath) {
      return;
    }
    const text = window.PokeMath.exportShowdownSet({
      displayName: pokemon.displayName,
      ability: pokemon.abilities?.[0]?.name || '',
      level: Math.max(1, Math.min(100, Number(levelInput.value) || 50)),
      nature: selectedNature.name,
      evs,
      ivs
    });
    try {
      await navigator.clipboard.writeText(text);
      msgEl.classList.add('is-ok');
      showMsg('Showdown set copied to clipboard.');
    } catch {
      msgEl.classList.remove('is-ok');
      showMsg('Could not copy to clipboard.');
    }
  });

  const qMon = new URLSearchParams(location.search).get('mon');
  if (qMon) {
    input.value = qMon;
  }
  renderNatureTable();
  void loadPokemon(input.value);
})();
