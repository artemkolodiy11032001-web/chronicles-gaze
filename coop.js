// Модуль семейного кооператива (2-3 игрока) через Firebase Realtime Database для «Хроники Взора»
(function() {
  const FB_APP_URL = "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js";
  const FB_DB_URL = "https://www.gstatic.com/firebasejs/10.12.2/firebase-database-compat.js";

  const coop = {
    sdkLoaded: false,
    db: null,
    roomCode: "",
    isHost: false,
    playerId: "",
    playerName: "",
    firebaseUrl: "",
    players: {},
    roomRef: null,
    syncingFromCloud: false,
    processingQueueIds: {},
    lastPushedHash: ""
  };

  function getOrCreateDeviceId() {
    let id = localStorage.getItem("godsim_device_id");
    if (!id) {
      id = "god_" + Math.random().toString(36).slice(2, 8) + "_" + Date.now().toString(36);
      localStorage.setItem("godsim_device_id", id);
    }
    return id;
  }

  function loadCoopPrefs() {
    coop.playerId = getOrCreateDeviceId();
    coop.playerName = localStorage.getItem("godsim_player_name") || ("Бог-" + coop.playerId.slice(4, 8).toUpperCase());
    coop.firebaseUrl = localStorage.getItem("godsim_firebase_url") || "";
  }

  function saveCoopPrefs() {
    localStorage.setItem("godsim_player_name", coop.playerName);
    localStorage.setItem("godsim_firebase_url", coop.firebaseUrl);
  }

  function injectCoopStyles() {
    if (document.getElementById("coopModuleStyles")) return;
    const style = document.createElement("style");
    style.id = "coopModuleStyles";
    style.textContent = `
      .header-btns { display: flex; gap: 6px; align-items: center; }
      .coop-btn-active { border-color: var(--accent-green) !important; color: #2ecc71 !important; background: rgba(39, 174, 96, 0.16) !important; }
      .coop-badge { font-size: 10px; padding: 1px 5px; border-radius: 5px; background: rgba(74, 144, 226, 0.2); color: #8ec5ff; margin-left: 4px; }
      .coop-badge.mine { background: rgba(212, 175, 55, 0.22); color: var(--gold); }
      .coop-player-item { background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: 7px 10px; display: flex; justify-content: space-between; align-items: center; font-size: 12px; }
      .coop-code-box { background: var(--bg); border: 1px dashed var(--gold); border-radius: 10px; padding: 10px; text-align: center; }
      .coop-code-val { font-size: 22px; font-weight: 800; letter-spacing: 4px; color: var(--gold); margin-top: 2px; }
      .coop-lock-bar { background: rgba(192, 57, 43, 0.14); border-top: 1px solid var(--accent-red); padding: 6px 12px; font-size: 11px; color: #f5b7b1; display: flex; justify-content: space-between; align-items: center; gap: 8px; }
      .coop-claim-bar { background: rgba(212, 175, 55, 0.1); border-top: 1px solid var(--gold-dim); padding: 6px 12px; font-size: 11px; color: var(--gold); display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    `;
    document.head.appendChild(style);
  }

  function injectCoopUI() {
    injectCoopStyles();
    const header = document.querySelector("header");
    if (header && !document.getElementById("coopOpenBtn")) {
      const settingsBtn = header.querySelector("button");
      const wrap = document.createElement("div");
      wrap.className = "header-btns";

      const coopBtn = document.createElement("button");
      coopBtn.id = "coopOpenBtn";
      coopBtn.className = "icon-btn";
      coopBtn.textContent = "👥 Совместно";
      coopBtn.onclick = openCoopModal;

      wrap.appendChild(coopBtn);
      if (settingsBtn) {
        header.insertBefore(wrap, settingsBtn);
        wrap.appendChild(settingsBtn);
      } else {
        header.appendChild(wrap);
      }
    }

    if (!document.getElementById("coopModal")) {
      const modal = document.createElement("div");
      modal.id = "coopModal";
      modal.className = "modal";
      modal.innerHTML = `
        <div class="modal-content">
          <h3>👥 Семейный Пантеон (Кооператив)</h3>
          <div>
            <label>Твоё божественное имя:</label>
            <input type="text" id="coopNameInput" maxlength="20" placeholder="Например: Владыка Севера">
          </div>
          <div>
            <label>URL базы Firebase Realtime Database:</label>
            <input type="text" id="coopFbUrlInput" autocomplete="off" spellcheck="false" placeholder="https://имя-проекта-default-rtdb.firebaseio.com">
            <div style="font-size:10px; color:var(--text-muted); margin-top:3px;">Вставляется один раз и сохраняется на телефоне.</div>
          </div>

          <div id="coopLobbySection" style="display:flex; flex-direction:column; gap:10px;">
            <button type="button" class="send-btn" style="padding:10px;" id="coopCreateBtn">✨ Создать комнату (я Хост)</button>
            <div style="border-top:1px solid var(--border); padding-top:10px;">
              <label>Или войти по коду комнаты:</label>
              <div class="input-row">
                <input type="text" id="coopJoinCodeInput" maxlength="6" style="text-transform:uppercase; letter-spacing:2px; font-weight:bold;" placeholder="КОД (напр. A7K9)">
                <button type="button" class="icon-btn" style="border-color:var(--gold); color:var(--gold);" id="coopJoinBtn">Войти</button>
              </div>
            </div>
          </div>

          <div id="coopActiveSection" style="display:none; flex-direction:column; gap:10px;">
            <div class="coop-code-box">
              <div style="font-size:11px; color:var(--text-muted);">Код комнаты для других телефонов:</div>
              <div class="coop-code-val" id="coopActiveCodeText">----</div>
              <div style="font-size:11px; color:var(--text-muted); margin-top:4px;" id="coopRoleHint">Роль: Хост</div>
            </div>
            <div>
              <label>Божества в комнате (до 3 игроков):</label>
              <div id="coopPlayersList" style="display:flex; flex-direction:column; gap:5px;"></div>
            </div>
            <button type="button" class="danger-btn" id="coopLeaveBtn">Выйти из комнаты</button>
          </div>

          <div id="coopStatusMsg" style="font-size:11px; color:var(--text-muted);"></div>

          <div class="modal-actions" style="justify-content:flex-end;">
            <button type="button" class="icon-btn" onclick="document.getElementById('coopModal').classList.remove('open')">Закрыть</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      document.getElementById("coopCreateBtn").onclick = createCoopRoom;
      document.getElementById("coopJoinBtn").onclick = joinCoopRoom;
      document.getElementById("coopLeaveBtn").onclick = leaveCoopRoom;
      document.getElementById("coopNameInput").addEventListener("input", e => {
        coop.playerName = e.target.value.trim() || "Бог";
        saveCoopPrefs();
      });
      document.getElementById("coopFbUrlInput").addEventListener("input", e => {
        coop.firebaseUrl = e.target.value.trim();
        saveCoopPrefs();
      });
    }
  }

  function setCoopStatus(text, isError = false) {
    const el = document.getElementById("coopStatusMsg");
    if (!el) return;
    el.style.color = isError ? "#f5b7b1" : "var(--text-muted)";
    el.textContent = text;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error("Не удалось загрузить " + src));
      document.head.appendChild(s);
    });
  }

  async function ensureFirebaseConnected() {
    const rawUrl = (coop.firebaseUrl || "").trim().replace(/\/+$/, "");
    if (!rawUrl || !rawUrl.startsWith("https://")) {
      throw new Error("Укажи корректный URL базы Firebase (начинается с https://)");
    }
    if (!coop.sdkLoaded) {
      setCoopStatus("Подключение модуля Firebase...");
      await loadScript(FB_APP_URL);
      await loadScript(FB_DB_URL);
      coop.sdkLoaded = true;
    }
    if (!window.firebase.apps.length) {
      window.firebase.initializeApp({ databaseURL: rawUrl });
    } else if (window.firebase.app().options.databaseURL !== rawUrl) {
      await window.firebase.app().delete();
      window.firebase.initializeApp({ databaseURL: rawUrl });
    }
    coop.db = window.firebase.database();
    return coop.db;
  }

  function generateRoomCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let res = "";
    for (let i = 0; i < 4; i++) {
      res += chars[Math.floor(Math.random() * chars.length)];
    }
    return res;
  }

  function serializeWorldForCloud() {
    const st = window.state;
    return {
      year: st.year,
      day: st.day,
      hourOfDay: st.hourOfDay,
      eraName: st.eraName,
      willMode: st.willMode,
      heroes: st.heroes,
      locations: st.locations,
      routes: st.routes || [],
      continents: st.continents || [],
      factions: st.factions || null,
      updatedBy: coop.playerId,
      updatedAt: Date.now()
    };
  }

  async function pushWorldToCloud() {
    if (!coop.roomRef || coop.syncingFromCloud) return;
    const payload = serializeWorldForCloud();
    const hash = JSON.stringify({
      y: payload.year, d: payload.day, h: payload.hourOfDay,
      heroes: payload.heroes, locs: payload.locations
    });
    if (hash === coop.lastPushedHash) return;
    coop.lastPushedHash = hash;
    try {
      await coop.roomRef.child("world").set(payload);
    } catch (e) {
      console.warn("Coop push error:", e);
    }
  }

  function applyCloudWorldToLocal(cloudWorld) {
    if (!cloudWorld || !cloudWorld.heroes) return;
    const st = window.state;
    coop.syncingFromCloud = true;
    try {
      st.year = cloudWorld.year ?? st.year;
      st.day = cloudWorld.day ?? st.day;
      st.hourOfDay = cloudWorld.hourOfDay ?? st.hourOfDay;
      st.eraName = cloudWorld.eraName ?? st.eraName;
      if (cloudWorld.willMode) st.willMode = cloudWorld.willMode;
      st.heroes = cloudWorld.heroes;
      st.locations = cloudWorld.locations || st.locations;
      st.routes = cloudWorld.routes || [];
      st.continents = cloudWorld.continents || [];
      st.factions = cloudWorld.factions || null;

      if (!st.heroes.some(h => h.id === st.activeHeroId) && st.heroes.length > 0) {
        st.activeHeroId = st.heroes[0].id;
      }
      coop.lastPushedHash = JSON.stringify({
        y: st.year, d: st.day, h: st.hourOfDay,
        heroes: st.heroes, locs: st.locations
      });
      if (typeof window.saveGame === "function") window.saveGame();
      if (typeof window.renderAll === "function") window.renderAll();
    } finally {
      coop.syncingFromCloud = false;
    }
  }

  async function processHostActionQueue(queueSnapVal) {
    if (!coop.isHost || !queueSnapVal || !coop.roomRef) return;
    const entries = Object.entries(queueSnapVal);
    for (const [reqId, req] of entries) {
      if (!req || coop.processingQueueIds[reqId]) continue;
      coop.processingQueueIds[reqId] = true;

      try {
        await coop.roomRef.child("actionQueue").child(reqId).remove();
        const st = window.state;
        const hero = st.heroes.find(h => h.id === req.heroId);
        if (!hero || hero.minutesSpentInTurn >= 360) continue;

        const prevActive = st.activeHeroId;
        const prevMode = st.actionMode;
        st.activeHeroId = hero.id;
        st.actionMode = req.mode || "dialog";

        const clk = typeof window.formatHeroClock === "function" ? window.formatHeroClock(hero) : "";
        const senderLabel = req.playerName || "Союзный Бог";
        if (req.mode === "dialog") {
          hero.logs.push({ type: "god", time: clk, text: `${senderLabel} (в разум): «${req.text}»` });
        } else if (req.mode === "whisper") {
          hero.logs.push({ type: "god", time: clk, text: `[Внушение • ${senderLabel}]: ${req.text}` });
        }

        const hasAi = typeof window.hasAnyActiveAiKey === "function" && window.hasAnyActiveAiKey(st);
        if (hasAi && typeof window.generateOnlineTurn === "function") {
          await window.generateOnlineTurn(hero, req.text, req.mode);
        } else if (typeof window.generateOfflineTurn === "function") {
          window.generateOfflineTurn(hero, req.text, req.mode);
        }

        st.activeHeroId = prevActive;
        st.actionMode = prevMode;
        if (typeof window.saveGame === "function") window.saveGame();
        if (typeof window.renderAll === "function") window.renderAll();
        await pushWorldToCloud();
      } catch (e) {
        console.warn("Queue processing error:", e);
      } finally {
        delete coop.processingQueueIds[reqId];
      }
    }
  }

  function subscribeToRoom(code) {
    coop.roomCode = code;
    coop.roomRef = coop.db.ref("rooms/" + code);

    const playerRef = coop.roomRef.child("players/" + coop.playerId);
    playerRef.set({
      name: coop.playerName,
      isHost: coop.isHost,
      joinedAt: Date.now()
    });
    playerRef.onDisconnect().remove();

    coop.roomRef.child("players").on("value", snap => {
      coop.players = snap.val() || {};
      updateCoopUIState();
    });

    coop.roomRef.child("world").on("value", snap => {
      const val = snap.val();
      if (!val) return;
      if (val.updatedBy === coop.playerId) return;
      applyCloudWorldToLocal(val);
    });

    if (coop.isHost) {
      coop.roomRef.child("actionQueue").on("value", snap => {
        processHostActionQueue(snap.val());
      });
    }

    updateCoopUIState();
    if (typeof window.renderAll === "function") window.renderAll();
  }

  async function createCoopRoom() {
    try {
      const db = await ensureFirebaseConnected();
      const code = generateRoomCode();
      coop.isHost = true;

      // Привязываем текущего активного героя за Хостом
      const st = window.state;
      const activeH = st.heroes.find(h => h.id === st.activeHeroId) || st.heroes[0];
      if (activeH && !activeH.ownerId) {
        activeH.ownerId = coop.playerId;
        activeH.ownerName = coop.playerName;
      }

      await db.ref("rooms/" + code).set({
        createdAt: Date.now(),
        hostId: coop.playerId,
        world: serializeWorldForCloud()
      });

      subscribeToRoom(code);
      setCoopStatus(`Комната ${code} создана! Передай код другим игрокам.`);
    } catch (e) {
      setCoopStatus("Ошибка: " + e.message, true);
    }
  }

  async function joinCoopRoom() {
    try {
      const codeInput = document.getElementById("coopJoinCodeInput");
      const code = (codeInput ? codeInput.value : "").trim().toUpperCase();
      if (code.length < 4) {
        setCoopStatus("Введи 4-значный код комнаты.", true);
        return;
      }
      const db = await ensureFirebaseConnected();
      setCoopStatus("Поиск комнаты " + code + "...");
      const snap = await db.ref("rooms/" + code).once("value");
      if (!snap.exists()) {
        setCoopStatus("Комната " + code + " не найдена.", true);
        return;
      }
      const roomData = snap.val();
      const currentPlayers = roomData.players || {};
      if (Object.keys(currentPlayers).length >= 3 && !currentPlayers[coop.playerId]) {
        setCoopStatus("В комнате уже максимум игроков (3).", true);
        return;
      }

      coop.isHost = (roomData.hostId === coop.playerId);
      if (roomData.world) {
        applyCloudWorldToLocal(roomData.world);
      }
      subscribeToRoom(code);
      setCoopStatus(`Подключено к комнате ${code}!`);
    } catch (e) {
      setCoopStatus("Ошибка входа: " + e.message, true);
    }
  }

  async function leaveCoopRoom() {
    if (coop.roomRef) {
      try {
        await coop.roomRef.child("players/" + coop.playerId).remove();
        coop.roomRef.child("players").off();
        coop.roomRef.child("world").off();
        coop.roomRef.child("actionQueue").off();
      } catch (e) {}
    }
    coop.roomRef = null;
    coop.roomCode = "";
    coop.isHost = false;
    coop.players = {};
    updateCoopUIState();
    setCoopStatus("Ты вышел из комнаты. Игра вернулась в одиночный режим.");
    if (typeof window.renderAll === "function") window.renderAll();
  }

  function openCoopModal() {
    injectCoopUI();
    document.getElementById("coopNameInput").value = coop.playerName;
    document.getElementById("coopFbUrlInput").value = coop.firebaseUrl;
    updateCoopUIState();
    document.getElementById("coopModal").classList.add("open");
  }

  function updateCoopUIState() {
    const btn = document.getElementById("coopOpenBtn");
    const lobby = document.getElementById("coopLobbySection");
    const active = document.getElementById("coopActiveSection");
    const count = Object.keys(coop.players || {}).length;

    if (coop.roomCode) {
      if (btn) {
        btn.textContent = `👥 ${coop.roomCode} (${Math.max(1, count)})`;
        btn.classList.add("coop-btn-active");
      }
      if (lobby) lobby.style.display = "none";
      if (active) active.style.display = "flex";
      document.getElementById("coopActiveCodeText").textContent = coop.roomCode;
      document.getElementById("coopRoleHint").textContent = coop.isHost
        ? "Твоя роль: 👑 Хост (управление временем и ИИ для гостей)"
        : "Твоя роль: 👁 Со-божество (выбери свободную нить или NPC)";

      const listEl = document.getElementById("coopPlayersList");
      if (listEl) {
        listEl.innerHTML = "";
        Object.entries(coop.players).forEach(([pid, p]) => {
          const row = document.createElement("div");
          row.className = "coop-player-item";
          row.innerHTML = `
            <span>${p.isHost ? "👑 " : "✨ "}<strong>${p.name}</strong>${pid === coop.playerId ? " (Ты)" : ""}</span>
            <span style="color:var(--text-muted); font-size:11px;">${p.isHost ? "Хост" : "Игрок"}</span>
          `;
          listEl.appendChild(row);
        });
      }
    } else {
      if (btn) {
        btn.textContent = "👥 Совместно";
        btn.classList.remove("coop-btn-active");
      }
      if (lobby) lobby.style.display = "flex";
      if (active) active.style.display = "none";
    }
  }

  function claimHeroThread(heroId) {
    const st = window.state;
    const h = st.heroes.find(x => x.id === heroId);
    if (!h) return;
    if (h.ownerId && h.ownerId !== coop.playerId) return;
    h.ownerId = coop.playerId;
    h.ownerName = coop.playerName;
    if (typeof window.saveGame === "function") window.saveGame();
    if (typeof window.renderAll === "function") window.renderAll();
    pushWorldToCloud();
  }

  function releaseHeroThread(heroId) {
    const st = window.state;
    const h = st.heroes.find(x => x.id === heroId);
    if (!h || h.ownerId !== coop.playerId) return;
    h.ownerId = null;
    h.ownerName = null;
    if (typeof window.saveGame === "function") window.saveGame();
    if (typeof window.renderAll === "function") window.renderAll();
    pushWorldToCloud();
  }

  function applyCoopUIOverlays() {
    if (!coop.roomCode) {
      const oldBar = document.getElementById("coopThreadOwnershipBar");
      if (oldBar) oldBar.remove();
      return;
    }

    const st = window.state;
    const hero = st.heroes.find(h => h.id === st.activeHeroId) || st.heroes[0];

    // Блокировка кнопок времени для Гостей (только Хост двигает время)
    const turnBtn = document.querySelector(".turn-btn");
    const skipBtn = document.querySelector(".skip-btn");
    const undoBtn = document.getElementById("undoBtn");

    if (!coop.isHost) {
      if (turnBtn) {
        turnBtn.disabled = true;
        turnBtn.textContent = "⏳ Ход завершает Хост";
      }
      if (skipBtn) skipBtn.disabled = true;
      if (undoBtn) undoBtn.disabled = true;
    } else {
      if (turnBtn) {
        turnBtn.disabled = false;
        turnBtn.textContent = "Завершить ход (+6 ч.)";
      }
      if (skipBtn) skipBtn.disabled = false;
    }

    // Пометки владельцев на карточках героев в верхней панели
    const cards = document.querySelectorAll("#threadsBar .thread-card");
    cards.forEach((card, idx) => {
      const h = st.heroes[idx];
      if (!h) return;
      const nameEl = card.querySelector(".thread-name");
      if (!nameEl) return;
      const oldBadge = nameEl.querySelector(".coop-badge");
      if (oldBadge) oldBadge.remove();

      if (h.ownerId) {
        const badge = document.createElement("span");
        const isMine = h.ownerId === coop.playerId;
        badge.className = `coop-badge ${isMine ? "mine" : ""}`;
        badge.textContent = isMine ? "Твоя" : (h.ownerName || "Занята");
        nameEl.appendChild(badge);
      }
    });

    // Плашка контроля над текущим героем
    const controls = document.querySelector("#storyView .controls");
    if (!controls || !hero) return;

    let bar = document.getElementById("coopThreadOwnershipBar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "coopThreadOwnershipBar";
      controls.parentNode.insertBefore(bar, controls);
    }

    const inp = document.getElementById("playerInput");
    const sendBtn = document.getElementById("sendBtn");

    if (hero.ownerId && hero.ownerId !== coop.playerId) {
      bar.className = "coop-lock-bar";
      bar.innerHTML = `<span>🔒 Нитью управляет <strong>${hero.ownerName || "другой игрок"}</strong> (режим наблюдения)</span>`;
      if (inp) {
        inp.disabled = true;
        inp.placeholder = "Этот герой занят другим богом. Выбери свободную нить или NPC.";
      }
      if (sendBtn) sendBtn.disabled = true;
    } else if (!hero.ownerId) {
      bar.className = "coop-claim-bar";
      bar.innerHTML = `
        <span>✨ Нить свободна</span>
        <button type="button" class="icon-btn" style="padding:3px 8px; font-size:11px; border-color:var(--gold); color:var(--gold);" id="claimHeroBtn">Занять нить</button>
      `;
      bar.querySelector("#claimHeroBtn").onclick = () => claimHeroThread(hero.id);
    } else {
      bar.className = "coop-claim-bar";
      bar.innerHTML = `
        <span>👑 Твоя нить (${coop.playerName})</span>
        <button type="button" class="icon-btn" style="padding:3px 8px; font-size:11px;" id="releaseHeroBtn">Освободить</button>
      `;
      bar.querySelector("#releaseHeroBtn").onclick = () => releaseHeroThread(hero.id);
    }
  }

  function wrapGlobalFunctions() {
    if (window._coopWrapped) return;
    window._coopWrapped = true;

    const origRenderAll = window.renderAll;
    window.renderAll = function() {
      if (typeof origRenderAll === "function") origRenderAll.apply(this, arguments);
      applyCoopUIOverlays();
    };

    const origSaveGame = window.saveGame;
    window.saveGame = function() {
      if (typeof origSaveGame === "function") origSaveGame.apply(this, arguments);
      if (coop.roomCode && !coop.syncingFromCloud) {
        pushWorldToCloud();
      }
    };

    const origBindNewThread = window.bindNewThread;
    window.bindNewThread = function(npcIdx) {
      if (typeof origBindNewThread === "function") origBindNewThread.apply(this, arguments);
      if (coop.roomCode) {
        const st = window.state;
        const created = st.heroes[st.heroes.length - 1];
        if (created) {
          created.ownerId = coop.playerId;
          created.ownerName = coop.playerName;
        }
        pushWorldToCloud();
      }
    };

    const origHandlePlayerAction = window.handlePlayerAction;
    window.handlePlayerAction = async function() {
      const st = window.state;
      const hero = st.heroes.find(h => h.id === st.activeHeroId) || st.heroes[0];
      if (!hero || hero.minutesSpentInTurn >= 360) return;

      if (coop.roomCode) {
        if (hero.ownerId && hero.ownerId !== coop.playerId) return;
        if (!hero.ownerId) {
          hero.ownerId = coop.playerId;
          hero.ownerName = coop.playerName;
        }

        const hasLocalAi = typeof window.hasAnyActiveAiKey === "function" && window.hasAnyActiveAiKey(st);
        // Если это Гость и у него нет своего API-ключа — делегируем генерацию Хосту через очередь
        if (!coop.isHost && !hasLocalAi && coop.roomRef) {
          const inputEl = document.getElementById("playerInput");
          const text = inputEl.value.trim();
          if (!text && st.actionMode !== "observe") return;
          inputEl.value = "";

          const sendBtn = document.getElementById("sendBtn");
          if (sendBtn) {
            sendBtn.textContent = "⏳ Хост...";
            sendBtn.disabled = true;
          }

          await coop.roomRef.child("actionQueue").push({
            heroId: hero.id,
            playerId: coop.playerId,
            playerName: coop.playerName,
            mode: st.actionMode,
            text,
            createdAt: Date.now()
          });

          setTimeout(() => {
            if (sendBtn) {
              sendBtn.textContent = "Послать";
              sendBtn.disabled = false;
            }
          }, 1200);
          return;
        }
      }

      if (typeof origHandlePlayerAction === "function") {
        await origHandlePlayerAction.apply(this, arguments);
      }
    };
  }

  function initCoopModule() {
    loadCoopPrefs();
    injectCoopUI();
    wrapGlobalFunctions();
    applyCoopUIOverlays();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCoopModule);
  } else {
    initCoopModule();
  }
})();
