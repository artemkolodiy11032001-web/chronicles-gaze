// Конструктор Мира 2.0, Lorebook и промпты всех 4 ролей ИИ «Хроники Взора 2.0»
(function() {
  const GENRE_LABELS = {
    litrpg_classic: "Классическое ЛитРПГ / Фэнтези (Система, ранги, гильдии)",
    dark_fantasy: "Тёмное фэнтези (Суровый мир, проклятия, высокая цена магии)",
    monster_evo: "Путь чудовища и эволюции (Выживание стаи, поглощение ядер, мутации)",
    custom: "Свободная авторская песочница (Строго по законам пользователя)",
    sandbox_free: "Свободная авторская песочница (Строго по законам пользователя)"
  };

  const DEFAULT_LOREBOOK = [
    {
      id: "lb_sys",
      title: "Ядра силы и расовая эволюция",
      keys: ["ядро", "эволюц", "ранг", "монстр", "чудовищ"],
      text: "В телах сильных чудовищ кристаллизуются Ядра силы (F-S). Поглощение ядра даёт опыт и очки эволюции для перерождения в высшую форму."
    },
    {
      id: "lb_valor",
      title: "Королевство Валор и Речной Брод",
      keys: ["валор", "речной брод", "страж", "аркади"],
      text: "Королевство Валор удерживает плодородную долину Серебряной Реки. В городах действуют законы против нечисти; разумные монстры вынуждены скрывать истинный облик."
    }
  ];

  window.ensureLoreState = function(st) {
    if (!st.loreConfig || typeof st.loreConfig !== "object") {
      st.loreConfig = { genre: "litrpg_classic", worldLaws: "", lorebook: [] };
    }
    if (!Array.isArray(st.loreConfig.lorebook) || st.loreConfig.lorebook.length === 0) {
      st.loreConfig.lorebook = JSON.parse(JSON.stringify(DEFAULT_LOREBOOK));
    }
  };

  window.addLorebookEntry = function(st, title, keys, text) {
    window.ensureLoreState(st);
    const cleanTitle = String(title || "").trim();
    const cleanText = String(text || "").trim();
    if (!cleanTitle || !cleanText) return;
    const keyArr = Array.isArray(keys) ? keys : String(keys || cleanTitle).split(",").map(k => k.trim().toLowerCase()).filter(Boolean);
    const existing = st.loreConfig.lorebook.find(e => e.title.toLowerCase() === cleanTitle.toLowerCase());
    if (existing) {
      existing.text = cleanText;
      existing.keys = Array.from(new Set([...existing.keys, ...keyArr]));
    } else {
      st.loreConfig.lorebook.push({ id: "lb_" + Date.now().toString(36), title: cleanTitle, keys: keyArr, text: cleanText });
    }
  };

  window.getRelevantLorebookBlock = function(st, contextText) {
    window.ensureLoreState(st);
    const hay = String(contextText || "").toLowerCase();
    const matched = st.loreConfig.lorebook.filter(e =>
      e.keys.some(k => k && hay.includes(k.toLowerCase())) || hay.includes(e.title.toLowerCase())
    );
    const list = matched.length > 0 ? matched.slice(0, 4) : st.loreConfig.lorebook.slice(0, 2);
    return list.map(e => `• ${e.title}: ${e.text}`).join("\n");
  };

  // 1. РОЛЬ: РАССКАЗЧИК (temp 0.85)
  window.buildNarratorPrompt = function(st, playerActionText) {
    window.ensureLoreState(st);
    const genreDesc = GENRE_LABELS[st.loreConfig.genre] || GENRE_LABELS.litrpg_classic;
    const partyBlock = window.buildPartyPromptContext ? window.buildPartyPromptContext(st) : "";
    const geoBlock = window.getGeoContextForAi ? window.getGeoContextForAi(st) : "";
    const relBlock = window.getRelationsPromptContext ? window.getRelationsPromptContext(st) : "";
    const newsBlock = (st.worldNews || []).slice(-3).map(n => `[${n.stamp || ("День " + st.day)}] ${n.text}`).join(" | ");
    const loreBlock = window.getRelevantLorebookBlock(st, playerActionText + " " + geoBlock);
    const recentLogs = (st.logs || []).slice(-6).map(l => `[${l.time}] ${l.text}`).join("\n");

    return `Ты — мастер-рассказчик живого мира «Хроники Взора».
ЖАНР: ${genreDesc}.
${st.loreConfig.worldLaws ? "ЗАКОНЫ МИРА: " + st.loreConfig.worldLaws : ""}
ВРЕМЯ: Год ${st.year}, День ${st.day}, ${String(st.hourOfDay).padStart(2, "0")}:${String(st.minuteOfHour).padStart(2, "0")}.

${partyBlock}
${geoBlock}
${relBlock}
СВЕЖИЕ ВЕСТИ МИРА: ${newsBlock || "Тихо."}
СПРАВКА LOREBOOK:
${loreBlock}

ПОСЛЕДНИЕ СОБЫТИЯ:
${recentLogs}

ПРАВИЛА ПОВЕСТВОВАНИЯ:
1. Пиши живым литературным русским языком (2-3 абзаца).
2. Учитывай уровень, статы и облик активного лидера (если чудовище без маскировки среди людей — будет страх/агрессия; если отряд намного сильнее окружения — мир реагирует на их мощь).
3. Соблюдай «Горизонт видимости»: не упоминай неразведанные земли за пределами радиуса восприятия (PER).
4. Отвечай СТРОГО валидным JSON без markdown:
{
  "scene_text": "описание сцены и последствий хода",
  "companion_reply": "короткая реплика спутника или пустая строка",
  "minutes_spent": 15,
  "xp_gain": 12,
  "gold_delta": 0,
  "items_add": [],
  "items_remove": [],
  "move_to_location": "",
  "start_battle": false,
  "battle_reason": "",
  "recruitable": null,
  "rep_delta": 0,
  "npc_relation": null,
  "faction_rel": null,
  "lore_entry": null
}`;
  };

  // 2. РОЛЬ: ПРЕДБОЕВОЙ АНАЛИЗАТОР (temp 0.15)
  window.buildBattleAnalyzerPrompt = function(st, triggerReason) {
    const geoBlock = window.getGeoContextForAi ? window.getGeoContextForAi(st) : "";
    const partyBlock = window.buildPartyPromptContext ? window.buildPartyPromptContext(st) : "";
    const recentLogs = (st.logs || []).slice(-6).map(l => `[День ${l.worldStamp?.day || st.day}] ${l.text}`).join("\n");

    return `Ты — тактический анализатор боёв. Твоя задача: составить состав врагов СТРОГО по логике локации, ареала и хронологии.
ВРЕМЯ: День ${st.day}, ${String(st.hourOfDay).padStart(2, "0")}:${String(st.minuteOfHour).padStart(2, "0")}.
ПОВОД К БОЮ: ${triggerReason || "Внезапная стычка"}

${geoBlock}
${partyBlock}
ХРОНОЛОГИЯ СЦЕНЫ:
${recentLogs}

КРИТИЧЕСКИЕ ПРАВИЛА:
1. ЗАПРЕЩЁН автолевелинг под отряд! Уровень врагов обязан строго соответствовать уровню текущей локации и ареала обитания, даже если отряд 1 уровня против дракона 60 уровня или наоборот.
2. Учитывай время: если враги убегали 5 минут назад — они ранены или позвали подмогу; если локация уже зачищена — там могут быть только падальщики.
3. Отвечай СТРОГО JSON без markdown:
{
  "battleTitle": "Название схватки",
  "environment": "Краткое описание поля боя",
  "areaId": "ID ареала из геоконтекста или null",
  "canRetreat": true,
  "enemyRetreatPct": 30,
  "enemies": [
    {
      "id": "e1",
      "name": "Имя/тип врага",
      "species": "Раса/вид",
      "level": 3,
      "row": "front",
      "stats": { "str": 11, "agi": 10, "vit": 11, "int": 6, "wis": 6, "per": 9 },
      "immunities": [],
      "vulnerabilities": [],
      "onZeroHp": "dead",
      "skills": [{ "id": "es1", "name": "Удар", "rank": "F", "type": "attack", "mpCost": 0, "cd": 1, "range": "melee", "desc": "Атака" }],
      "lootTable": { "gold": 8, "coreName": "Ядро зверя (F)", "coreChance": 0.45 }
    }
  ]
}`;
  };

  // 3. РОЛЬ: КАРТОГРАФ (temp 0.15)
  window.buildCartographerPrompt = function(st, regionHint) {
    const geoBlock = window.getGeoContextForAi ? window.getGeoContextForAi(st) : "";
    return `Ты — картограф мира «Хроники Взора». Создай новый связный сектор карты по законам экологии выживания.
${geoBlock}
ЗАПРОС: ${regionHint || "Разведка соседних земель"}
ПРАВИЛА:
1. Уровни локации и ареала определяются только опасностью биома и удалённостью от цивилизации (без подстройки под уровень отряда).
2. Отвечай СТРОГО JSON:
{
  "location": { "name": "Название", "biome": "forest", "kind": "lair", "minLv": 4, "maxLv": 9, "status": "Дикий край", "garrisonLv": 8, "objects": ["Объект 1", "Объект 2"] },
  "area": { "name": "Название ареала", "layer": "wild", "mode": "settled", "minLv": 4, "maxLv": 9, "population": 45, "note": "Кто и почему тут живёт" },
  "lore": { "title": "Справка о регионе", "keys": ["ключ1", "ключ2"], "text": "Краткая запись в Lorebook" }
}`;
  };

  // 4. РОЛЬ: АРХИТЕКТОР МИРА (temp 0.45) — БЕЗ ОГРАНИЧЕНИЙ НА СТАРТ И БЕЗ АВТОЛЕВЕЛИНГА
  window.buildWorldArchitectPrompt = function(cfg) {
    const genreDesc = GENRE_LABELS[cfg.genre] || GENRE_LABELS.litrpg_classic;
    return `Ты — Архитектор Мира «Хроники Взора 2.0». Сотвори целостный стартовый мир по параметрам игрока.
ЖАНР: ${genreDesc}
ЗАКОНЫ И СЕТТИНГ МИРА: ${cfg.worldLaws || "Классический живой мир меча, магии, фракций и эволюции чудовищ."}
ЗАПРОС НА СТАРТОВЫЙ ОТРЯД / ПЕРСОНАЖЕЙ: ${cfg.partySeed || "Два разноплановых спутника на усмотрение Архитектора."}
МОДУЛИ СИСТЕМЫ: Ядра силы = ${cfg.enableCores ? "ВКЛ" : "ВЫКЛ"}, Расовая эволюция = ${cfg.enableEvolution ? "ВКЛ" : "ВЫКЛ"}.

АБСОЛЮТНЫЕ ПРАВИЛА (НАРУШЕНИЕ ЗАПРЕЩЕНО):
1. НИКАКИХ ОГРАНИЧЕНИЙ НА СТАРТ ИГРОКА: Если игрок заказал дракона 50 уровня, древнего лича, стаю гоблинов 1 уровня или отряд с особыми статами и навыками ранга S — создай отряд ТОЧНО таким, каким его описал игрок (уровень 1..100+, любые характеристики, любые расы, любые ранги навыков F/E/D/C/B/A/S, isMonster=true для чудовищ).
2. НИКАКОЙ ПОДСТРОЙКИ МИРА ПОД УРОВЕНЬ ИГРОКА: Уровни локаций, стражи и ареалов определяются ИСКЛЮЧИТЕЛЬНО логикой мира! Обычная крестьянская деревня остаётся Lv.1-3, даже если игрок стартует в ней богом Lv.80; а древняя бездна остаётся Lv.60-90, даже если игрок стартует слабым бесом Lv.1.
3. Учитывай стартовую локацию (startLocationId) так, чтобы она логически подходила под завязку отряда.
4. Координаты x и y локаций и ареалов должны лежать в пределах 900..2300 (центр континента 1600, 1600).
5. Отвечай СТРОГО валидным JSON без markdown:
{
  "worldTitle": "Название мира/региона",
  "openingScene": "Яркая стартовая сцена (2-3 абзаца) с учётом природы, уровня и положения отряда",
  "startLocationId": "loc_1",
  "factions": [
    {
      "id": "f_1",
      "name": "Название фракции",
      "kind": "kingdom",
      "color": "#3498db",
      "laws": ["Закон 1", "Закон 2"],
      "territoryBonus": "Бонус территории",
      "monsterPolicy": { "hostileToMonsters": true, "disguiseRequired": true, "friendlyToMonsters": false, "predatorInstinct": false, "note": "Как относятся к чудовищам" },
      "startRep": 0
    }
  ],
  "locations": [
    {
      "id": "loc_1",
      "name": "Название локации",
      "biome": "plains",
      "kind": "settlement",
      "x": 1520,
      "y": 1560,
      "minLv": 1,
      "maxLv": 4,
      "factionId": "f_1",
      "status": "Краткий статус",
      "garrisonLv": 4,
      "objects": ["Объект 1", "Объект 2", "Объект 3"]
    }
  ],
  "routes": [
    { "from": "loc_1", "to": "loc_2", "danger": "low" }
  ],
  "areas": [
    {
      "id": "ar_1",
      "name": "Название ареала",
      "factionId": "f_1",
      "layer": "civilization",
      "mode": "settled",
      "cx": 1520,
      "cy": 1560,
      "rx": 140,
      "ry": 120,
      "color": "rgba(52, 152, 219, 0.16)",
      "stroke": "#3498db",
      "minLv": 1,
      "maxLv": 4,
      "population": 120,
      "note": "Описание обитателей и экологии"
    }
  ],
  "party": [
    {
      "name": "Имя бойца",
      "species": "Раса/вид",
      "isMonster": false,
      "disguised": false,
      "role": "Роль/класс",
      "level": 1,
      "row": "front",
      "gambit": "aggression",
      "appearance": "Внешность",
      "personality": "Характер",
      "stats": { "str": 10, "agi": 10, "vit": 10, "int": 10, "wis": 10, "per": 10 },
      "skills": [
        { "name": "Навык", "rank": "F", "type": "attack", "mpCost": 5, "cd": 1, "range": "melee", "desc": "Описание" }
      ],
      "inventory": ["Предмет 1"],
      "gold": 25
    }
  ],
  "lorebook": [
    { "title": "Статья 1", "keys": ["ключ1", "ключ2"], "text": "Описание элемента мира" }
  ]
}`;
  };

  window.renderLoreSettingsUI = function(st) {
    window.ensureLoreState(st);
    const box = document.getElementById("loreSettingsConfig") || document.getElementById("loreSettingsContainer");
    if (!box) return;
    const opts = Object.entries(GENRE_LABELS)
      .filter(([k]) => k !== "sandbox_free")
      .map(([k, v]) => `<option value="${k}" ${st.loreConfig.genre === k ? "selected" : ""}>${v}</option>`)
      .join("");
    box.innerHTML = `
      <div style="background:#171512; border:1px solid #3d352a; border-radius:8px; padding:8px; margin-top:4px;">
        <div style="font-size:12px; color:#d4af37; font-weight:bold; margin-bottom:4px;">🌍 Правила и жанр текущего мира</div>
        <select id="setWorldGenre" style="width:100%; margin-bottom:6px; font-size:12px;" onchange="state.loreConfig.genre=this.value;">${opts}</select>
        <textarea id="setWorldLaws" rows="2" style="width:100%; font-size:12px;" placeholder="Глобальные законы мира..." onchange="state.loreConfig.worldLaws=this.value;">${st.loreConfig.worldLaws || ""}</textarea>
      </div>
    `;
  };
})();
