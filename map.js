// Модуль рельефной карты «Живой атлас», многослойных ареалов и «Экологии выживания» «Хроники Взора 2.0»
(function() {
  const WORLD_SIZE = 3200;
  const CENTER = 1600;

  const BIOMES = {
    plains: { name: "Равнины", color: "#dcd0b4", border: "#b39e7a", icon: "🌾" },
    forest: { name: "Леса", color: "#bfd0a3", border: "#889e69", icon: "🌲" },
    mountains: { name: "Горы", color: "#c4b9ac", border: "#8a7e70", icon: "⛰" },
    desert: { name: "Пустыня", color: "#e6cfa1", border: "#bfa36b", icon: "🏜" },
    swamp: { name: "Топи", color: "#b0bda3", border: "#778568", icon: "🌿" },
    coast: { name: "Побережье", color: "#d6cca8", border: "#9c916b", icon: "⚓" }
  };

  const LAYER_STYLES = {
    civilization: { label: "Цивилизация", dash: "none", width: 2 },
    wild: { label: "Дикий ареал", dash: "6,4", width: 1.8 },
    underground: { label: "Подземье / Руины", dash: "2,4", width: 1.8 },
    shadow: { label: "Теневая сеть", dash: "8,3,2,3", width: 1.5 }
  };

  const cam = { x: CENTER - 240, y: CENTER - 240, size: 480, initialized: false };
  const drag = { active: false, moved: false, startX: 0, startY: 0, camX: 0, camY: 0, pinchDist: 0, pinchSize: 480 };

  function injectMapStyles() {
    if (document.getElementById("map2Styles")) return;
    const st = document.createElement("style");
    st.id = "map2Styles";
    st.textContent = `
      .map-hud { position: absolute; top: 8px; left: 8px; right: 52px; display: flex; gap: 4px; flex-wrap: wrap; z-index: 15; pointer-events: none; }
      .map-pill { pointer-events: auto; background: rgba(29,25,22,0.92); border: 1px solid var(--border); color: var(--text); padding: 4px 8px; border-radius: 8px; font-size: 11px; cursor: pointer; }
      .map-pill.active { border-color: var(--gold); color: var(--gold); }
      .map-ctrls { position: absolute; top: 8px; right: 8px; display: flex; flex-direction: column; gap: 6px; z-index: 15; }
      .map-btn { width: 34px; height: 34px; border-radius: 9px; background: rgba(29,25,22,0.92); border: 1px solid var(--gold-dim); color: var(--gold); font-size: 15px; font-weight: 700; display: flex; align-items: center; justify-content: center; cursor: pointer; }
      .map-card { position: absolute; bottom: 8px; left: 8px; right: 8px; background: rgba(24,20,17,0.96); border: 1px solid var(--gold); border-radius: 10px; padding: 10px; z-index: 20; display: none; flex-direction: column; gap: 4px; max-height: 45%; overflow-y: auto; }
      .map-card.open { display: flex; }
    `;
    document.head.appendChild(st);
  }

  function makeSmoothLandmass(cx, cy, rx, ry, seedOffset = 0) {
    const pts = [];
    const steps = 18;
    for (let i = 0; i < steps; i++) {
      const a = (Math.PI * 2 * i) / steps;
      const wave = 0.82 + 0.22 * Math.sin(a * 3 + seedOffset) + 0.12 * Math.cos(a * 5 - seedOffset);
      pts.push({ x: Math.round(cx + Math.cos(a) * rx * wave), y: Math.round(cy + Math.sin(a) * ry * wave) });
    }
    return pts;
  }

  function pointsToSmoothPath(pts) {
    if (!pts || pts.length < 3) return "";
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % pts.length];
      const mx = Math.round((p1.x + p2.x) / 2);
      const my = Math.round((p1.y + p2.y) / 2);
      d += ` Q ${p1.x} ${p1.y} ${mx} ${my}`;
    }
    return d + " Z";
  }

  window.ensureMapData = function(st) {
    if (!st.mapFilters) st.mapFilters = { wild: true, underground: true, shadow: false };
    if (!st.worldMap) {
      const landPts = makeSmoothLandmass(CENTER, CENTER, 520, 440, 1.2);
      const ridge = [
        { x: CENTER - 140, y: CENTER - 260 },
        { x: CENTER - 40, y: CENTER - 160 },
        { x: CENTER + 60, y: CENTER - 80 },
        { x: CENTER + 180, y: CENTER - 120 }
      ];
      const river = [
        { x: CENTER - 40, y: CENTER - 160 },
        { x: CENTER - 20, y: CENTER - 40 },
        { x: CENTER + 25, y: CENTER + 90 },
        { x: CENTER + 60, y: CENTER + 260 },
        { x: CENTER + 85, y: CENTER + 410 }
      ];
      st.worldMap = {
        landmasses: [{ id: "lm_1", name: "Континент Астерия", points: landPts }],
        ridges: [{ id: "rg_1", name: "Северный Хребет", points: ridge }],
        rivers: [{ id: "rv_1", name: "Серебряная Река", points: river }],
        locations: [
          {
            id: "loc_port", name: "Порт Аркадия", biome: "coast", kind: "port",
            x: CENTER + 85, y: CENTER + 385, minLv: 1, maxLv: 12, factionId: "f_league",
            status: "Процветает", garrisonLv: 18,
            objects: ["Гильдия Авантюристов", "Таверна «Солёный якорь»", "Кузница", "Рынок", "Портовые доки"]
          },
          {
            id: "loc_village", name: "Речной Брод", biome: "plains", kind: "village",
            x: CENTER + 15, y: CENTER + 70, minLv: 1, maxLv: 8, factionId: "f_valor",
            status: "Укреплён частоколом", garrisonLv: 10,
            objects: ["Трактир «Сломанный щит»", "Лавка травника", "Сторожевая башня", "Старый мост"]
          },
          {
            id: "loc_fort", name: "Форт Перевал", biome: "mountains", kind: "fort",
            x: CENTER - 35, y: CENTER - 145, minLv: 12, maxLv: 25, factionId: "f_valor",
            status: "Боевая готовность", garrisonLv: 26,
            objects: ["Казармы гарнизона", "Арсенал", "Сигнальная башня", "Горные врата"]
          },
          {
            id: "loc_lair_gob", name: "Пещеры Кривого Клыка", biome: "forest", kind: "lair",
            x: CENTER - 170, y: CENTER + 30, minLv: 4, maxLv: 10, factionId: "f_goblin_kfang",
            status: "Активное логово", garrisonLv: 10,
            objects: ["Замаскированный лаз", "Караульный грот", "Тронный зал вожака", "Склад награбленного"]
          },
          {
            id: "loc_rift", name: "Разлом Пепельного Пика", biome: "mountains", kind: "rift",
            x: CENTER + 185, y: CENTER - 135, minLv: 45, maxLv: 75, factionId: "f_abyss",
            status: "Очаг высокого давления", garrisonLv: 70,
            objects: ["Край разлома", "Кристаллические жилы", "Гнездо Древней Виверны"]
          }
        ],
        routes: [
          { from: "loc_port", to: "loc_village", danger: "low" },
          { from: "loc_village", to: "loc_fort", danger: "medium" }
        ],
        areas: [
          {
            id: "ar_valor", name: "Владения Королевства Валор", factionId: "f_valor",
            layer: "civilization", mode: "settled", cx: CENTER - 10, cy: CENTER - 30, rx: 230, ry: 220,
            color: "rgba(74, 144, 226, 0.14)", stroke: "#4a90e2", minLv: 1, maxLv: 20,
            population: 500, maxPopulation: 500, pressure: 15, alertLevel: 0, coreLocId: "loc_fort"
          },
          {
            id: "ar_goblins", name: "Охотничьи угодья племени Кривого Клыка", factionId: "f_goblin_kfang",
            layer: "wild", mode: "settled", cx: CENTER - 165, cy: CENTER + 40, rx: 125, ry: 110,
            color: "rgba(230, 126, 34, 0.18)", stroke: "#e67e22", minLv: 4, maxLv: 10,
            population: 92, maxPopulation: 100, pressure: 48, alertLevel: 0, coreLocId: "loc_lair_gob",
            note: "Вытеснены с северных гор; присматриваются к лесам у Речного Брода."
          },
          {
            id: "ar_wolves", name: "Кочевая стая Пепельных Волков", factionId: "f_beasts",
            layer: "wild", mode: "nomadic", cx: CENTER + 135, cy: CENTER + 140, rx: 110, ry: 95,
            color: "rgba(155, 89, 182, 0.16)", stroke: "#9b59b6", minLv: 3, maxLv: 7,
            population: 28, maxPopulation: 35, pressure: 20, alertLevel: 0, coreLocId: null,
            note: "Кочующая стая без постоянного логова."
          },
          {
            id: "ar_kobolds", name: "Подземные штольни кобольдов", factionId: "f_kobolds",
            layer: "underground", mode: "settled", cx: CENTER + 20, cy: CENTER + 65, rx: 95, ry: 85,
            color: "rgba(149, 165, 166, 0.15)", stroke: "#95a5a6", minLv: 6, maxLv: 14,
            population: 65, maxPopulation: 80, pressure: 10, alertLevel: 0, coreLocId: null,
            note: "Скрытый подземный ярус под долиной Речного Брода."
          }
        ]
      };
    }
    if (!st.partyLocationId || !st.worldMap.locations.some(l => l.id === st.partyLocationId)) {
      st.partyLocationId = st.worldMap.locations[1] ? st.worldMap.locations[1].id : st.worldMap.locations[0].id;
    }
  };

  window.getAreasAtPoint = function(st, x, y) {
    window.ensureMapData(st);
    return (st.worldMap.areas || []).filter(a => {
      const dx = (x - a.cx) / Math.max(20, a.rx);
      const dy = (y - a.cy) / Math.max(20, a.ry);
      return (dx * dx + dy * dy) <= 1.05;
    });
  };

  window.getGeoContextForAi = function(st) {
    window.ensureMapData(st);
    const wm = st.worldMap;
    const cur = wm.locations.find(l => l.id === st.partyLocationId) || wm.locations[0];
    const activeAreas = window.getAreasAtPoint(st, cur.x, cur.y);

    const others = wm.locations
      .filter(l => l.id !== cur.id)
      .map(l => {
        const dx = l.x - cur.x, dy = l.y - cur.y;
        const dist = Math.hypot(dx, dy);
        const hrs = Math.max(1, Math.round(dist / 35));
        const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "восток" : "запад") : (dy > 0 ? "юг" : "север");
        return { dist, text: `${l.name} (${dir}, ~${hrs} ч. пути, угроза Lv.${l.minLv}-${l.maxLv}, статус: ${l.status})` };
      })
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 3)
      .map(x => x.text);

    const areasText = activeAreas.length > 0
      ? activeAreas.map(a => `${a.name} [слой: ${a.layer}, Lv.${a.minLv}-${a.maxLv}, популяция ~${a.population}, давление: ${a.pressure}%]`).join("; ")
      : "нейтральная дикая местность";

    const objs = (cur.objects || []).slice(0, 5).join(", ");
    return `ТЕКУЩАЯ ЛОКАЦИЯ: ${cur.name} (${BIOMES[cur.biome]?.name || cur.biome}, угроза Lv.${cur.minLv}-${cur.maxLv}, статус: ${cur.status}).
Объекты внутри: ${objs || "открытая местность"}.
Наложенные ареалы в этой точке: ${areasText}.
Ближайшие ориентиры (до 3): ${others.join("; ") || "нет"}.`;
  };

  function updateViewBox(svg) {
    cam.size = Math.max(220, Math.min(2400, cam.size));
    cam.x = Math.max(0, Math.min(WORLD_SIZE - cam.size, cam.x));
    cam.y = Math.max(0, Math.min(WORLD_SIZE - cam.size, cam.y));
    svg.setAttribute("viewBox", `${Math.round(cam.x)} ${Math.round(cam.y)} ${Math.round(cam.size)} ${Math.round(cam.size)}`);
  }

  function centerOnParty(st, svg) {
    const cur = st.worldMap.locations.find(l => l.id === st.partyLocationId) || st.worldMap.locations[0];
    if (!cur) return;
    cam.x = cur.x - cam.size / 2;
    cam.y = cur.y - cam.size / 2;
    updateViewBox(svg);
  }

  function bindMapInteractions(st, container, svg) {
    if (svg.dataset.bound === "1") return;
    svg.dataset.bound = "1";

    const hud = document.createElement("div");
    hud.className = "map-hud";
    hud.innerHTML = `
      <button class="map-pill active" id="fltWild">🐺 Дикие</button>
      <button class="map-pill active" id="fltUnder">⛏ Подземье</button>
      <button class="map-pill" id="fltShadow">👁 Тень</button>
      <button class="map-pill active" id="btnScoutRegion" style="border-color:var(--gold);">🧭 Разведать сектор</button>
    `;
    container.appendChild(hud);

    const toggleFilter = (key, btnId) => {
      const s = window.state;
      s.mapFilters[key] = !s.mapFilters[key];
      document.getElementById(btnId).classList.toggle("active", s.mapFilters[key]);
      window.renderWorldMap(s);
    };
    document.getElementById("fltWild").onclick = () => toggleFilter("wild", "fltWild");
    document.getElementById("fltUnder").onclick = () => toggleFilter("underground", "fltUnder");
    document.getElementById("fltShadow").onclick = () => toggleFilter("shadow", "fltShadow");
    document.getElementById("btnScoutRegion").onclick = () => {
      if (typeof window.generateMapRegion === "function") window.generateMapRegion();
    };

    const ctrls = document.createElement("div");
    ctrls.className = "map-ctrls";
    ctrls.innerHTML = `
      <button class="map-btn" id="mZoomIn">⊕</button>
      <button class="map-btn" id="mZoomOut">⊖</button>
      <button class="map-btn" id="mCenter">🎯</button>
    `;
    container.appendChild(ctrls);

    const card = document.createElement("div");
    card.className = "map-card";
    card.id = "mapInspectCard";
    container.appendChild(card);

    document.getElementById("mZoomIn").onclick = () => {
      const cx = cam.x + cam.size / 2, cy = cam.y + cam.size / 2;
      cam.size *= 0.78; cam.x = cx - cam.size / 2; cam.y = cy - cam.size / 2;
      updateViewBox(svg); window.renderWorldMap(window.state);
    };
    document.getElementById("mZoomOut").onclick = () => {
      const cx = cam.x + cam.size / 2, cy = cam.y + cam.size / 2;
      cam.size *= 1.28; cam.x = cx - cam.size / 2; cam.y = cy - cam.size / 2;
      updateViewBox(svg); window.renderWorldMap(window.state);
    };
    document.getElementById("mCenter").onclick = () => centerOnParty(window.state, svg);

    svg.addEventListener("touchstart", e => {
      if (e.touches.length === 1) {
        drag.active = true; drag.moved = false;
        drag.startX = e.touches[0].clientX; drag.startY = e.touches[0].clientY;
        drag.camX = cam.x; drag.camY = cam.y;
      } else if (e.touches.length === 2) {
        drag.active = false;
        drag.pinchDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        drag.pinchSize = cam.size;
      }
    }, { passive: true });

    svg.addEventListener("touchmove", e => {
      const rect = svg.getBoundingClientRect();
      const sc = cam.size / Math.max(1, Math.min(rect.width, rect.height));
      if (e.touches.length === 1 && drag.active) {
        const dx = e.touches[0].clientX - drag.startX, dy = e.touches[0].clientY - drag.startY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) drag.moved = true;
        cam.x = drag.camX - dx * sc; cam.y = drag.camY - dy * sc;
        updateViewBox(svg);
      } else if (e.touches.length === 2 && drag.pinchDist > 0) {
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        const cx = cam.x + cam.size / 2, cy = cam.y + cam.size / 2;
        cam.size = drag.pinchSize * (drag.pinchDist / Math.max(10, d));
        cam.x = cx - cam.size / 2; cam.y = cy - cam.size / 2;
        updateViewBox(svg);
      }
    }, { passive: true });

    svg.addEventListener("touchend", () => { drag.active = false; });
    svg.addEventListener("mousedown", e => {
      drag.active = true; drag.moved = false;
      drag.startX = e.clientX; drag.startY = e.clientY;
      drag.camX = cam.x; drag.camY = cam.y;
    });
    window.addEventListener("mousemove", e => {
      if (!drag.active) return;
      const rect = svg.getBoundingClientRect();
      const sc = cam.size / Math.max(1, Math.min(rect.width, rect.height));
      const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) drag.moved = true;
      cam.x = drag.camX - dx * sc; cam.y = drag.camY - dy * sc;
      updateViewBox(svg);
    });
    window.addEventListener("mouseup", () => { drag.active = false; });
  }

  function openLocationInspect(st, loc) {
    const card = document.getElementById("mapInspectCard");
    if (!card) return;
    const areas = window.getAreasAtPoint(st, loc.x, loc.y);
    const isHere = st.partyLocationId === loc.id;
    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <strong style="color:var(--gold); font-size:13px;">${BIOMES[loc.biome]?.icon || "📍"} ${loc.name} (Lv.${loc.minLv}–${loc.maxLv})</strong>
        <button class="icon-btn" onclick="document.getElementById('mapInspectCard').classList.remove('open')">✕</button>
      </div>
      <div style="font-size:11px; color:var(--text-muted);">Статус: <b>${loc.status}</b> • Гарнизон/защита: Lv.${loc.garrisonLv || loc.maxLv}</div>
      <div style="font-size:11px;">Объекты: ${(loc.objects || []).join(", ") || "нет"}</div>
      ${areas.length > 0 ? `<div style="font-size:11px; color:#e67e22;">Ареалы здесь: ${areas.map(a => `${a.name} (~${a.population} ос., давл. ${a.pressure}%)`).join(" | ")}</div>` : ""}
      ${!isHere ? `<button class="send-btn" style="padding:6px; margin-top:4px;" onclick="travelPartyTo('${loc.id}')">🧭 Отправиться сюда</button>` : `<div style="font-size:11px; color:#2ecc71;">✔ Отряд находится здесь</div>`}
    `;
    card.classList.add("open");
  }

  window.travelPartyTo = function(locId) {
    const st = window.state;
    const cur = st.worldMap.locations.find(l => l.id === st.partyLocationId);
    const dest = st.worldMap.locations.find(l => l.id === locId);
    if (!cur || !dest || cur.id === dest.id) return;
    const hrs = Math.max(1, Math.round(Math.hypot(dest.x - cur.x, dest.y - cur.y) / 35));
    if (typeof window.pushUndo === "function") window.pushUndo();
    st.partyLocationId = dest.id;
    document.getElementById("mapInspectCard")?.classList.remove("open");
    if (typeof window.advanceWorldTime === "function") window.advanceWorldTime(st, hrs * 60);
    if (typeof window.addLogEntry === "function") {
      window.addLogEntry(st, "system", `🧭 Отряд совершил переход: ${cur.name} → ${dest.name} (${hrs} ч. пути).`);
    }
    window.saveGame && window.saveGame();
    window.renderAll && window.renderAll();
  };

  window.renderWorldMap = function(st) {
    injectMapStyles();
    window.ensureMapData(st);
    const container = document.getElementById("mapContainer");
    const svg = document.getElementById("worldMap");
    if (!container || !svg) return;
    bindMapInteractions(st, container, svg);
    if (!cam.initialized) { centerOnParty(st, svg); cam.initialized = true; }
    else updateViewBox(svg);

    const wm = st.worldMap;
    const showDetails = cam.size < 1100;

    const landSvg = wm.landmasses.map(lm => {
      const path = pointsToSmoothPath(lm.points);
      return `<path d="${path}" fill="#2b4c5e" stroke="#4a7c96" stroke-width="18" opacity="0.5"/>
              <path d="${path}" fill="#dfd2b5" stroke="#9e8963" stroke-width="3"/>`;
    }).join("");

    const riversSvg = wm.rivers.map(rv => {
      const d = "M " + rv.points.map(p => `${p.x} ${p.y}`).join(" L ");
      return `<path d="${d}" fill="none" stroke="#4b89ac" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
    }).join("");

    const ridgesSvg = wm.ridges.map(rg => {
      return rg.points.map(p => `<text x="${p.x}" y="${p.y}" text-anchor="middle" font-size="22" fill="#6e6254">⛰</text>`).join("");
    }).join("");

    const areasSvg = wm.areas.map(a => {
      if (a.layer !== "civilization" && !st.mapFilters[a.layer]) return "";
      const ls = LAYER_STYLES[a.layer] || LAYER_STYLES.wild;
      const lbl = showDetails ? `<text x="${a.cx}" y="${a.cy - a.ry - 4}" text-anchor="middle" font-size="10" fill="${a.stroke}" font-weight="600">${a.name} (${a.population})</text>` : "";
      return `<ellipse cx="${a.cx}" cy="${a.cy}" rx="${a.rx}" ry="${a.ry}" fill="${a.color}" stroke="${a.stroke}" stroke-width="${ls.width}" stroke-dasharray="${ls.dash}"/>${lbl}`;
    }).join("");

    const routesSvg = wm.routes.map(rt => {
      const f = wm.locations.find(l => l.id === rt.from), t = wm.locations.find(l => l.id === rt.to);
      if (!f || !t) return "";
      const mx = Math.round((f.x + t.x) / 2 + 18), my = Math.round((f.y + t.y) / 2 - 14);
      return `<path d="M ${f.x} ${f.y} Q ${mx} ${my} ${t.x} ${t.y}" fill="none" stroke="#6b5335" stroke-width="2.2" stroke-dasharray="5,4"/>`;
    }).join("");

    const locsSvg = wm.locations.map(loc => {
      const b = BIOMES[loc.biome] || BIOMES.plains;
      const isCur = loc.id === st.partyLocationId;
      const sub = showDetails ? `<text x="${loc.x}" y="${loc.y - 12}" text-anchor="middle" font-size="11" font-weight="700" fill="#1e160d">${b.icon} ${loc.name} [Lv.${loc.minLv}-${loc.maxLv}]</text>` : "";
      return `<g class="wm-loc" data-id="${loc.id}" style="cursor:pointer;">
        <circle cx="${loc.x}" cy="${loc.y}" r="16" fill="transparent"/>
        <circle cx="${loc.x}" cy="${loc.y}" r="${isCur ? 8 : 6}" fill="${isCur ? "#d4af37" : "#2b2015"}" stroke="#fff" stroke-width="1.6"/>
        ${sub}
      </g>`;
    }).join("");

    const curLoc = wm.locations.find(l => l.id === st.partyLocationId) || wm.locations[0];
    const perBonus = (window.getActiveLeader ? (window.getActiveLeader(st).stats.per || 10) : 10) * 14;
    const fogSpots = wm.locations.map(l => `<circle cx="${l.x}" cy="${l.y}" r="${l.id === curLoc.id ? 190 + perBonus : 145}" fill="url(#wmFog)"/>`).join("");

    svg.innerHTML = `
      <defs>
        <radialGradient id="wmFog">
          <stop offset="68%" stop-color="#fff" stop-opacity="1"/>
          <stop offset="100%" stop-color="#000" stop-opacity="0"/>
        </radialGradient>
        <mask id="wmMask">
          <rect x="0" y="0" width="${WORLD_SIZE}" height="${WORLD_SIZE}" fill="black"/>
          ${fogSpots}
        </mask>
      </defs>
      <rect x="0" y="0" width="${WORLD_SIZE}" height="${WORLD_SIZE}" fill="#14191d"/>
      <g mask="url(#wmMask)">
        <rect x="0" y="0" width="${WORLD_SIZE}" height="${WORLD_SIZE}" fill="#1e3847"/>
        ${landSvg}${riversSvg}${ridgesSvg}${areasSvg}${routesSvg}${locsSvg}
      </g>
    `;

    svg.querySelectorAll(".wm-loc").forEach(el => {
      el.addEventListener("click", e => {
        if (drag.moved) return;
        e.stopPropagation();
        const found = wm.locations.find(l => l.id === el.getAttribute("data-id"));
        if (found) openLocationInspect(st, found);
      });
    });
  };
})();
