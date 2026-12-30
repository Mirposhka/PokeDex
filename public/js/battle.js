// 3v3 Turn-Based Mini Battle: real Lv. 50 stats, STAB, 18x18 type chart,
// priority moves, status conditions (BRN/PAR/PSN), held items, bench switching, and play-by-play log.
(function () {
  'use strict';

  const root = document.getElementById('battle-root');
  if (!root) {
    return;
  }

  const LEVEL = 50;
  const SQUAD_SIZE = 3;
  const TEAM_KEY = 'pokedex:team';
  const RECORD_KEY = 'pokedex:battle';
  const SFX_KEY = 'pokedex:battle:sfx';
  const ITEM_KEY = 'pokedex:battle:item';

  const ITEMS = {
    sitrus: { id: 'sitrus', name: 'Sitrus Berry', short: 'Sitrus' },
    leftovers: { id: 'leftovers', name: 'Leftovers', short: 'Leftovers' },
    'life-orb': { id: 'life-orb', name: 'Life Orb', short: 'Life Orb' },
    lum: { id: 'lum', name: 'Lum Berry', short: 'Lum Berry' },
    sash: { id: 'sash', name: 'Focus Sash', short: 'Sash' },
    none: { id: 'none', name: 'No Item', short: '' }
  };

  const PRIORITY_SLUGS = {
    'extreme-speed': 2,
    feint: 2,
    'first-impression': 2,
    'quick-attack': 1,
    'aqua-jet': 1,
    'mach-punch': 1,
    'bullet-punch': 1,
    'ice-shard': 1,
    'shadow-sneak': 1,
    'vacuum-wave': 1,
    'sucker-punch': 1,
    accelerock: 1,
    'water-shuriken': 1,
    'jet-punch': 1
  };

  const STATUS_MOVE_SLUGS = {
    'thunder-wave': 'PAR',
    glare: 'PAR',
    'stun-spore': 'PAR',
    'will-o-wisp': 'BRN',
    toxic: 'PSN',
    'poison-powder': 'PSN',
    'poison-gas': 'PSN'
  };

  const LEADERS = {
    brock: {
      name: 'Gym Leader Brock',
      team: ['onix', 'golem', 'aerodactyl'],
      items: ['sash', 'sitrus', 'life-orb']
    },
    misty: {
      name: 'Gym Leader Misty',
      team: ['starmie', 'golduck', 'gyarados'],
      items: ['life-orb', 'sitrus', 'leftovers']
    },
    surge: {
      name: 'Gym Leader Lt. Surge',
      team: ['raichu', 'magneton', 'electabuzz'],
      items: ['sash', 'leftovers', 'sitrus']
    },
    erika: {
      name: 'Gym Leader Erika',
      team: ['vileplume', 'tangela', 'venusaur'],
      items: ['leftovers', 'sitrus', 'lum']
    },
    sabrina: {
      name: 'Gym Leader Sabrina',
      team: ['alakazam', 'espeon', 'mr-mime'],
      items: ['sash', 'life-orb', 'leftovers']
    },
    blaine: {
      name: 'Gym Leader Blaine',
      team: ['arcanine', 'rapidash', 'magmar'],
      items: ['sitrus', 'life-orb', 'lum']
    },
    lance: {
      name: 'Dragon Master Lance',
      team: ['dragonite', 'gyarados', 'kingdra'],
      items: ['lum', 'leftovers', 'life-orb']
    },
    cynthia: {
      name: 'Champion Cynthia',
      team: ['garchomp', 'lucario', 'milotic'],
      items: ['life-orb', 'sash', 'leftovers']
    }
  };

  const arenaEl = document.getElementById('battle-arena');
  const fxCanvas = document.getElementById('battle-fx');
  const popupsEl = document.getElementById('battle-popups');
  const bannerEl = document.getElementById('battle-banner');
  const sfxBtn = document.getElementById('battle-sfx');
  const itemSelect = document.getElementById('battle-item');
  const turnEl = document.getElementById('battle-turn');
  const recordEl = document.getElementById('battle-record');
  const oppSelect = document.getElementById('battle-opponent');
  const movesEl = document.getElementById('battle-moves');
  const benchEl = document.getElementById('battle-bench');
  const logEl = document.getElementById('battle-log');
  const useTeamBtn = document.getElementById('battle-use-team');
  const newBtn = document.getElementById('battle-new');

  let muted = false;
  try {
    muted = localStorage.getItem(SFX_KEY) === 'off';
    const storedItem = localStorage.getItem(ITEM_KEY);
    if (itemSelect && storedItem && ITEMS[storedItem]) {
      itemSelect.value = storedItem;
    }
  } catch {
    // default on
  }
  const syncSfxBtn = () => {
    if (!sfxBtn) {
      return;
    }
    sfxBtn.textContent = muted ? 'SFX: Off' : 'SFX: On';
    sfxBtn.setAttribute('aria-pressed', String(!muted));
  };
  syncSfxBtn();
  sfxBtn?.addEventListener('click', () => {
    muted = !muted;
    try {
      localStorage.setItem(SFX_KEY, muted ? 'off' : 'on');
    } catch {
      // session-only
    }
    syncSfxBtn();
  });

  itemSelect?.addEventListener('change', () => {
    try {
      localStorage.setItem(ITEM_KEY, itemSelect.value);
    } catch {
      // session-only
    }
    const chosen = ITEMS[itemSelect.value] ? itemSelect.value : 'sitrus';
    player.forEach((f) => {
      if (!f.itemUsed && turn === 1) {
        f.item = chosen;
      }
    });
    renderAll();
  });

  let record = { wins: 0, losses: 0, defeated: [] };
  try {
    const r = JSON.parse(localStorage.getItem(RECORD_KEY));
    if (r && typeof r.wins === 'number') {
      record = {
        wins: r.wins,
        losses: Number(r.losses) || 0,
        defeated: Array.isArray(r.defeated) ? r.defeated : []
      };
    }
  } catch {
    // fresh
  }

  const saveRecord = () => {
    try {
      localStorage.setItem(RECORD_KEY, JSON.stringify(record));
    } catch {
      // session-only
    }
    if (recordEl) {
      recordEl.textContent = `W ${record.wins} · L ${record.losses}${record.defeated.length ? ` · ${record.defeated.length}/8 Gyms` : ''}`;
    }
  };

  let chart = null;
  let totalCount = null;
  let player = [];
  let foe = [];
  let pIdx = 0;
  let fIdx = 0;
  let turn = 1;
  let busy = false;
  let over = false;
  let mustSwitch = false;

  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
  const slugify = (s) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  const baseStat = (p, name) => Number(p.stats?.find((s) => s.name === name)?.value ?? 60);
  const calcHP = (b) =>
    window.PokeMath
      ? window.PokeMath.calcHP(b, LEVEL)
      : Math.floor(((2 * b + 31) * LEVEL) / 100) + LEVEL + 10;
  const calcStat = (b) =>
    window.PokeMath
      ? window.PokeMath.calcStat(b, LEVEL)
      : Math.floor(((2 * b + 31) * LEVEL) / 100) + 5;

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
      // audio blocked
    }
  };

  const readSavedTeam = () => {
    try {
      const v = JSON.parse(localStorage.getItem(TEAM_KEY));
      return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, SQUAD_SIZE) : [];
    } catch {
      return [];
    }
  };

  function parseMoveStatus(m) {
    const slug = m.name || '';
    if (STATUS_MOVE_SLUGS[slug]) {
      return { status: STATUS_MOVE_SLUGS[slug], chance: 100 };
    }
    const mapAilment = (raw) => {
      const a = String(raw || '').toLowerCase();
      if (a === 'burn') {
        return 'BRN';
      }
      if (a === 'paralysis') {
        return 'PAR';
      }
      if (a === 'poison' || a === 'badly-poisoned') {
        return 'PSN';
      }
      return null;
    };
    const fromApi = mapAilment(m.ailment);
    if (fromApi) {
      return { status: fromApi, chance: Number(m.ailmentChance) || 100 };
    }
    const txt = String(m.shortEffect || '');
    const pctMatch = txt.match(/(\d+)%\s+chance to\s+(burn|paralyze|poison)/i);
    if (pctMatch) {
      const verb = pctMatch[2].toLowerCase();
      return {
        status: verb === 'burn' ? 'BRN' : verb === 'paralyze' ? 'PAR' : 'PSN',
        chance: Number(pctMatch[1]) || 10
      };
    }
    if (/\bburns the target\b/i.test(txt)) {
      return { status: 'BRN', chance: 100 };
    }
    if (/\bparalyzes the target\b/i.test(txt)) {
      return { status: 'PAR', chance: 100 };
    }
    if (/\b(badly )?poisons the target\b/i.test(txt)) {
      return { status: 'PSN', chance: 100 };
    }
    return { status: null, chance: 0 };
  }

  async function buildMoves(p) {
    const reversed = [...(p.moves || [])].reverse();
    // Surface 1 learned priority move or status move alongside top level-up attacks
    const tactical = (p.moves || []).find((m) => {
      const s = slugify(m.name);
      return Boolean(PRIORITY_SLUGS[s] || STATUS_MOVE_SLUGS[s]);
    });
    const ordered = tactical
      ? [
          ...reversed.filter((m) => m.name !== tactical.name).slice(0, 3),
          tactical,
          ...reversed.slice(3)
        ]
      : reversed;

    const usable = [];
    const seen = new Set();
    const inspectBatch = async (batch) => {
      const details = await Promise.all(
        batch.map((m) => fetchJSON(`/api/move/${encodeURIComponent(slugify(m.name))}`))
      );
      for (const m of details) {
        if (!m || seen.has(m.name)) {
          continue;
        }
        seen.add(m.name);
        const cls = m.meta.find((x) => x.label === 'Class')?.value;
        const power = Number(m.meta.find((x) => x.label === 'Power')?.value) || 0;
        const priority = Number(m.priority) || PRIORITY_SLUGS[m.name] || 0;
        const { status, chance } = parseMoveStatus(m);
        const isDamaging = power > 0 && (cls === 'Physical' || cls === 'Special');
        const isStatus = power === 0 && cls === 'Status' && Boolean(status);
        if (isDamaging || (isStatus && !usable.some((u) => u.power === 0))) {
          usable.push({
            name: m.displayName,
            type: m.type || 'normal',
            power,
            cls: isStatus ? 'Status' : cls,
            priority,
            status,
            statusChance: chance
          });
        }
        if (usable.length === 4) {
          break;
        }
      }
    };

    await inspectBatch(ordered.slice(0, 4));
    if (usable.filter((u) => u.power > 0).length < 2 && ordered.length > 4) {
      await inspectBatch(ordered.slice(4, 6));
    }
    if (!usable.some((u) => u.power > 0)) {
      usable.unshift({
        name: `${cap(p.types[0])} Strike`,
        type: p.types[0],
        power: 65,
        cls: 'Physical',
        priority: 0,
        status: null,
        statusChance: 0
      });
    }
    if (usable.length === 1) {
      usable.push({
        name: 'Quick Attack',
        type: 'normal',
        power: 40,
        cls: 'Physical',
        priority: 1,
        status: null,
        statusChance: 0
      });
    }
    return usable.slice(0, 4);
  }

  async function toFighter(p, item = 'sitrus') {
    const maxHp = calcHP(baseStat(p, 'HP'));
    const fallbackImage = p.image || p.sprite || '';
    const frontSprite =
      p.animatedSprite || p.media?.find((m) => m.mode === 'animated')?.src || fallbackImage;
    const backSprite = p.animatedBackSprite || frontSprite;
    return {
      name: p.name,
      displayName: p.displayName,
      types: p.types,
      image: fallbackImage,
      frontSprite,
      backSprite,
      usesBackSprite: Boolean(p.animatedBackSprite),
      cryUrl: p.cryUrl,
      hp: maxHp,
      maxHp,
      atk: calcStat(baseStat(p, 'Attack')),
      def: calcStat(baseStat(p, 'Defense')),
      spa: calcStat(baseStat(p, 'Sp. Atk')),
      spd: calcStat(baseStat(p, 'Sp. Def')),
      spe: calcStat(baseStat(p, 'Speed')),
      status: null,
      item: ITEMS[item] ? item : 'none',
      itemUsed: false,
      moves: await buildMoves(p)
    };
  }

  function effectiveSpeed(fighter) {
    return fighter.status === 'PAR' ? Math.max(1, Math.floor(fighter.spe * 0.5)) : fighter.spe;
  }

  function effectiveness(moveType, defTypes) {
    return defTypes.reduce((acc, t) => acc * (chart?.matrix?.[moveType]?.[t] ?? 1), 1);
  }

  function canInflictStatus(status, defender) {
    if (!status || defender.status || defender.hp <= 0) {
      return false;
    }
    if (status === 'BRN' && defender.types.includes('fire')) {
      return false;
    }
    if (status === 'PAR' && defender.types.includes('electric')) {
      return false;
    }
    if (
      status === 'PSN' &&
      (defender.types.includes('poison') || defender.types.includes('steel'))
    ) {
      return false;
    }
    return true;
  }

  function computeDamage(attacker, defender, move, allowRandom = true) {
    if (move.cls === 'Status' || move.power <= 0) {
      return { dmg: 0, eff: canInflictStatus(move.status, defender) ? 1 : 0, crit: false };
    }
    const eff = effectiveness(move.type, defender.types);
    if (eff === 0) {
      return { dmg: 0, eff, crit: false };
    }
    const A = move.cls === 'Physical' ? attacker.atk : attacker.spa;
    const D = move.cls === 'Physical' ? defender.def : defender.spd;
    const stab = attacker.types.includes(move.type) ? 1.5 : 1;
    const burnMod = attacker.status === 'BRN' && move.cls === 'Physical' ? 0.5 : 1;
    const orbMod = attacker.item === 'life-orb' && !attacker.itemUsed ? 1.3 : 1;
    const crit = allowRandom && Math.random() < 1 / 16;
    const roll = allowRandom ? 0.85 + Math.random() * 0.15 : 0.925;
    const base = Math.floor(
      Math.floor((Math.floor((2 * LEVEL) / 5 + 2) * move.power * A) / D) / 50 + 2
    );
    const dmg = Math.max(
      1,
      Math.floor(base * stab * eff * burnMod * orbMod * (crit ? 1.5 : 1) * roll)
    );
    return { dmg, eff, crit };
  }

  function log(line, cls = '') {
    const p = document.createElement('p');
    if (cls) {
      p.className = cls;
    }
    p.textContent = line;
    logEl.prepend(p);
  }

  function triggerAnim(el, cls, ms = 420) {
    if (!el) {
      return;
    }
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    window.setTimeout(() => el.classList.remove(cls), ms);
  }

  function showBanner(text) {
    if (!bannerEl) {
      return;
    }
    bannerEl.textContent = text;
    bannerEl.hidden = !text;
  }

  function showPopup(targetEl, text, cls = '') {
    if (!popupsEl || !arenaEl || !targetEl) {
      return;
    }
    const ar = arenaEl.getBoundingClientRect();
    const tr = targetEl.getBoundingClientRect();
    const pop = document.createElement('span');
    pop.className = `battle-popup mono ${cls}`.trim();
    pop.textContent = text;
    pop.style.left = `${tr.left - ar.left + tr.width / 2}px`;
    pop.style.top = `${tr.top - ar.top + tr.height * 0.22}px`;
    popupsEl.append(pop);
    window.setTimeout(() => pop.remove(), 950);
  }

  function playSfx(kind) {
    window.BattleFX?.playSound(kind, muted);
  }

  function renderSide(prefix, squad, idx) {
    const active = squad[idx];
    document.getElementById(`${prefix}-name`).textContent = active.displayName;
    const statusRow = document.getElementById(`${prefix}-status`);
    if (statusRow) {
      let pills = '';
      if (active.status) {
        pills += `<span class="battle-ailment is-${active.status.toLowerCase()} mono">${esc(active.status)}</span>`;
      }
      const itemLabel = !active.itemUsed && ITEMS[active.item]?.short;
      if (itemLabel) {
        pills += `<span class="battle-item-pill mono" title="Held Item: ${esc(ITEMS[active.item].name)}">@ ${esc(itemLabel)}</span>`;
      }
      statusRow.innerHTML = pills;
    }

    const img = document.getElementById(`${prefix}-img`);
    const sideEl = img.closest('.battle-side');
    const desiredSrc = prefix === 'you' ? active.backSprite : active.frontSprite;
    const changedMon = img.dataset.key !== `${prefix}:${active.name}`;
    if (changedMon) {
      img.dataset.key = `${prefix}:${active.name}`;
      img.onerror = () => {
        if (img.src !== active.image && active.image) {
          img.src = active.image;
        }
      };
      img.src = desiredSrc;
    }
    img.alt = active.displayName;
    img.classList.toggle('is-flipped', prefix === 'you' && !active.usesBackSprite);
    img.classList.toggle('is-fainted', active.hp <= 0);

    document.getElementById(`${prefix}-types`).replaceChildren(
      ...active.types.map((t) => {
        const s = document.createElement('span');
        s.className = `type-badge type-${t}`;
        s.textContent = t;
        return s;
      })
    );

    const pct = Math.max(0, Math.round((active.hp / active.maxHp) * 100));
    const bar = document.getElementById(`${prefix}-hp-bar`);
    const trail = document.getElementById(`${prefix}-hp-trail`);
    if (trail) {
      if (changedMon) {
        trail.style.transition = 'none';
        trail.style.width = `${pct}%`;
        void trail.offsetWidth;
        trail.style.transition = '';
      } else {
        trail.style.width = `${pct}%`;
      }
    }
    bar.style.width = `${pct}%`;
    bar.className = `stat-bar ${pct <= 22 ? 'stat-low' : pct <= 55 ? 'stat-mid' : 'stat-high'}`;
    sideEl?.classList.toggle('is-danger', active.hp > 0 && pct <= 22);
    document.getElementById(`${prefix}-hp-text`).textContent = `${active.hp} / ${active.maxHp} HP`;

    document.getElementById(`${prefix}-dots`).replaceChildren(
      ...squad.map((m) => {
        const dot = document.createElement('span');
        dot.className = `battle-dot${m.hp <= 0 ? ' is-ko' : ''}`;
        dot.title = `${m.displayName}: ${m.hp}/${m.maxHp} HP${m.status ? ` [${m.status}]` : ''}`;
        return dot;
      })
    );
  }

  function renderAll() {
    if (!player.length || !foe.length) {
      return;
    }
    turnEl.textContent = over ? 'Battle Over' : `Turn ${turn}`;
    renderSide('you', player, pIdx);
    renderSide('foe', foe, fIdx);

    const active = player[pIdx];
    const opp = foe[fIdx];
    movesEl.replaceChildren(
      ...active.moves.map((m, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `battle-move-btn type-${m.type}`;
        btn.disabled = busy || over || mustSwitch;
        const isStatus = m.cls === 'Status' || m.power <= 0;
        const eff = isStatus
          ? canInflictStatus(m.status, opp)
            ? 1
            : 0
          : effectiveness(m.type, opp.types);
        const effTag = isStatus
          ? eff === 0
            ? 'IMMUNE'
            : m.status
          : eff > 1
            ? 'SE'
            : eff === 0
              ? '0×'
              : eff < 1
                ? '½×'
                : '';
        const priTag = m.priority > 0 ? `+${m.priority} PRI` : '';
        const procTag = !isStatus && m.status ? `${m.statusChance}% ${m.status}` : '';
        const metaParts = [
          m.type.toUpperCase(),
          isStatus ? 'STATUS' : `BP ${Number(m.power)}`,
          priTag,
          effTag || procTag
        ].filter(Boolean);
        btn.innerHTML =
          `<strong>${esc(m.name)}</strong>` +
          `<span class="mono">${esc(metaParts.join(' · '))}</span>`;
        btn.addEventListener('click', () => void runTurn({ type: 'move', index: idx }));
        return btn;
      })
    );

    benchEl.replaceChildren(
      ...player.map((m, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tool-btn battle-switch-btn';
        btn.disabled = busy || over || idx === pIdx || m.hp <= 0;
        btn.textContent = `${m.displayName} (${m.hp}/${m.maxHp})${m.status ? ` [${m.status}]` : ''}`;
        btn.addEventListener('click', () => void runTurn({ type: 'switch', index: idx }));
        return btn;
      })
    );
  }

  const sleep = (ms) => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return new Promise((r) => setTimeout(r, reduce ? 80 : ms));
  };

  function checkSitrus(fighter, prefix, sideLabel) {
    if (
      fighter.hp > 0 &&
      fighter.hp <= Math.floor(fighter.maxHp / 2) &&
      fighter.item === 'sitrus' &&
      !fighter.itemUsed
    ) {
      fighter.itemUsed = true;
      const heal = Math.max(1, Math.floor(fighter.maxHp / 4));
      fighter.hp = Math.min(fighter.maxHp, fighter.hp + heal);
      const img = document.getElementById(`${prefix}-img`);
      renderSide(prefix, prefix === 'you' ? player : foe, prefix === 'you' ? pIdx : fIdx);
      showPopup(img, `+${heal} SITRUS`, 'is-heal');
      log(`${sideLabel}${fighter.displayName}'s Sitrus Berry restored ${heal} HP!`);
    }
  }

  function applyStatus(defender, defPrefix, defSideLabel, status) {
    if (!canInflictStatus(status, defender)) {
      return false;
    }
    const defImg = document.getElementById(`${defPrefix}-img`);
    defender.status = status;
    const statusLabel = status === 'BRN' ? 'burned' : status === 'PAR' ? 'paralyzed' : 'poisoned';
    showPopup(defImg, `${status}!`, 'is-status');
    log(`${defSideLabel}${defender.displayName} was ${statusLabel}!`);

    if (defender.item === 'lum' && !defender.itemUsed) {
      defender.itemUsed = true;
      defender.status = null;
      window.setTimeout(() => showPopup(defImg, 'LUM CURED!', 'is-heal is-sub'), 160);
      log(`${defSideLabel}${defender.displayName}'s Lum Berry cured its ${statusLabel} status!`);
    }
    renderSide(defPrefix, defPrefix === 'you' ? player : foe, defPrefix === 'you' ? pIdx : fIdx);
    return true;
  }

  function pickAiMove() {
    const attacker = foe[fIdx];
    const defender = player[pIdx];
    const fasterPlayer = effectiveSpeed(defender) > effectiveSpeed(attacker);
    let best = attacker.moves[0];
    let bestScore = -1;
    attacker.moves.forEach((m) => {
      let score = 0;
      if (m.cls === 'Status' || m.power <= 0) {
        score =
          canInflictStatus(m.status, defender) && defender.hp > defender.maxHp * 0.45 ? 52 : 0;
      } else {
        const est = computeDamage(attacker, defender, m, false).dmg;
        const koBonus = est >= defender.hp ? (fasterPlayer && m.priority > 0 ? 220 : 90) : 0;
        const priBonus = fasterPlayer && m.priority > 0 ? 18 : 0;
        score = est + koBonus + priBonus;
      }
      score *= 0.92 + Math.random() * 0.16;
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    });
    return best;
  }

  async function animateAttack(attacker, defender, move, atkPrefix, defPrefix, sideLabel) {
    const atkImg = document.getElementById(`${atkPrefix}-img`);
    const defImg = document.getElementById(`${defPrefix}-img`);
    const defHud = defImg?.closest('.battle-side')?.querySelector('.battle-hud');
    const defSideLabel = defPrefix === 'foe' ? 'Foe ' : '';

    // 25% full paralysis check
    if (attacker.status === 'PAR' && Math.random() < 0.25) {
      playSfx('resisted');
      triggerAnim(atkImg, 'anim-hit', 360);
      showBanner(`${sideLabel}${attacker.displayName} is paralyzed! It can't move!`);
      showPopup(atkImg, 'PARALYZED!', 'is-status');
      log(`${sideLabel}${attacker.displayName} is paralyzed and couldn't move!`);
      await sleep(460);
      return;
    }

    const isStatusMove = move.cls === 'Status' || move.power <= 0;
    const { dmg: rawDmg, eff, crit } = computeDamage(attacker, defender, move, true);

    showBanner(`${sideLabel}${attacker.displayName} used ${move.name}!`);
    const lungeCls =
      move.cls === 'Physical'
        ? atkPrefix === 'you'
          ? 'anim-lunge-you'
          : 'anim-lunge-foe'
        : 'anim-cast';
    triggerAnim(atkImg, lungeCls, 560);

    const onImpact = () => {
      if (isStatusMove) {
        if (!applyStatus(defender, defPrefix, defSideLabel, move.status)) {
          playSfx('miss');
          triggerAnim(defImg, 'anim-dodge', 360);
          showPopup(defImg, defender.status ? 'ALREADY SET' : 'IMMUNE', 'is-zero');
          log(`But it failed against ${defSideLabel}${defender.displayName}!`, 'log-zero');
        } else {
          playSfx('hit');
          triggerAnim(defHud, 'anim-hud-hit', 360);
        }
        return;
      }

      let dmg = rawDmg;
      let sashTriggered = false;
      if (
        eff > 0 &&
        defender.hp === defender.maxHp &&
        dmg >= defender.hp &&
        defender.item === 'sash' &&
        !defender.itemUsed
      ) {
        defender.itemUsed = true;
        dmg = Math.max(0, defender.hp - 1);
        sashTriggered = true;
      }

      defender.hp = Math.max(0, defender.hp - dmg);
      renderSide(defPrefix, defPrefix === 'you' ? player : foe, defPrefix === 'you' ? pIdx : fIdx);

      if (eff === 0) {
        playSfx('miss');
        triggerAnim(defImg, 'anim-dodge', 360);
        showPopup(defImg, 'NO EFFECT', 'is-zero');
      } else {
        playSfx(crit ? 'crit' : eff >= 2 ? 'se' : eff < 1 ? 'resisted' : 'hit');
        if (defender.hp > 0) {
          triggerAnim(defImg, 'anim-hit', 440);
        }
        triggerAnim(defHud, 'anim-hud-hit', 380);
        if (crit || eff >= 2) {
          triggerAnim(arenaEl, 'anim-shake', 380);
        }
        const popText = crit ? `CRIT! -${dmg}` : `-${dmg}`;
        const popCls = crit ? 'is-crit' : eff >= 2 ? 'is-se' : eff < 1 ? 'is-res' : '';
        showPopup(defImg, popText, popCls);
        if (sashTriggered) {
          window.setTimeout(() => showPopup(defImg, 'FOCUS SASH!', 'is-sub is-se'), 140);
          log(`${defSideLabel}${defender.displayName} hung on using its Focus Sash!`);
        } else if (eff >= 2) {
          window.setTimeout(() => showPopup(defImg, 'SUPER EFFECTIVE!', 'is-sub is-se'), 140);
        } else if (eff < 1) {
          window.setTimeout(() => showPopup(defImg, 'NOT VERY EFFECTIVE', 'is-sub is-res'), 140);
        }
      }

      const effText =
        eff === 0
          ? " — It doesn't affect " + defender.displayName + '!'
          : eff >= 2
            ? " — It's super effective!"
            : eff < 1
              ? " — It's not very effective."
              : '';
      log(
        `${sideLabel}${attacker.displayName} used ${move.name}${crit ? ' (CRIT!)' : ''} for ${dmg} dmg${effText}`,
        eff >= 2 ? 'log-se' : eff === 0 ? 'log-zero' : ''
      );

      // Secondary status proc on damaging move
      if (
        eff > 0 &&
        defender.hp > 0 &&
        move.status &&
        move.statusChance > 0 &&
        Math.random() * 100 < move.statusChance
      ) {
        applyStatus(defender, defPrefix, defSideLabel, move.status);
      }

      // Defender Sitrus Berry check
      checkSitrus(defender, defPrefix, defSideLabel);

      // Attacker Life Orb recoil
      if (eff > 0 && attacker.hp > 0 && attacker.item === 'life-orb' && !attacker.itemUsed) {
        const recoil = Math.max(1, Math.floor(attacker.maxHp / 10));
        attacker.hp = Math.max(0, attacker.hp - recoil);
        renderSide(
          atkPrefix,
          atkPrefix === 'you' ? player : foe,
          atkPrefix === 'you' ? pIdx : fIdx
        );
        showPopup(atkImg, `-${recoil} ORB`, 'is-res');
      }
    };

    if (window.BattleFX) {
      await window.BattleFX.playMove({
        canvas: fxCanvas,
        fromEl: atkImg,
        toEl: defImg,
        move,
        eff,
        crit,
        muted,
        onImpact
      });
    } else {
      onImpact();
      await sleep(300);
    }

    await sleep(160);
  }

  async function runEndOfTurn() {
    const sides = [
      { mon: player[pIdx], prefix: 'you', label: '' },
      { mon: foe[fIdx], prefix: 'foe', label: 'Foe ' }
    ];
    for (const { mon, prefix, label } of sides) {
      if (over || mustSwitch || !mon || mon.hp <= 0) {
        continue;
      }
      const img = document.getElementById(`${prefix}-img`);
      if (mon.item === 'leftovers' && !mon.itemUsed && mon.hp < mon.maxHp) {
        const heal = Math.max(1, Math.floor(mon.maxHp / 16));
        mon.hp = Math.min(mon.maxHp, mon.hp + heal);
        renderSide(prefix, prefix === 'you' ? player : foe, prefix === 'you' ? pIdx : fIdx);
        showPopup(img, `+${heal} LEFTOVERS`, 'is-heal');
        log(`${label}${mon.displayName} restored ${heal} HP with Leftovers.`);
        await sleep(220);
      }
      if (mon.status === 'BRN' || mon.status === 'PSN') {
        const chip = Math.max(1, Math.floor(mon.maxHp / (mon.status === 'PSN' ? 8 : 16)));
        mon.hp = Math.max(0, mon.hp - chip);
        renderSide(prefix, prefix === 'you' ? player : foe, prefix === 'you' ? pIdx : fIdx);
        showPopup(img, `-${chip} ${mon.status}`, 'is-status');
        log(
          `${label}${mon.displayName} took ${chip} damage from its ${mon.status === 'BRN' ? 'burn' : 'poison'}!`
        );
        checkSitrus(mon, prefix, label);
        await sleep(240);
        if (await checkAfterHit()) {
          return;
        }
      }
    }
  }

  async function checkAfterHit() {
    if (foe[fIdx].hp <= 0) {
      playSfx('faint');
      showBanner(`Foe ${foe[fIdx].displayName} fainted!`);
      log(`Foe ${foe[fIdx].displayName} fainted!`, 'log-ko');
      await sleep(460);
      const nextFoe = foe.findIndex((m) => m.hp > 0);
      if (nextFoe === -1) {
        over = true;
        record.wins += 1;
        const oppKey = oppSelect?.value;
        if (oppKey && LEADERS[oppKey] && !record.defeated.includes(oppKey)) {
          record.defeated.push(oppKey);
        }
        saveRecord();
        playSfx('win');
        showBanner('VICTORY!');
        void window.BattleFX?.playVictory({ canvas: fxCanvas });
        log(
          oppKey && LEADERS[oppKey]
            ? `Victory! You defeated ${LEADERS[oppKey].name}!`
            : 'Victory! You defeated the opposing squad!',
          'log-win'
        );
      } else {
        fIdx = nextFoe;
        log(`Opponent sent out ${foe[fIdx].displayName}!`);
        renderSide('foe', foe, fIdx);
        const foeEl = document.getElementById('foe-img');
        triggerAnim(foeEl, 'anim-sendout', 520);
        playSfx('sendout');
        if (!muted) {
          playCry(foe[fIdx].cryUrl);
        }
        showBanner(`Opponent sent out ${foe[fIdx].displayName}!`);
        await (window.BattleFX?.playSendout({
          canvas: fxCanvas,
          targets: [{ el: foeEl, fromLeft: false }]
        }) || sleep(360));
      }
      return true;
    }
    if (player[pIdx].hp <= 0) {
      playSfx('faint');
      showBanner(`${player[pIdx].displayName} fainted!`);
      log(`${player[pIdx].displayName} fainted!`, 'log-ko');
      await sleep(460);
      const nextP = player.findIndex((m) => m.hp > 0);
      if (nextP === -1) {
        over = true;
        record.losses += 1;
        saveRecord();
        showBanner('DEFEAT');
        log('Defeat! All of your Pokemon fainted.', 'log-loss');
      } else {
        mustSwitch = true;
        showBanner('Choose your next Pokemon!');
        log('Choose your next Pokemon from the bench.');
      }
      return true;
    }
    return false;
  }

  async function runTurn(action) {
    if (busy || over) {
      return;
    }
    busy = true;
    renderAll();

    if (action.type === 'switch') {
      pIdx = action.index;
      const freeSwitch = mustSwitch;
      mustSwitch = false;
      log(`Go, ${player[pIdx].displayName}!`);
      showBanner(`Go, ${player[pIdx].displayName}!`);
      renderAll();
      const youEl = document.getElementById('you-img');
      triggerAnim(youEl, 'anim-sendout', 520);
      playSfx('sendout');
      if (!muted) {
        playCry(player[pIdx].cryUrl);
      }
      await (window.BattleFX?.playSendout({
        canvas: fxCanvas,
        targets: [{ el: youEl, fromLeft: true }]
      }) || sleep(300));
      if (!freeSwitch) {
        await sleep(160);
        await animateAttack(foe[fIdx], player[pIdx], pickAiMove(), 'foe', 'you', 'Foe ');
        if (!(await checkAfterHit())) {
          await runEndOfTurn();
        }
        turn += 1;
      }
      if (!over && !mustSwitch) {
        showBanner('');
      }
      busy = false;
      renderAll();
      return;
    }

    const pMove = player[pIdx].moves[action.index];
    const fMove = pickAiMove();
    const pPri = pMove.priority || 0;
    const fPri = fMove.priority || 0;
    const pSpe = effectiveSpeed(player[pIdx]);
    const fSpe = effectiveSpeed(foe[fIdx]);
    const playerFirst =
      pPri !== fPri ? pPri > fPri : pSpe > fSpe || (pSpe === fSpe && Math.random() < 0.5);

    if (playerFirst) {
      await animateAttack(player[pIdx], foe[fIdx], pMove, 'you', 'foe', '');
      if (!(await checkAfterHit())) {
        await sleep(220);
        await animateAttack(foe[fIdx], player[pIdx], fMove, 'foe', 'you', 'Foe ');
        if (!(await checkAfterHit())) {
          await runEndOfTurn();
        }
      }
    } else {
      await animateAttack(foe[fIdx], player[pIdx], fMove, 'foe', 'you', 'Foe ');
      if (!(await checkAfterHit())) {
        await sleep(220);
        await animateAttack(player[pIdx], foe[fIdx], pMove, 'you', 'foe', '');
        if (!(await checkAfterHit())) {
          await runEndOfTurn();
        }
      }
    }

    turn += 1;
    if (!over && !mustSwitch) {
      showBanner('');
    }
    busy = false;
    renderAll();
  }

  async function startBattle(useSaved) {
    busy = true;
    over = false;
    mustSwitch = false;
    pIdx = 0;
    fIdx = 0;
    turn = 1;
    logEl.replaceChildren();
    movesEl.textContent = 'Drafting teams and moves…';
    benchEl.replaceChildren();

    try {
      if (!chart) {
        chart = await fetchJSON('/api/type-chart');
      }
      if (!totalCount) {
        const data = await fetchJSON('/api/species-count');
        totalCount = data?.count || 1025;
      }

      const pickRandomIds = (n, exclude = new Set()) => {
        const out = [];
        while (out.length < n) {
          const id = String(1 + Math.floor(Math.random() * totalCount));
          if (!exclude.has(id)) {
            exclude.add(id);
            out.push(id);
          }
        }
        return out;
      };

      const saved = useSaved ? readSavedTeam() : [];
      const playerSpecs = [...saved, ...pickRandomIds(Math.max(0, SQUAD_SIZE - saved.length))];
      const leaderKey = oppSelect?.value;
      const leader = leaderKey && LEADERS[leaderKey] ? LEADERS[leaderKey] : null;
      const foeSpecs = leader ? leader.team : pickRandomIds(SQUAD_SIZE);
      const chosenItem = itemSelect && ITEMS[itemSelect.value] ? itemSelect.value : 'sitrus';
      const aiPool = ['sitrus', 'leftovers', 'lum'];

      const [rawP, rawF] = await Promise.all([
        Promise.all(playerSpecs.map((id) => fetchJSON(`/api/pokemon/${encodeURIComponent(id)}`))),
        Promise.all(foeSpecs.map((id) => fetchJSON(`/api/pokemon/${encodeURIComponent(id)}`)))
      ]);

      player = await Promise.all(rawP.filter(Boolean).map((p) => toFighter(p, chosenItem)));
      foe = await Promise.all(
        rawF
          .filter(Boolean)
          .map((p, i) =>
            toFighter(p, leader?.items?.[i] || (chosenItem === 'none' ? 'none' : aiPool[i % 3]))
          )
      );
      if (!player.length || !foe.length) {
        throw new Error('Could not load squads');
      }

      showBanner('');
      log(
        `${leader ? `${leader.name} challenges you! ` : 'Battle started! '}${player[0].displayName} vs Foe ${foe[0].displayName}.`
      );
      renderSide('you', player, 0);
      renderSide('foe', foe, 0);
      const youEl = document.getElementById('you-img');
      const foeEl = document.getElementById('foe-img');
      triggerAnim(youEl, 'anim-sendout', 520);
      triggerAnim(foeEl, 'anim-sendout', 520);
      playSfx('sendout');
      void window.BattleFX?.playSendout({
        canvas: fxCanvas,
        targets: [
          { el: youEl, fromLeft: true },
          { el: foeEl, fromLeft: false }
        ]
      });
      if (!muted) {
        playCry(player[0].cryUrl);
      }
    } catch (err) {
      console.error('Failed to start battle:', err);
      log('Could not load teams. Click Start Battle to retry.', 'log-loss');
    } finally {
      busy = false;
      renderAll();
    }
  }

  useTeamBtn.addEventListener('click', () => void startBattle(true));
  newBtn.addEventListener('click', () => void startBattle(false));
  oppSelect?.addEventListener('change', () => void startBattle(readSavedTeam().length > 0));

  const forceTeam = new URLSearchParams(location.search).get('useTeam') === '1';
  saveRecord();
  void startBattle(forceTeam || readSavedTeam().length > 0);
})();
