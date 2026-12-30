// Модуль живых событий при перемотке времени и смены поколений «Хроники Взора»
(function() {
  const SUCCESSOR_NAMES = [
    "Каэль", "Лира", "Торн", "Мира", "Дарион", "Элара", "Гаррет", "Селина", "Рован", "Астрид", "Вейн"
  ];

  const WORLD_ERA_EVENTS = [
    "Великая засуха перекроила торговые пути, подняв цену на чистую воду и зерно.",
    "На границах вспыхнула затяжная война за рудники; наемники и авантюристы в большой цене.",
    "В крупных городах прошел слух о пробуждении древних руин, куда потянулись искатели реликвий.",
    "Год выдался щедрым на урожай, но по трактам зачастили разбойничьи шайки.",
    "По землям прокатилась волна странных знамений; жрецы и пророки спорят о воле небес."
  ];

  const SHORT_OFFLINE_EVENTS = [
    { text: "провел эти дни в расспросах и мелких поручениях, заработав немного припасов.", item: "Сухой паек", stat: "mind" },
    { text: "тренировался в глуши и оттачивал владение оружием, став заметно выносливее.", item: "", stat: "power" },
    { text: "выследил редкого зверя и выгодно сбыл шкуру проезжим купцам.", item: "Кошель серебра", stat: "agility" },
    { text: "переждал непогоду у костра, обдумывая свои дальнейшие шаги.", item: "", stat: "will" }
  ];

  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function applyOfflineTimeskipForHero(st, hero, hours, yrs) {
    const days = Math.max(1, Math.round(hours / 24));
    if (yrs >= 30) {
      const oldName = hero.name;
      const oldTitle = hero.title ? ` «${hero.title}»` : "";
      const heirName = pickRandom(SUCCESSOR_NAMES.filter(n => n !== oldName)) || (oldName + " II");
      const relic = (hero.inventory && hero.inventory.length > 0) ? hero.inventory[0] : "Старый амулет";

      hero.name = heirName;
      hero.age = 20 + Math.floor(Math.random() * 6);
      hero.title = "";
      hero.travel = null;
      hero.minutesSpentInTurn = 0;
      hero.statusEffects = [];
      hero.plasticity = 100;
      hero.inventory = [`Реликвия: ${relic}`, "Дорожный плащ", "Фляга воды"];
      hero.goal = `Продолжить дело, начатое предком (${oldName}), и обрести собственную славу`;

      const chronicle = `Прошло ${yrs} лет. ${oldName}${oldTitle} ушел в легенды, оставив после себя лишь реликвию (${relic}). Нить Взора перешла к наследнику по имени ${heirName}.`;
      hero.logs = [{ type: "system", text: `⏳ ${chronicle}` }];
      if (typeof window.addWorldMemoryFact === "function") {
        window.addWorldMemoryFact(st, `${oldName} ушел в историю; его дело продолжил ${heirName}`);
      }
      return chronicle;
    }

    if (yrs >= 1) {
      hero.age += yrs;
      hero.minutesSpentInTurn = 0;
      hero.statusEffects = [];
      const ev = pickRandom(SHORT_OFFLINE_EVENTS);
      if (ev.item && hero.inventory && !hero.inventory.includes(ev.item)) {
        hero.inventory.push(ev.item);
      }
      const msg = `Прошел ${yrs} г. (${hero.age} лет). ${hero.name} ${ev.text}`;
      hero.logs.push({ type: "world", text: msg });
      return msg;
    }

    hero.minutesSpentInTurn = 0;
    hero.statusEffects = (hero.statusEffects || []).filter(e => !e.toLowerCase().includes("устал"));
    const ev = pickRandom(SHORT_OFFLINE_EVENTS);
    if (ev.item && hero.inventory && !hero.inventory.includes(ev.item)) {
      hero.inventory.push(ev.item);
    }
    const msg = `За прошедшие ${days} дн. ${hero.name} ${ev.text}`;
    hero.logs.push({ type: "world", text: msg });
    return msg;
  }

  window.executeEnhancedTimeSkip = async function(st, hours) {
    const yrs = Math.floor(hours / 8760);
    const days = Math.max(1, Math.round(hours / 24));

    // Удаляем временные лагеря
    st.locations = st.locations.filter(l => !l.temporary);

    // Продвигаем мировое время
    if (typeof window.advanceWorldHours === "function") {
      window.advanceWorldHours(hours);
    }

    // Если прошло 30+ лет — меняем эпоху и перекраиваем границы
    if (yrs >= 30) {
      st.eraName = yrs >= 100 ? "Эпоха Новых Империй" : "Эпоха Перемен";
      if (typeof window.shiftBordersOnEraChange === "function") {
        window.shiftBordersOnEraChange(st);
      }
      // Старые смертные NPC уходят в прошлое, остаются только легенды
      if (Array.isArray(st.knownNpcs)) {
        st.knownNpcs = st.knownNpcs.slice(-2).map(n => ({
          ...n,
          name: "Потомок: " + n.name.replace(/^Потомок:\s*/i, ""),
          affinity: Math.round(n.affinity * 0.4),
          note: "Помнит семейные предания о прошлых временах."
        }));
      }
    }

    const worldEvent = pickRandom(WORLD_ERA_EVENTS);
    if (yrs >= 1 && typeof window.addWorldMemoryFact === "function") {
      window.addWorldMemoryFact(st, `Год ${st.year}: ${worldEvent}`);
    }

    const hasAi = typeof window.hasAnyActiveAiKey === "function" && window.hasAnyActiveAiKey(st) && typeof window.executeCascadeAiTurn === "function";

    for (const hero of st.heroes) {
      if (!hasAi) {
        applyOfflineTimeskipForHero(st, hero, hours, yrs);
        continue;
      }

      const loc = st.locations.find(l => l.id === hero.locationId) || st.locations[0];
      const locName = loc ? loc.name : "неизвестные земли";
      const periodLabel = yrs >= 30 ? `${yrs} лет (смена поколений)` : (yrs >= 1 ? `${yrs} год(а)` : `${days} дн.`);

      const sys = `Ты — летописец текстового симулятора бога. Произошла перемотка времени на ${periodLabel}.
Мировое событие: ${worldEvent}
Герой: ${hero.name}, ${hero.age} лет (${hero.archetype}, черты: ${hero.coreTraits.join(", ")}).
Цель: ${hero.goal}. Локация: ${locName}.

Опиши, что произошло с героем за этот срок (3-4 атмосферных предложения).
- Если прошло 30+ лет: старый герой ушел на покой или в легенды, а его дело и нить Взора перешли молодому наследнику/преемнику (укажи его новое имя в "successor_name" и новую цель в "new_goal").
- Если прошло 1-7 дней или 1 год: опиши, как герой жил по своему характеру и цели, что нашел или потерял.

Ответь СТРОГО валидным JSON без markdown:
{"chronicle_text":"описание прошедшего времени","successor_name":"","new_goal":"","items_add":[],"items_remove":[],"memory_fact":""}`;

      const res = await window.executeCascadeAiTurn(st, sys, `Перемотка на ${periodLabel}`);
      if (res.ok) {
        try {
          const cleaned = res.rawText.replace(/```json|```/g, "").trim();
          const f = cleaned.indexOf("{"), l = cleaned.lastIndexOf("}");
          const p = JSON.parse(f !== -1 && l !== -1 ? cleaned.slice(f, l + 1) : cleaned);

          if (yrs >= 30) {
            const oldName = hero.name;
            const relic = (hero.inventory && hero.inventory.length > 0) ? hero.inventory[0] : "Старый амулет";
            hero.name = (p.successor_name && p.successor_name.trim()) ? p.successor_name.trim() : pickRandom(SUCCESSOR_NAMES);
            hero.age = 21;
            hero.title = "";
            hero.travel = null;
            hero.statusEffects = [];
            hero.plasticity = 100;
            hero.inventory = [`Реликвия: ${relic}`, "Дорожный плащ", "Фляга воды"];
            if (p.new_goal && p.new_goal.trim()) hero.goal = p.new_goal.trim();
            hero.logs = [{ type: "system", text: `⏳ Спустя ${yrs} лет (${oldName} → ${hero.name}): ${p.chronicle_text}` }];
          } else {
            hero.age += yrs;
            hero.statusEffects = [];
            if (p.new_goal && p.new_goal.trim()) hero.goal = p.new_goal.trim();
            hero.logs.push({ type: "world", text: `⏳ [Спустя ${periodLabel}]: ${p.chronicle_text}` });
          }

          hero.minutesSpentInTurn = 0;
          if (typeof window.applyProgressionFromAi === "function") {
            window.applyProgressionFromAi(hero, p);
          }
          if (p.memory_fact && typeof window.addWorldMemoryFact === "function") {
            window.addWorldMemoryFact(st, p.memory_fact);
          }
        } catch (e) {
          applyOfflineTimeskipForHero(st, hero, hours, yrs);
        }
      } else {
        applyOfflineTimeskipForHero(st, hero, hours, yrs);
      }
    }
  };
})();
