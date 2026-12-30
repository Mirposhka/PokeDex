// Interactive Type Lab: dual-type defense calculator, 4-move coverage analyzer,
// and crosshair-highlighted 18x18 battle matrix.
(function () {
  'use strict';

  const dataEl = document.getElementById('type-chart-data');
  const root = document.getElementById('type-lab');
  if (!dataEl || !root) {
    return;
  }

  let chart;
  try {
    chart = JSON.parse(dataEl.textContent);
  } catch {
    return;
  }

  const { types, matrix } = chart;
  const names = types.map((t) => t.name);
  const display = new Map(types.map((t) => [t.name, t.displayName]));

  const picker = document.getElementById('lab-picker');
  const selectedEl = document.getElementById('lab-selected');
  const resultsEl = document.getElementById('lab-results');
  const subtitle = document.getElementById('lab-subtitle');
  const readout = document.getElementById('matrix-readout');
  const matrixEl = document.getElementById('type-matrix');
  const tabs = [...document.querySelectorAll('.lab-tab')];
  const typeBtns = [...picker.querySelectorAll('.type-btn')];

  let mode = 'defend';
  let selected = [];

  const maxSelect = () => (mode === 'defend' ? 2 : 4);
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const fmtMult = (m) => (m === 0.5 ? '½×' : m === 0.25 ? '¼×' : `${m}×`);
  const verdict = (m) =>
    m === 2
      ? 'Super effective'
      : m === 0.5
        ? 'Not very effective'
        : m === 0
          ? 'No effect'
          : 'Neutral';

  function badgeHTML(type, suffix = '') {
    return (
      `<a href="/type/${encodeURIComponent(type)}" class="type-badge type-${esc(type)}">` +
      `${esc(display.get(type) || type)}${suffix ? ` <span class="mono">${esc(suffix)}</span>` : ''}</a>`
    );
  }

  function bucketHTML(title, items, cls = '') {
    if (!items.length) {
      return '';
    }
    return (
      `<div class="lab-bucket ${cls}">` +
      `<h3>${esc(title)} <span class="mono">${items.length}</span></h3>` +
      `<div class="abilities-list">${items.map((t) => badgeHTML(t)).join('')}</div></div>`
    );
  }

  function renderDefense() {
    if (!selected.length) {
      resultsEl.innerHTML =
        '<p class="lab-empty">Select up to 2 defending types above (or click <strong>Random</strong>).</p>';
      return;
    }
    const buckets = { 4: [], 2: [], 0.5: [], 0.25: [], 0: [] };
    names.forEach((atk) => {
      const mult = selected.reduce((acc, def) => acc * (matrix[atk]?.[def] ?? 1), 1);
      if (mult in buckets) {
        buckets[mult].push(atk);
      }
    });
    resultsEl.innerHTML =
      bucketHTML('4× Weak', buckets[4], 'is-danger') +
      bucketHTML('2× Weak', buckets[2], 'is-warn') +
      bucketHTML('½× Resist', buckets[0.5], 'is-good') +
      bucketHTML('¼× Resist', buckets[0.25], 'is-great') +
      bucketHTML('Immune (0×)', buckets[0], 'is-immune');
  }

  function renderCoverage() {
    if (!selected.length) {
      resultsEl.innerHTML =
        '<p class="lab-empty">Select up to 4 move types to see your offensive coverage across all 18 defending types.</p>';
      return;
    }
    const superEff = [];
    const neutral = [];
    const resisted = [];
    const immune = [];

    names.forEach((def) => {
      const best = Math.max(...selected.map((atk) => matrix[atk]?.[def] ?? 1));
      if (best >= 2) {
        superEff.push(def);
      } else if (best === 1) {
        neutral.push(def);
      } else if (best > 0) {
        resisted.push(def);
      } else {
        immune.push(def);
      }
    });

    const pct = Math.round((superEff.length / names.length) * 100);
    resultsEl.innerHTML =
      `<div class="coverage-summary">` +
      `<span class="bst-badge mono">SE ${superEff.length}/${names.length} (${pct}%)</span>` +
      `<div class="caught-bar"><div class="caught-bar-fill" style="width:${pct}%"></div></div>` +
      `</div>` +
      bucketHTML('Super Effective (2×)', superEff, 'is-great') +
      bucketHTML('Neutral (1×)', neutral) +
      bucketHTML('Resisted (½×)', resisted, 'is-warn') +
      bucketHTML('No Effect (0×)', immune, 'is-danger');
  }

  function syncMatrixSelection() {
    matrixEl.querySelectorAll('.is-picked').forEach((el) => el.classList.remove('is-picked'));
    selected.forEach((type) => {
      const selector =
        mode === 'defend' ? `[data-def="${CSS.escape(type)}"]` : `[data-atk="${CSS.escape(type)}"]`;
      matrixEl.querySelectorAll(selector).forEach((el) => el.classList.add('is-picked'));
    });
  }

  function render() {
    const cap = maxSelect();
    typeBtns.forEach((btn) => {
      const on = selected.includes(btn.dataset.type);
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    subtitle.textContent =
      mode === 'defend'
        ? 'Pick 1 or 2 defending types to compute weaknesses, resistances, and immunities.'
        : 'Pick 1 to 4 move types to check your best offensive coverage across all 18 types.';

    if (selected.length) {
      selectedEl.innerHTML =
        `<span class="mono lab-count">${mode === 'defend' ? 'DEF' : 'MOVES'} ${selected.length}/${cap}:</span>` +
        selected.map((t) => badgeHTML(t)).join('');
    } else {
      selectedEl.innerHTML = '';
    }

    if (mode === 'defend') {
      renderDefense();
    } else {
      renderCoverage();
    }
    syncMatrixSelection();
  }

  function toggleType(type) {
    if (selected.includes(type)) {
      selected = selected.filter((t) => t !== type);
    } else if (selected.length < maxSelect()) {
      selected = [...selected, type];
    } else {
      selected = [...selected.slice(1), type];
    }
    render();
  }

  function clearCrosshair() {
    matrixEl.querySelectorAll('.is-cross').forEach((el) => el.classList.remove('is-cross'));
  }

  function highlightCell(cell) {
    clearCrosshair();
    if (!cell) {
      return;
    }
    const { atk, def, mult } = cell.dataset;
    matrixEl
      .querySelectorAll(`[data-atk="${CSS.escape(atk)}"], [data-def="${CSS.escape(def)}"]`)
      .forEach((el) => el.classList.add('is-cross'));
    const m = Number(mult);
    readout.textContent = `${display.get(atk)} → ${display.get(def)} = ${fmtMult(m)} (${verdict(m)})`;
  }

  picker.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-type]');
    if (btn) {
      toggleType(btn.dataset.type);
    }
  });

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const nextMode = tab.dataset.mode;
      if (nextMode === mode) {
        return;
      }
      mode = nextMode;
      selected = selected.slice(0, maxSelect());
      tabs.forEach((t) => {
        const on = t === tab;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', String(on));
      });
      render();
    });
  });

  document.getElementById('lab-clear')?.addEventListener('click', () => {
    selected = [];
    render();
  });

  document.getElementById('lab-random')?.addEventListener('click', () => {
    const pool = [...names].sort(() => Math.random() - 0.5);
    selected = pool.slice(0, maxSelect());
    render();
  });

  matrixEl.addEventListener('mouseover', (e) => {
    const cell = e.target.closest('td.mc');
    if (cell) {
      highlightCell(cell);
    }
  });
  matrixEl.addEventListener('focusin', (e) => {
    const cell = e.target.closest('td.mc');
    if (cell) {
      highlightCell(cell);
    }
  });
  matrixEl.addEventListener('mouseleave', clearCrosshair);
  matrixEl.addEventListener('click', (e) => {
    const cell = e.target.closest('td.mc');
    if (!cell) {
      return;
    }
    highlightCell(cell);
    const pick = mode === 'defend' ? cell.dataset.def : cell.dataset.atk;
    if (!selected.includes(pick)) {
      toggleType(pick);
    }
  });

  render();
})();
