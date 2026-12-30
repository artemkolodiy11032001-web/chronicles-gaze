// Модуль конструктора мира, промптов, лора и памяти событий «Хроники Взора»
(function() {
  const GENRE_PRESETS = {
    dark_fantasy: {
      name: "Мрачное фэнтези",
      prompt: "Жанр: мрачное фэнтези (dark fantasy). Мир суров, грязен и полон скрытых угроз. Магия требует платы, люди руководствуются страхом, выгодой или древними клятвами. Избегай сказочной наивности и пафоса."
    },
    gritty_realism: {
      name: "Суровый исторический реализм",
      prompt: "Жанр: суровый исторический реализм. Никакой магии и чудес, только сталь, холод, интриги, болезни, усталость и человеческие пороки. Все поступки имеют приземленные последствия."
    },
    high_fantasy: {
      name: "Высокое эпическое фэнтези",
      prompt: "Жанр: высокое эпическое фэнтези. Древние руины, забытые пророчества, благородство и коварство, следы великих богов в каждом камне. Текст возвышенный и образный."
    },
    occult_mystery: {
      name: "Мистика и оккультизм",
      prompt: "Жанр: тревожная мистика и оккультизм. Сны, знамения, шепот теней, необъяснимые совпадения и тайные культы. Атмосфера нарастающего психологического напряжения."
    },
    post_apoc: {
      name: "Постапокалипсис / Упадок",
      prompt: "Жанр: мрачный постапокалипсис и упадок цивилизации. Руины старого мира, дефицит ресурсов, недоверие между выжившими, странные аномалии и борьба за каждый день."
    }
  };

  const STYLE_PRESETS = {
    concise: {
      name: "Лаконичный (2–3 предложения)",
      instruction: "Пиши емко и динамично: строго 2–3 выразительных предложения, фокус на действии и деталях."
    },
    literary: {
      name: "Литературный (4–5 предложений)",
      instruction: "Пиши художественным литературным языком: 4–5 насыщенных предложений с передачей запахов, звуков, освещения и эмоций."
    },
    deep: {
      name: "Глубокий отыгрыш (5–7 предложений)",
      instruction: "Пиши глубоко и атмосферно: 5–7 предложений, раскрывай психологию героя, реакцию окружения и мелкие детали сцены."
    }
  };

  const IDLE_EVENTS = {
    6: [
      "Утренняя сырость пробирает до костей; {name} разминает затекшие плечи, прислушиваясь к пробуждению округи.",
      "С первыми лучами солнца {name} проверяет снаряжение и намечает дальнейшие шаги."
    ],
    12: [
      "В разгар дня {name} наблюдает за редкими прохожими и обдумывает услышанные слухи.",
      "Полуденное затишье позволяет {name} перевести дух и оценить обстановку вокруг."
    ],
    18: [
      "Сумерки сгущаются; {name} ищет укрытие на вечер и следит за тенями по краям тропы.",
      "К вечеру усталость дает о себе знать, и {name} устраивается на короткий привал."
    ],
    0: [
      "Глубокой ночью {name} чутко дремлет, вздрагивая от каждого шороха во тьме.",
      "Ночной холод заставляет {name} жаться ближе к теплу, глядя в темное небо."
    ]
  };

  window.ensureLoreConfig = function(st) {
    if (!st.loreConfig) {
      st.loreConfig = {
        genre: "dark_fantasy",
        style: "literary",
        worldLaws: "",
        memoryFacts: []
      };
    }
    if (!Array.isArray(st.loreConfig.memoryFacts)) {
      st.loreConfig.memoryFacts = [];
    }
    return st.loreConfig;
  };

  window.addWorldMemoryFact = function(st, factText) {
    const cfg = window.ensureLoreConfig(st);
    const clean = (factText || "").trim();
    if (!clean) return;
    if (!cfg.memoryFacts.includes(clean)) {
      cfg.memoryFacts.push(clean);
      if (cfg.memoryFacts.length > 15) cfg.memoryFacts.shift();
    }
  };

  window.buildLoreSystemPrompt = function(st, hero, mapContext, recentHistory, mode) {
    const cfg = window.ensureLoreConfig(st);
    const genreObj = GENRE_PRESETS[cfg.genre] || GENRE_PRESETS.dark_fantasy;
    const styleObj = STYLE_PRESETS[cfg.style] || STYLE_PRESETS.literary;

    const lawsBlock = cfg.worldLaws && cfg.worldLaws.trim()
      ? `Законы этого мира и Лор (строго соблюдай): ${cfg.worldLaws.trim()}`
      : "";

    const memoryBlock = cfg.memoryFacts.length > 0
      ? `Ключевая память мира (события прошлого): ${cfg.memoryFacts.join("; ")}.`
      : "";

    const invText = (hero.inventory && hero.inventory.length > 0) ? hero.inventory.join(", ") : "пусто";

    return `Ты — движок литературного текстового симулятора бога. Игрок НЕ находится в мире физически — он бестелесный Голос в разуме героя (или тайная сила, внушающая мысли).
${genreObj.prompt}
Стиль повествования: ${styleObj.instruction}
${lawsBlock}
${memoryBlock}

Герой: ${hero.name}, ${hero.age} лет (${hero.archetype}, черты: ${hero.coreTraits.join(", ")}).
Цель героя: ${hero.goal}.
Инвентарь: ${invText}.
Карта и маршрут: ${mapContext}
Недавние события в сцене:
${recentHistory}

Режим вмешательства: ${mode}
- Если dialog: игрок обратился к герою мысленно. Герой слышит голос ВНУТРИ СВОЕЙ ГОЛОВЫ. В поле "hero_thought" напиши его внутренний ответ (про себя, без кавычек диалога вслух), а в "scene_text" — что происходит вокруг в мире, пока он думает (окружающие не слышат Голос).
- Если whisper: игрок незаметно подкинул герою мысль/импульс. Герой считает эту мысль СВОЕЙ собственной и действует. Поле "hero_thought" оставь пустым "".
- Если observe: герой действует сам по своему характеру и цели. Поле "hero_thought" оставь пустым "".

Правила перемещения и мира: герой НЕ перемещается мгновенно по приказу, если его не убедили или не заставили в сюжете. Если герой решил отправиться в путь, заполни "travel_to" и "travel_hours" (от 1 до 5). Если открыта новая локация/слух, заполни "new_location" и "biome" (plains, forest, mountains, desert, swamp, coast). Если произошло важное сюжетное событие, которое мир должен запомнить навсегда, кратко запиши его в "memory_fact" (1 короткая фраза, иначе пусто "").

Ответь СТРОГО валидным JSON без markdown:
{"hero_thought":"мысли героя в ответ игроку или пусто","scene_text":"литературное описание действий героя и мира вокруг","minutes_spent":15,"dissonance_damage":0,"travel_to":"","travel_hours":0,"new_location":{"name":"","biome":"plains","is_rumor":true,"temporary":false},"new_npc":{"name":"","archetype":""},"memory_fact":""}`;
  };

  window.getAtmosphericIdleNote = function(st, hero) {
    const pool = IDLE_EVENTS[st.hourOfDay] || IDLE_EVENTS[12];
    const tpl = pool[Math.floor(Math.random() * pool.length)];
    return tpl.replace("{name}", hero.name);
  };

  window.renderLoreSettingsUI = function(st) {
    const modalContent = document.querySelector("#settingsModal .modal-content");
    if (!modalContent) return;

    const cfg = window.ensureLoreConfig(st);
    let box = document.getElementById("loreSettingsBlock");
    if (!box) {
      box = document.createElement("div");
      box.id = "loreSettingsBlock";
      box.style.cssText = "display:flex; flex-direction:column; gap:8px;";
      const h4Slots = Array.from(modalContent.querySelectorAll("h4")).find(el => el.textContent.includes("Хроники"));
      if (h4Slots) modalContent.insertBefore(box, h4Slots);
      else modalContent.appendChild(box);
    }

    const genreOptions = Object.entries(GENRE_PRESETS)
      .map(([k, v]) => `<option value="${k}" ${cfg.genre === k ? "selected" : ""}>${v.name}</option>`)
      .join("");

    const styleOptions = Object.entries(STYLE_PRESETS)
      .map(([k, v]) => `<option value="${k}" ${cfg.style === k ? "selected" : ""}>${v.name}</option>`)
      .join("");

    const factsHtml = cfg.memoryFacts.length > 0
      ? cfg.memoryFacts.map((f, idx) => `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; background:var(--bg); border:1px solid var(--border); border-radius:6px; padding:4px 8px; font-size:11px;">
            <span>• ${f}</span>
            <button type="button" data-del-fact="${idx}" style="background:none; border:none; color:#e74c3c; cursor:pointer; font-size:12px;">✕</button>
          </div>`).join("")
      : `<div style="font-size:11px; color:var(--text-muted);">Пока нет записанных вех истории.</div>`;

    box.innerHTML = `
      <h4>Мастерская Мира и Промптов</h4>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
        <div>
          <label>Жанр и атмосфера:</label>
          <select id="loreGenreSelect">${genreOptions}</select>
        </div>
        <div>
          <label>Длина и стиль текста:</label>
          <select id="loreStyleSelect">${styleOptions}</select>
        </div>
      </div>
      <div>
        <label>Законы мира и Лор (учитываются в каждом ходе):</label>
        <textarea id="loreLawsInput" rows="3" style="width:100%; background:var(--bg); border:1px solid var(--border); color:var(--text); padding:8px; border-radius:8px; font-size:12px; resize:vertical; outline:none;" placeholder="Например: Магия вытягивает годы жизни; в Черном лесу нельзя называть свое настоящее имя...">${cfg.worldLaws || ""}</textarea>
      </div>
      <div>
        <label>Память мира (ключевые события):</label>
        <div style="display:flex; flex-direction:column; gap:4px; margin-bottom:6px;">${factsHtml}</div>
        <div style="display:flex; gap:6px;">
          <input type="text" id="newMemoryFactInput" placeholder="Добавить факт в память мира...">
          <button type="button" class="icon-btn" id="addMemoryFactBtn">+ Добавить</button>
        </div>
      </div>
    `;

    box.querySelector("#loreGenreSelect").onchange = e => { cfg.genre = e.target.value; };
    box.querySelector("#loreStyleSelect").onchange = e => { cfg.style = e.target.value; };
    box.querySelector("#loreLawsInput").oninput = e => { cfg.worldLaws = e.target.value; };
    box.querySelector("#addMemoryFactBtn").onclick = () => {
      const inp = box.querySelector("#newMemoryFactInput");
      if (inp.value.trim()) {
        window.addWorldMemoryFact(st, inp.value.trim());
        window.renderLoreSettingsUI(st);
      }
    };
    box.querySelectorAll("[data-del-fact]").forEach(btn => {
      btn.onclick = () => {
        const i = Number(btn.getAttribute("data-del-fact"));
        cfg.memoryFacts.splice(i, 1);
        window.renderLoreSettingsUI(st);
      };
    });
  };
})();
