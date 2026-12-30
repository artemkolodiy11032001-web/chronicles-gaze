// Интерфейс настроек ИИ для «Хроники Взора» (самодостаточный рендер)
(function() {
  function injectAiUiStyles() {
    if (document.getElementById("aiUiStyles")) return;
    const style = document.createElement("style");
    style.id = "aiUiStyles";
    style.textContent = `
      .ai-auto-bar { display: flex; justify-content: space-between; align-items: center; background: var(--bg); border: 1px solid var(--gold-dim); border-radius: 8px; padding: 8px 10px; font-size: calc(12px * var(--font-scale, 1)); }
      .ai-auto-bar label { display: flex; align-items: center; gap: 6px; margin: 0; color: var(--gold); font-weight: 600; cursor: pointer; }
      .ai-card { background: var(--bg); border: 1px solid var(--border); border-radius: 9px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
      .ai-card.off { opacity: 0.55; }
      .ai-head { display: flex; justify-content: space-between; align-items: center; gap: 4px; flex-wrap: wrap; }
      .ai-title { font-size: calc(13px * var(--font-scale, 1)); font-weight: 700; color: var(--gold); display: flex; align-items: center; gap: 6px; }
      .ai-btns { display: flex; gap: 4px; }
      .ai-btn { background: var(--panel-light); border: 1px solid var(--border); color: var(--text); padding: 4px 7px; border-radius: 6px; font-size: calc(11px * var(--font-scale, 1)); cursor: pointer; }
      .ai-btn:disabled { opacity: 0.35; cursor: default; }
      .ai-btn.gold { border-color: var(--gold-dim); color: var(--gold); }
      .ai-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
      @media (max-width: 440px) { .ai-grid { grid-template-columns: 1fr; } }
      .ai-slot { display: flex; flex-direction: column; gap: 3px; }
      .ai-slot-top { display: flex; justify-content: space-between; font-size: calc(11px * var(--font-scale, 1)); color: var(--text-muted); }
      .ai-link { background: none; border: none; color: var(--accent-blue); font-size: calc(11px * var(--font-scale, 1)); cursor: pointer; padding: 0; }
      .ai-foot { display: flex; justify-content: space-between; align-items: center; font-size: calc(11px * var(--font-scale, 1)); color: var(--text-muted); flex-wrap: wrap; gap: 4px; }
      .ai-ok { color: #2ecc71; }
      .ai-warn { color: #e67e22; }
    `;
    document.head.appendChild(style);
  }

  function ensureProvidersContainer() {
    let container = document.getElementById("aiProvidersContainer");
    if (container) return container;

    const modalContent = document.querySelector("#settingsModal .modal-content");
    if (!modalContent) return null;

    container = document.createElement("div");
    container.id = "aiProvidersContainer";
    container.style.cssText = "display:flex; flex-direction:column; gap:8px;";

    const loreContainer = document.getElementById("loreSettingsContainer");
    if (loreContainer && loreContainer.parentNode === modalContent) {
      modalContent.insertBefore(container, loreContainer);
    } else {
      const headings = Array.from(modalContent.querySelectorAll("h4"));
      const aiH4 = headings.find(h => (h.textContent || "").includes("Приоритет ИИ"));
      if (aiH4 && aiH4.nextElementSibling) {
        aiH4.nextElementSibling.insertAdjacentElement("afterend", container);
      } else if (aiH4) {
        aiH4.insertAdjacentElement("afterend", container);
      } else {
        modalContent.appendChild(container);
      }
    }
    return container;
  }

  function makeModelField(st, providers, prov, idx, slot) {
    const isPrim = slot === "primary";
    const val = isPrim ? prov.primaryModel : prov.fallbackModel;
    const isMan = isPrim ? prov.manualPrimary : prov.manualFallback;

    const wrap = document.createElement("div");
    wrap.className = "ai-slot";

    const top = document.createElement("div");
    top.className = "ai-slot-top";

    const lbl = document.createElement("span");
    lbl.textContent = isPrim ? "Основная модель:" : "Резервная модель:";

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "ai-link";
    toggleBtn.textContent = isMan ? "📋 Список" : "✎ Вручную";
    toggleBtn.onclick = () => {
      if (isPrim) providers[idx].manualPrimary = !providers[idx].manualPrimary;
      else providers[idx].manualFallback = !providers[idx].manualFallback;
      window.renderAiSettingsUI(st);
    };

    top.appendChild(lbl);
    top.appendChild(toggleBtn);
    wrap.appendChild(top);

    if (isMan) {
      const inp = document.createElement("input");
      inp.type = "text";
      inp.autocomplete = "off";
      inp.value = val || "";
      inp.placeholder = "Имя модели...";
      inp.oninput = () => {
        if (isPrim) providers[idx].primaryModel = inp.value.trim();
        else providers[idx].fallbackModel = inp.value.trim();
      };
      wrap.appendChild(inp);
    } else {
      const sel = document.createElement("select");
      const list = [...new Set([val, ...(prov.models || [])].filter(Boolean))];
      list.forEach(m => {
        const opt = document.createElement("option");
        opt.value = m;
        const score = typeof window.getLiteraryScore === "function" ? window.getLiteraryScore(st, prov.id, m) : 50;
        opt.textContent = (score >= 80 ? "★ " : "") + m;
        if (m === val) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.onchange = () => {
        if (isPrim) providers[idx].primaryModel = sel.value;
        else providers[idx].fallbackModel = sel.value;
      };
      wrap.appendChild(sel);
    }

    return wrap;
  }

  window.renderAiSettingsUI = function(st) {
    injectAiUiStyles();
    const container = ensureProvidersContainer();
    if (!container) return;

    container.innerHTML = "";
    try {
      const providers = typeof window.ensureAiConfig === "function" ? window.ensureAiConfig(st) : [];

      const autoBar = document.createElement("div");
      autoBar.className = "ai-auto-bar";

      const autoLbl = document.createElement("label");
      const autoChk = document.createElement("input");
      autoChk.type = "checkbox";
      autoChk.checked = Boolean(st.aiAutoLiterary);
      autoChk.onchange = () => { st.aiAutoLiterary = autoChk.checked; };
      const autoSpan = document.createElement("span");
      autoSpan.textContent = "🎭 Авто-приоритет по литературности";
      autoLbl.appendChild(autoChk);
      autoLbl.appendChild(autoSpan);
      autoBar.appendChild(autoLbl);

      if (st.modelRatings && Object.keys(st.modelRatings).length > 0) {
        const resetBtn = document.createElement("button");
        resetBtn.type = "button";
        resetBtn.className = "ai-btn";
        resetBtn.textContent = "Сброс оценок";
        resetBtn.onclick = () => {
          st.modelRatings = {};
          if (typeof window.saveGame === "function") window.saveGame();
          window.renderAiSettingsUI(st);
        };
        autoBar.appendChild(resetBtn);
      }
      container.appendChild(autoBar);

      providers.forEach((prov, idx) => {
        const card = document.createElement("div");
        card.className = "ai-card" + (prov.enabled ? "" : " off");

        const head = document.createElement("div");
        head.className = "ai-head";

        const titleWrap = document.createElement("div");
        titleWrap.className = "ai-title";
        const enChk = document.createElement("input");
        enChk.type = "checkbox";
        enChk.checked = Boolean(prov.enabled);
        enChk.onchange = () => {
          providers[idx].enabled = enChk.checked;
          window.renderAiSettingsUI(st);
        };
        const titleTxt = document.createElement("span");
        titleTxt.textContent = `#${idx + 1} ${prov.name}`;
        titleWrap.appendChild(enChk);
        titleWrap.appendChild(titleTxt);

        const btns = document.createElement("div");
        btns.className = "ai-btns";

        const upBtn = document.createElement("button");
        upBtn.type = "button";
        upBtn.className = "ai-btn";
        upBtn.textContent = "▲";
        upBtn.disabled = idx === 0;
        upBtn.onclick = () => {
          [providers[idx - 1], providers[idx]] = [providers[idx], providers[idx - 1]];
          window.renderAiSettingsUI(st);
        };

        const downBtn = document.createElement("button");
        downBtn.type = "button";
        downBtn.className = "ai-btn";
        downBtn.textContent = "▼";
        downBtn.disabled = idx === providers.length - 1;
        downBtn.onclick = () => {
          [providers[idx + 1], providers[idx]] = [providers[idx], providers[idx + 1]];
          window.renderAiSettingsUI(st);
        };

        const fetchBtn = document.createElement("button");
        fetchBtn.type = "button";
        fetchBtn.className = "ai-btn gold";
        fetchBtn.textContent = "🔄 Модели";
        fetchBtn.onclick = async () => {
          const stEl = document.getElementById(`aiSt_${prov.id}`);
          if (stEl) stEl.innerHTML = `<span class="ai-warn">⏳ Загрузка моделей...</span>`;
          try {
            const cnt = await window.fetchModelsForProvider(st, prov.id);
            window.renderAiSettingsUI(st);
            const afterEl = document.getElementById(`aiSt_${prov.id}`);
            if (afterEl) afterEl.innerHTML = `<span class="ai-ok">✓ Загружено: ${cnt}</span>`;
          } catch (e) {
            if (stEl) stEl.innerHTML = `<span class="ai-warn">✕ ${e.message}</span>`;
          }
        };

        const testBtn = document.createElement("button");
        testBtn.type = "button";
        testBtn.className = "ai-btn";
        testBtn.textContent = "⚡ Тест";
        testBtn.onclick = async () => {
          const stEl = document.getElementById(`aiSt_${prov.id}`);
          const m = prov.primaryModel;
          if (!prov.apiKey || !m) { alert("Укажи ключ и модель."); return; }
          if (stEl) stEl.innerHTML = `<span class="ai-warn">⚡ Тест ${m}...</span>`;
          const t0 = performance.now();
          try {
            await window.callSingleAiModel(prov.id, prov.apiKey, m, 'Ответь JSON: {"ok":true}', "Тест", 50);
            const ms = Math.round(performance.now() - t0);
            if (stEl) stEl.innerHTML = `<span class="ai-ok">✓ ${m} (${ms} мс)</span>`;
          } catch (e) {
            const rep = typeof window.autoReplaceBrokenModel === "function" ? window.autoReplaceBrokenModel(st, prov.id, m, e.message) : null;
            window.renderAiSettingsUI(st);
            const afterEl = document.getElementById(`aiSt_${prov.id}`);
            if (afterEl) afterEl.innerHTML = `<span class="ai-warn">✕ Сбой${rep ? " -> " + rep : ""}: ${e.message}</span>`;
          }
        };

        btns.appendChild(upBtn);
        btns.appendChild(downBtn);
        btns.appendChild(fetchBtn);
        btns.appendChild(testBtn);
        head.appendChild(titleWrap);
        head.appendChild(btns);
        card.appendChild(head);

        const keyInp = document.createElement("input");
        keyInp.type = "text";
        keyInp.className = "secret-field";
        keyInp.autocomplete = "off";
        keyInp.spellcheck = false;
        keyInp.value = prov.apiKey || "";
        keyInp.placeholder = "Вставь API-ключ...";
        keyInp.oninput = () => { providers[idx].apiKey = keyInp.value.trim(); };
        card.appendChild(keyInp);

        const grid = document.createElement("div");
        grid.className = "ai-grid";
        grid.appendChild(makeModelField(st, providers, prov, idx, "primary"));
        grid.appendChild(makeModelField(st, providers, prov, idx, "fallback"));
        card.appendChild(grid);

        const foot = document.createElement("div");
        foot.className = "ai-foot";

        const stDiv = document.createElement("div");
        stDiv.id = `aiSt_${prov.id}`;
        const pen = typeof window.getAiPenalty === "function" ? window.getAiPenalty(prov.id, prov.primaryModel) : null;
        if (!prov.apiKey) stDiv.textContent = "Ключ не указан";
        else if (pen) stDiv.innerHTML = `<span class="ai-warn">⏳ Штраф: ${pen.reason}</span>`;
        else stDiv.innerHTML = `<span class="ai-ok">● Готов к работе</span>`;
        foot.appendChild(stDiv);

        if (prov.id === "openrouter") {
          const freeLbl = document.createElement("label");
          freeLbl.style.cssText = "display:flex; align-items:center; gap:4px; margin:0; cursor:pointer;";
          const freeChk = document.createElement("input");
          freeChk.type = "checkbox";
          freeChk.checked = Boolean(prov.onlyFree);
          freeChk.onchange = () => { providers[idx].onlyFree = freeChk.checked; };
          const freeTxt = document.createElement("span");
          freeTxt.textContent = "Только :free";
          freeLbl.appendChild(freeChk);
          freeLbl.appendChild(freeTxt);
          foot.appendChild(freeLbl);
        }

        card.appendChild(foot);
        container.appendChild(card);
      });
    } catch (err) {
      container.innerHTML = `<div style="color:#e67e22; font-size:12px;">Ошибка отрисовки ИИ: ${err.message}</div>`;
    }
  };
})();
