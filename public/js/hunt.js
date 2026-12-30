// Shiny Hunt Counter: persisted encounter counter with Space hotkey,
// live cumulative binomial odds, and completed shiny log (syncs caught list).
(function () {
  'use strict';

  const root = document.getElementById('hunt-root');
  if (!root) {
    return;
  }

  const HUNT_KEY = 'pokedex:hunt:active';
  const LOG_KEY = 'pokedex:hunts';
  const CAUGHT_KEY = 'pokedex:caught';

  const form = document.getElementById('hunt-form');
  const input = document.getElementById('hunt-input');
  const msgEl = document.getElementById('hunt-msg');
  const normalImg = document.getElementById('hunt-normal-img');
  const shinyImg = document.getElementById('hunt-shiny-img');
  const targetNameEl = document.getElementById('hunt-target-name');
  const oddsSelect = document.getElementById('hunt-odds');
  const countEl = document.getElementById('hunt-count');
  const probEl = document.getElementById('hunt-prob');
  const barEl = document.getElementById('hunt-bar');
  const incBtn = document.getElementById('hunt-inc');
  const decBtn = document.getElementById('hunt-dec');
  const resetBtn = document.getElementById('hunt-reset');
  const foundBtn = document.getElementById('hunt-found');
  const logEl = document.getElementById('hunt-log');
  const clearLogBtn = document.getElementById('hunt-clear-log');

  let state = {
    name: 'pikachu',
    displayName: 'Pikachu',
    image: '',
    shiny: '',
    count: 0,
    odds: 4096
  };

  try {
    const saved = JSON.parse(localStorage.getItem(HUNT_KEY));
    if (saved && typeof saved.name === 'string') {
      state = {
        ...state,
        ...saved,
        count: Math.max(0, Number(saved.count) || 0),
        odds: Math.max(1, Number(saved.odds) || 4096)
      };
    }
  } catch {
    // start fresh
  }

  const readLog = () => {
    try {
      const v = JSON.parse(localStorage.getItem(LOG_KEY));
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  };

  const writeLog = (list) => {
    try {
      localStorage.setItem(LOG_KEY, JSON.stringify(list));
    } catch {
      // session-only
    }
  };

  const saveState = () => {
    try {
      localStorage.setItem(HUNT_KEY, JSON.stringify(state));
    } catch {
      // session-only
    }
  };

  const markCaught = (name) => {
    try {
      const list = JSON.parse(localStorage.getItem(CAUGHT_KEY));
      const clean = Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [];
      if (!clean.includes(name)) {
        localStorage.setItem(CAUGHT_KEY, JSON.stringify([...clean, name]));
      }
    } catch {
      // session-only
    }
  };

  const showMsg = (text, isOk = false) => {
    msgEl.textContent = text;
    msgEl.classList.toggle('is-ok', isOk);
    msgEl.hidden = !text;
  };

  const cumulativeOdds = (n, denom) =>
    window.PokeMath
      ? window.PokeMath.cumulativeShinyOdds(n, denom)
      : (1 - Math.pow(1 - 1 / denom, n)) * 100;

  function render() {
    targetNameEl.textContent = state.displayName;
    oddsSelect.value = String(state.odds);
    normalImg.src = state.image || '';
    normalImg.alt = `${state.displayName} normal`;
    shinyImg.src = state.shiny || state.image || '';
    shinyImg.alt = `${state.displayName} shiny`;
    countEl.textContent = String(state.count);

    const pct = cumulativeOdds(state.count, state.odds);
    const overOdds = state.count >= state.odds ? ' · Over odds!' : '';
    probEl.textContent = `Cumulative odds: ${pct.toFixed(1)}% (1/${state.odds})${overOdds}`;
    barEl.style.width = `${Math.min(100, pct)}%`;

    const log = readLog();
    if (!log.length) {
      logEl.innerHTML =
        '<p class="lab-empty">No shinies logged yet. Hit <strong>Shiny Found!</strong> when you land one.</p>';
      return;
    }
    logEl.replaceChildren(
      ...log.map((entry) => {
        const row = document.createElement('div');
        row.className = 'hunt-log-item';
        const link = document.createElement('a');
        link.href = `/pokemon/${encodeURIComponent(entry.name)}?back=%2Fhunt`;
        link.className = 'clear-search';
        link.textContent = entry.displayName;
        const meta = document.createElement('span');
        meta.className = 'mono';
        meta.textContent = `${entry.count} encounters · 1/${entry.odds} · ${entry.date}`;
        row.append(link, meta);
        return row;
      })
    );
  }

  async function setTarget(query) {
    const slug = query.trim().toLowerCase().replace(/\s+/g, '-');
    if (!slug) {
      return;
    }
    showMsg('');
    try {
      const res = await fetch(`/api/pokemon/${encodeURIComponent(slug)}`, {
        headers: { Accept: 'application/json' }
      });
      if (res.status === 404) {
        showMsg(`No Pokemon found for "${query}".`);
        return;
      }
      const body = await res.json();
      if (!body.success) {
        throw new Error(body.error);
      }
      const p = body.data;
      state = {
        ...state,
        name: p.name,
        displayName: p.displayName,
        image: p.image || p.sprite || '',
        shiny: p.shinySprite || p.image || p.sprite || '',
        count: 0
      };
      input.value = '';
      saveState();
      render();
      showMsg(`Target set to ${p.displayName}.`, true);
    } catch {
      showMsg('Could not load that Pokemon. Try again.');
    }
  }

  const bump = (delta) => {
    state.count = Math.max(0, state.count + delta);
    saveState();
    render();
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void setTarget(input.value);
  });
  oddsSelect.addEventListener('change', () => {
    state.odds = Number(oddsSelect.value) || 4096;
    saveState();
    render();
  });
  incBtn.addEventListener('click', () => bump(1));
  decBtn.addEventListener('click', () => bump(-1));
  resetBtn.addEventListener('click', () => {
    state.count = 0;
    saveState();
    render();
  });
  foundBtn.addEventListener('click', () => {
    const date = new Date().toISOString().slice(0, 10);
    writeLog([
      {
        name: state.name,
        displayName: state.displayName,
        count: state.count,
        odds: state.odds,
        date
      },
      ...readLog()
    ]);
    markCaught(state.name);
    showMsg(
      `Shiny ${state.displayName} logged after ${state.count} encounters and marked caught!`,
      true
    );
    state.count = 0;
    saveState();
    render();
  });
  clearLogBtn.addEventListener('click', () => {
    if (readLog().length && window.confirm('Clear your entire shiny log?')) {
      writeLog([]);
      render();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (
      e.code !== 'Space' ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      document.querySelector('dialog[open]')
    ) {
      return;
    }
    const t = e.target;
    if (t && /INPUT|TEXTAREA|SELECT|BUTTON|A/.test(t.tagName)) {
      return;
    }
    e.preventDefault();
    bump(1);
  });

  const qMon = new URLSearchParams(location.search).get('mon');
  render();
  if (qMon) {
    void setTarget(qMon);
  } else if (!state.image) {
    void setTarget(state.name);
  }
})();
