// Ядро 2-рядного тактического автобатлера, Гамбитов, статусов и исходов 0 HP «Хроники Взора 2.0»
(function() {
  const RANK_MULT = { F: 1.0, E: 1.18, D: 1.38, C: 1.62, B: 1.9, A: 2.25, S: 2.7 };

  function cloneUnitForBattle(src, side) {
    const stats = Object.assign({ str: 10, agi: 10, vit: 10, int: 10, wis: 10, per: 10 }, src.stats || {});
    const lv = Math.max(1, Number(src.level) || 1);
    const maxHp = src.maxHp || Math.round(40 + stats.vit * 8 + stats.str * 2 + lv * 10);
    const maxMp = src.maxMp || Math.round(20 + stats.wis * 6 + stats.int * 4 + lv * 5);
    return {
      id: src.id || ("u_" + Math.random().toString(36).slice(2, 7)),
      side, // "ally" | "enemy"
      name: src.name || "Боец",
      species: src.species || "Существо",
      level: lv,
      row: src.row === "back" ? "back" : "front",
      stats,
      hp: typeof src.hp === "number" ? Math.min(maxHp, src.hp) : maxHp,
      maxHp,
      mp: typeof src.mp === "number" ? Math.min(maxMp, src.mp) : maxMp,
      maxMp,
      onZeroHp: src.onZeroHp || (side === "ally" ? "unconscious" : "dead"),
      outcome: null, // null | "dead" | "unconscious" | "captured" | "fled" | "revive"
      immunities: Array.isArray(src.immunities) ? src.immunities : [],
      vulnerabilities: Array.isArray(src.vulnerabilities) ? src.vulnerabilities : [],
      skills: Array.isArray(src.skills) ? JSON.parse(JSON.stringify(src.skills)) : [],
      gambits: Array.isArray(src.gambits) ? JSON.parse(JSON.stringify(src.gambits)) : [{ cond: "always", action: "skill_attack" }, { cond: "always", action: "basic_attack" }],
      inventory: Array.isArray(src.inventory) ? [...src.inventory] : [],
      lootTable: src.lootTable || null,
      statuses: {}, // { stun: 1, bleed: 2, poison: 2, burn: 2, armor_break: 2, guard: 2 }
      cooldowns: {},
      usedSkills: {},
      atb: Math.round(Math.random() * 25)
    };
  }

  window.createBattleSession = function(st, arenaData) {
    const allies = (window.getActiveRoster ? window.getActiveRoster(st) : st.party.filter(m => m.inRoster))
      .filter(m => m.hp > 0)
      .map(m => cloneUnitForBattle(m, "ally"));

    const rawEnemies = (arenaData && Array.isArray(arenaData.enemies) && arenaData.enemies.length > 0)
      ? arenaData.enemies.slice(0, 8)
      : [
          { id: "e1", name: "Лесной гоблин-налётчик", species: "Гоблин", level: 3, row: "front", stats: { str: 10, agi: 12, vit: 9, int: 6, wis: 6, per: 10 }, onZeroHp: "dead", lootTable: { gold: 8, coreChance: 0.35, coreName: "Тусклое ядро гоблина (F)" } },
          { id: "e2", name: "Гоблин-пращник", species: "Гоблин", level: 2, row: "back", stats: { str: 8, agi: 13, vit: 7, int: 7, wis: 7, per: 11 }, onZeroHp: "fled", skills: [{ id: "es1", name: "Бросок камня", rank: "F", type: "attack", mpCost: 3, cd: 1, range: "ranged" }], lootTable: { gold: 5 } }
        ];

    const enemies = rawEnemies.map(e => cloneUnitForBattle(e, "enemy"));

    return {
      id: "bat_" + Date.now(),
      title: (arenaData && arenaData.battleTitle) || "Стычка на тропе",
      environment: (arenaData && arenaData.environment) || "Обычная местность",
      areaId: (arenaData && arenaData.areaId) || null,
      canRetreat: arenaData ? arenaData.canRetreat !== false : true,
      enemyRetreatPct: (arenaData && typeof arenaData.enemyRetreatPct === "number") ? arenaData.enemyRetreatPct : 30,
      turn: 0,
      finished: false,
      winner: null, // "ally" | "enemy" | "retreat"
      units: [...allies, ...enemies],
      logs: [`⚔ Начался бой: ${(arenaData && arenaData.battleTitle) || "Стычка"}!`],
      summary: null
    };
  };

  function getAliveSide(session, side) {
    return session.units.filter(u => u.side === side && !u.outcome && u.hp > 0);
  }

  function ensureFrontlineExists(session, side) {
    const alive = getAliveSide(session, side);
    if (alive.length > 0 && !alive.some(u => u.row === "front")) {
      alive.forEach(u => { u.row = "front"; });
    }
  }

  function getValidTargets(session, actor, isRanged) {
    const enemySide = actor.side === "ally" ? "enemy" : "ally";
    ensureFrontlineExists(session, enemySide);
    const aliveEnemies = getAliveSide(session, enemySide);
    if (isRanged) return aliveEnemies;
    const front = aliveEnemies.filter(u => u.row === "front");
    return front.length > 0 ? front : aliveEnemies;
  }

  function applyDamage(session, target, rawDmg, elemType, sourceName) {
    if (!target || target.outcome) return 0;
    let dmg = Math.max(1, rawDmg);
    if (elemType && target.immunities.includes(elemType)) {
      session.logs.push(`🛡 ${target.name} неуязвим к эффекту (${elemType})!`);
      return 0;
    }
    if (elemType && target.vulnerabilities.includes(elemType)) {
      dmg = Math.round(dmg * 1.45);
    }
    let def = target.stats.vit * 0.9 + (target.statuses.guard ? target.stats.vit * 0.8 : 0);
    if (target.statuses.armor_break) def *= 0.45;
    const finalDmg = Math.max(1, Math.round(dmg - def * 0.5));
    target.hp = Math.max(0, target.hp - finalDmg);
    session.logs.push(`💥 ${sourceName} → ${target.name}: -${finalDmg} HP (${target.hp}/${target.maxHp})`);

    if (target.hp === 0) {
      target.outcome = target.onZeroHp || (target.side === "ally" ? "unconscious" : "dead");
      const labels = {
        dead: "погиб!", unconscious: "тяжело ранен и без сознания!",
        captured: "сдался в плен!", fled: "сбежал с поля боя!", revive: "рассыпался, но возродится в святилище!"
      };
      session.logs.push(`⚡ ${target.name} (0 HP) — ${labels[target.outcome] || "выбыл!"}`);
    }
    return finalDmg;
  }

  function pickSkillByType(actor, types, needRanged) {
    return actor.skills.find(s => {
      if (!types.includes(s.type)) return false;
      if ((actor.cooldowns[s.id] || 0) > 0) return false;
      if (actor.mp < (s.mpCost || 0)) return false;
      if (needRanged && s.range !== "ranged" && s.range !== "aoe") return false;
      return true;
    });
  }

  function executeUnitTurn(session, actor) {
    if (actor.outcome || actor.hp <= 0) return;

    // Тик периодических статусов
    ["bleed", "poison", "burn"].forEach(dot => {
      if (actor.statuses[dot] > 0) {
        actor.statuses[dot] -= 1;
        const dotDmg = Math.max(2, Math.round(actor.maxHp * 0.06));
        applyDamage(session, actor, dotDmg, dot, `Эффект (${dot})`);
      }
    });
    if (actor.outcome || actor.hp <= 0) return;

    ["armor_break", "guard"].forEach(stKey => {
      if (actor.statuses[stKey] > 0) actor.statuses[stKey] -= 1;
    });
    Object.keys(actor.cooldowns).forEach(k => {
      if (actor.cooldowns[k] > 0) actor.cooldowns[k] -= 1;
    });

    if (actor.statuses.stun > 0) {
      actor.statuses.stun -= 1;
      session.logs.push(`💫 ${actor.name} оглушён и пропускает ход.`);
      return;
    }

    const allies = getAliveSide(session, actor.side);
    const rangedTargets = getValidTargets(session, actor, true);
    const meleeTargets = getValidTargets(session, actor, false);
    if (rangedTargets.length === 0) return;

    // Оценка Гамбитов сверху вниз
    let chosenAction = "basic_attack";
    for (const rule of actor.gambits) {
      const c = rule.cond;
      let ok = false;
      if (c === "always") ok = true;
      else if (c === "self_hp_lt_25") ok = (actor.hp / actor.maxHp) < 0.25;
      else if (c === "self_hp_lt_35") ok = (actor.hp / actor.maxHp) < 0.35;
      else if (c === "self_hp_lt_40") ok = (actor.hp / actor.maxHp) < 0.40;
      else if (c === "self_hp_lt_50") ok = (actor.hp / actor.maxHp) < 0.50;
      else if (c === "ally_hp_lt_35") ok = allies.some(a => (a.hp / a.maxHp) < 0.35);
      else if (c === "ally_hp_lt_50") ok = allies.some(a => (a.hp / a.maxHp) < 0.50);
      else if (c === "enemy_bleeding") ok = rangedTargets.some(e => e.statuses.bleed > 0);
      else if (c === "enemy_low_hp") ok = rangedTargets.some(e => (e.hp / e.maxHp) < 0.35);
      else if (c === "enemy_back_row") ok = rangedTargets.some(e => e.row === "back");
      if (ok) { chosenAction = rule.action; break; }
    }

    // 1. Использование лечебного предмета
    if (chosenAction === "use_heal_item") {
      const potIdx = actor.inventory.findIndex(i => /зелье|лечен|эликсир/i.test(i));
      if (potIdx !== -1) {
        const item = actor.inventory.splice(potIdx, 1)[0];
        const heal = Math.round(actor.maxHp * 0.4 + 15);
        actor.hp = Math.min(actor.maxHp, actor.hp + heal);
        session.logs.push(`🧪 ${actor.name} использует «${item}» (+${heal} HP).`);
        return;
      }
      chosenAction = "skill_heal";
    }

    // 2. Лечение навыком
    if (chosenAction === "skill_heal") {
      const sk = pickSkillByType(actor, ["heal"], false);
      if (sk) {
        const injured = [...allies].sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
        actor.mp -= (sk.mpCost || 0);
        actor.cooldowns[sk.id] = sk.cd || 2;
        actor.usedSkills[sk.id] = (actor.usedSkills[sk.id] || 0) + 1;
        const mult = RANK_MULT[sk.rank] || 1;
        const heal = Math.round((actor.stats.wis * 2.4 + actor.stats.int * 1.2 + 12) * mult);
        injured.hp = Math.min(injured.maxHp, injured.hp + heal);
        session.logs.push(`💚 ${actor.name} применяет «${sk.name} [${sk.rank}]» на ${injured.name} (+${heal} HP).`);
        return;
      }
      chosenAction = "basic_attack";
    }

    // 3. Защита / усиление
    if (chosenAction === "skill_defend" || chosenAction === "skill_buff") {
      const sk = pickSkillByType(actor, ["defend", "buff"], false);
      if (sk) {
        actor.mp -= (sk.mpCost || 0);
        actor.cooldowns[sk.id] = sk.cd || 2;
        actor.usedSkills[sk.id] = (actor.usedSkills[sk.id] || 0) + 1;
        actor.statuses.guard = 2;
        session.logs.push(`🛡 ${actor.name} активирует «${sk.name} [${sk.rank}]» (защита повышена).`);
        return;
      }
      chosenAction = "basic_attack";
    }

    // 4. Атакующий навык
    if (chosenAction === "skill_attack" || chosenAction === "ranged_or_skill") {
      const sk = pickSkillByType(actor, ["attack"], chosenAction === "ranged_or_skill");
      if (sk) {
        const isRng = sk.range === "ranged" || sk.range === "aoe";
        const pool = isRng ? rangedTargets : meleeTargets;
        const target = [...pool].sort((a, b) => a.hp - b.hp)[0];
        actor.mp -= (sk.mpCost || 0);
        actor.cooldowns[sk.id] = sk.cd || 1;
        actor.usedSkills[sk.id] = (actor.usedSkills[sk.id] || 0) + 1;
        const mult = RANK_MULT[sk.rank] || 1;
        const base = Math.max(actor.stats.str, actor.stats.agi, actor.stats.int) * 2.1 + actor.level * 2;
        const dmg = Math.round(base * mult * (0.9 + Math.random() * 0.2));
        applyDamage(session, target, dmg, sk.effect || "physical", `${actor.name} [${sk.name} ${sk.rank}]`);
        if (sk.effect && target && !target.outcome && !target.immunities.includes(sk.effect)) {
          target.statuses[sk.effect] = 2;
        }
        return;
      }
    }

    // 5. Обычная атака
    const isBack = actor.row === "back";
    const pool = isBack ? rangedTargets : meleeTargets;
    const target = [...pool].sort((a, b) => a.hp - b.hp)[0];
    const atkStat = isBack ? Math.max(actor.stats.agi, actor.stats.int) : actor.stats.str;
    const dmg = Math.round((atkStat * 1.6 + actor.level * 1.5) * (0.9 + Math.random() * 0.2));
    applyDamage(session, target, dmg, "physical", actor.name);
  }

  window.stepBattleRound = function(session) {
    if (!session || session.finished) return session;
    session.turn += 1;

    // Накопление инициативы до следующего хода активного бойца
    let active = null;
    let guardLoop = 0;
    while (!active && guardLoop < 40) {
      guardLoop++;
      const alive = session.units.filter(u => !u.outcome && u.hp > 0);
      if (alive.length === 0) break;
      alive.forEach(u => { u.atb += (u.stats.agi || 10) + Math.round((u.stats.per || 10) * 0.3); });
      alive.sort((a, b) => b.atb - a.atb);
      if (alive[0].atb >= 100) {
        active = alive[0];
        active.atb -= 100;
      }
    }

    if (active) executeUnitTurn(session, active);

    // Проверка морали и бегства врагов
    const aliveAllies = getAliveSide(session, "ally");
    const aliveEnemies = getAliveSide(session, "enemy");
    const allEnemies = session.units.filter(u => u.side === "enemy");
    const totalEnemyHp = aliveEnemies.reduce((s, u) => s + u.hp, 0);
    const maxEnemyHp = Math.max(1, allEnemies.reduce((s, u) => s + u.maxHp, 0));

    if (aliveEnemies.length > 0 && (totalEnemyHp / maxEnemyHp) * 100 <= session.enemyRetreatPct && session.canRetreat) {
      aliveEnemies.forEach(e => { e.outcome = "fled"; });
      session.logs.push(`🏃 Уцелевшие враги дрогнули и бежали с поля боя!`);
    }

    if (getAliveSide(session, "enemy").length === 0) {
      session.finished = true;
      session.winner = "ally";
      session.logs.push(`🏆 Победа отряда!`);
    } else if (aliveAllies.length === 0 || session.turn >= 120) {
      session.finished = true;
      session.winner = "enemy";
      session.logs.push(`💀 Отряд потерпел поражение...`);
    }
    return session;
  };

  window.retreatFromBattle = function(session) {
    if (!session || session.finished || !session.canRetreat) return;
    getAliveSide(session, "ally").forEach(a => { a.outcome = "fled"; });
    session.finished = true;
    session.winner = "retreat";
    session.logs.push(`🏃 Отряд организованно отступил из боя!`);
  };

  window.resolveBattleInstant = function(session) {
    while (session && !session.finished) {
      window.stepBattleRound(session);
    }
    return session;
  };

  window.finalizeBattleToWorld = function(st, session) {
    if (!session || session.summary) return session?.summary;
    const cfg = st.systemConfig || {};
    let goldLoot = 0;
    const itemLoot = [];
    let xpPool = 0;
    let killedOrCaptured = 0;
    let fledEnemies = 0;
    const capturedEnemies = [];

    session.units.filter(u => u.side === "enemy").forEach(e => {
      if (e.outcome === "fled") {
        fledEnemies += 1;
      } else {
        killedOrCaptured += 1;
        xpPool += e.level * 28;
        if (e.outcome === "captured") capturedEnemies.push(e.name);
        if (e.lootTable) {
          goldLoot += Number(e.lootTable.gold) || 0;
          if (e.lootTable.item) itemLoot.push(e.lootTable.item);
          if (cfg.enableCores && e.lootTable.coreName && Math.random() < (e.lootTable.coreChance || 0.4)) {
            itemLoot.push(e.lootTable.coreName);
          }
        }
      }
    });

    // Обновляем состояние бойцов отряда
    const allyUnits = session.units.filter(u => u.side === "ally");
    const xpEach = allyUnits.length > 0 ? Math.round(xpPool / allyUnits.length) : 0;

    allyUnits.forEach(au => {
      const real = st.party.find(m => m.id === au.id);
      if (!real) return;
      real.hp = au.hp;
      real.mp = au.mp;
      real.inventory = [...au.inventory];

      if (au.outcome === "unconscious") {
        real.hp = 1;
        if (!real.statusEffects.includes("Тяжёлое ранение")) real.statusEffects.push("Тяжёлое ранение");
      } else if (au.outcome === "dead") {
        real.hp = 0;
        real.inRoster = false;
        if (!real.statusEffects.includes("Погиб")) real.statusEffects.push("Погиб");
      } else if (au.outcome === "captured") {
        real.hp = 1;
        real.inRoster = false;
        if (!real.statusEffects.includes("В плену")) real.statusEffects.push("В плену");
      } else if (au.outcome === "revive") {
        real.hp = Math.round(real.maxHp * 0.5);
        if (!real.statusEffects.includes("Слабость после возрождения")) real.statusEffects.push("Слабость после возрождения");
      }

      if (session.winner === "ally" && real.hp > 0) {
        if (typeof window.grantMemberXp === "function") window.grantMemberXp(real, xpEach);
        Object.entries(au.usedSkills).forEach(([skId, cnt]) => {
          const rSk = real.skills.find(s => s.id === skId);
          if (rSk && typeof window.trainSkillRank === "function") window.trainSkillRank(rSk, cnt * 18);
        });
      }
    });

    const leader = window.getActiveLeader ? window.getActiveLeader(st) : st.party[0];
    if (leader && session.winner === "ally") {
      leader.gold = (leader.gold || 0) + goldLoot;
      itemLoot.forEach(it => leader.inventory.push(it));
    }

    if (session.areaId && typeof window.applyBattleOutcomeToArea === "function") {
      window.applyBattleOutcomeToArea(st, session.areaId, killedOrCaptured, fledEnemies);
    }

    if (typeof window.ensurePartyState === "function") window.ensurePartyState(st);

    session.summary = {
      title: session.title,
      winner: session.winner,
      goldLoot, itemLoot, xpEach,
      killedOrCaptured, fledEnemies, capturedEnemies
    };
    return session.summary;
  };
})();
