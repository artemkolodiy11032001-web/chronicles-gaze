// Модуль интерактивной карты «Хроники Взора»
(function() {
  const WORLD_SIZE = 4000;
  const CENTER = 2000;

  const BIOMES = {
    plains: { name: "Равнины", color: "#dfd0b4", border: "#b8a37e", icon: "🌾" },
    forest: { name: "Леса", color: "#c2cfa8", border: "#8fa170", icon: "🌲" },
    mountains: { name: "Горы", color: "#c9bfb2", border: "#8f8375", icon: "⛰" },
    desert: { name: "Пустыня", color: "#e6cfa1", border: "#bfa36b", icon: "🏜" },
    swamp: { name: "Топи", color: "#b5bfa8", border: "#7d8a6e", icon: "🌿" },
    coast: { name: "Побережье", color: "#d6cca8", border: "#9c916b", icon: "⚓" }
  };

  const FACTIONS = [
    { id: "f1", name: "Королевство Валор", color: "rgba(74, 144, 226, 0.18)", stroke: "#4a90e2" },
    { id: "f2", name: "Вольные Земли", color: "rgba(39, 174, 96, 0.16)", stroke: "#27ae60" },
    { id: "f3", name: "Сумеречный Союз", color: "rgba(155, 89, 182, 0.18)", stroke: "#9b59b6" },
    { id: "f4", name: "Багряный Доминион", color: "rgba(192, 57, 43, 0.18)", stroke: "#c0392b" },
    { id: "f5", name: "Торговая Лига", color: "rgba(212, 175, 55, 0.20)", stroke: "#d4af37" }
  ];

  const cam = { x: CENTER - 200, y: CENTER - 200, size: 400, initialized: false };
  const drag = { active: false, moved: false, startX: 0, startY: 0, camX: 0, camY: 0, pinchDist: 0, pinchSize: 400 };

  function injectMapStyles() {
    if (document.getElementById("mapModuleStyles")) return;
    const style = document.createElement("style");
    style.id = "mapModuleStyles";
    style.textContent = `
      .map-container { touch-action: none; user-select: none; -webkit-user-select: none; }
      .map-controls { position: absolute; top: 10px; right: 10px; display: flex; flex-direction: column; gap: 6px; z-index: 15; }
      .map-ctrl-btn { width: 36px; height: 36px; border-radius: 10px; background: rgba(29, 25, 22, 0.92); border: 1px solid var(--gold-dim); color: var(--gold); font-size: 16px; font-weight: bold; display: flex; align-items: center; justify-content: center; cursor: pointer; box-shadow: 0 2px 6px rgba(0,0,0,0.5); }
      .map-ctrl-btn:active { background: var(--panel-light); transform: scale(0.95); }
      .loc-popup { position: absolute; bottom: 52px; left: 10px; right: 10px; background: rgba(29, 25, 22, 0.96); border: 1px solid var(--gold); border-radius: 10px; padding: 10px 12px; z-index: 20; display: none; flex-direction: column; gap: 4px; box-shadow: 0 4px 14px rgba(0,0,0,0.7); }
      .loc-popup.open { display: flex; }
      .loc-popup-head { display: flex; justify-content: space-between; align-items: center; }
      .loc-popup-title { color: var(--gold); font-weight: 700; font-size: 14px; }
      .loc-popup-close { background: none; border: none; color: var(--text-muted); font-size: 16px; cursor: pointer; padding: 0 4px; }
      .loc-popup-meta { font-size: 11px; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 6px; }
      .loc-popup-desc { font-size: 12px; color: var(--text); margin-top: 2px; line-height: 1.35; }
    `;
    document.head.appendChild(style);
  }

  function ensureWorldData(st) {
    if (!st.continents) st.continents = [];
    if (!st.factions) st.factions = JSON.parse(JSON.stringify(FACTIONS));

    // Миграция старых координат (0..400 -> около 2000)
    st.locations.forEach((loc, idx) => {
      if (loc.x < 600 && loc.y < 600 && !loc.migrated) {
        loc.x = CENTER + (loc.x - 180) * 1.4;
        loc.y = CENTER + (loc.y - 190) * 1.4;
        loc.migrated = true;
      }
      if (!loc.biome) {
        const n = (loc.name || "").toLowerCase();
        if (n.includes("лес") || n.includes("чащ") || n.includes("рощ")) loc.biome = "forest";
        else if (n.includes("гор") || n.includes("пик") || n.includes("хреб")) loc.biome = "mountains";
        else if (n.includes("пустын") || n.includes("песк") || n.includes("бархан")) loc.biome = "desert";
        else if (n.includes("порт") || n.includes("море") || n.includes("бухт") || n.includes("остров")) loc.biome = "coast";
        else if (n.includes("болот") || n.includes("топ")) loc.biome = "swamp";
        else loc.biome = idx === 0 ? "plains" : Object.keys(BIOMES)[idx % 5];
      }
      if (!loc.factionId && !loc.temporary) {
        loc.factionId = st.factions[0].id;
      }
      ensureContinentAt(st, loc.x, loc.y, loc.biome);
    });
  }

  function ensureContinentAt(st, x, y, primaryBiome) {
    const exists = st.continents.some(c => Math.hypot(c.cx - x, c.cy - y) < c.rx * 0.75);
    if (exists) return;

    const rx = 240 + Math.round(Math.random() * 140);
    const ry = 200 + Math.round(Math.random() * 130);
    const pts = [];
    const steps = 14;
    for (let i = 0; i < steps; i++) {
      const ang = (Math.PI * 2 * i) / steps;
      const jitter = 0.78 + Math.random() * 0.42;
      const px = Math.round(x + Math.cos(ang) * rx * jitter);
      const py = Math.round(y + Math.sin(ang) * ry * jitter);
      pts.push(`${px},${py}`);
    }
    const names = ["Астерия", "Нордгард", "Валтория", "Сумеречный берег", "Архипелаг Ветров", "Земли Зари", "Древний Кряж"];
    const name = st.continents.length === 0 ? "Материк Рассвета" : names[st.continents.length % names.length];
    st.continents.push({
      id: "cont_" + (st.continents.length + 1),
      name, cx: Math.round(x), cy: Math.round(y), rx, ry,
      biome: primaryBiome || "plains",
      polygon: pts.join(" ")
    });
  }

  function updateViewBox(svg) {
    cam.size = Math.max(160, Math.min(2200, cam.size));
    cam.x = Math.max(0, Math.min(WORLD_SIZE - cam.size, cam.x));
    cam.y = Math.max(0, Math.min(WORLD_SIZE - cam.size, cam.y));
    svg.setAttribute("viewBox", `${Math.round(cam.x)} ${Math.round(cam.y)} ${Math.round(cam.size)} ${Math.round(cam.size)}`);
  }

  function centerOnHero(st, svg) {
    const h = st.heroes.find(x => x.id === st.activeHeroId) || st.heroes[0];
    const loc = st.locations.find(l => l.id === h.locationId) || st.locations[0];
    if (!loc) return;
    cam.x = loc.x - cam.size / 2;
    cam.y = loc.y - cam.size / 2;
    updateViewBox(svg);
  }

  function setupInteractions(st, container, svg) {
    if (svg.dataset.bound === "1") return;
    svg.dataset.bound = "1";

    // Кнопки управления камерой
    const ctrls = document.createElement("div");
    ctrls.className = "map-controls";
    ctrls.innerHTML = `
      <button class="map-ctrl-btn" id="mapZoomIn" title="Приблизить">⊕</button>
      <button class="map-ctrl-btn" id="mapZoomOut" title="Отдалить">⊖</button>
      <button class="map-ctrl-btn" id="mapCenterHero" title="К герою">🎯</button>
    `;
    container.appendChild(ctrls);

    // Карточка локации (только просмотр, без приказов)
    const popup = document.createElement("div");
    popup.className = "loc-popup";
    popup.id = "locInfoPopup";
    popup.innerHTML = `
      <div class="loc-popup-head">
        <span class="loc-popup-title" id="locPopupTitle">Локация</span>
        <button class="loc-popup-close" id="locPopupClose">✕</button>
      </div>
      <div class="loc-popup-meta" id="locPopupMeta"></div>
      <div class="loc-popup-desc" id="locPopupDesc"></div>
    `;
    container.appendChild(popup);

    document.getElementById("locPopupClose").onclick = () => popup.classList.remove("open");
    document.getElementById("mapZoomIn").onclick = () => {
      const cx = cam.x + cam.size / 2, cy = cam.y + cam.size / 2;
      cam.size *= 0.78;
      cam.x = cx - cam.size / 2; cam.y = cy - cam.size / 2;
      updateViewBox(svg);
    };
    document.getElementById("mapZoomOut").onclick = () => {
      const cx = cam.x + cam.size / 2, cy = cam.y + cam.size / 2;
      cam.size *= 1.28;
      cam.x = cx - cam.size / 2; cam.y = cy - cam.size / 2;
      updateViewBox(svg);
    };
    document.getElementById("mapCenterHero").onclick = () => centerOnHero(window.state || st, svg);

    // Сенсорное перетаскивание и зум щипком
    svg.addEventListener("touchstart", e => {
      if (e.touches.length === 1) {
        drag.active = true; drag.moved = false;
        drag.startX = e.touches[0].clientX; drag.startY = e.touches[0].clientY;
        drag.camX = cam.x; drag.camY = cam.y;
      } else if (e.touches.length === 2) {
        drag.active = false;
        drag.pinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        drag.pinchSize = cam.size;
      }
    }, { passive: true });

    svg.addEventListener("touchmove", e => {
      const rect = svg.getBoundingClientRect();
      const scale = cam.size / Math.max(1, Math.min(rect.width, rect.height));
      if (e.touches.length === 1 && drag.active) {
        const dx = e.touches[0].clientX - drag.startX;
        const dy = e.touches[0].clientY - drag.startY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) drag.moved = true;
        cam.x = drag.camX - dx * scale;
        cam.y = drag.camY - dy * scale;
        updateViewBox(svg);
      } else if (e.touches.length === 2 && drag.pinchDist > 0) {
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const ratio = drag.pinchDist / Math.max(10, dist);
        const cx = cam.x + cam.size / 2, cy = cam.y + cam.size / 2;
        cam.size = drag.pinchSize * ratio;
        cam.x = cx - cam.size / 2; cam.y = cy - cam.size / 2;
        updateViewBox(svg);
      }
    }, { passive: true });

    svg.addEventListener("touchend", () => { drag.active = false; });

    // Поддержка мыши для теста на ПК
    svg.addEventListener("mousedown", e => {
      drag.active = true; drag.moved = false;
      drag.startX = e.clientX; drag.startY = e.clientY;
      drag.camX = cam.x; drag.camY = cam.y;
    });
    window.addEventListener("mousemove", e => {
      if (!drag.active) return;
      const rect = svg.getBoundingClientRect();
      const scale = cam.size / Math.max(1, Math.min(rect.width, rect.height));
      const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) drag.moved = true;
      cam.x = drag.camX - dx * scale;
      cam.y = drag.camY - dy * scale;
      updateViewBox(svg);
    });
    window.addEventListener("mouseup", () => { drag.active = false; });
    svg.addEventListener("wheel", e => {
      e.preventDefault();
      const cx = cam.x + cam.size / 2, cy = cam.y + cam.size / 2;
      cam.size *= e.deltaY > 0 ? 1.15 : 0.85;
      cam.x = cx - cam.size / 2; cam.y = cy - cam.size / 2;
      updateViewBox(svg);
    }, { passive: false });
  }

  function showLocationCard(st, loc) {
    const popup = document.getElementById("locInfoPopup");
    if (!popup) return;
    const b = BIOMES[loc.biome] || BIOMES.plains;
    const fac = (st.factions || []).find(f => f.id === loc.factionId);
    const heroesHere = st.heroes.filter(h => h.locationId === loc.id).map(h => h.name);

    document.getElementById("locPopupTitle").textContent = `${b.icon} ${loc.name}${loc.isRumor ? " (Слух)" : ""}`;
    document.getElementById("locPopupMeta").innerHTML = `
      <span>Биом: <strong>${b.name}</strong></span>
      <span>• Власть: <strong>${loc.temporary ? "Временный лагерь" : (fac ? fac.name : "Ничейные земли")}</strong></span>
    `;
    let desc = loc.isRumor
      ? "Непроверенные сведения из разговоров смертных. Чтобы изучить место, герой должен добраться туда по сюжету."
      : "Разведанная область мира.";
    if (heroesHere.length > 0) desc += ` Здесь находятся: ${heroesHere.join(", ")}.`;
    if (loc.temporary) desc += " Исчезнет при следующей перемотке времени.";
    document.getElementById("locPopupDesc").textContent = desc;
    popup.classList.add("open");
  }

  window.renderEnhancedMap = function(st) {
    injectMapStyles();
    ensureWorldData(st);

    const container = document.querySelector(".map-container");
    const svg = document.getElementById("worldMap");
    if (!container || !svg) return;

    setupInteractions(st, container, svg);

    if (!cam.initialized) {
      centerOnHero(st, svg);
      cam.initialized = true;
    } else {
      updateViewBox(svg);
    }

    let continentsHtml = "";
    st.continents.forEach(c => {
      const b = BIOMES[c.biome] || BIOMES.plains;
      continentsHtml += `<polygon points="${c.polygon}" fill="${b.color}" stroke="${b.border}" stroke-width="3" stroke-linejoin="round"/>`;
      continentsHtml += `<text x="${c.cx}" y="${c.cy - c.ry * 0.55}" text-anchor="middle" fill="#7a684d" font-size="13" font-style="italic" opacity="0.7">${c.name}</text>`;
    });

    let bordersHtml = "";
    st.locations.forEach(loc => {
      if (loc.temporary || loc.isRumor || !loc.factionId) return;
      const fac = st.factions.find(f => f.id === loc.factionId);
      if (!fac) return;
      bordersHtml += `<circle cx="${loc.x}" cy="${loc.y}" r="88" fill="${fac.color}" stroke="${fac.stroke}" stroke-width="1.5" stroke-dasharray="6,4"/>`;
    });

    let fogCirclesHtml = "";
    st.locations.forEach(loc => {
      fogCirclesHtml += `<circle cx="${loc.x}" cy="${loc.y}" r="${loc.isRumor ? 52 : 115}" fill="url(#fogGrad)"/>`;
    });

    let routesHtml = "";
    st.routes.forEach(rt => {
      const f = st.locations.find(l => l.id === rt.from), t = st.locations.find(l => l.id === rt.to);
      if (f && t) {
        routesHtml += `<line x1="${f.x}" y1="${f.y}" x2="${t.x}" y2="${t.y}" stroke="#5c4930" stroke-width="2.2" ${t.isRumor ? 'stroke-dasharray="5,5"' : ''}/>`;
      }
    });

    let locsHtml = "";
    st.locations.forEach(loc => {
      const b = BIOMES[loc.biome] || BIOMES.plains;
      const col = loc.isRumor ? "#6e5d47" : (loc.temporary ? "#a83228" : "#2e2418");
      locsHtml += `
        <g class="map-loc-node" data-loc-id="${loc.id}" style="cursor:pointer;">
          <circle cx="${loc.x}" cy="${loc.y}" r="14" fill="transparent"/>
          <circle cx="${loc.x}" cy="${loc.y}" r="6.5" fill="${col}" stroke="#fff" stroke-width="1.5"/>
          <text x="${loc.x}" y="${loc.y - 11}" text-anchor="middle" fill="#1e1710" font-size="11" font-weight="bold">${b.icon} ${loc.name}${loc.isRumor ? " (?)" : ""}</text>
        </g>`;
    });

    let heroesHtml = "";
    st.heroes.forEach((h, idx) => {
      const loc = st.locations.find(l => l.id === h.locationId) || st.locations[0];
      if (!loc) return;
      let hx = loc.x + idx * 14;
      let hy = loc.y + 12;
      if (h.travel && h.travel.toId) {
        const dest = st.locations.find(l => l.id === h.travel.toId);
        if (dest && h.travel.totalHours > 0) {
          const ratio = Math.min(0.92, Math.max(0.1, h.travel.spentHours / h.travel.totalHours));
          hx = Math.round(loc.x + (dest.x - loc.x) * ratio);
          hy = Math.round(loc.y + (dest.y - loc.y) * ratio);
        }
      }
      heroesHtml += `
        <circle cx="${hx}" cy="${hy}" r="5.5" fill="#d4af37" stroke="#000" stroke-width="1.2"/>
        <text x="${hx}" y="${hy + 13}" text-anchor="middle" fill="#7a4e00" font-size="10" font-weight="bold">${h.name}</text>`;
    });

    svg.innerHTML = `
      <defs>
        <radialGradient id="fogGrad">
          <stop offset="62%" stop-color="#ffffff" stop-opacity="1"/>
          <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
        </radialGradient>
        <pattern id="seaGrid" width="80" height="80" patternUnits="userSpaceOnUse">
          <path d="M 80 0 L 0 0 0 80" fill="none" stroke="#221d17" stroke-width="1"/>
        </pattern>
        <mask id="fogMask">
          <rect x="0" y="0" width="${WORLD_SIZE}" height="${WORLD_SIZE}" fill="black"/>
          ${fogCirclesHtml}
        </mask>
      </defs>
      <rect x="0" y="0" width="${WORLD_SIZE}" height="${WORLD_SIZE}" fill="#171410"/>
      <rect x="0" y="0" width="${WORLD_SIZE}" height="${WORLD_SIZE}" fill="url(#seaGrid)"/>
      <g mask="url(#fogMask)">
        <rect x="0" y="0" width="${WORLD_SIZE}" height="${WORLD_SIZE}" fill="#8fa3ad"/>
        ${continentsHtml}
        ${bordersHtml}
        ${routesHtml}
        ${locsHtml}
        ${heroesHtml}
      </g>
    `;

    svg.querySelectorAll(".map-loc-node").forEach(node => {
      node.addEventListener("click", e => {
        if (drag.moved) return;
        e.stopPropagation();
        const id = node.getAttribute("data-loc-id");
        const found = st.locations.find(l => l.id === id);
        if (found) showLocationCard(st, found);
      });
    });

    const legend = document.getElementById("mapLegend");
    if (legend) {
      legend.textContent = `Открыто мест: ${st.locations.length} • Континентов: ${st.continents.length}. Тяни пальцем, щипок — зум.`;
    }
  };

  window.discoverEnhancedLocation = function(st, hero, name, biomeHint, isRumor, temporary) {
    ensureWorldData(st);
    const existing = st.locations.find(l => l.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      if (!isRumor && existing.isRumor) existing.isRumor = false;
      if (!isRumor) hero.locationId = existing.id;
      return existing;
    }

    const base = st.locations.find(l => l.id === hero.locationId) || st.locations[0];
    const ang = Math.random() * Math.PI * 2;
    const dist = 85 + Math.random() * 65;
    const nx = Math.max(150, Math.min(WORLD_SIZE - 150, Math.round(base.x + Math.cos(ang) * dist)));
    const ny = Math.max(150, Math.min(WORLD_SIZE - 150, Math.round(base.y + Math.sin(ang) * dist)));

    const validBiomes = Object.keys(BIOMES);
    const biome = validBiomes.includes(biomeHint) ? biomeHint : validBiomes[Math.floor(Math.random() * validBiomes.length)];
    ensureContinentAt(st, nx, ny, biome);

    const newId = "loc" + (st.locations.length + 1) + "_" + Math.floor(Math.random() * 999);
    const facId = temporary ? null : (Math.random() < 0.7 ? base.factionId : st.factions[Math.floor(Math.random() * st.factions.length)].id);

    const newLoc = {
      id: newId, name, type: biome, biome, factionId: facId,
      x: nx, y: ny, isRumor: Boolean(isRumor), temporary: Boolean(temporary), migrated: true
    };
    st.locations.push(newLoc);
    st.routes.push({ from: base.id, to: newId });
    if (!isRumor) hero.locationId = newId;
    return newLoc;
  };

  window.shiftBordersOnEraChange = function(st) {
    ensureWorldData(st);
    st.locations.forEach(loc => {
      if (!loc.temporary && !loc.isRumor && Math.random() < 0.45) {
        const nextFac = st.factions[Math.floor(Math.random() * st.factions.length)];
        loc.factionId = nextFac.id;
      }
    });
  };
})();
