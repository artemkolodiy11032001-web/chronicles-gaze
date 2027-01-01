// Декларативный диспетчер ролей ИИ (Рассказчик, Картограф, Анализатор) поверх bus.js «Хроники Взора 2.0»
(function() {
  function extractJson(raw) {
    const cleaned = String(raw || "").replace(/```json|```/g, "").trim();
    const f = cleaned.indexOf("{"), l = cleaned.lastIndexOf("}");
    return JSON.parse(f !== -1 && l !== -1 ? cleaned.slice(f, l + 1) : cleaned);
  }

  // Регистрация декларативных обработчиков полей ответа ИИ
  const reg = (k, fn) => window.bus && window.bus.registerAiEffect(k, fn);

  reg("companion_reply", (st, val, p, ctx) => {
    if (String(val).trim()) window.addLogEntry(st, "thought", `💬 ${String(val).trim()}`, ctx.modelMeta);
  });
  reg("minutes_spent", (st, val) => window.advanceWorldTime(st, Number(val) || 15));
  reg("xp_gain", (st, val, p, ctx) => window.grantMemberXp && window.grantMemberXp(ctx.leader, Number(val) || 10));
  reg("gold_delta", (st, val, p, ctx) => { ctx.leader.gold = Math.max(0, (ctx.leader.gold || 0) + Number(val)); });
  reg("items_add", (st, val, p, ctx) => { if (Array.isArray(val)) val.forEach(it => it && ctx.leader.inventory.push(it)); });
  reg("items_remove", (st, val, p, ctx) => {
    if (!Array.isArray(val)) return;
    val.forEach(rem => {
      const i = ctx.leader.inventory.findIndex(x => x.toLowerCase().includes(String(rem).toLowerCase()));
      if (i !== -1) ctx.leader.inventory.splice(i, 1);
    });
  });
  reg("move_to_location", (st, val) => {
    const dest = st.worldMap?.locations.find(l => l.name.toLowerCase().includes(String(val).toLowerCase()));
    if (dest) st.partyLocationId = dest.id;
  });
  reg("lore_entry", (st, val) => {
    if (val?.title && val?.text && window.addLorebookEntry) window.addLorebookEntry(st, val.title, val.keys, val.text);
  });
  reg("recruitable", (st, val) => {
    if (val?.name && window.addSceneEntities) window.addSceneEntities(st, [val]);
  });

  window.generateMapRegion = async function() {
    const st = window.state;
    window.ensureMapData(st);
    const wm = st.worldMap;
    const cur = wm.locations.find(l => l.id === st.partyLocationId) || wm.locations[0];
    if ((st.systemConfig?.mapBounds || "bounded") === "bounded" && wm.locations.length >= 14) {
      alert("В режиме «Ограниченный регион» все основные земли уже нанесены на карту.");
      return;
    }

    window.pushUndo();
    const ang = Math.random() * Math.PI * 2;
    const step = 150 + Math.round(Math.random() * 110);
    const nx = Math.max(300, Math.min(2900, Math.round(cur.x + Math.cos(ang) * step)));
    const ny = Math.max(300, Math.min(2900, Math.round(cur.y + Math.sin(ang) * step)));

    const hasAi = window.hasAnyActiveAiKey && window.hasAnyActiveAiKey(st);
    let parsed = null;
    if (hasAi && window.buildCartographerPrompt && window.executeCascadeAiTurn) {
      const hint = `Отряд исследует земли рядом с «${cur.name}» (Lv.${cur.minLv}-${cur.maxLv}).`;
      const res = await window.executeCascadeAiTurn(st, window.buildCartographerPrompt(st, hint), hint, { temperature: 0.15, maxTokens: 700, strictAnalytical: true });
      if (res.ok) { try { parsed = extractJson(res.rawText); } catch (e) {} }
    }

    const locData = parsed?.location || {
      name: "Забытый тракт #" + (wm.locations.length + 1), biome: "forest", kind: "lair",
      minLv: Math.max(1, cur.minLv + 1), maxLv: cur.maxLv + 4, status: "Неизведанный сектор", garrisonLv: cur.maxLv + 4,
      objects: ["Старая тропа", "Поросшие мхом камни", "Следы обитателей"]
    };

    const newLocId = "loc_" + Date.now().toString(36);
    wm.locations.push({
      id: newLocId, name: locData.name, biome: locData.biome || "forest", kind: locData.kind || "lair",
      x: nx, y: ny, minLv: Number(locData.minLv) || 2, maxLv: Number(locData.maxLv) || 8,
      factionId: cur.factionId || "f_valor", status: locData.status || "Открыто разведкой",
      garrisonLv: Number(locData.garrisonLv) || 8, objects: Array.isArray(locData.objects) ? locData.objects : ["Окрестности"]
    });
    wm.routes.push({ from: cur.id, to: newLocId, danger: "medium" });

    if (parsed?.area?.name) {
      wm.areas.push({
        id: "ar_" + Date.now().toString(36), name: parsed.area.name, factionId: "f_beasts",
        layer: parsed.area.layer || "wild", mode: parsed.area.mode || "settled",
        cx: nx, cy: ny, rx: 105, ry: 95, color: "rgba(230, 126, 34, 0.16)", stroke: "#e67e22",
        minLv: Number(parsed.area.minLv) || locData.minLv, maxLv: Number(parsed.area.maxLv) || locData.maxLv,
        population: Number(parsed.area.population) || 40, maxPopulation: Number(parsed.area.population) || 40,
        pressure: 15, alertLevel: 0, coreLocId: newLocId, note: parsed.area.note || ""
      });
    }
    if (parsed?.lore?.title && window.addLorebookEntry) {
      window.addLorebookEntry(st, parsed.lore.title, parsed.lore.keys, parsed.lore.text);
    }

    window.advanceWorldTime(st, 90);
    window.addLogEntry(st, "system", `🧭 Разведка открыла новую локацию: «${locData.name}» (Lv.${locData.minLv}–${locData.maxLv}).`);
    window.bus && window.bus.emit("state:changed", st);
  };

  window.prepareAndLaunchBattle = async function(reason) {
    const st = window.state;
    const hasAi = window.hasAnyActiveAiKey && window.hasAnyActiveAiKey(st);
    const curLoc = st.worldMap?.locations.find(l => l.id === st.partyLocationId);
    const areas = (curLoc && window.getAreasAtPoint) ? window.getAreasAtPoint(st, curLoc.x, curLoc.y) : [];
    const primaryArea = areas.find(a => a.layer !== "civilization") || areas[0] || null;

    let arenaData = null;
    if (hasAi && window.buildBattleAnalyzerPrompt && window.executeCascadeAiTurn) {
      window.addLogEntry(st, "system", "🔍 Предбоевой анализатор оценивает обстановку и состав оппонентов...");
      window.renderStoryFeed();
      const res = await window.executeCascadeAiTurn(st, window.buildBattleAnalyzerPrompt(st, reason), reason || "Начать стычку", { temperature: 0.15, maxTokens: 950, strictAnalytical: true });
      if (res.ok) { try { arenaData = extractJson(res.rawText); } catch (e) {} }
    }

    const minZoneLv = primaryArea ? primaryArea.minLv : (curLoc ? curLoc.minLv : 1);
    const maxZoneLv = primaryArea ? primaryArea.maxLv : (curLoc ? curLoc.maxLv : 10);

    if (arenaData && Array.isArray(arenaData.enemies) && arenaData.enemies.length > 0) {
      arenaData.enemies.forEach(e => { e.level = Math.max(minZoneLv, Math.min(maxZoneLv + 3, Number(e.level) || minZoneLv)); });
      if (!arenaData.areaId && primaryArea) arenaData.areaId = primaryArea.id;
    } else {
      arenaData = {
        battleTitle: reason || `Стычка (${curLoc ? curLoc.name : "Дикие земли"})`,
        environment: curLoc ? `Местность: ${curLoc.name}` : "Лесная тропа",
        areaId: primaryArea ? primaryArea.id : null, canRetreat: true, enemyRetreatPct: 30,
        enemies: [{ id: "e_auto1", name: primaryArea ? `Боец (${primaryArea.name})` : "Бродячий хищник", species: "Монстр", level: minZoneLv, row: "front", stats: { str: 9 + minZoneLv, agi: 9 + minZoneLv, vit: 9 + minZoneLv, int: 7, wis: 7, per: 9 }, onZeroHp: "dead", lootTable: { gold: 6 + minZoneLv * 2, coreName: "Ядро сущности (F)", coreChance: 0.4 } }]
      };
    }
    window.launchBattleUI && window.launchBattleUI(st, arenaData);
  };

  window.triggerManualBattle = function() {
    window.pushUndo();
    window.prepareAndLaunchBattle("Отряд вступил в схватку в текущей локации");
  };

  window.onBattleClosedInStory = function(st, sum) {
    const storyTab = document.querySelector('.tab[data-tab="storyView"]');
    if (storyTab) window.switchTab("storyView", storyTab);
    const resLabel = sum.winner === "ally" ? "Победа" : sum.winner === "retreat" ? "Отступление" : "Поражение";
    window.addLogEntry(st, "system", `⚔ Итог схватки «${sum.title}»: ${resLabel}. Опыт: +${sum.xpEach} XP, золото: +${sum.goldLoot}.`);
    if (Array.isArray(sum.capturedEnemies) && sum.capturedEnemies.length > 0 && window.addSceneEntities) {
      window.addSceneEntities(st, sum.capturedEnemies.map(n => ({ name: n, species: "Пленник", level: 1, role: "Пленный" })));
    }
    window.advanceWorldTime(st, 25);
    window.bus && window.bus.emit("state:changed", st);
  };

  window.handlePlayerAction = async function() {
    const st = window.state;
    const inp = document.getElementById("playerInput");
    const text = (inp?.value || "").trim();
    if (!text) return;

    const leader = window.getActiveLeader(st);
    if (!leader || leader.hp <= 0) { alert("Выбранный лидер без сознания! Переключись на другого участника отряда."); return; }

    window.pushUndo(); inp.value = "";
    window.addLogEntry(st, "player", `[${leader.name}]: ${text}`);
    window.renderStoryFeed();

    const btn = document.getElementById("sendBtn");
    if (btn) { btn.disabled = true; btn.textContent = "..."; }

    const hasAi = window.hasAnyActiveAiKey && window.hasAnyActiveAiKey(st);
    if (hasAi && window.buildNarratorPrompt && window.executeCascadeAiTurn) {
      const res = await window.executeCascadeAiTurn(st, window.buildNarratorPrompt(st, text), `[${leader.name}]: ${text}`, { temperature: 0.85, maxTokens: 1000 });
      if (res.ok) {
        try {
          const p = extractJson(res.rawText);
          window.addLogEntry(st, "world", p.scene_text || "...", res.modelMeta || null);
          window.bus && window.bus.applyAiEffects(st, p, { leader, modelMeta: res.modelMeta || null });
          window.applyRelationsDelta && window.applyRelationsDelta(st, p);
          if (p.start_battle) {
            if (btn) { btn.disabled = false; btn.textContent = "Ход"; }
            window.bus && window.bus.emit("state:changed", st);
            await window.prepareAndLaunchBattle(p.battle_reason || "Внезапная стычка");
            return;
          }
        } catch (err) { window.addLogEntry(st, "system", `Ошибка разбора ответа ИИ: ${err.message}`); }
      } else { window.addLogEntry(st, "system", "ИИ недоступен (офлайн-режим): " + (res.errorsLog || []).join(" | ")); }
    } else {
      window.advanceWorldTime(st, 20);
      window.addLogEntry(st, "world", `${leader.name} действует согласно обстановке («${text}»). Вокруг слышен шум ветра и далёкие звуки тракта.`);
      if (/бой|схватк|дуэл/i.test(text)) {
        if (btn) { btn.disabled = false; btn.textContent = "Ход"; }
        window.bus && window.bus.emit("state:changed", st);
        await window.prepareAndLaunchBattle("Стычка в локации");
        return;
      }
    }
    if (btn) { btn.disabled = false; btn.textContent = "Ход"; }
    window.bus && window.bus.emit("state:changed", st);
  };
})();
