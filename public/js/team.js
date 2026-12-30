// Team Builder: 6 visual slots synced to `pokedex:team`, shareable ?names= URL,
// stat summary, shared weaknesses/resistances, and STAB offensive coverage via /api/type-chart.
(function () {
  'use strict';

  const root = document.getElementById('team-root');
  if (!root) {
    return;
  }

  const TEAM_KEY = 'pokedex:team';
  const NAMES_CACHE_KEY = 'pokedex:names:v1';
  const MAX_TEAM = 6;
  const MAX_SUGGEST = 8;

  const slotsEl = document.getElementById('team-slots');
  const form = document.getElementById('team-form');
  const input = document.getElementById('team-input');
  const inputClearBtn = document.getElementById('team-input-clear');
  const suggestEl = document.getElementById('team-suggest');
  const msgEl = document.getElementById('team-msg');
  const reportEl = document.getElementById('team-report');
  const kpisEl = document.getElementById('team-kpis');
  const breakdownEl = document.getElementById('team-breakdown');
  const shareBtn = document.getElementById('team-share');
  const randomBtn = document.getElementById('team-random');
  const clearBtn = document.getElementById('team-clear-all');

  let team = [];
  let chart = null;
  let allNames = [];
  let activeSuggestIdx = -1;
  let currentMatches = [];

  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
  const formatName = (slug) => slug.split('-').map(cap).join(' ');
  const bst = (p) => (p.stats || []).reduce((sum, s) => sum + Number(s.value || 0), 0);
  const speed = (p) => Number(p.stats?.find((s) => s.name === 'Speed')?.value ?? 0);

  const readNames = () => {
    try {
      const v = JSON.parse(localStorage.getItem(TEAM_KEY));
      return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, MAX_TEAM) : [];
    } catch {
      return [];
    }
  };

  const writeNames = (names) => {
    try {
      localStorage.setItem(TEAM_KEY, JSON.stringify(names.slice(0, MAX_TEAM)));
    } catch {
      // session-only
    }
  };

  const showMsg = (text, isError = false) => {
    msgEl.textContent = text;
    msgEl.classList.toggle('is-ok', !isError);
    msgEl.hidden = !text;
  };

  const fetchJSON = async (url) => {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (res.status === 404) {
      return null;
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const body = await res.json();
    if (!body.success) {
      throw new Error(body.error || 'Request failed');
    }
    return body.data;
  };

  function bucketHTML(title, items, cls = '') {
    if (!items.length) {
      return '';
    }
    return (
      `<div class="lab-bucket ${cls}"><h3>${esc(title)} <span class="mono">${items.length}</span></h3>` +
      `<div class="abilities-list">${items
        .map(
          ({ type, label }) =>
            `<a href="/type/${encodeURIComponent(type)}" class="type-badge type-${esc(type)}">${esc(cap(type))}${label ? ` <span class="mono">${esc(label)}</span>` : ''}</a>`
        )
        .join('')}</div></div>`
    );
  }

  function renderSlots() {
    slotsEl.replaceChildren();
    for (let i = 0; i < MAX_TEAM; i++) {
      const p = team[i];
      const slot = document.createElement('div');
      if (!p) {
        slot.className = 'team-slot is-empty';
        slot.innerHTML = `<span class="mono slot-num">0${i + 1}${i === 0 ? ' · LEAD' : i < 3 ? ' · 3v3' : ''}</span><p>+ Add Pokemon</p>`;
        slotsEl.append(slot);
        continue;
      }
      slot.className = `team-slot is-filled type-${p.types[0]}`;
      slot.draggable = true;
      slot.dataset.index = String(i);
      if (p.types[1]) {
        slot.style.setProperty('--type-bg-2', `var(--type-${p.types[1]})`);
      }
      const roleTag =
        i === 0
          ? '<span class="slot-role is-lead mono" title="3v3 Battle Lead">LEAD</span>'
          : i < 3
            ? '<span class="slot-role mono" title="Included in 3v3 Battle">3v3</span>'
            : '';
      const moveLeft =
        i > 0
          ? `<button type="button" class="slot-move" data-from="${i}" data-to="${i - 1}" title="Move left" aria-label="Move ${esc(p.displayName)} to slot ${i}">&larr;</button>`
          : '';
      const moveRight =
        i < team.length - 1
          ? `<button type="button" class="slot-move" data-from="${i}" data-to="${i + 1}" title="Move right" aria-label="Move ${esc(p.displayName)} to slot ${i + 2}">&rarr;</button>`
          : '';
      slot.innerHTML =
        `<div class="slot-top"><span class="slot-id-wrap"><span class="mono slot-num">#${String(p.id).padStart(3, '0')}</span>${roleTag}</span>` +
        `<span class="slot-actions">${moveLeft}${moveRight}<button type="button" class="slot-remove" data-name="${esc(p.name)}" aria-label="Remove ${esc(p.displayName)}">&times;</button></span></div>` +
        `<a href="/pokemon/${encodeURIComponent(p.name)}?back=%2Fteam" class="slot-link" draggable="false">` +
        `<img src="${esc(p.image || p.sprite || '')}" alt="${esc(p.displayName)}" width="110" height="110" draggable="false">` +
        `<strong>${esc(p.displayName)}</strong></a>` +
        `<div class="pokemon-types">${p.types.map((t) => `<span class="type-badge type-${esc(t)}">${esc(t)}</span>`).join('')}</div>` +
        `<div class="slot-foot mono"><span>BST ${bst(p)}</span><span>SPD ${speed(p)}</span></div>`;
      slotsEl.append(slot);
    }
  }

  function reorderTeam(fromIdx, toIdx) {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= team.length ||
      toIdx >= team.length
    ) {
      return;
    }
    const next = [...team];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    team = next;
    writeNames(team.map((p) => p.name));
    if (new URLSearchParams(location.search).has('names')) {
      history.replaceState(
        null,
        '',
        `/team?names=${encodeURIComponent(team.map((p) => p.name).join(','))}`
      );
    }
    renderSlots();
  }

  async function renderAnalysis() {
    if (!team.length) {
      reportEl.hidden = true;
      return;
    }
    reportEl.hidden = false;

    const avgBst = Math.round(team.reduce((s, p) => s + bst(p), 0) / team.length);
    const avgSpd = Math.round(team.reduce((s, p) => s + speed(p), 0) / team.length);
    const fastest = [...team].sort((a, b) => speed(b) - speed(a))[0];
    const strongest = [...team].sort((a, b) => bst(b) - bst(a))[0];

    kpisEl.innerHTML =
      `<div class="info-item"><span class="info-label">Avg BST</span><span class="info-value mono">${avgBst}</span></div>` +
      `<div class="info-item"><span class="info-label">Avg Speed</span><span class="info-value mono">${avgSpd}</span></div>` +
      `<div class="info-item"><span class="info-label">Fastest</span><span class="info-value">${esc(fastest.displayName)}</span></div>` +
      `<div class="info-item"><span class="info-label">Highest BST</span><span class="info-value">${esc(strongest.displayName)}</span></div>`;

    const names = team.map((p) => p.name);
    let defHtml = '';
    try {
      const analysis = await fetchJSON(
        `/api/pokemon/team-analysis?names=${encodeURIComponent(names.join(','))}`
      );
      if (analysis) {
        defHtml =
          bucketHTML(
            'Type Spread',
            analysis.typeSpread.map((x) => ({ type: x.type, label: `×${x.count}` }))
          ) +
          bucketHTML(
            'Shared Weaknesses',
            analysis.weaknesses.map((x) => ({ type: x.type, label: `${x.count}/${team.length}` })),
            'is-danger'
          ) +
          bucketHTML(
            'Resistances',
            analysis.resistances.map((x) => ({ type: x.type, label: `${x.count}/${team.length}` })),
            'is-good'
          );
      }
    } catch (err) {
      console.error('Team analysis failed:', err);
    }

    let covHtml = '';
    try {
      if (!chart) {
        chart = await fetchJSON('/api/type-chart');
      }
      if (chart) {
        const atkTypes = [...new Set(team.flatMap((p) => p.types))];
        const allDefs = chart.types.map((t) => t.name);
        const se = allDefs.filter(
          (def) => Math.max(...atkTypes.map((atk) => chart.matrix[atk]?.[def] ?? 1)) >= 2
        );
        const miss = allDefs.filter((def) => !se.includes(def));
        covHtml =
          bucketHTML(
            `STAB Super Effective (${Math.round((se.length / allDefs.length) * 100)}%)`,
            se.map((t) => ({ type: t })),
            'is-great'
          ) +
          bucketHTML(
            'No SE Coverage Yet',
            miss.map((t) => ({ type: t })),
            'is-warn'
          );
      }
    } catch (err) {
      console.error('Coverage load failed:', err);
    }

    breakdownEl.innerHTML = defHtml + covHtml;
  }

  function syncAll() {
    writeNames(team.map((p) => p.name));
    if (input) {
      input.placeholder =
        team.length >= MAX_TEAM
          ? 'Squad full (6/6) — remove one to swap'
          : 'Search Pokemon by name or #ID…';
    }
    renderSlots();
    void renderAnalysis();
  }

  function closeSuggest() {
    if (!suggestEl) {
      return;
    }
    suggestEl.hidden = true;
    suggestEl.replaceChildren();
    activeSuggestIdx = -1;
    currentMatches = [];
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function syncInputClear() {
    if (inputClearBtn) {
      inputClearBtn.hidden = !input.value;
    }
  }

  function highlightMatch(label, rawQuery) {
    const q = rawQuery.trim().replace(/^#/, '').replace(/-/g, ' ').toLowerCase();
    if (!q) {
      return esc(label);
    }
    const idx = label.toLowerCase().indexOf(q);
    if (idx === -1) {
      return esc(label);
    }
    return (
      esc(label.slice(0, idx)) +
      `<mark>${esc(label.slice(idx, idx + q.length))}</mark>` +
      esc(label.slice(idx + q.length))
    );
  }

  function findSuggestions(raw) {
    const q = raw.trim().toLowerCase().replace(/^#/, '');
    if (!q || !allNames.length) {
      return { items: [], total: 0 };
    }
    const qSlug = q.replace(/\s+/g, '-');
    const isNum = /^\d+$/.test(q);
    const exactId = [];
    const prefix = [];
    const contains = [];

    for (let i = 0; i < allNames.length; i++) {
      const name = allNames[i];
      const id = i + 1;
      const idStr = String(id);
      if (isNum) {
        if (idStr === q) {
          exactId.push({ name, id });
        } else if (idStr.startsWith(q)) {
          prefix.push({ name, id });
        }
        continue;
      }
      if (name.startsWith(qSlug)) {
        prefix.push({ name, id });
      } else if (name.includes(qSlug)) {
        contains.push({ name, id });
      }
    }

    const combined = [...exactId, ...prefix, ...contains];
    return { items: combined.slice(0, MAX_SUGGEST), total: combined.length };
  }

  function setActiveSuggest(nextIdx) {
    if (!suggestEl) {
      return;
    }
    const opts = [...suggestEl.querySelectorAll('.team-suggest-item:not([aria-disabled="true"])')];
    if (!opts.length) {
      activeSuggestIdx = -1;
      input.removeAttribute('aria-activedescendant');
      return;
    }
    activeSuggestIdx = ((nextIdx % opts.length) + opts.length) % opts.length;
    opts.forEach((el, idx) => {
      const active = idx === activeSuggestIdx;
      el.classList.toggle('is-active', active);
      el.setAttribute('aria-selected', String(active));
      if (active) {
        input.setAttribute('aria-activedescendant', el.id);
        el.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function renderSuggestions() {
    if (!suggestEl) {
      return;
    }
    const raw = input.value.trim();
    if (!raw) {
      closeSuggest();
      return;
    }
    const { items, total } = findSuggestions(raw);
    currentMatches = items;
    activeSuggestIdx = -1;
    input.removeAttribute('aria-activedescendant');

    if (!items.length) {
      suggestEl.innerHTML = `<div class="team-suggest-empty">No Pokemon matching "${esc(raw)}"</div>`;
      suggestEl.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      return;
    }

    const onTeam = new Set(team.map((p) => p.name));
    const rows = items
      .map((item, idx) => {
        const added = onTeam.has(item.name);
        const display = formatName(item.name);
        const sprite = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${item.id}.png`;
        return (
          `<button type="button" id="team-opt-${idx}" class="team-suggest-item${added ? ' is-added' : ''}" ` +
          `role="option" aria-selected="false" aria-disabled="${added}" data-name="${esc(item.name)}">` +
          `<img src="${sprite}" alt="" width="32" height="32" loading="lazy">` +
          `<span class="team-suggest-name">${highlightMatch(display, raw)}</span>` +
          `<span class="mono team-suggest-id">#${String(item.id).padStart(3, '0')}</span>` +
          `${added ? '<span class="team-suggest-pill">In Team</span>' : ''}` +
          `</button>`
        );
      })
      .join('');

    const footer =
      total > MAX_SUGGEST
        ? `<div class="team-suggest-foot mono">Top ${MAX_SUGGEST} of ${total} matches — keep typing to narrow</div>`
        : '';

    suggestEl.innerHTML = rows + footer;
    suggestEl.querySelectorAll('img').forEach((img) => {
      img.addEventListener('error', () => {
        img.style.visibility = 'hidden';
      });
    });
    suggestEl.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  async function loadPokemonNames() {
    try {
      const cached = JSON.parse(sessionStorage.getItem(NAMES_CACHE_KEY));
      if (Array.isArray(cached) && cached.length) {
        allNames = cached;
        return;
      }
    } catch {
      // fetch fresh
    }
    try {
      const names = await fetchJSON('/api/pokemon/names');
      if (Array.isArray(names) && names.length) {
        allNames = names;
        try {
          sessionStorage.setItem(NAMES_CACHE_KEY, JSON.stringify(names));
        } catch {
          // ignore storage quota
        }
        if (document.activeElement === input && input.value.trim()) {
          renderSuggestions();
        }
      }
    } catch {
      // direct submit still works
    }
  }

  async function addByQuery(q) {
    const slug = q.trim().replace(/^#/, '').toLowerCase().replace(/\s+/g, '-');
    if (!slug) {
      return;
    }
    if (team.length >= MAX_TEAM) {
      showMsg(`Team is full (${MAX_TEAM}/6). Remove a member first.`, true);
      closeSuggest();
      return;
    }
    showMsg('');
    try {
      const p = await fetchJSON(`/api/pokemon/${encodeURIComponent(slug)}`);
      if (!p) {
        showMsg(`No Pokemon found for "${q}".`, true);
        return;
      }
      if (team.some((x) => x.name === p.name)) {
        showMsg(`${p.displayName} is already on your team.`, true);
        return;
      }
      team = [...team, p];
      input.value = '';
      syncInputClear();
      closeSuggest();
      syncAll();
      if (team.length < MAX_TEAM) {
        input.focus();
      }
    } catch (err) {
      console.error('Failed to add team member:', err);
      showMsg('Could not load that Pokemon. Try again.', true);
    }
  }

  async function hydrateNames(names) {
    const unique = [...new Set(names.map((n) => n.trim().toLowerCase()).filter(Boolean))].slice(
      0,
      MAX_TEAM
    );
    if (!unique.length) {
      team = [];
      renderSlots();
      void renderAnalysis();
      return;
    }
    showMsg('Loading team…');
    try {
      const results = await Promise.all(
        unique.map((n) => fetchJSON(`/api/pokemon/${encodeURIComponent(n)}`))
      );
      team = results.filter(Boolean);
      showMsg('');
      syncAll();
    } catch (err) {
      console.error('Failed to load team:', err);
      showMsg('Some team members could not be loaded.', true);
    }
  }

  let dragFromIdx = -1;

  slotsEl.addEventListener('dragstart', (e) => {
    const slot = e.target.closest('.team-slot.is-filled');
    if (!slot) {
      return;
    }
    dragFromIdx = Number(slot.dataset.index);
    slot.classList.add('is-dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(dragFromIdx));
    }
  });

  slotsEl.addEventListener('dragover', (e) => {
    const target = e.target.closest('.team-slot.is-filled');
    if (!target || dragFromIdx < 0) {
      return;
    }
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
    slotsEl.querySelectorAll('.is-drop-target').forEach((el) => {
      if (el !== target) {
        el.classList.remove('is-drop-target');
      }
    });
    if (Number(target.dataset.index) !== dragFromIdx) {
      target.classList.add('is-drop-target');
    }
  });

  slotsEl.addEventListener('dragleave', (e) => {
    const target = e.target.closest('.team-slot.is-filled');
    if (target && !target.contains(e.relatedTarget)) {
      target.classList.remove('is-drop-target');
    }
  });

  slotsEl.addEventListener('drop', (e) => {
    const target = e.target.closest('.team-slot.is-filled');
    if (!target) {
      return;
    }
    e.preventDefault();
    const from =
      dragFromIdx >= 0 ? dragFromIdx : Number(e.dataTransfer?.getData('text/plain') ?? -1);
    const to = Number(target.dataset.index);
    dragFromIdx = -1;
    reorderTeam(from, to);
  });

  slotsEl.addEventListener('dragend', () => {
    dragFromIdx = -1;
    slotsEl
      .querySelectorAll('.is-dragging, .is-drop-target')
      .forEach((el) => el.classList.remove('is-dragging', 'is-drop-target'));
  });

  slotsEl.addEventListener('click', (e) => {
    const moveBtn = e.target.closest('.slot-move');
    if (moveBtn) {
      reorderTeam(Number(moveBtn.dataset.from), Number(moveBtn.dataset.to));
      return;
    }
    const btn = e.target.closest('.slot-remove');
    if (btn) {
      team = team.filter((p) => p.name !== btn.dataset.name);
      showMsg('');
      syncAll();
      return;
    }
    if (e.target.closest('.team-slot.is-empty')) {
      input.focus();
    }
  });

  input.addEventListener('input', () => {
    syncInputClear();
    renderSuggestions();
  });

  input.addEventListener('focus', () => {
    if (input.value.trim()) {
      renderSuggestions();
    }
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (suggestEl && !suggestEl.hidden) {
        e.preventDefault();
        closeSuggest();
      }
      return;
    }
    if (!suggestEl || suggestEl.hidden || !currentMatches.length) {
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSuggest(activeSuggestIdx + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSuggest(activeSuggestIdx <= 0 ? -1 : activeSuggestIdx - 1);
    } else if (e.key === 'Enter' && activeSuggestIdx >= 0) {
      const active = suggestEl.querySelector('.team-suggest-item.is-active');
      if (active?.dataset.name) {
        e.preventDefault();
        void addByQuery(active.dataset.name);
      }
    }
  });

  inputClearBtn?.addEventListener('click', () => {
    input.value = '';
    syncInputClear();
    closeSuggest();
    input.focus();
  });

  suggestEl?.addEventListener('mousedown', (e) => {
    e.preventDefault();
  });

  suggestEl?.addEventListener('click', (e) => {
    const item = e.target.closest('.team-suggest-item');
    if (!item || item.getAttribute('aria-disabled') === 'true') {
      return;
    }
    void addByQuery(item.dataset.name);
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.team-combo')) {
      closeSuggest();
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const active = suggestEl?.querySelector('.team-suggest-item.is-active');
    const query = active?.dataset.name || input.value;
    void addByQuery(query);
  });

  clearBtn.addEventListener('click', () => {
    team = [];
    showMsg('');
    syncAll();
  });

  const themeSelect = document.getElementById('team-theme');
  const TYPES_18 = [
    'normal',
    'fire',
    'water',
    'electric',
    'grass',
    'ice',
    'fighting',
    'poison',
    'ground',
    'flying',
    'psychic',
    'bug',
    'rock',
    'ghost',
    'dragon',
    'dark',
    'steel',
    'fairy'
  ];
  const COLORS_10 = [
    'red',
    'blue',
    'yellow',
    'green',
    'black',
    'brown',
    'purple',
    'gray',
    'white',
    'pink'
  ];

  randomBtn.addEventListener('click', async () => {
    randomBtn.disabled = true;
    const theme = themeSelect?.value || 'any';
    showMsg('Drafting team…');
    try {
      if (theme === 'mono-type') {
        const t = TYPES_18[Math.floor(Math.random() * TYPES_18.length)];
        const page = await fetchJSON(`/api/types/${t}?page=1&limit=24`);
        const pool = [...(page?.pokemon || [])].sort(() => Math.random() - 0.5).slice(0, MAX_TEAM);
        await hydrateNames(pool.map((p) => p.name));
        showMsg(`Drafted a Mono-${cap(t)} squad!`);
      } else if (theme === 'mono-region') {
        const g = 1 + Math.floor(Math.random() * 9);
        const page = await fetchJSON(`/api/generations/${g}?page=1&limit=24`);
        const pool = [...(page?.pokemon || [])].sort(() => Math.random() - 0.5).slice(0, MAX_TEAM);
        await hydrateNames(pool.map((p) => p.name));
        showMsg(`Drafted a ${page?.generation?.region || `Gen ${g}`} squad!`);
      } else if (theme === 'mono-color') {
        const c = COLORS_10[Math.floor(Math.random() * COLORS_10.length)];
        const group = await fetchJSON(`/api/color/${c}`);
        const pool = [...(group?.pokemon || [])].sort(() => Math.random() - 0.5).slice(0, MAX_TEAM);
        await hydrateNames(pool.map((p) => p.name));
        showMsg(`Drafted an all-${cap(c)} squad!`);
      } else if (theme === 'little-cup') {
        const total = (await fetchJSON('/api/species-count')).count || 1025;
        const picks = [];
        for (let tries = 0; tries < 24 && picks.length < MAX_TEAM; tries++) {
          const id = 1 + Math.floor(Math.random() * total);
          const mon = await fetchJSON(`/api/pokemon/${id}`);
          if (mon && bst(mon) <= 360 && !picks.some((x) => x.name === mon.name)) {
            picks.push(mon);
          }
        }
        team = picks;
        syncAll();
        showMsg(`Drafted a Little Cup squad (${picks.length} Pokemon, BST ≤ 360)!`);
      } else {
        const total = (await fetchJSON('/api/species-count')).count || 1025;
        const picks = new Set();
        while (picks.size < MAX_TEAM && picks.size < total) {
          picks.add(String(1 + Math.floor(Math.random() * total)));
        }
        await hydrateNames([...picks]);
      }
    } catch (err) {
      console.error('Failed to build random team:', err);
      showMsg('Could not draft a team right now.', true);
    } finally {
      randomBtn.disabled = false;
    }
  });

  shareBtn.addEventListener('click', async () => {
    if (!team.length) {
      showMsg('Add at least 1 Pokemon before sharing.', true);
      return;
    }
    const url = `${location.origin}/team?names=${encodeURIComponent(team.map((p) => p.name).join(','))}`;
    history.replaceState(
      null,
      '',
      `/team?names=${encodeURIComponent(team.map((p) => p.name).join(','))}`
    );
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'My Pokedex Team',
          text: `Check out my squad: ${team.map((p) => p.displayName).join(', ')}`,
          url
        });
        showMsg('Team shared.');
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showMsg('Share link copied to clipboard.');
    } catch {
      showMsg(`Share URL ready in address bar: ${url}`);
    }
  });

  const showdownBtn = document.getElementById('team-showdown');
  const showdownDlg = document.getElementById('showdown-dialog');
  const showdownArea = document.getElementById('showdown-text');

  showdownBtn?.addEventListener('click', () => {
    if (!showdownDlg || !showdownArea) {
      return;
    }
    showdownArea.value = window.PokeMath
      ? team
          .map((p) =>
            window.PokeMath.exportShowdownSet({
              displayName: p.displayName,
              ability: p.abilities?.[0]?.name || '',
              level: 50,
              moves: [...(p.moves || [])].reverse().slice(0, 4)
            })
          )
          .join('\n\n')
      : '';
    showdownDlg.showModal();
  });

  document.getElementById('showdown-close')?.addEventListener('click', () => showdownDlg?.close());
  showdownDlg?.addEventListener('click', (e) => {
    if (e.target === showdownDlg) {
      showdownDlg.close();
    }
  });

  document.getElementById('showdown-copy')?.addEventListener('click', async () => {
    if (!showdownArea?.value.trim()) {
      return;
    }
    try {
      await navigator.clipboard.writeText(showdownArea.value);
      showMsg('Showdown export copied to clipboard.');
    } catch {
      showdownArea.select();
    }
  });

  document.getElementById('showdown-import')?.addEventListener('click', async () => {
    const parsed = window.PokeMath ? window.PokeMath.parseShowdown(showdownArea?.value || '') : [];
    if (!parsed.length) {
      showMsg('No valid Pokemon found in Showdown text.', true);
      return;
    }
    showdownDlg?.close();
    await hydrateNames(parsed.map((p) => p.slug));
    showMsg(`Imported ${team.length} Pokemon from Showdown.`);
  });

  const urlNames = new URLSearchParams(location.search).get('names');
  const initialNames = urlNames ? urlNames.split(',') : readNames();
  void loadPokemonNames();
  void hydrateNames(initialNames);
})();
