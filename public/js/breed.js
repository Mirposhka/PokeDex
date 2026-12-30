// Breeding Compatibility Checker powered by PokeMath.checkBreeding.
(function () {
  'use strict';

  const root = document.getElementById('breed-root');
  if (!root) {
    return;
  }

  const form = document.getElementById('breed-form');
  const inputA = document.getElementById('breed-a');
  const inputB = document.getElementById('breed-b');
  const msgEl = document.getElementById('breed-msg');
  const resultEl = document.getElementById('breed-result');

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

  const fetchMon = async (q) => {
    const res = await fetch(`/api/pokemon/${encodeURIComponent(slugify(q))}`, {
      headers: { Accept: 'application/json' }
    });
    if (res.status === 404 || res.status === 400) {
      return null;
    }
    const body = await res.json();
    return body.success ? body.data : null;
  };

  function parentCard(p) {
    const groups = (p.eggGroups || [])
      .map(
        (g) =>
          `<a href="/egg/${encodeURIComponent(g.name)}" class="ability-badge ability-link">${esc(g.displayName)}</a>`
      )
      .join('');
    return (
      `<div class="calc-mon">` +
      `<img src="${esc(p.image || p.sprite || '')}" alt="${esc(p.displayName)}" width="96" height="96">` +
      `<a href="/pokemon/${encodeURIComponent(p.name)}?back=%2Fbreed" class="clear-search"><strong>${esc(p.displayName)}</strong></a>` +
      `<span class="mono">${esc(p.genderRatio || 'Unknown')}</span>` +
      `<div class="abilities-list">${groups || '<span class="ability-badge">None</span>'}</div>` +
      `</div>`
    );
  }

  async function checkPair() {
    if (!inputA.value.trim() || !inputB.value.trim()) {
      showMsg('Enter two Pokemon to check.');
      return;
    }
    showMsg('');
    resultEl.hidden = true;
    try {
      const [a, b] = await Promise.all([fetchMon(inputA.value), fetchMon(inputB.value)]);
      if (!a) {
        return showMsg(`Pokemon not found: "${inputA.value}".`);
      }
      if (!b) {
        return showMsg(`Pokemon not found: "${inputB.value}".`);
      }
      const verdict = window.PokeMath.checkBreeding(a, b);
      const stepsHTML = verdict.compatible
        ? `<div class="pokemon-info-grid team-kpis">` +
          `<div class="info-item"><span class="info-label">Egg Species</span><span class="info-value">${esc(verdict.eggParent)}</span></div>` +
          `<div class="info-item"><span class="info-label">Hatch Steps</span><span class="info-value mono">${verdict.hatchSteps.toLocaleString()}</span></div>` +
          `<div class="info-item"><span class="info-label">Flame Body</span><span class="info-value mono">${verdict.flameBodySteps.toLocaleString()}</span></div>` +
          `</div>`
        : '';

      resultEl.hidden = false;
      resultEl.innerHTML =
        `<div class="pokedle-reveal ${verdict.compatible ? 'is-win' : 'is-loss'}">` +
        `<div><h3>${verdict.compatible ? 'Compatible Pair!' : 'Not Compatible'}</h3><p>${esc(verdict.reason)}</p></div>` +
        `</div>` +
        stepsHTML +
        `<div class="breed-parents">${parentCard(a)}${parentCard(b)}</div>`;
    } catch {
      showMsg('Could not check breeding pair. Try again.');
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void checkPair();
  });

  document.querySelectorAll('.breed-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      inputA.value = btn.dataset.a;
      inputB.value = btn.dataset.b;
      void checkPair();
    });
  });

  void checkPair();
})();
