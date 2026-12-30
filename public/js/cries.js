// Cry Soundboard & 10-Cry Marathon timed multiple-choice challenge.
(function () {
  'use strict';

  const root = document.getElementById('cries-root');
  if (!root) {
    return;
  }

  const CRIES_KEY = 'pokedex:cries';
  const ICONS = [
    'pikachu',
    'bulbasaur',
    'charmander',
    'squirtle',
    'jigglypuff',
    'gengar',
    'snorlax',
    'eevee',
    'mewtwo',
    'lugia',
    'rayquaza',
    'garchomp'
  ];

  const tabs = [...document.querySelectorAll('.cry-tab')];
  const boardPanel = document.getElementById('cry-board-panel');
  const marPanel = document.getElementById('cry-marathon-panel');
  const gridEl = document.getElementById('cry-grid');
  const msgEl = document.getElementById('cry-msg');
  const addForm = document.getElementById('cry-add-form');
  const addInput = document.getElementById('cry-add-input');
  const shuffleBtn = document.getElementById('cry-shuffle');

  const marRoundEl = document.getElementById('mar-round');
  const marScoreEl = document.getElementById('mar-score');
  const marPlayBtn = document.getElementById('mar-play');
  const marTimerEl = document.getElementById('mar-timer');
  const marFeedback = document.getElementById('mar-feedback');
  const marChoices = document.getElementById('mar-choices');
  const marStartBtn = document.getElementById('mar-start');

  let totalSpecies = null;
  let pads = [];
  let bestScore = 0;
  try {
    const s = JSON.parse(localStorage.getItem(CRIES_KEY));
    if (s && typeof s.best === 'number') {
      bestScore = s.best;
    }
  } catch {
    // fresh
  }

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

  const fetchJSON = async (url) => {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      return null;
    }
    const body = await res.json();
    return body.success ? body.data : null;
  };

  const playAudio = (url, padEl) => {
    if (!url) {
      return;
    }
    try {
      const audio = new Audio(url);
      const stop = () => {
        padEl?.classList.remove('is-playing');
        document.body.classList.remove('is-speaking');
      };
      document.body.classList.add('is-speaking');
      const fallback = setTimeout(stop, 1500);
      const done = () => {
        clearTimeout(fallback);
        stop();
      };
      audio.addEventListener('ended', done, { once: true });
      audio.addEventListener('error', done, { once: true });
      audio.play().catch(done);
    } catch {
      padEl?.classList.remove('is-playing');
    }
  };

  function renderBoard() {
    gridEl.replaceChildren(
      ...pads.map((p) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `cry-pad type-${p.types[0]}`;
        btn.innerHTML =
          `<img src="${esc(p.sprite || p.image || '')}" alt="${esc(p.displayName)}" width="72" height="72">` +
          `<strong>${esc(p.displayName)}</strong>` +
          `<span class="mono">#${String(p.id).padStart(3, '0')}</span>`;
        btn.addEventListener('click', () => {
          btn.classList.remove('is-playing');
          void btn.offsetWidth;
          btn.classList.add('is-playing');
          playAudio(p.cryUrl, btn);
        });
        return btn;
      })
    );
  }

  async function loadBoard(list) {
    showMsg('');
    gridEl.textContent = 'Loading cries…';
    const raw = await Promise.all(
      list.map((id) => fetchJSON(`/api/pokemon/${encodeURIComponent(id)}`))
    );
    pads = raw.filter((p) => p && p.cryUrl);
    renderBoard();
  }

  async function randomIds(n) {
    if (!totalSpecies) {
      totalSpecies = (await fetchJSON('/api/species-count'))?.count || 1025;
    }
    const set = new Set();
    while (set.size < n) {
      set.add(String(1 + Math.floor(Math.random() * totalSpecies)));
    }
    return [...set];
  }

  // ===== 10-CRY MARATHON =====
  let marPool = [];
  let marIdx = 0;
  let marScore = 0;
  let marStartedAt = 0;
  let marTick = null;
  let marCurrent = null;

  const updateMarHeader = () => {
    marRoundEl.textContent = `Round ${Math.min(marIdx + 1, 10)} / 10`;
    marScoreEl.textContent = `Score: ${marScore} · Best: ${bestScore}/10`;
  };

  function stopTimer() {
    if (marTick) {
      clearInterval(marTick);
      marTick = null;
    }
  }

  function renderMarRound() {
    if (marIdx >= 10 || marIdx >= marPool.length) {
      stopTimer();
      const elapsed = ((Date.now() - marStartedAt) / 1000).toFixed(1);
      bestScore = Math.max(bestScore, marScore);
      try {
        localStorage.setItem(CRIES_KEY, JSON.stringify({ best: bestScore }));
      } catch {
        // session-only
      }
      updateMarHeader();
      marChoices.replaceChildren();
      marFeedback.textContent = `Marathon finished! ${marScore}/10 in ${elapsed}s.`;
      marStartBtn.hidden = false;
      marStartBtn.textContent = 'Play Again';
      marPlayBtn.disabled = true;
      return;
    }

    updateMarHeader();
    marCurrent = marPool[marIdx];
    const distractors = marPool
      .filter((p) => p.name !== marCurrent.name)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    const options = [marCurrent, ...distractors].sort(() => Math.random() - 0.5);

    marPlayBtn.disabled = false;
    playAudio(marCurrent.cryUrl);
    marFeedback.textContent = 'Which Pokemon made this cry?';

    marChoices.replaceChildren(
      ...options.map((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tool-btn mar-choice-btn';
        btn.textContent = opt.displayName;
        btn.addEventListener('click', () => {
          const ok = opt.name === marCurrent.name;
          if (ok) {
            marScore += 1;
            marFeedback.textContent = `Correct! That was ${marCurrent.displayName}.`;
          } else {
            marFeedback.textContent = `Nope — that was ${marCurrent.displayName}.`;
          }
          marIdx += 1;
          marChoices.querySelectorAll('button').forEach((b) => {
            b.disabled = true;
          });
          setTimeout(renderMarRound, 520);
        });
        return btn;
      })
    );
  }

  async function startMarathon() {
    stopTimer();
    marStartBtn.hidden = true;
    marPlayBtn.disabled = true;
    marChoices.replaceChildren();
    marFeedback.textContent = 'Preparing 10 mystery cries…';
    marScore = 0;
    marIdx = 0;
    try {
      const ids = await randomIds(14);
      const raw = await Promise.all(ids.map((id) => fetchJSON(`/api/pokemon/${id}`)));
      marPool = raw.filter((p) => p && p.cryUrl).slice(0, 10);
      if (marPool.length < 4) {
        throw new Error('Not enough cries');
      }
      marStartedAt = Date.now();
      marTick = setInterval(() => {
        marTimerEl.textContent = `${((Date.now() - marStartedAt) / 1000).toFixed(1)}s`;
      }, 100);
      renderMarRound();
    } catch {
      marFeedback.textContent = 'Could not load marathon cries. Try again.';
      marStartBtn.hidden = false;
    }
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const isBoard = tab.dataset.mode === 'board';
      boardPanel.hidden = !isBoard;
      marPanel.hidden = isBoard;
      tabs.forEach((t) => {
        const on = t === tab;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', String(on));
      });
      if (isBoard) {
        stopTimer();
      }
    });
  });

  shuffleBtn.addEventListener('click', async () => {
    shuffleBtn.disabled = true;
    await loadBoard(await randomIds(12));
    shuffleBtn.disabled = false;
  });

  addForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const slug = slugify(addInput.value);
    if (!slug) {
      return;
    }
    const p = await fetchJSON(`/api/pokemon/${encodeURIComponent(slug)}`);
    if (!p || !p.cryUrl) {
      showMsg(`No playable cry found for "${addInput.value}".`);
      return;
    }
    showMsg('');
    if (!pads.some((x) => x.name === p.name)) {
      pads = [p, ...pads];
      renderBoard();
    }
    addInput.value = '';
    playAudio(p.cryUrl);
  });

  marPlayBtn.addEventListener('click', () => playAudio(marCurrent?.cryUrl));
  marStartBtn.addEventListener('click', () => void startMarathon());

  updateMarHeader();
  marPlayBtn.disabled = true;
  void loadBoard(ICONS);
})();
