// Конфигурация провайдеров ИИ, рейтинг литературности, штрафы и автозамена моделей «Хроники Взора 2.0»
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

    DEFAULT_PROVIDERS.forEach(def => {
      if (!repaired.some(r => r.id === def.id)) {
        repaired.push(JSON.parse(JSON.stringify(def)));
      }
    });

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

  window.setAiPenalty = function(pid, model, reason) {
    penalties[`${pid}::${model}`] = { until: Date.now() + PENALTY_MS, reason: (reason || "Ошибка").slice(0, 55) };
  };

  window.clearAiPenalty = function(pid, model) {
    delete penalties[`${pid}::${model}`];
  };

  window.autoReplaceBrokenModel = function(st, prov, brokenModel) {
    if (!prov || !brokenModel) return null;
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
})();
