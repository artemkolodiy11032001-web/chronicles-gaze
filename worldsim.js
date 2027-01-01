// Модуль автономной симуляции живого мира, миграции ареалов и «Вестей с трактов» «Хроники Взора 2.0»
(function() {
  window.ensureWorldSimData = function(st) {
    if (!Array.isArray(st.worldNews)) {
      st.worldNews = [
        { stamp: "Год 1, День 1", text: "У Северного Хребта неспокойно: гоблины Кривого Клыка спустились в леса ближе к трактам." }
      ];
    }
    if (!st.factionMatrix || typeof st.factionMatrix !== "object") {
      st.factionMatrix = {
        "f_valor::f_league": 55,
        "f_valor::f_goblin_kfang": -65,
        "f_valor::f_beasts": -25,
        "f_valor::f_kobolds": -10,
        "f_valor::f_abyss": -95,
        "f_goblin_kfang::f_abyss": -80,
        "f_goblin_kfang::f_beasts": -15
      };
    }
  };

  window.getFactionPairKey = function(f1, f2) {
    if (!f1 || !f2 || f1 === f2) return null;
    return [String(f1), String(f2)].sort().join("::");
  };

  window.getFactionRelation = function(st, f1, f2) {
    if (!f1 || !f2) return 0;
    if (f1 === f2) return 80;
    window.ensureWorldSimData(st);
    const key = window.getFactionPairKey(f1, f2);
    return typeof st.factionMatrix[key] === "number" ? st.factionMatrix[key] : 0;
  };

  window.shiftFactionRelation = function(st, f1, f2, delta, reason) {
    const key = window.getFactionPairKey(f1, f2);
    if (!key || !delta) return;
    window.ensureWorldSimData(st);
    const prev = window.getFactionRelation(st, f1, f2);
    const next = Math.max(-100, Math.min(100, prev + Math.round(delta)));
    st.factionMatrix[key] = next;
    if (reason && Math.abs(next - prev) >= 10) {
      window.pushWorldNews(st, reason);
    }
  };

  window.pushWorldNews = function(st, text) {
    window.ensureWorldSimData(st);
    const clean = String(text || "").trim();
    if (!clean) return;
    const stamp = `Год ${st.year || 1}, День ${st.day || 1}`;
    if (st.worldNews.length > 0 && st.worldNews[0].text === clean) return;
    st.worldNews.unshift({ stamp, text: clean });
    if (st.worldNews.length > 8) st.worldNews.length = 8;
  };

  window.getNewsTickerText = function(st) {
    window.ensureWorldSimData(st);
    if (st.worldNews.length === 0) return "📰 Вести с трактов: на дорогах спокойно.";
    return `📰 [${st.worldNews[0].stamp}] ${st.worldNews[0].text}`;
  };

  window.showWorldNewsModal = function() {
    const st = window.state;
    window.ensureWorldSimData(st);
    const list = st.worldNews.map(n => `• [${n.stamp}] ${n.text}`).join("\n");
    alert("Вести с трактов и хроника событий мира:\n\n" + (list || "Пока нет свежих вестей."));
  };

  function calcAreaOverlapRatio(a, b) {
    const dx = a.cx - b.cx, dy = a.cy - b.cy;
    const rx = (a.rx + b.rx) * 0.55;
    const ry = (a.ry + b.ry) * 0.55;
    const norm = (dx * dx) / Math.max(100, rx * rx) + (dy * dy) / Math.max(100, ry * ry);
    return norm <= 1.25 ? Math.max(0, 1.25 - norm) : 0;
  }

  function migrateAreaUnderPressure(st, area, daysPassed) {
    const wm = st.worldMap;
    if (!wm || !Array.isArray(wm.locations)) return;

    // Ищем соседний сектор подальше от текущих источников давления
    const stepDist = 110 + Math.min(140, daysPassed * 18);
    let bestAngle = Math.random() * Math.PI * 2;
    let bestScore = -99999;

    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8;
      const nx = Math.max(350, Math.min(2850, area.cx + Math.cos(ang) * stepDist));
      const ny = Math.max(350, Math.min(2850, area.cy + Math.sin(ang) * stepDist));
      let danger = 0;
      wm.areas.forEach(other => {
        if (other.id === area.id) return;
        const d = Math.hypot(nx - other.cx, ny - other.cy);
        const rel = window.getFactionRelation(st, area.factionId, other.factionId);
        if (rel < -20 && other.maxLv > area.maxLv) {
          danger += Math.max(0, 450 - d) * (other.maxLv - area.maxLv);
        }
      });
      wm.locations.forEach(loc => {
        if (loc.kind === "rift" && loc.maxLv > area.maxLv) {
          const d = Math.hypot(nx - loc.x, ny - loc.y);
          danger += Math.max(0, 500 - d) * 20;
        }
      });
      if (-danger > bestScore) {
        bestScore = -danger;
        bestAngle = ang;
      }
    }

    const oldX = area.cx, oldY = area.cy;
    area.cx = Math.round(Math.max(350, Math.min(2850, area.cx + Math.cos(bestAngle) * stepDist)));
    area.cy = Math.round(Math.max(350, Math.min(2850, area.cy + Math.sin(bestAngle) * stepDist)));
    area.pressure = Math.max(15, area.pressure - 38);

    // Если у оседлого ареала было логово — старое остаётся покинутым ориентиром, а популяция уходит
    if (area.mode === "settled" && area.coreLocId) {
      const oldLair = wm.locations.find(l => l.id === area.coreLocId);
      if (oldLair && Math.hypot(area.cx - oldX, area.cy - oldY) > 70) {
        oldLair.status = "Покинуто (ушли от угрозы)";
        oldLair.minLv = 1;
        oldLair.maxLv = Math.max(2, Math.round(oldLair.maxLv * 0.4));
        area.coreLocId = null;
        area.mode = "nomadic";
      }
    }
    window.pushWorldNews(st, `${area.name} не выдержали давления соседей и снялись с места, уходя в новые земли.`);
  }

  // Главный тик автономной симуляции мира (вызывается при движении времени и перемотке)
  window.runWorldSimulationTick = function(st, hoursPassed) {
    if (!hoursPassed || hoursPassed <= 0) return;
    if (typeof window.ensureMapData === "function") window.ensureMapData(st);
    window.ensureWorldSimData(st);

    const wm = st.worldMap;
    const daysPassed = Math.max(0.1, hoursPassed / 24);

    // 1. Расчёт давления среды, наложения ареалов и динамики отношений
    wm.areas.forEach(area => {
      if (area.population <= 0) return;

      // Естественный прирост популяции до потолка, если тревога спала
      if (area.alertLevel > 0) {
        area.alertLevel = Math.max(0, area.alertLevel - Math.floor(daysPassed));
      }
      if (area.population < area.maxPopulation && area.pressure < 55) {
        const regen = Math.max(1, Math.round(area.maxPopulation * 0.04 * daysPassed));
        area.population = Math.min(area.maxPopulation, area.population + regen);
      }

      // Давление от близких высокоуровневых разломов и сильных враждебных соседей
      let pressureDelta = -2 * daysPassed;
      wm.locations.forEach(loc => {
        if (loc.kind === "rift" && loc.maxLv > area.maxLv + 10) {
          const dist = Math.hypot(area.cx - loc.x, area.cy - loc.y);
          if (dist < 420) {
            pressureDelta += ((420 - dist) / 45) * daysPassed;
          }
        }
      });

      wm.areas.forEach(other => {
        if (other.id === area.id || other.population <= 0) return;
        const overlap = calcAreaOverlapRatio(area, other);
        if (overlap <= 0) return;

        const rel = window.getFactionRelation(st, area.factionId, other.factionId);
        // Разные ярусы (например, цивилизация и подземье) при нейтралитете не вытесняют друг друга
        const sameNiche = area.layer === other.layer;

        if (rel <= -40 && other.maxLv >= area.maxLv) {
          pressureDelta += overlap * (sameNiche ? 14 : 6) * daysPassed;
          // Пограничные стычки слегка стачивают численность более слабого
          if (daysPassed >= 1 && Math.random() < 0.35) {
            area.population = Math.max(5, area.population - Math.max(1, Math.round(overlap * 3)));
          }
        } else if (rel > -20 && rel < 30 && sameNiche && daysPassed >= 2) {
          // Совместное соседство без конфликта постепенно улучшает отношения
          window.shiftFactionRelation(st, area.factionId, other.factionId, 2 * daysPassed, "");
        }
      });

      area.pressure = Math.max(0, Math.min(100, Math.round(area.pressure + pressureDelta)));

      // Кочевые стаи/племена плавно дрейфуют даже без критического стресса
      if (area.mode === "nomadic" && daysPassed >= 1 && area.pressure < 70) {
        const driftAng = Math.random() * Math.PI * 2;
        const driftStep = Math.min(55, 14 * daysPassed);
        area.cx = Math.round(Math.max(350, Math.min(2850, area.cx + Math.cos(driftAng) * driftStep)));
        area.cy = Math.round(Math.max(350, Math.min(2850, area.cy + Math.sin(driftAng) * driftStep)));
      }

      // Критическое давление (> 72%) запускает поиск нового места и миграцию
      if (area.pressure >= 72 && area.layer !== "civilization") {
        migrateAreaUnderPressure(st, area, daysPassed);
      }
    });

    // 2. Реакция поселений и зачистка мелких угроз у трактов гарнизонами
    wm.locations.forEach(loc => {
      if (loc.kind !== "village" && loc.kind !== "port" && loc.kind !== "fort") return;
      const nearbyThreats = window.getAreasAtPoint(st, loc.x, loc.y).filter(a => {
        return a.population > 0 && window.getFactionRelation(st, loc.factionId, a.factionId) <= -40;
      });
      if (nearbyThreats.length > 0) {
        loc.status = "Тревога на границах";
        const weakThreat = nearbyThreats.find(t => (loc.garrisonLv || loc.maxLv) >= t.maxLv + 4);
        if (weakThreat && daysPassed >= 1 && Math.random() < 0.45) {
          const loss = Math.max(3, Math.round(weakThreat.population * 0.25));
          weakThreat.population = Math.max(0, weakThreat.population - loss);
          weakThreat.pressure = Math.min(100, weakThreat.pressure + 18);
          window.pushWorldNews(st, `Гарнизон поселения ${loc.name} провёл вылазку и оттеснил «${weakThreat.name}».`);
        }
      } else if (loc.status === "Тревога на границах") {
        loc.status = "Обстановка стабилизировалась";
      }
    });

    // 3. Общий сильный враг сближает соседей
    const hasHighRift = wm.locations.some(l => l.kind === "rift" && l.maxLv >= 45);
    if (hasHighRift && daysPassed >= 3) {
      window.shiftFactionRelation(
        st, "f_valor", "f_league", 3,
        "Перед лицом угрозы Разлома Королевство Валор и Торговая Лига укрепили союзный пакт."
      );
    }
  };

  // Учёт потерь и беглецов ареала после боя
  window.applyBattleOutcomeToArea = function(st, areaId, killedOrCapturedCount, fledCount) {
    if (!areaId || !st.worldMap) return;
    const area = st.worldMap.areas.find(a => a.id === areaId);
    if (!area) return;

    const realLosses = Math.max(0, Number(killedOrCapturedCount) || 0);
    const fled = Math.max(0, Number(fledCount) || 0);

    // Сбежавшие возвращаются в ареал, но поднимают тревогу и давление
    area.population = Math.max(0, area.population - realLosses);
    if (fled > 0) {
      area.alertLevel = Math.min(5, (area.alertLevel || 0) + 1);
      area.pressure = Math.min(100, area.pressure + fled * 4 + 8);
    }
    if (realLosses > 0) {
      area.pressure = Math.min(100, area.pressure + realLosses * 3);
    }

    if (area.population === 0) {
      window.pushWorldNews(st, `Популяция «${area.name}» полностью рассеяна!`);
      if (area.coreLocId) {
        const core = st.worldMap.locations.find(l => l.id === area.coreLocId);
        if (core) core.status = "Зачищено отрядом";
      }
    } else if (area.pressure >= 72 && area.layer !== "civilization") {
      migrateAreaUnderPressure(st, area, 1);
    }
  };
})();
