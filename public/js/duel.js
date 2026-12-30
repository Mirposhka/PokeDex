// Higher or Lower stat duel: pick which random Pokemon wins on a random stat.
(function () {
  'use strict';

  const root = document.getElementById('duel-root');
  if (!root) {
    return;
  }

  const DUEL_KEY = 'pokedex:duel';
  const METRICS = [
    { key: 'HP', label: 'HP', get: (p) => statVal(p, 'HP'), fmt: (v) => String(v) },
    { key: 'Attack', label: 'Attack', get: (p) => statVal(p, 'Attack'), fmt: (v) => String(v) },
    { key: 'Defense', label: 'Defense', get: (p) => statVal(p, 'Defense'), fmt: (v) => String(v) },
    { key: 'Sp. Atk', label: 'Sp. Atk', get: (p) => statVal(p, 'Sp. Atk'), fmt: (v) => String(v) },
    { key: 'Sp. Def', label: 'Sp. Def', get: (p) => statVal(p, 'Sp. Def'), fmt: (v) => String(v) },
    { key: 'Speed', label: 'Speed', get: (p) => statVal(p, 'Speed'), fmt: (v) => String(v) },
    {
      key: 'BST',
      label: 'Base Stat Total',
      get: (p) => (p.stats || []).reduce((s, x) => s + Number(x.value || 0), 0),
      fmt: (v) => String(v)
    },
    { key: 'Weight', label: 'Weight', get: (p) => Number(p.weight || 0), fmt: (v) => `${v} kg` },
    { key: 'Height', label: 'Height', get: (p) => Number(p.height || 0), fmt: (v) => `${v} m` }
  ];

  const statVal = (p, name) => Number(p.stats?.find((s) => s.name === name)?.value ?? 0);

  const scoreEl = document.getElementById('duel-score');
  const statEl = document.getElementById('duel-stat');
  const feedbackEl = document.getElementById('duel-feedback');
  const nextBtn = document.getElementById('duel-next');
  const leftBtn = document.getElementById('duel-left');
  const rightBtn = document.getElementById('duel-right');
  const modeBtns = [...document.querySelectorAll('.duel-mode-btn')];

  let score = { streak: 0, best: 0, blitzBest: 0 };
  try {
    const stored = JSON.parse(localStorage.getItem(DUEL_KEY));
    if (stored && typeof stored.streak === 'number' && typeof stored.best === 'number') {
      score = { ...score, ...stored, blitzBest: Number(stored.blitzBest) || 0 };
    }
  } catch {
    // start fresh
  }

  let mode = 'streak';
  let blitzScore = 0;
  let blitzLeft = 60;
  let blitzTimer = null;
  let blitzOver = false;
  let totalCount = null;
  let pair = null;
  let metric = null;
  let resolved = false;

  const renderScore = () => {
    if (mode === 'blitz') {
      scoreEl.textContent = `Time: ${blitzLeft}s · Score: ${blitzScore} · Best: ${score.blitzBest}`;
    } else {
      scoreEl.textContent = `Streak: ${score.streak} · Best: ${score.best}`;
    }
  };
  const saveScore = () => {
    try {
      localStorage.setItem(DUEL_KEY, JSON.stringify(score));
    } catch {
      // session-only
    }
  };

  const fetchJSON = async (url) => {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const body = await res.json();
    if (!body.success) {
      throw new Error(body.error || 'Request failed');
    }
    return body.data;
  };

  function paintSide(side, p) {
    const btn = side === 'left' ? leftBtn : rightBtn;
    btn.className = `duel-fighter type-${p.types[0]}`;
    document.getElementById(`duel-${side}-id`).textContent = `#${String(p.id).padStart(3, '0')}`;
    const img = document.getElementById(`duel-${side}-img`);
    img.src = p.image || p.sprite || '';
    img.alt = p.displayName;
    document.getElementById(`duel-${side}-name`).textContent = p.displayName;
    document.getElementById(`duel-${side}-types`).replaceChildren(
      ...p.types.map((t) => {
        const s = document.createElement('span');
        s.className = `type-badge type-${t}`;
        s.textContent = t;
        return s;
      })
    );
    document.getElementById(`duel-${side}-val`).textContent = '?';
    btn.disabled = false;
  }

  async function nextDuel() {
    resolved = false;
    pair = null;
    nextBtn.hidden = true;
    leftBtn.disabled = true;
    rightBtn.disabled = true;
    leftBtn.className = 'duel-fighter';
    rightBtn.className = 'duel-fighter';
    feedbackEl.textContent = 'Loading challengers…';
    statEl.textContent = '…';

    try {
      if (!totalCount) {
        totalCount = (await fetchJSON('/api/species-count')).count || 1025;
      }
      const idA = 1 + Math.floor(Math.random() * totalCount);
      let idB = 1 + Math.floor(Math.random() * totalCount);
      while (idB === idA && totalCount > 1) {
        idB = 1 + Math.floor(Math.random() * totalCount);
      }
      const [a, b] = await Promise.all([
        fetchJSON(`/api/pokemon/${idA}`),
        fetchJSON(`/api/pokemon/${idB}`)
      ]);
      pair = { left: a, right: b };
      metric = METRICS[Math.floor(Math.random() * METRICS.length)];
      statEl.textContent = metric.label;
      paintSide('left', a);
      paintSide('right', b);
      feedbackEl.textContent = 'Click the higher Pokemon (or press ← / →).';
    } catch (err) {
      console.error('Failed to load duel:', err);
      feedbackEl.textContent = 'Could not load challengers. Try again.';
      nextBtn.hidden = false;
    }
  }

  function pick(side) {
    if (!pair || resolved) {
      return;
    }
    resolved = true;
    leftBtn.disabled = true;
    rightBtn.disabled = true;

    const lv = metric.get(pair.left);
    const rv = metric.get(pair.right);
    document.getElementById('duel-left-val').textContent = metric.fmt(lv);
    document.getElementById('duel-right-val').textContent = metric.fmt(rv);

    const tie = lv === rv;
    const pickedVal = side === 'left' ? lv : rv;
    const otherVal = side === 'left' ? rv : lv;
    const correct = tie || pickedVal > otherVal;

    const leftWin = lv >= rv;
    const rightWin = rv >= lv;
    leftBtn.classList.add(leftWin ? 'is-winner' : 'is-loser');
    rightBtn.classList.add(rightWin ? 'is-winner' : 'is-loser');

    if (mode === 'blitz') {
      if (correct) {
        blitzScore += 1;
        score.blitzBest = Math.max(score.blitzBest, blitzScore);
        feedbackEl.textContent = `+1! (${metric.fmt(lv)} vs ${metric.fmt(rv)})`;
      } else {
        feedbackEl.textContent = `Miss! (${metric.fmt(lv)} vs ${metric.fmt(rv)})`;
      }
      saveScore();
      renderScore();
      if (!blitzOver) {
        setTimeout(() => {
          if (!blitzOver && mode === 'blitz') {
            void nextDuel();
          }
        }, 480);
      }
      return;
    }

    if (correct) {
      score.streak += 1;
      score.best = Math.max(score.best, score.streak);
      feedbackEl.textContent = tie
        ? `Tie! Both have ${metric.fmt(lv)} ${metric.label}. Streak kept!`
        : `Correct! ${side === 'left' ? pair.left.displayName : pair.right.displayName} wins on ${metric.label}.`;
    } else {
      score.streak = 0;
      const winner = lv > rv ? pair.left.displayName : pair.right.displayName;
      feedbackEl.textContent = `Nope — ${winner} had the higher ${metric.label}.`;
    }

    saveScore();
    renderScore();
    nextBtn.hidden = false;
    nextBtn.focus();
  }

  function startBlitz() {
    if (blitzTimer) {
      clearInterval(blitzTimer);
    }
    blitzScore = 0;
    blitzLeft = 60;
    blitzOver = false;
    renderScore();
    blitzTimer = setInterval(() => {
      blitzLeft -= 1;
      renderScore();
      if (blitzLeft <= 0) {
        clearInterval(blitzTimer);
        blitzTimer = null;
        blitzOver = true;
        resolved = true;
        leftBtn.disabled = true;
        rightBtn.disabled = true;
        feedbackEl.textContent = `Time's up! Final 60s Blitz score: ${blitzScore} (Best: ${score.blitzBest}).`;
        nextBtn.textContent = 'Play 60s Blitz Again';
        nextBtn.hidden = false;
      }
    }, 1000);
    void nextDuel();
  }

  leftBtn.addEventListener('click', () => pick('left'));
  rightBtn.addEventListener('click', () => pick('right'));
  nextBtn.addEventListener('click', () => {
    if (mode === 'blitz' && blitzOver) {
      nextBtn.textContent = 'Next Duel →';
      startBlitz();
    } else {
      void nextDuel();
    }
  });
  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextMode = btn.dataset.mode;
      if (nextMode === mode) {
        return;
      }
      mode = nextMode;
      modeBtns.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', String(on));
      });
      if (blitzTimer) {
        clearInterval(blitzTimer);
        blitzTimer = null;
      }
      blitzOver = false;
      nextBtn.textContent = 'Next Duel →';
      if (mode === 'blitz') {
        startBlitz();
      } else {
        renderScore();
        void nextDuel();
      }
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) {
      return;
    }
    const t = e.target;
    if (t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable)) {
      return;
    }
    if (!resolved) {
      if (e.key === 'ArrowLeft') {
        pick('left');
      } else if (e.key === 'ArrowRight') {
        pick('right');
      }
    }
  });

  renderScore();
  void nextDuel();
})();
