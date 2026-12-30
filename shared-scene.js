// Синхронизация героев в одной локации и перекрёстный контекст ИИ для «Хроники Взора»
(function() {
  function getPresentHeroes(st, currentHero) {
    if (!st || !Array.isArray(st.heroes) || !currentHero) return [];
    return st.heroes.filter(h =>
      h.id !== currentHero.id &&
      h.alive !== false &&
      h.locationId === currentHero.locationId
    );
  }

  function getLastVisibleAction(h) {
    if (!h || !Array.isArray(h.logs)) return "спокойно находится рядом";
    for (let i = h.logs.length - 1; i >= 0; i--) {
      const entry = h.logs[i];
      if (entry && entry.type === "world" && entry.text && !entry.fromSharedScene) {
        return entry.text.slice(0, 260);
      }
    }
    return "наблюдает за обстановкой";
  }

  function buildSharedLocationNote(st, hero) {
    const others = getPresentHeroes(st, hero);
    if (others.length === 0) return "";

    const details = others.map(o => {
      const hp = typeof o.hp === "number" ? `, здоровье ${o.hp}/${o.maxHp || 100}` : "";
      const lastAct = getLastVisibleAction(o);
      return `- ${o.name} (${o.archetype || "путник"}, характер: ${o.mood || "нейтральный"}${hp}). Последнее видимое действие: «${lastAct}»`;
    });

    return [
      "",
      "=== ДРУГИЕ АКТИВНЫЕ ГЕРОИ В ЭТОЙ ЖЕ ЛОКАЦИИ (ОБЯЗАТЕЛЬНО УЧИТЫВАЙ!) ===",
      "Прямо сейчас рядом с активным героем находятся следующие персонажи (ими могут управлять другие боги):",
      ...details,
      "ПРАВИЛА ВЗАИМОДЕЙСТВИЯ В ОДНОЙ ЛОКАЦИИ:",
      "1. Не игнорируй действия и реплики этих персонажей! Если кто-то из них только что обратился к активному герою или совершил действие рядом, сценарно отреагируй на это в scene_text и hero_thought.",
      "2. Если герои разговаривают между собой, развивай их живой диалог, учитывая характер и недавние фразы собеседника.",
      "3. Не дублируй одного и того же персонажа как случайного безымянного NPC, если он уже есть в списке выше."
    ].join(String.fromCharCode(10));
  }

  function broadcastSceneToNeighbors(st, actorHero, sceneText) {
    if (!sceneText || !actorHero || !st) return;
    const neighbors = getPresentHeroes(st, actorHero);
    if (neighbors.length === 0) return;

    const cleanScene = String(sceneText).trim();
    if (!cleanScene) return;

    neighbors.forEach(nb => {
      if (!Array.isArray(nb.logs)) nb.logs = [];
      const last = nb.logs[nb.logs.length - 1];
      const taggedText = `👁 Рядом (${actorHero.name}): ${cleanScene}`;
      if (last && last.text === taggedText) return;

      nb.logs.push({
        type: "world",
        text: taggedText,
        fromSharedScene: true,
        actorId: actorHero.id,
        time: st.timeLabel || ""
      });

      if (nb.logs.length > 60) {
        nb.logs = nb.logs.slice(-60);
      }
    });
  }

  function installSharedSceneHooks() {
    if (window._sharedSceneInstalled) return;
    if (typeof window.buildLoreSystemPrompt !== "function" || typeof window.applyAiJson !== "function") {
      setTimeout(installSharedSceneHooks, 150);
      return;
    }

    window._sharedSceneInstalled = true;

    const origBuildPrompt = window.buildLoreSystemPrompt;
    window.buildLoreSystemPrompt = function(st, hero, mapContext, recentHistory, mode) {
      let base = origBuildPrompt.apply(this, arguments);
      const sharedNote = buildSharedLocationNote(st, hero);
      return sharedNote ? (base + sharedNote) : base;
    };

    const origApplyAiJson = window.applyAiJson;
    window.applyAiJson = function(hero, rawText, modelMeta) {
      const prevLen = hero && Array.isArray(hero.logs) ? hero.logs.length : 0;
      const res = origApplyAiJson.apply(this, arguments);

      if (hero && Array.isArray(hero.logs) && hero.logs.length > prevLen && typeof state !== "undefined") {
        const added = hero.logs.slice(prevLen);
        const worldEntry = added.find(e => e && e.type === "world" && !e.fromSharedScene);
        if (worldEntry && worldEntry.text) {
          broadcastSceneToNeighbors(state, hero, worldEntry.text);
        }
      }
      return res;
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", installSharedSceneHooks);
  } else {
    installSharedSceneHooks();
  }
})();
