// Speed Tier Comparator over PokeMath.calcEffectiveSpeed.
(function () {
  'use strict';

  const root = document.getElementById('speed-root');
  if (!root) {
    return;
  }

  const BENCHMARKS = [
    { name: 'Regieleki', base: 200, nature: 1.1, label: 'Max +Spe' },
    { name: 'Electrode', base: 150, nature: 1.1, label: 'Max +Spe' },
    { name: 'Dragapult', base: 142, nature: 1.1, label: 'Max +Spe' },
    { name: 'Jolteon / Aerodactyl', base: 130, nature: 1.1, label: 'Max +Spe' },
    { name: 'Weavile / Swellow', base: 125, nature: 1.1, label: 'Max +Spe' },
    { name: 'Alakazam / Dugtrio', base: 120, nature: 1.1, label: 'Max +Spe' },
    { name: 'Gengar / Latios', base: 110, nature: 1.1, label: 'Max +Spe' },
    { name: 'Garchomp', base: 102, nature: 1.1, label: 'Max +Spe' },
    { name: 'Charizard / Zapdos', base: 100, nature: 1.1, label: 'Max +Spe' },
    { name: 'Charizard / Mew', base: 100, nature: 1.0, label: 'Max Neutral' },
    { name: 'Lucario / Pikachu', base: 90, nature: 1.1, label: 'Max +Spe' },
    { name: 'Dragonite / Gyarados', base: 80, nature: 1.1, label: 'Max +Spe' },
    { name: 'Metagross / Breloom', base: 70, nature: 1.0, label: 'Max Neutral' },
    { name: 'Clefable / Tyranitar', base: 60, nature: 1.0, label: 'Max Neutral' }
  ];

  const form = document.getElementById('speed-form');
  const input = document.getElementById('speed-input');
  const msgEl = document.getElementById('speed-msg');
  const heroEl = document.getElementById('speed-hero');
  const ivInput = document.getElementById('speed-iv');
  const evInput = document.getElementById('speed-ev');
  const evValEl = document.getElementById('speed-ev-val');
  const natureSel = document.getElementById('speed-nature');
  const stageSel = document.getElementById('speed-stage');
  const scarfChk = document.getElementById('speed-scarf');
  const twChk = document.getElementById('speed-tailwind');
  const paraChk = document.getElementById('speed-para');
  const ladderEl = document.getElementById('speed-ladder');
  const lvBtns = [...document.querySelectorAll('.spd-lv-btn')];

  let level = 50;
  let mon = null;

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

  const showMsg = (text) => {
    msgEl.textContent = text;
    msgEl.hidden = !text;
  };

  function render() {
    evValEl.textContent = evInput.value;
    if (!mon || !window.PokeMath) {
      return;
    }

    const baseSpe = Number(mon.stats?.find((s) => s.name === 'Speed')?.value ?? 50);
    const eff = window.PokeMath.calcEffectiveSpeed(baseSpe, {
      level,
      iv: Number(ivInput.value),
      ev: Number(evInput.value),
      natureMult: Number(natureSel.value),
      stage: Number(stageSel.value),
      scarf: scarfChk.checked,
      tailwind: twChk.checked,
      paralyzed: paraChk.checked
    });

    heroEl.hidden = false;
    heroEl.innerHTML =
      `<img src="${esc(mon.image || mon.sprite || '')}" alt="${esc(mon.displayName)}" width="84" height="84">` +
      `<div><strong>${esc(mon.displayName)}</strong> <span class="mono">Base Speed ${baseSpe}</span>` +
      `<div class="calc-range mono">${eff} <small>Effective Speed (Lv.${level})</small></div></div>`;

    ladderEl.innerHTML = BENCHMARKS.map((b) => {
      const targetSpe = window.PokeMath.calcEffectiveSpeed(b.base, {
        level,
        iv: 31,
        ev: 252,
        natureMult: b.nature
      });
      const status = eff > targetSpe ? 'win' : eff === targetSpe ? 'tie' : 'loss';
      const tag = status === 'win' ? 'OUTSPEEDS' : status === 'tie' ? 'SPEED TIE' : 'OUTSPED';
      return (
        `<div class="speed-row is-${status}">` +
        `<span class="speed-who"><strong>${esc(b.name)}</strong> <small class="mono">Base ${b.base} · ${b.label}</small></span>` +
        `<span class="mono speed-num">${targetSpe}</span>` +
        `<span class="speed-tag mono">${tag}</span>` +
        `</div>`
      );
    }).join('');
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
      mon = body.data;
      render();
    } catch {
      showMsg('Could not load that Pokemon.');
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void loadMon(input.value);
  });

  [ivInput, evInput, natureSel, stageSel, scarfChk, twChk, paraChk].forEach((el) => {
    el.addEventListener('input', render);
    el.addEventListener('change', render);
  });

  lvBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      level = Number(btn.dataset.lv) || 50;
      lvBtns.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      render();
    });
  });

  const qMon = new URLSearchParams(location.search).get('mon');
  if (qMon) {
    input.value = qMon;
  }
  void loadMon(input.value);
})();
