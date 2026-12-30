// Progressive enhancement for list, detail, and quiz views.
// Without JS all server-rendered routes remain functional.
(function () {
  'use strict';

  const grid = document.getElementById('pokemon-grid');
  const searchInput = document.getElementById('search-input');

  const esc = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
  const statTier = (v) =>
    v >= 130 ? 'elite' : v >= 100 ? 'high' : v >= 70 ? 'mid' : v >= 50 ? 'fair' : 'low';
  const calcBST = (stats) => (stats || []).reduce((sum, s) => sum + Number(s.value || 0), 0);

  const ICONS = {
    heart:
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>',
    ball: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h6m6 0h6"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>',
    sound:
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>',
    sparkle:
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 2 2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2Z"/></svg>',
    compare:
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>'
  };

  const KEYS = {
    fav: 'pokedex:favorites',
    team: 'pokedex:team',
    quiz: 'pokedex:quiz',
    view: 'pokedex:view',
    caught: 'pokedex:caught',
    recent: 'pokedex:recent',
    compare: 'pokedex:compare'
  };

  function readList(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return Array.isArray(value) ? value.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }

  function writeList(key, list) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch {
      // storage unavailable - session-only fallback
    }
  }

  function toggleInList(key, name, max = Infinity) {
    const list = readList(key);
    if (list.includes(name)) {
      writeList(
        key,
        list.filter((item) => item !== name)
      );
    } else if (list.length < max) {
      writeList(key, [...list, name]);
      warmOfflineEntry(name);
    }
  }

  const warmedSlugs = new Set();
  function warmOfflineEntry(slug) {
    if (!slug || warmedSlugs.has(slug) || navigator.onLine === false) {
      return;
    }
    warmedSlugs.add(slug);
    fetchData(`/api/pokemon/${encodeURIComponent(slug)}`)
      .then((p) => {
        const art = p?.image || p?.sprite;
        if (art) {
          const im = new Image();
          im.src = art;
        }
      })
      .catch(() => {});
  }

  let toastTimer = null;
  function showToast(message) {
    const el = document.getElementById('dex-toast');
    if (!el || !message) {
      return;
    }
    clearTimeout(toastTimer);
    el.textContent = message;
    el.hidden = false;
    el.classList.add('is-visible');
    toastTimer = setTimeout(() => {
      el.classList.remove('is-visible');
      toastTimer = setTimeout(() => {
        el.hidden = true;
      }, 180);
    }, 2000);
  }

  function playCry(url, stageEl) {
    if (!url) {
      return;
    }
    try {
      const audio = new Audio(url);
      const stop = () => {
        document.body.classList.remove('is-speaking');
        stageEl?.classList.remove('is-speaking');
      };
      document.body.classList.add('is-speaking');
      stageEl?.classList.add('is-speaking');
      const fallback = setTimeout(stop, 1600);
      const done = () => {
        clearTimeout(fallback);
        stop();
      };
      audio.addEventListener('ended', done, { once: true });
      audio.addEventListener('error', done, { once: true });
      audio.play().catch(done);
    } catch {
      // audio unavailable
    }
  }

  async function fetchData(url, signal) {
    const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const body = await res.json();
    if (!body.success) {
      throw new Error(body.error || 'Request failed');
    }
    return body.data;
  }

  // Share a single species-count request per page load (contiguous 1..1025 species IDs)
  let totalCountPromise = null;
  function getTotalCount() {
    if (!totalCountPromise) {
      totalCountPromise = fetchData('/api/species-count').then((d) => d.count || 1025);
    }
    return totalCountPromise;
  }

  function syncCompareButtons() {
    const selected = readList(KEYS.compare);
    document.querySelectorAll('.compare-toggle').forEach((button) => {
      const isSelected = selected.includes(button.dataset.name);
      const full = !isSelected && selected.length >= 2;
      button.disabled = full;
      button.setAttribute('aria-pressed', String(isSelected));
      button.textContent = isSelected ? 'In Compare' : full ? 'Compare Full (2/2)' : 'Compare';
    });
  }

  const formatSlug = (s) =>
    String(s || '')
      .split('-')
      .map(cap)
      .join(' ');

  let cachedNames = null;
  let namesPromise = null;
  function ensurePokemonNames() {
    if (cachedNames) {
      return Promise.resolve(cachedNames);
    }
    const CACHE_KEY = 'pokedex:names:v1';
    try {
      const stored = JSON.parse(sessionStorage.getItem(CACHE_KEY));
      if (Array.isArray(stored) && stored.length) {
        cachedNames = stored;
        return Promise.resolve(cachedNames);
      }
    } catch {
      // ignore storage errors
    }
    if (!namesPromise) {
      namesPromise = fetchData('/api/pokemon/names')
        .then((names) => {
          cachedNames = Array.isArray(names) ? names : [];
          try {
            sessionStorage.setItem(CACHE_KEY, JSON.stringify(cachedNames));
          } catch {
            // quota exceeded
          }
          return cachedNames;
        })
        .catch(() => []);
    }
    return namesPromise;
  }

  function toggleCompare(name) {
    const wasSelected = readList(KEYS.compare).includes(name);
    if (!wasSelected && readList(KEYS.compare).length >= 2) {
      showToast('Compare slot full (2/2)');
      return;
    }
    toggleInList(KEYS.compare, name, 2);
    const count = readList(KEYS.compare).length;
    showToast(
      wasSelected
        ? `Removed ${formatSlug(name)} from Compare`
        : `${formatSlug(name)} in Compare (${count}/2)`
    );
    syncCompareButtons();
    if (typeof syncCardBadges === 'function') {
      syncCardBadges();
    }
    if (typeof renderCompareBar === 'function') {
      renderCompareBar();
    }
  }

  function initDetailActions() {
    const img = document.getElementById('pokemon-img');
    const mediaBtns = [...document.querySelectorAll('.media-btn')];
    if (img && mediaBtns.length) {
      const activate = (btn) => {
        mediaBtns.forEach((x) => {
          const on = x === btn;
          x.hidden = false;
          x.setAttribute('aria-pressed', String(on));
          x.classList.toggle('active-media', on);
        });
        img.src = btn.dataset.src;
        img.classList.toggle('is-pixelated', btn.dataset.pixelated === 'true');
      };
      mediaBtns.forEach((btn) => btn.addEventListener('click', () => activate(btn)));
      activate(mediaBtns.find((b) => b.dataset.src === img.src) || mediaBtns[0]);
    }

    const stage = document.getElementById('specimen-stage');
    if (stage && stage.dataset.cryUrl) {
      stage.addEventListener('click', () => playCry(stage.dataset.cryUrl, stage));
    }

    document.querySelectorAll('.cry-btn').forEach((btn) => {
      btn.hidden = false;
      btn.addEventListener('click', () => playCry(btn.dataset.cryUrl, stage));
    });

    // Live Base / Lv.50 / Lv.100 Max stat preview powered by PokeMath.calcStatFull
    const statTabs = document.getElementById('stat-mode-tabs');
    const statRows = [...document.querySelectorAll('.stat-row[data-base]')];
    const bstBadge = document.getElementById('bst-badge');
    if (statTabs && statRows.length && window.PokeMath) {
      statTabs.hidden = false;
      const modeBtns = [...statTabs.querySelectorAll('.stat-mode-btn')];
      modeBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.dataset.statMode;
          modeBtns.forEach((b) => {
            const on = b === btn;
            b.classList.toggle('is-active', on);
            b.setAttribute('aria-pressed', String(on));
          });
          const scaleMax = mode === 'lv100' ? 560 : mode === 'lv50' ? 270 : 255;
          let sum = 0;
          statRows.forEach((row) => {
            const base = Number(row.dataset.base) || 0;
            const isHP = row.dataset.statName === 'HP';
            const val =
              mode === 'lv100'
                ? window.PokeMath.calcStatFull(base, {
                    level: 100,
                    iv: 31,
                    ev: 252,
                    isHP,
                    natureMult: isHP ? 1 : 1.1
                  })
                : mode === 'lv50'
                  ? window.PokeMath.calcStatFull(base, { level: 50, iv: 31, ev: 0, isHP })
                  : base;
            sum += val;
            const bar = row.querySelector('.stat-bar');
            const num = row.querySelector('.stat-value');
            if (bar) {
              bar.style.width = `${Math.min((val / scaleMax) * 100, 100)}%`;
              bar.setAttribute('aria-valuemax', String(scaleMax));
              bar.setAttribute('aria-valuenow', String(val));
            }
            if (num) {
              num.textContent = String(val);
            }
          });
          if (bstBadge) {
            const prefix = mode === 'lv100' ? 'Lv.100+' : mode === 'lv50' ? 'Lv.50' : 'BST';
            bstBadge.textContent = `${prefix} ${sum}`;
          }
        });
      });
    }

    const flavorSelect = document.getElementById('flavor-version');
    const flavorText = document.getElementById('flavor-text');
    const flavorData = document.getElementById('flavor-data');
    if (flavorSelect && flavorText && flavorData) {
      try {
        const entries = JSON.parse(flavorData.textContent);
        if (Array.isArray(entries) && entries.length) {
          flavorSelect.addEventListener('change', () => {
            const entry = entries[Number(flavorSelect.value)];
            if (entry) {
              flavorText.textContent = entry.text;
            }
          });
        }
      } catch {
        // invalid embedded JSON
      }
    }

    // Render inline SVG stat radar on detail page
    const radarEl = document.getElementById('stat-radar');
    if (radarEl && window.PokeMath) {
      try {
        const stats = JSON.parse(radarEl.dataset.stats || '[]');
        if (stats.length) {
          radarEl.innerHTML = window.PokeMath.statRadarSVG([{ stats, color: '#cc0022' }]);
        }
      } catch {
        // ignore invalid stats JSON
      }
    }

    // Toggle shiny sprites in Generation Sprite History gallery
    const histToggle = document.getElementById('history-shiny-toggle');
    if (histToggle) {
      histToggle.addEventListener('change', () => {
        document.querySelectorAll('#history-grid img').forEach((im) => {
          im.src = histToggle.checked ? im.dataset.shiny : im.dataset.normal;
        });
      });
    }

    // Full Learnset Tabs + live filter inside collapsible Moves list
    const learnTabs = [...document.querySelectorAll('.learn-tab')];
    const learnPanels = [...document.querySelectorAll('.learnset-panel')];
    if (learnTabs.length && learnPanels.length) {
      learnTabs.forEach((tab) => {
        tab.addEventListener('click', () => {
          const method = tab.dataset.method;
          learnTabs.forEach((t) => {
            const on = t === tab;
            t.classList.toggle('is-active', on);
            t.setAttribute('aria-selected', String(on));
          });
          learnPanels.forEach((p) => {
            p.hidden = p.dataset.method !== method;
          });
        });
      });
    }

    const movesFilter = document.getElementById('moves-filter');
    if (movesFilter) {
      const chips = [...document.querySelectorAll('.learnset-panel .move-chip')];
      movesFilter.addEventListener('input', () => {
        const q = movesFilter.value.trim().toLowerCase();
        chips.forEach((chip) => {
          chip.hidden = Boolean(q && !chip.dataset.move.includes(q));
        });
      });
    }

    const lookupFilter = document.getElementById('lookup-filter');
    if (lookupFilter) {
      lookupFilter.hidden = false;
      const chips = [...document.querySelectorAll('#lookup-pokemon-list .move-chip[data-mon]')];
      lookupFilter.addEventListener('input', () => {
        const q = lookupFilter.value.trim().toLowerCase();
        chips.forEach((chip) => {
          chip.hidden = Boolean(q && !chip.dataset.mon.includes(q));
        });
      });
    }

    // Personal Notes & Tags per Pokemon (persisted in pokedex:notes)
    const notesSec = document.getElementById('pokemon-notes-section');
    if (notesSec) {
      const NOTES_KEY = 'pokedex:notes';
      const slug = notesSec.dataset.name;
      const noteInput = document.getElementById('pokemon-note-input');
      const statusBadge = document.getElementById('notes-status');
      const tagBtns = [...notesSec.querySelectorAll('.note-tag-btn')];
      const saveBtn = document.getElementById('note-save-btn');
      const clearNoteBtn = document.getElementById('note-clear-btn');

      const readNotes = () => {
        try {
          const v = JSON.parse(localStorage.getItem(NOTES_KEY));
          return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
        } catch {
          return {};
        }
      };

      const writeNotes = (map) => {
        try {
          localStorage.setItem(NOTES_KEY, JSON.stringify(map));
        } catch {
          // session-only
        }
      };

      const existing = readNotes()[slug] || { text: '', tags: [] };
      let activeTags = Array.isArray(existing.tags) ? existing.tags : [];
      noteInput.value = typeof existing.text === 'string' ? existing.text : '';

      const syncTags = () => {
        tagBtns.forEach((btn) => {
          btn.setAttribute('aria-pressed', String(activeTags.includes(btn.dataset.tag)));
        });
      };

      const persist = (label) => {
        const all = readNotes();
        const text = noteInput.value.trim();
        if (!text && !activeTags.length) {
          delete all[slug];
        } else {
          all[slug] = { text, tags: activeTags };
        }
        writeNotes(all);
        if (statusBadge) {
          statusBadge.textContent = label;
        }
      };

      tagBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const tag = btn.dataset.tag;
          activeTags = activeTags.includes(tag)
            ? activeTags.filter((t) => t !== tag)
            : [...activeTags, tag];
          syncTags();
          persist('Saved');
        });
      });

      saveBtn?.addEventListener('click', () => persist('Saved'));
      clearNoteBtn?.addEventListener('click', () => {
        noteInput.value = '';
        activeTags = [];
        syncTags();
        persist('Cleared');
      });

      syncTags();
      if (existing.text || activeTags.length) {
        statusBadge.textContent = 'Saved';
      }
      notesSec.hidden = false;
    }

    // ArrowLeft / ArrowRight navigation between Pokemon entries
    const prevLink = document.getElementById('detail-prev');
    const nextLink = document.getElementById('detail-next');
    if (prevLink || nextLink) {
      document.addEventListener('keydown', (e) => {
        if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) {
          return;
        }
        const t = e.target;
        if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) {
          return;
        }
        if (e.key === 'ArrowLeft' && prevLink) {
          location.href = prevLink.href;
        } else if (e.key === 'ArrowRight' && nextLink) {
          location.href = nextLink.href;
        }
      });
    }

    const favToggle = document.getElementById('fav-toggle');
    const teamToggle = document.getElementById('team-toggle');
    const caughtToggle = document.getElementById('caught-toggle');
    const compareToggle = document.getElementById('compare-toggle');
    const name =
      (favToggle && favToggle.dataset.name) ||
      (teamToggle && teamToggle.dataset.name) ||
      (caughtToggle && caughtToggle.dataset.name) ||
      (compareToggle && compareToggle.dataset.name);
    if (!name) {
      return;
    }

    writeList(KEYS.recent, [name, ...readList(KEYS.recent).filter((n) => n !== name)].slice(0, 6));

    function updateButtons() {
      if (favToggle) {
        const on = readList(KEYS.fav).includes(name);
        favToggle.hidden = false;
        favToggle.classList.add('is-fav');
        favToggle.setAttribute('aria-pressed', String(on));
        favToggle.textContent = on ? 'Favorited' : 'Favorite';
      }
      if (teamToggle) {
        const team = readList(KEYS.team);
        const inTeam = team.includes(name);
        teamToggle.hidden = false;
        teamToggle.disabled = !inTeam && team.length >= 6;
        teamToggle.setAttribute('aria-pressed', String(inTeam));
        teamToggle.textContent = inTeam
          ? 'In Team'
          : team.length >= 6
            ? 'Team Full (6/6)'
            : 'Add to Team';
      }
      if (caughtToggle) {
        const on = readList(KEYS.caught).includes(name);
        caughtToggle.hidden = false;
        caughtToggle.classList.add('is-caught');
        caughtToggle.setAttribute('aria-pressed', String(on));
        caughtToggle.textContent = on ? 'Caught' : 'Mark Caught';
      }
      if (compareToggle) {
        compareToggle.hidden = false;
        syncCompareButtons();
      }
    }

    favToggle?.addEventListener('click', () => {
      toggleInList(KEYS.fav, name);
      const on = readList(KEYS.fav).includes(name);
      showToast(on ? `Favorited ${formatSlug(name)}` : `Unfavorited ${formatSlug(name)}`);
      updateButtons();
    });
    teamToggle?.addEventListener('click', () => {
      toggleInList(KEYS.team, name, 6);
      const team = readList(KEYS.team);
      showToast(
        team.includes(name)
          ? `${formatSlug(name)} added to Team (${team.length}/6)`
          : `Removed ${formatSlug(name)} from Team`
      );
      updateButtons();
    });
    caughtToggle?.addEventListener('click', () => {
      toggleInList(KEYS.caught, name);
      const on = readList(KEYS.caught).includes(name);
      showToast(on ? `Caught ${formatSlug(name)}!` : `Unmarked ${formatSlug(name)}`);
      updateButtons();
    });
    compareToggle?.addEventListener('click', () => toggleCompare(name));
    updateButtons();
  }

  function initQuiz() {
    const root = document.getElementById('quiz-root');
    if (!root) {
      return;
    }
    const stage = document.getElementById('quiz-stage');
    const img = document.getElementById('quiz-img');
    const audioCover = document.getElementById('quiz-audio-cover');
    const typeStage = document.getElementById('quiz-type-stage');
    const typeChoices = document.getElementById('quiz-type-choices');
    const titleEl = document.getElementById('quiz-title');
    const introEl = document.getElementById('quiz-intro');
    const modeBtns = [...document.querySelectorAll('.quiz-mode-btn')];
    const input = document.getElementById('quiz-guess');
    const form = document.getElementById('quiz-form');
    const cryBtn = document.getElementById('quiz-cry');
    const giveBtn = document.getElementById('quiz-giveup');
    const nextBtn = document.getElementById('quiz-next');
    const feedback = document.getElementById('quiz-feedback');
    const hint = document.getElementById('quiz-hint');
    const scoreEl = document.getElementById('quiz-score');
    let quizMode = 'silhouette';
    let quizChart = null;
    let typeAnswer = null;
    const norm = (s) =>
      String(s)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

    let score = { streak: 0, best: 0 };
    try {
      const stored = JSON.parse(localStorage.getItem(KEYS.quiz));
      if (stored && typeof stored.streak === 'number' && typeof stored.best === 'number') {
        score = stored;
      }
    } catch {
      // start fresh
    }
    let current = null;
    let attempts = 0;
    let resolved = false;

    const renderScore = () => {
      scoreEl.textContent = `Streak: ${score.streak} · Best: ${score.best}`;
    };
    const saveScore = () => {
      try {
        localStorage.setItem(KEYS.quiz, JSON.stringify(score));
      } catch {
        // session-only
      }
    };

    async function nextRound() {
      resolved = false;
      attempts = 0;
      current = null;
      feedback.textContent = 'Loading…';
      hint.hidden = true;
      hint.textContent = '';
      cryBtn.hidden = true;
      nextBtn.hidden = true;
      giveBtn.hidden = false;
      input.disabled = true;
      input.value = '';
      stage?.classList.remove('is-revealed');
      img.removeAttribute('src');
      img.classList.add('silhouette');
      img.hidden = quizMode !== 'silhouette';
      if (audioCover) {
        audioCover.hidden = quizMode !== 'cry';
      }
      if (typeStage) {
        typeStage.hidden = quizMode !== 'type';
      }
      if (typeChoices) {
        typeChoices.hidden = quizMode !== 'type';
        typeChoices.querySelectorAll('button').forEach((b) => {
          b.disabled = false;
        });
      }
      form.hidden = quizMode === 'type';
      if (titleEl) {
        titleEl.textContent =
          quizMode === 'type'
            ? 'Type Effectiveness Quiz'
            : quizMode === 'cry'
              ? 'Name That Cry!'
              : "Who's That Pokemon?";
      }
      if (introEl) {
        introEl.textContent =
          quizMode === 'type'
            ? 'Pick the exact damage multiplier for this attack against the defending types.'
            : quizMode === 'cry'
              ? 'Listen to the cry and guess the Pokemon.'
              : 'Identify the mystery Pokemon from its silhouette.';
      }
      img.alt = '';
      if (quizMode === 'type') {
        giveBtn.hidden = true;
        try {
          if (!quizChart) {
            quizChart = await fetchData('/api/type-chart');
          }
          const all = quizChart.types.map((t) => t.name);
          const pick = () => all[Math.floor(Math.random() * all.length)];
          const atk = pick();
          const def1 = pick();
          const def2 = Math.random() < 0.65 ? pick() : null;
          const defs = def2 && def2 !== def1 ? [def1, def2] : [def1];
          typeAnswer = defs.reduce((acc, d) => acc * (quizChart.matrix[atk]?.[d] ?? 1), 1);
          if (typeStage) {
            typeStage.innerHTML =
              `<div class="qt-row"><span class="qt-lbl mono">ATTACK</span><span class="type-badge type-${esc(atk)}">${esc(atk)}</span></div>` +
              `<span class="qt-arrow mono">&darr;</span>` +
              `<div class="qt-row"><span class="qt-lbl mono">DEFENDER</span>${defs.map((d) => `<span class="type-badge type-${esc(d)}">${esc(d)}</span>`).join(' ')}</div>`;
          }
          feedback.textContent = 'Choose the damage multiplier:';
        } catch {
          feedback.textContent = 'Could not load type chart. Try again.';
          nextBtn.hidden = false;
        }
        return;
      }
      try {
        const total = await getTotalCount();
        const id = 1 + Math.floor(Math.random() * total);
        current = await fetchData(`/api/pokemon/${id}`);
        img.src = current.image || current.sprite || '';
        input.disabled = false;
        if (quizMode === 'cry' && current.cryUrl) {
          cryBtn.hidden = false;
          playCry(current.cryUrl);
          feedback.textContent = 'Listen closely — which Pokemon is this?';
        } else {
          feedback.textContent = 'Who is that Pokemon?';
        }
        input.focus();
      } catch (err) {
        console.error('Failed to load quiz Pokemon:', err);
        feedback.textContent = 'Failed to load. Try the next Pokemon.';
        nextBtn.hidden = false;
        giveBtn.hidden = true;
      }
    }

    function reveal(message, correct) {
      resolved = true;
      img.hidden = false;
      if (audioCover) {
        audioCover.hidden = true;
      }
      img.classList.remove('silhouette');
      stage?.classList.add('is-revealed');
      img.alt = current.displayName;
      feedback.textContent = message;
      hint.textContent = `#${String(current.id).padStart(3, '0')} · ${current.types.map(cap).join(' / ')}`;
      hint.hidden = false;
      if (current.cryUrl) {
        playCry(current.cryUrl);
      }
      if (correct) {
        score.streak += 1;
        score.best = Math.max(score.best, score.streak);
      } else {
        score.streak = 0;
      }
      saveScore();
      renderScore();
      nextBtn.hidden = false;
      giveBtn.hidden = true;
      cryBtn.hidden = true;
      input.disabled = true;
      nextBtn.focus();
    }

    function guess() {
      if (!current || resolved) {
        return;
      }
      const value = norm(input.value);
      if (!value) {
        return;
      }
      if (value === norm(current.name) || value === norm(current.displayName)) {
        reveal(`Correct! It's ${current.displayName}.`, true);
        return;
      }
      attempts += 1;
      if (attempts === 1) {
        feedback.textContent = 'Not quite — try again!';
        hint.textContent = `Hint: ${current.types.map(cap).join(' / ')} type`;
        hint.hidden = false;
      } else {
        feedback.textContent = 'Still not quite!';
        hint.textContent = `Hint: ${current.types.map(cap).join(' / ')} type · Starts with "${current.displayName.charAt(0)}"`;
        hint.hidden = false;
        if (quizMode === 'cry') {
          img.hidden = false;
          if (audioCover) {
            audioCover.hidden = true;
          }
        }
        if (current.cryUrl) {
          cryBtn.hidden = false;
        }
      }
      input.select();
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      guess();
    });
    cryBtn?.addEventListener('click', () => playCry(current?.cryUrl));
    giveBtn.addEventListener('click', () => {
      if (current && !resolved) {
        reveal(`It was ${current.displayName}.`, false);
      }
    });
    typeChoices?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-mult]');
      if (!btn || resolved || typeAnswer === null) {
        return;
      }
      resolved = true;
      typeChoices.querySelectorAll('button').forEach((b) => {
        b.disabled = true;
      });
      const chosen = Number(btn.dataset.mult);
      const correct = chosen === typeAnswer;
      stage?.classList.add('is-revealed');
      if (correct) {
        score.streak += 1;
        score.best = Math.max(score.best, score.streak);
        feedback.textContent = `Correct! Exact multiplier is ${typeAnswer}×.`;
      } else {
        score.streak = 0;
        feedback.textContent = `Not quite — the multiplier was ${typeAnswer}× (you picked ${chosen}×).`;
      }
      saveScore();
      renderScore();
      nextBtn.hidden = false;
      nextBtn.focus();
    });

    nextBtn.addEventListener('click', () => void nextRound());
    modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.mode === quizMode) {
          return;
        }
        quizMode = btn.dataset.mode;
        modeBtns.forEach((b) => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', String(on));
        });
        void nextRound();
      });
    });

    renderScore();
    void nextRound();
  }

  function initJumpPalette() {
    const dlg = document.getElementById('jump-palette');
    const input = document.getElementById('jump-input');
    const listEl = document.getElementById('jump-list');
    const openBtn = document.getElementById('jump-open');
    if (!dlg || !input || !listEl) {
      return;
    }

    const STATIC_ITEMS = [
      { label: 'Browse Pokedex', tag: 'Page', href: '/' },
      { label: 'Team Builder', tag: 'Tool', href: '/team' },
      { label: 'Type Lab (18×18 Chart)', tag: 'Tool', href: '/types' },
      { label: 'Trainer Card & Backup', tag: 'Page', href: '/trainer' },
      { label: 'Move Dex (All Moves)', tag: 'Dex', href: '/moves' },
      { label: 'Ability Dex (All Abilities)', tag: 'Dex', href: '/abilities' },
      { label: 'Item Dex (All Items)', tag: 'Dex', href: '/items' },
      { label: 'Berry Dex', tag: 'Dex', href: '/berries' },
      { label: 'Region Locations & Routes', tag: 'Dex', href: '/locations' },
      { label: 'Growth Rate & EXP Curves', tag: 'Tool', href: '/exp' },
      { label: 'Speed Tier Comparator', tag: 'Tool', href: '/speed' },
      { label: 'Nature & IV/EV Stat Lab', tag: 'Tool', href: '/natures' },
      { label: 'Catch Rate Calculator', tag: 'Tool', href: '/catch' },
      { label: 'Breeding Checker', tag: 'Tool', href: '/breed' },
      { label: 'Tier List Maker', tag: 'Tool', href: '/tierlist' },
      { label: 'Nuzlocke Run Tracker', tag: 'Tool', href: '/nuzlocke' },
      { label: 'Booster Packs', tag: 'Play', href: '/packs' },
      { label: 'Pokemon Grid (3×3)', tag: 'Play', href: '/grid' },
      { label: 'Cry Soundboard & Marathon', tag: 'Play', href: '/cries' },
      { label: 'Starter Personality Quiz', tag: 'Play', href: '/starter' },
      { label: '3v3 Mini Battle & Gym Leaders', tag: 'Play', href: '/battle' },
      { label: 'Pokedle (Daily Puzzle)', tag: 'Play', href: '/pokedle' },
      { label: 'Shiny Hunt Counter', tag: 'Tool', href: '/hunt' },
      { label: 'Damage Calculator', tag: 'Tool', href: '/calc' },
      { label: 'Safari Zone', tag: 'Play', href: '/safari' },
      { label: 'Stat Duel (Higher/Lower)', tag: 'Play', href: '/duel' },
      { label: 'Quiz & Cry Audio', tag: 'Play', href: '/quiz' },
      { label: 'Size Lineup', tag: 'Tool', href: '/size' },
      ...['Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Unova', 'Kalos', 'Alola', 'Galar', 'Paldea'].map(
        (r, i) => ({ label: `${r} Region (Gen ${i + 1})`, tag: 'Region', href: `/gen/${i + 1}` })
      ),
      ...[
        'normal',
        'fire',
        'water',
        'electric',
        'grass',
        'ice',
        'fighting',
        'poison',
        'ground',
        'flying',
        'psychic',
        'bug',
        'rock',
        'ghost',
        'dragon',
        'dark',
        'steel',
        'fairy'
      ].map((t) => ({ label: `${cap(t)} Type`, tag: 'Type', href: `/type/${t}` }))
    ];

    let activeIdx = 0;
    let items = [];

    const slug = (s) =>
      s
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

    function renderItems() {
      const raw = input.value.trim();
      const q = raw.toLowerCase();
      const matched = q
        ? STATIC_ITEMS.filter(
            (item) => item.label.toLowerCase().includes(q) || item.tag.toLowerCase().includes(q)
          )
        : STATIC_ITEMS.slice(0, 12);

      const dynamic = [];
      const s = slug(raw);
      const monMatches =
        q && cachedNames
          ? [
              ...cachedNames.filter((n) => n.startsWith(s)),
              ...cachedNames.filter((n) => !n.startsWith(s) && n.includes(s))
            ]
              .slice(0, 6)
              .map((n) => ({
                label: `${formatSlug(n)}`,
                tag: 'Pokemon',
                href: `/pokemon/${encodeURIComponent(n)}`
              }))
          : [];
      if (s) {
        if (!monMatches.some((m) => m.href === `/pokemon/${encodeURIComponent(s)}`)) {
          dynamic.push({
            label: `Pokemon: ${raw}`,
            tag: 'Open',
            href: `/pokemon/${encodeURIComponent(s)}`
          });
        }
        dynamic.push(
          {
            label: `Search Pokedex for "${raw}"`,
            tag: 'Search',
            href: `/search?q=${encodeURIComponent(raw)}`
          },
          { label: `Move: ${raw}`, tag: 'Move', href: `/move/${encodeURIComponent(s)}` },
          { label: `Ability: ${raw}`, tag: 'Ability', href: `/ability/${encodeURIComponent(s)}` },
          { label: `Item: ${raw}`, tag: 'Item', href: `/item/${encodeURIComponent(s)}` }
        );
      }

      items = [...monMatches, ...matched.slice(0, 6), ...dynamic];
      activeIdx = Math.min(activeIdx, Math.max(0, items.length - 1));
      listEl.replaceChildren(
        ...items.map((item, idx) => {
          const a = document.createElement('a');
          a.className = `jump-item${idx === activeIdx ? ' is-active' : ''}`;
          a.href = item.href;
          a.setAttribute('role', 'option');
          a.setAttribute('aria-selected', String(idx === activeIdx));
          const title = document.createElement('span');
          title.textContent = item.label;
          const tag = document.createElement('span');
          tag.className = 'jump-tag mono';
          tag.textContent = item.tag;
          a.append(title, tag);
          return a;
        })
      );
    }

    function openPalette() {
      input.value = '';
      activeIdx = 0;
      renderItems();
      if (!cachedNames) {
        void ensurePokemonNames().then(() => {
          if (dlg.open) {
            renderItems();
          }
        });
      }
      if (!dlg.open) {
        dlg.showModal();
      }
      input.focus();
    }

    if (openBtn) {
      const isMac = /Mac|iPhone|iPad/i.test(navigator.platform || '');
      const kbdSpan = openBtn.querySelector('span');
      if (kbdSpan && !isMac) {
        kbdSpan.textContent = 'Ctrl K';
      }
      openBtn.hidden = false;
      openBtn.addEventListener('click', openPalette);
    }

    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (dlg.open) {
          dlg.close();
        } else {
          openPalette();
        }
        return;
      }
      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey && !dlg.open) {
        const t = e.target;
        if (t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable)) {
          return;
        }
        e.preventDefault();
        openPalette();
      }
    });

    input.addEventListener('input', () => {
      activeIdx = 0;
      renderItems();
    });

    input.addEventListener('keydown', (e) => {
      if (!items.length) {
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % items.length;
        renderItems();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + items.length) % items.length;
        renderItems();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (items[activeIdx]) {
          location.href = items[activeIdx].href;
        }
      }
    });

    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) {
        dlg.close();
      }
    });
  }

  function initThemeToggle() {
    const btn = document.getElementById('theme-toggle');
    if (!btn) {
      return;
    }
    const THEME_KEY = 'pokedex:theme';
    const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;
    const currentTheme = () =>
      document.documentElement.dataset.theme || (systemDark() ? 'dark' : 'light');

    const sync = () => {
      const dark = currentTheme() === 'dark';
      btn.setAttribute('aria-pressed', String(dark));
      btn.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
      const label = btn.querySelector('span');
      if (label) {
        label.textContent = dark ? 'Light' : 'Dark';
      }
    };

    btn.hidden = false;
    sync();
    btn.addEventListener('click', () => {
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // session-only
      }
      sync();
    });
  }

  function initAutocomplete() {
    if (!document.querySelector('input[list="pokemon-names"]')) {
      return;
    }
    void ensurePokemonNames().then((names) => {
      if (!Array.isArray(names) || !names.length || document.getElementById('pokemon-names')) {
        return;
      }
      const dl = document.createElement('datalist');
      dl.id = 'pokemon-names';
      const frag = document.createDocumentFragment();
      names.forEach((name) => {
        const opt = document.createElement('option');
        opt.value = name;
        frag.append(opt);
      });
      dl.append(frag);
      document.body.append(dl);
    });
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js')
        .then(() => {
          const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
          idle(() => {
            if (navigator.onLine === false) {
              return;
            }
            // ponytail: pre-warm top 18 saved Pokemon per session so Team/Favorites/Caught work offline without hammering API
            const saved = [
              ...new Set([...readList(KEYS.team), ...readList(KEYS.fav), ...readList(KEYS.caught)])
            ].slice(0, 18);
            saved.forEach((slug) => warmOfflineEntry(slug));
          });
        })
        .catch(() => {});
    });
  }

  function initNavPolish() {
    const path = location.pathname;
    const SINGULAR_PARENTS = { '/move/': '/moves', '/ability/': '/abilities', '/item/': '/items' };
    document.querySelectorAll('.header-nav a[href]').forEach((a) => {
      const target = new URL(a.href).pathname;
      const singularMatch = Object.entries(SINGULAR_PARENTS).some(
        ([prefix, plural]) => target === plural && path.startsWith(prefix)
      );
      const match =
        target === '/'
          ? path === '/' ||
            path === '/search' ||
            path.startsWith('/pokemon/') ||
            path.startsWith('/type/') ||
            path.startsWith('/gen/') ||
            path.startsWith('/color/') ||
            path.startsWith('/habitat/') ||
            path.startsWith('/egg/')
          : singularMatch || path === target || path.startsWith(`${target}/`);
      if (match) {
        a.classList.add('is-current');
        a.setAttribute('aria-current', 'page');
      }
    });

    const more = document.querySelector('.nav-more');
    if (!more) {
      return;
    }
    if (more.querySelector('a.is-current')) {
      more.querySelector('.nav-summary')?.classList.add('is-current');
    }
    document.addEventListener('click', (e) => {
      if (more.open && !more.contains(e.target)) {
        more.open = false;
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && more.open) {
        more.open = false;
      }
    });
  }

  initNavPolish();
  initThemeToggle();
  initAutocomplete();
  initJumpPalette();
  initDetailActions();
  if (!grid || !searchInput) {
    initQuiz();
    return;
  }

  // ===== LIST PAGE =====
  const form = document.getElementById('search-form');
  const sortSelect = document.getElementById('sort-select');
  const randomBtn = document.getElementById('random-btn');
  const caughtBtn = document.getElementById('caught-filter-btn');
  const favBtn = document.getElementById('fav-filter-btn');
  const viewBtn = document.getElementById('view-toggle');
  const clearBtn = document.getElementById('search-clear');
  const backTopBtn = document.getElementById('back-top');
  const teamBar = document.getElementById('team-bar');
  const infoEl = document.getElementById('search-info');
  const typeButtons = [...document.querySelectorAll('.type-buttons .type-btn')];
  const regionButtons = [...document.querySelectorAll('.region-buttons .type-btn')];
  let pagination = document.getElementById('pagination');
  let loading = false;
  let aborter = null;
  let debounceTimer = null;

  const LIMIT = Number(grid.dataset.limit) || 12;

  const initial = {
    url: location.pathname + location.search,
    path: location.pathname,
    gridHTML: grid.innerHTML,
    infoHTML: infoEl ? infoEl.innerHTML : '',
    infoHidden: infoEl ? infoEl.hidden : true,
    paginationHTML: pagination ? pagination.innerHTML : null,
    mode: (pagination && pagination.dataset.mode) || 'all',
    type: (pagination && pagination.dataset.type) || '',
    gen: (pagination && pagination.dataset.gen) || '',
    query: (pagination && pagination.dataset.query) || '',
    page: Number(pagination && pagination.dataset.currentPage) || 1,
    totalPages: Number(pagination && pagination.dataset.totalPages) || 0
  };

  let state = freshState();

  function freshState() {
    return {
      mode: initial.mode,
      type: initial.type,
      gen: initial.gen,
      query: initial.query,
      page: initial.page,
      totalPages: initial.totalPages,
      hasNextPage: initial.page < initial.totalPages
    };
  }

  function cardBadgesHTML(name) {
    const fav = readList(KEYS.fav).includes(name);
    const caught = readList(KEYS.caught).includes(name);
    let html = '';
    if (caught) {
      html += `<span class="status-badge is-caught" title="Caught" aria-label="Caught">${ICONS.ball}</span>`;
    }
    if (fav) {
      html += `<span class="status-badge is-fav" title="Favorite" aria-label="Favorite">${ICONS.heart}</span>`;
    }
    return html;
  }

  function cardActionsHTML(card) {
    const name = card.dataset.name;
    const label = card.dataset.display || formatSlug(name);
    const fav = readList(KEYS.fav).includes(name);
    const caught = readList(KEYS.caught).includes(name);
    const cmpList = readList(KEYS.compare);
    const inCmp = cmpList.includes(name);
    const cmpFull = !inCmp && cmpList.length >= 2;
    const isShiny = card.classList.contains('is-shiny');
    let html = '';
    if (card.dataset.cry) {
      html += `<button type="button" class="card-act-btn" data-card-act="cry" title="Play ${esc(label)} cry" aria-label="Play ${esc(label)} cry">${ICONS.sound}</button>`;
    }
    if (card.dataset.shiny) {
      html += `<button type="button" class="card-act-btn is-shiny-btn" data-card-act="shiny" aria-pressed="${isShiny}" title="Toggle shiny ${esc(label)}" aria-label="Toggle shiny ${esc(label)}">${ICONS.sparkle}</button>`;
    }
    html +=
      `<button type="button" class="card-act-btn is-caught-btn" data-card-act="caught" aria-pressed="${caught}" title="${caught ? 'Unmark caught' : 'Mark caught'}" aria-label="${caught ? 'Unmark' : 'Mark'} ${esc(label)} caught">${ICONS.ball}</button>` +
      `<button type="button" class="card-act-btn is-fav-btn" data-card-act="fav" aria-pressed="${fav}" title="${fav ? 'Unfavorite' : 'Favorite'}" aria-label="${fav ? 'Unfavorite' : 'Favorite'} ${esc(label)}">${ICONS.heart}</button>` +
      `<button type="button" class="card-act-btn is-cmp-btn" data-card-act="compare" aria-pressed="${inCmp}"${cmpFull ? ' disabled' : ''} title="${inCmp ? 'Remove from Compare' : cmpFull ? 'Compare full (2/2)' : 'Add to Compare'}" aria-label="Compare ${esc(label)}">${ICONS.compare}</button>`;
    return html;
  }

  function cardHTML(p) {
    const back = encodeURIComponent(location.pathname + location.search);
    const bst = calcBST(p.stats);
    const art = p.image || p.sprite || '';
    const badges = p.types
      .map((t) => `<span class="type-badge type-${esc(t)}">${esc(t)}</span>`)
      .join('');
    const dualStyle = p.types[1] ? ` style="--type-bg-2:var(--type-${esc(p.types[1])})"` : '';
    const bstPill =
      bst > 0 ? `<span class="card-bst mono" title="Base Stat Total">BST ${bst}</span>` : '';
    return (
      `<article data-name="${esc(p.name)}" data-display="${esc(p.displayName)}" data-id="${Number(p.id)}" data-bst="${bst}" data-art="${esc(art)}" data-shiny="${esc(p.shinySprite || '')}" data-cry="${esc(p.cryUrl || '')}" class="pokemon-card type-${esc(p.types[0])}"${dualStyle}>` +
      `<div class="card-head"><span class="card-badges">${cardBadgesHTML(p.name)}</span><div class="card-head-right">${bstPill}<span class="pokemon-id">#${String(p.id).padStart(3, '0')}</span></div></div>` +
      `<div class="pokemon-image"><img src="${esc(art)}" alt="${esc(p.displayName)}" width="140" height="140" loading="lazy"></div>` +
      `<div class="card-quick-actions" hidden></div>` +
      `<div class="card-meta"><h2 class="pokemon-name"><a href="/pokemon/${encodeURIComponent(p.name)}?back=${back}" class="card-primary-link">${esc(p.displayName)}</a></h2>` +
      `<div class="pokemon-types">${badges}</div></div></article>`
    );
  }

  function syncCardBadges() {
    grid.querySelectorAll('.pokemon-card[data-name]').forEach((card) => {
      const slot = card.querySelector('.card-badges');
      if (slot) {
        slot.innerHTML = cardBadgesHTML(card.dataset.name);
      }
      const actions = card.querySelector('.card-quick-actions');
      if (actions) {
        actions.innerHTML = cardActionsHTML(card);
        actions.hidden = false;
      }
    });
  }

  function syncFavButton() {
    if (favBtn) {
      const label = favBtn.querySelector('span');
      const count = readList(KEYS.fav).length;
      if (label) {
        label.textContent = count ? `Favorites (${count})` : 'Favorites';
      }
    }
    if (caughtBtn) {
      const label = caughtBtn.querySelector('span');
      const count = readList(KEYS.caught).length;
      if (label) {
        label.textContent = count ? `Caught (${count})` : 'Caught';
      }
    }
  }

  function applySort() {
    if (!sortSelect) {
      return;
    }
    const mode = sortSelect.value;
    const cards = [...grid.querySelectorAll('.pokemon-card[data-name]')];
    if (cards.length < 2) {
      return;
    }
    cards.sort((a, b) => {
      if (mode === 'bst-desc') {
        return (
          Number(b.dataset.bst || 0) - Number(a.dataset.bst || 0) ||
          Number(a.dataset.id) - Number(b.dataset.id)
        );
      }
      if (mode === 'bst-asc') {
        return (
          Number(a.dataset.bst || 0) - Number(b.dataset.bst || 0) ||
          Number(a.dataset.id) - Number(b.dataset.id)
        );
      }
      if (mode === 'name') {
        return (a.dataset.name || '').localeCompare(b.dataset.name || '');
      }
      return Number(a.dataset.id || 0) - Number(b.dataset.id || 0);
    });
    grid.append(...cards);
  }

  function renderGrid(pokemon) {
    grid.innerHTML = pokemon.length ? pokemon.map(cardHTML).join('') : '';
    syncCardBadges();
    applySort();
  }

  function renderNoResults(message) {
    grid.replaceChildren();
    const div = document.createElement('div');
    div.className = 'no-results';
    const p = document.createElement('p');
    p.textContent = message;
    div.append(p);
    if (state.query || state.type) {
      const a = document.createElement('a');
      a.className = 'clear-search';
      a.href = '/';
      a.textContent = state.type ? 'Show all' : 'Clear search';
      div.append(a);
    }
    grid.append(div);
  }

  function setInfo(text, clearLabel) {
    if (!infoEl) {
      return;
    }
    infoEl.replaceChildren();
    const p = document.createElement('p');
    p.textContent = text;
    infoEl.append(p);
    if (clearLabel) {
      const a = document.createElement('a');
      a.className = 'clear-search';
      a.href = '/';
      a.textContent = clearLabel;
      infoEl.append(a);
    }
    infoEl.hidden = false;
  }

  function clearInfo() {
    if (infoEl) {
      infoEl.replaceChildren();
      infoEl.hidden = true;
    }
  }

  function restoreInfo() {
    if (!infoEl) {
      return;
    }
    infoEl.innerHTML = initial.infoHTML;
    infoEl.hidden = initial.infoHidden;
  }

  function clearRequestError() {
    const status = document.getElementById('request-status');
    if (status) {
      status.hidden = true;
      status.replaceChildren();
    }
  }

  function showRequestError(message, retry) {
    const status = document.getElementById('request-status');
    if (!status) {
      return;
    }
    const text = document.createElement('p');
    text.textContent = message;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'page-btn';
    button.textContent = 'Retry';
    button.addEventListener('click', retry, { once: true });
    status.replaceChildren(text, button);
    status.hidden = false;
  }

  function setActiveType(path) {
    const isGen = path.startsWith('/gen/');
    const isType = path.startsWith('/type/');
    const isAll = path === '/';
    regionButtons.forEach((btn) => {
      const btnPath = new URL(btn.href).pathname;
      const active = isGen ? btnPath === path : isAll && btnPath === '/';
      btn.classList.toggle('active', active);
      if (active) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    });
    typeButtons.forEach((btn) => {
      const btnPath = new URL(btn.href).pathname;
      const active = isType ? btnPath === path : (isAll || isGen) && btnPath === '/';
      btn.classList.toggle('active', active);
      if (active) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    });
  }

  function endpointFor(mode, page) {
    if (mode === 'search') {
      return `/api/pokemon/search?q=${encodeURIComponent(state.query)}&page=${page}&limit=${LIMIT}`;
    }
    if (mode === 'type') {
      return `/api/types/${encodeURIComponent(state.type)}?page=${page}&limit=${LIMIT}`;
    }
    if (mode === 'gen') {
      return `/api/generations/${encodeURIComponent(state.gen)}?page=${page}&limit=${LIMIT}`;
    }
    return `/api/pokemon?page=${page}&limit=${LIMIT}`;
  }

  function currentURL() {
    if (state.mode === 'favorites') {
      return '/?favorites=1';
    }
    if (state.mode === 'caught') {
      return '/?caught=1';
    }
    const params = new URLSearchParams();
    if (state.mode === 'search') {
      params.set('q', state.query);
    }
    if (state.page > 1) {
      params.set('page', String(state.page));
    }
    params.set('limit', String(LIMIT));
    const qs = params.toString();
    const path =
      state.mode === 'search'
        ? '/search'
        : state.mode === 'type'
          ? `/type/${encodeURIComponent(state.type)}`
          : state.mode === 'gen'
            ? `/gen/${encodeURIComponent(state.gen)}`
            : '/';
    return qs ? `${path}?${qs}` : path;
  }

  function pushURL() {
    const url = currentURL();
    if (url !== location.pathname + location.search) {
      history.pushState(null, '', url);
    }
  }

  function freshSignal() {
    if (aborter) {
      aborter.abort();
    }
    aborter = new AbortController();
    return aborter.signal;
  }

  function setLoading(value) {
    loading = value;
    document.body.classList.toggle('is-scanning', value);
    grid.setAttribute('aria-busy', String(value));
    grid.classList.toggle('is-loading', value);
    pagination?.querySelectorAll('.page-btn').forEach((btn) => {
      btn.disabled = value;
    });
  }

  function ensurePagination() {
    if (pagination) {
      return pagination;
    }
    pagination = document.createElement('div');
    pagination.className = 'pagination';
    pagination.id = 'pagination';
    grid.after(pagination);
    return pagination;
  }

  function syncPagination() {
    if (!state.totalPages || state.totalPages <= 1) {
      if (pagination) {
        pagination.hidden = true;
      }
      return;
    }
    ensurePagination();
    pagination.hidden = false;
    pagination.replaceChildren();

    const prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'page-btn';
    prev.textContent = '« Previous';
    prev.hidden = state.page <= 1;
    prev.addEventListener('click', () => void goToPage(state.page - 1));

    const info = document.createElement('span');
    info.className = 'page-info';
    info.textContent = `Page ${state.page} of ${state.totalPages}`;

    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'page-btn';
    next.textContent = 'Next page »';
    next.hidden = !state.hasNextPage;
    next.addEventListener('click', () => void goToPage(state.page + 1));

    pagination.append(prev, info, next);
  }

  function applyPage(data) {
    state.page = data.currentPage ?? state.page;
    state.totalPages = data.totalPages ?? state.totalPages;
    state.hasNextPage = Boolean(data.hasNextPage ?? state.page < state.totalPages);
    renderGrid(data.pokemon);
    syncPagination();
  }

  const renderSkeletons = () => {
    grid.innerHTML = '<div class="skeleton-card"></div>'.repeat(LIMIT);
  };

  async function runSearch(query) {
    clearRequestError();
    const signal = freshSignal();
    setLoading(true);
    state.mode = 'search';
    state.query = query;
    state.type = '';
    state.gen = '';
    favBtn?.setAttribute('aria-pressed', 'false');
    caughtBtn?.setAttribute('aria-pressed', 'false');
    renderSkeletons();
    try {
      const data = await fetchData(endpointFor('search', 1), signal);
      applyPage(data);
      setInfo(
        `Found ${data.totalCount} ${data.totalCount === 1 ? 'result' : 'results'} for "${query}"`,
        'Clear search'
      );
      setActiveType('/');
      if (!data.pokemon.length) {
        renderNoResults(`No Pokemon found for "${query}"`);
      }
      pushURL();
    } catch (err) {
      if (err.name !== 'AbortError') {
        grid.replaceChildren();
        clearInfo();
        state.totalPages = 0;
        state.page = 1;
        state.hasNextPage = false;
        syncPagination();
        showRequestError(
          'Search could not be loaded. Check your connection and retry.',
          () => void runSearch(query)
        );
      }
    } finally {
      if (!aborter.signal.aborted) {
        setLoading(false);
      }
    }
  }

  async function runType(pathname) {
    clearRequestError();
    const signal = freshSignal();
    setLoading(true);
    const type = pathname.startsWith('/type/')
      ? decodeURIComponent(pathname.slice('/type/'.length))
      : '';
    state.mode = type ? 'type' : 'all';
    state.type = type;
    state.gen = '';
    state.query = '';
    searchInput.value = '';
    syncClearBtn();
    favBtn?.setAttribute('aria-pressed', 'false');
    caughtBtn?.setAttribute('aria-pressed', 'false');
    renderSkeletons();
    try {
      const data = await fetchData(endpointFor(state.mode, 1), signal);
      applyPage(data);
      if (type) {
        setInfo(`Showing ${data.totalCount} ${cap(type)}-type Pokemon`, 'Show all');
      } else {
        clearInfo();
      }
      setActiveType(pathname);
      if (!data.pokemon.length) {
        renderNoResults('No Pokemon found');
      }
      pushURL();
    } catch (err) {
      if (err.name !== 'AbortError') {
        grid.replaceChildren();
        clearInfo();
        state.totalPages = 0;
        state.page = 1;
        state.hasNextPage = false;
        syncPagination();
        showRequestError(
          'Pokemon could not be loaded. Check your connection and retry.',
          () => void runType(pathname)
        );
      }
    } finally {
      if (!aborter.signal.aborted) {
        setLoading(false);
      }
    }
  }

  async function runGen(pathname) {
    if (!pathname.startsWith('/gen/')) {
      return runType('/');
    }
    clearRequestError();
    const signal = freshSignal();
    setLoading(true);
    const gen = decodeURIComponent(pathname.slice('/gen/'.length));
    state.mode = 'gen';
    state.gen = gen;
    state.type = '';
    state.query = '';
    searchInput.value = '';
    syncClearBtn();
    favBtn?.setAttribute('aria-pressed', 'false');
    caughtBtn?.setAttribute('aria-pressed', 'false');
    renderSkeletons();
    try {
      const data = await fetchData(endpointFor('gen', 1), signal);
      applyPage(data);
      const regName = data.generation?.region || `Gen ${gen}`;
      setInfo(`Showing ${data.totalCount} ${regName} (Gen ${gen}) Pokemon`, 'Show all');
      setActiveType(pathname);
      if (!data.pokemon.length) {
        renderNoResults('No Pokemon found');
      }
      pushURL();
    } catch (err) {
      if (err.name !== 'AbortError') {
        grid.replaceChildren();
        clearInfo();
        state.totalPages = 0;
        state.page = 1;
        state.hasNextPage = false;
        syncPagination();
        showRequestError(
          'Region could not be loaded. Check your connection and retry.',
          () => void runGen(pathname)
        );
      }
    } finally {
      if (!aborter.signal.aborted) {
        setLoading(false);
      }
    }
  }

  async function goToPage(page) {
    if (loading || page < 1 || (state.totalPages > 0 && page > state.totalPages)) {
      return;
    }
    clearRequestError();
    const signal = freshSignal();
    setLoading(true);
    try {
      const data = await fetchData(endpointFor(state.mode, page), signal);
      applyPage(data);
      pushURL();
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      grid.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    } catch (err) {
      if (err.name !== 'AbortError') {
        showRequestError(
          'This page could not be loaded. Your current results are still shown.',
          () => void goToPage(page)
        );
      }
    } finally {
      if (!aborter.signal.aborted) {
        setLoading(false);
      }
    }
  }

  function restoreInitial() {
    clearTimeout(debounceTimer);
    clearRequestError();
    aborter?.abort();
    setLoading(false);
    favBtn?.setAttribute('aria-pressed', 'false');
    caughtBtn?.setAttribute('aria-pressed', 'false');
    if (initial.mode === 'search') {
      void runType('/');
      return;
    }
    state = freshState();
    grid.innerHTML = initial.gridHTML;
    syncCardBadges();
    applySort();
    if (initial.paginationHTML && pagination) {
      pagination.innerHTML = initial.paginationHTML;
      syncPagination();
    } else if (pagination && !initial.paginationHTML) {
      pagination.remove();
      pagination = null;
    }
    restoreInfo();
    setActiveType(initial.path);
    history.pushState(null, '', initial.url);
  }

  function syncClearBtn() {
    if (clearBtn) {
      clearBtn.hidden = !searchInput.value;
    }
  }

  function renderTeamBar() {
    if (!teamBar) {
      return;
    }
    const team = readList(KEYS.team);
    const analysis = document.getElementById('team-analysis');
    teamBar.replaceChildren();
    teamBar.hidden = !team.length;
    if (analysis) {
      analysis.hidden = true;
      analysis.replaceChildren();
    }
    if (!team.length) {
      return;
    }
    const label = document.createElement('p');
    label.textContent = `Team (${team.length}/6):`;
    teamBar.append(label);
    team.forEach((name) => {
      const a = document.createElement('a');
      a.href = `/pokemon/${encodeURIComponent(name)}?back=${encodeURIComponent(location.pathname + location.search)}`;
      a.textContent = cap(name.replace(/-/g, ' '));
      teamBar.append(a);
    });
    const builder = document.createElement('a');
    builder.href = '/team';
    builder.textContent = 'Open Builder →';
    const analyze = document.createElement('button');
    analyze.type = 'button';
    analyze.className = 'team-clear';
    analyze.textContent = 'Analyze';
    analyze.addEventListener('click', () => void loadTeamAnalysis(analyze));
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'team-clear';
    clear.textContent = 'Clear';
    clear.addEventListener('click', () => {
      writeList(KEYS.team, []);
      renderTeamBar();
    });
    teamBar.append(builder, analyze, clear);
  }

  function appendTeamSection(root, title, entries, memberCount, emptyMessage) {
    const section = document.createElement('section');
    const heading = document.createElement('h4');
    heading.textContent = title;
    section.append(heading);
    if (!entries.length) {
      const empty = document.createElement('p');
      empty.textContent = emptyMessage;
      section.append(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'abilities-list';
      entries.forEach(({ type, count }) => {
        const badge = document.createElement('a');
        badge.className = `type-badge type-${type}`;
        badge.href = `/type/${encodeURIComponent(type)}`;
        badge.textContent = `${cap(type)} · ${count}/${memberCount}`;
        list.append(badge);
      });
      section.append(list);
    }
    root.append(section);
  }

  async function loadTeamAnalysis(button) {
    const team = readList(KEYS.team);
    const root = document.getElementById('team-analysis');
    if (!root || !team.length) {
      return;
    }
    root.hidden = false;
    root.textContent = 'Loading team analysis…';
    button.disabled = true;
    try {
      const analysis = await fetchData(
        `/api/pokemon/team-analysis?names=${encodeURIComponent(team.join(','))}`
      );
      if (team.join(',') !== readList(KEYS.team).join(',')) {
        return;
      }
      root.replaceChildren();
      const heading = document.createElement('h3');
      heading.textContent = 'Team Analysis';
      const members = document.createElement('p');
      members.textContent = analysis.members.map((p) => p.displayName).join(' · ');
      root.append(heading, members);
      appendTeamSection(root, 'Type Spread', analysis.typeSpread, analysis.members.length, 'None.');
      appendTeamSection(
        root,
        'Weak To',
        analysis.weaknesses,
        analysis.members.length,
        'No shared weaknesses found.'
      );
      appendTeamSection(
        root,
        'Resists',
        analysis.resistances,
        analysis.members.length,
        'No resistances found.'
      );
    } catch (err) {
      console.error('Failed to analyze team:', err);
      root.replaceChildren();
      const message = document.createElement('p');
      message.textContent = 'Team analysis could not be loaded.';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'page-btn';
      retry.textContent = 'Retry';
      retry.addEventListener('click', () => void loadTeamAnalysis(button));
      root.append(message, retry);
    } finally {
      button.disabled = false;
    }
  }

  function renderCompareBar() {
    const bar = document.getElementById('compare-bar');
    if (!bar) {
      return;
    }
    const selected = readList(KEYS.compare);
    bar.replaceChildren();
    bar.hidden = !selected.length;
    if (!selected.length) {
      return;
    }

    const label = document.createElement('p');
    label.textContent = `Compare (${selected.length}/2):`;
    bar.append(label);
    selected.forEach((name) => {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'team-clear';
      remove.textContent = `${cap(name.replace(/-/g, ' '))} ×`;
      remove.setAttribute('aria-label', `Remove ${cap(name.replace(/-/g, ' '))} from comparison`);
      remove.addEventListener('click', () => toggleCompare(name));
      bar.append(remove);
    });

    if (selected.length === 2) {
      const compare = document.createElement('button');
      compare.type = 'button';
      compare.className = 'page-btn';
      compare.textContent = 'Compare Now';
      compare.addEventListener('click', () => void openComparison());
      bar.append(compare);
    }
  }

  function renderComparison(first, second, root) {
    const bstA = calcBST(first.stats);
    const bstB = calcBST(second.stats);
    const monCard = (p) =>
      `<div class="compare-mon type-${esc(p.types[0])}">` +
      `<img src="${esc(p.image || p.sprite || '')}" alt="${esc(p.displayName)}" width="92" height="92">` +
      `<h3>${esc(p.displayName)}</h3>` +
      `<div class="pokemon-types">${p.types.map((t) => `<span class="type-badge type-${esc(t)}">${esc(t)}</span>`).join('')}</div>` +
      `</div>`;

    const metaRow = (label, a, b) =>
      `<div class="compare-meta-row"><span class="cmp-left mono">${esc(a)}</span><span class="cmp-label">${esc(label)}</span><span class="cmp-right mono">${esc(b)}</span></div>`;

    const statRow = (label, a, b, max) => {
      const wA = Math.min((a / max) * 100, 100);
      const wB = Math.min((b / max) * 100, 100);
      const winA = a > b;
      const winB = b > a;
      return (
        `<div class="compare-stat-row">` +
        `<div class="cmp-bar-track left"><div class="cmp-bar-fill${winA ? ' is-win' : ''}" style="width:${wA}%"></div></div>` +
        `<span class="cmp-val${winA ? ' is-win' : ''}">${a}</span>` +
        `<span class="cmp-stat-name">${esc(label)}</span>` +
        `<span class="cmp-val${winB ? ' is-win' : ''}">${b}</span>` +
        `<div class="cmp-bar-track"><div class="cmp-bar-fill${winB ? ' is-win' : ''}" style="width:${wB}%"></div></div>` +
        `</div>`
      );
    };

    const statsHTML = first.stats
      .map((s) => {
        const b = Number(second.stats.find((other) => other.name === s.name)?.value ?? 0);
        return statRow(s.name, Number(s.value), b, 255);
      })
      .join('');

    const radarHTML = window.PokeMath
      ? `<div class="compare-radar-wrap">` +
        window.PokeMath.statRadarSVG([
          { stats: first.stats, color: '#cc0022' },
          { stats: second.stats, color: '#2563eb' }
        ]) +
        `<div class="radar-legend">` +
        `<span><i class="radar-swatch" style="background:#cc0022"></i>${esc(first.displayName)}</span>` +
        `<span><i class="radar-swatch" style="background:#2563eb"></i>${esc(second.displayName)}</span>` +
        `</div></div>`
      : '';

    root.innerHTML =
      `<div class="compare-hero-row">${monCard(first)}<span class="compare-vs">VS</span>${monCard(second)}</div>` +
      radarHTML +
      metaRow('Height', `${first.height} m`, `${second.height} m`) +
      metaRow('Weight', `${first.weight} kg`, `${second.weight} kg`) +
      statsHTML +
      statRow('BST', bstA, bstB, Math.max(bstA, bstB, 600));
  }

  async function openComparison() {
    const selected = readList(KEYS.compare);
    const dialog = document.getElementById('compare-dialog');
    const content = document.getElementById('compare-content');
    if (selected.length !== 2 || !dialog || !content) {
      return;
    }
    content.textContent = 'Loading comparison…';
    dialog.showModal();
    try {
      const [first, second] = await Promise.all(
        selected.map((name) => fetchData(`/api/pokemon/${encodeURIComponent(name)}`))
      );
      renderComparison(first, second, content);
    } catch (err) {
      console.error('Failed to load comparison:', err);
      content.replaceChildren();
      const message = document.createElement('p');
      message.textContent = 'Comparison could not be loaded.';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'page-btn';
      retry.textContent = 'Retry';
      retry.addEventListener('click', () => void openComparison());
      content.append(message, retry);
    }
  }

  async function runCollection(kind) {
    const isCaught = kind === 'caught';
    clearRequestError();
    const list = readList(isCaught ? KEYS.caught : KEYS.fav);
    const signal = freshSignal();
    setLoading(true);
    renderSkeletons();
    state.mode = isCaught ? 'caught' : 'favorites';
    state.query = '';
    state.type = '';
    state.gen = '';
    searchInput.value = '';
    syncClearBtn();
    favBtn?.setAttribute('aria-pressed', String(!isCaught));
    caughtBtn?.setAttribute('aria-pressed', String(isCaught));
    try {
      const results = await Promise.allSettled(
        list.map((name) => fetchData(`/api/pokemon/${encodeURIComponent(name)}`, signal))
      );
      if (list.length && results.every((result) => result.status === 'rejected')) {
        throw results[0].reason;
      }
      const pokemon = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
      state.page = 1;
      state.totalPages = 1;
      state.hasNextPage = false;
      renderGrid(pokemon);
      const noun = isCaught ? 'caught Pokemon' : `favorite${pokemon.length === 1 ? '' : 's'}`;
      setInfo(`Showing ${pokemon.length} ${noun}`, 'Show all');
      setActiveType(`__${state.mode}`);
      if (!pokemon.length) {
        renderNoResults(
          isCaught
            ? 'No caught Pokemon yet — click the Pokeball button on any card to catch it.'
            : 'No favorites yet — click the heart on any card to favorite it.'
        );
      }
      syncPagination();
      pushURL();
    } catch (err) {
      if (err.name !== 'AbortError') {
        grid.replaceChildren();
        clearInfo();
        showRequestError(
          'Collection could not be loaded. Check your connection and retry.',
          () => void runCollection(kind)
        );
      }
    } finally {
      if (!aborter.signal.aborted) {
        setLoading(false);
      }
    }
  }

  function renderRecentBar() {
    const bar = document.getElementById('recent-bar');
    if (!bar) {
      return;
    }
    const recent = readList(KEYS.recent);
    bar.replaceChildren();
    bar.hidden = !recent.length;
    if (!recent.length) {
      return;
    }
    const label = document.createElement('p');
    label.textContent = 'Recent:';
    bar.append(label);
    recent.forEach((name) => {
      const a = document.createElement('a');
      a.href = `/pokemon/${encodeURIComponent(name)}?back=${encodeURIComponent(location.pathname + location.search)}`;
      a.textContent = cap(name.replace(/-/g, ' '));
      bar.append(a);
    });
  }

  async function renderCaughtProgress() {
    const bar = document.getElementById('caught-progress');
    if (!bar) {
      return;
    }
    const caught = readList(KEYS.caught);
    if (!caught.length) {
      bar.hidden = true;
      return;
    }
    let total = caught.length;
    try {
      total = (await getTotalCount()) || total;
    } catch {
      // show raw count
    }
    const pct = Math.round((caught.length / total) * 1000) / 10;
    bar.replaceChildren();
    const label = document.createElement('p');
    label.className = 'mono';
    label.textContent = `Caught ${caught.length}/${total} (${pct}%)`;
    const track = document.createElement('div');
    track.className = 'caught-bar';
    const fill = document.createElement('div');
    fill.className = 'caught-bar-fill';
    fill.style.width = `${pct}%`;
    track.append(fill);
    bar.append(label, track);
    bar.hidden = false;
  }

  // ===== QUICK VIEW WITH PREV/NEXT + INLINE ACTIONS =====
  const dialog = document.getElementById('quick-view');
  if (dialog) {
    const qvLoading = document.getElementById('qv-loading');
    const qvBody = document.getElementById('qv-body');
    const qvFull = document.getElementById('qv-full');
    const qvPrev = document.getElementById('qv-prev');
    const qvNext = document.getElementById('qv-next');
    let qvAborter = null;
    let qvCards = [];
    let qvIndex = -1;

    function syncQvActions(name) {
      const fav = readList(KEYS.fav).includes(name);
      const caught = readList(KEYS.caught).includes(name);
      const team = readList(KEYS.team);
      const inTeam = team.includes(name);
      const favEl = qvBody.querySelector('.qv-fav');
      const caughtEl = qvBody.querySelector('.qv-caught');
      const teamEl = qvBody.querySelector('.qv-team');
      if (favEl) {
        favEl.setAttribute('aria-pressed', String(fav));
        favEl.textContent = fav ? 'Favorited' : 'Favorite';
      }
      if (caughtEl) {
        caughtEl.setAttribute('aria-pressed', String(caught));
        caughtEl.textContent = caught ? 'Caught' : 'Catch';
      }
      if (teamEl) {
        teamEl.disabled = !inTeam && team.length >= 6;
        teamEl.setAttribute('aria-pressed', String(inTeam));
        teamEl.textContent = inTeam ? 'In Team' : team.length >= 6 ? 'Team Full' : 'Add Team';
      }
      syncCompareButtons();
      syncCardBadges();
      syncFavButton();
      renderTeamBar();
      void renderCaughtProgress();
    }

    function syncQvNav() {
      if (qvPrev) {
        qvPrev.hidden = qvCards.length <= 1;
        qvPrev.disabled = qvIndex <= 0;
      }
      if (qvNext) {
        qvNext.hidden = qvCards.length <= 1;
        qvNext.disabled = qvIndex < 0 || qvIndex >= qvCards.length - 1;
      }
    }

    function quickViewHTML(p) {
      const dualStyle = p.types[1] ? ` style="--type-bg-2:var(--type-${esc(p.types[1])})"` : '';
      const art = p.image || p.sprite || '';
      const badges = p.types
        .map(
          (t) =>
            `<a href="/type/${encodeURIComponent(t)}" class="type-badge type-${esc(t)}">${esc(t)}</a>`
        )
        .join('');
      const abilities = p.abilities
        .map(
          (a) =>
            `<span class="ability-badge${a.isHidden ? ' hidden-ability' : ''}">${esc(a.name)}${a.isHidden ? ' (Hidden)' : ''}</span>`
        )
        .join('');
      const stats = p.stats
        .map((s) => {
          const val = Number(s.value);
          return (
            `<div class="stat-row"><span class="stat-name">${esc(s.name)}</span>` +
            `<div class="stat-bar-container"><div class="stat-bar stat-${statTier(val)}" role="meter" aria-label="${esc(s.name)}" aria-valuemin="0" aria-valuemax="255" aria-valuenow="${val}" style="width: ${Math.min((val / 255) * 100, 100)}%"></div></div>` +
            `<span class="stat-value mono">${val}</span></div>`
          );
        })
        .join('');
      const radar =
        window.PokeMath && p.stats?.length
          ? `<div class="stat-radar qv-radar">${window.PokeMath.statRadarSVG([{ stats: p.stats, color: '#cc0022' }])}</div>`
          : '';
      return (
        `<div class="quick-view-hero type-${esc(p.types[0])}"${dualStyle}>` +
        `<p class="quick-view-id">#${String(p.id).padStart(3, '0')}</p>` +
        `<img class="qv-hero-img" src="${esc(art)}" data-art="${esc(art)}" data-shiny="${esc(p.shinySprite || '')}" data-cry-url="${esc(p.cryUrl || '')}" alt="${esc(p.displayName)}" width="170" height="170"${p.cryUrl ? ' title="Click to play cry"' : ''}>` +
        `<h2 class="quick-view-name" id="qv-name">${esc(p.displayName)}</h2>` +
        `<p class="pokemon-genus">${esc(p.genus)}</p>` +
        `<div class="pokemon-types-detail">${badges}</div>` +
        `<div class="qv-actions">` +
        (p.cryUrl
          ? `<button type="button" class="tool-btn cry-btn" data-cry-url="${esc(p.cryUrl)}">Cry</button>`
          : '') +
        (p.shinySprite
          ? `<button type="button" class="tool-btn qv-shiny" aria-pressed="false">Shiny</button>`
          : '') +
        `<button type="button" class="tool-btn is-caught qv-caught" data-name="${esc(p.name)}" aria-pressed="false">Catch</button>` +
        `<button type="button" class="tool-btn is-fav qv-fav" data-name="${esc(p.name)}" aria-pressed="false">Favorite</button>` +
        `<button type="button" class="tool-btn qv-team" data-name="${esc(p.name)}" aria-pressed="false">Add Team</button>` +
        `<button type="button" class="tool-btn compare-toggle" data-name="${esc(p.name)}" aria-pressed="false">Compare</button>` +
        `</div></div>` +
        `<p class="quick-view-desc">${esc(p.description)}</p>` +
        `<div class="pokemon-info-grid">` +
        `<div class="info-item"><span class="info-label">Height</span><span class="info-value mono">${esc(p.height)} m</span></div>` +
        `<div class="info-item"><span class="info-label">Weight</span><span class="info-value mono">${esc(p.weight)} kg</span></div>` +
        `<div class="info-item"><span class="info-label">BST</span><span class="info-value mono">${calcBST(p.stats)}</span></div>` +
        `</div>` +
        `<h3>Abilities</h3><div class="abilities-list">${abilities}</div>` +
        `<h3>Base Stats</h3><div class="stats-layout"><div class="stats-bars">${stats}</div>${radar}</div>`
      );
    }

    async function openQuickView(card) {
      qvCards = [...grid.querySelectorAll('.pokemon-card[data-name]')];
      qvIndex = qvCards.indexOf(card);
      syncQvNav();
      const name = card.dataset.name;
      qvBody.hidden = true;
      qvBody.innerHTML = '';
      qvFull.hidden = true;
      qvLoading.hidden = false;
      qvLoading.textContent = 'Loading…';
      if (!dialog.open) {
        dialog.showModal();
      }
      qvAborter?.abort();
      qvAborter = new AbortController();
      try {
        const p = await fetchData(`/api/pokemon/${encodeURIComponent(name)}`, qvAborter.signal);
        qvBody.innerHTML = quickViewHTML(p);
        qvBody.hidden = false;
        syncQvActions(p.name);
        qvFull.href = `/pokemon/${encodeURIComponent(p.name)}?back=${encodeURIComponent(location.pathname + location.search)}`;
        qvFull.hidden = false;
        qvLoading.hidden = true;
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('Failed to load quick view:', err);
          const retry = document.createElement('button');
          retry.type = 'button';
          retry.className = 'page-btn';
          retry.textContent = 'Retry';
          retry.addEventListener('click', () => void openQuickView(card));
          qvLoading.replaceChildren(
            document.createTextNode('Failed to load Pokemon details. '),
            retry
          );
        }
      }
    }

    const stepQv = (delta) => {
      const next = qvCards[qvIndex + delta];
      if (next) {
        void openQuickView(next);
      }
    };

    qvPrev?.addEventListener('click', () => stepQv(-1));
    qvNext?.addEventListener('click', () => stepQv(1));

    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        stepQv(-1);
      } else if (e.key === 'ArrowRight') {
        stepQv(1);
      }
    });

    grid.addEventListener('click', (e) => {
      const actBtn = e.target.closest('.card-act-btn');
      if (actBtn) {
        const card = actBtn.closest('.pokemon-card[data-name]');
        if (!card) {
          return;
        }
        const name = card.dataset.name;
        const label = card.dataset.display || formatSlug(name);
        const act = actBtn.dataset.cardAct;
        if (act === 'cry') {
          playCry(card.dataset.cry, card);
        } else if (act === 'shiny') {
          const img = card.querySelector('.pokemon-image img');
          const nextShiny = !card.classList.contains('is-shiny');
          card.classList.toggle('is-shiny', nextShiny);
          if (img) {
            img.src = nextShiny ? card.dataset.shiny : card.dataset.art;
            img.classList.toggle('is-pixelated', nextShiny);
          }
          actBtn.setAttribute('aria-pressed', String(nextShiny));
          showToast(nextShiny ? `Shiny ${label}` : `Standard ${label}`);
        } else if (act === 'caught') {
          toggleInList(KEYS.caught, name);
          const on = readList(KEYS.caught).includes(name);
          showToast(on ? `Caught ${label}!` : `Unmarked ${label}`);
          syncCardBadges();
          syncFavButton();
          void renderCaughtProgress();
        } else if (act === 'fav') {
          toggleInList(KEYS.fav, name);
          const on = readList(KEYS.fav).includes(name);
          showToast(on ? `Favorited ${label}` : `Unfavorited ${label}`);
          syncCardBadges();
          syncFavButton();
        } else if (act === 'compare') {
          toggleCompare(name);
        }
        return;
      }

      const link = e.target.closest('a.card-primary-link');
      if (!link || e.metaKey || e.ctrlKey || e.shiftKey) {
        return;
      }
      const card = link.closest('.pokemon-card[data-name]');
      if (!card) {
        return;
      }
      e.preventDefault();
      void openQuickView(card);
    });

    qvBody.addEventListener('click', (e) => {
      const heroImg = e.target.closest('.qv-hero-img');
      if (heroImg && heroImg.dataset.cryUrl) {
        playCry(heroImg.dataset.cryUrl, heroImg.closest('.quick-view-hero'));
        return;
      }
      const shinyEl = e.target.closest('.qv-shiny');
      if (shinyEl) {
        const img = qvBody.querySelector('.qv-hero-img');
        const next = shinyEl.getAttribute('aria-pressed') !== 'true';
        shinyEl.setAttribute('aria-pressed', String(next));
        if (img) {
          img.src = next ? img.dataset.shiny : img.dataset.art;
          img.classList.toggle('is-pixelated', next);
        }
        return;
      }
      const favEl = e.target.closest('.qv-fav');
      if (favEl) {
        toggleInList(KEYS.fav, favEl.dataset.name);
        const on = readList(KEYS.fav).includes(favEl.dataset.name);
        showToast(
          on
            ? `Favorited ${formatSlug(favEl.dataset.name)}`
            : `Unfavorited ${formatSlug(favEl.dataset.name)}`
        );
        syncQvActions(favEl.dataset.name);
        return;
      }
      const caughtEl = e.target.closest('.qv-caught');
      if (caughtEl) {
        toggleInList(KEYS.caught, caughtEl.dataset.name);
        const on = readList(KEYS.caught).includes(caughtEl.dataset.name);
        showToast(
          on
            ? `Caught ${formatSlug(caughtEl.dataset.name)}!`
            : `Unmarked ${formatSlug(caughtEl.dataset.name)}`
        );
        syncQvActions(caughtEl.dataset.name);
        return;
      }
      const teamEl = e.target.closest('.qv-team');
      if (teamEl) {
        toggleInList(KEYS.team, teamEl.dataset.name, 6);
        const team = readList(KEYS.team);
        showToast(
          team.includes(teamEl.dataset.name)
            ? `${formatSlug(teamEl.dataset.name)} added to Team (${team.length}/6)`
            : `Removed ${formatSlug(teamEl.dataset.name)} from Team`
        );
        syncQvActions(teamEl.dataset.name);
        return;
      }
      const compareBtn = e.target.closest('.compare-toggle');
      if (compareBtn) {
        toggleCompare(compareBtn.dataset.name);
        return;
      }
      const cryBtn = e.target.closest('.cry-btn');
      if (cryBtn) {
        playCry(cryBtn.dataset.cryUrl, qvBody.querySelector('.quick-view-hero'));
      }
    });

    document.getElementById('quick-view-close')?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        dialog.close();
      }
    });
    dialog.addEventListener('close', () => qvAborter?.abort());
  }

  const compareDialog = document.getElementById('compare-dialog');
  if (compareDialog) {
    document
      .getElementById('compare-close')
      ?.addEventListener('click', () => compareDialog.close());
    compareDialog.addEventListener('click', (e) => {
      if (e.target === compareDialog) {
        compareDialog.close();
      }
    });
  }

  // Wire search, filters, shortcuts, and buttons
  searchInput.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    syncClearBtn();
    const q = searchInput.value.trim();
    if (!q) {
      restoreInitial();
      return;
    }
    debounceTimer = setTimeout(() => void runSearch(q), 300);
  });

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && searchInput.value) {
      searchInput.value = '';
      syncClearBtn();
      restoreInitial();
    }
  });

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    clearTimeout(debounceTimer);
    const q = searchInput.value.trim();
    if (q) {
      void runSearch(q);
    } else {
      restoreInitial();
    }
  });

  document.querySelector('.region-buttons')?.addEventListener('click', (e) => {
    const link = e.target.closest('a.type-btn');
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey) {
      return;
    }
    e.preventDefault();
    void runGen(new URL(link.href).pathname);
  });

  document.querySelector('.type-buttons')?.addEventListener('click', (e) => {
    const link = e.target.closest('a.type-btn');
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey) {
      return;
    }
    e.preventDefault();
    void runType(new URL(link.href).pathname);
  });

  // Subtle 3D holographic card tilt + light glare on desktop mouse hover
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    grid.addEventListener('pointermove', (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') {
        return;
      }
      const card = e.target.closest('.pokemon-card');
      if (!card || grid.classList.contains('list-view')) {
        return;
      }
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      card.style.setProperty('--rx', `${((0.5 - py) * 9).toFixed(2)}deg`);
      card.style.setProperty('--ry', `${((px - 0.5) * 10).toFixed(2)}deg`);
      card.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
    });
    grid.addEventListener('pointerout', (e) => {
      const card = e.target.closest('.pokemon-card');
      if (card && !card.contains(e.relatedTarget)) {
        card.style.removeProperty('--rx');
        card.style.removeProperty('--ry');
        card.style.removeProperty('--gx');
        card.style.removeProperty('--gy');
      }
    });
  }

  if (sortSelect) {
    sortSelect.hidden = false;
    sortSelect.addEventListener('change', applySort);
  }

  if (randomBtn) {
    randomBtn.hidden = false;
    randomBtn.addEventListener('click', async () => {
      randomBtn.disabled = true;
      try {
        const total = await getTotalCount();
        location.href = `/pokemon/${1 + Math.floor(Math.random() * total)}`;
      } catch (err) {
        console.error('Failed to load a random Pokemon:', err);
        randomBtn.disabled = false;
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if (
      e.key !== '/' ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      document.querySelector('dialog[open]')
    ) {
      return;
    }
    const t = e.target;
    if (t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable)) {
      return;
    }
    e.preventDefault();
    searchInput.focus();
    searchInput.select();
  });

  if (caughtBtn) {
    caughtBtn.hidden = false;
    caughtBtn.addEventListener('click', () => {
      if (state.mode === 'caught') {
        restoreInitial();
      } else {
        void runCollection('caught');
      }
    });
  }

  if (favBtn) {
    favBtn.hidden = false;
    syncFavButton();
    favBtn.addEventListener('click', () => {
      if (state.mode === 'favorites') {
        restoreInitial();
      } else {
        void runCollection('favorites');
      }
    });
  }

  if (viewBtn) {
    viewBtn.hidden = false;
    const applyView = (listMode) => {
      grid.classList.toggle('list-view', listMode);
      viewBtn.setAttribute('aria-pressed', String(listMode));
      const label = viewBtn.querySelector('span');
      if (label) {
        label.textContent = listMode ? 'Grid' : 'List';
      }
    };
    let storedView = '';
    try {
      storedView = localStorage.getItem(KEYS.view) || '';
    } catch {
      storedView = '';
    }
    applyView(storedView === 'list');
    viewBtn.addEventListener('click', () => {
      const listMode = !grid.classList.contains('list-view');
      applyView(listMode);
      try {
        localStorage.setItem(KEYS.view, listMode ? 'list' : 'grid');
      } catch {
        // session-only
      }
    });
  }

  clearBtn?.addEventListener('click', () => {
    searchInput.value = '';
    syncClearBtn();
    restoreInitial();
    searchInput.focus();
  });

  if (backTopBtn) {
    const onScroll = () => {
      backTopBtn.hidden = window.scrollY < 500;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    backTopBtn.addEventListener('click', () => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
  }

  window.addEventListener('popstate', () => location.reload());

  syncClearBtn();
  syncCardBadges();
  renderTeamBar();
  renderRecentBar();
  renderCompareBar();
  syncCompareButtons();
  void renderCaughtProgress();

  const initParams = new URLSearchParams(location.search);
  if (initParams.get('favorites') === '1') {
    void runCollection('favorites');
  } else if (initParams.get('caught') === '1') {
    void runCollection('caught');
  }

  syncPagination();
})();
