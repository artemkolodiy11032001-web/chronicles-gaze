// Главное ядро «Хроники Взора 2.0» (цикл времени, worldStamp, Конструктор Мира и рендер через EventBus)
(function() {
  const DEFAULT_STATE = {
    year: 1, day: 1, hourOfDay: 8, minuteOfHour: 0,
    fontScale: 1,
    systemConfig: { enableCores: true, enableEvolution: true, mapBounds: "bounded", statPointsPerLevel: 3 },
    activeLeaderId: "m1",
    partyLocationId: "loc_village",
    party: [],
    sceneEntities: [],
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

  const FONT_SCALES = [1, 1.2, 1.4, 1.65];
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
      worldStamp: { year: st.year, day: st.day, hour: st.hourOfDay, locId: st.partyLocationId }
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
    while (st.day > 365) { st.day -= 365; st.year += 1; }
    const newTotalHours = st.day * 24 + st.hourOfDay;
    const hoursPassed = Math.max(0, newTotalHours - prevTotalHours) + (addDays > 0 ? 0 : mins / 60);
    if (window.runWorldSimulationTick && hoursPassed >= 0.5) window.runWorldSimulationTick(st, hoursPassed);
  };

  window.pushUndo = function() {
    if (!window.cloneWorldSnapshot) return;
    undoStack.push(window.cloneWorldSnapshot());
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    updateUndoBtn();
  };

  window.undoLastTurn = function() {
    if (undoStack.length === 0) return;
    Object.assign(state, JSON.parse(undoStack.pop()));
    state.activeBattle = null;
    window.bus && window.bus.emit("state:changed", state);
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
    const sel = document.getElementById("fontScaleSelect");
    if (sel) sel.value = String(num);
    window.saveGame && window.saveGame();
  };

  window.cycleFontScale = function() {
    const cur = Number(state.fontScale) || 1;
    const idx = FONT_SCALES.findIndex(s => Math.abs(s - cur) < 0.05);
    window.setFontScale(FONT_SCALES[(idx + 1) % FONT_SCALES.length]);
  };

  window.partyRest = function(hours) {
    window.pushUndo();
    window.advanceWorldTime(state, hours * 60);
    const ratio = hours >= 8 ? 1.0 : 0.35;
    (state.party || []).forEach(m => {
      if ((m.statusEffects || []).includes("Погиб") || (m.statusEffects || []).includes("В плену")) return;
      m.hp = Math.min(m.maxHp, Math.max(1, m.hp + Math.round(m.maxHp * ratio)));
      m.mp = Math.min(m.maxMp, Math.mp + Math.round(m.maxMp * ratio)));
      if (hours >= 8) m.statusEffects = (m.statusEffects || []).filter(e => e !== "Тяжёлое ранение");
    });
    window.addLogEntry(state, "system", hours >= 8 ? "🛏 Отряд разбил лагерь на ночлег (8 ч.): HP/MP и раны восстановлены." : "🔥 Короткий привал (2 ч.): силы частично восстановлены.");
    window.bus && window.bus.emit("state:changed", state);
  };

  window.executeTimeSkip = function() {
    const hrs = Number(document.getElementById("skipAmount")?.value) || 24;
    window.closeModal("skipModal");
    window.pushUndo();
    window.advanceWorldTime(state, hrs * 60);
    (state.party || []).forEach(m => {
      if (!(m.statusEffects || []).includes("Погиб") && !(m.statusEffects || []).includes("В плену")) {
        m.hp = m.maxHp; m.mp = m.maxMp; m.statusEffects = [];
      }
    });
    window.addLogEntry(state, "system", `⏳ Перемотка времени (+${hrs} ч.): мир изменился, отряд восстановил силы.`);
    window.bus && window.bus.emit("state:changed", state);
  };

  window.openWorldBuilder = () => window.openModal("worldBuilderModal");

  window.createNewWorldFromBuilder = function() {
    window.pushUndo();
    const genre = document.getElementById("wbGenre")?.value || "litrpg_classic";
    const bounds = document.getElementById("wbMapBounds")?.value || "bounded";
    const enCores = Boolean(document.getElementById("wbCores")?.checked);
    const enEvo = Boolean(document.getElementById("wbEvo")?.checked);
    const laws = (document.getElementById("wbLaws")?.value || "").trim();
    const rawSeed = document.getElementById("wbPartySeed")?.value || "";
    const seedLines = rawSeed.split(String.fromCharCode(10)).map(s => s.trim()).filter(Boolean);

    state.year = 1; state.day = 1; state.hourOfDay = 8; state.minuteOfHour = 0;
    state.systemConfig = { enableCores: enCores, enableEvolution: enEvo, mapBounds: bounds, statPointsPerLevel: 3 };
    state.worldMap = null; state.worldNews = null; state.factionMatrix = null;
    state.factions = null; state.factionReputation = null; state.locationFame = null; state.knownNpcs = null;
    state.loreConfig = { genre, worldLaws: laws, lorebook: [] };
    state.logs = []; state.sceneEntities = []; state.activeBattle = null;

    if (seedLines.length > 0 && window.createPartyMember) {
      state.party = seedLines.slice(0, 6).map((line, i) => {
        const parts = line.split("|").map(x => x.trim());
        const race = parts[1] || "Человек";
        const isMon = !/человек|эльф|дворф|гном|полурослик/i.test(race);
        return window.createPartyMember({
          id: "m_" + (i + 1), name: parts[0] || ("Герой " + (i + 1)), species: race, isMonster: isMon,
          role: parts[2] || "Авантюрист", appearance: parts[3] || "Снаряжение путника.", row: i % 2 === 0 ? "front" : "back"
        });
      });
      state.activeLeaderId = state.party[0].id;
    } else { state.party = []; }

    window.addLogEntry(state, "world", "Новый мир сотворён! Отряд стоит у трактира «Сломанный щит» в поселении Речной Брод.");
    window.closeModal("worldBuilderModal");
    window.bus && window.bus.emit("state:changed", state);
  };

  window.renderStoryFeed = function() {
    const feed = document.getElementById("storyFeed");
    if (!feed) return;
    feed.innerHTML = "";
    (state.logs || []).forEach(entry => {
      const div = document.createElement("div");
      div.className = `msg ${entry.type}`;
      div.innerHTML = `<div class="msg-head"><span>${entry.time || ""}</span></div><div>${entry.text}</div>`;
      if (window.attachRatingToMessageElement && window.getActiveLeader) {
        window.attachRatingToMessageElement(div, entry, state, window.getActiveLeader(state));
      }
      feed.appendChild(div);
    });
    feed.scrollTop = feed.scrollHeight;
    const ticker = document.getElementById("newsTicker");
    if (ticker && window.getNewsTickerText) ticker.textContent = window.getNewsTickerText(state);
    window.renderSceneStrip && window.renderSceneStrip(state);
  };

  function safeCall(fn, arg) {
    try { if (typeof fn === "function") fn(arg); }
    catch (e) { console.error(e); window.addLogEntry(state, "system", "⚠ Ошибка модуля: " + e.message); }
  }

  window.renderAll = function() {
    safeCall(window.ensurePartyState, state);
    safeCall(window.ensureMapData, state);
    safeCall(window.ensureWorldSimData, state);
    safeCall(window.ensureRelationsState, state);
    safeCall(window.ensureLoreState, state);

    const curLoc = state.worldMap?.locations?.find(l => l.id === state.partyLocationId);
    const hasAi = window.hasAnyActiveAiKey && window.hasAnyActiveAiKey(state);
    const tEl = document.getElementById("worldTimeDisplay");
    const sEl = document.getElementById("worldSubDisplay");
    if (tEl) tEl.textContent = `Год ${state.year}, День ${state.day} • ${formatClock()}`;
    if (sEl) sEl.textContent = `${curLoc ? curLoc.name : "Мир"} • ${hasAi ? "ИИ активен" : "Офлайн"}`;

    safeCall(window.renderPartyBar, state);
    window.renderStoryFeed();
    safeCall(window.renderWorldMap, state);
    safeCall(window.renderCombatPane, state);
    safeCall(window.renderPartyPane, state);
    safeCall(window.renderEditorPane, state);
    updateUndoBtn();
  };

  window.switchTab = function(id, el) {
    document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    document.getElementById(id)?.classList.add("active");
    el?.classList.add("active");
    if (id === "mapView") safeCall(window.renderWorldMap, state);
    if (id === "combatView") safeCall(window.renderCombatPane, state);
    if (id === "partyView") safeCall(window.renderPartyPane, state);
    if (id === "editorView") safeCall(window.renderEditorPane, state);
  };

  window.openModal = id => document.getElementById(id)?.classList.add("open");
  window.closeModal = id => document.getElementById(id)?.classList.remove("open");

  window.openSettings = function() {
    safeCall(window.renderAiSettingsUI, state);
    safeCall(window.renderLoreSettingsUI, state);
    safeCall(window.renderSaveSlots);
    window.openModal("settingsModal");
  };

  window.saveSettings = () => window.bus && window.bus.emit("state:changed", state);

  window.resetWorld = function() {
    if (!confirm("Сбросить мир к начальному состоянию? (API-ключи сохранятся)")) return;
    const keys = state.aiProviders;
    Object.assign(state, JSON.parse(JSON.stringify(DEFAULT_STATE)));
    state.aiProviders = keys;
    window.addLogEntry(state, "world", "Утро в Речном Броде. Отряд собирается у трактира «Сломанный щит».");
    window.closeModal("settingsModal");
    window.bus && window.bus.emit("state:changed", state);
  };

  function boot() {
    window.addEventListener("error", ev => {
      window.addLogEntry(state, "system", "⚠ Сбой скрипта: " + (ev.message || "ошибка"));
      window.renderStoryFeed();
    });
    if (window.bus) {
      window.bus.on("state:changed", () => {
        window.saveGame && window.saveGame();
        window.renderAll();
      });
    }
    try {
      const saved = localStorage.getItem("cv2_autosave");
      if (saved) Object.assign(state, JSON.parse(saved));
      state.activeBattle = null;
    } catch (e) {}
    window.setFontScale(state.fontScale || 1);
    if (!state.logs || state.logs.length === 0) {
      window.addLogEntry(state, "world", "Утро в Речном Броде. Отряд собирается у трактира «Сломанный щит», готовый выбрать свой путь.");
    }
    document.getElementById("playerInput")?.addEventListener("keypress", e => {
      if (e.key === "Enter") window.handlePlayerAction && window.handlePlayerAction();
    });
    window.renderAll();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
