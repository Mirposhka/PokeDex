// Growth Rate & EXP Curve Explorer powered by PokeMath.GROWTH_RATES + expCurveSVG.
(function () {
  'use strict';

  const root = document.getElementById('exp-root');
  if (!root || !window.PokeMath) {
    return;
  }

  const tabsEl = document.getElementById('exp-rate-tabs');
  const chartEl = document.getElementById('exp-chart');
  const fromEl = document.getElementById('exp-from');
  const toEl = document.getElementById('exp-to');
  const needEl = document.getElementById('exp-needed');
  const totalEl = document.getElementById('exp-total');
  const subEl = document.getElementById('exp-sub');
  const monForm = document.getElementById('exp-mon-form');
  const monInput = document.getElementById('exp-mon-input');

  const RATES = window.PokeMath.GROWTH_RATES;
  const paramRate = new URLSearchParams(location.search).get('rate');
  let activeRate = RATES.some((r) => r.id === paramRate) ? paramRate : 'medium';

  const slugify = (s) =>
    s
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

  function render() {
    const meta = RATES.find((r) => r.id === activeRate) || RATES[2];
    tabsEl.replaceChildren(
      ...RATES.map((r) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `tool-btn exp-rate-btn${r.id === activeRate ? ' is-active' : ''}`;
        btn.setAttribute('aria-pressed', String(r.id === activeRate));
        btn.innerHTML = `<i class="radar-swatch" style="background:${r.color}"></i><span>${r.label}</span>`;
        btn.addEventListener('click', () => {
          activeRate = r.id;
          render();
        });
        return btn;
      })
    );

    chartEl.innerHTML = window.PokeMath.expCurveSVG(activeRate);

    const a = Math.max(1, Math.min(99, Number(fromEl.value) || 1));
    const b = Math.max(a + 1, Math.min(100, Number(toEl.value) || 50));
    const diff =
      window.PokeMath.expForLevel(activeRate, b) - window.PokeMath.expForLevel(activeRate, a);
    needEl.textContent = `${diff.toLocaleString()} EXP`;
    totalEl.textContent = `${meta.lv100.toLocaleString()} EXP`;
  }

  fromEl.addEventListener('input', render);
  toEl.addEventListener('input', render);

  async function matchMon(raw) {
    const slug = slugify(raw);
    if (!slug) {
      return;
    }
    try {
      const res = await fetch(`/api/pokemon/${encodeURIComponent(slug)}`, {
        headers: { Accept: 'application/json' }
      });
      if (!res.ok) {
        subEl.textContent = `No Pokemon found for "${raw}".`;
        return;
      }
      const body = await res.json();
      const mon = body.data;
      if (mon?.growthRate?.name && RATES.some((r) => r.id === mon.growthRate.name)) {
        activeRate = mon.growthRate.name;
        subEl.textContent = `${mon.displayName} uses the ${mon.growthRate.displayName} growth curve.`;
        render();
      } else {
        subEl.textContent = `Growth rate unavailable for ${mon?.displayName || raw}.`;
      }
    } catch {
      subEl.textContent = 'Could not look up that Pokemon right now.';
    }
  }

  monForm.addEventListener('submit', (e) => {
    e.preventDefault();
    void matchMon(monInput.value);
  });

  render();
  const qMon = new URLSearchParams(location.search).get('mon');
  if (qMon) {
    monInput.value = qMon;
    void matchMon(qMon);
  }
})();
