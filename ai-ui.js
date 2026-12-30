// Модуль интерфейса настроек провайдеров и моделей для «Хроники Взора»
(function() {
  function injectAiUiStyles() {
    if (document.getElementById("aiUiModuleStyles")) return;
    const style = document.createElement("style");
    style.id = "aiUiModuleStyles";
    style.textContent = `
      .ai-top-bar { display: flex; justify-content: space-between; align-items: center; gap: 8px; background: var(--bg); border: 1px solid var(--gold-dim); border-radius: 8px; padding: 8px 10px; font-size: calc(12px * var(--font-scale, 1)); }
      .ai-provider-card { background: var(--bg); border: 1px solid var(--border); border-radius: 9px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
      .ai-provider-card.disabled-card { opacity: 0.55; }
      .ai-prov-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; }
      .ai-prov-title { font-size: calc(13px * var(--font-scale, 1)); font-weight: 700; color: var(--gold); display: flex; align-items: center; gap: 6px; }
      .ai-prov-actions { display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
      .ai-mini-btn { background: var(--panel-light); border: 1px solid var(--border); color: var(--text); padding: 4px 8px; border-radius: 6px; font-size: calc(11px * var(--font-scale, 1)); cursor: pointer; }
      .ai-mini-btn:disabled { opacity: 0.35; cursor: default; }
      .ai-mini-btn.gold { border-color: var(--gold-dim); color: var(--gold); }
      .ai-row-2col { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
      @media (max-width: 440px) { .ai-row-2col { grid-template-columns: 1fr; } }
      .ai-field-wrap { display: flex; flex-direction: column; gap: 3px; }
      .ai-field-head { display: flex; justify-content: space-between; align-items: center; font-size: calc(11px * var(--font-scale, 1)); color: var(--text-muted); }
      .ai-edit-toggle { background: none; border: none; color: var(--accent-blue); font-size: calc(11px * var(--font-scale, 1)); cursor: pointer; padding: 0; }
      .ai-status-line { font-size: calc(11px * var(--font-scale, 1)); color: var(--text-muted); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px; }
      .ai-badge-ok { color: #2ecc71; }
      .ai-badge-warn { color: #e67e22; }
      .ai-checkbox-lbl { font-size: calc(11px * var(--font-scale, 1)); color: var(--text); display: flex; align-items: center; gap: 6px; cursor: pointer; }
    `;
    document.head.appendChild(style);
  }

  function createModelField(st, prov, slot) {
    const isPrim = slot === "primary";
    const cur = isPrim ? (prov.primaryModel || "") : (prov.fallbackModel || "");
    const isManual = isPrim ? Boolean(prov.manualPrimary) : Boolean(prov.manualFallback);

    const wrap = document.createElement("div");
    wrap.className = "ai-field-wrap";

    const head = document.createElement("div");
    head.className = "ai-field-head";

    const lbl = document.createElement("span");
    lbl.textContent = isPrim ? "Основная модель:" : "Резервная модель:";

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "ai-edit-toggle";
    toggleBtn.textContent = isManual ? "📋 Список" : "✎ Вручную";
    toggleBtn.addEventListener("click", () => {
      if (isPrim) prov.manualPrimary = !prov.manualPrimary;
      else prov.manualFallback = !prov.manualFallback;
      window.renderAiSettingsUI(st);
    });

    head.appendChild(lbl);
    head.appendChild(toggleBtn);
    wrap.appendChild(head);

    if (isManual) {
      const inp = document.createElement("input");
      inp.type = "text";
      inp.autocomplete = "off";
      inp.value = cur;
      inp.placeholder = "Имя модели...";
      inp.addEventListener("input", () => {
        if (isPrim) prov.primaryModel = inp.value.trim();
        else prov.fallbackModel = inp.value.trim();
        if (typeof window.saveGame === "function") window.saveGame();
      });
      wrap.appendChild(inp);
    } else {
      const sel = document.createElement("select");
      const rawList = Array.isArray(prov.models) ? prov.models : [];
      const opts = [...new Set([cur, ...rawList].filter(Boolean))];
      opts.forEach(m => {
        const opt = document.createElement("option");
        opt.value = m;
        const score = typeof window.getLiteraryScore === "function" ? window.getLiteraryScore(st, prov.id, m) : 50;
        opt.textContent = (score >= 75 ? "★ " : "") + m;
        if (m === cur) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener("change", () => {
        if (isPrim) prov.primaryModel = sel.value.trim();
        else prov.fallbackModel = sel.value.trim();
        if (typeof window.saveGame === "function") window.saveGame();
      });
      wrap.appendChild(sel);
    }

    return wrap;
  }

  async function handleTestProvider(st, prov) {
    const statusEl = document.getElementById("aiStatus_" + prov.id);
    const key = (prov.apiKey || "").trim();
    const model = (prov.primaryModel || (prov.models && prov.models[0]) || "").trim();
    if (!key) { alert("Вставь API-ключ для проверки."); return; }
    if (!model) { alert("Выбери модель."); return; }

    if (statusEl) {
      statusEl.className = "ai-badge-warn";
      statusEl.textContent = "⚡ Проверка " + model + "...";
    }
    const t0 = performance.now();
    try {
      await window.callSingleAiModel(prov.id, key, model, 'Ответь строго JSON: {"ok":true}', "Тест", 50);
      const ms = Math.round(performance.now() - t0);
      if (window._aiPenalties) delete window._aiPenalties[prov.id + "::" + model];
      if (statusEl) {
        statusEl.className = "ai-badge-ok";
        statusEl.textContent = "✓ " + model + " ответила за " + ms + " мс";
      }
    } catch (e) {
      if (window._aiPenalties) {
        window._aiPenalties[prov.id + "::" + model] = { until: Date.now() + 300000, reason: (e.message || "").slice(0, 50) };
      }
      if (typeof window.autoReplaceBrokenModel === "function") {
        window.autoReplaceBrokenModel(st, prov, model);
      }
      window.renderAiSettingsUI(st);
      const freshStatus = document.getElementById("aiStatus_" + prov.id);
      if (freshStatus) {
        freshStatus.className = "ai-badge-warn";
        freshStatus.textContent = "✕ Сбой (" + model + "): " + e.message + " — заменена";
      }
    }
  }

  window.renderAiSettingsUI = function(st) {
    injectAiUiStyles();
    const box = document.getElementById("aiProvidersContainer");
    if (!box) return;
    box.innerHTML = "";

    try {
      const providers = typeof window.ensureAiConfig === "function" ? window.ensureAiConfig(st) : [];
      if (!Array.isArray(providers) || providers.length === 0) {
        const errDiv = document.createElement("div");
        errDiv.className = "ai-badge-warn";
        errDiv.textContent = "Модуль ai.js не инициализировал список провайдеров.";
        box.appendChild(errDiv);
        return;
      }

      const topBar = document.createElement("div");
      topBar.className = "ai-top-bar";

      const autoLbl = document.createElement("label");
      autoLbl.className = "ai-checkbox-lbl";
      const autoChk = document.createElement("input");
      autoChk.type = "checkbox";
      autoChk.checked = Boolean(st.autoLiteraryRank);
      autoChk.addEventListener("change", () => {
        st.autoLiteraryRank = autoChk.checked;
        if (typeof window.saveGame === "function") window.saveGame();
      });
      const autoSpan = document.createElement("span");
      autoSpan.textContent = "🎭 Авто-приоритет по литературности";
      autoLbl.appendChild(autoChk);
      autoLbl.appendChild(autoSpan);
      topBar.appendChild(autoLbl);

      const topBtns = document.createElement("div");
      topBtns.style.cssText = "display:flex; gap:4px; flex-wrap:wrap;";

      if (window._aiPenalties && Object.keys(window._aiPenalties).length > 0) {
        const clrPen = document.createElement("button");
        clrPen.type = "button";
        clrPen.className = "ai-mini-btn";
        clrPen.textContent = "Сброс штрафов";
        clrPen.addEventListener("click", () => { window._aiPenalties = {}; window.renderAiSettingsUI(st); });
        topBtns.appendChild(clrPen);
      }

      if (st.modelRatings && Object.keys(st.modelRatings).length > 0) {
        const clrRate = document.createElement("button");
        clrRate.type = "button";
        clrRate.className = "ai-mini-btn";
        clrRate.textContent = "Сброс оценок";
        clrRate.addEventListener("click", () => {
          st.modelRatings = {};
          if (typeof window.saveGame === "function") window.saveGame();
          window.renderAiSettingsUI(st);
        });
        topBtns.appendChild(clrRate);
      }

      topBar.appendChild(topBtns);
      box.appendChild(topBar);

      providers.forEach((prov, idx) => {
        const card = document.createElement("div");
        card.className = "ai-provider-card" + (prov.enabled ? "" : " disabled-card");

        // Шапка карточки
        const head = document.createElement("div");
        head.className = "ai-prov-head";

        const titleWrap = document.createElement("div");
        titleWrap.className = "ai-prov-title";
        const enChk = document.createElement("input");
        enChk.type = "checkbox";
        enChk.checked = Boolean(prov.enabled);
        enChk.addEventListener("change", () => {
          prov.enabled = enChk.checked;
          if (typeof window.saveGame === "function") window.saveGame();
          window.renderAiSettingsUI(st);
        });
        const titleTxt = document.createElement("span");
        titleTxt.textContent = "#" + (idx + 1) + " " + prov.name;
        titleWrap.appendChild(enChk);
        titleWrap.appendChild(titleTxt);

        const actions = document.createElement("div");
        actions.className = "ai-prov-actions";

        const upBtn = document.createElement("button");
        upBtn.type = "button";
        upBtn.className = "ai-mini-btn";
        upBtn.textContent = "▲";
        upBtn.disabled = idx === 0;
        upBtn.addEventListener("click", () => {
          if (idx > 0) {
            [providers[idx - 1], providers[idx]] = [providers[idx], providers[idx - 1]];
            if (typeof window.saveGame === "function") window.saveGame();
            window.renderAiSettingsUI(st);
          }
        });

        const downBtn = document.createElement("button");
        downBtn.type = "button";
        downBtn.className = "ai-mini-btn";
        downBtn.textContent = "▼";
        downBtn.disabled = idx === providers.length - 1;
        downBtn.addEventListener("click", () => {
          if (idx < providers.length - 1) {
            [providers[idx + 1], providers[idx]] = [providers[idx], providers[idx + 1]];
            if (typeof window.saveGame === "function") window.saveGame();
            window.renderAiSettingsUI(st);
          }
        });

        const fetchBtn = document.createElement("button");
        fetchBtn.type = "button";
        fetchBtn.className = "ai-mini-btn gold";
        fetchBtn.textContent = "🔄 Модели";
        fetchBtn.addEventListener("click", async () => {
          const stEl = document.getElementById("aiStatus_" + prov.id);
          if (stEl) { stEl.className = "ai-badge-warn"; stEl.textContent = "⏳ Загрузка моделей..."; }
          try {
            const cnt = await window.fetchModelsForProvider(st, prov.id);
            window.renderAiSettingsUI(st);
            const fresh = document.getElementById("aiStatus_" + prov.id);
            if (fresh) { fresh.className = "ai-badge-ok"; fresh.textContent = "✓ Загружено моделей: " + cnt; }
          } catch (err) {
            if (stEl) { stEl.className = "ai-badge-warn"; stEl.textContent = "✕ " + err.message; }
          }
        });

        const testBtn = document.createElement("button");
        testBtn.type = "button";
        testBtn.className = "ai-mini-btn";
        testBtn.textContent = "⚡ Тест";
        testBtn.addEventListener("click", () => handleTestProvider(st, prov));

        actions.appendChild(upBtn);
        actions.appendChild(downBtn);
        actions.appendChild(fetchBtn);
        actions.appendChild(testBtn);

        head.appendChild(titleWrap);
        head.appendChild(actions);
        card.appendChild(head);

        // Поле API-ключа
        const keyInp = document.createElement("input");
        keyInp.type = "text";
        keyInp.className = "secret-field";
        keyInp.autocomplete = "off";
        keyInp.setAttribute("autocorrect", "off");
        keyInp.setAttribute("autocapitalize", "off");
        keyInp.spellcheck = false;
        keyInp.value = prov.apiKey || "";
        keyInp.placeholder = "Вставь API-ключ...";
        keyInp.addEventListener("input", () => {
          prov.apiKey = keyInp.value.trim();
          if (typeof window.saveGame === "function") window.saveGame();
        });
        card.appendChild(keyInp);

        // Выбор моделей
        const modelsGrid = document.createElement("div");
        modelsGrid.className = "ai-row-2col";
        modelsGrid.appendChild(createModelField(st, prov, "primary"));
        modelsGrid.appendChild(createModelField(st, prov, "fallback"));
        card.appendChild(modelsGrid);

        // Строка статуса
        const statusLine = document.createElement("div");
        statusLine.className = "ai-status-line";

        const statusTxt = document.createElement("div");
        statusTxt.id = "aiStatus_" + prov.id;
        const pen1 = typeof window.getAiPenalty === "function" ? window.getAiPenalty(prov.id, prov.primaryModel) : null;
        if (!prov.apiKey) {
          statusTxt.textContent = "Ключ не указан";
        } else if (pen1) {
          const mins = Math.max(1, Math.ceil((pen1.until - Date.now()) / 60000));
          statusTxt.className = "ai-badge-warn";
          statusTxt.textContent = "⏳ Штраф (" + mins + " мин.): " + pen1.reason;
        } else {
          statusTxt.className = "ai-badge-ok";
          statusTxt.textContent = "● Готов к работе";
        }
        statusLine.appendChild(statusTxt);

        if (prov.id === "openrouter") {
          const freeLbl = document.createElement("label");
          freeLbl.className = "ai-checkbox-lbl";
          const freeChk = document.createElement("input");
          freeChk.type = "checkbox";
          freeChk.checked = Boolean(prov.onlyFree);
          freeChk.addEventListener("change", async () => {
            prov.onlyFree = freeChk.checked;
            if (typeof window.saveGame === "function") window.saveGame();
            if (prov.apiKey && typeof window.fetchModelsForProvider === "function") {
              statusTxt.className = "ai-badge-warn";
              statusTxt.textContent = "⏳ Обновление...";
              try {
                const cnt = await window.fetchModelsForProvider(st, prov.id);
                window.renderAiSettingsUI(st);
                const fresh = document.getElementById("aiStatus_" + prov.id);
                if (fresh) { fresh.className = "ai-badge-ok"; fresh.textContent = "✓ Загружено: " + cnt; }
              } catch (err) {
                statusTxt.className = "ai-badge-warn";
                statusTxt.textContent = "✕ " + err.message;
              }
            }
          });
          const freeSpan = document.createElement("span");
          freeSpan.textContent = "Только :free";
          freeLbl.appendChild(freeChk);
          freeLbl.appendChild(freeSpan);
          statusLine.appendChild(freeLbl);
        }

        card.appendChild(statusLine);
        box.appendChild(card);
      });
    } catch (err) {
      const errBox = document.createElement("div");
      errBox.style.cssText = "color:#e74c3c; font-size:12px; padding:8px; border:1px solid #e74c3c; border-radius:8px;";
      errBox.textContent = "Ошибка отрисовки ИИ: " + (err && err.message ? err.message : String(err));
      box.appendChild(errBox);
    }
  };
})();
