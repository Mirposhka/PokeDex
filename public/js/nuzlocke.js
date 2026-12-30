// Multi-Run Nuzlocke Tracker with canonical 8-gym level caps per region,
// backwards-compatible with single-run `pokedex:nuzlocke` storage.
(function () {
  'use strict';

  const root = document.getElementById('nuzlocke-root');
  if (!root) {
    return;
  }

  const NUZ_KEY = 'pokedex:nuzlocke';
  const LEVEL_CAPS = {
    Kanto: [14, 21, 24, 29, 43, 43, 47, 50],
    Johto: [13, 17, 19, 25, 31, 35, 34, 41],
    Hoenn: [15, 19, 24, 29, 31, 33, 42, 46],
    Sinnoh: [14, 22, 30, 30, 36, 39, 42, 49],
    Unova: [14, 20, 23, 27, 31, 35, 39, 43],
    Kalos: [12, 25, 32, 34, 37, 42, 48, 59],
    Alola: [12, 20, 22, 24, 29, 33, 42, 55],
    Galar: [20, 24, 27, 36, 38, 42, 46, 48],
    Paldea: [15, 17, 24, 30, 36, 42, 45, 48]
  };
  const STATUS_OPTIONS = [
    { value: 'party', label: 'Party' },
    { value: 'boxed', label: 'Boxed' },
    { value: 'fainted', label: 'Fainted' },
    { value: 'missed', label: 'Missed' }
  ];

  const runSelect = document.getElementById('nuz-run-select');
  const newRunBtn = document.getElementById('nuz-new-run');
  const regionSelect = document.getElementById('nuz-region');
  const badgesEl = document.getElementById('nuz-badges');
  const kpisEl = document.getElementById('nuz-kpis');
  const form = document.getElementById('nuz-form');
  const routeInput = document.getElementById('nuz-route');
  const pokeInput = document.getElementById('nuz-poke');
  const nickInput = document.getElementById('nuz-nick');
  const statusSelect = document.getElementById('nuz-status');
  const msgEl = document.getElementById('nuz-msg');
  const listEl = document.getElementById('nuz-list');
  const resetBtn = document.getElementById('nuz-reset');
  const tabs = [...document.querySelectorAll('.nuz-tab')];

  const makeRun = (name = 'Run 1', region = 'Kanto') => ({
    id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    region,
    badges: Array(8).fill(false),
    encounters: []
  });

  let filter = 'all';
  let store = { activeId: '', runs: [makeRun('Run 1', 'Kanto')] };
  store.activeId = store.runs[0].id;

  try {
    const saved = JSON.parse(localStorage.getItem(NUZ_KEY));
    if (saved && Array.isArray(saved.runs) && saved.runs.length) {
      store = saved;
    } else if (saved && typeof saved === 'object' && Array.isArray(saved.encounters)) {
      // Auto-migrate legacy single-run shape
      const migrated = makeRun(`${saved.region || 'Kanto'} Run`, saved.region || 'Kanto');
      migrated.badges =
        Array.isArray(saved.badges) && saved.badges.length === 8
          ? saved.badges.map(Boolean)
          : Array(8).fill(false);
      migrated.encounters = saved.encounters;
      store = { activeId: migrated.id, runs: [migrated] };
    }
  } catch {
    // start fresh
  }

  const activeRun = () => store.runs.find((r) => r.id === store.activeId) || store.runs[0];
  const save = () => {
    try {
      localStorage.setItem(NUZ_KEY, JSON.stringify(store));
    } catch {
      // session-only
    }
  };
  const slugify = (s) =>
    s
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  const showMsg = (text, isOk = false) => {
    msgEl.textContent = text;
    msgEl.classList.toggle('is-ok', isOk);
    msgEl.hidden = !text;
  };

  function render() {
    const run = activeRun();
    store.activeId = run.id;
    const caps = LEVEL_CAPS[run.region] || LEVEL_CAPS.Kanto;

    runSelect.replaceChildren(
      ...store.runs.map((r) => {
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = `${r.name} (${r.region})`;
        opt.selected = r.id === run.id;
        return opt;
      })
    );
    regionSelect.value = run.region;

    badgesEl.replaceChildren(
      ...run.badges.map((earned, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `nuz-badge nuz-badge-cap mono${earned ? ' is-earned' : ''}`;
        btn.innerHTML = `<span>G${idx + 1}</span><small>Lv.${caps[idx]}</small>`;
        btn.title = `Gym ${idx + 1} · Level Cap ${caps[idx]}`;
        btn.setAttribute('aria-pressed', String(earned));
        btn.addEventListener('click', () => {
          run.badges[idx] = !run.badges[idx];
          save();
          render();
        });
        return btn;
      })
    );

    const countBy = (st) => run.encounters.filter((e) => e.status === st).length;
    const nextIdx = run.badges.findIndex((b) => !b);
    const nextCap = nextIdx === -1 ? 'Champion!' : `Lv.${caps[nextIdx]} (G${nextIdx + 1})`;

    kpisEl.innerHTML =
      `<div class="info-item"><span class="info-label">Next Cap</span><span class="info-value mono">${nextCap}</span></div>` +
      `<div class="info-item"><span class="info-label">Party</span><span class="info-value mono">${countBy('party')}/6</span></div>` +
      `<div class="info-item"><span class="info-label">Boxed</span><span class="info-value mono">${countBy('boxed')}</span></div>` +
      `<div class="info-item"><span class="info-label">Graveyard</span><span class="info-value mono">${countBy('fainted')}</span></div>` +
      `<div class="info-item"><span class="info-label">Missed</span><span class="info-value mono">${countBy('missed')}</span></div>`;

    const visible =
      filter === 'all' ? run.encounters : run.encounters.filter((e) => e.status === filter);

    if (!visible.length) {
      listEl.innerHTML = `<p class="lab-empty">No ${filter === 'all' ? '' : `${filter} `}encounters logged in ${run.name}.</p>`;
      return;
    }

    listEl.replaceChildren(
      ...visible.map((enc) => {
        const row = document.createElement('div');
        row.className = `nuz-row is-${enc.status}`;

        const img = document.createElement('img');
        img.src = enc.sprite || '/pokeball-logo.svg';
        img.alt = enc.displayName;
        img.width = 48;
        img.height = 48;

        const info = document.createElement('div');
        info.className = 'nuz-info';
        const title = document.createElement('strong');
        title.textContent = enc.nickname ? `${enc.nickname} (${enc.displayName})` : enc.displayName;
        const route = document.createElement('span');
        route.className = 'mono nuz-route-tag';
        route.textContent = enc.route;
        info.append(title, route);

        const sel = document.createElement('select');
        sel.className = 'flavor-select';
        sel.setAttribute('aria-label', `Status for ${enc.displayName}`);
        STATUS_OPTIONS.forEach((opt) => {
          const o = document.createElement('option');
          o.value = opt.value;
          o.textContent = opt.label;
          o.selected = opt.value === enc.status;
          sel.append(o);
        });
        sel.addEventListener('change', () => {
          enc.status = sel.value;
          save();
          render();
        });

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'slot-remove';
        del.textContent = '×';
        del.setAttribute('aria-label', `Delete ${enc.route} encounter`);
        del.addEventListener('click', () => {
          run.encounters = run.encounters.filter((x) => x.id !== enc.id);
          save();
          render();
        });

        row.append(img, info, sel, del);
        return row;
      })
    );
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const run = activeRun();
    const route = routeInput.value.trim();
    const rawPoke = pokeInput.value.trim();
    const slug = slugify(rawPoke);
    if (!route || !slug) {
      return;
    }
    showMsg('');
    let displayName = rawPoke;
    let sprite = '';
    try {
      const res = await fetch(`/api/pokemon/${encodeURIComponent(slug)}`, {
        headers: { Accept: 'application/json' }
      });
      if (res.ok) {
        const body = await res.json();
        if (body.success && body.data) {
          displayName = body.data.displayName;
          sprite = body.data.sprite || body.data.image || '';
        }
      }
    } catch {
      // offline fallback
    }

    run.encounters = [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        route,
        name: slug,
        displayName,
        nickname: nickInput.value.trim(),
        status: statusSelect.value,
        sprite
      },
      ...run.encounters
    ];
    routeInput.value = '';
    pokeInput.value = '';
    nickInput.value = '';
    save();
    render();
    showMsg(`Logged ${displayName} on ${route}.`, true);
    routeInput.focus();
  });

  runSelect.addEventListener('change', () => {
    store.activeId = runSelect.value;
    save();
    render();
  });

  newRunBtn.addEventListener('click', () => {
    const label = window.prompt('Name your new Nuzlocke run:', `Run ${store.runs.length + 1}`);
    if (!label || !label.trim()) {
      return;
    }
    const created = makeRun(label.trim(), regionSelect.value);
    store.runs.push(created);
    store.activeId = created.id;
    save();
    render();
    showMsg(`Started ${created.name}.`, true);
  });

  regionSelect.addEventListener('change', () => {
    activeRun().region = regionSelect.value;
    save();
    render();
  });

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      filter = tab.dataset.filter;
      tabs.forEach((t) => {
        const on = t === tab;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', String(on));
      });
      render();
    });
  });

  resetBtn.addEventListener('click', () => {
    const run = activeRun();
    if (store.runs.length > 1) {
      if (!window.confirm(`Delete "${run.name}"?`)) {
        return;
      }
      store.runs = store.runs.filter((r) => r.id !== run.id);
      store.activeId = store.runs[0].id;
    } else {
      if (!window.confirm(`Reset "${run.name}" (badges + encounters)?`)) {
        return;
      }
      run.badges = Array(8).fill(false);
      run.encounters = [];
    }
    save();
    render();
    showMsg('Updated Nuzlocke runs.');
  });

  render();
})();
