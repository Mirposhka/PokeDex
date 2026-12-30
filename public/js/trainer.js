// Trainer Card: aggregates localStorage progress across all Pokedex features
// with milestone badges and validated JSON export/import/reset.
(function () {
  'use strict';

  const root = document.getElementById('trainer-root');
  if (!root) {
    return;
  }

  const LIST_KEYS = [
    'pokedex:caught',
    'pokedex:favorites',
    'pokedex:team',
    'pokedex:recent',
    'pokedex:compare'
  ];
  const SCORE_KEYS = ['pokedex:quiz', 'pokedex:duel', 'pokedex:safari'];
  const EXTRA_KEYS = [
    'pokedex:hunts',
    'pokedex:hunt:active',
    'pokedex:pokedle:daily',
    'pokedex:nuzlocke',
    'pokedex:tierlist',
    'pokedex:battle',
    'pokedex:cries',
    'pokedex:notes',
    'pokedex:trainer:name',
    'pokedex:theme'
  ];
  const ALL_KEYS = [...LIST_KEYS, ...SCORE_KEYS, ...EXTRA_KEYS, 'pokedex:view'];

  const msgEl = document.getElementById('trainer-msg');
  const compEl = document.getElementById('trainer-completion');
  const barFill = document.getElementById('trainer-bar-fill');
  const kpisEl = document.getElementById('trainer-kpis');
  const badgesEl = document.getElementById('trainer-badges');
  const listsEl = document.getElementById('trainer-lists');
  const nameInput = document.getElementById('trainer-name-input');
  const pngBtn = document.getElementById('trainer-png');
  const exportBtn = document.getElementById('trainer-export');
  const importInput = document.getElementById('trainer-import');
  const resetBtn = document.getElementById('trainer-reset');

  let totalPokemon = null;

  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
  const readJSON = (key, fallback) => {
    try {
      const v = JSON.parse(localStorage.getItem(key));
      return v ?? fallback;
    } catch {
      return fallback;
    }
  };
  const readList = (key) => {
    const v = readJSON(key, []);
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  };
  const readScore = (key) => {
    const v = readJSON(key, {});
    return {
      streak: typeof v?.streak === 'number' && Number.isFinite(v.streak) ? v.streak : 0,
      best: typeof v?.best === 'number' && Number.isFinite(v.best) ? v.best : 0
    };
  };

  const showMsg = (text, isError = false) => {
    msgEl.textContent = text;
    msgEl.classList.toggle('is-ok', !isError);
    msgEl.hidden = !text;
  };

  const readNotes = () => {
    const v = readJSON('pokedex:notes', {});
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  };

  const getTrainerName = () => {
    try {
      return localStorage.getItem('pokedex:trainer:name') || '';
    } catch {
      return '';
    }
  };

  const computeBadges = ({ caught, favs, team, quiz, duel }) => [
    { name: 'Starter', rule: 'Catch 1 Pokemon', ok: caught.length >= 1 },
    { name: 'Collector', rule: 'Catch 10 Pokemon', ok: caught.length >= 10 },
    { name: 'Ace Trainer', rule: 'Catch 50 Pokemon', ok: caught.length >= 50 },
    { name: 'Dex Master', rule: 'Catch 150 Pokemon', ok: caught.length >= 150 },
    { name: 'Squad Ready', rule: 'Fill 6/6 Team', ok: team.length >= 6 },
    { name: 'Super Fan', rule: '5+ Favorites', ok: favs.length >= 5 },
    { name: 'Quiz Whiz', rule: 'Quiz best 5+', ok: quiz.best >= 5 },
    { name: 'Duelist', rule: 'Duel best 5+', ok: duel.best >= 5 }
  ];

  function render() {
    const caught = readList('pokedex:caught');
    const favs = readList('pokedex:favorites');
    const team = readList('pokedex:team');
    const quiz = readScore('pokedex:quiz');
    const duel = readScore('pokedex:duel');
    const safari = readScore('pokedex:safari');
    const battle = readJSON('pokedex:battle', { wins: 0, losses: 0, defeated: [] });
    const hunts = readJSON('pokedex:hunts', []);
    const notes = readNotes();
    const shinyCount = Array.isArray(hunts) ? hunts.length : 0;

    if (nameInput && nameInput.value !== getTrainerName()) {
      nameInput.value = getTrainerName();
    }

    const total = totalPokemon || Math.max(caught.length, 1);
    const pct = totalPokemon ? Math.round((caught.length / total) * 1000) / 10 : 0;
    compEl.textContent = totalPokemon
      ? `${caught.length} / ${total} (${pct}%)`
      : `${caught.length} caught`;
    barFill.style.width = `${totalPokemon ? pct : 0}%`;

    kpisEl.innerHTML =
      `<div class="info-item"><span class="info-label">Caught</span><span class="info-value mono">${caught.length}</span></div>` +
      `<div class="info-item"><span class="info-label">Favorites</span><span class="info-value mono">${favs.length}</span></div>` +
      `<div class="info-item"><span class="info-label">Team</span><span class="info-value mono">${team.length}/6</span></div>` +
      `<div class="info-item"><span class="info-label">Shinies</span><span class="info-value mono">${shinyCount}</span></div>` +
      `<div class="info-item"><span class="info-label">Battle W/L</span><span class="info-value mono">${battle.wins || 0}/${battle.losses || 0}</span></div>` +
      `<div class="info-item"><span class="info-label">Quiz Best</span><span class="info-value mono">${quiz.best}</span></div>` +
      `<div class="info-item"><span class="info-label">Duel Best</span><span class="info-value mono">${duel.best}</span></div>` +
      `<div class="info-item"><span class="info-label">Safari Streak</span><span class="info-value mono">${safari.streak}</span></div>`;

    const badges = computeBadges({ caught, favs, team, quiz, duel });

    badgesEl.replaceChildren(
      ...badges.map((b) => {
        const card = document.createElement('div');
        card.className = `trainer-badge${b.ok ? ' is-earned' : ''}`;
        const title = document.createElement('strong');
        title.textContent = b.name;
        const rule = document.createElement('small');
        rule.textContent = b.rule;
        card.append(title, rule);
        return card;
      })
    );

    const makeSection = (title, items, href) => {
      const box = document.createElement('div');
      box.className = 'lab-bucket';
      const head = document.createElement('h3');
      head.textContent = title;
      if (href) {
        const link = document.createElement('a');
        link.href = href;
        link.className = 'clear-search';
        link.textContent = 'Open →';
        head.append(link);
      }
      box.append(head);
      if (!items.length) {
        const empty = document.createElement('p');
        empty.className = 'lookup-effect';
        empty.textContent = 'Nothing saved yet.';
        box.append(empty);
      } else {
        const list = document.createElement('div');
        list.className = 'moves-list';
        items.slice(0, 24).forEach((name) => {
          const a = document.createElement('a');
          a.className = 'move-chip lookup-link';
          a.href = `/pokemon/${encodeURIComponent(name)}?back=%2Ftrainer`;
          a.textContent = cap(name.replace(/-/g, ' '));
          list.append(a);
        });
        box.append(list);
      }
      return box;
    };

    const notesBox = document.createElement('div');
    notesBox.className = 'lab-bucket';
    const notesEntries = Object.entries(notes);
    const notesHead = document.createElement('h3');
    notesHead.textContent = `Pokemon Notes (${notesEntries.length})`;
    notesBox.append(notesHead);
    if (!notesEntries.length) {
      const empty = document.createElement('p');
      empty.className = 'lookup-effect';
      empty.textContent = 'No personal notes yet — open any Pokemon page to add notes & tags.';
      notesBox.append(empty);
    } else {
      const nList = document.createElement('div');
      nList.className = 'notes-summary-list';
      notesEntries.slice(0, 12).forEach(([slug, entry]) => {
        const row = document.createElement('a');
        row.className = 'loc-mon-row';
        row.href = `/pokemon/${encodeURIComponent(slug)}?back=%2Ftrainer`;
        const left = document.createElement('strong');
        left.textContent = cap(slug.replace(/-/g, ' '));
        const right = document.createElement('span');
        right.className = 'enc-games';
        const tagsStr =
          Array.isArray(entry.tags) && entry.tags.length ? `[${entry.tags.join(', ')}] ` : '';
        right.textContent = `${tagsStr}${entry.text || ''}`.trim();
        row.append(left, right);
        nList.append(row);
      });
      notesBox.append(nList);
    }

    listsEl.replaceChildren(
      makeSection(`Team (${team.length}/6)`, team, '/team'),
      makeSection(`Favorites (${favs.length})`, favs, '/?favorites=1'),
      makeSection(`Caught (${caught.length})`, caught, '/?caught=1'),
      notesBox
    );
  }

  async function exportCardPNG() {
    const caught = readList('pokedex:caught');
    const favs = readList('pokedex:favorites');
    const team = readList('pokedex:team');
    const quiz = readScore('pokedex:quiz');
    const duel = readScore('pokedex:duel');
    const battle = readJSON('pokedex:battle', { wins: 0, losses: 0 });
    const hunts = readJSON('pokedex:hunts', []);
    const shinyCount = Array.isArray(hunts) ? hunts.length : 0;
    const badges = computeBadges({ caught, favs, team, quiz, duel });
    const trainerName = getTrainerName().trim() || 'Pokedex Trainer';

    const w = 880;
    const h = 500;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Card frame & cream surface
    ctx.fillStyle = '#f4efe6';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#cc0022';
    ctx.fillRect(0, 0, w, 86);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 86, w, 5);

    // Pokedex lens + 3 LEDs
    ctx.beginPath();
    ctx.arc(46, 43, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#39b8e6';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#fff';
    ctx.stroke();

    ['#ff6b81', '#facc15', '#4ade80'].forEach((c, i) => {
      ctx.beginPath();
      ctx.arc(88 + i * 20, 26, 6, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
    });

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(trainerName, 155, 52);
    ctx.font = 'bold 15px monospace';
    ctx.fillText(`DEX ${caught.length}/${totalPokemon || 1025}`, w - 190, 50);

    // KPI boxes
    const kpis = [
      ['CAUGHT', String(caught.length)],
      ['SHINIES', String(shinyCount)],
      ['BATTLE W/L', `${battle.wins || 0}/${battle.losses || 0}`],
      ['QUIZ BEST', String(quiz.best)],
      ['DUEL BEST', String(duel.best)]
    ];
    kpis.forEach(([lbl, val], i) => {
      const x = 28 + i * 168;
      ctx.fillStyle = '#fffdf9';
      ctx.fillRect(x, 112, 154, 70);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#18181b';
      ctx.strokeRect(x, 112, 154, 70);
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(lbl, x + 12, 134);
      ctx.fillStyle = '#18181b';
      ctx.font = 'bold 24px monospace';
      ctx.fillText(val, x + 12, 166);
    });

    // Team portraits (fetch sprites best-effort)
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('ACTIVE SQUAD', 28, 214);

    const loadImg = (url) =>
      new Promise((resolve) => {
        const im = new Image();
        im.crossOrigin = 'anonymous';
        im.onload = () => resolve(im);
        im.onerror = () => resolve(null);
        im.src = url;
      });

    const teamData = await Promise.all(
      team.slice(0, 6).map((slug) =>
        fetch(`/api/pokemon/${encodeURIComponent(slug)}`, {
          headers: { Accept: 'application/json' }
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((b) => (b?.success ? b.data : null))
          .catch(() => null)
      )
    );

    for (let i = 0; i < 6; i++) {
      const x = 28 + i * 140;
      const mon = teamData[i];
      ctx.fillStyle = '#fffdf9';
      ctx.fillRect(x, 224, 126, 132);
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, 224, 126, 132);
      if (mon) {
        const im = await loadImg(mon.image || mon.sprite || '');
        if (im) {
          ctx.drawImage(im, x + 18, 232, 90, 90);
        }
        ctx.fillStyle = '#18181b';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(mon.displayName.slice(0, 14), x + 10, 344);
      } else {
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 12px monospace';
        ctx.fillText(`SLOT 0${i + 1}`, x + 32, 294);
      }
    }

    // Earned badges strip
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`BADGES (${badges.filter((b) => b.ok).length}/8)`, 28, 392);
    badges.forEach((b, i) => {
      const x = 28 + i * 104;
      ctx.fillStyle = b.ok ? '#fef08a' : '#ebe5d9';
      ctx.fillRect(x, 404, 96, 56);
      ctx.strokeStyle = b.ok ? '#18181b' : '#94a3b8';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, 404, 96, 56);
      ctx.fillStyle = b.ok ? '#18181b' : '#64748b';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(b.name.slice(0, 11), x + 8, 430);
      ctx.font = '10px monospace';
      ctx.fillText(b.ok ? 'EARNED' : 'LOCKED', x + 8, 448);
    });

    try {
      const a = document.createElement('a');
      a.download = 'trainer-card.png';
      a.href = canvas.toDataURL('image/png');
      a.click();
      showMsg('Exported trainer-card.png.');
    } catch {
      showMsg('Browser blocked cross-origin PNG export.', true);
    }
  }

  nameInput?.addEventListener('input', () => {
    try {
      localStorage.setItem('pokedex:trainer:name', nameInput.value.trim());
    } catch {
      // session-only
    }
  });

  pngBtn?.addEventListener('click', () => void exportCardPNG());

  exportBtn.addEventListener('click', () => {
    const payload = { version: 1, exportedAt: new Date().toISOString(), data: {} };
    ALL_KEYS.forEach((key) => {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        try {
          payload.data[key] = JSON.parse(raw);
        } catch {
          payload.data[key] = raw;
        }
      }
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pokedex-backup.json';
    a.click();
    URL.revokeObjectURL(url);
    showMsg('Backup exported as pokedex-backup.json.');
  });

  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    importInput.value = '';
    if (!file) {
      return;
    }
    try {
      const parsed = JSON.parse(await file.text());
      const data = parsed?.data;
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Invalid backup format');
      }
      LIST_KEYS.forEach((key) => {
        if (Array.isArray(data[key])) {
          const clean = [...new Set(data[key].filter((x) => typeof x === 'string'))];
          localStorage.setItem(
            key,
            JSON.stringify(key === 'pokedex:team' ? clean.slice(0, 6) : clean)
          );
        }
      });
      SCORE_KEYS.forEach((key) => {
        const val = data[key];
        if (val && typeof val === 'object' && !Array.isArray(val)) {
          const streak =
            typeof val.streak === 'number' && val.streak >= 0 ? Math.floor(val.streak) : 0;
          const best = typeof val.best === 'number' && val.best >= 0 ? Math.floor(val.best) : 0;
          localStorage.setItem(
            key,
            JSON.stringify(key === 'pokedex:safari' ? { streak } : { streak, best })
          );
        }
      });
      if (data['pokedex:view'] === 'grid' || data['pokedex:view'] === 'list') {
        localStorage.setItem('pokedex:view', data['pokedex:view']);
      }
      if (data['pokedex:theme'] === 'dark' || data['pokedex:theme'] === 'light') {
        localStorage.setItem('pokedex:theme', data['pokedex:theme']);
        document.documentElement.dataset.theme = data['pokedex:theme'];
      }
      if (Array.isArray(data['pokedex:hunts'])) {
        const cleanHunts = data['pokedex:hunts'].filter(
          (h) => h && typeof h.name === 'string' && typeof h.count === 'number'
        );
        localStorage.setItem('pokedex:hunts', JSON.stringify(cleanHunts));
      }
      const activeHunt = data['pokedex:hunt:active'];
      if (activeHunt && typeof activeHunt === 'object' && typeof activeHunt.name === 'string') {
        localStorage.setItem(
          'pokedex:hunt:active',
          JSON.stringify({
            name: activeHunt.name,
            displayName:
              typeof activeHunt.displayName === 'string' ? activeHunt.displayName : activeHunt.name,
            image: typeof activeHunt.image === 'string' ? activeHunt.image : '',
            shiny: typeof activeHunt.shiny === 'string' ? activeHunt.shiny : '',
            count: Math.max(0, Math.floor(Number(activeHunt.count) || 0)),
            odds: Math.max(1, Math.floor(Number(activeHunt.odds) || 4096))
          })
        );
      }
      const daily = data['pokedex:pokedle:daily'];
      if (
        daily &&
        typeof daily === 'object' &&
        typeof daily.date === 'string' &&
        Array.isArray(daily.guesses)
      ) {
        localStorage.setItem(
          'pokedex:pokedle:daily',
          JSON.stringify({
            date: daily.date,
            targetId: Number(daily.targetId) || 1,
            guesses: daily.guesses.filter((g) => typeof g === 'string'),
            done: Boolean(daily.done)
          })
        );
      }
      const nuz = data['pokedex:nuzlocke'];
      if (nuz && typeof nuz === 'object' && Array.isArray(nuz.runs)) {
        const cleanRuns = nuz.runs
          .filter((r) => r && typeof r.id === 'string' && Array.isArray(r.encounters))
          .map((r) => ({
            id: r.id,
            name: typeof r.name === 'string' ? r.name : 'Run',
            region: typeof r.region === 'string' ? r.region : 'Kanto',
            badges:
              Array.isArray(r.badges) && r.badges.length === 8
                ? r.badges.map(Boolean)
                : Array(8).fill(false),
            encounters: r.encounters.filter((e) => e && typeof e.route === 'string')
          }));
        if (cleanRuns.length) {
          localStorage.setItem(
            'pokedex:nuzlocke',
            JSON.stringify({
              activeId: typeof nuz.activeId === 'string' ? nuz.activeId : cleanRuns[0].id,
              runs: cleanRuns
            })
          );
        }
      } else if (nuz && typeof nuz === 'object' && Array.isArray(nuz.encounters)) {
        localStorage.setItem(
          'pokedex:nuzlocke',
          JSON.stringify({
            region: typeof nuz.region === 'string' ? nuz.region : 'Kanto',
            badges:
              Array.isArray(nuz.badges) && nuz.badges.length === 8
                ? nuz.badges.map(Boolean)
                : Array(8).fill(false),
            encounters: nuz.encounters.filter((e) => e && typeof e.route === 'string')
          })
        );
      }
      if (Array.isArray(data['pokedex:tierlist'])) {
        const cleanTiers = data['pokedex:tierlist'].filter((t) => t && typeof t.name === 'string');
        localStorage.setItem('pokedex:tierlist', JSON.stringify(cleanTiers));
      }
      const btl = data['pokedex:battle'];
      if (btl && typeof btl === 'object') {
        localStorage.setItem(
          'pokedex:battle',
          JSON.stringify({
            wins: Math.max(0, Math.floor(Number(btl.wins) || 0)),
            losses: Math.max(0, Math.floor(Number(btl.losses) || 0)),
            defeated: Array.isArray(btl.defeated)
              ? btl.defeated.filter((x) => typeof x === 'string')
              : []
          })
        );
      }
      const cr = data['pokedex:cries'];
      if (cr && typeof cr === 'object' && typeof cr.best === 'number') {
        localStorage.setItem(
          'pokedex:cries',
          JSON.stringify({ best: Math.max(0, Math.floor(cr.best)) })
        );
      }
      if (
        data['pokedex:notes'] &&
        typeof data['pokedex:notes'] === 'object' &&
        !Array.isArray(data['pokedex:notes'])
      ) {
        const cleanNotes = {};
        Object.entries(data['pokedex:notes']).forEach(([k, v]) => {
          if (typeof k === 'string' && v && typeof v === 'object') {
            cleanNotes[k] = {
              text: typeof v.text === 'string' ? v.text.slice(0, 1000) : '',
              tags: Array.isArray(v.tags) ? v.tags.filter((t) => typeof t === 'string') : []
            };
          }
        });
        localStorage.setItem('pokedex:notes', JSON.stringify(cleanNotes));
      }
      if (typeof data['pokedex:trainer:name'] === 'string') {
        localStorage.setItem('pokedex:trainer:name', data['pokedex:trainer:name'].slice(0, 24));
      }
      render();
      showMsg('Backup imported successfully.');
    } catch {
      showMsg('Import failed: invalid Pokedex backup JSON.', true);
    }
  });

  resetBtn.addEventListener('click', () => {
    if (!window.confirm('Clear all caught Pokemon, favorites, team, and game streaks?')) {
      return;
    }
    ALL_KEYS.forEach((key) => localStorage.removeItem(key));
    render();
    showMsg('All local Pokedex data cleared.');
  });

  render();
  fetch('/api/species-count', { headers: { Accept: 'application/json' } })
    .then((r) => r.json())
    .then((body) => {
      if (body?.success && body.data?.count) {
        totalPokemon = body.data.count;
        render();
      }
    })
    .catch(() => {});
})();
