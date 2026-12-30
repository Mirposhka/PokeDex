// Interactive Pokemon Tier List Maker (S/A/B/C/D + Bench) with drag-and-drop,
// tap-to-place mobile support, localStorage persistence, and native Canvas PNG export.
(function () {
  'use strict';

  const root = document.getElementById('tier-root');
  if (!root) {
    return;
  }

  const TIER_KEY = 'pokedex:tierlist';
  const TIERS = [
    { id: 'S', color: '#ef4444' },
    { id: 'A', color: '#f97316' },
    { id: 'B', color: '#eab308' },
    { id: 'C', color: '#22c55e' },
    { id: 'D', color: '#3b82f6' }
  ];

  const boardEl = document.getElementById('tier-board');
  const benchEl = document.getElementById('tier-bench');
  const form = document.getElementById('tier-form');
  const input = document.getElementById('tier-input');
  const msgEl = document.getElementById('tier-msg');

  let pickedName = null;
  let items = [];

  try {
    const saved = JSON.parse(localStorage.getItem(TIER_KEY));
    if (Array.isArray(saved)) {
      items = saved.filter((x) => x && typeof x.name === 'string');
    }
  } catch {
    // start empty
  }

  const save = () => {
    try {
      localStorage.setItem(TIER_KEY, JSON.stringify(items));
    } catch {
      // session-only
    }
  };

  const slugify = (s) =>
    s
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  const showMsg = (text, isOk = false) => {
    msgEl.textContent = text;
    msgEl.classList.toggle('is-ok', isOk);
    msgEl.hidden = !text;
  };

  const fetchMon = async (q) => {
    const res = await fetch(`/api/pokemon/${encodeURIComponent(slugify(q))}`, {
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) {
      return null;
    }
    const body = await res.json();
    return body.success ? body.data : null;
  };

  function moveItem(name, tierId) {
    const target = items.find((x) => x.name === name);
    if (!target) {
      return;
    }
    target.tier = tierId;
    pickedName = null;
    save();
    render();
  }

  function makeCard(item) {
    const el = document.createElement('div');
    el.className = `tier-item${pickedName === item.name ? ' is-selected' : ''}`;
    el.draggable = true;
    el.dataset.name = item.name;
    el.title = `${item.displayName} — drag or tap a tier to move`;

    const img = document.createElement('img');
    img.src = item.image || item.sprite || '';
    img.alt = item.displayName;
    img.width = 64;
    img.height = 64;

    const rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'tier-rm';
    rm.textContent = '×';
    rm.setAttribute('aria-label', `Remove ${item.displayName}`);
    rm.addEventListener('click', (e) => {
      e.stopPropagation();
      items = items.filter((x) => x.name !== item.name);
      if (pickedName === item.name) {
        pickedName = null;
      }
      save();
      render();
    });

    el.addEventListener('click', (e) => {
      e.stopPropagation();
      pickedName = pickedName === item.name ? null : item.name;
      render();
    });

    el.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', item.name);
    });

    el.append(img, rm);
    return el;
  }

  function bindDropzone(zone) {
    zone.addEventListener('dragover', (e) => {
      e.preventDefault();
      zone.classList.add('is-over');
    });
    zone.addEventListener('dragleave', () => zone.classList.remove('is-over'));
    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('is-over');
      const name = e.dataTransfer.getData('text/plain');
      if (name) {
        moveItem(name, zone.dataset.tier);
      }
    });
    zone.addEventListener('click', () => {
      if (pickedName) {
        moveItem(pickedName, zone.dataset.tier);
      }
    });
  }

  function render() {
    boardEl.replaceChildren(
      ...TIERS.map((tier) => {
        const row = document.createElement('div');
        row.className = 'tier-row';

        const label = document.createElement('div');
        label.className = 'tier-label mono';
        label.style.background = tier.color;
        label.textContent = tier.id;

        const zone = document.createElement('div');
        zone.className = 'tier-dropzone';
        zone.dataset.tier = tier.id;
        items.filter((x) => x.tier === tier.id).forEach((item) => zone.append(makeCard(item)));
        bindDropzone(zone);

        row.append(label, zone);
        return row;
      })
    );

    benchEl.replaceChildren();
    items
      .filter((x) => !x.tier || x.tier === 'bench')
      .forEach((item) => benchEl.append(makeCard(item)));
  }

  async function addMany(names) {
    showMsg('Loading Pokemon…', true);
    const missing = [...new Set(names.map(slugify).filter(Boolean))].filter(
      (slug) => !items.some((x) => x.name === slug)
    );
    if (!missing.length) {
      showMsg('All selected Pokemon are already on the board.');
      return;
    }
    const fetched = await Promise.all(missing.map(fetchMon));
    const added = fetched.filter(Boolean).map((p) => ({
      name: p.name,
      displayName: p.displayName,
      image: p.image || p.sprite || '',
      sprite: p.sprite || '',
      tier: 'bench'
    }));
    items = [...items, ...added];
    save();
    render();
    showMsg(
      added.length ? `Added ${added.length} Pokemon to bench.` : 'No matching Pokemon found.',
      added.length > 0
    );
  }

  async function exportPNG() {
    const tile = 74;
    const pad = 10;
    const labelW = 76;
    const cols = Math.max(6, ...TIERS.map((t) => items.filter((x) => x.tier === t.id).length));
    const width = labelW + cols * (tile + pad) + pad * 2;
    const rowH = tile + pad * 2;
    const height = 46 + TIERS.length * rowH + pad;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('Pokedex Tier List', pad, 30);

    const loadImg = (url) =>
      new Promise((resolve) => {
        const im = new Image();
        im.crossOrigin = 'anonymous';
        im.onload = () => resolve(im);
        im.onerror = () => resolve(null);
        im.src = url;
      });

    for (let r = 0; r < TIERS.length; r++) {
      const t = TIERS[r];
      const y = 44 + r * rowH;
      ctx.fillStyle = t.color;
      ctx.fillRect(pad, y, labelW - pad, rowH - 4);
      ctx.fillStyle = '#18181b';
      ctx.font = 'bold 26px monospace';
      ctx.fillText(t.id, pad + 22, y + rowH / 2 + 8);

      ctx.fillStyle = '#27272a';
      ctx.fillRect(labelW, y, width - labelW - pad, rowH - 4);

      const rowItems = items.filter((x) => x.tier === t.id);
      for (let c = 0; c < rowItems.length; c++) {
        const x = labelW + pad + c * (tile + pad);
        const im = await loadImg(rowItems[c].image || rowItems[c].sprite);
        if (im) {
          ctx.drawImage(im, x, y + pad - 2, tile, tile);
        } else {
          ctx.fillStyle = '#3f3f46';
          ctx.fillRect(x, y + pad, tile, tile - 4);
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 11px sans-serif';
          ctx.fillText(rowItems[c].displayName.slice(0, 8), x + 4, y + rowH / 2);
        }
      }
    }

    try {
      const a = document.createElement('a');
      a.download = 'pokedex-tierlist.png';
      a.href = canvas.toDataURL('image/png');
      a.click();
      showMsg('Exported pokedex-tierlist.png.', true);
    } catch {
      showMsg('Browser blocked cross-origin PNG export.');
    }
  }

  bindDropzone(benchEl);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) {
      return;
    }
    input.value = '';
    await addMany([q]);
  });

  const readStoredList = (key) => {
    try {
      const v = JSON.parse(localStorage.getItem(key));
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  };

  document.getElementById('tier-import-team')?.addEventListener('click', () => {
    const t = readStoredList('pokedex:team');
    if (!t.length) {
      showMsg('Your team is empty — add Pokemon to your team first.');
      return;
    }
    void addMany(t);
  });
  document.getElementById('tier-import-favs')?.addEventListener('click', () => {
    const f = readStoredList('pokedex:favorites').slice(0, 12);
    if (!f.length) {
      showMsg('No favorites saved yet.');
      return;
    }
    void addMany(f);
  });
  document.getElementById('tier-starters')?.addEventListener('click', () => {
    void addMany([
      'bulbasaur',
      'charmander',
      'squirtle',
      'chikorita',
      'cyndaquil',
      'totodile',
      'treecko',
      'torchic',
      'mudkip'
    ]);
  });
  document.getElementById('tier-export')?.addEventListener('click', () => void exportPNG());
  document.getElementById('tier-clear')?.addEventListener('click', () => {
    items = [];
    pickedName = null;
    save();
    render();
    showMsg('Tier list cleared.');
  });

  render();
})();
