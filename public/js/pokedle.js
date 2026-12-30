// Pokedle: daily deterministic mystery Pokemon (plus Practice Random mode)
// with Wordle-style exact/partial/higher/lower clue rows.
(function () {
  'use strict';

  const root = document.getElementById('pokedle-root');
  if (!root) {
    return;
  }

  const MAX_GUESSES = 8;
  const DAILY_KEY = 'pokedex:pokedle:daily';
  const GEN_NUM = {
    'generation i': 1,
    'generation ii': 2,
    'generation iii': 3,
    'generation iv': 4,
    'generation v': 5,
    'generation vi': 6,
    'generation vii': 7,
    'generation viii': 8,
    'generation ix': 9
  };

  const form = document.getElementById('pokedle-form');
  const input = document.getElementById('pokedle-input');
  const submitBtn = document.getElementById('pokedle-submit');
  const giveUpBtn = document.getElementById('pokedle-giveup');
  const modeBtn = document.getElementById('pokedle-mode-btn');
  const dateEl = document.getElementById('pokedle-date');
  const subtitleEl = document.getElementById('pokedle-subtitle');
  const countEl = document.getElementById('pokedle-guesses');
  const msgEl = document.getElementById('pokedle-msg');
  const revealEl = document.getElementById('pokedle-reveal');
  const bodyEl = document.getElementById('pokedle-body');

  let practice = false;
  let totalCount = null;
  let target = null;
  let guesses = [];
  let done = false;

  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '—');
  const bst = (p) =>
    window.PokeMath
      ? window.PokeMath.bst(p)
      : (p.stats || []).reduce((sum, s) => sum + Number(s.value || 0), 0);
  const genNum = (p) => GEN_NUM[String(p.generation || '').toLowerCase()] || 0;
  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const hashDate = (str) => (window.PokeMath ? window.PokeMath.hashDate(str) : 0);

  const showMsg = (text, isOk = false) => {
    msgEl.textContent = text;
    msgEl.classList.toggle('is-ok', isOk);
    msgEl.hidden = !text;
  };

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

  function saveDaily() {
    if (practice) {
      return;
    }
    try {
      localStorage.setItem(
        DAILY_KEY,
        JSON.stringify({
          date: todayKey(),
          targetId: target.id,
          guesses: guesses.map((g) => g.name),
          done
        })
      );
    } catch {
      // session-only
    }
  }

  function loadDaily() {
    try {
      const saved = JSON.parse(localStorage.getItem(DAILY_KEY));
      return saved && saved.date === todayKey() ? saved : null;
    } catch {
      return null;
    }
  }

  function cell(label, cls) {
    return `<td class="pd-cell ${cls}">${esc(label)}</td>`;
  }

  function dirCell(val, status, unit = '') {
    if (status === 'exact') {
      return cell(`${val}${unit}`, 'is-exact mono');
    }
    const arrow = status === 'up' ? ' ↑' : status === 'down' ? ' ↓' : '';
    return cell(`${val}${unit}${arrow}`, 'is-miss mono');
  }

  function rowHTML(g) {
    const t1 = g.types[0] || 'none';
    const t2 = g.types[1] || 'none';
    const cmp = window.PokeMath ? window.PokeMath.comparePokedleGuess(g, target) : null;
    const clsFor = (s) => (s === 'exact' ? 'is-exact' : s === 'partial' ? 'is-partial' : 'is-miss');

    const t1Cls = cmp ? clsFor(cmp.type1) : 'is-miss';
    const t2Cls = cmp ? clsFor(cmp.type2) : 'is-miss';
    const colorCls = cmp ? clsFor(cmp.color) : 'is-miss';
    const gNum = genNum(g);
    const genHtml =
      cmp && gNum
        ? dirCell(gNum, cmp.gen)
        : cell(g.generation ? g.generation.replace('Generation ', '') : '—', 'is-miss mono');

    return (
      `<tr>` +
      `<td class="pd-poke"><img src="${esc(g.sprite || g.image || '')}" alt="" width="40" height="40"><span>${esc(g.displayName)}</span></td>` +
      cell(cap(t1), t1Cls) +
      cell(t2 === 'none' ? 'None' : cap(t2), t2Cls) +
      genHtml +
      cell(cap(g.color), colorCls) +
      dirCell(Number(g.height), cmp ? cmp.height : 'miss', ' m') +
      dirCell(Number(g.weight), cmp ? cmp.weight : 'miss', ' kg') +
      dirCell(bst(g), cmp ? cmp.bst : 'miss') +
      `</tr>`
    );
  }

  function shareSummaryText(won) {
    const label = practice ? 'Practice' : todayKey();
    const score = won ? `${guesses.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`;
    const grid = guesses
      .map((g) => (window.PokeMath ? window.PokeMath.comparePokedleGuess(g, target).emojiRow : ''))
      .filter(Boolean)
      .join('\n');
    return `Pokedle ${label} ${score}\n${grid}`;
  }

  function renderReveal(won) {
    revealEl.hidden = false;
    revealEl.className = `pokedle-reveal ${won ? 'is-win' : 'is-loss'}`;
    revealEl.innerHTML =
      `<img src="${esc(target.image || target.sprite || '')}" alt="${esc(target.displayName)}" width="96" height="96">` +
      `<div><h3>${won ? 'Solved!' : 'Better luck next time!'} It was ${esc(target.displayName)} (#${String(target.id).padStart(3, '0')}).</h3>` +
      `<p class="mono">${esc(target.types.map(cap).join(' / '))} · ${esc(target.generation || '—')} · ${esc(cap(target.color))} · BST ${bst(target)}</p>` +
      `<div class="pokedle-reveal-actions"><button type="button" class="tool-btn" id="pokedle-share">Share Result</button>` +
      `<a class="clear-search" href="/pokemon/${encodeURIComponent(target.name)}?back=%2Fpokedle">Open Pokedex entry &rarr;</a></div></div>`;

    document.getElementById('pokedle-share')?.addEventListener('click', async () => {
      const text = shareSummaryText(won);
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: 'Pokedle', text });
          showMsg('Result shared.', true);
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') {
            return;
          }
        }
      }
      try {
        await navigator.clipboard.writeText(text);
        showMsg('Emoji result copied to clipboard.', true);
      } catch {
        showMsg('Could not copy result.');
      }
    });
  }

  function renderBoard() {
    countEl.textContent = `${guesses.length} / ${MAX_GUESSES}`;
    bodyEl.innerHTML = [...guesses].reverse().map(rowHTML).join('');
    input.disabled = done;
    submitBtn.disabled = done;
    giveUpBtn.disabled = done;
  }

  async function startGame(usePractice) {
    practice = usePractice;
    done = false;
    guesses = [];
    revealEl.hidden = true;
    showMsg('Loading puzzle…', true);
    modeBtn.textContent = practice ? 'Back to Daily' : 'Practice Random';
    dateEl.textContent = practice ? 'PRACTICE' : todayKey();
    subtitleEl.textContent = practice
      ? 'Random mystery Pokemon — unlimited practice rounds.'
      : 'Guess the daily mystery Pokemon using type, generation, color, size, and BST clues.';

    try {
      if (!totalCount) {
        totalCount = (await fetchJSON('/api/species-count')).count || 1025;
      }
      const saved = !practice ? loadDaily() : null;
      const targetId = saved
        ? saved.targetId
        : practice
          ? 1 + Math.floor(Math.random() * totalCount)
          : 1 + (hashDate(`pokedle-${todayKey()}`) % totalCount);

      target = await fetchJSON(`/api/pokemon/${targetId}`);
      if (saved && Array.isArray(saved.guesses) && saved.guesses.length) {
        const restored = await Promise.all(
          saved.guesses.map((n) => fetchJSON(`/api/pokemon/${encodeURIComponent(n)}`))
        );
        guesses = restored.filter(Boolean);
        done = Boolean(saved.done);
        if (done) {
          renderReveal(guesses.some((g) => g.name === target.name));
        }
      }
      showMsg('');
      renderBoard();
      if (!done) {
        input.focus();
      }
    } catch (err) {
      console.error('Failed to initialize Pokedle:', err);
      showMsg('Could not load today’s puzzle. Please refresh.');
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (done || !target) {
      return;
    }
    const slug = input.value.trim().toLowerCase().replace(/\s+/g, '-');
    if (!slug) {
      return;
    }
    showMsg('');
    submitBtn.disabled = true;
    try {
      const guess = await fetchJSON(`/api/pokemon/${encodeURIComponent(slug)}`);
      if (!guess) {
        showMsg(`No Pokemon found for "${input.value}".`);
        return;
      }
      if (guesses.some((g) => g.name === guess.name)) {
        showMsg(`You already guessed ${guess.displayName}.`);
        return;
      }
      guesses = [...guesses, guess];
      input.value = '';
      const won = guess.name === target.name;
      if (won || guesses.length >= MAX_GUESSES) {
        done = true;
        renderReveal(won);
      }
      saveDaily();
      renderBoard();
    } catch (err) {
      console.error('Pokedle guess failed:', err);
      showMsg('Could not check that guess. Try again.');
    } finally {
      submitBtn.disabled = done;
      if (!done) {
        input.focus();
      }
    }
  });

  giveUpBtn.addEventListener('click', () => {
    if (done || !target) {
      return;
    }
    done = true;
    renderReveal(false);
    saveDaily();
    renderBoard();
  });

  modeBtn.addEventListener('click', () => void startGame(!practice));

  void startGame(false);
})();
