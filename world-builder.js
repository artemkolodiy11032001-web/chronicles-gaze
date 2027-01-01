// ИИ-Архитектор Мира: генерация уникального мира и стартового отряда без ограничений «Хроники Взора 2.0»
(function() {
  function extractJson(raw) {
    const cleaned = String(raw || "").replace(/```json|```/g, "").trim();
    const f = cleaned.indexOf("{"), l = cleaned.lastIndexOf("}");
    return JSON.parse(f !== -1 && l !== -1 ? cleaned.slice(f, l + 1) : cleaned);
  }

  function applyWorldJson(st, data, fallbackPartySeed) {
    if (Array.isArray(data.factions) && data.factions.length > 0) {
      st.factions = {};
      data.factions.forEach((f, idx) => {
        const fid = f.id || ("f_gen_" + idx);
        st.factions[fid] = {
          id: fid,
          name: f.name || ("Фракция " + (idx + 1)),
          kind: f.kind || "kingdom",
          color: f.color || "#c9a84c",
          laws: Array.isArray(f.laws) ? f.laws : ["Закон силы"],
          bonuses: f.bonuses || "",
          monsterPolicy: f.monsterPolicy || "hostile"
        };
      });
      st.factionMatrix = {};
      st.factionReputation = {};
      const fids = Object.keys(st.factions);
      fids.forEach(a => {
        st.factionReputation[a] = 0;
        st.factionMatrix[a] = {};
        fids.forEach(b => { st.factionMatrix[a][b] = a === b ? 100 : -20; });
      });
    }

    if (Array.isArray(data.locations) && data.locations.length > 0) {
      const locs = data.locations.map((l, idx) => ({
        id: l.id || ("loc_gen_" + idx),
        name: l.name || ("Локация " + (idx + 1)),
        biome: l.biome || "plains",
        kind: l.kind || "village",
        x: Math.max(300, Math.min(2900, Number(l.x) || (1500 + (idx - 2) * 140))),
        y: Math.max(300, Math.min(2900, Number(l.y) || (1500 + (idx % 3 - 1) * 130))),
        minLv: Math.max(1, Number(l.minLv) || 1),
        maxLv: Math.max(1, Number(l.maxLv) || 5),
        factionId: l.factionId || Object.keys(st.factions || {})[0] || "f_valor",
        status: l.status || "Обычная обстановка",
        garrisonLv: Math.max(1, Number(l.garrisonLv) || Number(l.maxLv) || 5),
        objects: Array.isArray(l.objects) ? l.objects : ["Центральная площадь", "Окрестности"]
      }));
      const routes = [];
      for (let i = 0; i < locs.length - 1; i++) {
        routes.push({ from: locs[i].id, to: locs[i + 1].id, danger: "medium" });
      }
      st.worldMap = { width: 3200, height: 3200, locations: locs, routes, areas: [] };
      st.partyLocationId = data.startLocationId && locs.some(x => x.id === data.startLocationId)
        ? data.startLocationId
        : locs[0].id;
    }

    if (Array.isArray(data.areas) && st.worldMap) {
      st.worldMap.areas = data.areas.map((a, idx) => ({
        id: a.id || ("ar_gen_" + idx),
        name: a.name || ("Ареал " + (idx + 1)),
        factionId: a.factionId || Object.keys(st.factions || {})[0] || "f_beasts",
        layer: ["civilization", "wild", "underground", "shadow"].includes(a.layer) ? a.layer : "wild",
        mode: a.mode || "settled",
        cx: Math.max(300, Math.min(2900, Number(a.cx) || 1550)),
        cy: Math.max(300, Math.min(2900, Number(a.cy) || 1550)),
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
        coreLocId: st.worldMap.locations[0]?.id || null,
        note: a.note || ""
      }));
    }

    if (Array.isArray(data.party) && data.party.length > 0 && window.createPartyMember) {
      st.party = data.party.map((p, idx) => {
        const race = p.species || "Существо";
        const isMon = typeof p.isMonster === "boolean" ? p.isMonster : !/человек|эльф|дворф|гном|полурослик/i.test(race);
        const lv = Math.max(1, Number(p.level) || 1);
        const m = window.createPartyMember({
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
          stats: p.stats && typeof p.stats === "object" ? p.stats : undefined,
          skills: Array.isArray(p.skills) && p.skills.length > 0 ? p.skills : undefined
        });
        if (typeof p.gold === "number") m.gold = Math.max(0, p.gold);
        return m;
      });
      st.activeLeaderId = st.party[0].id;
    }

    if (Array.isArray(data.lorebook) && window.addLorebookEntry) {
      data.lorebook.forEach(item => {
        if (item?.title && item?.text) window.addLorebookEntry(st, item.title, item.keys, item.text);
      });
    }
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
      const prompt = window.buildWorldArchitectPrompt(st, { genre, bounds, laws, partySeed: rawSeed });
      const res = await window.executeCascadeAiTurn(st, prompt, "Сотвори новый мир и стартовый отряд по заданным параметрам.", {
        temperature: 0.75,
        maxTokens: 2200,
        strictAnalytical: true
      });
      if (res.ok) {
        try {
          const parsed = extractJson(res.rawText);
          applyWorldJson(st, parsed, rawSeed);
          window.addLogEntry(st, "world", parsed.opening_scene || "Новый мир пробудился. Твой отряд начинает свой путь.", res.modelMeta || null);
          generated = true;
        } catch (err) {
          window.addLogEntry(st, "system", "⚠ Архитектор вернул нестандартный формат, применён базовый шаблон: " + err.message);
        }
      } else {
        window.addLogEntry(st, "system", "⚠ ИИ недоступен при создании мира: " + (res.errorsLog || []).join(" | "));
      }
    }

    if (!generated) {
      const seedLines = rawSeed.split(String.fromCharCode(10)).map(s => s.trim()).filter(Boolean);
      if (seedLines.length > 0 && window.createPartyMember) {
        st.party = seedLines.map((line, i) => {
          const parts = line.split("|").map(x => x.trim());
          const race = parts[1] || "Существо";
          const isMon = !/человек|эльф|дворф|гном|полурослик/i.test(race);
          return window.createPartyMember({
            id: "m_" + (i + 1), name: parts[0] || ("Герой " + (i + 1)), species: race, isMonster: isMon,
            role: parts[2] || "Странник", appearance: parts[3] || "Снаряжение путника.", row: i % 2 === 0 ? "front" : "back"
          });
        });
        st.activeLeaderId = st.party[0].id;
      } else {
        st.party = [];
      }
      window.addLogEntry(st, "world", "Новый мир сотворён (офлайн-шаблон). Отряд стоит у трактира «Сломанный щит» в поселении Речной Брод.");
    }

    if (btn) { btn.disabled = false; btn.textContent = "Создать мир"; }
    window.closeModal && window.closeModal("worldBuilderModal");
    window.bus && window.bus.emit("state:changed", st);
  };
})();
