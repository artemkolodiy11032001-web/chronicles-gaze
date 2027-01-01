// ИИ-Архитектор Мира: генерация уникального мира и стартового отряда без ограничений «Хроники Взора 2.0»
(function() {
  function extractJson(raw) {
    const cleaned = String(raw || "").replace(/```json|```/g, "").trim();
    const f = cleaned.indexOf("{"), l = cleaned.lastIndexOf("}");
    return JSON.parse(f !== -1 && l !== -1 ? cleaned.slice(f, l + 1) : cleaned);
  }

  function mapMonsterPolicy(rawPolicy) {
    if (!rawPolicy) return "hostile";
    if (typeof rawPolicy === "string") return rawPolicy;
    if (typeof rawPolicy === "object") {
      if (rawPolicy.friendlyToMonsters) return "friendly";
      if (rawPolicy.predatorInstinct) return "instinct";
      if (rawPolicy.disguiseRequired) return "strict_disguise";
      if (rawPolicy.hostileToMonsters) return "hostile";
    }
    return "hostile";
  }

  function applyWorldJson(st, data) {
    if (Array.isArray(data.factions) && data.factions.length > 0) {
      st.factions = data.factions.map((f, idx) => ({
        id: f.id || ("f_gen_" + idx),
        name: f.name || ("Фракция " + (idx + 1)),
        kind: f.kind || "kingdom",
        color: f.color || "#c9a84c",
        laws: Array.isArray(f.laws) ? f.laws.join("; ") : String(f.laws || "Право сильного."),
        bonus: f.territoryBonus || f.bonus || f.bonuses || "",
        monsterPolicy: mapMonsterPolicy(f.monsterPolicy)
      }));
      st.factionMatrix = {};
      st.factionReputation = {};
      st.factions.forEach((fa, i) => {
        const rawSrc = data.factions[i];
        st.factionReputation[fa.id] = Number(rawSrc?.startRep) || 0;
        st.factions.forEach(fb => {
          if (fa.id !== fb.id && window.getFactionPairKey) {
            const key = window.getFactionPairKey(fa.id, fb.id);
            if (key && typeof st.factionMatrix[key] !== "number") st.factionMatrix[key] = -15;
          }
        });
      });
    }

    if (Array.isArray(data.locations) && data.locations.length > 0) {
      const firstFacId = Array.isArray(st.factions) && st.factions[0] ? st.factions[0].id : "f_valor";
      const locs = data.locations.map((l, idx) => ({
        id: l.id || ("loc_gen_" + idx),
        name: l.name || ("Локация " + (idx + 1)),
        biome: l.biome || "plains",
        kind: l.kind || "village",
        x: Math.max(400, Math.min(2800, Number(l.x) || (1500 + (idx - 2) * 150))),
        y: Math.max(400, Math.min(2800, Number(l.y) || (1500 + (idx % 3 - 1) * 140))),
        minLv: Math.max(1, Number(l.minLv) || 1),
        maxLv: Math.max(1, Number(l.maxLv) || 5),
        factionId: l.factionId || firstFacId,
        status: l.status || "Обычная обстановка",
        garrisonLv: Math.max(1, Number(l.garrisonLv) || Number(l.maxLv) || 5),
        objects: Array.isArray(l.objects) ? l.objects : ["Центральная площадь", "Окрестности"]
      }));
      const routes = Array.isArray(data.routes) && data.routes.length > 0
        ? data.routes.filter(r => r.from && r.to)
        : locs.slice(0, -1).map((l, i) => ({ from: l.id, to: locs[i + 1].id, danger: "medium" }));

      st.worldMap = { landmasses: [], ridges: [], rivers: [], locations: locs, routes, areas: [] };
      st.partyLocationId = data.startLocationId && locs.some(x => x.id === data.startLocationId)
        ? data.startLocationId
        : locs[0].id;
    }

    if (Array.isArray(data.areas) && st.worldMap) {
      const firstFacId = Array.isArray(st.factions) && st.factions[0] ? st.factions[0].id : "f_beasts";
      st.worldMap.areas = data.areas.map((a, idx) => ({
        id: a.id || ("ar_gen_" + idx),
        name: a.name || ("Ареал " + (idx + 1)),
        factionId: a.factionId || firstFacId,
        layer: ["civilization", "wild", "underground", "shadow"].includes(a.layer) ? a.layer : "wild",
        mode: a.mode || "settled",
        cx: Math.max(400, Math.min(2800, Number(a.cx) || 1550)),
        cy: Math.max(400, Math.min(2800, Number(a.cy) || 1550)),
        rx: Math.max(70, Math.min(350, Number(a.rx) || 150)),
        ry: Math.max(70, Math.min(350, Number(a.ry) || 130)),
        color: a.color || "rgba(212, 175, 55, 0.16)",
        stroke: a.stroke || "#d4af37",
        minLv: Math.max(1, Number(a.minLv) || 1),
        maxLv: Math.max(1, Number(a.maxLv) || 10),
        population: Math.max(1, Number(a.population) || 50),
        maxPopulation: Math.max(1, Number(a.population) || 50),
        pressure: 10,
        alertLevel: 0,
        coreLocId: a.coreLocId || null,
        note: a.note || ""
      }));
    }

    if (Array.isArray(data.party) && data.party.length > 0 && window.createPartyMember) {
      st.party = data.party.map((p, idx) => {
        const race = p.species || "Существо";
        const isMon = typeof p.isMonster === "boolean" ? p.isMonster : !/человек|эльф|дворф|гном|полурослик/i.test(race);
        const lv = Math.max(1, Number(p.level) || 1);
        const rawSkills = Array.isArray(p.skills) ? p.skills.map((sk, sIdx) => ({
          id: sk.id || ("sk_gen_" + idx + "_" + sIdx),
          name: sk.name || "Особый приём",
          rank: ["F", "E", "D", "C", "B", "A", "S"].includes(sk.rank) ? sk.rank : "F",
          xp: 0,
          type: ["attack", "heal", "defend", "buff"].includes(sk.type) ? sk.type : "attack",
          mpCost: Number(sk.mpCost ?? sk.cost) || 6,
          cd: Number(sk.cd) || 1,
          range: sk.range || (sk.target === "enemy_any" ? "ranged" : "melee"),
          effect: sk.effect || undefined,
          desc: sk.desc || ""
        })) : undefined;

        return window.createPartyMember({
          id: "m_" + (idx + 1),
          name: p.name || ("Боец " + (idx + 1)),
          species: race,
          isMonster: isMon,
          disguised: Boolean(p.disguised),
          role: p.role || "Странник",
          level: lv,
          appearance: p.appearance || "Уникальный облик.",
          personality: p.personality || "Решительный",
          row: p.row === "back" ? "back" : "front",
          gambitPreset: p.gambit || "aggression",
          stats: p.stats && typeof p.stats === "object" ? p.stats : undefined,
          skills: rawSkills,
          inventory: Array.isArray(p.inventory) && p.inventory.length > 0 ? p.inventory : undefined,
          gold: typeof p.gold === "number" ? Math.max(0, p.gold) : 25
        });
      });
      st.activeLeaderId = st.party[0].id;
    }

    if (Array.isArray(data.lorebook) && window.addLorebookEntry) {
      data.lorebook.forEach(item => {
        if (item?.title && item?.text) window.addLorebookEntry(st, item.title, item.keys, item.text);
      });
    }
  }

  function parseOfflinePartySeed(rawSeed) {
    const lines = rawSeed.split("
").map(s => s.trim()).filter(Boolean);
    if (lines.length === 0 || !window.createPartyMember) return [];
    return lines.map((line, i) => {
      const parts = line.split("|").map(x => x.trim());
      const head = parts[0] || ("Герой " + (i + 1));
      const lvMatch = line.match(/(\d+)\s*(?:ур|уров|lv|lvl)/i);
      const level = lvMatch ? Math.max(1, Number(lvMatch[1])) : 1;
      const stats = { str: 10 + Math.floor(level * 0.8), agi: 10 + Math.floor(level * 0.8), vit: 10 + Math.floor(level * 0.8), int: 10 + Math.floor(level * 0.6), wis: 10 + Math.floor(level * 0.6), per: 10 + Math.floor(level * 0.6) };
      ["str", "agi", "vit", "int", "wis", "per"].forEach(k => {
        const m = line.match(new RegExp(k + "\s*[:=]?\s*(\d+)", "i"));
        if (m) stats[k] = Math.max(1, Number(m[1]));
      });
      const rankMatch = line.match(/ранг[а-я]*\s*([FEDCBA S])/i);
      const rank = rankMatch ? rankMatch[1].toUpperCase() : (level >= 40 ? "A" : level >= 20 ? "C" : "F");
      const race = parts[1] || (/дракон|лич|демон|гоблин|волк|слиз|вампир|орк|чудовищ|звер/i.test(line) ? "Чудовище" : "Человек");
      const isMon = !/человек|эльф|дворф|гном|полурослик/i.test(race);
      return window.createPartyMember({
        id: "m_" + (i + 1),
        name: head.split(/[(,]/)[0].trim().slice(0, 32) || ("Герой " + (i + 1)),
        species: race,
        isMonster: isMon,
        role: parts[2] || (isMon ? "Высшее существо" : "Странник"),
        level,
        stats,
        appearance: parts[3] || line,
        row: i % 2 === 0 ? "front" : "back",
        skills: [{ id: "sk_off_" + i, name: "Пробуждённая сила", rank, xp: 0, type: "attack", mpCost: 8, cd: 1, range: "melee", desc: "Врождённая техника." }]
      });
    });
  }

  window.generateWorldFromBuilder = async function() {
    const st = window.state;
    const btn = document.getElementById("wbCreateBtn");
    const genre = document.getElementById("wbGenre")?.value || "litrpg_classic";
    const bounds = document.getElementById("wbMapBounds")?.value || "bounded";
    const enCores = Boolean(document.getElementById("wbCores")?.checked);
    const enEvo = Boolean(document.getElementById("wbEvo")?.checked);
    const laws = (document.getElementById("wbLaws")?.value || "").trim();
    const rawSeed = (document.getElementById("wbPartySeed")?.value || "").trim();

    window.pushUndo && window.pushUndo();
    if (btn) { btn.disabled = true; btn.textContent = "🌍 Архитектор творит мир..."; }

    st.year = 1; st.day = 1; st.hourOfDay = 8; st.minuteOfHour = 0;
    st.systemConfig = { enableCores: enCores, enableEvolution: enEvo, mapBounds: bounds, statPointsPerLevel: 3 };
    st.worldMap = null; st.worldNews = null; st.factionMatrix = null;
    st.factions = null; st.factionReputation = null; st.locationFame = null; st.knownNpcs = null;
    st.loreConfig = { genre, worldLaws: laws, lorebook: [] };
    st.logs = []; st.sceneEntities = []; st.activeBattle = null;

    const hasAi = typeof window.hasAnyActiveAiKey === "function" && window.hasAnyActiveAiKey(st);
    let generated = false;

    if (hasAi && window.buildWorldArchitectPrompt && window.executeCascadeAiTurn) {
      const prompt = window.buildWorldArchitectPrompt({ genre, worldLaws: laws, partySeed: rawSeed, enableCores: enCores, enableEvolution: enEvo });
      const res = await window.executeCascadeAiTurn(st, prompt, "Сотвори новый мир и стартовый отряд по заданным параметрам.", {
        temperature: 0.45,
        maxTokens: 2400,
        strictAnalytical: true
      });
      if (res.ok) {
        try {
          const parsed = extractJson(res.rawText);
          applyWorldJson(st, parsed);
          const intro = parsed.openingScene || parsed.opening_scene || "Новый мир пробудился. Твой отряд начинает свой путь.";
          window.addLogEntry(st, "world", intro, res.modelMeta || null);
          generated = true;
        } catch (err) {
          window.addLogEntry(st, "system", "⚠ Архитектор вернул нестандартный формат, применён базовый шаблон: " + err.message);
        }
      } else {
        window.addLogEntry(st, "system", "⚠ ИИ недоступен при создании мира: " + (res.errorsLog || []).join(" | "));
      }
    }

    if (!generated) {
      st.party = parseOfflinePartySeed(rawSeed);
      if (st.party.length > 0) st.activeLeaderId = st.party[0].id;
      window.addLogEntry(st, "world", "Новый мир сотворён (офлайн-шаблон). Отряд начинает свой путь в поселении Речной Брод.");
    }

    window.resetMapCamera && window.resetMapCamera();
    if (btn) { btn.disabled = false; btn.textContent = "🌍 Сотворить мир (ИИ)"; }
    window.closeModal && window.closeModal("worldBuilderModal");
    window.bus && window.bus.emit("state:changed", st);
  };
})();
