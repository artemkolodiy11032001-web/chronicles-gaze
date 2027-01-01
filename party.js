// Модуль равноправного отряда, чудищ, статов, навыков F-S, ядер силы, эволюции и Гамбитов «Хроники Взора 2.0»
(function() {
  const RANKS = ["F", "E", "D", "C", "B", "A", "S"];
  const STAT_KEYS = ["str", "agi", "vit", "int", "wis", "per"];
  const STAT_NAMES = {
    str: "Сила (STR)", agi: "Ловкость (AGI)", vit: "Выносливость (VIT)",
    int: "Интеллект (INT)", wis: "Разум (WIS)", per: "Восприятие (PER)"
  };

  const ZERO_HP_MODES = {
    unconscious: { label: "Тяжёлое ранение / без сознания", icon: "🩸" },
    dead: { label: "Смерть", icon: "💀" },
    captured: { label: "Плен / сдача", icon: "⛓" },
    fled: { label: "Бегство с поля боя", icon: "🏃" },
    revive: { label: "Возрождение в храме / филактерии", icon: "✨" }
  };

  const GAMBIT_PRESETS = {
    aggression: {
      name: "Агрессия",
      rules: [
        { cond: "self_hp_lt_25", action: "use_heal_item" },
        { cond: "enemy_bleeding", action: "skill_attack" },
        { cond: "always", action: "skill_attack" },
        { cond: "always", action: "basic_attack" }
      ]
    },
    defender: {
      name: "Защита (Авангард)",
      rules: [
        { cond: "self_hp_lt_40", action: "skill_defend" },
        { cond: "ally_hp_lt_35", action: "skill_defend" },
        { cond: "always", action: "basic_attack" }
      ]
    },
    support: {
      name: "Поддержка и Лечение",
      rules: [
        { cond: "ally_hp_lt_50", action: "skill_heal" },
        { cond: "self_hp_lt_50", action: "skill_heal" },
        { cond: "always", action: "skill_buff" },
        { cond: "always", action: "basic_attack" }
      ]
    },
    hunter: {
      name: "Охота на слабых / тыл",
      rules: [
        { cond: "enemy_low_hp", action: "skill_attack" },
        { cond: "enemy_back_row", action: "ranged_or_skill" },
        { cond: "always", action: "basic_attack" }
      ]
    },
    survival: {
      name: "Осторожное выживание",
      rules: [
        { cond: "self_hp_lt_50", action: "use_heal_item" },
        { cond: "self_hp_lt_35", action: "skill_defend" },
        { cond: "always", action: "basic_attack" }
      ]
    }
  };

  window.PARTY_CONSTANTS = { RANKS, STAT_KEYS, STAT_NAMES, ZERO_HP_MODES, GAMBIT_PRESETS };

  window.calcMaxPools = function(member) {
    const s = member.stats || { str: 10, agi: 10, vit: 10, int: 10, wis: 10, per: 10 };
    const lv = Math.max(1, Number(member.level) || 1);
    const maxHp = Math.round(40 + (s.vit || 10) * 8 + (s.str || 10) * 2 + lv * 10);
    const maxMp = Math.round(20 + (s.wis || 10) * 6 + (s.int || 10) * 4 + lv * 5);
    return { maxHp, maxMp };
  };

  window.createPartyMember = function(opts = {}) {
    const stats = Object.assign({ str: 10, agi: 10, vit: 10, int: 10, wis: 10, per: 10 }, opts.stats || {});
    const isMonster = Boolean(opts.isMonster);
    const member = {
      id: opts.id || ("m_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 999)),
      name: opts.name || "Безымянный",
      species: opts.species || "Человек",
      isMonster,
      disguised: Boolean(opts.disguised),
      role: opts.role || "Странник",
      appearance: opts.appearance || "Обычный путник в дорожной одежде.",
      personality: opts.personality || "Сдержанный и рассудительный.",
      level: Math.max(1, Number(opts.level) || 1),
      xp: Number(opts.xp) || 0,
      statPoints: Number(opts.statPoints) || 0,
      stats,
      hp: 0, maxHp: 0, mp: 0, maxMp: 0,
      gold: Number(opts.gold) || 15,
      inRoster: opts.inRoster !== false,
      row: opts.row === "back" ? "back" : "front",
      onZeroHp: ZERO_HP_MODES[opts.onZeroHp] ? opts.onZeroHp : "unconscious",
      statusEffects: Array.isArray(opts.statusEffects) ? opts.statusEffects : [],
      immunities: Array.isArray(opts.immunities) ? opts.immunities : [],
      vulnerabilities: Array.isArray(opts.vulnerabilities) ? opts.vulnerabilities : [],
      skills: Array.isArray(opts.skills) && opts.skills.length > 0 ? opts.skills : [
        { id: "sk_basic", name: "Сильный удар", rank: "F", xp: 0, type: "attack", mpCost: 5, cd: 1, range: "melee", desc: "Мощный выпад оружием или когтями." }
      ],
      inventory: Array.isArray(opts.inventory) ? opts.inventory : ["Малое зелье лечения", "Походный паёк"],
      gambitPreset: opts.gambitPreset || "aggression",
      gambits: Array.isArray(opts.gambits) ? opts.gambits : JSON.parse(JSON.stringify(GAMBIT_PRESETS.aggression.rules)),
      coresAbsorbed: Number(opts.coresAbsorbed) || 0,
      evoStage: Number(opts.evoStage) || 0,
      nextEvo: opts.nextEvo || null
    };
    const pools = window.calcMaxPools(member);
    member.maxHp = pools.maxHp;
    member.maxMp = pools.maxMp;
    member.hp = typeof opts.hp === "number" ? Math.min(member.maxHp, opts.hp) : member.maxHp;
    member.mp = typeof opts.mp === "number" ? Math.min(member.maxMp, opts.mp) : member.maxMp;
    return member;
  };

  window.ensurePartyState = function(st) {
    if (!st.systemConfig) {
      st.systemConfig = {
        enableCores: true,
        enableEvolution: true,
        mapBounds: "bounded",
        statPointsPerLevel: 3
      };
    }
    if (!Array.isArray(st.party) || st.party.length === 0) {
      st.party = [
        window.createPartyMember({
          id: "m1", name: "Каэль", species: "Человек", role: "Мечник-авангард",
          appearance: "Парень в потёртой кожаной броне с полуторным мечом.",
          stats: { str: 13, agi: 11, vit: 12, int: 9, wis: 9, per: 10 }, row: "front",
          skills: [
            { id: "s1", name: "Рассекающий удар", rank: "F", xp: 0, type: "attack", mpCost: 6, cd: 1, range: "melee", effect: "bleed", desc: "Наносит урон и вызывает кровотечение." },
            { id: "s2", name: "Глухая оборона", rank: "F", xp: 0, type: "defend", mpCost: 5, cd: 2, range: "self", desc: "Повышает защиту на 2 хода." }
          ]
        }),
        window.createPartyMember({
          id: "m2", name: "Лира", species: "Эльф", role: "Следопыт-лучник",
          appearance: "Ловкая лучница в зелёном плаще с охотничьим луком.",
          stats: { str: 9, agi: 14, vit: 9, int: 11, wis: 10, per: 14 }, row: "back",
          gambitPreset: "hunter",
          gambits: JSON.parse(JSON.stringify(GAMBIT_PRESETS.hunter.rules)),
          skills: [
            { id: "s3", name: "Прицельный выстрел", rank: "F", xp: 0, type: "attack", mpCost: 6, cd: 1, range: "ranged", desc: "Точный выстрел в любой ряд врага." }
          ]
        })
      ];
    }
    if (!st.activeLeaderId || !st.party.some(m => m.id === st.activeLeaderId)) {
      const alive = st.party.find(m => m.inRoster && m.hp > 0) || st.party[0];
      st.activeLeaderId = alive.id;
    }
  };

  window.getActiveLeader = function(st) {
    window.ensurePartyState(st);
    return st.party.find(m => m.id === st.activeLeaderId) || st.party[0];
  };

  window.getActiveRoster = function(st) {
    window.ensurePartyState(st);
    return st.party.filter(m => m.inRoster);
  };

  window.grantMemberXp = function(member, xpAmount) {
    member.xp = (member.xp || 0) + Math.max(0, Math.round(xpAmount));
    let leveled = false;
    while (member.level < 100 && member.xp >= member.level * 100) {
      member.xp -= member.level * 100;
      member.level += 1;
      member.statPoints = (member.statPoints || 0) + 3;
      const pools = window.calcMaxPools(member);
      member.maxHp = pools.maxHp;
      member.maxMp = pools.maxMp;
      member.hp = member.maxHp;
      member.mp = member.maxMp;
      leveled = true;
    }
    return leveled;
  };

  window.trainSkillRank = function(skill, xpGain = 20) {
    if (!skill) return false;
    const idx = RANKS.indexOf(skill.rank || "F");
    if (idx === -1 || idx >= RANKS.length - 1) return false;
    skill.xp = (skill.xp || 0) + xpGain;
    const req = (idx + 1) * 100;
    if (skill.xp >= req) {
      skill.xp -= req;
      skill.rank = RANKS[idx + 1];
      return true;
    }
    return false;
  };

  window.allocateStatPoint = function(st, memberId, statKey) {
    const m = st.party.find(x => x.id === memberId);
    if (!m || !STAT_KEYS.includes(statKey) || (m.statPoints || 0) <= 0) return;
    if (typeof window.pushUndo === "function") window.pushUndo();
    m.statPoints -= 1;
    m.stats[statKey] = (m.stats[statKey] || 10) + 1;
    const pools = window.calcMaxPools(m);
    m.maxHp = pools.maxHp;
    m.maxMp = pools.maxMp;
    if (typeof window.saveGame === "function") window.saveGame();
    if (typeof window.renderAll === "function") window.renderAll();
  };

  window.absorbPowerCore = function(st, memberId, itemIdx) {
    const m = st.party.find(x => x.id === memberId);
    if (!m || !m.inventory[itemIdx]) return;
    const itemName = m.inventory[itemIdx];
    if (typeof window.pushUndo === "function") window.pushUndo();
    m.inventory.splice(itemIdx, 1);
    m.coresAbsorbed = (m.coresAbsorbed || 0) + 1;
    window.grantMemberXp(m, 45);
    if (typeof window.addLogEntry === "function") {
      window.addLogEntry(st, "system", `💎 ${m.name} поглотил «${itemName}» (ядер: ${m.coresAbsorbed}, +45 XP).`);
    }
    if (typeof window.saveGame === "function") window.saveGame();
    if (typeof window.renderAll === "function") window.renderAll();
  };

  window.triggerRaceEvolution = function(st, memberId) {
    const m = st.party.find(x => x.id === memberId);
    if (!m || !m.nextEvo) return;
    const ev = m.nextEvo;
    if (m.level < (ev.reqLevel || 10) || (m.coresAbsorbed || 0) < (ev.reqCores || 1)) return;
    if (typeof window.pushUndo === "function") window.pushUndo();
    const oldSpecies = m.species;
    m.species = ev.targetSpecies || (oldSpecies + " (Высший)");
    m.evoStage = (m.evoStage || 0) + 1;
    m.isMonster = true;
    if (ev.bonusStats) {
      STAT_KEYS.forEach(k => { m.stats[k] = (m.stats[k] || 10) + (Number(ev.bonusStats[k]) || 0); });
    }
    if (ev.newSkill && ev.newSkill.name) {
      m.skills.push(Object.assign({ id: "sk_" + Date.now(), rank: "E", xp: 0, mpCost: 10, cd: 2, range: "melee" }, ev.newSkill));
    }
    m.nextEvo = null;
    const pools = window.calcMaxPools(m);
    m.maxHp = pools.maxHp; m.maxMp = pools.maxMp;
    m.hp = m.maxHp; m.mp = m.maxMp;
    if (typeof window.addLogEntry === "function") {
      window.addLogEntry(st, "system", `🧬 ЭВОЛЮЦИЯ! ${m.name} (${oldSpecies} → ${m.species}) перешёл на новую ступень развития!`);
    }
    if (typeof window.saveGame === "function") window.saveGame();
    if (typeof window.renderAll === "function") window.renderAll();
  };

  window.buildPartyPromptContext = function(st) {
    window.ensurePartyState(st);
    const leader = window.getActiveLeader(st);
    const activeOthers = st.party.filter(m => m.inRoster && m.id !== leader.id);
    const reserveCount = st.party.filter(m => !m.inRoster).length;

    const skillsStr = leader.skills.map(s => `${s.name} [${s.rank}]`).join(", ");
    const invStr = leader.inventory.length > 0 ? leader.inventory.join(", ") : "пусто";
    const disguiseNote = leader.isMonster
      ? (leader.disguised ? " (Облик чудовища СКРЫТ маскировкой)" : " (ОТКРЫТЫЙ ОБЛИК ЧУДОВИЩА — вызывает страх/агрессию у людей, но уважение у монстров)")
      : "";

    let othersLine = "Идёт в одиночку.";
    if (activeOthers.length > 0) {
      const shown = activeOthers.slice(0, 3).map(o => `${o.name} (${o.species}, Lv.${o.level}, ${o.hp > 0 ? "в строю" : "ранен"})`).join("; ");
      const extra = activeOthers.length > 3 ? ` и ещё ${activeOthers.length - 3} бойцов` : "";
      othersLine = `Спутники в строю: ${shown}${extra}.`;
    }
    const campLine = reserveCount > 0 ? ` В резерве/лагере: ${reserveCount} чел.` : "";

    return `ТЕКУЩИЙ ЛИДЕР СЦЕНЫ: ${leader.name} (${leader.species}${disguiseNote}, Lv.${leader.level}, ${leader.role}).
Внешность и характер: ${leader.appearance} Характер: ${leader.personality}
Параметры лидера: HP ${leader.hp}/${leader.maxHp}, MP ${leader.mp}/${leader.maxMp}, Золото: ${leader.gold}.
Навыки лидера: ${skillsStr}. Инвентарь лидера: ${invStr}.
${othersLine}${campLine}`;
  };

  window.renderPartyBar = function(st) {
    const bar = document.getElementById("partyBar");
    if (!bar) return;
    window.ensurePartyState(st);
    bar.innerHTML = "";
    st.party.filter(m => m.inRoster).forEach(m => {
      const div = document.createElement("div");
      const isSel = m.id === st.activeLeaderId;
      div.className = `party-card ${isSel ? "selected" : ""} ${m.hp <= 0 ? "downed" : ""}`;
      div.onclick = () => {
        st.activeLeaderId = m.id;
        if (typeof window.renderAll === "function") window.renderAll();
      };
      const hpPct = Math.max(0, Math.min(100, Math.round((m.hp / Math.max(1, m.maxHp)) * 100)));
      const mpPct = Math.max(0, Math.min(100, Math.round((m.mp / Math.max(1, m.maxMp)) * 100)));
      const icon = m.isMonster ? (m.disguised ? "🎭" : "👹") : (m.row === "front" ? "🛡" : "🏹");
      div.innerHTML = `
        <div class="party-name">${icon} ${m.name}</div>
        <div class="party-meta"><span>${m.species}</span><span>Lv.${m.level}</span></div>
        <div class="mini-bars">
          <div class="mini-bar"><div style="width:${hpPct}%; background:#27ae60;"></div></div>
          <div class="mini-bar"><div style="width:${mpPct}%; background:#4a90e2;"></div></div>
        </div>`;
      bar.appendChild(div);
    });
  };

  window.renderPartyPane = function(st) {
    const pane = document.getElementById("partyPane");
    if (!pane) return;
    window.ensurePartyState(st);
    const m = window.getActiveLeader(st);
    const cfg = st.systemConfig || {};
    const zeroInfo = ZERO_HP_MODES[m.onZeroHp] || ZERO_HP_MODES.unconscious;

    const statsHtml = STAT_KEYS.map(k => `
      <div style="background:var(--bg); border:1px solid var(--border); border-radius:7px; padding:6px; text-align:center;">
        <div style="font-size:15px; font-weight:700; color:var(--gold);">${m.stats[k]}</div>
        <div style="font-size:10px; color:var(--text-muted);">${k.toUpperCase()}</div>
        ${m.statPoints > 0 ? `<button class="icon-btn gold" style="margin-top:3px; padding:2px 6px;" onclick="allocateStatPoint(state, '${m.id}', '${k}')">+1</button>` : ""}
      </div>`).join("");

    const skillsHtml = m.skills.map(s => `
      <div style="background:var(--bg); border:1px solid var(--border); border-radius:7px; padding:6px 8px; margin-top:5px;">
        <div style="display:flex; justify-content:space-between; font-weight:600;">
          <span>${s.name} <span style="color:var(--gold);">[Ранг ${s.rank}]</span></span>
          <span style="color:var(--accent-blue); font-size:11px;">${s.mpCost} MP</span>
        </div>
        <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">${s.desc || ""}</div>
      </div>`).join("");

    const invHtml = m.inventory.map((item, idx) => {
      const isCore = cfg.enableCores && /ядро|кристалл|душа/i.test(item);
      return `<span class="chip" style="margin:2px;">${item}${isCore ? ` <b onclick="absorbPowerCore(state,'${m.id}',${idx})" style="color:#2ecc71;">[Поглотить]</b>` : ""}</span>`;
    }).join("");

    const evoHtml = cfg.enableEvolution ? `
      <div class="card-box">
        <div style="font-weight:700; color:var(--gold);">🧬 Эволюция и Ядра силы</div>
        <div style="font-size:11px; color:var(--text-muted); margin-top:3px;">Ступень: ${m.evoStage} • Поглощено ядер: ${m.coresAbsorbed}</div>
        ${m.nextEvo ? `<div style="margin-top:6px; font-size:11px;">Следующая форма: <b>${m.nextEvo.targetSpecies}</b> (нужно Lv.${m.nextEvo.reqLevel}, ядер: ${m.nextEvo.reqCores})
          <button class="icon-btn gold" style="margin-left:6px;" onclick="triggerRaceEvolution(state,'${m.id}')" ${(m.level >= m.nextEvo.reqLevel && m.coresAbsorbed >= m.nextEvo.reqCores) ? "" : "disabled"}>Эволюционировать</button>
        </div>` : `<div style="font-size:11px; color:var(--text-muted); margin-top:4px;">Ветка эволюции пока не открыта.</div>`}
      </div>` : "";

    const rosterHtml = st.party.map(p => `
      <div style="display:flex; justify-content:space-between; align-items:center; background:var(--bg); border:1px solid var(--border); border-radius:7px; padding:6px 8px; margin-top:5px;">
        <span><b>${p.name}</b> (${p.species}, Lv.${p.level}) • ${p.inRoster ? (p.row === "front" ? "Передовая" : "Тыл") : "Резерв"}</span>
        <div style="display:flex; gap:4px;">
          <button class="icon-btn" onclick="toggleMemberRow('${p.id}')">Ряд</button>
          <button class="icon-btn" onclick="toggleMemberRoster('${p.id}')">${p.inRoster ? "В резерв" : "В строй"}</button>
        </div>
      </div>`).join("");

    pane.innerHTML = `
      <div class="card-box">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <h3 style="color:var(--gold);">${m.name} (${m.species}, Lv.${m.level})</h3>
          <span style="color:var(--gold); font-weight:700;">💰 ${m.gold}</span>
        </div>
        <div style="font-size:11px; color:var(--text-muted);">${m.role} • Ряд: <b>${m.row === "front" ? "Передовая" : "Тыл"}</b> • При 0 HP: <b>${zeroInfo.icon} ${zeroInfo.label}</b></div>
        <div style="margin-top:5px; font-size:11px;">HP: <b>${m.hp}/${m.maxHp}</b> • MP: <b>${m.mp}/${m.maxMp}</b> • XP: ${m.xp}/${m.level * 100}</div>
        ${m.isMonster ? `<div style="margin-top:6px;"><button class="icon-btn" onclick="toggleDisguise('${m.id}')">${m.disguised ? "🎭 Маскировка включена" : "👹 Облик чудовища открыт"}</button></div>` : ""}
        ${m.statPoints > 0 ? `<div style="margin-top:6px; color:#2ecc71; font-weight:700;">✨ Свободных очков характеристик: ${m.statPoints}</div>` : ""}
        <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin-top:8px;">${statsHtml}</div>
      </div>
      ${evoHtml}
      <div class="card-box">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <b>🎯 Тактика (Гамбит)</b>
          <select style="width:auto;" onchange="changeMemberGambit('${m.id}', this.value)">
            ${Object.entries(GAMBIT_PRESETS).map(([k, v]) => `<option value="${k}" ${m.gambitPreset === k ? "selected" : ""}>${v.name}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="card-box"><b>⚡ Навыки и ранги</b>${skillsHtml}</div>
      <div class="card-box"><b>🎒 Инвентарь</b><div style="margin-top:5px;">${invHtml || "Пусто"}</div></div>
      <div class="card-box"><b>👥 Весь ростер отряда (${st.party.length})</b>${rosterHtml}</div>
    `;
  };

  window.toggleMemberRow = function(id) {
    const m = window.state.party.find(x => x.id === id);
    if (!m) return;
    m.row = m.row === "front" ? "back" : "front";
    window.saveGame && window.saveGame();
    window.renderAll && window.renderAll();
  };

  window.toggleMemberRoster = function(id) {
    const st = window.state;
    const m = st.party.find(x => x.id === id);
    if (!m) return;
    if (m.inRoster && st.party.filter(x => x.inRoster).length <= 1) return;
    m.inRoster = !m.inRoster;
    window.ensurePartyState(st);
    window.saveGame && window.saveGame();
    window.renderAll && window.renderAll();
  };

  window.toggleDisguise = function(id) {
    const m = window.state.party.find(x => x.id === id);
    if (!m) return;
    m.disguised = !m.disguised;
    window.saveGame && window.saveGame();
    window.renderAll && window.renderAll();
  };

  window.changeMemberGambit = function(id, presetKey) {
    const m = window.state.party.find(x => x.id === id);
    if (!m || !GAMBIT_PRESETS[presetKey]) return;
    m.gambitPreset = presetKey;
    m.gambits = JSON.parse(JSON.stringify(GAMBIT_PRESETS[presetKey].rules));
    window.saveGame && window.saveGame();
    window.renderAll && window.renderAll();
  };
})();
