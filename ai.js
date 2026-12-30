// Ядро ИИ, сквозной рейтинг литературности, автозамена моделей и оценка тапом «Хроники Взора»
(function() {
  const PENALTY_MS = 5 * 60 * 1000;

  const DEFAULT_PROVIDERS = [
    {
      id: "google", name: "Google AI Studio", enabled: true, apiKey: "",
      primaryModel: "gemini-3.8-flash", fallbackModel: "gemini-3.5-flash-lite",
      manualPrimary: false, manualFallback: false, onlyFree: false,
      models: ["gemini-3.8-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.0-flash"]
    },
    {
      id: "groq", name: "Groq (Быстрый)", enabled: true, apiKey: "",
      primaryModel: "llama-3.3-70b-versatile", fallbackModel: "llama-3.1-8b-instant",
      manualPrimary: false, manualFallback: false, onlyFree: false,
      models: ["llama-3.3-70b-versatile", "qwen-qwq-32b", "llama-3.1-8b-instant", "gemma2-9b-it"]
    },
    {
      id: "openrouter", name: "OpenRouter (Ролевые)", enabled: true, apiKey: "",
      primaryModel: "deepseek/deepseek-chat-v3-0324:free", fallbackModel: "meta-llama/llama-3.3-70b-instruct:free",
      manualPrimary: false, manualFallback: false, onlyFree: true,
      models: ["deepseek/deepseek-chat-v3-0324:free", "meta-llama/llama-3.3-70b-instruct:free", "qwen/qwen-2.5-72b-instruct:free", "mistralai/mistral-small-3.1-24b-instruct:free"]
    }
  ];

  const penalties = {};
  window._aiPenalties = penalties;

  window.getLiteraryScore = function(st, providerId, modelName) {
    if (!modelName) return 0;
    const m = modelName.toLowerCase();
    let score = 50;
    if (m.includes("deepseek-chat") || m.includes("deepseek-r1")) score += 35;
    if (m.includes("pro") || m.includes("large") || m.includes("hermes") || m.includes("nemo")) score += 28;
    if (m.includes("70b") || m.includes("72b") || m.includes("90b") || m.includes("120b")) score += 26;
    if (m.includes("32b") || m.includes("24b") || m.includes("27b") || m.includes("3.8-flash") || m.includes("3.5-flash")) score += 18;
    if (m.includes("qwen") || m.includes("mistral") || m.includes("claude") || m.includes("gpt-4")) score += 12;
    if (m.includes("8b") || m.includes("7b") || m.includes("9b") || m.includes("lite") || m.includes("mini") || m.includes("3b") || m.includes("1b")) score -= 18;

    const ratings = (st && st.modelRatings) || {};
    const userBonus = Number(ratings[`${providerId}::${modelName}`]) || 0;
    return score + userBonus;
  };

  window.ensureAiConfig = function(st) {
    if (typeof st.aiAutoLiterary === "undefined") st.aiAutoLiterary = true;
    if (!st.modelRatings) st.modelRatings = {};

    const existing = Array.isArray(st.aiProviders) ? st.aiProviders : [];
    const repaired = [];

    // Сохраняем пользовательский порядок валидных провайдеров
    existing.forEach(item => {
      if (!item || typeof item !== "object" || !item.id) return;
      const def = DEFAULT_PROVIDERS.find(d => d.id === item.id);
      if (!def) return;
      repaired.push({
        id: def.id,
        name: def.name,
        enabled: typeof item.enabled === "boolean" ? item.enabled : true,
        apiKey: typeof item.apiKey === "string" ? item.apiKey : "",
        primaryModel: item.primaryModel || def.primaryModel,
        fallbackModel: item.fallbackModel || def.fallbackModel,
        manualPrimary: Boolean(item.manualPrimary),
        manualFallback: Boolean(item.manualFallback),
        onlyFree: typeof item.onlyFree === "boolean" ? item.onlyFree : def.onlyFree,
        models: Array.isArray(item.models) && item.models.length > 0 ? item.models : [...def.models]
      });
    });

    // Добавляем недостающих провайдеров по умолчанию
    DEFAULT_PROVIDERS.forEach(def => {
      if (!repaired.some(r => r.id === def.id)) {
        repaired.push(JSON.parse(JSON.stringify(def)));
      }
    });

    // Подхватываем ключи из самых старых полей, если в новых пусто
    const g = repaired.find(p => p.id === "google");
    const gr = repaired.find(p => p.id === "groq");
    const or = repaired.find(p => p.id === "openrouter");
    if (g && !g.apiKey && st.apiKey) g.apiKey = st.apiKey;
    if (g && st.model && !g.models.includes(st.model)) {
      g.primaryModel = st.model;
      g.models.unshift(st.model);
    }
    if (gr && !gr.apiKey && st.groqKey) gr.apiKey = st.groqKey;
    if (or && !or.apiKey && st.orKey) or.apiKey = st.orKey;

    st.aiProviders = repaired;
    return st.aiProviders;
  };

  window.hasAnyActiveAiKey = function(st) {
    const list = window.ensureAiConfig(st);
    return list.some(p => p.enabled && p.apiKey && p.apiKey.trim().length > 0);
  };

  window.getAiPenalty = function(pid, model) {
    const k = `${pid}::${model}`;
    const e = penalties[k];
    if (!e) return null;
    if (Date.now() >= e.until) { delete penalties[k]; return null; }
    return e;
  };

  function setPenalty(pid, model, reason) {
    penalties[`${pid}::${model}`] = { until: Date.now() + PENALTY_MS, reason: (reason || "Ошибка").slice(0, 55) };
  }

  window.autoReplaceBrokenModel = function(st, prov, brokenModel) {
    if (!prov || !brokenModel) return;
    const candidates = (prov.models || []).filter(m => m !== brokenModel && !window.getAiPenalty(prov.id, m));
    candidates.sort((a, b) => window.getLiteraryScore(st, prov.id, b) - window.getLiteraryScore(st, prov.id, a));

    if (prov.primaryModel === brokenModel && !prov.manualPrimary) {
      if (prov.fallbackModel && prov.fallbackModel !== brokenModel && !window.getAiPenalty(prov.id, prov.fallbackModel)) {
        prov.primaryModel = prov.fallbackModel;
        const nextFb = candidates.find(m => m !== prov.primaryModel);
        if (nextFb && !prov.manualFallback) prov.fallbackModel = nextFb;
      } else if (candidates.length > 0) {
        prov.primaryModel = candidates[0];
        if (candidates[1] && !prov.manualFallback) prov.fallbackModel = candidates[1];
      }
    } else if (prov.fallbackModel === brokenModel && !prov.manualFallback) {
      const nextFb = candidates.find(m => m !== prov.primaryModel);
      if (nextFb) prov.fallbackModel = nextFb;
    }
    if (typeof window.saveGame === "function") window.saveGame();
    return prov.primaryModel !== brokenModel ? prov.primaryModel : prov.fallbackModel;
  };

  window.fetchModelsForProvider = async function(st, providerId) {
    const prov = window.ensureAiConfig(st).find(p => p.id === providerId);
    if (!prov || !(prov.apiKey || "").trim()) throw new Error("Вставь API-ключ");
    const key = prov.apiKey.trim();
    let rawIds = [];

    if (providerId === "google") {
      const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?key=" + encodeURIComponent(key), { signal: AbortSignal.timeout(10000) });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message);
      rawIds = (data.models || []).filter(m => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes("generateContent")).map(m => (m.name || "").replace(/^models\//, ""));
    } else if (providerId === "groq") {
      const res = await fetch("https://api.groq.com/openai/v1/models", { headers: { "Authorization": "Bearer " + key }, signal: AbortSignal.timeout(10000) });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message);
      rawIds = (data.data || []).map(m => m.id);
    } else if (providerId === "openrouter") {
      const res = await fetch("https://openrouter.ai/api/v1/models", { headers: { "Authorization": "Bearer " + key }, signal: AbortSignal.timeout(12000) });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message);
      rawIds = (data.data || []).map(m => m.id);
    }

    const banned = ["embed", "whisper", "tts", "audio", "speech", "imagen", "image", "dall-e", "flux", "guard", "rerank", "coder", "codestral", "aqa", "bison", "gecko"];
    let clean = [...new Set(rawIds.filter(id => {
      const low = id.toLowerCase();
      if (banned.some(b => low.includes(b))) return false;
      if (providerId === "google" && !low.includes("gemini")) return false;
      if (providerId === "openrouter" && prov.onlyFree && !low.endsWith(":free")) return false;
      return true;
    }))];

    if (clean.length === 0) throw new Error("Текстовые модели не найдены");
    clean.sort((a, b) => window.getLiteraryScore(st, providerId, b) - window.getLiteraryScore(st, providerId, a));

    prov.models = clean;
    if (!prov.manualPrimary) prov.primaryModel = clean[0];
    if (!prov.manualFallback) prov.fallbackModel = clean[1] || clean[0];
    if (typeof window.saveGame === "function") window.saveGame();
    return clean.length;
  };

  window.callSingleAiModel = async function(providerId, apiKey, modelName, sysPrompt, userPrompt, maxTokens = 1000) {
    if (providerId === "google") {
      const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(modelName) + ":generateContent?key=" + encodeURIComponent(apiKey);
      const res = await fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(14000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: sysPrompt + "\n\nВмешательство игрока: " + userPrompt }] }],

          generationConfig: { responseMimeType: "application/json", maxOutputTokens: maxTokens, temperature: 0.85 }
        })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message);
      if (!data.candidates || !data.candidates[0]) throw new Error("Пустой ответ");
      return data.candidates[0].content.parts[0].text;
    }

    const endpoint = providerId === "groq" ? "https://api.groq.com/openai/v1/chat/completions" : "https://openrouter.ai/api/v1/chat/completions";
    const headers = { "Content-Type": "application/json", "Authorization": "Bearer " + apiKey };
    if (providerId === "openrouter") { headers["HTTP-Referer"] = location.href; headers["X-Title"] = "Chronicles of Gaze"; }

    const body = {
      model: modelName,
      messages: [{ role: "system", content: sysPrompt }, { role: "user", content: userPrompt }],
      max_tokens: maxTokens, temperature: 0.85
    };
    if (providerId === "groq") body.response_format = { type: "json_object" };

    const res = await fetch(endpoint, { method: "POST", headers, signal: AbortSignal.timeout(15000), body: JSON.stringify(body) });
    const data = await res.json();
    if (data.error) throw new Error(data.error.message);
    if (!data.choices || !data.choices[0]) throw new Error("Пустой ответ");
    return data.choices[0].message.content;
  };

  window.executeCascadeAiTurn = async function(st, sysPrompt, userPrompt) {
    const providers = window.ensureAiConfig(st);
    const healthy = [], penalized = [];

    providers.forEach((prov, pIdx) => {
      if (!prov.enabled || !(prov.apiKey || "").trim()) return;
      const key = prov.apiKey.trim();
      const models = [...new Set([prov.primaryModel, prov.fallbackModel].map(m => (m || "").trim()).filter(Boolean))];
      models.forEach((modelName, mIdx) => {
        const item = {
          providerId: prov.id, providerName: prov.name, apiKey: key, modelName,
          litScore: window.getLiteraryScore(st, prov.id, modelName),
          manualOrder: pIdx * 10 + mIdx
        };
        if (window.getAiPenalty(prov.id, modelName)) penalized.push(item);
        else healthy.push(item);
      });
    });

    if (st.aiAutoLiterary) {
      healthy.sort((a, b) => b.litScore - a.litScore);
      penalized.sort((a, b) => b.litScore - a.litScore);
    }

    const queue = healthy.length > 0 ? [...healthy, ...penalized.slice(0, 1)] : penalized;
    const errorsLog = [];

    for (const step of queue) {
      try {
        const rawText = await window.callSingleAiModel(step.providerId, step.apiKey, step.modelName, sysPrompt, userPrompt, 1000);
        delete penalties[`${step.providerId}::${step.modelName}`];
        return {
          ok: true, rawText, used: `${step.providerName} (${step.modelName})`,
          modelMeta: { providerId: step.providerId, modelName: step.modelName }
        };
      } catch (e) {
        setPenalty(step.providerId, step.modelName, e.message);
        const prov = providers.find(p => p.id === step.providerId);
        window.autoReplaceBrokenModel(st, prov, step.modelName);
        errorsLog.push(`[${step.providerName}/${step.modelName}]: ${e.message}`);
      }
    }
    return { ok: false, errorsLog };
  };

  window.attachRatingToMessageElement = function(div, entry, st, hero) {
    if (!entry || (entry.type !== "world" && entry.type !== "hero-thought") || !entry.modelMeta) return;
    div.style.cursor = "pointer";
    if (entry.userRating) {
      const badge = document.createElement("span");
      badge.style.cssText = "float:right; font-size:calc(11px * var(--font-scale, 1)); opacity:0.85; margin-left:6px;";
      badge.textContent = entry.userRating === "up" ? "👍" : "👎";
      div.prepend(badge);
    }
    div.addEventListener("click", () => {
      const existing = div.querySelector(".ai-rate-bar");
      if (existing) { existing.remove(); return; }
      document.querySelectorAll(".ai-rate-bar").forEach(el => el.remove());

      const bar = document.createElement("div");
      bar.className = "ai-rate-bar";
      bar.style.cssText = "margin-top:8px; padding-top:6px; border-top:1px dashed var(--border); display:flex; justify-content:space-between; align-items:center; gap:6px; font-size:calc(11px * var(--font-scale, 1));";
      const shortName = entry.modelMeta.modelName.split("/").pop();
      bar.innerHTML = `<span style="color:var(--text-muted); overflow:hidden; text-overflow:ellipsis;">🤖 ${shortName}</span>
        <div style="display:flex; gap:6px; flex-shrink:0;">
          <button type="button" data-r="up" style="background:var(--panel-light); border:1px solid var(--accent-green); color:#2ecc71; padding:3px 8px; border-radius:6px; cursor:pointer;">👍 Хорошо</button>
          <button type="button" data-r="down" style="background:var(--panel-light); border:1px solid var(--accent-red); color:#e74c3c; padding:3px 8px; border-radius:6px; cursor:pointer;">👎 Плохо</button>
        </div>`;
      bar.addEventListener("click", e => {
        e.stopPropagation();
        const r = e.target.dataset.r;
        if (!r) return;
        const key = `${entry.modelMeta.providerId}::${entry.modelMeta.modelName}`;
        st.modelRatings = st.modelRatings || {};
        const prev = entry.userRating;
        if (prev === "up") st.modelRatings[key] = (st.modelRatings[key] || 0) - 5;
        if (prev === "down") st.modelRatings[key] = (st.modelRatings[key] || 0) + 10;

        entry.userRating = r;
        st.modelRatings[key] = (st.modelRatings[key] || 0) + (r === "up" ? 5 : -10);
        if (r === "down" && st.modelRatings[key] <= -15) {
          const prov = (st.aiProviders || []).find(p => p.id === entry.modelMeta.providerId);
          window.autoReplaceBrokenModel(st, prov, entry.modelMeta.modelName);
        }
        if (typeof window.saveGame === "function") window.saveGame();
        if (typeof window.renderAll === "function") window.renderAll();
      });
      div.appendChild(bar);
    });
  };
})();
