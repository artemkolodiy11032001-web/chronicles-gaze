// Микро-ядро шины событий (EventBus), реестр декларативных правил и DOM-хелпер «Хроники Взора 2.0»
(function() {
  const listeners = {};
  const jsonEffects = {};

  window.bus = {
    on(event, fn) {
      if (!listeners[event]) listeners[event] = [];
      listeners[event].push(fn);
      return () => { listeners[event] = listeners[event].filter(f => f !== fn); };
    },
    emit(event, payload) {
      (listeners[event] || []).forEach(fn => {
        try { fn(payload); } catch (e) { console.warn("[bus]", event, e); }
      });
    },
    registerAiEffect(fieldKey, handler) {
      jsonEffects[fieldKey] = handler;
    },
    applyAiEffects(st, parsedJson, ctx) {
      if (!parsedJson || typeof parsedJson !== "object") return;
      Object.entries(jsonEffects).forEach(([key, fn]) => {
        const val = parsedJson[key];
        if (val !== undefined && val !== null && val !== "" && val !== 0 && val !== false) {
          try { fn(st, val, parsedJson, ctx); } catch (e) { console.warn("[effect]", key, e); }
        }
      });
    }
  };

  // Чистый хелпер создания DOM-элементов без громоздких innerHTML
  window.el = function(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k === "className") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
      else node.setAttribute(k, v);
    });
    (Array.isArray(children) ? children : [children]).forEach(c => {
      if (c === null || c === undefined) return;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  };
})();
