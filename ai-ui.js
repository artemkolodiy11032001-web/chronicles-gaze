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

  function escAttr(str) {
    return String(str || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }

  function buildModelSelectHtml(st, prov, slot, idx) {
    const isPrim = slot === "primary";
    const cur = isPrim ? prov.primaryModel : prov.fallbackModel;
    const isManual = isPrim ? prov.manualPrimary : prov.manualFallback;
    const lbl = isPrim ? "Основная модель:" : "Резервная модель:";

    const opts = [...new Set([cur, ...(prov.models || [])].filter(Boolean))];
    const optsHtml = opts.map(m => {
      const score = typeof window.getLiteraryScore === "function" ? window.getLiteraryScore(st, prov.id, m) : 50;
      const star = score >= 75 ? "★ " : "";
      return `<option value="${escAttr(m)}" ${m === cur ? "selected" : ""}>${star}${escAttr(m)}</option>`;
    }).join("");

    return `
      <div class="ai-field-wrap">
        <div class="ai-field-head">
          <span>${lbl}</span>
          <button type="button" class="ai-edit-toggle" data-ai-act="manual" data-idx="${idx}" data-slot="${slot}">
            ${isManual ? "📋 Список" : "✎ Вручную"}
          </button>
        </div>
        ${isManual
          ? `<input type="text" class="ai-model-inp" data-idx="${idx}" data-slot="${slot}" autocomplete="off" value="${escAttr(cur)}" placeholder="Имя модели...">`
          : `<select class="ai-model-sel" data-idx="${idx}" data-slot="${slot}">${optsHtml}</select>`
        }
      </div>`;
  }

  async function handleTestProvider(st, prov) {
    const statusEl = document.getElementById(`aiStatus_${prov.id}`);
    const key = (prov.apiKey || "").trim();
    const model = (prov.primaryModel || (prov.models && prov.models[0]) || "").trim();
    if (!key) { alert("Вставь API-ключ для проверки."); return; }
    if (!model) { alert("Выбери модель."); return; }

    if (statusEl) statusEl.innerHTML = `<span class="ai-badge-warn">⚡ Проверка ${escAttr(model)}...</span>`;
    const t0 = performance.now();
    try {
      await window.callSingleAiModel(prov.id, key, model, 'Ответь строго JSON: {"ok":true}', "Тест", 50);
      const ms = Math.round(performance.now() - t0);
      if (window._aiPenalties) delete window._aiPenalties[`${prov.id}::${model}`];
      if (statusEl) statusEl.innerHTML = `<span class="ai-badge-ok">✓ ${escAttr(model)} ответила за ${ms} мс</span>`;
    } catch (e) {
      if (window._aiPenalties) {
        window._aiPenalties[`${prov.id}::${model}`] = { until: Date.now() + 300000, reason: e.message.slice(0, 50) };
      }
      if (typeof window.autoReplaceBrokenModel === "function") {
        window.autoReplaceBrokenModel(st, prov, model);
      }
      window.renderAiSettingsUI(st);
      const freshStatus = document.getElementById(`aiStatus_${prov.id}`);
      if (freshStatus) {
        freshStatus.innerHTML = `<span class="ai-badge-warn">✕ Сбой (${escAttr(model)}): ${escAttr(e.message)} — заменена</span>`;
      }
    }
  }

  window.renderAiSettingsUI = function(st) {
    injectAiUiStyles();
    const box = document.getElementById("aiProvidersContainer");
    if (!box) return;

    const providers = typeof window.ensureAiConfig === "function" ? window.ensureAiConfig(st) : [];
    box.innerHTML = "";

    // Верхняя панель: авто-приоритет по литературности и сброс оценок/штрафов
    const topBar = document.createElement("div");
    topBar.className = "ai-top-bar";
    const hasRatings = st.modelRatings && Object.keys(st.modelRatings).length > 0;
    const hasPenalties = window._aiPenalties && Object.keys(window._aiPenalties).length > 0;
    topBar.innerHTML = `
      <label class="ai-checkbox-lbl">
        <input type="checkbox" id="aiAutoLitChk" ${st.autoLiteraryRank ? "checked" : ""}>
        <span>🎭 Авто-приоритет по литературности</span>
      </label>
      <div style="display:flex; gap:4px; flex-wrap:wrap;">
        ${hasPenalties ? `<button type="button" class="ai-mini-btn" id="aiClearPenBtn">Сброс штрафов</button>` : ""}
        ${hasRatings ? `<button type="button" class="ai-mini-btn" id="aiClearRateBtn">Сброс оценок</button>` : ""}
      </div>
    `;
    box.appendChild(topBar);

    topBar.querySelector("#aiAutoLitChk").addEventListener("change", e => {
      st.autoLiteraryRank = e.target.checked;
      if (typeof window.saveGame === "function") window.saveGame();
    });
    const clrPen = topBar.querySelector("#aiClearPenBtn");
    if (clrPen) clrPen.onclick = () => { window._aiPenalties = {}; window.renderAiSettingsUI(st); };
    const clrRate = topBar.querySelector("#aiClearRateBtn");
    if (clrRate) clrRate.onclick = () => {
      st.modelRatings = {};
      if (typeof window.saveGame === "function") window.saveGame();
      window.renderAiSettingsUI(st);
    };

    providers.forEach((prov, idx) => {
      const card = document.createElement("div");
      card.className = `ai-provider-card ${prov.enabled ? "" : "disabled-card"}`;

      const pen1 = typeof window.getAiPenalty === "function" ? window.getAiPenalty(prov.id, prov.primaryModel) : null;
      let statusHtml = `<span class="ai-badge-ok">● Готов к работе</span>`;
      if (!prov.apiKey) statusHtml = `<span>Ключ не указан</span>`;
      else if (pen1) {
        const mins = Math.max(1, Math.ceil((pen1.until - Date.now()) / 60000));
        statusHtml = `<span class="ai-badge-warn">⏳ Штраф (${mins} мин.): ${escAttr(pen1.reason)}</span>`;
      }

      card.innerHTML = `
        <div class="ai-prov-head">
          <div class="ai-prov-title">
            <input type="checkbox" data-ai-act="enable" data-idx="${idx}" ${prov.enabled ? "checked" : ""}>
            <span>#${idx + 1} ${escAttr(prov.name)}</span>
          </div>
          <div class="ai-prov-actions">
            <button type="button" class="ai-mini-btn" data-ai-act="up" data-idx="${idx}" ${idx === 0 ? "disabled" : ""}>▲</button>
            <button type="button" class="ai-mini-btn" data-ai-act="down" data-idx="${idx}" ${idx === providers.length - 1 ? "disabled" : ""}>▼</button>
            <button type="button" class="ai-mini-btn gold" data-ai-act="fetch" data-id="${prov.id}">🔄 Модели</button>
            <button type="button" class="ai-mini-btn" data-ai-act="test" data-id="${prov.id}">⚡ Тест</button>
          </div>
        </div>
        <div>
          <input type="text" class="secret-field ai-key-inp" data-idx="${idx}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" value="${escAttr(prov.apiKey)}" placeholder="Вставь API-ключ...">
        </div>
        <div class="ai-row-2col">
          ${buildModelSelectHtml(st, prov, "primary", idx)}
          ${buildModelSelectHtml(st, prov, "fallback", idx)}
        </div>
        <div class="ai-status-line">
          <div id="aiStatus_${prov.id}">${statusHtml}</div>
          ${prov.id === "openrouter" ? `
            <label class="ai-checkbox-lbl">
              <input type="checkbox" data-ai-act="free" data-idx="${idx}" ${prov.onlyFree ? "checked" : ""}>
              <span>Только :free</span>
            </label>` : ""}
        </div>
      `;
      box.appendChild(card);
    });

    box.querySelectorAll(".ai-key-inp").forEach(inp => {
      inp.addEventListener("input", e => {
        const i = Number(e.target.dataset.idx);
        providers[i].apiKey = e.target.value.trim();
        if (typeof window.saveGame === "function") window.saveGame();
      });
    });

    box.querySelectorAll(".ai-model-sel, .ai-model-inp").forEach(el => {
      el.addEventListener(el.tagName === "SELECT" ? "change" : "input", e => {
        const i = Number(e.target.dataset.idx);
        if (e.target.dataset.slot === "primary") providers[i].primaryModel = e.target.value.trim();
        else providers[i].fallbackModel = e.target.value.trim();
        if (typeof window.saveGame === "function") window.saveGame();
      });
    });

    box.querySelectorAll("[data-ai-act]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const act = btn.dataset.aiAct;
        const i = Number(btn.dataset.idx);
        const id = btn.dataset.id;

        if (act === "enable") {
          providers[i].enabled = btn.checked;
          if (typeof window.saveGame === "function") window.saveGame();
          window.renderAiSettingsUI(st);
        } else if (act === "up" && i > 0) {
          [providers[i - 1], providers[i]] = [providers[i], providers[i - 1]];
          if (typeof window.saveGame === "function") window.saveGame();
          window.renderAiSettingsUI(st);
        } else if (act === "down" && i < providers.length - 1) {
          [providers[i + 1], providers[i]] = [providers[i], providers[i + 1]];
          if (typeof window.saveGame === "function") window.saveGame();
          window.renderAiSettingsUI(st);
        } else if (act === "manual") {
          if (btn.dataset.slot === "primary") providers[i].manualPrimary = !providers[i].manualPrimary;
          else providers[i].manualFallback = !providers[i].manualFallback;
          window.renderAiSettingsUI(st);
        } else if (act === "free") {
          providers[i].onlyFree = btn.checked;
          if (typeof window.saveGame === "function") window.saveGame();
          if (providers[i].apiKey && typeof window.fetchModelsForProvider === "function") {
            const stEl = document.getElementById(`aiStatus_${providers[i].id}`);
            if (stEl) stEl.innerHTML = `<span class="ai-badge-warn">⏳ Обновление...</span>`;
            try {
              const cnt = await window.fetchModelsForProvider(st, providers[i].id);
              window.renderAiSettingsUI(st);
              const fresh = document.getElementById(`aiStatus_${providers[i].id}`);
              if (fresh) fresh.innerHTML = `<span class="ai-badge-ok">✓ Загружено: ${cnt}</span>`;
            } catch (err) {
              if (stEl) stEl.innerHTML = `<span class="ai-badge-warn">✕ ${escAttr(err.message)}</span>`;
            }
          }
        } else if (act === "fetch") {
          const stEl = document.getElementById(`aiStatus_${id}`);
          if (stEl) stEl.innerHTML = `<span class="ai-badge-warn">⏳ Загрузка моделей...</span>`;
          try {
            const cnt = await window.fetchModelsForProvider(st, id);
            window.renderAiSettingsUI(st);
            const fresh = document.getElementById(`aiStatus_${id}`);
            if (fresh) fresh.innerHTML = `<span class="ai-badge-ok">✓ Загружено моделей: ${cnt}</span>`;
          } catch (err) {
            if (stEl) stEl.innerHTML = `<span class="ai-badge-warn">✕ ${escAttr(err.message)}</span>`;
          }
        } else if (act === "test") {
          const prov = providers.find(p => p.id === id);
          if (prov) await handleTestProvider(st, prov);
        }
      });
    });
  };
})();
