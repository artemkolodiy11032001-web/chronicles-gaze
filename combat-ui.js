// Визуальный интерфейс тактического автобатлера (ряды, скорости x1/x2/x4, мгновенный расчёт, итоги) «Хроники Взора 2.0»
(function() {
  let battleTimer = null;
  let battleSpeed = 1; // 1, 2, 4
  let isPaused = false;

  function stopBattleLoop() {
    if (battleTimer) {
      clearInterval(battleTimer);
      battleTimer = null;
    }
  }

  function startBattleLoop(st) {
    stopBattleLoop();
    const ses = st.activeBattle;
    if (!ses || ses.finished || isPaused) return;
    const intervalMs = Math.max(140, Math.round(680 / battleSpeed));
    battleTimer = setInterval(() => {
      if (!st.activeBattle || st.activeBattle.finished || isPaused) {
        stopBattleLoop();
        window.renderCombatPane(st);
        return;
      }
      window.stepBattleRound(st.activeBattle);
      if (st.activeBattle.finished) {
        stopBattleLoop();
        if (typeof window.finalizeBattleToWorld === "function") {
          window.finalizeBattleToWorld(st, st.activeBattle);
        }
        window.saveGame && window.saveGame();
        window.renderPartyBar && window.renderPartyBar(st);
      }
      window.renderCombatPane(st);
    }, intervalMs);
  }

  window.launchBattleUI = function(st, arenaData) {
    stopBattleLoop();
    isPaused = false;
    st.activeBattle = window.createBattleSession(st, arenaData);
    const tabBtn = document.querySelector('.tab[data-tab="combatView"]');
    if (tabBtn && typeof window.switchTab === "function") {
      window.switchTab("combatView", tabBtn);
    } else {
      window.renderCombatPane(st);
    }
    startBattleLoop(st);
  };

  window.setCombatSpeed = function(spd) {
    battleSpeed = spd;
    isPaused = false;
    startBattleLoop(window.state);
    window.renderCombatPane(window.state);
  };

  window.toggleCombatPause = function() {
    isPaused = !isPaused;
    if (isPaused) stopBattleLoop();
    else startBattleLoop(window.state);
    window.renderCombatPane(window.state);
  };

  window.runCombatInstant = function() {
    const st = window.state;
    if (!st.activeBattle || st.activeBattle.finished) return;
    stopBattleLoop();
    window.resolveBattleInstant(st.activeBattle);
    if (typeof window.finalizeBattleToWorld === "function") {
      window.finalizeBattleToWorld(st, st.activeBattle);
    }
    window.saveGame && window.saveGame();
    window.renderAll && window.renderAll();
  };

  window.runCombatRetreat = function() {
    const st = window.state;
    if (!st.activeBattle || st.activeBattle.finished) return;
    stopBattleLoop();
    window.retreatFromBattle(st.activeBattle);
    if (typeof window.finalizeBattleToWorld === "function") {
      window.finalizeBattleToWorld(st, st.activeBattle);
    }
    window.saveGame && window.saveGame();
    window.renderAll && window.renderAll();
  };

  window.closeBattleSummary = function() {
    const st = window.state;
    const ses = st.activeBattle;
    stopBattleLoop();
    if (ses && ses.summary && typeof window.onBattleClosedInStory === "function") {
      const sum = ses.summary;
      st.activeBattle = null;
      window.onBattleClosedInStory(st, sum);
    } else {
      st.activeBattle = null;
      const storyTab = document.querySelector('.tab[data-tab="storyView"]');
      if (storyTab && typeof window.switchTab === "function") {
        window.switchTab("storyView", storyTab);
      }
    }
  };

  function renderUnitCard(u) {
    const hpPct = Math.max(0, Math.min(100, Math.round((u.hp / Math.max(1, u.maxHp)) * 100)));
    const mpPct = Math.max(0, Math.min(100, Math.round((u.mp / Math.max(1, u.maxMp)) * 100)));
    const isDown = Boolean(u.outcome) || u.hp <= 0;
    const stIcons = Object.entries(u.statuses || {})
      .filter(([, v]) => v > 0)
      .map(([k, v]) => `${k}(${v})`)
      .join(" ");
    const rowBadge = u.row === "front" ? "🛡 Перед." : "🏹 Тыл";
    return `
      <div style="background:var(--bg); border:1px solid ${isDown ? "var(--accent-red)" : "var(--border)"}; opacity:${isDown ? "0.5" : "1"}; border-radius:8px; padding:6px 8px;">
        <div style="display:flex; justify-content:space-between; font-size:11px; font-weight:700;">
          <span>${u.name} <span style="color:var(--text-muted); font-weight:400;">Lv.${u.level}</span></span>
          <span style="font-size:10px; color:var(--gold);">${isDown ? u.outcome : rowBadge}</span>
        </div>
        <div style="font-size:10px; color:var(--text-muted); margin-top:2px;">HP ${u.hp}/${u.maxHp} • MP ${u.mp}/${u.maxMp}</div>
        <div style="display:flex; gap:3px; margin-top:3px;">
          <div style="flex:1; height:4px; background:#111; border-radius:2px; overflow:hidden;"><div style="width:${hpPct}%; height:100%; background:#27ae60;"></div></div>
          <div style="flex:1; height:4px; background:#111; border-radius:2px; overflow:hidden;"><div style="width:${mpPct}%; height:100%; background:#4a90e2;"></div></div>
        </div>
        ${stIcons ? `<div style="font-size:10px; color:#e67e22; margin-top:2px;">${stIcons}</div>` : ""}
      </div>`;
  }

  window.renderCombatPane = function(st) {
    const pane = document.getElementById("combatPane");
    if (!pane) return;
    const ses = st.activeBattle;

    if (!ses) {
      const roster = (window.getActiveRoster ? window.getActiveRoster(st) : st.party.filter(m => m.inRoster));
      const front = roster.filter(m => m.row === "front").map(m => `${m.name} (Lv.${m.level})`).join(", ") || "пусто";
      const back = roster.filter(m => m.row === "back").map(m => `${m.name} (Lv.${m.level})`).join(", ") || "пусто";
      pane.innerHTML = `
        <div class="card-box">
          <h3 style="color:var(--gold);">⚔ Тактическая подготовка отряда</h3>
          <p style="font-size:11px; color:var(--text-muted); margin-top:4px;">Бой идёт полностью автоматически по заранее настроенным Гамбитам и построению.</p>
          <div style="margin-top:8px; font-size:12px;">🛡 <b>Передовая:</b> ${front}</div>
          <div style="margin-top:4px; font-size:12px;">🏹 <b>Тыл:</b> ${back}</div>
          <div style="margin-top:10px; display:flex; gap:6px;">
            <button class="send-btn" style="padding:8px 12px;" onclick="triggerManualBattle()">⚔ Начать стычку в локации</button>
          </div>
        </div>`;
      return;
    }

    const allies = ses.units.filter(u => u.side === "ally");
    const enemies = ses.units.filter(u => u.side === "enemy");

    const ctrlBar = !ses.finished ? `
      <div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:6px;">
        <button class="icon-btn ${battleSpeed === 1 && !isPaused ? "gold" : ""}" onclick="setCombatSpeed(1)">x1</button>
        <button class="icon-btn ${battleSpeed === 2 && !isPaused ? "gold" : ""}" onclick="setCombatSpeed(2)">x2</button>
        <button class="icon-btn ${battleSpeed === 4 && !isPaused ? "gold" : ""}" onclick="setCombatSpeed(4)">x4</button>
        <button class="icon-btn ${isPaused ? "gold" : ""}" onclick="toggleCombatPause()">${isPaused ? "▶ Продолжить" : "⏸ Пауза"}</button>
        <button class="send-btn" style="padding:5px 10px;" onclick="runCombatInstant()">⚡ Мгновенный расчёт</button>
        ${ses.canRetreat ? `<button class="danger-btn" onclick="runCombatRetreat()">🏃 Отступить</button>` : ""}
      </div>` : "";

    const summaryBox = ses.finished && ses.summary ? `
      <div class="card-box" style="border-color:var(--gold);">
        <h3 style="color:var(--gold);">${ses.winner === "ally" ? "🏆 Победа отряда!" : ses.winner === "retreat" ? "🏃 Отряд отступил" : "💀 Поражение"}</h3>
        <div style="font-size:12px; margin-top:4px;">Опыт каждому бойцу: <b>+${ses.summary.xpEach} XP</b> • Добыча: <b>+${ses.summary.goldLoot} зол.</b></div>
        ${ses.summary.itemLoot.length > 0 ? `<div style="font-size:11px; color:#2ecc71; margin-top:3px;">Трофеи: ${ses.summary.itemLoot.join(", ")}</div>` : ""}
        ${ses.summary.fledEnemies > 0 ? `<div style="font-size:11px; color:#e67e22; margin-top:3px;">⚠ Сбежало врагов: ${ses.summary.fledEnemies} (вернулись в свой ареал и подняли тревогу!)</div>` : ""}
        ${ses.summary.capturedEnemies.length > 0 ? `<div style="font-size:11px; color:#8ec5ff; margin-top:3px;">⛓ Взяты в плен: ${ses.summary.capturedEnemies.join(", ")}</div>` : ""}
        <button class="send-btn" style="width:100%; padding:9px; margin-top:8px;" onclick="closeBattleSummary()">Продолжить сюжет →</button>
      </div>` : "";

    const recentLogs = ses.logs.slice(-14).map(l => `<div style="padding:2px 0; border-bottom:1px solid rgba(255,255,255,0.04);">${l}</div>`).join("");

    pane.innerHTML = `
      <div class="card-box">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong style="color:var(--gold);">${ses.title}</strong>
          <span style="font-size:11px; color:var(--text-muted);">Ход #${ses.turn}</span>
        </div>
        <div style="font-size:11px; color:var(--text-muted);">${ses.environment}</div>
        ${ctrlBar}
      </div>
      ${summaryBox}
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div class="card-box">
          <div style="font-weight:700; color:#2ecc71; margin-bottom:5px;">🛡 Отряд</div>
          <div style="display:flex; flex-direction:column; gap:5px;">${allies.map(renderUnitCard).join("")}</div>
        </div>
        <div class="card-box">
          <div style="font-weight:700; color:#e74c3c; margin-bottom:5px;">👹 Противники</div>
          <div style="display:flex; flex-direction:column; gap:5px;">${enemies.map(renderUnitCard).join("")}</div>
        </div>
      </div>
      <div class="card-box">
        <div style="font-weight:700; color:var(--gold); margin-bottom:4px;">📜 Хроника схватки</div>
        <div style="font-size:11px; line-height:1.4; max-height:180px; overflow-y:auto;">${recentLogs}</div>
      </div>
    `;
  };
})();
