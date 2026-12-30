// Size Lineup: renders up to 6 Pokemon scaled proportionally to real height (m)
// next to a fixed 1.7 m trainer silhouette.
(function () {
  'use strict';

  const root = document.getElementById('size-root');
  if (!root) {
    return;
  }

  const TRAINER_HEIGHT = 1.7;
  const MAX_LINEUP = 6;
  const STAGE_MAX_PX = 310;

  const form = document.getElementById('size-form');
  const input = document.getElementById('size-input');
  const errorEl = document.getElementById('size-error');
  const stage = document.getElementById('size-stage');
  const ruler = document.getElementById('size-ruler');
  const chips = document.getElementById('size-chips');
  const clearBtn = document.getElementById('size-clear');

  let lineup = [];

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

  const showError = (msg) => {
    errorEl.textContent = msg;
    errorEl.hidden = !msg;
  };

  function renderRuler(maxH) {
    const steps = 4;
    ruler.replaceChildren();
    for (let i = steps; i >= 1; i--) {
      const m = (maxH * i) / steps;
      const tick = document.createElement('div');
      tick.className = 'ruler-tick mono';
      tick.style.bottom = `${(i / steps) * STAGE_MAX_PX}px`;
      tick.textContent = `${m >= 10 ? m.toFixed(0) : m.toFixed(1)} m`;
      ruler.append(tick);
    }
  }

  function render() {
    const maxH = Math.max(TRAINER_HEIGHT, ...lineup.map((p) => Number(p.height) || 0.1));
    const pxPerMeter = STAGE_MAX_PX / maxH;
    renderRuler(maxH);

    // Keep trainer element, rebuild Pokemon units
    const trainer = stage.querySelector('.size-trainer');
    const trainerSvg = trainer.querySelector('svg');
    trainerSvg.style.height = `${Math.max(24, Math.round(TRAINER_HEIGHT * pxPerMeter))}px`;
    stage.replaceChildren(trainer);

    lineup.forEach((p) => {
      const unit = document.createElement('a');
      unit.className = 'size-unit';
      unit.href = `/pokemon/${encodeURIComponent(p.name)}?back=%2Fsize`;

      const img = document.createElement('img');
      img.src = p.image || p.sprite || '';
      img.alt = p.displayName;
      img.style.height = `${Math.max(18, Math.round((Number(p.height) || 0.1) * pxPerMeter))}px`;

      const label = document.createElement('span');
      label.className = 'size-label';
      label.textContent = p.displayName;

      const h = document.createElement('span');
      h.className = 'size-height mono';
      h.textContent = `${p.height} m`;

      unit.append(img, label, h);
      stage.append(unit);
    });

    chips.replaceChildren(
      ...lineup.map((p) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `type-badge type-${p.types[0]} size-chip`;
        btn.textContent = `${p.displayName} (${p.height} m) ×`;
        btn.setAttribute('aria-label', `Remove ${p.displayName}`);
        btn.addEventListener('click', () => {
          lineup = lineup.filter((x) => x.name !== p.name);
          render();
        });
        return btn;
      })
    );
  }

  async function addPokemon(query) {
    const slug = query.trim().toLowerCase().replace(/\s+/g, '-');
    if (!slug) {
      return;
    }
    if (lineup.length >= MAX_LINEUP) {
      showError(`Lineup is full (${MAX_LINEUP} max). Remove one first.`);
      return;
    }
    showError('');
    try {
      const p = await fetchJSON(`/api/pokemon/${encodeURIComponent(slug)}`);
      if (!p) {
        showError(`No Pokemon found for "${query}".`);
        return;
      }
      if (lineup.some((x) => x.name === p.name)) {
        showError(`${p.displayName} is already on the stage.`);
        return;
      }
      lineup = [...lineup, p];
      input.value = '';
      render();
    } catch (err) {
      console.error('Failed to load Pokemon for size lineup:', err);
      showError('Could not load that Pokemon. Try again.');
    }
  }

  async function loadPreset(names) {
    showError('');
    try {
      const results = await Promise.all(
        names.map((n) => fetchJSON(`/api/pokemon/${encodeURIComponent(n)}`))
      );
      lineup = results.filter(Boolean).slice(0, MAX_LINEUP);
      render();
    } catch (err) {
      console.error('Failed to load preset:', err);
      showError('Preset could not be loaded.');
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void addPokemon(input.value);
  });

  clearBtn.addEventListener('click', () => {
    lineup = [];
    showError('');
    render();
  });

  document.querySelectorAll('.size-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      void loadPreset(btn.dataset.names.split(','));
    });
  });

  const qMon = new URLSearchParams(location.search).get('mon');
  const startSet = qMon
    ? [...new Set([qMon.trim().toLowerCase(), 'pikachu', 'charizard'])]
    : ['pikachu', 'charizard', 'snorlax'];
  render();
  void loadPreset(startSet);
})();
