// Модуль политики, законов фракций, реакции мира на облик чудовища, славы в поселениях и отношений с NPC «Хроники Взора 2.0»
(function() {
  const DEFAULT_FACTIONS = [
    { id: "f_valor", name: "Королевство Валор", monsterPolicy: "hostile", laws: "Чудища без ошейника подчинения подлежат уничтожению стражей; ношение оружия в городах разрешено гильдейцам.", bonus: "Скидка 10% в кузницах при статусе Уважение." },
    { id: "f_league", name: "Торговая Лига Аркадии", monsterPolicy: "strict_disguise", laws: "В порт допускаются любые разумные существа при условии уплаты пошлины и отсутствия буйства.", bonus: "Доступ к редким свиткам и ядрам на аукционе." },
    { id: "f_goblin_kfang", name: "Племя Кривого Клыка", monsterPolicy: "friendly", laws: "Право сильного: уважают монстров и бойцов с высокой Силой, презирают стражу Валора.", bonus: "Можно нанимать гоблинов-разведчиков и торговать трофеями." },
    { id: "f_kobolds", name: "Подземный клан Кобольдов", monsterPolicy: "friendly", laws: "Ценят руду, ядра силы и тишину в штольнях; не любят людей с поверхности.", bonus: "Проводники по подземным тропам и починка брони." },
    { id: "f_beasts", name: "Дикие стаи региона", monsterPolicy: "instinct", laws: "Подчиняются ауре хищника или приручению; защищают свой ареал.", bonus: "Возможность приручить зверя в отряд." },
    { id: "f_abyss", name: "Порождения Разлома", monsterPolicy: "hostile", laws: "Агрессивны ко всем живым формам вне разлома.", bonus: "Высокий шанс выпадения редких ядер силы." }
  ];

  function getFactionStatusLabel(val) {
    if (val <= -60) return "Вражда";
    if (val <= -20) return "Недоверие";
    if (val < 20) return "Нейтралитет";
    if (val < 60) return "Уважение";
    return "Союз";
  }

  function getSettlementFameLabel(val) {
    if (val <= -60) return "В розыске / Враг города";
    if (val <= -20) return "Дурная слава";
    if (val < 20) return "Незнакомцы";
    if (val < 60) return "Уважаемый отряд";
    return "Защитники поселения";
  }

  function getNpcAffinityLabel(val) {
    if (val <= -50) return "Кровный враг";
    if (val <= -15) return "Неприязнь";
    if (val < 15) return "Нейтрально";
    if (val < 50) return "Приятель";
    return "Верный союзник";
  }

  window.ensureRelationsState = function(st) {
    if (!Array.isArray(st.factions) || st.factions.length === 0) {
      st.factions = JSON.parse(JSON.stringify(DEFAULT_FACTIONS));
    }
    if (!st.factionReputation || typeof st.factionReputation !== "object") {
      st.factionReputation = {
        f_valor: 0, f_league: 5, f_goblin_kfang: -40, f_kobolds: -10, f_beasts: 0, f_abyss: -100
      };
    }
    if (!st.locationFame || typeof st.locationFame !== "object") {
      st.locationFame = { loc_village: 5, loc_port: 0 };
    }
    if (!Array.isArray(st.knownNpcs)) {
      st.knownNpcs = [
        { id: "npc_boris", name: "Трактирщик Борис", role: "Хозяин «Сломанного щита»", locationId: "loc_village", affinity: 5, note: "Знает все сплетни у Речного Брода." }
      ];
    }
  };

  window.getMonsterReactionNote = function(st, factionId) {
    window.ensureRelationsState(st);
    const leader = window.getActiveLeader ? window.getActiveLeader(st) : null;
    if (!leader || !leader.isMonster) return "";
    const fac = st.factions.find(f => f.id === factionId);
    if (!fac) return "";
    if (leader.disguised) {
      return `Лидер (${leader.name}) — чудовище, но сейчас под маскировкой (требуется осторожность рядом со стражей).`;
    }
    if (fac.monsterPolicy === "hostile") {
      return `ВНИМАНИЕ: Лидер (${leader.name}) в открытом облике чудовища! Законы фракции «${fac.name}» требуют атаковать или не пускать монстров!`;
    }
    if (fac.monsterPolicy === "strict_disguise") {
      return `Лидер (${leader.name}) в открытом облике чудовища: стража «${fac.name}» насторожена и требует пошлину/поручительство.`;
    }
    if (fac.monsterPolicy === "friendly" || fac.monsterPolicy === "instinct") {
      return `Лидер (${leader.name}) имеет облик чудовища — местные существа («${fac.name}») воспринимают его как своего и открыты к диалогу/союзу.`;
    }
    return "";
  };

  window.getRelationsPromptContext = function(st) {
    window.ensureRelationsState(st);
    const curLoc = st.worldMap?.locations.find(l => l.id === st.partyLocationId);
    const facId = curLoc?.factionId || "f_valor";
    const fac = st.factions.find(f => f.id === facId);
    const facRep = st.factionReputation[facId] || 0;
    const fame = st.locationFame[st.partyLocationId] || 0;

    const localNpcs = st.knownNpcs.filter(n => n.locationId === st.partyLocationId);
    const npcText = localNpcs.length > 0
      ? localNpcs.map(n => `${n.name} (${n.role}, отношение: ${n.affinity} [${getNpcAffinityLabel(n.affinity)}], память: ${n.note})`).join("; ")
      : "нет знакомых NPC в этой точке";

    const monsterNote = window.getMonsterReactionNote(st, facId);
    const lawText = fac ? `Фракция зоны: ${fac.name} (статус отряда: ${getFactionStatusLabel(facRep)} [${facRep}]). Законы: ${fac.laws}` : "";

    return `ПОЛИТИКА И РЕПУТАЦИЯ:
${lawText}
Слава в текущем месте: ${getSettlementFameLabel(fame)} (${fame}).
Знакомые NPC здесь: ${npcText}.
${monsterNote}`;
  };

  window.applyRelationsDelta = function(st, aiJson) {
    if (!aiJson) return;
    window.ensureRelationsState(st);
    const curLoc = st.worldMap?.locations.find(l => l.id === st.partyLocationId);
    const facId = curLoc?.factionId;

    if (typeof aiJson.rep_delta === "number" && aiJson.rep_delta !== 0) {
      const d = Math.max(-30, Math.min(30, Math.round(aiJson.rep_delta)));
      st.locationFame[st.partyLocationId] = Math.max(-100, Math.min(100, (st.locationFame[st.partyLocationId] || 0) + d));
      if (facId) {
        st.factionReputation[facId] = Math.max(-100, Math.min(100, (st.factionReputation[facId] || 0) + Math.round(d * 0.6)));
      }
      window.addLogEntry && window.addLogEntry(st, "system", `🏛 Слава в локации изменилась (${d > 0 ? "+" : ""}${d} → ${getSettlementFameLabel(st.locationFame[st.partyLocationId])}).`);
    }

    if (aiJson.npc_relation && aiJson.npc_relation.name) {
      const name = String(aiJson.npc_relation.name).trim();
      const d = Math.max(-35, Math.min(35, Math.round(Number(aiJson.npc_relation.delta) || 0)));
      const reason = String(aiJson.npc_relation.reason || "").trim();
      let npc = st.knownNpcs.find(n => n.name.toLowerCase() === name.toLowerCase());
      if (!npc) {
        npc = { id: "npc_" + Date.now().toString(36), name, role: "Житель", locationId: st.partyLocationId, affinity: 0, note: reason || "Встречен в пути." };
        st.knownNpcs.push(npc);
      }
      if (d !== 0) {
        npc.affinity = Math.max(-100, Math.min(100, npc.affinity + d));
        if (reason) npc.note = reason;
        window.addLogEntry && window.addLogEntry(st, "system", `🤝 Отношение «${npc.name}»: ${d > 0 ? "+" : ""}${d} (${getNpcAffinityLabel(npc.affinity)}).`);
      }
    }

    if (aiJson.faction_rel && aiJson.faction_rel.f1 && aiJson.faction_rel.f2 && aiJson.faction_rel.delta) {
      if (typeof window.shiftFactionRelation === "function") {
        window.shiftFactionRelation(st, aiJson.faction_rel.f1, aiJson.faction_rel.f2, aiJson.faction_rel.delta, aiJson.faction_rel.reason || "");
      }
    }
  };
})();
