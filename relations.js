// Модуль отношений с NPC и местной репутации «Хроники Взора»
(function() {
  function getAffinityLabel(val) {
    if (val <= -50) return { text: "Кровный враг", color: "#e74c3c", icon: "⚔" };
    if (val <= -15) return { text: "Недоброжелатель", color: "#e67e22", icon: "😒" };
    if (val < 15) return { text: "Нейтрален", color: "#9c9286", icon: "😐" };
    if (val < 50) return { text: "Приятель", color: "#3498db", icon: "🤝" };
    return { text: "Верный союзник", color: "#2ecc71", icon: "🛡" };
  }

  function getRepLabel(val) {
    if (val <= -50) return "Изгой и преступник";
    if (val <= -15) return "Дурная слава";
    if (val < 15) return "Незнакомец";
    if (val < 50) return "Уважаемый гость";
    return "Герой этих земель";
  }

  window.ensureRelationsData = function(st) {
    if (!Array.isArray(st.knownNpcs)) {
      st.knownNpcs = [
        {
          name: "Трактирщик Борис",
          archetype: "Жадный сплетник",
          locationId: "loc1",
          affinity: 0,
          note: "Держит трактир «Сломанный щит», любит звонкую монету."
        }
      ];
    }
    if (!st.locationReputation || typeof st.locationReputation !== "object") {
      st.locationReputation = { loc1: 0 };
    }
  };

  window.registerOrUpdateNpc = function(st, name, archetype, locationId, delta, reason) {
    window.ensureRelationsData(st);
    const cleanName = String(name || "").trim();
    if (!cleanName) return null;

    let npc = st.knownNpcs.find(n => n.name.toLowerCase() === cleanName.toLowerCase());
    if (!npc) {
      npc = {
        name: cleanName,
        archetype: archetype || "Житель мира",
        locationId: locationId || "loc1",
        affinity: 0,
        note: reason || "Первая встреча."
      };
      st.knownNpcs.push(npc);
    } else {
      if (archetype) npc.archetype = archetype;
      if (locationId) npc.locationId = locationId;
      if (reason) npc.note = reason;
    }

    if (typeof delta === "number" && delta !== 0) {
      npc.affinity = Math.max(-100, Math.min(100, npc.affinity + delta));
    }
    return npc;
  };

  window.getRelationsPromptAddendum = function(st, hero) {
    window.ensureRelationsData(st);
    const repVal = st.locationReputation[hero.locationId] || 0;
    const repTitle = getRepLabel(repVal);

    const localNpcs = st.knownNpcs.filter(n => n.locationId === hero.locationId);
    const npcLines = localNpcs.length > 0
      ? localNpcs.map(n => {
          const stInfo = getAffinityLabel(n.affinity);
          return `- ${n.name} (${n.archetype}): отношение ${n.affinity} [${stInfo.text}], память: «${n.note}»`;
        }).join("\n")
      : "Пока нет близко знакомых персонажей в этой точке.";

    return `
Репутация героя в текущей локации: ${repVal} (${repTitle}).
Знакомые персонажи поблизости:
${npcLines}

Если в сцене герой взаимодействует со знакомым или новым NPC и отношение меняется (или меняется репутация в городе), добавь в JSON необязательные поля:
"npc_relation":{"name":"Имя NPC","delta":10,"reason":"краткая причина"},"rep_change":0`;
  };

  window.applyRelationsFromAi = function(st, hero, parsedJson) {
    if (!st || !hero || !parsedJson) return;
    window.ensureRelationsData(st);

    if (parsedJson.new_npc && parsedJson.new_npc.name) {
      window.registerOrUpdateNpc(
        st,
        parsedJson.new_npc.name,
        parsedJson.new_npc.archetype || "Путник",
        hero.locationId,
        0,
        "Встречен в пути."
      );
    }

    if (parsedJson.npc_relation && parsedJson.npc_relation.name) {
      const rName = String(parsedJson.npc_relation.name).trim();
      const delta = Math.max(-35, Math.min(35, Number(parsedJson.npc_relation.delta) || 0));
      const reason = String(parsedJson.npc_relation.reason || "").trim();
      const npc = window.registerOrUpdateNpc(st, rName, null, hero.locationId, delta, reason);

      if (npc && delta !== 0) {
        const info = getAffinityLabel(npc.affinity);
        const sign = delta > 0 ? "+" : "";
        hero.logs.push({
          type: "system",
          text: `${info.icon} Отношение «${npc.name}» (${sign}${delta} → ${info.text}): ${reason || "изменилось после разговора"}`
        });
      }
    }

    if (typeof parsedJson.rep_change === "number" && parsedJson.rep_change !== 0) {
      const dRep = Math.max(-25, Math.min(25, parsedJson.rep_change));
      const curRep = st.locationReputation[hero.locationId] || 0;
      const nextRep = Math.max(-100, Math.min(100, curRep + dRep));
      st.locationReputation[hero.locationId] = nextRep;
      const sign = dRep > 0 ? "+" : "";
      hero.logs.push({
        type: "system",
        text: `🏛 Местная репутация (${sign}${dRep}): теперь вы здесь — ${getRepLabel(nextRep)}.`
      });
    }
  };

  window.renderRelationsCardHtml = function(st, hero) {
    window.ensureRelationsData(st);
    const repVal = st.locationReputation[hero.locationId] || 0;
    const repText = getRepLabel(repVal);

    const listHtml = st.knownNpcs.length > 0
      ? st.knownNpcs.map(n => {
          const info = getAffinityLabel(n.affinity);
          const pct = Math.round(((n.affinity + 100) / 200) * 100);
          return `
            <div style="background:var(--bg); border:1px solid var(--border); border-radius:8px; padding:7px 9px; margin-top:6px;">
              <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px;">
                <strong>${info.icon} ${n.name}</strong>
                <span style="color:${info.color}; font-weight:600; font-size:11px;">${info.text} (${n.affinity > 0 ? "+" : ""}${n.affinity})</span>
              </div>
              <div style="font-size:10px; color:var(--text-muted); margin-top:2px;">${n.archetype} • ${n.note}</div>
              <div class="bar-bg" style="height:5px; margin-top:5px;">
                <div class="bar-fill" style="width:${pct}%; background:${info.color};"></div>
              </div>
            </div>`;
        }).join("")
      : `<div style="font-size:11px; color:var(--text-muted);">Пока нет известных персонажей.</div>`;

    return `
      <div class="card-box">
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px;">
          <span style="font-weight:bold;">Репутация и связи</span>
          <span style="color:var(--gold);">${repText} (${repVal > 0 ? "+" : ""}${repVal})</span>
        </div>
        ${listHtml}
      </div>`;
  };
})();
