// Главное связующее ядро «Хроники Взора 2.0» (время, worldStamp, маршрутизация 3 ролей ИИ, Конструктор Мира и рендер)
(function() {
  const DEFAULT_STATE = {
    year: 1, day: 1, hourOfDay: 8, minuteOfHour: 0,
    fontScale: 1,
    systemConfig: { enableCores: true, enableEvolution: true, mapBounds: "bounded", statPointsPerLevel: 3 },
    activeLeaderId: "m1",
    partyLocationId: "loc_village",
    party: [],
    worldMap: null,
    worldNews: null,
    factionMatrix: null,
    factions: null,
    factionReputation: null,
    locationFame: null,
    knownNpcs: null,
    loreConfig: null,
    aiProviders: null,
    activeBattle: null,
    logs: []
  };

  const state = JSON.parse(JSON.stringify(DEFAULT_STATE));
  window.state = state;

  const FONT_SCALES = [1, 1.15, 1.3, 1.5];
  let undoStack = [];
  const MAX_UNDO = 15;

  function formatClock() {
    const h = String(state.hourOfDay || 0).padStart(2, "0");
    const m = String(state.minuteOfHour || 0).padStart(2, "0");
    return `${h}:${m}`;
  }

  window.addLogEntry = function(st, type, text, modelMeta = null) {
    if (!Array.isArray(st.logs)) st.logs = [];
    const entry = {
      type,
      text: String(text || ""),
      time: formatClock(),
      worldStamp: {
        year: st.year, day: st.day, hour: st.hourOfDay,
        locId: st.partyLocationId
      }
    };
    if (modelMeta) entry.modelMeta = modelMeta;
    st.logs.push(entry);
    if (st.logs.length > 140) st.logs.shift();
  };

  window.advanceWorldTime = function(st, minutes) {
    const mins = Math.max(0, Math.round(Number(minutes) || 0));
    if (mins === 0) return;
    const prevTotalHours = st.day * 24 + st.hourOfDay;
    let totalMin = (st.hourOfDay || 0) * 60 + (st.minuteOfHour || 0) + mins;
    const addDays = Math.floor(totalMin / 1440);
    totalMin = totalMin % 1440;
    st.hourOfDay = Math.floor(totalMin / 60);
    st.minuteOfHour = totalMin % 60;
    st.day += addDays;
    while (st.day > 365) {
      st.day -= 365;
      st.year += 1;
    }
    const newTotalHours = st.day * 24 + st.hourOfDay;
    const hoursPassed = Math.max(0, newTotalHours - prevTotalHours) + (addDays > 0 ? 0 : mins / 60);
    if (typeof window.runWorldSimulationTick === "function" && hoursPassed >= 0.5) {
      window.runWorldSimulationTick(st, hoursPassed);
    }
  };

  function cloneSnapshot() {
    return JSON.stringify({
      year: state.year, day: state.day, hourOfDay: state.hourOfDay, minuteOfHour: state.minuteOfHour,
      systemConfig: state.systemConfig, activeLeaderId: state.activeLeaderId,
      partyLocationId: state.partyLocationId, party: state.party,
      worldMap: state.worldMap, worldNews: state.worldNews, factionMatrix: state.factionMatrix,
      factions: state.factions, factionReputation: state.factionReputation,
      locationFame: state.locationFame, knownNpcs: state.knownNpcs,
      loreConfig: state.loreConfig, logs: state.logs
    });
  }

  window.pushUndo = function() {
    undoStack.push(cloneSnapshot());
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    updateUndoBtn();
  };

  window.undoLastTurn = function() {
    if (undoStack.length === 0) return;
    const prev = JSON.parse(undoStack.pop());
    Object.assign(state, prev);
    state.activeBattle = null;
    window.saveGame();
    window.renderAll();
  };

  function updateUndoBtn() {
    const btn = document.getElementById("undoBtn");
    if (!btn) return;
    btn.disabled = undoStack.length === 0;
    btn.textContent = undoStack.length > 0 ? `↩ Отмена (${undoStack.length})` : "↩ Отмена";
  }

  window.setFontScale = function(val) {
    const num = Number(val) || 1;
    state.fontScale = num;
    document.documentElement.style.setProperty("--font-scale", String(num));
    const btn = document.getElementById("fontScaleQuickBtn");
    if (btn) btn.textContent = "Аа " + Math.round(num * 100) + "%";
    window.saveGame();
  };

  window.cycleFontScale = function() {
    const cur = Number(state.fontScale) || 1;
    const idx = FONT_SCALES.findIndex(s => Math.abs(s - cur) < 0.05);
    window.setFontScale(FONT_SCALES[(idx + 1) % FONT_SCALES.length]);
  };

  function extractJson(raw) {
    const cleaned = String(raw || "").replace(/```json|```/g, "").trim();
    const f = cleaned.indexOf("{"), l = cleaned.lastIndexOf("}");
    return JSON.parse(f !== -1 && l !== -1 ? cleaned.slice(f, l + 1) : cleaned);
  }

  async function runSpecializedAiTask(sysPrompt, userPrompt, temp = 0.15, maxTokens = 900) {
    const providers = typeof window.ensureAiConfig === "function" ? window.ensureAiConfig(state) : [];
    const active = providers.filter(p => p.enabled && (p.apiKey || "").trim());
    for (const prov of active) {
      const models = [prov.primaryModel, prov.fallbackModel].filter(Boolean);
      for (const m of models) {
        try {
          if (prov.id === "google") {
            const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(m) + ":generateContent?key=" + encodeURIComponent(prov.apiKey.trim());
            const res = await fetch(url, {
              method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(14000),
              body: JSON.stringify({
                contents: [{ parts: [{ text: sysPrompt + "\n\nЗапрос: " + userPrompt }] }],
                generationConfig: { responseMimeType: "application/json", maxOutputTokens: maxTokens, temperature: temp }
              })
            });
            const data = await res.json();
            if (data.candidates?.[0]?.content?.parts?.[0]?.text) return extractJson(data.candidates[0].content.parts[0].text);
          } else {
            const ep = prov.id === "groq" ? "https://api.groq.com/openai/v1/chat/completions" : "https://openrouter.ai/api/v1/chat/completions";
            const res = await fetch(ep, {
              method: "POST",
              headers: { "Content-Type": "application/json", "Authorization": "Bearer " + prov.apiKey.trim() },
              signal: AbortSignal.timeout(15000),
              body: JSON.stringify({
                model: m,
                messages: [{ role: "system", content: sysPrompt }, { role: "user", content: userPrompt }],
                max_tokens: maxTokens, temperature: temp
              })
            });
            const data = await res.json();
            if (data.choices?.[0]?.message?.content) return extractJson(data.choices[0].message.content);
          }
        } catch (e) {}
      }
    }
    return null;
  }

  // Предбоевой анализатор (prepareBattleArena)
  window.prepareAndLaunchBattle = async function(reason) {
    const hasAi = typeof window.hasAnyActiveAiKey === "function" && window.hasAnyActiveAiKey(state);
    const curLoc = state.worldMap?.locations.find(l => l.id === state.partyLocationId);
    const areas = (curLoc && typeof window.getAreasAtPoint === "function") ? window.getAreasAtPoint(state, curLoc.x, curLoc.y) : [];
    const primaryArea = areas.find(a => a.layer !== "civilization") || areas[0] || null;

    let arenaData = null;
    if (hasAi && typeof window.buildBattleAnalyzerPrompt === "function") {
      window.addLogEntry(state, "system", "🔍 Предбоевой анализатор оценивает обстановку и состав врагов...");
      window.renderStoryFeed();
      const sys = window.buildBattleAnalyzerPrompt(state, reason);
      arenaData = await runSpecializedAiTask(sys, reason || "Начать бой", 0.15, 950);
    }

    // Жёсткая защита от автолевелинга: ограничиваем уровень врагов уровнем локации/ареала
    const minZoneLv = primaryArea ? primaryArea.minLv : (curLoc ? curLoc.minLv : 1);
    const maxZoneLv = primaryArea ? primaryArea.maxLv : (curLoc ? curLoc.maxLv : 10);

    if (arenaData && Array.isArray(arenaData.enemies) && arenaData.enemies.length > 0) {
      arenaData.enemies.forEach(e => {
        e.level = Math.max(minZoneLv, Math.min(maxZoneLv + 3, Number(e.level) || minZoneLv));
      });
      if (!arenaData.areaId && primaryArea) arenaData.areaId = primaryArea.id;
    } else {
      arenaData = {
        battleTitle: reason || `Стычка (${curLoc ? curLoc.name : "Дикие земли"})`,
        environment: curLoc ? `Местность: ${curLoc.name}` : "Лесная тропа",
        areaId: primaryArea ? primaryArea.id : null,
        canRetreat: true,
        enemyRetreatPct: 30,
        enemies: [
          {
            id: "e_auto1", name: primaryArea ? `Боец (${primaryArea.name})` : "Бродячий хищник",
            species: "Монстр", level: minZoneLv, row: "front",
            stats: { str: 9 + minZoneLv, agi: 9 + minZoneLv, vit: 9 + minZoneLv, int: 7, wis: 7, per: 9 },
            onZeroHp: "dead",
            lootTable: { gold: 6 + minZoneLv * 2, coreName: `Ядро сущности (F)`, coreChance: 0.4 }
          }
        ]
      };
    }

    if (typeof window.launchBattleUI === "function") {
      window.launchBattleUI(state, arenaData);
    }
  };

  window.triggerManualBattle = function() {
    window.pushUndo();
    window.prepareAndLaunchBattle("Отряд инициировал бой в текущей локации");
  };

  window.onBattleClosedInStory = function(st, sum) {
    const storyTab = document.querySelector('.tab[data-tab="storyView"]');
    if (storyTab) window.switchTab("storyView", storyTab);
    const resLabel = sum.winner === "ally" ? "Победа" : sum.winner === "retreat" ? "Отступление" : "Поражение";
    window.addLogEntry(st, "system", `⚔ Итог боя «${sum.title}»: ${resLabel}. Опыт: +${sum.xpEach} XP, золото: +${sum.goldLoot}.`);
    window.advanceWorldTime(st, 25);
    window.saveGame();
    window.renderAll();
  };

  window.handlePlayerAction = async function() {
    const inp = document.getElementById("playerInput");
    const text = (inp?.value || "").trim();
    if (!text) return;

    const leader = window.getActiveLeader(state);
    if (!leader || leader.hp <= 0) {
      alert("Выбранный лидер без сознания! Переключись на другого участника отряда в верхней панели.");
      return;
    }

    window.pushUndo();
    inp.value = "";
    window.addLogEntry(state, "player", `[${leader.name}]: ${text}`);
    window.renderStoryFeed();

    const btn = document.getElementById("sendBtn");
    if (btn) { btn.disabled = true; btn.textContent = "..."; }

    const hasAi = typeof window.hasAnyActiveAiKey === "function" && window.hasAnyActiveAiKey(state);
    if (hasAi && typeof window.buildNarratorPrompt === "function" && typeof window.executeCascadeAiTurn === "function") {
      const sys = window.buildNarratorPrompt(state, text);
      const res = await window.executeCascadeAiTurn(state, sys, `[${leader.name}]: ${text}`);
      if (res.ok) {
        try {
          const p = extractJson(res.rawText);
          window.addLogEntry(state, "world", p.scene_text || "...", res.modelMeta || null);
          if (p.companion_reply && p.companion_reply.trim()) {
            window.addLogEntry(state, "thought", `💬 ${p.companion_reply.trim()}`, res.modelMeta || null);
          }
          window.advanceWorldTime(state, p.minutes_spent || 15);
          if (typeof window.grantMemberXp === "function") window.grantMemberXp(leader, p.xp_gain || 10);
          if (typeof p.gold_delta === "number") leader.gold = Math.max(0, (leader.gold || 0) + p.gold_delta);
          if (Array.isArray(p.items_add)) p.items_add.forEach(it => it && leader.inventory.push(it));
          if (Array.isArray(p.items_remove)) {
            p.items_remove.forEach(rem => {
              const i = leader.inventory.findIndex(x => x.toLowerCase().includes(String(rem).toLowerCase()));
              if (i !== -1) leader.inventory.splice(i, 1);
            });
          }
          if (p.move_to_location && state.worldMap) {
            const dest = state.worldMap.locations.find(l => l.name.toLowerCase().includes(p.move_to_location.toLowerCase()));
            if (dest) state.partyLocationId = dest.id;
          }
          if (p.lore_entry && p.lore_entry.title && p.lore_entry.text && typeof window.addLorebookEntry === "function") {
            window.addLorebookEntry(state, p.lore_entry.title, p.lore_entry.keys, p.lore_entry.text);
          }
          if (typeof window.applyRelationsDelta === "function") window.applyRelationsDelta(state, p);
          if (p.start_battle) {
            if (btn) { btn.disabled = false; btn.textContent = "Ход"; }
            window.saveGame();
            window.renderAll();
            await window.prepareAndLaunchBattle(p.battle_reason || "Внезапная стычка");
            return;
          }
        } catch (err) {
          window.addLogEntry(state, "system", `Ошибка разбора ответа ИИ: ${err.message}`);
        }
      } else {
        window.addLogEntry(state, "system", "ИИ недоступен (офлайн-режим): " + (res.errorsLog || []).join(" | "));
      }
    } else {
      // Офлайн-песочница
      window.advanceWorldTime(state, 20);
      window.addLogEntry(state, "world", `${leader.name} действует согласно обстановке («${text}»). Вокруг слышен шум ветра и далёкие звуки тракта.`);
      if (/бой|атак|напа|удар/i.test(text)) {
        if (btn) { btn.disabled = false; btn.textContent = "Ход"; }
        window.saveGame();
        window.renderAll();
        await window.prepareAndLaunchBattle("Стычка в локации");
        return;
      }
    }

    if (btn) { btn.disabled = false; btn.textContent = "Ход"; }
    window.saveGame();
    window.renderAll();
  };

  window.partyRest = function(hours) {
    window.pushUndo();
    window.advanceWorldTime(state, hours * 60);
    const ratio = hours >= 8 ? 1.0 : 0.35;
    state.party.forEach(m => {
      if (m.statusEffects.includes("Погиб") || m.statusEffects.includes("В плену")) return;
      m.hp = Math.min(m.maxHp, Math.max(1, m.hp + Math.round(m.maxHp * ratio)));
      m.mp = Math.min(m.maxMp, m.mp + Math.round(m.maxMp * ratio)));
      if (hours >= 8) {
        m.statusEffects = m.statusEffects.filter(e => e !== "Тяжёлое ранение");
      }
    });
    window.addLogEntry(state, "system", hours >= 8 ? "🛏 Отряд разбил лагерь на полноценный ночлег (8 ч.): HP/MP и раны восстановлены." : "🔥 Короткий привал (2 ч.): силы частично восстановлены.");
    window.saveGame();
    window.renderAll();
  };

  window.executeTimeSkip = function() {
    const hrs = Number(document.getElementById("skipAmount")?.value) || 24;
    window.closeModal("skipModal");
    window.pushUndo();
    window.advanceWorldTime(state, hrs * 60);
    state.party.forEach(m => {
      if (!m.statusEffects.includes("Погиб") && !m.statusEffects.includes("В плену")) {
        m.hp = m.maxHp; m.mp = m.maxMp; m.statusEffects = [];
      }
    });
    window.addLogEntry(state, "system", `⏳ Перемотка времени (+${hrs} ч.): мир изменился, отряд восстановил силы.`);
    window.saveGame();
    window.renderAll();
  };

  window.openWorldBuilder = function() {
    window.openModal("worldBuilderModal");
  };

  window.createNewWorldFromBuilder = function() {
    window.pushUndo();
    const genre = document.getElementById("wbGenre")?.value || "litrpg_classic";
    const bounds = document.getElementById("wbBounds")?.value || "bounded";
    const enCores = Boolean(document.getElementById("wbCores")?.checked);
    const enEvo = Boolean(document.getElementById("wbEvo")?.checked);
    const laws = (document.getElementById("wbLaws")?.value || "").trim();
    const seedLines = (document.getElementById("wbPartySeed")?.value || "").split("\n").map(s => s.trim()).filter(Boolean);

    state.year = 1; state.day = 1; state.hourOfDay = 8; state.minuteOfHour = 0;
    state.systemConfig = { enableCores: enCores, enableEvolution: enEvo, mapBounds: bounds, statPointsPerLevel: 3 };
    state.worldMap = null; state.worldNews = null; state.factionMatrix = null;
    state.factions = null; state.factionReputation = null; state.locationFame = null; state.knownNpcs = null;
    state.loreConfig = { genre, worldLaws: laws, lorebook: [] };
    state.logs = [];
    state.activeBattle = null;

    if (seedLines.length > 0 && typeof window.createPartyMember === "function") {
      state.party = seedLines.slice(0, 6).map((line, i) => {
        const parts = line.split("|").map(x => x.trim());
        const race = parts[1] || "Человек";
        const isMon = !/человек|эльф|дворф|гном|полурослик/i.test(race);
        return window.createPartyMember({
          id: "m_" + (i + 1),
          name: parts[0] || ("Герой " + (i + 1)),
          species: race,
          isMonster: isMon,
          role: parts[2] || "Авантюрист",
          appearance: parts[3] || "Снаряжение путника.",
          row: i % 2 === 0 ? "front" : "back"
        });
      });
      state.activeLeaderId = state.party[0].id;
    } else {
      state.party = [];
      window.ensurePartyState(state);
    }

    window.ensureMapData(state);
    window.ensureWorldSimData(state);
    window.ensureRelationsState(state);
    window.addLogEntry(state, "world", "Новый мир сотворён! Отряд стоит у трактира «Сломанный щит» в поселении Речной Брод, готовый выбрать свой путь.");
    window.closeModal("worldBuilderModal");
    window.saveGame();
    window.renderAll();
  };

  window.renderStoryFeed = function() {
    const feed = document.getElementById("storyFeed");
    if (!feed) return;
    feed.innerHTML = "";
    (state.logs || []).forEach(entry => {
      const div = document.createElement("div");
      div.className = `msg ${entry.type}`;
      div.innerHTML = `<div class="msg-head"><span>${entry.time || ""}</span></div><div>${entry.text}</div>`;
      if (typeof window.attachRatingToMessageElement === "function") {
        window.attachRatingToMessageElement(div, entry, state, window.getActiveLeader(state));
      }
      feed.appendChild(div);
    });
    feed.scrollTop = feed.scrollHeight;

    const ticker = document.getElementById("newsTicker");
    if (ticker && typeof window.getNewsTickerText === "function") {
      ticker.textContent = window.getNewsTickerText(state);
    }
  };

  window.renderAll = function() {
    window.ensurePartyState && window.ensurePartyState(state);
    window.ensureMapData && window.ensureMapData(state);
    window.ensureWorldSimData && window.ensureWorldSimData(state);
    window.ensureRelationsState && window.ensureRelationsState(state);
    window.ensureLoreState && window.ensureLoreState(state);

    const curLoc = state.worldMap?.locations.find(l => l.id === state.partyLocationId);
    const hasAi = typeof window.hasAnyActiveAiKey === "function" && window.hasAnyActiveAiKey(state);
    const tEl = document.getElementById("worldTimeDisplay");
    const sEl = document.getElementById("worldSubDisplay");
    if (tEl) tEl.textContent = `Год ${state.year}, День ${state.day} • ${formatClock()}`;
    if (sEl) sEl.textContent = `${curLoc ? curLoc.name : "Мир"} • ${hasAi ? "ИИ активен" : "Офлайн"}`;

    window.renderPartyBar && window.renderPartyBar(state);
    window.renderStoryFeed();
    window.renderWorldMap && window.renderWorldMap(state);
    window.renderCombatPane && window.renderCombatPane(state);
    window.renderPartyPane && window.renderPartyPane(state);
    window.renderEditorPane && window.renderEditorPane(state);
    updateUndoBtn();
  };

  window.switchTab = function(id, el) {
    document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    document.getElementById(id)?.classList.add("active");
    el?.classList.add("active");
    if (id === "mapView" && window.renderWorldMap) window.renderWorldMap(state);
    if (id === "combatView" && window.renderCombatPane) window.renderCombatPane(state);
    if (id === "partyView" && window.renderPartyPane) window.renderPartyPane(state);
    if (id === "editorView" && window.renderEditorPane) window.renderEditorPane(state);
  };

  window.openModal = id => document.getElementById(id)?.classList.add("open");
  window.closeModal = id => document.getElementById(id)?.classList.remove("open");

  window.openSettings = function() {
    window.renderAiSettingsUI && window.renderAiSettingsUI(state);
    window.renderLoreSettingsUI && window.renderLoreSettingsUI(state);
    renderSaveSlots();
    window.openModal("settingsModal");
  };

  function renderSaveSlots() {
    const box = document.getElementById("saveSlotsContainer");
    if (!box) return;
    box.innerHTML = "";
    for (let i = 1; i <= 3; i++) {
      const raw = localStorage.getItem("cv2_slot_" + i);
      const info = raw ? `Слот ${i}: сохранён` : `Слот ${i}: пусто`;
      const row = document.createElement("div");
      row.style.cssText = "display:flex; justify-content:space-between; align-items:center; background:var(--bg); border:1px solid var(--border); border-radius:7px; padding:6px 8px; font-size:11px;";
      row.innerHTML = `<span>${info}</span><div style="display:flex; gap:4px;">
        <button class="icon-btn" onclick="saveSlot(${i})">Сохр.</button>
        <button class="icon-btn" onclick="loadSlot(${i})" ${raw ? "" : "disabled"}>Загр.</button>
      </div>`;
      box.appendChild(row);
    }
  }

  window.saveSlot = i => { localStorage.setItem("cv2_slot_" + i, cloneSnapshot()); renderSaveSlots(); };
  window.loadSlot = i => {
    const raw = localStorage.getItem("cv2_slot_" + i);
    if (!raw) return;
    window.pushUndo();
    Object.assign(state, JSON.parse(raw));
    state.activeBattle = null;
    window.saveGame(); window.renderAll(); window.closeModal("settingsModal");
  };

  window.saveSettings = function() { window.saveGame(); window.renderAll(); };
  window.saveGame = function() { try { localStorage.setItem("cv2_autosave", JSON.stringify(state)); } catch (e) {} };

  window.exportWorldFile = function() {
    const blob = new Blob([cloneSnapshot()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `chronicles-v2-y${state.year}-d${state.day}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  window.importWorldFile = function(ev) {
    const file = ev.target.files?.[0];
    if (!file) return;
    const r = new FileReader();
    r.onload = e => {
      try {
        window.pushUndo();
        Object.assign(state, JSON.parse(e.target.result));
        state.activeBattle = null;
        window.saveGame(); window.renderAll();
      } catch (err) { alert("Ошибка файла: " + err.message); }
      ev.target.value = "";
    };
    r.readAsText(file);
  };

  window.resetWorld = function() {
    if (!confirm("Сбросить мир к начальному состоянию? (API-ключи сохранятся)")) return;
    const keys = state.aiProviders;
    Object.assign(state, JSON.parse(JSON.stringify(DEFAULT_STATE)));
    state.aiProviders = keys;
    window.ensurePartyState(state);
    window.ensureMapData(state);
    window.addLogEntry(state, "world", "Утро в Речном Броде. Отряд собирается у трактира «Сломанный щит», обсуждая свежие вести с трактов.");
    window.saveGame(); window.renderAll(); window.closeModal("settingsModal");
  };

  function boot() {
    try {
      const saved = localStorage.getItem("cv2_autosave");
      if (saved) Object.assign(state, JSON.parse(saved));
      state.activeBattle = null;
    } catch (e) {}
    window.setFontScale(state.fontScale || 1);
    window.ensurePartyState && window.ensurePartyState(state);
    window.ensureMapData && window.ensureMapData(state);
    window.ensureWorldSimData && window.ensureWorldSimData(state);
    window.ensureRelationsState && window.ensureRelationsState(state);
    window.ensureLoreState && window.ensureLoreState(state);
    if (!state.logs || state.logs.length === 0) {
      window.addLogEntry(state, "world", "Утро в Речном Броде. Отряд собирается у трактира «Сломанный щит», готовый выбрать свой путь.");
    }
    document.getElementById("playerInput")?.addEventListener("keypress", e => {
      if (e.key === "Enter") window.handlePlayerAction();
    });
    window.renderAll();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
