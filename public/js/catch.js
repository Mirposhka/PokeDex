// Pokeball Catch Rate Calculator over PokeMath.calcBallOdds.
(function () {
  'use strict';

  const root = document.getElementById('catch-root');
  if (!root) {
    return;
  }

  const CAUGHT_KEY = 'pokedex:caught';
  const form = document.getElementById('catch-form');
  const input = document.getElementById('catch-input');
  const msgEl = document.getElementById('catch-msg');
  const headerEl = document.getElementById('catch-header');
  const hpInput = document.getElementById('catch-hp');
  const hpValEl = document.getElementById('catch-hp-val');
  const statusSelect = document.getElementById('catch-status');
  const turnInput = document.getElementById('catch-turn');
  const darkCheck = document.getElementById('catch-dark');
  const waterCheck = document.getElementById('catch-water');
  const ownedCheck = document.getElementById('catch-owned');
  const gridEl = document.getElementById('catch-grid');

  let target = null;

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
  const isCaught = (name) => {
    try {
      const list = JSON.parse(localStorage.getItem(CAUGHT_KEY));
      return Array.isArray(list) && list.includes(name);
    } catch {
      return false;
    }
  };

  const showMsg = (text) => {
    msgEl.textContent = text;
    msgEl.hidden = !text;
  };

  function render() {
    hpValEl.textContent = `${hpInput.value}%`;
    if (!target || !window.PokeMath) {
      return;
    }

    const balls = window.PokeMath.calcBallOdds({
      captureRate: target.captureRate,
      hpPct: Number(hpInput.value),
      statusMult: Number(statusSelect.value),
      turn: Number(turnInput.value),
      darkOrCave: darkCheck.checked,
      types: target.types,
      alreadyCaught: ownedCheck.checked,
      inWater: waterCheck.checked
    });

    const bestNonMaster = Math.max(...balls.filter((b) => b.id !== 'master').map((b) => b.pct));

    gridEl.innerHTML = balls
      .map((b) => {
        const cls = b.pct >= 75 ? 'stat-high' : b.pct >= 30 ? 'stat-mid' : 'stat-low';
        const bestTag = b.id !== 'master' && b.pct === bestNonMaster ? ' is-best' : '';
        return (
          `<div class="ball-odds-card${bestTag}">` +
          `<div class="ball-odds-top"><strong>${esc(b.name)}</strong><span class="mono ball-pct">${b.pct.toFixed(1)}%</span></div>` +
          `<div class="stat-bar-container"><div class="stat-bar ${cls}" style="width:${b.pct}%"></div></div>` +
          `<span class="mono ball-note">${esc(b.note)}</span>` +
          `</div>`
        );
      })
      .join('');
  }

  async function loadMon(query) {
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
      target = body.data;
      ownedCheck.checked = isCaught(target.name);
      headerEl.hidden = false;
      headerEl.innerHTML =
        `<img src="${esc(target.image || target.sprite || '')}" alt="${esc(target.displayName)}" width="84" height="84">` +
        `<div><strong>${esc(target.displayName)}</strong> <span class="mono">#${String(target.id).padStart(3, '0')}</span>` +
        `<div class="pokemon-types">${target.types.map((t) => `<span class="type-badge type-${esc(t)}">${esc(t)}</span>`).join('')}</div>` +
        `<span class="mono">Base Capture Rate: ${target.captureRate} / 255</span></div>`;
      render();
    } catch {
      showMsg('Could not load that Pokemon. Try again.');
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void loadMon(input.value);
  });

  [hpInput, statusSelect, turnInput, darkCheck, waterCheck, ownedCheck].forEach((el) => {
    el.addEventListener('input', render);
    el.addEventListener('change', render);
  });

  document.querySelectorAll('.catch-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      input.value = btn.dataset.mon;
      void loadMon(btn.dataset.mon);
    });
  });

  const qMon = new URLSearchParams(location.search).get('mon');
  if (qMon) {
    input.value = qMon;
  }
  void loadMon(input.value);
})();
