// Модуль развития героя, динамического инвентаря, состояний и титулов «Хроники Взора»
(function() {
  const STAT_LABELS = {
    power: "Мощь",
    agility: "Сноровка",
    mind: "Разум",
    will: "Воля"
  };

  window.ensureHeroProgression = function(hero) {
    if (!hero) return;
    if (!Array.isArray(hero.inventory)) hero.inventory = [];
    if (!Array.isArray(hero.coreTraits)) hero.coreTraits = [];
    if (!Array.isArray(hero.statusEffects)) hero.statusEffects = [];
    if (typeof hero.title !== "string") hero.title = "";
    if (typeof hero.xp !== "number") hero.xp = 0;
    if (typeof hero.blessingPoints !== "number") hero.blessingPoints = 1;
    if (!hero.stats) hero.stats = { power: 10, agility: 10, mind: 10, will: 10 };
  };

  // Инструкция для добавления в системный промпт ИИ
  window.getProgressionPromptAddendum = function(hero) {
    window.ensureHeroProgression(hero);
    const effects = hero.statusEffects.length > 0 ? hero.statusEffects.join(", ") : "здоров и в норме";
    const titleStr = hero.title ? ` (титул: «${hero.title}»)` : "";
    return `
Состояние героя${titleStr}: ${effects}.
Характеристики: Мощь ${hero.stats.power}, Сноровка ${hero.stats.agility}, Разум ${hero.stats.mind}, Воля ${hero.stats.will}.
Если по сюжету герой получил/потерял вещи, испытал ранение/усталость, проявил выдающийся навык или заслужил новое прозвище, добавь в JSON необязательные поля:
"items_add":["предмет"],"items_remove":["предмет"],"effects_add":["состояние"],"effects_remove":["состояние"],"stat_up":{"stat":"power|agility|mind|will","amount":1},"trait_add":"","trait_remove":"","new_title":""`;
  };

  // Применение изменений прогресса из JSON-ответа ИИ
  window.applyProgressionFromAi = function(hero, parsedJson) {
    if (!hero || !parsedJson) return;
    window.ensureHeroProgression(hero);

    // 1. Добавление предметов
    if (Array.isArray(parsedJson.items_add)) {
      parsedJson.items_add.forEach(item => {
        const clean = String(item || "").trim();
        if (clean && !hero.inventory.includes(clean)) {
          hero.inventory.push(clean);
          hero.logs.push({ type: "system", text: `🎒 Получено: ${clean}` });
        }
      });
    }

    // 2. Удаление/трата предметов
    if (Array.isArray(parsedJson.items_remove)) {
      parsedJson.items_remove.forEach(item => {
        const clean = String(item || "").trim().toLowerCase();
        if (!clean) return;
        const idx = hero.inventory.findIndex(x => x.toLowerCase().includes(clean));
        if (idx !== -1) {
          const removed = hero.inventory.splice(idx, 1)[0];
          hero.logs.push({ type: "system", text: `📦 Потеряно или потрачено: ${removed}` });
        }
      });
    }

    // 3. Состояния и раны
    if (Array.isArray(parsedJson.effects_add)) {
      parsedJson.effects_add.forEach(eff => {
        const clean = String(eff || "").trim();
        if (clean && !hero.statusEffects.includes(clean)) {
          hero.statusEffects.push(clean);
          hero.logs.push({ type: "system", text: `🩺 Новое состояние: ${clean}` });
        }
      });
    }
    if (Array.isArray(parsedJson.effects_remove)) {
      parsedJson.effects_remove.forEach(eff => {
        const clean = String(eff || "").trim().toLowerCase();
        if (!clean) return;
        const idx = hero.statusEffects.findIndex(x => x.toLowerCase().includes(clean));
        if (idx !== -1) {
          const removed = hero.statusEffects.splice(idx, 1)[0];
          hero.logs.push({ type: "system", text: `✨ Снято состояние: ${removed}` });
        }
      });
    }

    // 4. Рост характеристик
    if (parsedJson.stat_up && parsedJson.stat_up.stat && STAT_LABELS[parsedJson.stat_up.stat]) {
      const sKey = parsedJson.stat_up.stat;
      const inc = Math.max(1, Math.min(2, Number(parsedJson.stat_up.amount) || 1));
      hero.stats[sKey] = (hero.stats[sKey] || 10) + inc;
      hero.logs.push({
        type: "system",
        text: `⬆ ${STAT_LABELS[sKey]} героя ${hero.name} выросла до ${hero.stats[sKey]}!`
      });
    }

    // 5. Эволюция черт характера
    if (parsedJson.trait_remove) {
      const rem = String(parsedJson.trait_remove).trim().toLowerCase();
      const idx = hero.coreTraits.findIndex(t => t.toLowerCase() === rem);
      if (idx !== -1) {
        const oldTrait = hero.coreTraits.splice(idx, 1)[0];
        hero.logs.push({ type: "system", text: `🔄 Утрачена черта: «${oldTrait}»` });
      }
    }
    if (parsedJson.trait_add) {
      const addT = String(parsedJson.trait_add).trim();
      if (addT && !hero.coreTraits.includes(addT)) {
        hero.coreTraits.push(addT);
        if (hero.coreTraits.length > 6) hero.coreTraits.shift();
        hero.logs.push({ type: "system", text: `🌟 Новая черта характера: «${addT}»` });
      }
    }

    // 6. Титул / прозвище
    if (parsedJson.new_title && String(parsedJson.new_title).trim()) {
      const t = String(parsedJson.new_title).trim();
      if (t !== hero.title) {
        hero.title = t;
        hero.logs.push({ type: "system", text: `🏅 Герой обрел известность как ${hero.name} «${t}»!` });
      }
    }

    // Начисление опыта за активный ход и выдача очка Божественного благословения каждые 100 XP
    hero.xp += 15;
    if (hero.xp >= 100) {
      hero.xp -= 100;
      hero.blessingPoints += 1;
      hero.logs.push({ type: "system", text: `✨ Накоплен опыт! Доступно очко Божественного благословения (вкладка «Судьба»).` });
    }
  };

  // Ручное усиление характеристики за очко Божественного благословения
  window.grantDivineBlessing = function(st, statKey) {
    const hero = st.heroes.find(h => h.id === st.activeHeroId) || st.heroes[0];
    if (!hero || !STAT_LABELS[statKey]) return;
    window.ensureHeroProgression(hero);
    if (hero.blessingPoints <= 0) return;

    if (typeof window.pushUndo === "function") window.pushUndo();
    hero.blessingPoints -= 1;
    hero.stats[statKey] = (hero.stats[statKey] || 10) + 1;
    hero.logs.push({
      type: "system",
      text: `✨ Божественное благословение: ${STAT_LABELS[statKey]} героя ${hero.name} повышена до ${hero.stats[statKey]}!`
    });

    if (typeof window.saveGame === "function") window.saveGame();
    if (typeof window.renderAll === "function") window.renderAll();
  };

  // Расширенная отрисовка листа героя во вкладке «Судьба»
  window.renderEnhancedHeroSheet = function(st) {
    const sheet = document.getElementById("heroSheet");
    if (!sheet) return;
    const h = st.heroes.find(x => x.id === st.activeHeroId) || st.heroes[0];
    window.ensureHeroProgression(h);

    const loc = st.locations.find(l => l.id === h.locationId) || st.locations[0];
    let locText = loc ? loc.name : "Неизвестно";
    if (h.travel && h.travel.toId) {
      const dest = st.locations.find(l => l.id === h.travel.toId);
      if (dest) locText += ` → 🧭 в пути к «${dest.name}» (${h.travel.spentHours}/${h.travel.totalHours} ч.)`;
    }

    const showPlast = st.willMode !== "absolute" && !(st.willMode === "prophet" && h.isProphet);
    const titleBadge = h.title ? `<span style="color:#e67e22; font-size:13px;"> «${h.title}»</span>` : "";

    const effectsHtml = h.statusEffects.length > 0
      ? h.statusEffects.map(e => `<span class="tag" style="border-color:#c0392b; color:#f5b7b1;">🩺 ${e}</span>`).join("")
      : `<span style="font-size:11px; color:var(--text-muted);">Состояние: здоров и полон сил</span>`;

    const blessingHtml = h.blessingPoints > 0
      ? `<div style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--gold-dim);">
           <div style="font-size:11px; color:var(--gold); margin-bottom:5px;">✨ Очков Божественного благословения: <strong>${h.blessingPoints}</strong> (усилить стат):</div>
           <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:4px;">
             <button class="icon-btn" style="padding:4px; font-size:11px; border-color:var(--gold-dim);" onclick="grantDivineBlessing(state, 'power')">+Мощь</button>
             <button class="icon-btn" style="padding:4px; font-size:11px; border-color:var(--gold-dim);" onclick="grantDivineBlessing(state, 'agility')">+Снор.</button>
             <button class="icon-btn" style="padding:4px; font-size:11px; border-color:var(--gold-dim);" onclick="grantDivineBlessing(state, 'mind')">+Разум</button>
             <button class="icon-btn" style="padding:4px; font-size:11px; border-color:var(--gold-dim);" onclick="grantDivineBlessing(state, 'will')">+Воля</button>
           </div>
         </div>`
      : `<div style="font-size:11px; color:var(--text-muted); margin-top:6px;">Опыт до нового благословения: ${h.xp} / 100</div>`;

    sheet.innerHTML = `
      <div class="card-box">
        <h3 style="color:var(--gold);">${h.name}${titleBadge}, ${h.age} лет</h3>
        <div style="font-size:12px; color:var(--text-muted);">${h.archetype} ${h.isProphet ? "• 👑 Пророк" : ""}</div>
        <div style="margin-top:6px; font-size:12px;"><strong>Где:</strong> ${locText}</div>
        <div style="margin-top:4px; font-size:12px;"><strong>Цель:</strong> ${h.goal}</div>
        <div style="margin-top:6px;">${h.coreTraits.map(t => `<span class="tag">${t}</span>`).join("")}</div>
        <div style="margin-top:6px;">${effectsHtml}</div>
        <div class="stats-grid">
          <div class="stat-cell"><div class="stat-val">${h.stats.power}</div><div class="stat-lbl">Мощь</div></div>
          <div class="stat-cell"><div class="stat-val">${h.stats.agility}</div><div class="stat-lbl">Сноровка</div></div>
          <div class="stat-cell"><div class="stat-val">${h.stats.mind}</div><div class="stat-lbl">Разум</div></div>
          <div class="stat-cell"><div class="stat-val">${h.stats.will}</div><div class="stat-lbl">Воля</div></div>
        </div>
        ${blessingHtml}
      </div>
      ${showPlast ? `<div class="card-box">
        <div style="display:flex; justify-content:space-between; font-size:12px;"><span>Устойчивость старого «Я»</span><span style="color:var(--accent-blue); font-weight:bold;">${h.plasticity}%</span></div>
        <div class="bar-bg"><div class="bar-fill" style="width:${h.plasticity}%;"></div></div>
        <div style="font-size:11px; color:var(--text-muted); margin-top:6px;">При падении до 0% от чуждых мыслей характер героя перекуется под твою волю.</div>
      </div>` : `<div class="card-box" style="border-color:var(--gold-dim);"><div style="font-size:12px; color:var(--gold);">👑 Полный резонанс воли</div></div>`}
      <div class="card-box">
        <div style="font-size:12px; font-weight:bold; margin-bottom:6px;">Инвентарь (${h.inventory.length})</div>
        ${h.inventory.length > 0 ? h.inventory.map(i => `<span class="tag">${i}</span>`).join("") : `<span style="font-size:11px; color:var(--text-muted);">Пусто</span>`}
      </div>`;
  };
})();
