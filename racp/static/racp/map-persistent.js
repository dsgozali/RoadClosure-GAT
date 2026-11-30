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

  function numberValue(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function textValue(object, keys) {
    const value = firstValue(object, keys);
    return value === null ? "" : String(value);
  }

  function textVal(value) {
    return value === null ? "" : String(value);
  }

  function normalise(value) {
    return String(value ?? "").trim().toUpperCase();
  }

  function getPoint(point) {
    // const latitude = numberValue(point, ["latitude", "LATITUDE", "latitude_site", "LATITUDE_SITE"]) ??
    //   numberValue(point?.site, ["latitude_site", "LATITUDE_SITE"]);
    // const longitude = numberValue(point, ["longitude", "LONGITUDE", "longitude_site", "LONGITUDE_SITE"]) ??
    //   numberValue(point?.site, ["longitude_site", "LONGITUDE_SITE"]);
    // const latitude = point.mapper.SITE.latitude;
    // console.log(numberValue(point, ["mapper", "SITE", "latitude"]));
    // const longitude = point.mapper.SITE.longitude;
    const latitude = numberValue(point.mapper.SITE.latitude?? point.latitude);
    const longitude = numberValue(point.mapper.SITE.longitude?? point.longitude);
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
  const roadsValue = readJsonElement("roads-map-line");
  const roads = normaliseGeoJson(roadsValue);

  const checkbox = document.getElementById("show-volume");
  const exportLink = document.getElementById("export-pdf");
  const exportAllLink = document.getElementById("export-all-pdf");
  function updatePdfUrl() {
    const url = new URL(exportLink.href, window.location.origin);

    if (checkbox.checked) {
      url.searchParams.set("show_vol", "1");
    } else {
      url.searchParams.delete("show_vol");
    }

    exportLink.href = url.toString();
  }

  function updatePdfAllUrl() {
    const url = new URL(exportAllLink.href, window.location.origin);

    if (checkbox.checked) {
      url.searchParams.set("show_vol", "1");
    } else {
      url.searchParams.delete("show_vol");
    }

    exportAllLink.href = url.toString();
  }
  exportLink?.addEventListener("click", updatePdfUrl);
  exportAllLink?.addEventListener("click", updatePdfAllUrl);
  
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
      console.log(`drawroadmap`);
      console.log(coordinates);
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
        line.textContent = `${label} ${value ? value.toFixed(2) : 0}`;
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
    }

    if (bounds.isValid()) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
    requestAnimationFrame(() => map.invalidateSize());
  }

  function getMatchingPoint(selection) {
    const targetRoad = normalise(normaliseRoadName(selection.road));
    const targetDescription = normalise(selection.description);
    let matches = points.filter((point) => {
      const pointRoad = normalise(normaliseRoadName(textValue(point, ["road", "ROAD_NAME", "road_name"])));
      const pointDescription = normalise(textVal(point.mapper.DESCRIPTION));
      const roadMatches = !targetRoad || pointRoad === targetRoad || pointRoad.includes(targetRoad) || targetRoad.includes(pointRoad);
      const descriptionMatches = !targetDescription || !pointDescription || targetDescription.includes(pointDescription) || pointDescription.includes(targetDescription);
      return roadMatches && descriptionMatches;
    });
    if (!matches.length) matches = points.filter((point) => {
      const pointRoad = normalise(normaliseRoadName(textValue(point, ["road", "ROAD_NAME", "road_name"])));
      return !targetRoad || pointRoad === targetRoad || pointRoad.includes(targetRoad) || targetRoad.includes(pointRoad);
    });
    return matches[0] || points[0] || null;
  }

  function getMatchingPoints(selection) {
    const targetRoad = normalise(normaliseRoadName(selection.road));
    const targetDescription = normalise(selection.description);

    let matches = points.filter((point) => {
      const pointRoad = normalise(normaliseRoadName(textValue(point, ["road", "ROAD_NAME", "road_name"])));
      const roadMatches = !targetRoad || pointRoad === targetRoad || pointRoad.includes(targetRoad) || targetRoad.includes(pointRoad);
      return roadMatches;
    });

    if (!matches.length) matches = points.filter((point) => {
      const pointRoad = normalise(normaliseRoadName(textValue(point, ["road", "ROAD_NAME", "road_name"])));
      return !targetRoad || pointRoad === targetRoad || pointRoad.includes(targetRoad) || targetRoad.includes(pointRoad);
    });
    return matches || null;
  }

  function ensureDistanceChart() {
    let chart = document.getElementById("racp-road-distance-chart");

    if (chart) {
        return chart;
    }
    const container =
        document.querySelector(".selected-road-context") ||
        document.querySelector(".matrix-context-layout")
    if (!container) {
        return null;
    }

    chart = document.createElement("section");
    chart.id = "racp-road-distance-chart";
    chart.className = "racp-road-distance-chart";

    chart.setAttribute(
        "aria-label",
        "Selected road TDIST distance graph"
    );

    chart.innerHTML = `
      <div class="racp-distance-header">
        <h3>Selected road distance</h3>
        <span class="racp-distance-total"></span>
      </div>
      <div class="racp-distance-track-container">
            <div class="racp-distance-track">
                <div class="racp-distance-segment racp-distance-before"></div>
                <div class="racp-distance-segment racp-distance-after"></div>
                <div class="racp-distance-site-marker"><span class="racp-site-dot"></span>
              </div>
            </div>
            <div class="racp-distance-labels">
                <div class="racp-distance-label racp-label-start">
                  <strong class="racp-start-distance">0.00 km</strong>
                  <span>Start</span>
                </div>

                <div class="racp-distance-label racp-label-site">
                  <strong class="racp-site-distance">-</strong>
                  <span>Site</span>
                </div>

                <div class="racp-distance-label racp-label-end">
                  <strong class="racp-end-distance">-</strong>
                  <span>End</span>
                </div>
            </div>
          </div><p class="racp-distance-summary"></p>
    `;

    container.appendChild(chart);

    return chart;
  }
  
  
  function renderDistanceChart(
      start = 0,
      site,
      end,
      description = "",
  ) {
      const chart = ensureDistanceChart();
      if (!chart) {
          return;
      }
  
      const startDistance = Number(start);
      const siteDistance = Number(site);
      const endDistance = Number(end);
  
      if (
          !Number.isFinite(startDistance) ||
          !Number.isFinite(siteDistance) ||
          !Number.isFinite(endDistance) ||
          endDistance <= startDistance
      ) {
          chart.hidden = true;
          return;
      }
  
      chart.hidden = false;
  
      const safeSiteDistance = Math.min(
          Math.max(siteDistance, startDistance),
          endDistance
      );
  
      const totalDistance =
          endDistance - startDistance;
  
      const beforeDistance =
          safeSiteDistance - startDistance;
  
      const afterDistance =
          endDistance - safeSiteDistance;
  
      const sitePercent = 50;
          // totalDistance > 0
          //     ? (beforeDistance / totalDistance) * 100
          //     : 0;
      
      const beforeSegment =
          chart.querySelector(".racp-distance-before");
  
      const afterSegment =
          chart.querySelector(".racp-distance-after");
  
      beforeSegment.style.width =
          `${sitePercent}%`;
  
      afterSegment.style.width =
          `${100 - sitePercent}%`;
  
      const siteMarker =
          chart.querySelector(".racp-distance-site-marker");
      
      siteMarker.style.left =
          `${sitePercent}%`;
  
      const siteLabel =
          chart.querySelector(".racp-label-site");
  
      siteLabel.style.left =
          `${sitePercent}%`;
  

      chart.querySelector(
          ".racp-distance-total"
      ).textContent =
          `${totalDistance.toFixed(2)} km total`;
  
      chart.querySelector(
          ".racp-start-distance"
      ).textContent =
          `${startDistance.toFixed(2)} km`;
  
      chart.querySelector(
          ".racp-site-distance"
      ).textContent =
          `${siteDistance.toFixed(2)} km`;
  
      chart.querySelector(
          ".racp-end-distance"
      ).textContent =
          `${endDistance.toFixed(2)} km`;
  
      chart.querySelector(
          ".racp-distance-summary"
      ).textContent =
          description
              ? `${description} — ${beforeDistance.toFixed(2)} km from road-section start`
              : `${beforeDistance.toFixed(2)} km from road-section start`;
  
      chart.setAttribute(
          "aria-label",
          `Selected site is ${beforeDistance.toFixed(2)} kilometres ` +
          `from the road-section start. ` +
          `Total road-section length is ${totalDistance.toFixed(2)} kilometres.`
      );
  }

  function updateDistanceChart(selection) {
    const chart = ensureDistanceChart();
    if (!chart) return;

    const point = getMatchingPoint(selection);
    const matchedpoints = getMatchingPoints(selection);

    const start = point.mapper?.START ? {
      latitude: numberValue(point.mapper.START.latitude),
      longitude: numberValue(point.mapper.START.longitude)
    } : null;
    const end = point.mapper?.END ? {
      latitude: numberValue(point.mapper.END.latitude),
      longitude: numberValue(point.mapper.END.longitude)
    } : null;

    // const startValid = start && Number.isFinite(start.latitude) && Number.isFinite(start.longitude);
    // const endValid = end && Number.isFinite(end.latitude) && Number.isFinite(end.longitude);
    const tstart = numberValue(point.mapper.TDIST_START);
    const tend = numberValue(point.mapper.TDIST_END);
    const tsite = numberValue(point.mapper.TDIST_SITE);
    const tdescription = point.mapper.DESCRIPTION;
    const lengthKm = tend - tstart;
    const values = [
      { label: "TDIST_START", value: tstart },
      { label: "TDIST_SITE", value: tsite },
      { label: "TDIST_END", value:  tend },
      { label: "Road length", value: lengthKm },
      { label: "DESCRIPTION", value: tdescription },
    ];

    const numeric = values.map((item) => item.value).filter((value) => Number.isFinite(value));
    const maximum = numeric.length ? Math.max(...numeric, 0.001) : 1;
    renderDistanceChart(tstart, tsite, tend, tdescription);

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
      selectedMap = L.map(mapElement, { scrollWheelZoom: true }).setView([-27.454178165442357, 153.03858515277315], 13);
      createTileLayer().addTo(selectedMap);
      roadLayer = L.geoJSON(null, { style: { color: "#037d50", weight: 6, opacity: 0.9 } }).addTo(selectedMap);
      siteLayer = L.layerGroup().addTo(selectedMap);
    } else if (selectedMap._container !== mapElement) {
      selectedMap.remove();
      selectedMap = null;
      return drawSelectedMap(selection);
    }

    roadLayer.clearLayers();
    siteLayer.clearLayers();

    const targetRoad = normalise(normaliseRoadName(selection.road));

    const matchedpts = getMatchingPoints(selection);
    const point = getMatchingPoint(selection);

    let matchingRoadFeatures = roads.features.filter((feature) => {
      const properties = feature.properties || {};
      const featureRoad = normalise(normaliseRoadName(textValue(properties, ["ROAD_NAME", "road_name", "ROAD_NAM_1", "road"])));
      return !targetRoad || featureRoad === targetRoad || featureRoad.includes(targetRoad) || targetRoad.includes(featureRoad);
    });
    // let matchingRoadFeatures = [];
    for (let pt of matchedpts) {
      const pt_id = pt.mapper.SITE_ID;
      const tdist_start = pt.mapper.TDIST_START;
      const tdist_end = pt.mapper.TDIST_END;
      const tdist_site = pt.mapper.TDIST_SITE;
      const desc = pt.mapper.DESCRIPTION;
      const road_line_feat = pt.mapper.ROAD;
      const rd_name = pt.road;
      let featCol = {
        type: "Feature",
        id: pt_id,
        properties: {
          DESC: desc,
          TDIST_START: tdist_start,
          TDIST_END: tdist_end,
          TDIST_SITE: tdist_site,
          ROAD_NAME: rd_name,
        },
        geometry: {
          type:"LineString",
          coordinates: road_line_feat
        }
      };
      matchingRoadFeatures.push(featCol);
    };

    if (matchingRoadFeatures.length) {
      roadLayer.addData({type: "FeatureCollection", features: matchingRoadFeatures });
    }

    const bounds = L.latLngBounds([]);
    if (roadLayer.getBounds().isValid()) bounds.extend(roadLayer.getBounds());

    for (const candidate of matchedpts) {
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
      }).bindPopup(`<strong>${textValue(candidate, ["road", "ROAD_NAME", "road_name"])}: ${textVal(candidate.mapper.DESCRIPTION)}</strong>`);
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
    console.log("QUERY matrix road title");
    trigger.addEventListener("click", () => applySelection({
      road: trigger.dataset.road || "",
      description: trigger.dataset.description || "",
      rsectId: trigger.dataset.rsectId || "",
      siteId: trigger.dataset.siteId || ""
    }));
  });

  window.addEventListener("storage", (event) => {
    console.log(`storage!`);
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
    console.log(`refresh!!`);
    applySelection(initialSelection);
  } else {
    updateDistanceChart(initialSelection);
  }

  window.addEventListener("resize", () => {
    if (selectedMap) selectedMap.invalidateSize();
  });
})();
