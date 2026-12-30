// 3x3 Pokemon Grid Puzzle (Pokedoku-style) validated live via /api/pokemon/:name + PokeMath.matchesGridRule.
(function () {
  'use strict';

  const root = document.getElementById('grid-root');
  if (!root) {
    return;
  }

  // Curated guaranteed-solvable 3x3 boards (every intersection has multiple valid Pokemon)
  const BOARDS = [
    {
      rows: [
        { label: 'Fire', kind: 'type', value: 'fire' },
        { label: 'Water', kind: 'type', value: 'water' },
        { label: 'Grass', kind: 'type', value: 'grass' }
      ],
      cols: [
        { label: 'Gen 1 (Kanto)', kind: 'gen', value: 1 },
        { label: 'Dual-Type', kind: 'dualtype', value: true },
        { label: 'BST 500+', kind: 'bstMin', value: 500 }
      ]
    },
    {
      rows: [
        { label: 'Gen 1 (Kanto)', kind: 'gen', value: 1 },
        { label: 'Gen 2 (Johto)', kind: 'gen', value: 2 },
        { label: 'Gen 3 (Hoenn)', kind: 'gen', value: 3 }
      ],
      cols: [
        { label: 'Flying', kind: 'type', value: 'flying' },
        { label: 'Psychic', kind: 'type', value: 'psychic' },
        { label: 'Monotype', kind: 'monotype', value: true }
      ]
    },
    {
      rows: [
        { label: 'Red Color', kind: 'color', value: 'red' },
        { label: 'Blue Color', kind: 'color', value: 'blue' },
        { label: 'Yellow Color', kind: 'color', value: 'yellow' }
      ],
      cols: [
        { label: 'Gen 1 (Kanto)', kind: 'gen', value: 1 },
        { label: 'Dual-Type', kind: 'dualtype', value: true },
        { label: 'Monotype', kind: 'monotype', value: true }
      ]
    },
    {
      rows: [
        { label: 'Electric', kind: 'type', value: 'electric' },
        { label: 'Dragon', kind: 'type', value: 'dragon' },
        { label: 'Steel', kind: 'type', value: 'steel' }
      ],
      cols: [
        { label: 'Dual-Type', kind: 'dualtype', value: true },
        { label: 'BST 500+', kind: 'bstMin', value: 500 },
        { label: 'Gen 4 (Sinnoh)', kind: 'gen', value: 4 }
      ]
    }
  ];

  const boardEl = document.getElementById('pgrid-board');
  const scoreEl = document.getElementById('grid-score');
  const msgEl = document.getElementById('grid-msg');
  const pickerDlg = document.getElementById('grid-picker');
  const pickClueEl = document.getElementById('grid-pick-clue');
  const pickForm = document.getElementById('grid-pick-form');
  const pickInput = document.getElementById('grid-pick-input');

  let boardIdx = 0;
  let cells = Array(9).fill(null);
  let guessesLeft = 9;
  let activeCell = -1;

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

  const showMsg = (text, isOk = false) => {
    msgEl.textContent = text;
    msgEl.classList.toggle('is-ok', isOk);
    msgEl.hidden = !text;
  };

  function render() {
    const board = BOARDS[boardIdx];
    const solved = cells.filter(Boolean).length;
    scoreEl.textContent = `${solved} / 9 · ${guessesLeft} guesses left`;

    boardEl.replaceChildren();
    const corner = document.createElement('div');
    corner.className = 'pgrid-head pgrid-corner mono';
    corner.textContent = '3×3';
    boardEl.append(corner);

    board.cols.forEach((col) => {
      const h = document.createElement('div');
      h.className = `pgrid-head${col.kind === 'type' ? ` type-${col.value}` : ''}`;
      h.textContent = col.label;
      boardEl.append(h);
    });

    board.rows.forEach((row, r) => {
      const rh = document.createElement('div');
      rh.className = `pgrid-head${row.kind === 'type' ? ` type-${row.value}` : ''}`;
      rh.textContent = row.label;
      boardEl.append(rh);

      board.cols.forEach((col, c) => {
        const idx = r * 3 + c;
        const filled = cells[idx];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `pgrid-cell${filled ? ' is-solved' : ''}`;
        btn.disabled = Boolean(filled) || guessesLeft <= 0;
        if (filled) {
          btn.innerHTML = `<img src="${esc(filled.image || filled.sprite || '')}" alt="${esc(filled.displayName)}" width="84" height="84"><span>${esc(filled.displayName)}</span>`;
        } else {
          btn.innerHTML = `<span class="mono pgrid-plus">+</span>`;
          btn.setAttribute('aria-label', `${row.label} and ${col.label}`);
          btn.addEventListener('click', () => {
            activeCell = idx;
            pickClueEl.textContent = `${row.label}  ×  ${col.label}`;
            pickInput.value = '';
            pickerDlg.showModal();
            pickInput.focus();
          });
        }
        boardEl.append(btn);
      });
    });
  }

  pickForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (activeCell < 0 || guessesLeft <= 0) {
      return;
    }
    const rawGuess = pickInput.value.trim();
    const slug = slugify(rawGuess);
    if (!slug) {
      return;
    }
    const board = BOARDS[boardIdx];
    const r = Math.floor(activeCell / 3);
    const c = activeCell % 3;
    const baseClue = `${board.rows[r].label}  ×  ${board.cols[c].label}`;
    if (cells.some((cell) => cell && cell.name === slug)) {
      pickClueEl.textContent = `${baseClue} — Already used on this board!`;
      pickInput.select();
      return;
    }
    try {
      const res = await fetch(`/api/pokemon/${encodeURIComponent(slug)}`, {
        headers: { Accept: 'application/json' }
      });
      if (!res.ok) {
        pickClueEl.textContent = `${baseClue} — No Pokemon found for "${rawGuess}".`;
        pickInput.select();
        return;
      }
      const body = await res.json();
      const mon = body.data;
      if (cells.some((cell) => cell && cell.name === mon.name)) {
        pickClueEl.textContent = `${baseClue} — ${mon.displayName} is already on this board!`;
        pickInput.select();
        return;
      }
      pickerDlg.close();
      const okR = window.PokeMath.matchesGridRule(mon, board.rows[r]);
      const okC = window.PokeMath.matchesGridRule(mon, board.cols[c]);

      guessesLeft -= 1;
      if (okR && okC) {
        cells[activeCell] = mon;
        showMsg(`Correct! ${mon.displayName} matches both clues.`, true);
      } else {
        showMsg(
          `${mon.displayName} missed ${!okR && !okC ? 'both clues' : !okR ? board.rows[r].label : board.cols[c].label}.`
        );
      }
      render();
    } catch {
      pickClueEl.textContent = `${baseClue} — Could not verify guess. Try again.`;
    }
  });

  document.getElementById('grid-pick-close')?.addEventListener('click', () => pickerDlg.close());
  pickerDlg.addEventListener('click', (e) => {
    if (e.target === pickerDlg) {
      pickerDlg.close();
    }
  });

  document.getElementById('grid-new')?.addEventListener('click', () => {
    boardIdx = (boardIdx + 1) % BOARDS.length;
    cells = Array(9).fill(null);
    guessesLeft = 9;
    showMsg('');
    render();
  });

  document.getElementById('grid-share')?.addEventListener('click', async () => {
    const solved = cells.filter(Boolean).length;
    const rows = [0, 1, 2]
      .map((r) => [0, 1, 2].map((c) => (cells[r * 3 + c] ? '🟩' : '⬜')).join(''))
      .join('\n');
    const text = `Pokemon Grid ${solved}/9\n${rows}`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Pokemon Grid', text });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      showMsg('Grid score copied to clipboard.', true);
    } catch {
      showMsg('Could not copy score.');
    }
  });

  render();
})();
