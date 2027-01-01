// Модуль Редактора Системы и «хирургии» генераций (правка Lorebook, локаций, ареалов, фракций и бойцов) «Хроники Взора 2.0»
(function() {
  let activeSubTab = "party"; // party | world | areas | lore | factions

  window.setEditorSubTab = function(tabKey) {
    activeSubTab = tabKey;
    window.renderEditorPane(window.state);
  };

  window.renderEditorPane = function(st) {
    const pane = document.getElementById("editorPane");
    if (!pane) return;

    const tabsHtml = `
      <div style="display:flex; gap:4px; overflow-x:auto; flex-shrink:0;">
        <button class="icon-btn ${activeSubTab === "party" ? "gold" : ""}" onclick="setEditorSubTab('party')">👤 Бойцы</button>
        <button class="icon-btn ${activeSubTab === "world" ? "gold" : ""}" onclick="setEditorSubTab('world')">📍 Локации</button>
        <button class="icon-btn ${activeSubTab === "areas" ? "gold" : ""}" onclick="setEditorSubTab('areas')">🐺 Ареалы</button>
        <button class="icon-btn ${activeSubTab === "factions" ? "gold" : ""}" onclick="setEditorSubTab('factions')">⚖ Фракции</button>
        <button class="icon-btn ${activeSubTab === "lore" ? "gold" : ""}" onclick="setEditorSubTab('lore')">📖 Lorebook</button>
      </div>`;

    let bodyHtml = "";

    if (activeSubTab === "party") {
      const m = window.getActiveLeader(st);
      const zeroModes = window.PARTY_CONSTANTS?.ZERO_HP_MODES || {};
      bodyHtml = `
        <div class="card-box">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <strong style="color:var(--gold);">Правка: ${m.name}</strong>
            <button class="icon-btn gold" onclick="editorAddNewMember()">+ Новый боец</button>
          </div>
          <div class="grid-2">
            <div><label>Имя:</label><input type="text" id="edMName" value="${m.name}"></div>
            <div><label>Вид / Раса:</label><input type="text" id="edMSpecies" value="${m.species}"></div>
            <div><label>Уровень (1-100):</label><input type="number" id="edMLv" min="1" max="100" value="${m.level}"></div>
            <div><label>Золото:</label><input type="number" id="edMGold" value="${m.gold}"></div>
          </div>
          <div class="grid-2" style="margin-top:6px;">
            <div>
              <label>Исход при 0 HP (onZeroHp):</label>
              <select id="edMZero">${Object.entries(zeroModes).map(([k, v]) => `<option value="${k}" ${m.onZeroHp === k ? "selected" : ""}>${v.label}</option>`).join("")}</select>
            </div>
            <div style="display:flex; flex-direction:column; justify-content:flex-end;">
              <label class="chk-row"><input type="checkbox" id="edMMonster" ${m.isMonster ? "checked" : ""}> Облик чудовища</label>
            </div>
          </div>
          <div style="margin-top:6px;"><label>Внешность и снаряжение:</label><textarea id="edMApp" rows="2">${m.appearance || ""}</textarea></div>
          <div style="margin-top:6px;"><label>Характер:</label><input type="text" id="edMPers" value="${m.personality || ""}"></div>
          <div style="display:flex; gap:6px; margin-top:8px;">
            <button class="send-btn" style="flex:1; padding:7px;" onclick="editorSaveMember('${m.id}')">Сохранить бойца</button>
            <button class="icon-btn" onclick="editorHealMember('${m.id}')">💚 Полное HP/MP</button>
            ${st.party.length > 1 ? `<button class="danger-btn" onclick="editorDeleteMember('${m.id}')">Удалить</button>` : ""}
          </div>
        </div>`;
    } else if (activeSubTab === "world") {
      const locs = st.worldMap?.locations || [];
      const cur = locs.find(l => l.id === st.partyLocationId) || locs[0];
      bodyHtml = `
        <div class="card-box">
          <strong style="color:var(--gold);">Паспорт локации: ${cur.name}</strong>
          <div class="grid-2" style="margin-top:6px;">
            <div><label>Название:</label><input type="text" id="edLName" value="${cur.name}"></div>
            <div><label>Статус:</label><input type="text" id="edLStatus" value="${cur.status || ""}"></div>
            <div><label>Мин. уровень:</label><input type="number" id="edLMin" min="1" max="100" value="${cur.minLv}"></div>
            <div><label>Макс. уровень:</label><input type="number" id="edLMax" min="1" max="100" value="${cur.maxLv}"></div>
          </div>
          <div style="margin-top:6px;"><label>Объекты внутри (через запятую):</label><input type="text" id="edLObjs" value="${(cur.objects || []).join(", ")}"></div>
          <button class="send-btn" style="width:100%; padding:7px; margin-top:8px;" onclick="editorSaveLocation('${cur.id}')">Сохранить паспорт локации</button>
        </div>`;
    } else if (activeSubTab === "areas") {
      const areas = st.worldMap?.areas || [];
      bodyHtml = areas.map(a => `
        <div class="card-box">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="color:var(--gold);">${a.name}</strong>
            <button class="danger-btn" style="padding:3px 7px;" onclick="editorDeleteArea('${a.id}')">✕</button>
          </div>
          <div style="font-size:11px; color:var(--text-muted);">Слой: ${a.layer} • Режим: ${a.mode} • Lv.${a.minLv}-${a.maxLv}</div>
          <div class="grid-2" style="margin-top:5px;">
            <div><label>Популяция:</label><input type="number" id="edAPop_${a.id}" value="${a.population}"></div>
            <div><label>Давление (0-100%):</label><input type="number" id="edAPress_${a.id}" min="0" max="100" value="${a.pressure}"></div>
          </div>
          <button class="icon-btn gold" style="margin-top:6px; width:100%;" onclick="editorSaveArea('${a.id}')">Применить к ареалу</button>
        </div>`).join("") || `<div class="card-box">Ареалов нет.</div>`;
    } else if (activeSubTab === "factions") {
      const facs = st.factions || [];
      bodyHtml = facs.map(f => {
        const rep = st.factionReputation?.[f.id] ?? 0;
        return `
          <div class="card-box">
            <div style="display:flex; justify-content:space-between;">
              <strong style="color:var(--gold);">${f.name}</strong>
              <span style="font-size:11px;">Репутация отряда: <b>${rep}</b></span>
            </div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">${f.laws}</div>
            <div style="display:flex; gap:5px; margin-top:6px;">
              <button class="icon-btn" onclick="editorShiftFacRep('${f.id}', -20)">-20</button>
              <button class="icon-btn" onclick="editorShiftFacRep('${f.id}', 20)">+20</button>
            </div>
          </div>`;
      }).join("");
    } else if (activeSubTab === "lore") {
      const lb = st.loreConfig?.lorebook || [];
      bodyHtml = `
        <div class="card-box">
          <strong style="color:var(--gold);">Добавить запись в Lorebook</strong>
          <div style="margin-top:5px;"><input type="text" id="edLbTitle" placeholder="Заголовок статьи..."></div>
          <div style="margin-top:5px;"><input type="text" id="edLbKeys" placeholder="Ключевые слова (через запятую)..."></div>
          <div style="margin-top:5px;"><textarea id="edLbText" rows="2" placeholder="Факт или правило мира..."></textarea></div>
          <button class="send-btn" style="width:100%; padding:7px; margin-top:6px;" onclick="editorAddLore()">+ Записать в Lorebook</button>
        </div>
        ${lb.map((e, idx) => `
          <div class="card-box">
            <div style="display:flex; justify-content:space-between;">
              <b>${e.title}</b>
              <button class="danger-btn" style="padding:2px 6px;" onclick="editorDelLore(${idx})">✕</button>
            </div>
            <div style="font-size:10px; color:var(--gold);">Ключи: ${e.keys}</div>
            <div style="font-size:11px; margin-top:3px;">${e.text}</div>
          </div>`).join("")}`;
    }

    pane.innerHTML = tabsHtml + bodyHtml;
  };

  window.editorSaveMember = function(id) {
    const st = window.state;
    const m = st.party.find(x => x.id === id);
    if (!m) return;
    window.pushUndo && window.pushUndo();
    m.name = document.getElementById("edMName").value.trim() || m.name;
    m.species = document.getElementById("edMSpecies").value.trim() || m.species;
    m.level = Math.max(1, Math.min(100, Number(document.getElementById("edMLv").value) || m.level));
    m.gold = Math.max(0, Number(document.getElementById("edMGold").value) || 0);
    m.onZeroHp = document.getElementById("edMZero").value;
    m.isMonster = document.getElementById("edMMonster").checked;
    m.appearance = document.getElementById("edMApp").value.trim();
    m.personality = document.getElementById("edMPers").value.trim();
    if (typeof window.calcMaxPools === "function") {
      const p = window.calcMaxPools(m);
      m.maxHp = p.maxHp; m.maxMp = p.maxMp;
      m.hp = Math.min(m.maxHp, m.hp); m.mp = Math.min(m.maxMp, m.mp);
    }
    window.saveGame && window.saveGame();
    window.renderAll && window.renderAll();
  };

  window.editorHealMember = function(id) {
    const m = window.state.party.find(x => x.id === id);
    if (!m) return;
    m.hp = m.maxHp; m.mp = m.maxMp; m.statusEffects = [];
    window.saveGame && window.saveGame();
    window.renderAll && window.renderAll();
  };

  window.editorAddNewMember = function() {
    const st = window.state;
    window.pushUndo && window.pushUndo();
    const nm = window.createPartyMember({
      name: "Спутник #" + (st.party.length + 1),
      species: "Человек", role: "Наёмник", level: window.getActiveLeader(st).level
    });
    st.party.push(nm);
    st.activeLeaderId = nm.id;
    window.saveGame && window.saveGame();
    window.renderAll && window.renderAll();
  };

  window.editorDeleteMember = function(id) {
    const st = window.state;
    if (st.party.length <= 1) return;
    window.pushUndo && window.pushUndo();
    st.party = st.party.filter(m => m.id !== id);
    window.ensurePartyState(st);
    window.saveGame && window.saveGame();
    window.renderAll && window.renderAll();
  };

  window.editorSaveLocation = function(locId) {
    const st = window.state;
    const loc = st.worldMap?.locations.find(l => l.id === locId);
    if (!loc) return;
    window.pushUndo && window.pushUndo();
    loc.name = document.getElementById("edLName").value.trim() || loc.name;
    loc.status = document.getElementById("edLStatus").value.trim();
    loc.minLv = Math.max(1, Number(document.getElementById("edLMin").value) || 1);
    loc.maxLv = Math.max(loc.minLv, Number(document.getElementById("edLMax").value) || loc.minLv);
    loc.objects = document.getElementById("edLObjs").value.split(",").map(s => s.trim()).filter(Boolean);
    window.saveGame && window.saveGame();
    window.renderAll && window.renderAll();
  };

  window.editorSaveArea = function(areaId) {
    const st = window.state;
    const a = st.worldMap?.areas.find(x => x.id === areaId);
    if (!a) return;
    window.pushUndo && window.pushUndo();
    a.population = Math.max(0, Number(document.getElementById(`edAPop_${areaId}`).value) || 0);
    a.pressure = Math.max(0, Math.min(100, Number(document.getElementById(`edAPress_${areaId}`).value) || 0));
    window.saveGame && window.saveGame();
    window.renderAll && window.renderAll();
  };

  window.editorDeleteArea = function(areaId) {
    const st = window.state;
    if (!st.worldMap) return;
    window.pushUndo && window.pushUndo();
    st.worldMap.areas = st.worldMap.areas.filter(x => x.id !== areaId);
    window.saveGame && window.saveGame();
    window.renderAll && window.renderAll();
  };

  window.editorShiftFacRep = function(facId, delta) {
    const st = window.state;
    window.ensureRelationsState(st);
    st.factionReputation[facId] = Math.max(-100, Math.min(100, (st.factionReputation[facId] || 0) + delta));
    window.saveGame && window.saveGame();
    window.renderAll && window.renderAll();
  };

  window.editorAddLore = function() {
    const st = window.state;
    const t = document.getElementById("edLbTitle").value;
    const k = document.getElementById("edLbKeys").value;
    const txt = document.getElementById("edLbText").value;
    window.addLorebookEntry(st, t, k, txt);
    window.saveGame && window.saveGame();
    window.renderEditorPane(st);
  };

  window.editorDelLore = function(idx) {
    const st = window.state;
    if (st.loreConfig?.lorebook) st.loreConfig.lorebook.splice(idx, 1);
    window.saveGame && window.saveGame();
    window.renderEditorPane(st);
  };
})();
