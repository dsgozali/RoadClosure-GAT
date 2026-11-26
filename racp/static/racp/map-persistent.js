(function () {
  "use strict";

  const STORAGE_KEY = "racp:persistent-selected-road";

  function parseJsonData(element) {
    if (!element) {
        return null;
    }
    let value = element.textContent.trim();
    // Handles JSON that may have been encoded more than once.
    for (let attempt = 0; attempt < 3; attempt += 1) {
        if (typeof value !== "string") {
            break;
        }

        const cleaned = value.replace(
            /\b(?:NaN|Infinity|-Infinity)\b/g,
            "null"
        );

        try {
            value = JSON.parse(cleaned);
        } catch (error) {
            console.error(
                `Could not parse JSON from #${element.id}:`,
                error
            );

            return null;
        }
    }
    return value;
    }

  function readJsonElement(id) {
    const element = document.getElementById(id);
    if (!element) return null;
    try {
        if (id == "road-map-points") { return parseJsonData(element); }
        else { return JSON.parse(JSON.parse(element.textContent)); }
    }
    catch (_error) { return null; }
  }

  function firstValue(object, keys) {
    for (const key of keys) {
      if (object && object[key] !== undefined && object[key] !== null && object[key] !== "") return object[key];
    }
    return null;
  }

  function numberValue(object, keys) {
    const value = firstValue(object, keys);
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function textValue(object, keys) {
    const value = firstValue(object, keys);
    return value === null ? "" : String(value);
  }

  function normalise(value) {
    return String(value ?? "").trim().toUpperCase();
  }

  function getPoint(point) {
    const latitude = numberValue(point, ["latitude", "LATITUDE", "latitude_site", "LATITUDE_SITE"]) ??
      numberValue(point?.site, ["latitude_site", "LATITUDE_SITE"]);
    const longitude = numberValue(point, ["longitude", "LONGITUDE", "longitude_site", "LONGITUDE_SITE"]) ??
      numberValue(point?.site, ["longitude_site", "LONGITUDE_SITE"]);
    return Number.isFinite(latitude) && Number.isFinite(longitude) ? [latitude, longitude] : null;
  }

  function normaliseRoadName(value) {
    const text = String(value ?? "").trim();
    return text.includes(": ") ? text.split(": ").slice(1).join(": ").trim() : text;
  }

  function haversineKm(start, end) {
    if (!start || !end) return null;
    const radians = (degrees) => degrees * Math.PI / 180;
    const lat1 = radians(start.latitude);
    const lat2 = radians(end.latitude);
    const deltaLat = lat2 - lat1;
    const deltaLon = radians(end.longitude - start.longitude);
    const a = Math.sin(deltaLat / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function getUrlSelection() {
    const params = new URLSearchParams(window.location.search);

    return {
      road: params.get("road") || params.get("selected_road") || "",
      description: params.get("description") || "",
      rsectId: params.get("ROAD_Details") || params.get("rsect_id") || "",
      siteId: params.get("site_id") || ""
    };
  }

  function getSavedSelection() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; }
    catch (_error) { return {}; }
  }

  function saveSelection(selection) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(selection));
  }

  function normaliseGeoJson(value) {
    if (!value) return { type: "FeatureCollection", features: [] };
    if (value.type === "FeatureCollection") return value;
    if (value.type === "Feature") return { type: "FeatureCollection", features: [value] };
    if (value.type === "Point" || value.type === "MultiPoint" || value.type === "LineString" ||
        value.type === "MultiLineString" || value.type === "Polygon" || value.type === "MultiPolygon") {
      return { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: value }] };
    }
    return { type: "FeatureCollection", features: [] };
  }

  const pointsValue = readJsonElement("road-map-points");
  const points = pointsValue;
//   const points = Array.isArray(pointsValue) ? pointsValue : [];
  const roadsValue = readJsonElement("roads-map-line");
  const roads = normaliseGeoJson(roadsValue);

  function createTileLayer() {
    return L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors",
      referrerPolicy: "strict-origin-when-cross-origin"
    });
  }

  function drawRoadMap() {
    const mapElement = document.getElementById("road-map");
    if (!mapElement || !window.L) return;

    const urlSelection = getUrlSelection();
    const saved = getSavedSelection();
    const selection = urlSelection.road ? urlSelection : saved;

    const map = L.map(mapElement, { scrollWheelZoom: true }).setView([-27.454178165442357, 153.03858515277315], 7);
    createTileLayer().addTo(map);

    let currentUrl = window.location.href;
    let matchingPoints = []
    if (currentUrl.includes("road")) {
      matchingPoints = points.filter((point) => {
        const pointRoad = normalise(normaliseRoadName(textValue(point, ["road", "ROAD_NAME", "road_name"])));
        console.log(`roads = ${selection.road}`);
        const targetRoad = normalise(normaliseRoadName(selection.road));

        return !targetRoad || pointRoad === targetRoad || pointRoad.includes(targetRoad) || targetRoad.includes(pointRoad);
      });
    }
    const displayedPoints = matchingPoints.length ? matchingPoints : points;

    const bounds = L.latLngBounds([]);

    if (roads.features.length) {
      const roadLayer = L.geoJSON(roads, {
        style: { color: "#037d50", weight: 6, opacity: 0.9 }
      }).addTo(map);
      if (roadLayer.getBounds().isValid()) bounds.extend(roadLayer.getBounds());
    }

    for (const point of displayedPoints) {
      const coordinates = getPoint(point);
      if (!coordinates) continue;
      bounds.extend(coordinates);

      const popup = document.createElement("div");
      const road = document.createElement("strong");
      road.textContent = point.road;
      popup.append(road);
      for (const [label, value] of [
        ["Weekday", point.weekdays],
        ["Saturday", point.saturday],
        ["Sunday", point.sunday],
      ]) {
        const line = document.createElement("div");
        // console.log(`VAL = ${value}`);
        line.textContent = `${label} ${value ? value.toFixed(2) : 0}`;
        // line.textContent = `${label} ${value.toFixed(2)}`;
        popup.append(line);
      }
      const aref = document.createElement("a");
      aref.href = point.url;
      aref.textContent = "View Road";
      aref.className = "map-road-link";
      popup.append(aref);

      L.circleMarker(coordinates, {
        radius: 6,
        color: "#ffffff",
        weight: 1.5,
        fillColor: "#e65100",
        fillOpacity: 0.9
      })
      .bindPopup(popup)
      .addTo(map);
      // .bindPopup(`<strong>${textValue(point, ["road", "ROAD_NAME", "road_name"])}</strong><br>Latitude: ${coordinates[0].toFixed(5)}<br>Longitude: ${coordinates[1].toFixed(5)}`).addTo(map);
    }

    if (bounds.isValid()) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
    requestAnimationFrame(() => map.invalidateSize());
  }

  function getMatchingPoint(selection) {
    const targetRoad = normalise(normaliseRoadName(selection.road));
    const targetDescription = normalise(selection.description);

    let matches = points.filter((point) => {
      const pointRoad = normalise(normaliseRoadName(textValue(point, ["road", "ROAD_NAME", "road_name"])));
      const pointDescription = normalise(textValue(point, ["description", "DESCRIPTION"]));
      const roadMatches = !targetRoad || pointRoad === targetRoad || pointRoad.includes(targetRoad) || targetRoad.includes(pointRoad);
      const descriptionMatches = !targetDescription || !pointDescription || pointDescription === targetDescription;
      return roadMatches && descriptionMatches;
    });

    if (!matches.length) matches = points.filter((point) => {
      const pointRoad = normalise(normaliseRoadName(textValue(point, ["road", "ROAD_NAME", "road_name"])));
      return !targetRoad || pointRoad === targetRoad || pointRoad.includes(targetRoad) || targetRoad.includes(pointRoad);
    });

    return matches[0] || points[0] || null;
  }

  function ensureDistanceChart() {
    let chart = document.getElementById("racp-road-distance-chart");
    if (chart) return chart;

    const card = document.querySelector(".selected-road-map-card") ||
      document.querySelector(".matrix-context-layout") ||
      document.querySelector("main");
    if (!card) return null;

    chart = document.createElement("section");
    chart.id = "racp-road-distance-chart";
    chart.className = "racp-road-distance-chart";
    chart.setAttribute("aria-label", "Selected road TDIST distance graph");
    chart.innerHTML = `<h3>Selected road distance</h3><div class="racp-distance-bars"></div><p class="racp-distance-summary"></p>`;
    card.appendChild(chart);

    if (!document.getElementById("racp-road-distance-chart-style")) {
      const style = document.createElement("style");
      style.id = "racp-road-distance-chart-style";
      style.textContent = `.racp-road-distance-chart{margin-top:12px}.racp-road-distance-chart h3{margin:0 0 8px}.racp-distance-bars{height:180px;display:flex;align-items:flex-end;gap:18px;border-left:1px solid #bbb;border-bottom:1px solid #bbb;padding:12px 12px 0}.racp-distance-item{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;min-width:70px}.racp-distance-value{margin-bottom:4px;font-size:12px;font-weight:700}.racp-distance-bar{width:min(52px,70%);min-height:3px;background:#e65100;border-radius:3px 3px 0 0}.racp-distance-label{height:32px;padding-top:6px;font-size:12px;text-align:center}.racp-distance-summary{margin:8px 0 0;font-size:12px}`;
      document.head.appendChild(style);
    }
    return chart;
  }

  function updateDistanceChart(selection) {
    const chart = ensureDistanceChart();
    if (!chart) return;

    const point = getMatchingPoint(selection);
    const start = point?.start ? {
      latitude: numberValue(point.start, ["latitude_start", "LATITUDE_START"]),
      longitude: numberValue(point.start, ["longitude_start", "LONGITUDE_START"])
    } : null;
    const end = point?.end ? {
      latitude: numberValue(point.end, ["latitude_end", "LATITUDE_END"]),
      longitude: numberValue(point.end, ["longitude_end", "LONGITUDE_END"])
    } : null;

    const startValid = start && Number.isFinite(start.latitude) && Number.isFinite(start.longitude);
    const endValid = end && Number.isFinite(end.latitude) && Number.isFinite(end.longitude);
    const lengthKm = startValid && endValid ? haversineKm(start, end) : null;

    const values = [
      { label: "TDIST_START", value: numberValue(point || {}, ["TDIST_START", "tdist_start"]) },
      { label: "TDIST_END", value: numberValue(point || {}, ["TDIST_END", "tdist_end"]) },
      { label: "Road length", value: lengthKm }
    ];

    const numeric = values.map((item) => item.value).filter((value) => Number.isFinite(value));
    const maximum = numeric.length ? Math.max(...numeric, 0.001) : 1;

    chart.querySelector(".racp-distance-bars").innerHTML = values.map((item) => {
      const hasValue = Number.isFinite(item.value);
      const height = hasValue ? Math.max(3, item.value / maximum * 140) : 3;
      const display = hasValue ? `${item.value.toFixed(2)} km` : "No data";
      return `<div class="racp-distance-item"><div class="racp-distance-value">${display}</div><div class="racp-distance-bar" style="height:${height}px"></div><div class="racp-distance-label">${item.label}</div></div>`;
    }).join("");

    chart.querySelector(".racp-distance-summary").textContent = lengthKm !== null
      ? `${selection.description || "Selected road"} — geodesic length ${lengthKm.toFixed(2)} km`
      : `${selection.description || "Selected road"} — start/end geolocation is unavailable`;
  }

  let selectedMap = null;
  let roadLayer = null;
  let siteLayer = null;

  function drawSelectedMap(selection) {
    const mapElement = document.getElementById("selected-road-map");
    if (!mapElement || !window.L) return;

    if (!selectedMap) {
      selectedMap = L.map(mapElement, { scrollWheelZoom: true }).setView([-27.454178165442357, 153.03858515277315], 7);
      createTileLayer().addTo(selectedMap);
      roadLayer = L.geoJSON(null, { style: { color: "#e65100", weight: 6, opacity: 0.9 } }).addTo(selectedMap);
      siteLayer = L.layerGroup().addTo(selectedMap);
    } else if (selectedMap._container !== mapElement) {
      selectedMap.remove();
      selectedMap = null;
      return drawSelectedMap(selection);
    }

    roadLayer.clearLayers();
    siteLayer.clearLayers();

    const targetRoad = normalise(normaliseRoadName(selection.road));
    const matchingRoadFeatures = roads.features.filter((feature) => {
      const properties = feature.properties || {};
      const featureRoad = normalise(normaliseRoadName(textValue(properties, ["ROAD_NAME", "road_name", "ROAD_NAM_1", "road"])));
      return !targetRoad || featureRoad === targetRoad || featureRoad.includes(targetRoad) || targetRoad.includes(featureRoad);
    });

    if (matchingRoadFeatures.length) {
      roadLayer.addData({ type: "FeatureCollection", features: matchingRoadFeatures });
    }

    const point = getMatchingPoint(selection);
    const bounds = L.latLngBounds([]);
    if (roadLayer.getBounds().isValid()) bounds.extend(roadLayer.getBounds());

    for (const candidate of points) {
      const candidateRoad = normalise(normaliseRoadName(textValue(candidate, ["road", "ROAD_NAME", "road_name"])));
      if (targetRoad && candidateRoad !== targetRoad && !candidateRoad.includes(targetRoad) && !targetRoad.includes(candidateRoad)) continue;
      const coordinates = getPoint(candidate);
      if (!coordinates) continue;
      const isSelected = candidate === point;
      const marker = L.circleMarker(coordinates, {
        radius: isSelected ? 9 : 6,
        color: "#ffffff",
        weight: isSelected ? 3 : 1.5,
        fillColor: isSelected ? "#d9534f" : "#1f5f8b",
        fillOpacity: 0.95
      }).bindPopup(`<strong>${textValue(candidate, ["description", "DESCRIPTION"] ) || textValue(candidate, ["road", "ROAD_NAME", "road_name"] )}</strong>`);
      marker.addTo(siteLayer);
      bounds.extend(coordinates);
    }

    if (bounds.isValid()) selectedMap.fitBounds(bounds, { padding: [25, 25], maxZoom: 16 });

    const subtitle = document.getElementById("selected-map-subtitle");
    if (subtitle) subtitle.textContent = selection.description ? `${selection.road} — ${selection.description}` : selection.road;

    updateDistanceChart(selection);
    requestAnimationFrame(() => selectedMap.invalidateSize());
  }

  function applySelection(selection) {
    saveSelection(selection);
    drawSelectedMap(selection);
    updateDistanceChart(selection);
  }

  document.querySelectorAll(".matrix-road-title").forEach((trigger) => {
    trigger.addEventListener("click", () => applySelection({
      road: trigger.dataset.road || "",
      description: trigger.dataset.description || "",
      rsectId: trigger.dataset.rsectId || "",
      siteId: trigger.dataset.siteId || ""
    }));
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try { applySelection(JSON.parse(event.newValue)); } catch (_error) {}
  });

  drawRoadMap();

  const urlSelection = getUrlSelection();
  const savedSelection = getSavedSelection();
  const initialSelection = urlSelection.road || urlSelection.description
    ? urlSelection
    : savedSelection;

  if (document.querySelector(".matrix-road-title")) {
    const triggers = Array.from(document.querySelectorAll(".matrix-road-title"));
    if (initialSelection.road || initialSelection.description) {
      const matchingTrigger = triggers.find((trigger) =>
        (!initialSelection.road || normalise(trigger.dataset.road) === normalise(initialSelection.road)) &&
        (!initialSelection.description || normalise(trigger.dataset.description) === normalise(initialSelection.description))
      );
      (matchingTrigger || triggers[0]).click();
    } else {
      triggers[0].click();
    }
  } else if (document.getElementById("selected-road-map")) {
    applySelection(initialSelection);
  } else {
    updateDistanceChart(initialSelection);
  }

  window.addEventListener("resize", () => {
    if (selectedMap) selectedMap.invalidateSize();
  });
})();
