// Модуль локальных сохранений, слотов и JSON-бэкапов «Хроники Взора 2.0»
(function() {
  window.cloneWorldSnapshot = function() {
    const s = window.state;
    return JSON.stringify({
      year: s.year, day: s.day, hourOfDay: s.hourOfDay, minuteOfHour: s.minuteOfHour,
      systemConfig: s.systemConfig, activeLeaderId: s.activeLeaderId,
      partyLocationId: s.partyLocationId, party: s.party,
      sceneEntities: s.sceneEntities,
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
    const box = document.getElementById("saveSlotsList") || document.getElementById("saveSlotsContainer");
    if (!box) return;
    box.innerHTML = "";
    for (let i = 1; i <= 3; i++) {
      const raw = localStorage.getItem("cv2_slot_" + i);
      let info = `Слот ${i}: пусто`;
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          const leader = Array.isArray(parsed.party) ? parsed.party.find(m => m.id === parsed.activeLeaderId) || parsed.party[0] : null;
          const sub = leader ? ` (${leader.name}, Г.${parsed.year || 1} Д.${parsed.day || 1})` : "";
          info = `Слот ${i}: сохранён${sub}`;
        } catch (e) {
          info = `Слот ${i}: сохранён`;
        }
      }
      const row = document.createElement("div");
      row.style.cssText = "display:flex; justify-content:space-between; align-items:center; background:var(--bg); border:1px solid var(--border); border-radius:7px; padding:6px 8px; font-size:11px; margin-bottom:4px;";
      row.innerHTML = `<span>${info}</span><div style="display:flex; gap:4px;">
        <button class="icon-btn" onclick="saveSlot(${i})">Сохр.</button>
        <button class="icon-btn" onclick="loadSlot(${i})" ${raw ? "" : "disabled"}>Загр.</button>
      </div>`;
      box.appendChild(row);
    }
  };

  window.saveSlot = function(i) {
    try {
      localStorage.setItem("cv2_slot_" + i, window.cloneWorldSnapshot());
      window.renderSaveSlots();
    } catch (e) {
      alert("Не удалось сохранить в слот: " + e.message);
    }
  };

  window.loadSlot = function(i) {
    const raw = localStorage.getItem("cv2_slot_" + i);
    if (!raw) return;
    try {
      window.pushUndo && window.pushUndo();
      const keys = window.state.aiProviders;
      Object.assign(window.state, JSON.parse(raw));
      if (!window.state.aiProviders && keys) window.state.aiProviders = keys;
      window.state.activeBattle = null;
      window.resetMapCamera && window.resetMapCamera();
      window.bus && window.bus.emit("state:changed", window.state);
      window.closeModal && window.closeModal("settingsModal");
    } catch (e) {
      alert("Ошибка загрузки слота: " + e.message);
    }
  };

  window.exportWorldJson = function() {
    const s = window.state;
    const blob = new Blob([window.cloneWorldSnapshot()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `chronicles-v2-y${s.year}-d${s.day}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  window.importWorldJson = function(ev) {
    const file = ev.target.files?.[0];
    if (!file) return;
    const r = new FileReader();
    r.onload = e => {
      try {
        window.pushUndo && window.pushUndo();
        const keys = window.state.aiProviders;
        Object.assign(window.state, JSON.parse(e.target.result));
        if (!window.state.aiProviders && keys) window.state.aiProviders = keys;
        window.state.activeBattle = null;
        window.resetMapCamera && window.resetMapCamera();
        window.bus && window.bus.emit("state:changed", window.state);
        window.closeModal && window.closeModal("settingsModal");
      } catch (err) {
        alert("Ошибка файла: " + err.message);
      }
      ev.target.value = "";
    };
    r.readAsText(file);
  };

  window.exportWorldFile = window.exportWorldJson;
  window.importWorldFile = window.importWorldJson;
})();
