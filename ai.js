// Компактное ядро ИИ: литературный рейтинг, автозамена битых моделей и оценка тапом
(function() {
  const PENALTY_MS = 300000;
  const DEMOTE_LIMIT = -15;
  const DEFAULTS = [
    { id: "google", name: "Google AI Studio", enabled: true, apiKey: "", primaryModel: "gemini-3.8-flash", fallbackModel: "gemini-3.5-flash-lite", manualPrimary: false, manualFallback: false, onlyFree: false, models: ["gemini-3.8-flash", "gemini-3.5-pro", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.0-flash"] },
    { id: "groq", name: "Groq (Быстрый)", enabled: true, apiKey: "", primaryModel: "llama-3.3-70b-versatile", fallbackModel: "llama-3.1-8b-instant", manualPrimary: false, manualFallback: false, onlyFree: false, models: ["llama-3.3-70b-versatile", "qwen-qwq-32b", "gemma2-9b-it", "llama-3.1-8b-instant"] },
    { id: "openrouter", name: "OpenRouter (Ролевые)", enabled: true, apiKey: "", primaryModel: "deepseek/deepseek-chat-v3-0324:free", fallbackModel: "meta-llama/llama-3.3-70b-instruct:free", manualPrimary: false, manualFallback: false, onlyFree: true, models: ["deepseek/deepseek-chat-v3-0324:free", "meta-llama/llama-3.3-70b-instruct:free", "qwen/qwen-2.5-72b-instruct:free", "mistralai/mistral-small-3.1-24b-instruct:free"] }
  ];

  const penalties = {};
  let lastMeta = null;

  function baseScore(name) {
    const m = (name || "").toLowerCase();
    let s = 50;
    if (m.includes("deepseek-chat") || m.includes("deepseek-v3")) s += 45;
    if (m.includes("hermes") || m.includes("mythomax") || m.includes("wizard") || m.includes("lumimaid") || m.includes("rocinante")) s += 42;
    if (m.includes("pro") && !m.includes("prompt")) s += 40;
    if (m.includes("70b") || m.includes("72b") || m.includes("large")) s += 38;
    if (m.includes("claude") || m.includes("gpt-4o")) s += 36;
    if (m.includes("gemini-3.8-flash") || m.includes("gemini-3.5-flash") || m.includes("gemini-2.5")) s += 34;
    if (m.includes("qwen") && (m.includes("32b") || m.includes("2.5") || m.includes("3"))) s += 30;
    if (m.includes("mistral") || m.includes("nemo") || m.includes("command-r")) s += 28;
    if (m.includes("lite") || m.includes("mini") || m.includes("nano")) s -= 12;
    if (m.includes("8b") || m.includes("7b") || m.includes("9b") || m.includes("3b") || m.includes("1b")) s -= 15;
    if (m.includes("instant")) s -= 8;
    return s;
  }

  function getScore(st, pid, m) {
    return baseScore(m) + (((st && st.modelRatings) || {})[`${pid}::${m}`] || 0);
  }

  function sortModels(st, pid, list) {
    return [...new Set(list)].sort((a, b) => (getScore(st, pid, b) - getScore(st, pid, a)) || a.localeCompare(b));
  }

  function getPenalty(pid, m) {
    const e = penalties[`${pid}::${m}`];
    if (!e) return null;
    if (Date.now() >= e.until) { delete penalties[`${pid}::${m}`]; return null; }
    return e;
  }

  function autoReplaceModel(st, pid, broken) {
    const prov = window.ensureAiConfig(st).find(p => p.id === pid);
    if (!prov) return;
    const rat = st.modelRatings || {};
    const pool = sortModels(st, pid, prov.models || []);
    const pick = excl => pool.find(m => !excl.includes(m) && !getPenalty(pid, m) && (rat[`${pid}::${m}`] || 0) > DEMOTE_LIMIT);
    let changed = false;

    if (!prov.manualPrimary && prov.primaryModel === broken) {
      if (prov.fallbackModel && prov.fallbackModel !== broken && !getPenalty(pid, prov.fallbackModel)) {
        const old = prov.primaryModel;
        prov.primaryModel = prov.fallbackModel;
        prov.fallbackModel = pick([prov.primaryModel, old]) || old;
        changed = true;
      } else {
        const next = pick([broken, prov.fallbackModel]);
        if (next) { prov.primaryModel = next; changed = true; }
      }
    }
    if (!prov.manualFallback && prov.fallbackModel === broken) {
      const next = pick([broken, prov.primaryModel]);
      if (next) { prov.fallbackModel = next; changed = true; }
    }
    if (changed) {
      if (window.saveGame) window.saveGame();
      const mod = document.getElementById("settingsModal");
      if (mod && mod.classList.contains("open") && window.renderAiSettingsUI) window.renderAiSettingsUI(st);
    }
  }

  function setPenalty(st, pid, m, reason) {
    penalties[`${pid}::${m}`] = { until: Date.now() + PENALTY_MS, reason: (reason || "Сбой").slice(0, 55) };
    if (st) autoReplaceModel(st, pid, m);
  }

  function filterModels(pid, ids, onlyFree) {
    const ban = ["embed", "whisper", "tts", "audio", "speech", "imagen", "image", "vision", "dall-e", "flux", "diffusion", "moderation", "guard", "rerank", "aqa", "bison", "gecko", "coder", "codestral", "math", "deepresearch"];
    return [...new Set(ids.filter(id => {
      const l = id.toLowerCase();
      if (ban.some(b => l.includes(b))) return false;
      if (pid === "google" && !l.includes("gemini")) return false;
      if (pid === "openrouter" && onlyFree && !l.endsWith(":free")) return false;
      return true;
    }))];
  }

  async function callApi(pid, key, model, sys, usr, maxT = 1000) {
    if (pid === "google") {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(13000),
        body: JSON.stringify({ contents: [{ parts: [{ text: sys + "

Вмешательство игрока: " + usr }] }], generationConfig: { responseMimeType: "application/json", maxOutputTokens: maxT, temperature: 0.85 } })
      });
      const d = await r.json();
      if (d.error) throw new Error(d.error.message);
      if (!d.candidates?.[0]?.content) throw new Error("Пустой ответ");
      return d.candidates[0].content.parts[0].text;
    }
    const url = pid === "groq" ? "https://api.groq.com/openai/v1/chat/completions" : "https://openrouter.ai/api/v1/chat/completions";
    const hdr = { "Content-Type": "application/json", "Authorization": "Bearer " + key };
    if (pid === "openrouter") { hdr["HTTP-Referer"] = location.href; hdr["X-Title"] = "Chronicles of Gaze"; }
    const body = { model, messages: [{ role: "system", content: sys }, { role: "user", content: usr }], max_tokens: maxT, temperature: 0.85 };
    if (pid === "groq") body.response_format = { type: "json_object" };
    const r = await fetch(url, { method: "POST", headers: hdr, signal: AbortSignal.timeout(15000), body: JSON.stringify(body) });
    const d = await r.json();
    if (d.error) throw new Error(d.error.message);
    if (!d.choices?.[0]?.message) throw new Error("Пустой ответ");
    return d.choices[0].message.content;
  }

  async function fetchModels(st, pid) {
    const prov = window.ensureAiConfig(st).find(p => p.id === pid);
    if (!prov || !prov.apiKey.trim()) return alert("Сначала вставь API-ключ.");
    const el = document.getElementById(`aiStatus_${pid}`);
    if (el) el.innerHTML = `<span class="ai-warn">⏳ Загрузка...</span>`;
    try {
      const key = prov.apiKey.trim();
      let raw = [];
      if (pid === "google") {
        const d = await (await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(10000) })).json();
        if (d.error) throw new Error(d.error.message);
        raw = (d.models || []).filter(m => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes("generateContent")).map(m => (m.name || "").replace(/^models\//, ""));
      } else {
        const u = pid === "groq" ? "https://api.groq.com/openai/v1/models" : "https://openrouter.ai/api/v1/models";
        const d = await (await fetch(u, { headers: { "Authorization": "Bearer " + key }, signal: AbortSignal.timeout(12000) })).json();
        if (d.error) throw new Error(d.error.message);
        raw = (d.data || []).map(m => m.id);
      }
      const clean = filterModels(pid, raw, prov.onlyFree);
      if (!clean.length) throw new Error("Модели не найдены");
      prov.models = sortModels(st, pid, clean);
      if (!prov.manualPrimary && (!prov.models.includes(prov.primaryModel) || getPenalty(pid, prov.primaryModel))) prov.primaryModel = prov.models[0];
      if (!prov.manualFallback && (!prov.models.includes(prov.fallbackModel) || getPenalty(pid, prov.fallbackModel))) prov.fallbackModel = prov.models[1] || prov.models[0];
      if (window.saveGame) window.saveGame();
      if (window.renderAiSettingsUI) window.renderAiSettingsUI(st);
      const el2 = document.getElementById(`aiStatus_${pid}`);
      if (el2) el2.innerHTML = `<span class="ai-ok">✓ Загружено: ${prov.models.length}</span>`;
    } catch (e) {
      if (el) el.innerHTML = `<span class="ai-warn">✕ ${e.message}</span>`;
    }
  }

  async function testProvider(st, pid) {
    const prov = window.ensureAiConfig(st).find(p => p.id === pid);
    if (!prov || !prov.apiKey.trim()) return alert("Вставь API-ключ.");
    const m = (prov.primaryModel || prov.models[0] || "").trim();
    const el = document.getElementById(`aiStatus_${pid}`);
    if (el) el.innerHTML = `<span class="ai-warn">⚡ Проверка ${m}...</span>`;
    const t0 = performance.now();
    try {
      await callApi(pid, prov.apiKey.trim(), m, 'Ответь строго JSON: {"ok":true}', "Тест", 50);
      delete penalties[`${pid}::${m}`];
      if (el) el.innerHTML = `<span class="ai-ok">✓ ${m} (${Math.round(performance.now() - t0)} мс)</span>`;
    } catch (e) {
      setPenalty(st, pid, m, e.message);
      if (el) el.innerHTML = `<span class="ai-warn">✕ ${m}: ${e.message}</span>`;
    }
  }

  function rateLog(st, hero, idx, vote) {
    const entry = hero.logs[idx];
    if (!entry?.aiMeta) return;
    window.ensureAiConfig(st);
    const k = `${entry.aiMeta.providerId}::${entry.aiMeta.modelName}`;
    const prev = entry.userRating || 0;
    if (prev === 1) st.modelRatings[k] = (st.modelRatings[k] || 0) - 5;
    if (prev === -1) st.modelRatings[k] = (st.modelRatings[k] || 0) + 10;
    entry.userRating = prev === vote ? 0 : vote;
    if (entry.userRating === 1) st.modelRatings[k] = (st.modelRatings[k] || 0) + 5;
    if (entry.userRating === -1) {
      st.modelRatings[k] = (st.modelRatings[k] || 0) - 10;
      if (st.modelRatings[k] <= DEMOTE_LIMIT) autoReplaceModel(st, entry.aiMeta.providerId, entry.aiMeta.modelName);
    }
    if (window.saveGame) window.saveGame();
    if (window.renderStory) window.renderStory();
  }

  function initTapRating() {
    const s = document.createElement("style");
    s.textContent = `.msg.rateable{cursor:pointer}.msg-rb{float:right;font-size:11px;margin-left:6px}.msg-rbar{margin-top:8px;padding-top:6px;border-top:1px dashed var(--border);display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:11px;color:var(--text-muted)}.rbtn{background:var(--panel-light);border:1px solid var(--border);color:var(--text);padding:4px 9px;border-radius:6px;font-size:12px;cursor:pointer}.rbtn.lk{border-color:#2ecc71;color:#2ecc71}.rbtn.dl{border-color:#e74c3c;color:#e74c3c}`;
    document.head.appendChild(s);

    const feed = document.getElementById("storyFeed");
    if (!feed) return;
    const sync = () => {
      const st = window.state;
      const hero = st?.heroes?.find(h => h.id === st.activeHeroId) || st?.heroes?.[0];
      if (!hero) return;
      feed.querySelectorAll(".msg").forEach((node, idx) => {
        const entry = hero.logs[idx];
        if (!entry) return;
        if (!entry.aiMeta && lastMeta && (entry.type === "world" || entry.type === "hero-thought")) entry.aiMeta = { ...lastMeta };
        if (!entry.aiMeta || node.dataset.rb === "1") return;
        node.dataset.rb = "1";
        node.classList.add("rateable");
        if (entry.userRating) {
          const b = document.createElement("span");
          b.className = "msg-rb";
          b.textContent = entry.userRating === 1 ? "👍" : "👎";
          node.insertBefore(b, node.firstChild);
        }
        node.onclick = e => {
          if (e.target.closest(".rbtn")) return;
          const old = node.querySelector(".msg-rbar");
          if (old) return old.remove();
          feed.querySelectorAll(".msg-rbar").forEach(x => x.remove());
          const bar = document.createElement("div");
          bar.className = "msg-rbar";
          bar.innerHTML = `<span>🎭 ${entry.aiMeta.modelName}</span><div style="display:flex;gap:6px"><button type="button" class="rbtn ${entry.userRating === 1 ? "lk" : ""}" data-v="1">👍 Хорошо</button><button type="button" class="rbtn ${entry.userRating === -1 ? "dl" : ""}" data-v="-1">👎 Плохо</button></div>`;
          bar.querySelectorAll(".rbtn").forEach(b => b.onclick = ev => { ev.stopPropagation(); rateLog(st, hero, idx, +b.dataset.v); });
          node.appendChild(bar);
        };
      });
      lastMeta = null;
    };
    new MutationObserver(sync).observe(feed, { childList: true });
    sync();
  }

  window.ensureAiConfig = function(st) {
    if (typeof st.literaryPriority === "undefined") st.literaryPriority = true;
    if (!st.modelRatings) st.modelRatings = {};
    if (!Array.isArray(st.aiProviders) || !st.aiProviders.length) {
      st.aiProviders = JSON.parse(JSON.stringify(DEFAULTS));
      const g = st.aiProviders[0], gr = st.aiProviders[1], or = st.aiProviders[2];
      if (st.apiKey) g.apiKey = st.apiKey;
      if (st.model) { g.primaryModel = st.model; if (!g.models.includes(st.model)) g.models.unshift(st.model); }
      if (st.groqKey) gr.apiKey = st.groqKey;
      if (st.orKey) or.apiKey = st.orKey;
    }
    return st.aiProviders;
  };

  window.hasAnyActiveAiKey = st => window.ensureAiConfig(st).some(p => p.enabled && p.apiKey?.trim());
  window.clearAllAiPenalties = st => { Object.keys(penalties).forEach(k => delete penalties[k]); if (st && window.renderAiSettingsUI) window.renderAiSettingsUI(st); };

  window.executeCascadeAiTurn = async function(st, sys, usr) {
    const okQ = [], penQ = [];
    window.ensureAiConfig(st).forEach(p => {
      if (!p.enabled || !p.apiKey?.trim()) return;
      [...new Set([p.primaryModel, p.fallbackModel].map(x => (x || "").trim()).filter(Boolean))].forEach(m => {
        const item = { pid: p.id, pname: p.name, key: p.apiKey.trim(), m, score: getScore(st, p.id, m) };
        (getPenalty(p.id, m) ? penQ : okQ).push(item);
      });
    });
    if (st.literaryPriority) {
      okQ.sort((a, b) => b.score - a.score);
      penQ.sort((a, b) => b.score - a.score);
    }
    const plan = okQ.length ? [...okQ, ...penQ.slice(0, 1)] : penQ;
    const errs = [];
    for (const s of plan) {
      try {
        const rawText = await callApi(s.pid, s.key, s.m, sys, usr, 1000);
        delete penalties[`${s.pid}::${s.m}`];
        lastMeta = { providerId: s.pid, providerName: s.pname, modelName: s.m };
        return { ok: true, rawText, used: `${s.pname} (${s.m})` };
      } catch (e) {
        setPenalty(st, s.pid, s.m, e.message);
        errs.push(`[${s.pname}/${s.m}]: ${e.message}`);
      }
    }
    return { ok: false, errorsLog: errs };
  };

  window.AiCore = {
    getScore, sortModels, getPenalty, fetchModels, testProvider,
    getPenaltyCount: () => Object.keys(penalties).filter(k => getPenalty(...k.split("::"))).length
  };

  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", initTapRating) : initTapRating();
})();
