// Simple Gen-standard damage estimator reusing /api/pokemon, /api/move, and /api/type-chart.
(function () {
  'use strict';

  const root = document.getElementById('calc-root');
  if (!root) {
    return;
  }

  const form = document.getElementById('calc-form');
  const atkInput = document.getElementById('calc-atk');
  const moveInput = document.getElementById('calc-move');
  const defInput = document.getElementById('calc-def');
  const critInput = document.getElementById('calc-crit');
  const msgEl = document.getElementById('calc-msg');
  const resultEl = document.getElementById('calc-result');
  const lvBtns = [...document.querySelectorAll('.calc-lv-btn')];

  let level = 50;
  let chart = null;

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
  const statBase = (p, name) => Number(p.stats?.find((s) => s.name === name)?.value ?? 50);
  const calcHP = (base, lv) =>
    window.PokeMath
      ? window.PokeMath.calcHP(base, lv)
      : Math.floor(((2 * base + 31) * lv) / 100) + lv + 10;
  const calcStat = (base, lv) =>
    window.PokeMath
      ? window.PokeMath.calcStat(base, lv)
      : Math.floor(((2 * base + 31) * lv) / 100) + 5;

  const showMsg = (text) => {
    msgEl.textContent = text;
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

  function koLabel(minPct, maxPct) {
    if (minPct >= 100) {
      return 'Guaranteed OHKO';
    }
    if (maxPct >= 100) {
      return 'Possible OHKO';
    }
    if (maxPct <= 0) {
      return 'No damage';
    }
    const hits = Math.ceil(100 / Math.max(0.1, minPct));
    return `${hits}HKO (approx.)`;
  }

  async function calculate() {
    const aSlug = slugify(atkInput.value);
    const mSlug = slugify(moveInput.value);
    const dSlug = slugify(defInput.value);
    if (!aSlug || !mSlug || !dSlug) {
      showMsg('Enter an attacker, a move, and a defender.');
      return;
    }
    showMsg('');
    resultEl.hidden = true;
    try {
      const [atk, move, def, typeChart] = await Promise.all([
        fetchJSON(`/api/pokemon/${encodeURIComponent(aSlug)}`),
        fetchJSON(`/api/move/${encodeURIComponent(mSlug)}`),
        fetchJSON(`/api/pokemon/${encodeURIComponent(dSlug)}`),
        chart ? Promise.resolve(chart) : fetchJSON('/api/type-chart')
      ]);
      chart = typeChart;
      if (!atk) {
        return showMsg(`Attacker not found: "${atkInput.value}".`);
      }
      if (!move) {
        return showMsg(`Move not found: "${moveInput.value}".`);
      }
      if (!def) {
        return showMsg(`Defender not found: "${defInput.value}".`);
      }

      const cls = move.meta.find((m) => m.label === 'Class')?.value || 'Status';
      const power = Number(move.meta.find((m) => m.label === 'Power')?.value);
      const defHP = calcHP(statBase(def, 'HP'), level);

      if (!power || Number.isNaN(power) || cls === 'Status') {
        resultEl.hidden = false;
        resultEl.innerHTML = `<p class="lab-empty"><strong>${esc(move.displayName)}</strong> is a ${esc(cls)} move with no fixed base power.</p>`;
        return;
      }

      const isPhys = cls === 'Physical';
      const A = calcStat(statBase(atk, isPhys ? 'Attack' : 'Sp. Atk'), level);
      const D = calcStat(statBase(def, isPhys ? 'Defense' : 'Sp. Def'), level);
      const stab = move.type && atk.types.includes(move.type) ? 1.5 : 1;
      const eff = move.type
        ? def.types.reduce((acc, t) => acc * (chart.matrix[move.type]?.[t] ?? 1), 1)
        : 1;
      const crit = critInput.checked ? 1.5 : 1;

      const range = window.PokeMath
        ? window.PokeMath.calcDamageRange({
            level,
            power,
            attack: A,
            defense: D,
            stab,
            effectiveness: eff,
            crit
          })
        : { min: 0, max: 0 };
      const minDmg = range.min;
      const maxDmg = range.max;
      const minPct = Math.round((minDmg / defHP) * 1000) / 10;
      const maxPct = Math.round((maxDmg / defHP) * 1000) / 10;
      const hpRemainMin = Math.max(0, 100 - maxPct);
      const hpRemainMax = Math.max(0, 100 - minPct);
      const hpCls = hpRemainMin < 25 ? 'stat-low' : hpRemainMin < 55 ? 'stat-mid' : 'stat-high';

      const tags = [];
      if (stab > 1) {
        tags.push('<span class="bst-badge mono">STAB 1.5×</span>');
      }
      if (eff !== 1) {
        tags.push(`<span class="bst-badge mono">Type ${eff}×</span>`);
      }
      if (crit > 1) {
        tags.push('<span class="bst-badge mono">CRIT 1.5×</span>');
      }

      resultEl.hidden = false;
      resultEl.innerHTML =
        `<div class="calc-matchup">` +
        `<div class="calc-mon"><img src="${esc(atk.image || atk.sprite || '')}" alt="${esc(atk.displayName)}" width="96" height="96"><strong>${esc(atk.displayName)}</strong><span class="mono">Lv.${level} ${esc(cls)}</span></div>` +
        `<div class="calc-summary">` +
        `<p class="calc-move-title"><span class="type-badge type-${esc(move.type || 'normal')}">${esc(move.displayName)}</span> <span class="mono">BP ${power}</span></p>` +
        `<div class="calc-range mono">${minPct}% – ${maxPct}%</div>` +
        `<p class="calc-raw mono">${minDmg}–${maxDmg} / ${defHP} HP · ${esc(koLabel(minPct, maxPct))}</p>` +
        `<div class="calc-tags">${tags.join('')}</div>` +
        `</div>` +
        `<div class="calc-mon"><img src="${esc(def.image || def.sprite || '')}" alt="${esc(def.displayName)}" width="96" height="96"><strong>${esc(def.displayName)}</strong>` +
        `<div class="stat-bar-container calc-hp"><div class="stat-bar ${hpCls}" style="width:${hpRemainMin}%"></div></div>` +
        `<span class="mono">${hpRemainMin.toFixed(0)}%–${hpRemainMax.toFixed(0)}% HP left</span></div>` +
        `</div>`;
    } catch (err) {
      console.error('Damage calc failed:', err);
      showMsg('Could not run calculation. Please try again.');
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void calculate();
  });
  critInput.addEventListener('change', () => void calculate());
  lvBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      level = Number(btn.dataset.lv) || 50;
      lvBtns.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      void calculate();
    });
  });
  document.querySelectorAll('.calc-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      atkInput.value = btn.dataset.a;
      moveInput.value = btn.dataset.m;
      defInput.value = btn.dataset.d;
      void calculate();
    });
  });

  const params = new URLSearchParams(location.search);
  const qAtk = params.get('mon') || params.get('atk');
  if (qAtk) {
    atkInput.value = qAtk;
  }
  if (params.get('def')) {
    defInput.value = params.get('def');
  }
  if (params.get('move')) {
    moveInput.value = params.get('move');
  }
  void calculate();
})();
