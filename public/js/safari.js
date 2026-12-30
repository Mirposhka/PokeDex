// Safari Catch mini-game: real capture_rate odds, 3-shake animation, cry audio,
// small shiny odds, and direct sync into the shared `pokedex:caught` list.
(function () {
  'use strict';

  const root = document.getElementById('safari-root');
  if (!root) {
    return;
  }

  const CAUGHT_KEY = 'pokedex:caught';
  const SAFARI_KEY = 'pokedex:safari';
  const SHINY_CHANCE = 1 / 64;

  const screen = document.getElementById('safari-screen');
  const hud = document.getElementById('safari-hud');
  const idEl = document.getElementById('safari-id');
  const nameEl = document.getElementById('safari-name');
  const shinyEl = document.getElementById('safari-shiny');
  const typesEl = document.getElementById('safari-types');
  const rateEl = document.getElementById('safari-rate');
  const img = document.getElementById('safari-img');
  const ballEl = document.getElementById('safari-ball');
  const statusEl = document.getElementById('safari-status');
  const statsEl = document.getElementById('safari-stats');
  const alreadyEl = document.getElementById('safari-already');
  const cryBtn = document.getElementById('safari-cry');
  const runBtn = document.getElementById('safari-run');
  const entryLink = document.getElementById('safari-entry');
  const ballBtns = [...document.querySelectorAll('.ball-btn')];

  let totalCount = null;
  let current = null;
  let isShiny = false;
  let busy = false;
  let resolved = false;
  let throwsLeft = 3;

  const readCaught = () => {
    try {
      const v = JSON.parse(localStorage.getItem(CAUGHT_KEY));
      return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  };

  const addCaught = (name) => {
    const list = readCaught();
    if (!list.includes(name)) {
      try {
        localStorage.setItem(CAUGHT_KEY, JSON.stringify([...list, name]));
      } catch {
        // storage unavailable
      }
    }
  };

  const readStreak = () => {
    try {
      const s = JSON.parse(localStorage.getItem(SAFARI_KEY));
      return s && typeof s.streak === 'number' ? s.streak : 0;
    } catch {
      return 0;
    }
  };

  const writeStreak = (streak) => {
    try {
      localStorage.setItem(SAFARI_KEY, JSON.stringify({ streak }));
    } catch {
      // session-only
    }
  };

  const updateStats = () => {
    statsEl.textContent = `Caught: ${readCaught().length} · Streak: ${readStreak()}`;
  };

  // Smooth curve grounded in PokéAPI's 3..255 captureRate (higher rate = easier catch)
  const catchChance = (rate, ballMult) =>
    window.PokeMath
      ? window.PokeMath.catchChance(rate, ballMult)
      : Math.min(
          0.97,
          Math.pow(Math.max(15, Math.min(255, Number(rate) || 45)) / 255, 0.55) * 0.72 * ballMult
        );

  const playCry = () => {
    if (!current?.cryUrl) {
      return;
    }
    try {
      new Audio(current.cryUrl).play().catch(() => {});
    } catch {
      // audio blocked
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

  const setControlsDisabled = (disabled) => {
    ballBtns.forEach((btn) => {
      btn.disabled = disabled || resolved;
    });
    cryBtn.disabled = !current?.cryUrl;
    runBtn.disabled = busy;
  };

  const sleep = (ms) => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return new Promise((resolve) => setTimeout(resolve, reduce ? 120 : ms));
  };

  async function spawn() {
    busy = true;
    resolved = false;
    throwsLeft = 3;
    current = null;
    isShiny = false;
    hud.hidden = true;
    img.hidden = true;
    ballEl.hidden = true;
    ballEl.className = 'safari-ball';
    entryLink.hidden = true;
    alreadyEl.hidden = true;
    screen.className = 'safari-screen';
    statusEl.textContent = 'Scanning tall grass…';
    setControlsDisabled(true);

    try {
      if (!totalCount) {
        const data = await fetchJSON('/api/species-count');
        totalCount = data.count || 1025;
      }
      const id = 1 + Math.floor(Math.random() * totalCount);
      current = await fetchJSON(`/api/pokemon/${id}`);
      isShiny = Math.random() < SHINY_CHANCE && Boolean(current.shinySprite);

      img.src = isShiny ? current.shinySprite : current.image || current.sprite || '';
      img.alt = current.displayName;
      img.classList.toggle('is-pixelated', isShiny);
      img.hidden = false;

      idEl.textContent = `#${String(current.id).padStart(3, '0')}`;
      nameEl.textContent = current.displayName;
      shinyEl.hidden = !isShiny;
      rateEl.textContent = `Rate ${current.captureRate}`;
      typesEl.replaceChildren(
        ...current.types.map((t) => {
          const span = document.createElement('span');
          span.className = `type-badge type-${t}`;
          span.textContent = t;
          return span;
        })
      );
      hud.hidden = false;

      ballBtns.forEach((btn) => {
        const pct = Math.round(catchChance(current.captureRate, Number(btn.dataset.mult)) * 100);
        const oddsEl = document.getElementById(`odds-${btn.dataset.ball}`);
        if (oddsEl) {
          oddsEl.textContent = `${pct}%`;
        }
      });

      const owned = readCaught().includes(current.name);
      alreadyEl.textContent = owned ? `Already registered in your Pokedex.` : '';
      alreadyEl.hidden = !owned;

      statusEl.textContent = isShiny
        ? `A SHINY ${current.displayName} appeared! (${throwsLeft} throws)`
        : `A wild ${current.displayName} appeared! (${throwsLeft} throws)`;
      playCry();
    } catch (err) {
      console.error('Safari encounter failed:', err);
      statusEl.textContent = 'Tall grass was quiet — try another encounter.';
      resolved = true;
    } finally {
      busy = false;
      setControlsDisabled(!current);
    }
  }

  async function throwBall(btn) {
    if (busy || resolved || !current) {
      return;
    }
    busy = true;
    const ballType = btn.dataset.ball;
    const mult = Number(btn.dataset.mult);
    const chance = catchChance(current.captureRate, mult);
    const caught = Math.random() < chance;
    const shakes = caught ? 3 : 1 + Math.floor(Math.random() * 2);

    setControlsDisabled(true);
    img.hidden = true;
    ballEl.className = `safari-ball is-${ballType}`;
    ballEl.hidden = false;
    statusEl.textContent = `You threw a ${btn.querySelector('.ball-label').textContent}!`;

    for (let i = 1; i <= shakes; i++) {
      await sleep(420);
      ballEl.classList.remove('shake');
      void ballEl.offsetWidth;
      ballEl.classList.add('shake');
      statusEl.textContent = '· '.repeat(i).trim();
    }

    await sleep(460);

    if (caught) {
      resolved = true;
      screen.classList.add('is-caught');
      ballEl.classList.add('is-locked');
      addCaught(current.name);
      writeStreak(readStreak() + 1);
      updateStats();
      statusEl.textContent = `Gotcha! ${current.displayName} was caught!`;
      entryLink.href = `/pokemon/${encodeURIComponent(current.name)}?back=%2Fsafari`;
      entryLink.hidden = false;
      alreadyEl.hidden = true;
      playCry();
    } else {
      throwsLeft -= 1;
      ballEl.hidden = true;
      img.hidden = false;
      if (throwsLeft <= 0) {
        resolved = true;
        writeStreak(0);
        updateStats();
        screen.classList.add('is-fled');
        img.hidden = true;
        statusEl.textContent = `Oh no! ${current.displayName} fled!`;
      } else {
        statusEl.textContent = `It broke free! ${throwsLeft} throw${throwsLeft === 1 ? '' : 's'} left.`;
      }
    }

    busy = false;
    setControlsDisabled(resolved);
    if (resolved) {
      runBtn.focus();
    }
  }

  ballBtns.forEach((btn) => btn.addEventListener('click', () => void throwBall(btn)));
  cryBtn.addEventListener('click', playCry);
  runBtn.addEventListener('click', () => {
    if (!busy) {
      void spawn();
    }
  });

  updateStats();
  void spawn();
})();
