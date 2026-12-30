// Interactive Region Locations Explorer: live filter + inline wild encounter drawer via /api/location/:name.
(function () {
  'use strict';

  const root = document.getElementById('locations-root');
  if (!root) {
    return;
  }

  const filterInput = document.getElementById('loc-filter');
  const listEl = document.getElementById('loc-list');
  const detailEl = document.getElementById('loc-detail');
  const btns = [...listEl.querySelectorAll('.loc-btn')];

  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );

  filterInput?.addEventListener('input', () => {
    const q = filterInput.value.trim().toLowerCase();
    btns.forEach((btn) => {
      btn.hidden = Boolean(q && !btn.dataset.label.includes(q));
    });
  });

  async function inspectLocation(btn) {
    btns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    const slug = btn.dataset.loc;
    detailEl.innerHTML = `<p class="quick-view-loading">Loading ${esc(btn.textContent)}…</p>`;
    try {
      const res = await fetch(`/api/location/${encodeURIComponent(slug)}`, {
        headers: { Accept: 'application/json' }
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const body = await res.json();
      const data = body.data;
      if (!data.pokemon.length) {
        detailEl.innerHTML =
          `<h2>${esc(data.displayName)}</h2>` +
          `<p class="lookup-effect">No wild Pokemon encounter data recorded for this location.</p>`;
        return;
      }
      detailEl.innerHTML =
        `<h2>${esc(data.displayName)}</h2>` +
        `<p class="lab-subtitle">${data.pokemon.length} wild Pokemon found across ${data.areasCount} area${data.areasCount === 1 ? '' : 's'}.</p>` +
        `<div class="loc-mons">${data.pokemon
          .map(
            (p) =>
              `<a href="/pokemon/${encodeURIComponent(p.name)}?back=%2Flocations" class="loc-mon-row">` +
              `<strong>${esc(p.displayName)}</strong>` +
              `<span class="enc-games">${esc(p.games.join(', '))}</span></a>`
          )
          .join('')}</div>`;
    } catch {
      detailEl.innerHTML =
        '<p class="lab-empty">Could not load location encounters. Try again.</p>';
    }
  }

  listEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.loc-btn');
    if (btn) {
      void inspectLocation(btn);
    }
  });
})();
