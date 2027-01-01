// Модуль локальных сохранений, слотов и JSON-бэкапов «Хроники Взора 2.0»
(function() {
  window.cloneWorldSnapshot = function() {
    const s = window.state;
    return JSON.stringify({
      year: s.year, day: s.day, hourOfDay: s.hourOfDay, minuteOfHour: s.minuteOfHour,
      systemConfig: s.systemConfig, activeLeaderId: s.activeLeaderId,
      partyLocationId: s.partyLocationId, party: s.party,
      worldMap: s.worldMap, worldNews: s.worldNews, factionMatrix: s.factionMatrix,
      factions: s.factions, factionReputation: s.factionReputation,
      locationFame: s.locationFame, knownNpcs: s.knownNpcs,
      loreConfig: s.loreConfig, logs: s.logs
    });
  };

  window.saveGame = function() {
    try { localStorage.setItem("cv2_autosave", JSON.stringify(window.state)); } catch (e) {}
  };

  window.renderSaveSlots = function() {
    const box = document.getElementById("saveSlotsContainer");
    if (!box) return;
    box.innerHTML = "";
    for (let i = 1; i <= 3; i++) {
      const raw = localStorage.getItem("cv2_slot_" + i);
      const info = raw ? `Слот ${i}: сохранён` : `Слот ${i}: пусто`;
      const row = document.createElement("div");
      row.style.cssText = "display:flex; justify-content:space-between; align-items:center; background:var(--bg); border:1px solid var(--border); border-radius:7px; padding:6px 8px; font-size:11px;";
      row.innerHTML = `<span>${info}</span><div style="display:flex; gap:4px;">
        <button class="icon-btn" onclick="saveSlot(${i})">Сохр.</button>
        <button class="icon-btn" onclick="loadSlot(${i})" ${raw ? "" : "disabled"}>Загр.</button>
      </div>`;
      box.appendChild(row);
    }
  };

  window.saveSlot = function(i) {
    localStorage.setItem("cv2_slot_" + i, window.cloneWorldSnapshot());
    window.renderSaveSlots();
  };

  window.loadSlot = function(i) {
    const raw = localStorage.getItem("cv2_slot_" + i);
    if (!raw) return;
    window.pushUndo && window.pushUndo();
    Object.assign(window.state, JSON.parse(raw));
    window.state.activeBattle = null;
    window.saveGame();
    window.renderAll && window.renderAll();
    window.closeModal && window.closeModal("settingsModal");
  };

  window.exportWorldFile = function() {
    const s = window.state;
    const blob = new Blob([window.cloneWorldSnapshot()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `chronicles-v2-y${s.year}-d${s.day}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  window.importWorldFile = function(ev) {
    const file = ev.target.files?.[0];
    if (!file) return;
    const r = new FileReader();
    r.onload = e => {
      try {
        window.pushUndo && window.pushUndo();
        Object.assign(window.state, JSON.parse(e.target.result));
        window.state.activeBattle = null;
        window.saveGame();
        window.renderAll && window.renderAll();
      } catch (err) { alert("Ошибка файла: " + err.message); }
      ev.target.value = "";
    };
    r.readAsText(file);
  };
})();
