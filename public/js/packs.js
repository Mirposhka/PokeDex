// Booster Pack Opener: 5 flip-cards per pack with BST-based rarity + Shiny Secret Rares.
(function () {
  'use strict';

  const root = document.getElementById('packs-root');
  if (!root) {
    return;
  }

  const CAUGHT_KEY = 'pokedex:caught';
  const PACK_SIZE = 5;
  const SHINY_ODDS = 1 / 16;

  const regionSelect = document.getElementById('pack-region');
  const openBtn = document.getElementById('pack-open');
  const revealAllBtn = document.getElementById('pack-reveal-all');
  const catchAllBtn = document.getElementById('pack-catch-all');
  const msgEl = document.getElementById('pack-msg');
  const gridEl = document.getElementById('pack-grid');

  let totalSpecies = null;
  let currentPulls = [];

  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const bst = (p) => (window.PokeMath ? window.PokeMath.bst(p) : 0);

  const showMsg = (text, isOk = false) => {
    msgEl.textContent = text;
    msgEl.classList.toggle('is-ok', isOk);
    msgEl.hidden = !text;
  };

  const fetchJSON = async (url) => {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      return null;
    }
    const body = await res.json();
    return body.success ? body.data : null;
  };

  const playCry = (url) => {
    if (!url) {
      return;
    }
    try {
      new Audio(url).play().catch(() => {});
    } catch {
      // blocked
    }
  };

  function classifyRarity(p, shiny) {
    if (shiny) {
      return { id: 'secret', label: 'SHINY SECRET' };
    }
    const total = bst(p);
    if (total >= 560) {
      return { id: 'holo', label: 'HOLO RARE' };
    }
    if (total >= 475) {
      return { id: 'rare', label: 'RARE' };
    }
    if (total >= 360) {
      return { id: 'uncommon', label: 'UNCOMMON' };
    }
    return { id: 'common', label: 'COMMON' };
  }

  function flipCard(cardEl, pull) {
    if (cardEl.classList.contains('is-flipped')) {
      return;
    }
    cardEl.classList.add('is-flipped');
    cardEl.setAttribute('aria-pressed', 'true');
    playCry(pull.cryUrl);
  }

  function renderPack() {
    gridEl.replaceChildren(
      ...currentPulls.map((pull) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `pack-card rarity-${pull.rarity.id} type-${pull.types[0]}`;
        card.setAttribute('aria-pressed', 'false');
        card.setAttribute('aria-label', 'Flip booster card');
        const imgSrc =
          pull.shiny && pull.shinySprite ? pull.shinySprite : pull.image || pull.sprite || '';
        card.innerHTML =
          `<span class="pack-back">` +
          `<span class="pack-back-ball" aria-hidden="true"></span>` +
          `<span class="mono">TAP TO FLIP</span>` +
          `</span>` +
          `<span class="pack-front">` +
          `<span class="pack-rarity mono">${esc(pull.rarity.label)}</span>` +
          `<img src="${esc(imgSrc)}" alt="${esc(pull.displayName)}" width="128" height="128" class="${pull.shiny ? 'is-pixelated' : ''}">` +
          `<strong class="pack-name">${esc(pull.displayName)}</strong>` +
          `<span class="pokemon-types">${pull.types.map((t) => `<span class="type-badge type-${esc(t)}">${esc(t)}</span>`).join('')}</span>` +
          `<span class="mono pack-bst">BST ${bst(pull)}</span>` +
          `</span>`;
        card.addEventListener('click', () => flipCard(card, pull));
        return card;
      })
    );
    revealAllBtn.hidden = false;
    catchAllBtn.hidden = false;
  }

  async function openPack() {
    openBtn.disabled = true;
    revealAllBtn.hidden = true;
    catchAllBtn.hidden = true;
    showMsg('Tearing open booster pack…', true);

    try {
      const region = regionSelect.value;
      let ids = [];
      if (region === 'all') {
        if (!totalSpecies) {
          totalSpecies = (await fetchJSON('/api/species-count'))?.count || 1025;
        }
        const set = new Set();
        while (set.size < PACK_SIZE) {
          set.add(String(1 + Math.floor(Math.random() * totalSpecies)));
        }
        ids = [...set];
      } else {
        const page1 = await fetchJSON(
          `/api/generations/${encodeURIComponent(region)}?page=1&limit=24`
        );
        if (!page1 || !page1.totalPages) {
          throw new Error('Could not load region pack');
        }
        const randomPage = 1 + Math.floor(Math.random() * page1.totalPages);
        const pageData =
          randomPage === 1
            ? page1
            : await fetchJSON(
                `/api/generations/${encodeURIComponent(region)}?page=${randomPage}&limit=24`
              );
        const pool = [...(pageData?.pokemon || page1.pokemon)].sort(() => Math.random() - 0.5);
        ids = pool.slice(0, PACK_SIZE).map((p) => p.name);
      }

      const raw = await Promise.all(
        ids.map((id) => fetchJSON(`/api/pokemon/${encodeURIComponent(id)}`))
      );
      currentPulls = raw.filter(Boolean).map((p) => {
        const shiny = Math.random() < SHINY_ODDS && Boolean(p.shinySprite);
        return { ...p, shiny, rarity: classifyRarity(p, shiny) };
      });
      if (!currentPulls.length) {
        throw new Error('Empty pack');
      }
      showMsg('');
      renderPack();
    } catch {
      showMsg('Could not open a pack right now. Try again.');
    } finally {
      openBtn.disabled = false;
    }
  }

  openBtn.addEventListener('click', () => void openPack());

  revealAllBtn.addEventListener('click', () => {
    const cards = [...gridEl.querySelectorAll('.pack-card')];
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    cards
      .filter((card) => !card.classList.contains('is-flipped'))
      .forEach((card, step) => {
        const idx = cards.indexOf(card);
        if (reduce) {
          flipCard(card, currentPulls[idx]);
        } else {
          window.setTimeout(() => flipCard(card, currentPulls[idx]), step * 95);
        }
      });
  });

  catchAllBtn.addEventListener('click', () => {
    if (!currentPulls.length) {
      return;
    }
    try {
      const existing = JSON.parse(localStorage.getItem(CAUGHT_KEY));
      const clean = Array.isArray(existing) ? existing.filter((x) => typeof x === 'string') : [];
      const merged = [...new Set([...clean, ...currentPulls.map((p) => p.name)])];
      const added = merged.length - clean.length;
      localStorage.setItem(CAUGHT_KEY, JSON.stringify(merged));
      showMsg(
        added
          ? `Added ${added} new Pokemon to your caught list!`
          : 'All 5 pulls were already in your caught list.',
        true
      );
    } catch {
      showMsg('Could not save caught list.');
    }
  });
})();
