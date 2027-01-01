// Сетевые вызовы провайдеров, каскадный запуск (Рассказчик / Анализатор / Картограф) и оценка тапом «Хроники Взора 2.0»
(function() {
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

  window.callSingleAiModel = async function(providerId, apiKey, modelName, sysPrompt, userPrompt, maxTokens = 1000, temp = 0.85) {
    if (providerId === "google") {
      const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(modelName) + ":generateContent?key=" + encodeURIComponent(apiKey);
      const res = await fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(14000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: sysPrompt + "\n\nЗапрос: " + userPrompt }] }],
          generationConfig: { responseMimeType: "application/json", maxOutputTokens: maxTokens, temperature: temp }
        })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message);
      if (!data.candidates || !data.candidates[0]) throw new Error("Пустой ответ");
      return data.candidates[0].content.parts[0].text;
    }

    const endpoint = providerId === "groq" ? "https://api.groq.com/openai/v1/chat/completions" : "https://openrouter.ai/api/v1/chat/completions";
    const headers = { "Content-Type": "application/json", "Authorization": "Bearer " + apiKey };
    if (providerId === "openrouter") { headers["HTTP-Referer"] = location.href; headers["X-Title"] = "Chronicles of Gaze 2.0"; }

    const body = {
      model: modelName,
      messages: [{ role: "system", content: sysPrompt }, { role: "user", content: userPrompt }],
      max_tokens: maxTokens, temperature: temp
    };
    if (providerId === "groq") body.response_format = { type: "json_object" };

    const res = await fetch(endpoint, { method: "POST", headers, signal: AbortSignal.timeout(15000), body: JSON.stringify(body) });
    const data = await res.json();
    if (data.error) throw new Error(data.error.message);
    if (!data.choices || !data.choices[0]) throw new Error("Пустой ответ");
    return data.choices[0].message.content;
  };

  window.executeCascadeAiTurn = async function(st, sysPrompt, userPrompt, opts = {}) {
    const temp = typeof opts.temperature === "number" ? opts.temperature : 0.85;
    const maxTokens = typeof opts.maxTokens === "number" ? opts.maxTokens : 1000;
    const strictAnalytical = Boolean(opts.strictAnalytical);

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

    if (st.aiAutoLiterary && !strictAnalytical) {
      healthy.sort((a, b) => b.litScore - a.litScore);
      penalized.sort((a, b) => b.litScore - a.litScore);
    }

    const queue = healthy.length > 0 ? [...healthy, ...penalized.slice(0, 1)] : penalized;
    const errorsLog = [];

    for (const step of queue) {
      try {
        const rawText = await window.callSingleAiModel(step.providerId, step.apiKey, step.modelName, sysPrompt, userPrompt, maxTokens, temp);
        if (typeof window.clearAiPenalty === "function") window.clearAiPenalty(step.providerId, step.modelName);
        return {
          ok: true, rawText, used: `${step.providerName} (${step.modelName})`,
          modelMeta: { providerId: step.providerId, modelName: step.modelName }
        };
      } catch (e) {
        if (typeof window.setAiPenalty === "function") window.setAiPenalty(step.providerId, step.modelName, e.message);
        const prov = providers.find(p => p.id === step.providerId);
        if (typeof window.autoReplaceBrokenModel === "function") window.autoReplaceBrokenModel(st, prov, step.modelName);
        errorsLog.push(`[${step.providerName}/${step.modelName}]: ${e.message}`);
      }
    }
    return { ok: false, errorsLog };
  };

  window.attachRatingToMessageElement = function(div, entry, st) {
    if (!entry || (entry.type !== "world" && entry.type !== "thought") || !entry.modelMeta) return;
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
          if (typeof window.autoReplaceBrokenModel === "function") window.autoReplaceBrokenModel(st, prov, entry.modelMeta.modelName);
        }
        if (typeof window.saveGame === "function") window.saveGame();
        if (typeof window.renderAll === "function") window.renderAll();
      });
      div.appendChild(bar);
    });
  };
})();
