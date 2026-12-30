// Основное ядро приложения «Хроники Взора»
const DEFAULT_WORLD = {
  year: 1, day: 1, hourOfDay: 6, eraName: "Эпоха Рассвета",
  activeHeroId: "h1", actionMode: "dialog",
  heroes: [{
    id: "h1", name: "Вейн", age: 24, title: "", archetype: "Осторожный следопыт",
    coreTraits: ["Осторожный", "Верный слову", "Недоверчивый"],
    statusEffects: [],
    goal: "Найти пропавший караван в Черном лесу",
    locationId: "loc1", travel: null, minutesSpentInTurn: 0,
    stats: { power: 11, agility: 15, mind: 12, will: 10 },
    xp: 0, blessingPoints: 1,
    plasticity: 100, isProphet: false,
    inventory: ["Охотничий лук", "Фляга воды", "Кремень", "Карта троп"],
    encounteredInScene: [
      { name: "Трактирщик Борис", archetype: "Жадный сплетник", stats: { power: 9, agility: 8, mind: 13, will: 11 }, traits: ["Жадный", "Трусливый"] }
    ],
    logs: [{ type: "world", time: "06:00", text: "Утренний туман стелется над трактиром «Сломанный щит». Вейн проверяет тетиву лука, поглядывая на трактирщика Бориса, который нервно протирает стойку." }]
  }],
  locations: [{ id: "loc1", name: "Трактир «Сломанный щит»", type: "plains", biome: "plains", x: 2000, y: 2000, temporary: false, isRumor: false, migrated: true }],
  routes: [],
  continents: [],
  factions: null,
  knownNpcs: null,
  locationReputation: null
};

const state = Object.assign({
  willMode: "reforge",
  fontScale: 1,
  aiProviders: null,
  loreConfig: null
}, JSON.parse(JSON.stringify(DEFAULT_WORLD)));
window.state = state;

const FONT_SCALES = [1, 1.2, 1.4, 1.65];
let undoStack = [];
const MAX_UNDO = 15;

function applyFontScale(scaleVal) {
  const num = Number(scaleVal) || 1;
  state.fontScale = num;
  document.documentElement.style.setProperty("--font-scale", String(num));
  const pct = Math.round(num * 100) + "%";
  const qBtn = document.getElementById("fontScaleQuickBtn");
  if (qBtn) qBtn.textContent = "Аа " + pct;
  const sel = document.getElementById("fontScaleSelect");
  if (sel) sel.value = String(num);
}

window.setFontScale = function(val) {
  applyFontScale(val);
  saveGame();
};

window.cycleFontScale = function() {
  const cur = Number(state.fontScale) || 1;
  const idx = FONT_SCALES.findIndex(s => Math.abs(s - cur) < 0.05);
  const next = FONT_SCALES[(idx + 1) % FONT_SCALES.length];
  window.setFontScale(next);
};

function cloneWorldSnapshot() {
  return JSON.stringify({
    year: state.year, day: state.day, hourOfDay: state.hourOfDay, eraName: state.eraName,
    activeHeroId: state.activeHeroId, actionMode: state.actionMode,
    heroes: state.heroes, locations: state.locations, routes: state.routes,
    continents: state.continents, factions: state.factions,
    knownNpcs: state.knownNpcs, locationReputation: state.locationReputation,
    loreConfig: state.loreConfig
  });
}

function pushUndo() {
  undoStack.push(cloneWorldSnapshot());
  if (undoStack.length > MAX_UNDO) undoStack.shift();
  updateUndoBtn();
}
window.pushUndo = pushUndo;

function undoLastTurn() {
  if (undoStack.length === 0) return;
  const prev = JSON.parse(undoStack.pop());
  Object.assign(state, prev);
  saveGame();
  renderAll();
}

function updateUndoBtn() {
  const btn = document.getElementById("undoBtn");
  if (!btn) return;
  btn.disabled = undoStack.length === 0;
  btn.textContent = undoStack.length > 0 ? `↩ Отмена (${undoStack.length})` : "↩ Отмена";
}

function renderAll() {
  renderHeader();
  renderThreads();
  renderStory();
  renderMap();
  renderHeroSheet();
  updateUndoBtn();
}
window.renderAll = renderAll;

function renderHeader() {
  const periods = { 6: "Утро", 12: "День", 18: "Вечер", 0: "Ночь" };
  const hStr = String(state.hourOfDay).padStart(2, '0') + ":00";
  const hasAi = typeof window.hasAnyActiveAiKey === "function"
    ? window.hasAnyActiveAiKey(state)
    : Boolean(state.apiKey || state.groqKey || state.orKey);
  document.getElementById("worldTimeDisplay").textContent = `Год ${state.year}, День ${state.day} • ${periods[state.hourOfDay] || "День"} (${hStr})`;
  document.getElementById("worldEraDisplay").textContent = `${state.eraName} • ${hasAi ? "Онлайн-ИИ подключен" : "Офлайн-песочница"}`;
}

function renderThreads() {
  const bar = document.getElementById("threadsBar");
  bar.innerHTML = "";
  state.heroes.forEach(h => {
    const hrs = Math.floor(h.minutesSpentInTurn / 60);
    const mins = String(h.minutesSpentInTurn % 60).padStart(2, '0');
    const div = document.createElement("div");
    div.className = `thread-card ${h.id === state.activeHeroId ? "selected" : ""} ${h.minutesSpentInTurn >= 360 ? "exhausted" : ""}`;
    div.onclick = () => { state.activeHeroId = h.id; renderAll(); };
    const titlePrefix = h.isProphet ? "👑 " : "";
    const shortTitle = h.title ? ` «${h.title}»` : "";
    div.innerHTML = `<div class="thread-name">${titlePrefix}${h.name}${shortTitle}</div><div class="thread-meta"><span>${h.travel ? "🧭 В пути" : h.archetype.split(" ")[0]}</span><span class="time-pill">${hrs}:${mins} / 6:00</span></div>`;
    bar.appendChild(div);
  });
}

function renderStory() {
  const hero = getActiveHero();
  const feed = document.getElementById("storyFeed");
  feed.innerHTML = "";
  hero.logs.forEach((entry, idx) => {
    const div = document.createElement("div");
    div.className = `msg ${entry.type}`;
    div.dataset.logIdx = String(idx);
    div.innerHTML = `${entry.time ? `<span class="msg-time">${entry.time}</span>` : ""}${entry.text}`;
    if (typeof window.attachRatingToMessageElement === "function") {
      window.attachRatingToMessageElement(div, entry, state, hero);
    }
    feed.appendChild(div);
  });
  feed.scrollTop = feed.scrollHeight;

  const strip = document.getElementById("encounteredStrip");
  const list = document.getElementById("npcList");
  if (hero.encounteredInScene && hero.encounteredInScene.length > 0) {
    strip.style.display = "flex"; list.innerHTML = "";
    hero.encounteredInScene.forEach((npc, idx) => {
      const chip = document.createElement("div");
      chip.className = "npc-chip"; chip.textContent = `+ Нить: ${npc.name}`;
      chip.onclick = () => bindNewThread(idx);
      list.appendChild(chip);
    });
  } else { strip.style.display = "none"; }

  const isDone = hero.minutesSpentInTurn >= 360;
  document.getElementById("playerInput").disabled = isDone;
  document.getElementById("sendBtn").disabled = isDone;
  document.getElementById("playerInput").placeholder = isDone
    ? "6 часов истекли. Переключись на другого героя или заверши ход."
    : (state.actionMode === "dialog" ? "Скажи что-нибудь в разум героя..." : state.actionMode === "whisper" ? "Внуши герою скрытую мысль..." : "Нажми «Послать», чтобы наблюдать...");
}

function renderMap() {
  if (typeof window.renderEnhancedMap === "function") {
    window.renderEnhancedMap(state);
  }
}

function renderHeroSheet() {
  const sheet = document.getElementById("heroSheet");
  if (!sheet) return;
  const h = getActiveHero();

  if (typeof window.renderEnhancedHeroSheet === "function") {
    window.renderEnhancedHeroSheet(state);
  } else {
    const loc = state.locations.find(l => l.id === h.locationId) || state.locations[0];
    const locText = loc ? loc.name : "Неизвестно";
    sheet.innerHTML = `<div class="card-box"><h3 style="color:var(--gold);">${h.name}, ${h.age} лет</h3><div>${locText}</div></div>`;
  }

  if (typeof window.renderRelationsCardHtml === "function") {
    sheet.insertAdjacentHTML("beforeend", window.renderRelationsCardHtml(state, h));
  }
}

function getActiveHero() { return state.heroes.find(h => h.id === state.activeHeroId) || state.heroes[0]; }
function setMode(mode, btn) { state.actionMode = mode; document.querySelectorAll(".mode-btn").forEach(b => b.classList.remove("active")); btn.classList.add("active"); renderStory(); }

function bindNewThread(npcIdx) {
  const hero = getActiveHero(), npc = hero.encounteredInScene[npcIdx];
  if (!npc) return;
  pushUndo();
  const newId = "h" + (state.heroes.length + 1);
  state.heroes.push({
    id: newId, name: npc.name, age: 30, title: "", archetype: npc.archetype,
    coreTraits: npc.traits || ["Хитрый"], statusEffects: [],
    goal: "Нажить богатство и выжить",
    locationId: hero.locationId, travel: null, minutesSpentInTurn: hero.minutesSpentInTurn,
    stats: npc.stats || { power: 10, agility: 10, mind: 11, will: 10 },
    xp: 0, blessingPoints: 1,
    plasticity: 100, isProphet: false, inventory: ["Кошель монет", "Связка ключей"], encounteredInScene: [],
    logs: [{ type: "system", text: `Нить Взора привязана к: ${npc.name}.` }, { type: "world", time: formatHeroClock(hero), text: `${npc.name} оценивающе смотрит на ${hero.name}.` }]
  });
  hero.encounteredInScene.splice(npcIdx, 1); state.activeHeroId = newId; saveGame(); renderAll();
}

function getNearbyContext(hero) {
  const cur = state.locations.find(l => l.id === hero.locationId) || state.locations[0];
  const others = state.locations.filter(l => l.id !== cur.id).map(l => {
    const dx = l.x - cur.x, dy = l.y - cur.y;
    const hrs = Math.max(2, Math.round(Math.hypot(dx, dy) / 22));
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "восток" : "запад") : (dy > 0 ? "юг" : "север");
    return `${l.name} (${dir}, ~${hrs} ч. пути${l.isRumor ? ", слух" : ""})`;
  });
  let travelNote = "";
  if (hero.travel && hero.travel.toId) {
    const dest = state.locations.find(l => l.id === hero.travel.toId);
    if (dest) travelNote = `Герой сейчас в пути к «${dest.name}» (пройдено ${hero.travel.spentHours} из ${hero.travel.totalHours} ч.).`;
  }
  return `Текущая точка: ${cur.name}. ${travelNote} Известные ориентиры: ${others.length ? others.join("; ") : "пока только окрестности"}.`;
}

function advanceHeroTravel(hero, destName, travelHours) {
  if (!destName) return;
  let dest = state.locations.find(l => l.name.toLowerCase() === destName.toLowerCase());
  if (!dest) {
    dest = discoverNewLocation(hero, destName, "plains", false, false);
    if (!dest) return;
  }
  const cur = state.locations.find(l => l.id === hero.locationId) || state.locations[0];
  if (cur.id === dest.id) {
    hero.travel = null;
    return;
  }
  if (!state.routes.some(r => (r.from === cur.id && r.to === dest.id) || (r.from === dest.id && r.to === cur.id))) {
    state.routes.push({ from: cur.id, to: dest.id });
  }
  const distHours = Math.max(2, Math.round(Math.hypot(dest.x - cur.x, dest.y - cur.y) / 22));
  const step = Math.max(1, travelHours || 2);

  if (!hero.travel || hero.travel.toId !== dest.id) {
    hero.travel = { toId: dest.id, spentHours: 0, totalHours: distHours };
  }
  hero.travel.spentHours += step;

  if (hero.travel.spentHours >= hero.travel.totalHours) {
    hero.locationId = dest.id;
    dest.isRumor = false;
    hero.travel = null;
    hero.logs.push({ type: "system", text: `🧭 ${hero.name} достиг цели: ${dest.name}!` });
  } else {
    hero.logs.push({ type: "system", text: `🧭 В пути к «${dest.name}»: пройдено ${hero.travel.spentHours} из ${hero.travel.totalHours} ч.` });
  }
}

async function handlePlayerAction() {
  const hero = getActiveHero();
  if (hero.minutesSpentInTurn >= 360) return;
  const inputEl = document.getElementById("playerInput"), text = inputEl.value.trim();
  if (!text && state.actionMode !== "observe") return;
  pushUndo();
  inputEl.value = "";
  const clk = formatHeroClock(hero);
  if (state.actionMode === "dialog") hero.logs.push({ type: "god", time: clk, text: `Ты (в разум): «${text}»` });
  else if (state.actionMode === "whisper") hero.logs.push({ type: "god", time: clk, text: `[Внушение]: ${text}` });

  renderAll();
  const hasAi = typeof window.hasAnyActiveAiKey === "function" && window.hasAnyActiveAiKey(state);
  if (hasAi) {
    await generateOnlineTurn(hero, text, state.actionMode);
  } else {
    generateOfflineTurn(hero, text, state.actionMode);
    saveGame();
  }
  renderAll();
}

function generateOfflineTurn(hero, playerText, mode) {
  let timeSpent = 15; const lower = playerText.toLowerCase();
  if (mode === "whisper" && state.willMode !== "absolute" && !(state.willMode === "prophet" && hero.isProphet)) {
    if ((lower.includes("убей") || lower.includes("укради") || lower.includes("атакуй") || lower.includes("предай")) && hero.coreTraits.includes("Верный слову")) {
      hero.plasticity = Math.max(0, hero.plasticity - 35);
      hero.logs.push({ type: "system", text: `Диссонанс! Устойчивость старого «Я»: ${hero.plasticity}%.` });
      if (hero.plasticity === 0) {
        hero.coreTraits = ["Безжалостный прагматик", "Холодный расчет"];
        hero.archetype = "Перекованный циник";
        hero.plasticity = 100;
        hero.logs.push({ type: "system", text: `⚡ ПЕРЕКОВКА ЛИЧНОСТИ! Новый характер: ${hero.coreTraits.join(", ")}.` });
      }
    }
  }
  if (mode === "dialog") {
    timeSpent = 5;
    hero.logs.push({ type: "hero-thought", text: `${hero.name} хмурится: «Снова этот голос... Ладно, попробую, но если это ловушка — я больше тебя не слушаю».` });
    hero.logs.push({ type: "world", text: `Окружающие косятся на замершего ${hero.name}. Время идет, разговор вокруг продолжается.` });
  } else if (lower.includes("идти") || lower.includes("лес") || lower.includes("север")) {
    timeSpent = 180;
    discoverNewLocation(hero, "Черный лес", "forest", false, false);
    discoverNewLocation(hero, "Лагерь бандитов", "forest", false, true);
    hero.logs.push({ type: "world", text: `${hero.name} уходит в чащу (3 часа пути). Открыта новая область и временный лагерь бандитов!` });
    hero.encounteredInScene.push({ name: "Разбойник Клык", archetype: "Дерзкий грабитель", stats: { power: 13, agility: 12, mind: 8, will: 9 }, traits: ["Жестокий"] });
  } else {
    timeSpent = 25;
    discoverNewLocation(hero, "Порт Аркадия", "coast", true, false);
    hero.logs.push({ type: "world", text: `${hero.name} прислушивается к разговорам. Всплывает слух о богатом Порте Аркадия на севере (на карте появилась отметка слуха).` });
  }
  hero.minutesSpentInTurn = Math.min(360, hero.minutesSpentInTurn + timeSpent);
  if (hero.minutesSpentInTurn >= 360) hero.logs.push({ type: "system", text: `6 часов хода истекли.` });
}

function extractJsonObject(rawText) {
  const cleaned = rawText.replace(/```json|```/g, "").trim();
  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  if (first !== -1 && last !== -1 && last > first) {
    return JSON.parse(cleaned.slice(first, last + 1));
  }
  return JSON.parse(cleaned);
}

async function generateOnlineTurn(hero, playerText, mode) {
  const btn = document.getElementById("sendBtn");
  const turnBtn = document.querySelector(".turn-btn");
  const skipBtn = document.querySelector(".skip-btn");
  btn.textContent = "⏳";
  btn.disabled = true;
  if (turnBtn) turnBtn.disabled = true;
  if (skipBtn) skipBtn.disabled = true;

  const feed = document.getElementById("storyFeed");
  let waitEl = null;
  if (feed) {
    waitEl = document.createElement("div");
    waitEl.className = "msg system";
    waitEl.style.cssText = "border-color: var(--gold-dim); color: var(--gold);";
    waitEl.textContent = "⏳ Взор вглядывается в судьбу... (ожидание ответа ИИ)";
    feed.appendChild(waitEl);
    feed.scrollTop = feed.scrollHeight;
  }

  const recentHistory = hero.logs.slice(-6).map(l => l.text).join("\n");
  const mapContext = getNearbyContext(hero);

  let sys = typeof window.buildLoreSystemPrompt === "function"
    ? window.buildLoreSystemPrompt(state, hero, mapContext, recentHistory, mode)
    : `Ты — движок текстового симулятора бога. Герой: ${hero.name} (${hero.archetype}). Карта: ${mapContext}. Недавние события:\n${recentHistory}\nРежим: ${mode}. Ответь СТРОГО валидным JSON: {"hero_thought":"","scene_text":"","minutes_spent":15,"dissonance_damage":0,"travel_to":"","travel_hours":0,"new_location":{"name":"","biome":"plains","is_rumor":true,"temporary":false},"new_npc":{"name":"","archetype":""}}`;

  if (typeof window.getProgressionPromptAddendum === "function") {
    sys += "\n" + window.getProgressionPromptAddendum(hero);
  }
  if (typeof window.getRelationsPromptAddendum === "function") {
    sys += "\n" + window.getRelationsPromptAddendum(state, hero);
  }

  const userPrompt = playerText || "Наблюдение без вмешательства.";
  const result = await window.executeCascadeAiTurn(state, sys, userPrompt);

  if (waitEl) waitEl.remove();

  if (result.ok) {
    try {
      applyAiJson(hero, result.rawText, result.modelMeta || null);
    } catch (parseErr) {
      hero.logs.push({ type: "system", text: `Ошибка разбора ответа от ${result.used}: ${parseErr.message}` });
      document.getElementById("playerInput").value = playerText;
    }
  } else {
    hero.logs.push({ type: "system", text: "ИИ не ответил (можно нажать ↩ Отмена или отправить снова): " + result.errorsLog.join(" | ") });
    document.getElementById("playerInput").value = playerText;
  }

  btn.textContent = "Послать";
  btn.disabled = false;
  if (turnBtn) turnBtn.disabled = false;
  if (skipBtn) skipBtn.disabled = false;
  saveGame();
}

function applyAiJson(hero, rawText, modelMeta) {
  const p = extractJsonObject(rawText);
  if (p.hero_thought && p.hero_thought.trim()) {
    const tMsg = { type: "hero-thought", text: `💭 ${hero.name}: «${p.hero_thought}»` };
    if (modelMeta) tMsg.modelMeta = modelMeta;
    hero.logs.push(tMsg);
  }
  const wMsg = { type: "world", text: p.scene_text };
  if (modelMeta) wMsg.modelMeta = modelMeta;
  hero.logs.push(wMsg);

  const spent = Math.max(p.minutes_spent || 15, (p.travel_hours || 0) * 60);
  hero.minutesSpentInTurn = Math.min(360, hero.minutesSpentInTurn + spent);

  if (p.dissonance_damage > 0 && state.willMode !== "absolute" && !(state.willMode === "prophet" && hero.isProphet)) {
    hero.plasticity = Math.max(0, hero.plasticity - p.dissonance_damage);
    hero.logs.push({ type: "system", text: `Диссонанс! Устойчивость старого «Я»: ${hero.plasticity}%.` });
    if (hero.plasticity === 0) {
      hero.coreTraits = ["Перекованный волей Бога"]; hero.plasticity = 100;
      hero.logs.push({ type: "system", text: `⚡ ПЕРЕКОВКА ЛИЧНОСТИ! Характер ${hero.name} полностью изменился!` });
    }
  }
  if (p.new_location && p.new_location.name) {
    discoverNewLocation(hero, p.new_location.name, p.new_location.biome || "plains", p.new_location.is_rumor, p.new_location.temporary);
  }
  if (p.travel_to && p.travel_to.trim()) {
    advanceHeroTravel(hero, p.travel_to.trim(), p.travel_hours || 2);
  }
  if (p.new_npc && p.new_npc.name) {
    hero.encounteredInScene.push({ name: p.new_npc.name, archetype: p.new_npc.archetype || "Путник" });
  }
  if (p.memory_fact && typeof window.addWorldMemoryFact === "function") {
    window.addWorldMemoryFact(state, p.memory_fact);
  }
  if (typeof window.applyProgressionFromAi === "function") {
    window.applyProgressionFromAi(hero, p);
  }
  if (typeof window.applyRelationsFromAi === "function") {
    window.applyRelationsFromAi(state, hero, p);
  }
}

function discoverNewLocation(hero, name, biome, isRumor, temporary) {
  if (typeof window.discoverEnhancedLocation === "function") {
    return window.discoverEnhancedLocation(state, hero, name, biome, isRumor, temporary);
  }
  if (state.locations.some(l => l.name === name)) return null;
  const base = state.locations.find(l => l.id === hero.locationId) || state.locations[0];
  const ang = Math.random() * Math.PI * 2, dist = 90 + Math.random() * 50, newId = "loc" + (state.locations.length + 1);
  const loc = { id: newId, name, type: biome || "plains", biome: biome || "plains", x: Math.round(base.x + Math.cos(ang) * dist), y: Math.round(base.y + Math.sin(ang) * dist), isRumor, temporary, migrated: true };
  state.locations.push(loc);
  state.routes.push({ from: base.id, to: newId });
  if (!isRumor) hero.locationId = newId;
  return loc;
}

function endSixHourTurn() {
  pushUndo();
  advanceWorldHours(6);
  state.heroes.forEach(h => {
    const remMins = Math.max(0, 360 - h.minutesSpentInTurn);
    if (h.travel && h.travel.toId && remMins >= 60) {
      const dest = state.locations.find(l => l.id === h.travel.toId);
      if (dest) advanceHeroTravel(h, dest.name, Math.floor(remMins / 60));
    } else if (h.minutesSpentInTurn < 360) {
      const idleText = typeof window.getAtmosphericIdleNote === "function"
        ? window.getAtmosphericIdleNote(state, h)
        : `[Фон]: ${h.name} провел остаток времени на месте.`;
      h.logs.push({ type: "system", text: idleText });
    }
    h.minutesSpentInTurn = 0;
  });
  saveGame(); renderAll();
}

async function executeTimeSkip() {
  pushUndo();
  const hours = parseInt(document.getElementById("skipAmount").value, 10);
  closeModal("skipModal");

  if (typeof window.executeEnhancedTimeSkip === "function") {
    const skipBtn = document.querySelector(".skip-btn");
    if (skipBtn) { skipBtn.textContent = "⏳..."; skipBtn.disabled = true; }
    await window.executeEnhancedTimeSkip(state, hours);
    if (skipBtn) { skipBtn.textContent = "⏳ Перемотка"; skipBtn.disabled = false; }
  } else {
    state.locations = state.locations.filter(l => !l.temporary);
    const yrs = Math.floor(hours / 8760); advanceWorldHours(hours);
    state.heroes.forEach(h => { h.age += yrs; h.minutesSpentInTurn = 0; });
  }
  saveGame(); renderAll();
}

function advanceWorldHours(hrs) {
  let tot = state.hourOfDay + hrs; state.day += Math.floor(tot / 24);
  state.hourOfDay = Math.floor((tot % 24) / 6) * 6;
  while (state.day > 365) { state.day -= 365; state.year += 1; }
}
window.advanceWorldHours = advanceWorldHours;

function formatHeroClock(h) {
  const tot = state.hourOfDay * 60 + h.minutesSpentInTurn;
  return `${String(Math.floor((tot / 60) % 24)).padStart(2, '0')}:${String(tot % 60).padStart(2, '0')}`;
}

function switchTab(id, el) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  document.getElementById(id).classList.add("active"); el.classList.add("active");
  if (id === "mapView") renderMap(); if (id === "heroView") renderHeroSheet();
}
function openModal(id) { document.getElementById(id).classList.add("open"); }
function closeModal(id) { document.getElementById(id).classList.remove("open"); }

function openSettings() {
  if (typeof window.renderAiSettingsUI === "function") {
    window.renderAiSettingsUI(state);
  }
  if (typeof window.renderLoreSettingsUI === "function") {
    window.renderLoreSettingsUI(state);
  }
  renderSaveSlots();
  openModal("settingsModal");
}

function renderSaveSlots() {
  const container = document.getElementById("saveSlotsContainer");
  container.innerHTML = "";
  for (let i = 1; i <= 3; i++) {
    const key = "godsim_slot_" + i;
    let infoHtml = `<strong>Слот ${i}: Пусто</strong><span>Нет сохраненной хроники</span>`;
    let hasData = false;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const d = JSON.parse(raw);
        const activeH = (d.heroes || []).find(h => h.id === d.activeHeroId) || (d.heroes && d.heroes[0]);
        const heroLabel = activeH ? activeH.name : "Герой";
        infoHtml = `<strong>Слот ${i}: Год ${d.year || 1}, День ${d.day || 1} (${heroLabel})</strong><span>${d.eraName || "Эпоха Рассвета"} • Сохранено: ${d.savedAt || ""}</span>`;
        hasData = true;
      }
    } catch (e) {}
    const row = document.createElement("div");
    row.className = "slot-row";
    row.innerHTML = `
      <div class="slot-info">${infoHtml}</div>
      <div class="slot-btns">
        <button class="icon-btn" onclick="saveToSlot(${i})">Сохранить</button>
        <button class="icon-btn" onclick="loadFromSlot(${i})" ${hasData ? "" : "disabled"}>Загрузить</button>
        ${hasData ? `<button class="danger-btn" style="flex:0.4;" onclick="clearSlot(${i})">✕</button>` : ""}
      </div>`;
    container.appendChild(row);
  }
}

function saveToSlot(slotNum) {
  try {
    const payload = JSON.parse(cloneWorldSnapshot());
    const now = new Date();
    payload.savedAt = now.toLocaleDateString("ru-RU") + " " + now.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    localStorage.setItem("godsim_slot_" + slotNum, JSON.stringify(payload));
    renderSaveSlots();
  } catch (e) {
    alert("Не удалось сохранить в слот: " + e.message);
  }
}

function loadFromSlot(slotNum) {
  try {
    const raw = localStorage.getItem("godsim_slot_" + slotNum);
    if (!raw) return;
    pushUndo();
    const d = JSON.parse(raw);
    delete d.savedAt;
    Object.assign(state, d);
    saveGame();
    renderAll();
    closeModal("settingsModal");
  } catch (e) {
    alert("Ошибка загрузки слота: " + e.message);
  }
}

function clearSlot(slotNum) {
  if (confirm(`Очистить Слот ${slotNum}?`)) {
    localStorage.removeItem("godsim_slot_" + slotNum);
    renderSaveSlots();
  }
}

function exportWorldFile() {
  const payload = JSON.parse(cloneWorldSnapshot());
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `chronicles-gaze-y${state.year}-d${state.day}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function importWorldFile(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed.heroes || !parsed.locations) throw new Error("Неверный формат файла мира");
      pushUndo();
      Object.assign(state, parsed);
      saveGame();
      renderAll();
      renderSaveSlots();
      closeModal("settingsModal");
    } catch (err) {
      alert("Не удалось загрузить файл: " + err.message);
    }
    event.target.value = "";
  };
  reader.readAsText(file);
}

function saveSettings() {
  state.willMode = document.getElementById("willModeSelect").value;
  const fSel = document.getElementById("fontScaleSelect");
  if (fSel) applyFontScale(fSel.value);
  saveGame(); renderAll();
}

function saveGame() {
  try { localStorage.setItem("godsim_save_v1", JSON.stringify(state)); } catch (e) {}
}
window.saveGame = saveGame;

function loadGame() {
  try {
    const saved = localStorage.getItem("godsim_save_v1");
    if (saved) {
      Object.assign(state, JSON.parse(saved));
      document.getElementById("willModeSelect").value = state.willMode || "reforge";
    }
  } catch (e) {}
  applyFontScale(state.fontScale || 1);
  if (typeof window.ensureAiConfig === "function") window.ensureAiConfig(state);
  if (typeof window.ensureLoreConfig === "function") window.ensureLoreConfig(state);
  if (typeof window.ensureRelationsData === "function") window.ensureRelationsData(state);
}

function resetWorld() {
  if (confirm("Удалить текущий мир и начать заново? (API-ключи, настройки лора и слоты сохранятся)")) {
    pushUndo();
    Object.assign(state, JSON.parse(JSON.stringify(DEFAULT_WORLD)));
    saveGame();
    renderAll();
    closeModal("settingsModal");
  }
}

function initPwa() {
  try {
    const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><rect width="192" height="192" rx="40" fill="#12100e"/><path d="M24 96 Q96 32 168 96 Q96 160 24 96 Z" fill="none" stroke="#d4af37" stroke-width="10"/><circle cx="96" cy="96" r="24" fill="#d4af37"/></svg>`;
    const iconUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(iconSvg);
    const manifest = {
      name: "Хроники Взора",
      short_name: "Хроники Взора",
      start_url: location.pathname || ".",
      display: "standalone",
      background_color: "#12100e",
      theme_color: "#12100e",
      icons: [{ src: iconUrl, sizes: "192x192", type: "image/svg+xml" }]
    };
    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = "data:application/manifest+json;charset=utf-8," + encodeURIComponent(JSON.stringify(manifest));
    document.head.appendChild(link);
  } catch (e) {}
}

document.getElementById("playerInput").addEventListener("keypress", function(e) {
  if (e.key === "Enter") handlePlayerAction();
});

initPwa();
loadGame();
renderAll();
