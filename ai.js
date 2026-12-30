// Модуль управления ИИ, приоритетами провайдеров и карантином моделей для «Хроники Взора»
(function() {
  const PENALTY_DURATION_MS = 5 * 60 * 1000; // 5 минут карантина при сбое модели

  const DEFAULT_PROVIDERS = [
    {
      id: "google",
      name: "Google AI Studio",
      enabled: true,
      apiKey: "",
      primaryModel: "gemini-3.8-flash",
      fallbackModel: "gemini-3.5-flash-lite",
      manualPrimary: false,
      manualFallback: false,
      onlyFree: false,
      models: [
        "gemini-3.8-flash",
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash",
        "gemini-3.0-flash"
      ]
    },
    {
      id: "groq",
      name: "Groq (Быстрый)",
      enabled: true,
      apiKey: "",
      primaryModel: "llama-3.3-70b-versatile",
      fallbackModel: "llama-3.1-8b-instant",
      manualPrimary: false,
      manualFallback: false,
      onlyFree: false,
      models: [
        "llama-3.3-70b-versatile",
        "llama-3.1-8b-instant",
        "qwen-qwq-32b",
        "gemma2-9b-it"
      ]
    },
    {
      id: "openrouter",
      name: "OpenRouter (Ролевые)",
      enabled: true,
      apiKey: "",
      primaryModel: "deepseek/deepseek-chat-v3-0324:free",
      fallbackModel: "meta-llama/llama-3.3-70b-instruct:free",
      manualPrimary: false,
      manualFallback: false,
      onlyFree: true,
      models: [
        "deepseek/deepseek-chat-v3-0324:free",
        "meta-llama/llama-3.3-70b-instruct:free",
        "qwen/qwen-2.5-72b-instruct:free",
        "mistralai/mistral-small-3.1-24b-instruct:free"
      ]
    }
  ];

  // Временные штрафы (не сохраняются навсегда, живут в сессии)
  // Ключ: "providerId::modelName" -> { until: timestamp, reason: string }
  const modelPenalties = {};

  function injectAiStyles() {
    if (document.getElementById("aiModuleStyles")) return;
    const style = document.createElement("style");
    style.id = "aiModuleStyles";
    style.textContent = `
      .ai-provider-card { background: var(--bg); border: 1px solid var(--border); border-radius: 9px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
      .ai-provider-card.disabled-card { opacity: 0.55; }
      .ai-prov-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
      .ai-prov-title { font-size: 13px; font-weight: 700; color: var(--gold); display: flex; align-items: center; gap: 6px; }
      .ai-prov-actions { display: flex; gap: 4px; align-items: center; }
      .ai-mini-btn { background: var(--panel-light); border: 1px solid var(--border); color: var(--text); padding: 4px 7px; border-radius: 6px; font-size: 11px; cursor: pointer; }
      .ai-mini-btn:disabled { opacity: 0.35; cursor: default; }
      .ai-mini-btn.gold { border-color: var(--gold-dim); color: var(--gold); }
      .ai-row-2col { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
      .ai-field-wrap { display: flex; flex-direction: column; gap: 3px; }
      .ai-field-head { display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: var(--text-muted); }
      .ai-edit-toggle { background: none; border: none; color: var(--accent-blue); font-size: 11px; cursor: pointer; padding: 0; }
      .ai-status-line { font-size: 11px; color: var(--text-muted); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 4px; }
      .ai-badge-ok { color: #2ecc71; }
      .ai-badge-warn { color: #e67e22; }
      .ai-checkbox-lbl { font-size: 11px; color: var(--text-muted); display: flex; align-items: center; gap: 5px; cursor: pointer; }
    `;
    document.head.appendChild(style);
  }

  window.ensureAiConfig = function(st) {
    if (!st.aiProviders || !Array.isArray(st.aiProviders) || st.aiProviders.length === 0) {
      st.aiProviders = JSON.parse(JSON.stringify(DEFAULT_PROVIDERS));
      const g = st.aiProviders.find(p => p.id === "google");
      const gr = st.aiProviders.find(p => p.id === "groq");
      const or = st.aiProviders.find(p => p.id === "openrouter");
      if (g && st.apiKey) g.apiKey = st.apiKey;
      if (g && st.model) {
        g.primaryModel = st.model;
        if (!g.models.includes(st.model)) g.models.unshift(st.model);
      }
      if (gr && st.groqKey) gr.apiKey = st.groqKey;
      if (or && st.orKey) or.apiKey = st.orKey;
    }
    return st.aiProviders;
  };

  window.hasAnyActiveAiKey = function(st) {
    const list = window.ensureAiConfig(st);
    return list.some(p => p.enabled && p.apiKey && p.apiKey.trim().length > 0);
  };

  function getPenalty(providerId, modelName) {
    const key = `${providerId}::${modelName}`;
    const entry = modelPenalties[key];
    if (!entry) return null;
    if (Date.now() >= entry.until) {
      delete modelPenalties[key];
      return null;
    }
    return entry;
  }

  function setPenalty(providerId, modelName, reason) {
    const key = `${providerId}::${modelName}`;
    modelPenalties[key] = {
      until: Date.now() + PENALTY_DURATION_MS,
      reason: (reason || "Ошибка").slice(0, 60)
    };
  }

  window.clearAllAiPenalties = function(st) {
    Object.keys(modelPenalties).forEach(k => delete modelPenalties[k]);
    if (st) window.renderAiSettingsUI(st);
  };

  function filterTextModels(providerId, rawIds, onlyFree) {
    const bannedSubstrings = [
      "embed", "embedding", "whisper", "tts", "audio", "speech",
      "imagen", "image", "vision-only", "dall-e", "flux", "stable-diffusion",
      "moderation", "guard", "rerank", "aqa", "bison", "gecko"
    ];

    let filtered = rawIds.filter(id => {
      const low = id.toLowerCase();
      if (bannedSubstrings.some(bad => low.includes(bad))) return false;
      if (providerId === "google" && !low.includes("gemini")) return false;
      if (providerId === "openrouter" && onlyFree && !low.endsWith(":free")) return false;
      return true;
    });

    filtered = [...new Set(filtered)];
    filtered.sort((a, b) => a.localeCompare(b));
    return filtered;
  }

  async function fetchModelsForProvider(st, providerId) {
    const list = window.ensureAiConfig(st);
    const prov = list.find(p => p.id === providerId);
    if (!prov) return;

    const key = (prov.apiKey || "").trim();
    if (!key) {
      alert(`Сначала вставь API-ключ для ${prov.name}.`);
      return;
    }

    const statusEl = document.getElementById(`aiStatus_${providerId}`);
    if (statusEl) statusEl.innerHTML = `<span class="ai-badge-warn">⏳ Загрузка списка моделей...</span>`;

    try {
      let rawIds = [];
      if (providerId === "google") {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`, {
          signal: AbortSignal.timeout(10000)
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error.message);
        rawIds = (data.models || [])
          .filter(m => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes("generateContent"))
          .map(m => (m.name || "").replace(/^models\//, ""));
      } else if (providerId === "groq") {
        const res = await fetch("https://api.groq.com/openai/v1/models", {
          headers: { "Authorization": "Bearer " + key },
          signal: AbortSignal.timeout(10000)
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error.message);
        rawIds = (data.data || []).map(m => m.id);
      } else if (providerId === "openrouter") {
        const res = await fetch("https://openrouter.ai/api/v1/models", {
          headers: { "Authorization": "Bearer " + key },
          signal: AbortSignal.timeout(12000)
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error.message);
        rawIds = (data.data || []).map(m => m.id);
      }

      const cleanModels = filterTextModels(providerId, rawIds, prov.onlyFree);
      if (cleanModels.length === 0) {
        throw new Error(prov.onlyFree ? "Бесплатные модели не найдены (сними галочку :free)" : "Текстовые модели не найдены");
      }

      prov.models = cleanModels;
      if (!prov.manualPrimary && !cleanModels.includes(prov.primaryModel)) {
        prov.primaryModel = cleanModels[0];
      }
      if (!prov.manualFallback && !cleanModels.includes(prov.fallbackModel)) {
        prov.fallbackModel = cleanModels[1] || cleanModels[0];
      }

      if (typeof window.saveGame === "function") window.saveGame();
      window.renderAiSettingsUI(st);
      const updatedStatus = document.getElementById(`aiStatus_${providerId}`);
      if (updatedStatus) {
        updatedStatus.innerHTML = `<span class="ai-badge-ok">✓ Загружено моделей: ${cleanModels.length}</span>`;
      }
    } catch (e) {
      if (statusEl) {
        statusEl.innerHTML = `<span class="ai-badge-warn">✕ Ошибка: ${e.message}</span>`;
      }
    }
  }

  async function callSingleModel(providerId, apiKey, modelName, sysPrompt, userPrompt, maxTokens = 1000) {
    if (providerId === "google") {
      const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(modelName) + ":generateContent?key=" + encodeURIComponent(apiKey);
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(13000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: sysPrompt + "\n\nВмешательство игрока: " + userPrompt }] }],
          generationConfig: { responseMimeType: "application/json", maxOutputTokens: maxTokens }
        })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message);
      if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) throw new Error("Пустой ответ от модели");
      return data.candidates[0].content.parts[0].text;
    }

    if (providerId === "groq") {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + apiKey
        },
        signal: AbortSignal.timeout(13000),
        body: JSON.stringify({
          model: modelName,
          messages: [
            { role: "system", content: sysPrompt },
            { role: "user", content: userPrompt }
          ],
          response_format: { type: "json_object" },
          max_tokens: maxTokens
        })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message);
      if (!data.choices || !data.choices[0]) throw new Error("Пустой ответ Groq");
      return data.choices[0].message.content;
    }

    if (providerId === "openrouter") {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + apiKey,
          "HTTP-Referer": location.href,
          "X-Title": "Chronicles of Gaze"
        },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          model: modelName,
          messages: [
            { role: "system", content: sysPrompt },
            { role: "user", content: userPrompt }
          ],
          max_tokens: maxTokens
        })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message);
      if (!data.choices || !data.choices[0]) throw new Error("Пустой ответ OpenRouter");
      return data.choices[0].message.content;
    }

    throw new Error("Неизвестный провайдер: " + providerId);
  }

  async function testProviderConnection(st, providerId) {
    const list = window.ensureAiConfig(st);
    const prov = list.find(p => p.id === providerId);
    if (!prov || !prov.apiKey.trim()) {
      alert("Вставь API-ключ для проверки.");
      return;
    }
    const statusEl = document.getElementById(`aiStatus_${providerId}`);
    const modelToTest = (prov.primaryModel || prov.models[0] || "").trim();
    if (!modelToTest) {
      alert("Не выбрана модель.");
      return;
    }

    if (statusEl) statusEl.innerHTML = `<span class="ai-badge-warn">⚡ Проверка ${modelToTest}...</span>`;
    const t0 = performance.now();
    try {
      await callSingleModel(
        providerId,
        prov.apiKey.trim(),
        modelToTest,
        'Ответь строго JSON: {"ok":true}',
        "Тест связи",
        60
      );
      const ms = Math.round(performance.now() - t0);
      delete modelPenalties[`${providerId}::${modelToTest}`];
      if (statusEl) statusEl.innerHTML = `<span class="ai-badge-ok">✓ ${modelToTest} ответила за ${ms} мс</span>`;
    } catch (e) {
      setPenalty(providerId, modelToTest, e.message);
      if (statusEl) statusEl.innerHTML = `<span class="ai-badge-warn">✕ Сбой (${modelToTest}): ${e.message}</span>`;
    }
  }

  window.executeCascadeAiTurn = async function(st, sysPrompt, userPrompt) {
    const providers = window.ensureAiConfig(st);
    const normalQueue = [];
    const penalizedQueue = [];

    providers.forEach(prov => {
      if (!prov.enabled || !prov.apiKey || !prov.apiKey.trim()) return;
      const key = prov.apiKey.trim();
      const candidates = [...new Set([prov.primaryModel, prov.fallbackModel].map(m => (m || "").trim()).filter(Boolean))];

      candidates.forEach(modelName => {
        const item = { providerId: prov.id, providerName: prov.name, apiKey: key, modelName };
        if (getPenalty(prov.id, modelName)) {
          penalizedQueue.push(item);
        } else {
          normalQueue.push(item);
        }
      });
    });

    const executionPlan = normalQueue.length > 0 ? [...normalQueue, ...penalizedQueue.slice(0, 1)] : penalizedQueue;
    const errorsLog = [];

    for (const step of executionPlan) {
      try {
        const rawText = await callSingleModel(step.providerId, step.apiKey, step.modelName, sysPrompt, userPrompt, 1000);
        delete modelPenalties[`${step.providerId}::${step.modelName}`];
        return { ok: true, rawText, used: `${step.providerName} (${step.modelName})` };
      } catch (e) {
        setPenalty(step.providerId, step.modelName, e.message);
        errorsLog.push(`[${step.providerName}/${step.modelName}]: ${e.message}`);
      }
    }

    return { ok: false, errorsLog };
  };

  function buildModelSelectorHtml(prov, slotType, idx) {
    const isPrimary = slotType === "primary";
    const currentVal = isPrimary ? prov.primaryModel : prov.fallbackModel;
    const isManual = isPrimary ? prov.manualPrimary : prov.manualFallback;
    const labelText = isPrimary ? "Основная модель:" : "Резервная модель:";

    const optionsList = [...new Set([currentVal, ...(prov.models || [])].filter(Boolean))];
    const optionsHtml = optionsList.map(m =>
      `<option value="${m.replace(/"/g, "&quot;")}" ${m === currentVal ? "selected" : ""}>${m}</option>`
    ).join("");

    return `
      <div class="ai-field-wrap">
        <div class="ai-field-head">
          <span>${labelText}</span>
          <button type="button" class="ai-edit-toggle" data-action="toggleManual" data-idx="${idx}" data-slot="${slotType}">
            ${isManual ? "📋 Из списка" : "✎ Вручную"}
          </button>
        </div>
        ${isManual
          ? `<input type="text" class="ai-model-input" data-idx="${idx}" data-slot="${slotType}" autocomplete="off" value="${(currentVal || "").replace(/"/g, "&quot;")}" placeholder="Имя модели...">`
          : `<select class="ai-model-select" data-idx="${idx}" data-slot="${slotType}">${optionsHtml}</select>`
        }
      </div>`;
  }

  window.renderAiSettingsUI = function(st) {
    injectAiStyles();
    const container = document.getElementById("aiProvidersContainer");
    if (!container) return;

    const providers = window.ensureAiConfig(st);
    container.innerHTML = "";

    const activePenaltiesCount = Object.keys(modelPenalties).filter(k => {
      const [pid, m] = k.split("::");
      return Boolean(getPenalty(pid, m));
    }).length;

    if (activePenaltiesCount > 0) {
      const warnBar = document.createElement("div");
      warnBar.style.cssText = "display:flex; justify-content:space-between; align-items:center; background:rgba(230,126,34,0.12); border:1px solid #e67e22; border-radius:8px; padding:6px 10px; font-size:11px; color:#f39c12;";
      warnBar.innerHTML = `
        <span>⏳ Моделей в карантине: ${activePenaltiesCount}</span>
        <button type="button" class="ai-mini-btn" id="clearPenaltiesBtn">Сбросить штрафы</button>
      `;
      container.appendChild(warnBar);
      warnBar.querySelector("#clearPenaltiesBtn").onclick = () => window.clearAllAiPenalties(st);
    }

    providers.forEach((prov, idx) => {
      const card = document.createElement("div");
      card.className = `ai-provider-card ${prov.enabled ? "" : "disabled-card"}`;

      const pen1 = getPenalty(prov.id, prov.primaryModel);
      const pen2 = getPenalty(prov.id, prov.fallbackModel);
      let statusHtml = `<span class="ai-badge-ok">● Готов к работе</span>`;
      if (!prov.apiKey) statusHtml = `<span>Ключ не указан</span>`;
      else if (pen1) {
        const minsLeft = Math.max(1, Math.ceil((pen1.until - Date.now()) / 60000));
        statusHtml = `<span class="ai-badge-warn">⏳ Основная в штрафе (${minsLeft} мин.): ${pen1.reason}</span>`;
      } else if (pen2) {
        const minsLeft = Math.max(1, Math.ceil((pen2.until - Date.now()) / 60000));
        statusHtml = `<span class="ai-badge-warn">⏳ Резерв в штрафе (${minsLeft} мин.)</span>`;
      }

      card.innerHTML = `
        <div class="ai-prov-head">
          <div class="ai-prov-title">
            <input type="checkbox" data-action="toggleEnable" data-idx="${idx}" ${prov.enabled ? "checked" : ""}>
            <span>#${idx + 1} ${prov.name}</span>
          </div>
          <div class="ai-prov-actions">
            <button type="button" class="ai-mini-btn" data-action="moveUp" data-idx="${idx}" ${idx === 0 ? "disabled" : ""} title="Выше по приоритету">▲</button>
            <button type="button" class="ai-mini-btn" data-action="moveDown" data-idx="${idx}" ${idx === providers.length - 1 ? "disabled" : ""} title="Ниже по приоритету">▼</button>
            <button type="button" class="ai-mini-btn gold" data-action="fetchModels" data-id="${prov.id}" title="Загрузить список моделей по ключу">🔄 Модели</button>
            <button type="button" class="ai-mini-btn" data-action="testProv" data-id="${prov.id}" title="Проверить связь">⚡ Тест</button>
          </div>
        </div>
        <div>
          <input type="text" class="secret-field ai-key-input" data-idx="${idx}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" value="${(prov.apiKey || "").replace(/"/g, "&quot;")}" placeholder="Вставь API-ключ...">
        </div>
        <div class="ai-row-2col">
          ${buildModelSelectorHtml(prov, "primary", idx)}
          ${buildModelSelectorHtml(prov, "fallback", idx)}
        </div>
        <div class="ai-status-line">
          <span id="aiStatus_${prov.id}">${statusHtml}</span>
          ${prov.id === "openrouter" ? `
            <label class="ai-checkbox-lbl">
              <input type="checkbox" data-action="toggleFree" data-idx="${idx}" ${prov.onlyFree ? "checked" : ""}>
              Только :free
            </label>
          ` : ""}
        </div>
      `;
      container.appendChild(card);
    });

    container.querySelectorAll(".ai-key-input").forEach(inp => {
      inp.addEventListener("input", e => {
        const i = Number(e.target.dataset.idx);
        providers[i].apiKey = e.target.value.trim();
      });
    });

    container.querySelectorAll(".ai-model-select, .ai-model-input").forEach(el => {
      const evtName = el.tagName === "SELECT" ? "change" : "input";
      el.addEventListener(evtName, e => {
        const i = Number(e.target.dataset.idx);
        const slot = e.target.dataset.slot;
        if (slot === "primary") providers[i].primaryModel = e.target.value.trim();
        else providers[i].fallbackModel = e.target.value.trim();
      });
    });

    container.querySelectorAll("[data-action]").forEach(btn => {
      btn.addEventListener("click", () => {
        const action = btn.dataset.action;
        const i = Number(btn.dataset.idx);
        const id = btn.dataset.id;

        if (action === "toggleEnable") {
          providers[i].enabled = btn.checked;
          window.renderAiSettingsUI(st);
        } else if (action === "toggleFree") {
          providers[i].onlyFree = btn.checked;
          if (providers[i].apiKey) fetchModelsForProvider(st, providers[i].id);
        } else if (action === "moveUp" && i > 0) {
          const tmp = providers[i - 1];
          providers[i - 1] = providers[i];
          providers[i] = tmp;
          window.renderAiSettingsUI(st);
        } else if (action === "moveDown" && i < providers.length - 1) {
          const tmp = providers[i + 1];
          providers[i + 1] = providers[i];
          providers[i] = tmp;
          window.renderAiSettingsUI(st);
        } else if (action === "toggleManual") {
          const slot = btn.dataset.slot;
          if (slot === "primary") providers[i].manualPrimary = !providers[i].manualPrimary;
          else providers[i].manualFallback = !providers[i].manualFallback;
          window.renderAiSettingsUI(st);
        } else if (action === "fetchModels") {
          fetchModelsForProvider(st, id);
        } else if (action === "testProv") {
          testProviderConnection(st, id);
        }
      });
    });
  };
})();
