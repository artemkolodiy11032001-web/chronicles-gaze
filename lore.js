// Модуль Конструктора Мира 2.0, Lorebook и промптов для 3 ролей ИИ (Рассказчик, Картограф, Анализатор боя)
(function() {
  const GENRES = {
    litrpg_classic: {
      name: "Классическое ЛитРПГ",
      prompt: "Жанр: живой фэнтези-мир по законам ЛитРПГ (уровни, ранги навыков F-S, гильдии, данжи, окна статуса). Строгая внутренняя логика мира, без автолевелинга."
    },
    dark_fantasy: {
      name: "Мрачное ЛитРПГ",
      prompt: "Жанр: суровое мрачное ЛитРПГ. Мир опасен и прагматичен; ошибки стоят крови, ресурсы ценны, люди и монстры руководствуются выживанием и выгодой."
    },
    monster_evo: {
      name: "Путь Чудовища и Эволюции",
      prompt: "Жанр: ЛитРПГ с фокусом на эволюцию чудищ, поглощение ядер/душ и выживание нелюдей в мире, где цивилизации охотятся на монстров."
    }
  };

  window.ensureLoreState = function(st) {
    if (!st.loreConfig) {
      st.loreConfig = {
        genre: "litrpg_classic",
        worldLaws: "",
        lorebook: [
          { id: "lb_1", title: "Закон Рангов и Уровней", keys: "ранг, уровень, эволюция, ядро", text: "Сила существа определяется его уровнем (1-100) и рангами навыков (F-S). Автолевелинга в мире не существует." }
        ]
      };
    }
    if (!Array.isArray(st.loreConfig.lorebook)) st.loreConfig.lorebook = [];
    return st.loreConfig;
  };

  window.addLorebookEntry = function(st, title, keys, text) {
    const cfg = window.ensureLoreState(st);
    const cleanTitle = String(title || "").trim();
    const cleanText = String(text || "").trim();
    if (!cleanTitle || !cleanText) return;
    if (cfg.lorebook.some(e => e.title.toLowerCase() === cleanTitle.toLowerCase())) return;
    cfg.lorebook.push({
      id: "lb_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 999),
      title: cleanTitle,
      keys: String(keys || cleanTitle).trim(),
      text: cleanText
    });
    if (cfg.lorebook.length > 30) cfg.lorebook.shift();
  };

  function getRelevantLorebookBlock(st, contextText) {
    const cfg = window.ensureLoreState(st);
    const low = (contextText || "").toLowerCase();
    const matched = cfg.lorebook.filter(entry => {
      const kList = (entry.keys || "").split(",").map(k => k.trim().toLowerCase()).filter(Boolean);
      return kList.some(k => low.includes(k));
    }).slice(0, 4);
    if (matched.length === 0) return "";
    return "Справки из Lorebook:\n" + matched.map(m => `- [${m.title}]: ${m.text}`).join("\n");
  }

  // 1. Промпт Рассказчика (Narrator, temp 0.85)
  window.buildNarratorPrompt = function(st, playerActionText) {
    const cfg = window.ensureLoreState(st);
    const sysCfg = st.systemConfig || {};
    const genreObj = GENRES[cfg.genre] || GENRES.litrpg_classic;

    const partyBlock = typeof window.buildPartyPromptContext === "function" ? window.buildPartyPromptContext(st) : "";
    const geoBlock = typeof window.getGeoContextForAi === "function" ? window.getGeoContextForAi(st) : "";
    const relBlock = typeof window.getRelationsPromptContext === "function" ? window.getRelationsPromptContext(st) : "";
    const newsBlock = (Array.isArray(st.worldNews) && st.worldNews.length > 0)
      ? "Вести с трактов (свежие события мира): " + st.worldNews.slice(0, 3).map(n => n.text).join(" | ")
      : "";

    const curLocId = st.partyLocationId;
    const recentLogs = (st.logs || [])
      .filter(l => !l.worldStamp || l.worldStamp.locId === curLocId)
      .slice(-8)
      .map(l => l.text)
      .join("\n");

    const loreBlock = getRelevantLorebookBlock(st, playerActionText + " " + recentLogs + " " + geoBlock);
    const lawsBlock = cfg.worldLaws ? `Законы мира: ${cfg.worldLaws}` : "";
    const evoNote = sysCfg.enableCores || sysCfg.enableEvolution
      ? "В мире существуют ядра/ресурсы силы и расовая эволюция."
      : "В этом мире НЕТ ядер силы и расовой эволюции — не упоминай их.";

    return `Ты — мастер-рассказчик одиночной партийной ЛитРПГ-песочницы «Хроники Взора 2.0».
${genreObj.prompt} ${evoNote}
${lawsBlock}
${loreBlock}

${partyBlock}
${geoBlock}
${relBlock}
${newsBlock}

Недавние события в текущей сцене:
${recentLogs}

Правила сцены:
1. Действие ведётся от лица ТЕКУЩЕГО ЛИДЕРА СЦЕНЫ. Спутники в строю могут кратко реагировать по характеру.
2. Учитывай облик лидера: если у него открытый облик чудовища, стража людей реагирует враждебно, а монстры/нежить — как к своему.
3. Опирайся ТОЛЬКО на локации и ориентиры из географии выше. Не придумывай нелогичных врагов, не соответствующих уровню зоны.
4. Если начинается бой — поставь "start_battle": true и укажи "battle_reason".
5. Если отряд перешёл в другой известный ориентир — укажи его точное название в "move_to_location".

Ответь СТРОГО валидным JSON без markdown:
{"scene_text":"художественное описание сцены (3-5 предложений)","companion_reply":"короткая реплика спутника или пусто","minutes_spent":15,"start_battle":false,"battle_reason":"","move_to_location":"","items_add":[],"items_remove":[],"gold_delta":0,"xp_gain":10,"npc_relation":{"name":"","delta":0,"reason":""},"rep_delta":0,"faction_rel":{"f1":"","f2":"","delta":0,"reason":""},"lore_entry":{"title":"","keys":"","text":""}}`;
  };

  // 2. Промпт Предбоевого Анализатора (prepareBattleArena, temp 0.15)
  window.buildBattleAnalyzerPrompt = function(st, reason) {
    const geoBlock = typeof window.getGeoContextForAi === "function" ? window.getGeoContextForAi(st) : "";
    const partyBlock = typeof window.buildPartyPromptContext === "function" ? window.buildPartyPromptContext(st) : "";
    const curLocId = st.partyLocationId;
    const recentLogs = (st.logs || [])
      .filter(l => !l.worldStamp || l.worldStamp.locId === curLocId)
      .slice(-8)
      .map(l => l.text)
      .join("\n");

    const curLoc = st.worldMap?.locations.find(l => l.id === curLocId);
    const areas = (curLoc && typeof window.getAreasAtPoint === "function") ? window.getAreasAtPoint(st, curLoc.x, curLoc.y) : [];
    const areaHint = areas.map(a => `id="${a.id}", name="${a.name}", Lv.${a.minLv}-${a.maxLv}, pop=${a.population}, alert=${a.alertLevel}`).join("; ");

    return `Ты — строгий тактический аудитор боя (temperature 0.1). Проанализируй сцену и сформируй точный состав противников для автобатлера.
Причина боя: ${reason || "Внезапная стычка"}.
${geoBlock}
Доступные ареалы в точке: ${areaHint || "нет"}.
${partyBlock}
Последние реплики сцены:
${recentLogs}

Правила генерации врагов:
1. Уровни врагов СТРОГО соответствуют уровню локации/ареала (никакого автолевелинга под игрока!).
2. Выставь от 1 до 6 врагов в текущей схватке.
3. Укажи ряд ("front" для бойцов ближнего боя, "back" для стрелков/магов) и реалистичный "onZeroHp" ("dead", "unconscious", "captured", "fled").
4. Если бой связан с ареалом из списка выше, впиши его "areaId".

Ответь СТРОГО валидным JSON без markdown:
{"battleTitle":"название боя","environment":"описание местности боя","areaId":"","canRetreat":true,"enemyRetreatPct":30,"enemies":[{"id":"e1","name":"Имя/тип врага","species":"Вид","level":5,"row":"front","stats":{"str":11,"agi":11,"vit":10,"int":7,"wis":7,"per":10},"onZeroHp":"dead","immunities":[],"vulnerabilities":[],"skills":[{"id":"es1","name":"Удар","rank":"F","type":"attack","mpCost":4,"cd":1,"range":"melee"}],"lootTable":{"gold":10,"item":"","coreName":"Ядро (F)","coreChance":0.35}}]}`;
  };

  // 3. Промпт Картографа (generateMapRegion, temp 0.15)
  window.buildCartographerPrompt = function(st, regionHint) {
    const cfg = window.ensureLoreState(st);
    const genreObj = GENRES[cfg.genre] || GENRES.litrpg_classic;
    return `Ты — картограф-генератор мира (temperature 0.15). Создай новую связанную локацию и/или ареал по законам «Экологии выживания».
${genreObj.prompt}
Запрос на открытие региона: ${regionHint}.
Правила: порты у воды, деревни у рек/равнин, высокоуровневые разломы только в глухих горах/топях. Не ставь сильных монстров рядом с мирными деревнями без гарнизона или печати.

Ответь СТРОГО валидным JSON без markdown:
{"location":{"name":"Название","biome":"plains|forest|mountains|desert|swamp|coast","kind":"village|port|fort|lair|ruins|rift","minLv":5,"maxLv":12,"status":"Описание статуса","garrisonLv":12,"objects":["Объект 1","Объект 2","Объект 3"]},"area":{"name":"Название ареала или пусто","layer":"wild|underground|shadow","mode":"settled|nomadic","minLv":5,"maxLv":12,"population":50,"note":"Краткая заметка"},"lore":{"title":"Запись в Lorebook","keys":"ключевые слова","text":"Факт о регионе"}}`;
  };

  window.renderLoreSettingsUI = function(st) {
    const box = document.getElementById("loreSettingsContainer");
    if (!box) return;
    const cfg = window.ensureLoreState(st);
    const sysCfg = st.systemConfig || {};
    box.innerHTML = `
      <h4>Законы мира и Модули</h4>
      <div class="grid-2">
        <div>
          <label>Жанр:</label>
          <select id="setGenreSel">${Object.entries(GENRES).map(([k, v]) => `<option value="${k}" ${cfg.genre === k ? "selected" : ""}>${v.name}</option>`).join("")}</select>
        </div>
        <div>
          <label>Границы карты:</label>
          <select id="setBoundsSel">
            <option value="bounded" ${sysCfg.mapBounds === "bounded" ? "selected" : ""}>Ограниченный регион</option>
            <option value="infinite" ${sysCfg.mapBounds === "infinite" ? "selected" : ""}>Бесконечный мир</option>
          </select>
        </div>
      </div>
      <div class="grid-2" style="margin-top:6px;">
        <label class="chk-row"><input type="checkbox" id="setCoresChk" ${sysCfg.enableCores ? "checked" : ""}> 💎 Ядра силы</label>
        <label class="chk-row"><input type="checkbox" id="setEvoChk" ${sysCfg.enableEvolution ? "checked" : ""}> 🧬 Эволюция</label>
      </div>
      <div style="margin-top:6px;">
        <label>Особые законы мира:</label>
        <textarea id="setLawsTxt" rows="2">${cfg.worldLaws || ""}</textarea>
      </div>
    `;
    box.querySelector("#setGenreSel").onchange = e => { cfg.genre = e.target.value; };
    box.querySelector("#setBoundsSel").onchange = e => { st.systemConfig.mapBounds = e.target.value; };
    box.querySelector("#setCoresChk").onchange = e => { st.systemConfig.enableCores = e.target.checked; };
    box.querySelector("#setEvoChk").onchange = e => { st.systemConfig.enableEvolution = e.target.checked; };
    box.querySelector("#setLawsTxt").oninput = e => { cfg.worldLaws = e.target.value; };
  };
})();
