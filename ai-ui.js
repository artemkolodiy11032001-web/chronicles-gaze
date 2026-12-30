// Интерфейс настроек провайдеров ИИ и рейтинга литературности для «Хроники Взора»
(function() {
  function injectStyles() {
    if (document.getElementById("aiUiStyles")) return;
    const s = document.createElement("style");
    s.id = "aiUiStyles";
    s.textContent = `
      .ai-card{background:var(--bg);border:1px solid var(--border);border-radius:9px;padding:10px;display:flex;flex-direction:column;gap:8px}
      .ai-card.off{opacity:.55}
      .ai-head{display:flex;justify-content:space-between;align-items:center;gap:6px}
      .ai-title{font-size:13px;font-weight:700;color:var(--gold);display:flex;align-items:center;gap:6px}
      .ai-acts{display:flex;gap:4px;align-items:center}
      .ai-btn{background:var(--panel-light);border:1px solid var(--border);color:var(--text);padding:4px 7px;border-radius:6px;font-size:11px;cursor:pointer}
      .ai-btn:disabled{opacity:.35;cursor:default}
      .ai-btn.gold{border-color:var(--gold-dim);color:var(--gold)}
      .ai-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}
      .ai-fld{display:flex;flex-direction:column;gap:3px}
      .ai-fhead{display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted)}
      .ai-lnk{background:none;border:none;color:var(--accent-blue);font-size:11px;cursor:pointer}
      .ai-stat{font-size:11px;color:var(--text-muted);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px}
      .ai-ok{color:#2ecc71}.ai-warn{color:#e67e22}
      .ai-ban{background:rgba(212,175,55,.1);border:1px solid var(--gold-dim);border-radius:8px;padding:8px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px}
    `;
    document.head.appendChild(s);
  }

  function slotHtml(st, p, slot, idx) {
    const isP = slot === "primary";
    const val = isP ? p.primaryModel : p.fallbackModel;
    const man = isP ? p.manualPrimary : p.manualFallback;
    const list = window.AiCore.sortModels(st, p.id, [val, ...(p.models || [])].filter(Boolean));
    const opts = list.map(m => {
      const star = window.AiCore.getScore(st, p.id, m) >= 85 ? "★ " : "";
      return `<option value="${m.replace(/"/g, "&quot;")}" ${m === val ? "selected" : ""}>${star}${m}</option>`;
    }).join("");
    return `<div class="ai-fld"><div class="ai-fhead"><span>${isP ? "Основная:" : "Резервная:"}</span><button type="button" class="ai-lnk" data-act="man" data-i="${idx}" data-s="${slot}">${man ? "📋 Список" : "✎ Ручной"}</button></div>${man ? `<input type="text" class="ai-minp" data-i="${idx}" data-s="${slot}" value="${(val || "").replace(/"/g, "&quot;")}">` : `<select class="ai-msel" data-i="${idx}" data-s="${slot}">${opts}</select>`}</div>`;
  }

  window.renderAiSettingsUI = function(st) {
    injectStyles();
    const box = document.getElementById("aiProvidersContainer");
    if (!box || !window.AiCore) return;
    const list = window.ensureAiConfig(st);
    box.innerHTML = "";

    const ban = document.createElement("div");
    ban.className = "ai-ban";
    ban.innerHTML = `<div><strong style="color:var(--gold);display:block">🎭 Приоритет по литературности</strong><span style="font-size:11px;color:var(--text-muted)">Лучший рассказчик из всех 3 списков + твои 👍/👎</span></div><input type="checkbox" id="litToggle" ${st.literaryPriority ? "checked" : ""} style="width:18px;height:18px;accent-color:var(--gold)">`;
    box.appendChild(ban);
    ban.querySelector("#litToggle").onchange = e => { st.literaryPriority = e.target.checked; if (window.saveGame) window.saveGame(); };

    const penCnt = window.AiCore.getPenaltyCount();
    const ratCnt = Object.keys(st.modelRatings || {}).length;
    if (penCnt > 0 || ratCnt > 0) {
      const wb = document.createElement("div");
      wb.style.cssText = "display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;background:rgba(230,126,34,.12);border:1px solid #e67e22;border-radius:8px;padding:6px 10px;font-size:11px;color:#f39c12";
      wb.innerHTML = `<span>${penCnt ? `⏳ В карантине: ${penCnt}` : `👍 Оценено: ${ratCnt}`}</span><div style="display:flex;gap:6px">${penCnt ? `<button type="button" class="ai-btn" id="clrPen">Сброс штрафов</button>` : ""}${ratCnt ? `<button type="button" class="ai-btn" id="clrRat">Сброс 👍/👎</button>` : ""}</div>`;
      box.appendChild(wb);
      if (wb.querySelector("#clrPen")) wb.querySelector("#clrPen").onclick = () => window.clearAllAiPenalties(st);
      if (wb.querySelector("#clrRat")) wb.querySelector("#clrRat").onclick = () => { st.modelRatings = {}; if (window.saveGame) window.saveGame(); window.renderAiSettingsUI(st); };
    }

    list.forEach((p, idx) => {
      const card = document.createElement("div");
      card.className = `ai-card ${p.enabled ? "" : "off"}`;
      const p1 = window.AiCore.getPenalty(p.id, p.primaryModel);
      let stat = p.apiKey ? `<span class="ai-ok">● Готов</span>` : `<span>Нет ключа</span>`;
      if (p1) stat = `<span class="ai-warn">⏳ Штраф (${Math.max(1, Math.ceil((p1.until - Date.now()) / 60000))} мин.): ${p1.reason}</span>`;

      card.innerHTML = `
        <div class="ai-head">
          <div class="ai-title"><input type="checkbox" data-act="en" data-i="${idx}" ${p.enabled ? "checked" : ""}><span>#${idx + 1} ${p.name}</span></div>
          <div class="ai-acts">
            <button type="button" class="ai-btn" data-act="up" data-i="${idx}" ${idx === 0 ? "disabled" : ""}>▲</button>
            <button type="button" class="ai-btn" data-act="dn" data-i="${idx}" ${idx === list.length - 1 ? "disabled" : ""}>▼</button>
            <button type="button" class="ai-btn gold" data-act="ld" data-id="${p.id}">🔄 Модели</button>
            <button type="button" class="ai-btn" data-act="ts" data-id="${p.id}">⚡ Тест</button>
          </div>
        </div>
        <input type="text" class="secret-field ai-kinp" data-i="${idx}" autocomplete="off" spellcheck="false" value="${(p.apiKey || "").replace(/"/g, "&quot;")}" placeholder="API-ключ...">
        <div class="ai-grid">${slotHtml(st, p, "primary", idx)}${slotHtml(st, p, "fallback", idx)}</div>
        <div class="ai-stat"><span id="aiStatus_${p.id}">${stat}</span>${p.id === "openrouter" ? `<label style="display:flex;align-items:center;gap:4px"><input type="checkbox" data-act="fr" data-i="${idx}" ${p.onlyFree ? "checked" : ""}>Только :free</label>` : ""}</div>`;
      box.appendChild(card);
    });

    box.querySelectorAll(".ai-kinp").forEach(el => el.oninput = e => { list[+e.target.dataset.i].apiKey = e.target.value.trim(); });
    box.querySelectorAll(".ai-msel,.ai-minp").forEach(el => {
      el[el.tagName === "SELECT" ? "onchange" : "oninput"] = e => {
        const i = +e.target.dataset.i;
        if (e.target.dataset.s === "primary") list[i].primaryModel = e.target.value.trim();
        else list[i].fallbackModel = e.target.value.trim();
      };
    });
    box.querySelectorAll("[data-act]").forEach(b => b.onclick = () => {
      const a = b.dataset.act, i = +b.dataset.i, id = b.dataset.id;
      if (a === "en") { list[i].enabled = b.checked; window.renderAiSettingsUI(st); }
      else if (a === "fr") { list[i].onlyFree = b.checked; if (list[i].apiKey) window.AiCore.fetchModels(st, list[i].id); }
      else if (a === "up" && i > 0) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; window.renderAiSettingsUI(st); }
      else if (a === "dn" && i < list.length - 1) { [list[i + 1], list[i]] = [list[i], list[i + 1]]; window.renderAiSettingsUI(st); }
      else if (a === "man") {
        if (b.dataset.s === "primary") list[i].manualPrimary = !list[i].manualPrimary;
        else list[i].manualFallback = !list[i].manualFallback;
        window.renderAiSettingsUI(st);
      }
      else if (a === "ld") window.AiCore.fetchModels(st, id);
      else if (a === "ts") window.AiCore.testProvider(st, id);
    });
  };
})();
