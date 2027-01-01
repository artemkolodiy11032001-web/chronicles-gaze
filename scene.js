// Панель сущностей в сцене и найм спутников «Хроники Взора 2.0»
(function() {
  window.addSceneEntities = function(st, list) {
    if (!Array.isArray(list)) return;
    if (!Array.isArray(st.sceneEntities)) st.sceneEntities = [];
    list.forEach(item => {
      if (item && item.name && !st.sceneEntities.some(x => x.name === item.name)) {
        st.sceneEntities.push(item);
      }
    });
  };

  window.renderSceneStrip = function(st) {
    const strip = document.getElementById("sceneStrip");
    const box = document.getElementById("sceneEntities");
    if (!strip || !box) return;
    const list = Array.isArray(st.sceneEntities) ? st.sceneEntities : [];
    if (list.length === 0) {
      strip.style.display = "none";
      return;
    }
    strip.style.display = "flex";
    box.innerHTML = "";
    list.forEach((ent, idx) => {
      const chip = document.createElement("div");
      chip.className = "chip";
      chip.textContent = `+ В отряд: ${ent.name} (${ent.species || "Существо"}, Lv.${ent.level || 1})`;
      chip.onclick = () => window.recruitSceneEntity(idx);
      box.appendChild(chip);
    });
  };

  window.recruitSceneEntity = function(idx) {
    const st = window.state;
    if (!Array.isArray(st.sceneEntities) || !st.sceneEntities[idx]) return;
    const ent = st.sceneEntities.splice(idx, 1)[0];
    window.pushUndo && window.pushUndo();
    const race = ent.species || "Существо";
    const isMon = typeof ent.isMonster === "boolean" ? ent.isMonster : !/человек|эльф|дворф|гном|полурослик/i.test(race);
    const member = window.createPartyMember({
      name: ent.name,
      species: race,
      isMonster: isMon,
      role: ent.role || "Спутник",
      level: Math.max(1, Number(ent.level) || 1),
      appearance: ent.appearance || "Присоединился в пути.",
      row: isMon ? "front" : "back"
    });
    st.party.push(member);
    window.addLogEntry(st, "system", `🤝 ${member.name} (${member.species}, Lv.${member.level}) присоединился к отряду!`);
    window.bus && window.bus.emit("state:changed", st);
  };
})();
