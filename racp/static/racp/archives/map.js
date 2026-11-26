// $(document).ready(function() {
//   $('select').selectize({
//     sortField: 'text'
//   });
// });

// function parseRoadData(text) {
//   let value = text.trim();

//   for (let i = 0; i < 3 && typeof value === "string"; i++) {
//     value = value.replace(/\bNaN\b/g, "null");
//     try {
//       value = JSON.parse(value);
//     } catch (e) {
//       value = value
//           .replace(/^"|"$/g, "")
//           .replace(/\\+"/g, '"');
//       value = JSON.parse(value);
//     }
//   }

//   if (!Array.isArray(value)) {
//     value = [];
//   }

//   return value;
// }

// (() => {
//   const pointsElement = document.getElementById("road-map-points");
//   const roadsElement = document.getElementById("roads-map-line");
//   const mapElements = document.getElementById("selected-road-map");
//   const mapElement = document.getElementById("road-map");
  
//   const tooltip = document.getElementById("road-map-tooltip");
//   const previewElement = document.getElementById("road-preview-map");

//   if (!pointsElement || !mapElement || !window.L || !roadsElement || !mapElements || !tooltip || !previewElement) return;
  
//   // const title = tooltip.querySelector(".road-map-tooltip-title");
//   let previewMap = null;
//   let previewMarker = null;
//   let currentUrl = null;
//   let hideTimer = null;

//   const stat = document.getElementById("selected-map-status");
//   const subtitle = document.getElementById("selected-map-subtitle");
//   const mainmapLink = document.getElementById("open-main-map");

//   const points = parseRoadData(pointsElement.textContent);
//   let roads = JSON.parse(roadsElement.textContent);
//   roads = JSON.parse(roads);
//   if (!points.length) return;
//   const selectedRoad = mapElement.dataset.selectedRoad;
//   const center = [
//     -27.454178165442357, 153.03858515277315
//     // points[0]["latitude"], points[0]["longitude"]
//   ];
//   const selectedMarkers = [];

//   const map = L.map(mapElement).setView(center, 7);
//   let tile = L.tileLayer(
//     'https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
//     attribution: "&copy; OpenStreetMap contributors",
//     maxZoom: 19,
//     referrerPolicy: "strict-origin-when-cross-origin",
//   }).addTo(map);;

//   function initializeMap() {
//     if (previewMap) {
//         return;
//     }

//     previewMap = L.map(
//         previewElement,
//         {
//             zoomControl: false,
//             attributionControl: false,
//             dragging: false,
//             scrollWheelZoom: false,
//             doubleClickZoom: false,
//         }
//     );
//     tile.addTo(previewMap);
//     previewMap.on("click", () => {
//         if (currentUrl) {
//             window.location.href = currentUrl;
//         }
//     });
//   }
  
//   function showTooltip(trigger) {
//     console.log(`TOOLTIP!!!`);
//     clearTimeout(hideTimer);
//     const latitude =
//         Number(trigger.dataset.lat);
//     const longitude =
//         Number(trigger.dataset.lng);
//     if (
//         !Number.isFinite(latitude) ||
//         !Number.isFinite(longitude)
//     ) {
//         return;
//     }
//     currentUrl =
//         trigger.dataset.mapUrl;
//     title.textContent =
//         trigger.dataset.road;
//     tooltip.hidden = false;
//     console.log(`SHPWTOOLTIP is initiated! ${tooltip}`);
//     /* Position tooltip below road name */

//     const rect =
//         trigger.getBoundingClientRect();
//     tooltip.style.left =
//         `${rect.left + window.scrollX}px`;
//     tooltip.style.top =
//         `${rect.bottom + window.scrollY + 8}px`;
//     initializeMap();
//     const location = [
//         latitude,
//         longitude,
//     ];
//     previewMap.setView(
//         location,
//         13
//     );
//     if (previewMarker) {
//         previewMarker.setLatLng(
//             location
//         );
//     } else {
//         previewMarker = L.circleMarker(
//             location,
//             {
//                 radius: 7,
//                 color: "#ffffff",
//                 weight: 1,
//                 fillColor: "#e65100",
//                 fillOpacity: 0.9,
//             }
//         ).addTo(previewMap);

//     }
//     /*
//       * Leaflet was initially created inside a
//       * hidden element. Tell it the container
//       * is now visible.
//       */
//     setTimeout(() => {
//         previewMap.invalidateSize();
//     }, 0);
//   }

//   function scheduleHide() {
 
//         hideTimer = setTimeout(() => {
//             tooltip.hidden = true;
//         }, 200);
 
//   }
//   document
//     .querySelectorAll(".road-map-trigger")
//     .forEach((trigger) => {
//         console.log("TRIGGERED!!!");
//         trigger.addEventListener(
//             "mouseenter",
//             () => showTooltip(trigger)
//         );

//         trigger.addEventListener(
//             "mouseleave",
//             scheduleHide
//         );

//         trigger.addEventListener(
//             "focus",
//             () => showTooltip(trigger)
//         );

//         trigger.addEventListener(
//             "blur",
//             scheduleHide
//         );

//     });

//     tooltip.addEventListener(
//         "mouseenter",
//         () => clearTimeout(hideTimer)
//     );
 
//     tooltip.addEventListener(
//         "mouseleave",
//         scheduleHide
//     );

//   tile.addTo(map);
//   feat_attr = {
//     color: '#000000',
//     weight: 5,
//     opacity: 0.8,
//     lineCap: 'round',
//     lineJoin: 'round'
//   }
//   roads.features.forEach(feat => {
//     let props = feat['properties'];
//     let raw_coords = feat['geometry']['coordinates'];
//     let cleaned_coords = raw_coords.filter(x => !(Number.isNaN(x[0]) && Number.isNaN(x[1]))).map(x => [...x].reverse());
//     L.polyline(cleaned_coords, feat_attr).addTo(map);
//   });
//   points.forEach((point) => {
//     const popup = document.createElement("div");
//     const road = document.createElement("strong");
//     road.textContent = point.road;
//     popup.append(road);
//     for (const [label, value] of [
//       ["Weekday", point.weekdays],
//       ["Saturday", point.saturday],
//       ["Sunday", point.sunday],
//     ]) {
//       const line = document.createElement("div");
//       // console.log(`VAL = ${value}`);
//       line.textContent = `${label} ${value ? value.toFixed(2) : 0}`;
//       // line.textContent = `${label} ${value.toFixed(2)}`;
//       popup.append(line);
//     }
//     const aref = document.createElement("a");
//     aref.href = point.url;
//     aref.textContent = "View Road";
//     aref.className = "map-road-link";
//     popup.append(aref);
//     console.log(`PTS =`);
//     console.log(point.site.latitude_site);
//     let marker = L.circleMarker([point.site.latitude_site, point.site.longitude_site], {
//       radius: 7,
//       color: "#ffffff",
//       weight: 0.5,
//       fillColor: "#e65100",
//       fillOpacity: 0.8,
//     })
//       .bindPopup(popup)
//       .addTo(map);

//     if (point.road === selectedRoad) {
//       selectedMarkers.push(marker);
//       marker.setStyle({
//         radius:10,
//         fillColor: "d9534f",
//         fillOpacity: 1,
//         weight:3
//       });
//     }

//     if (selectedMarkers.length) {
//       const group = L.featureGroup(selectedMarkers);
//       map.fitBounds(
//         group.getBounds(),
//         {
//           padding: [40, 40],
//           maxZoom: 15,
//         }
//       )
//     }
//   });
// })();


// // // TEST START //
// //   const table =
// //         document.getElementById("traffic-table");
// //     if (!table) {
// //         return;
// //     }
// //     const dayFilter =
// //         document.getElementById("day-filter");
// //     const hourFilter =
// //         document.getElementById("hour-filter");
// //     const descriptionFilter =
// //         document.getElementById("description-filter");
// //     const directionFilter =
// //         document.getElementById("direction-filter");
// //     const resetButton =
// //         document.getElementById("reset-traffic-filters");
// //     const resultCount =
// //         document.getElementById("traffic-result-count");
// //     const rows =
// //         Array.from(
// //             table.querySelectorAll("tbody tr[data-hour]")
// //         );
// //     function updateTable() {
// //         const selectedDay =
// //             dayFilter.value;
// //         const selectedHour =
// //             hourFilter.value;
// //         const selectedDescription =
// //             descriptionFilter.value;
// //         const selectedDirection =
// //             directionFilter.value;
// //         let visibleCount = 0;
// //         rows.forEach((row) => {
// //             const matchesHour =
// //                 selectedHour === "ALL" ||
// //                 row.dataset.hour === selectedHour;
// //             const matchesDescription =
// //                 selectedDescription === "ALL" ||
// //                 row.dataset.description === selectedDescription;
// //             const matchesDirection =
// //                 selectedDirection === "ALL" ||
// //                 row.dataset.direction === selectedDirection;
// //             const visible =
// //                 matchesHour &&
// //                 matchesDescription &&
// //                 matchesDirection;
// //             row.hidden = !visible;
// //             if (!visible) {
// //                 return;
// //             }
// //             visibleCount++;
// //             const dayCell =
// //                 row.querySelector(".selected-day");
// //             const volumeCell =
// //                 row.querySelector(".selected-volume");
// //             if (selectedDay === "ALL") {
// //                 dayCell.textContent = "All";
// //                 volumeCell.textContent =
// //                     "Select a day";
// //                 return;
// //             }
// //             const volume =
// //                 row.dataset[
// //                     selectedDay.toLowerCase()
// //                 ];
// //             dayCell.textContent =
// //                 selectedDay;
// //             if (
// //                 volume === "" ||
// //                 volume === "None" ||
// //                 volume === "nan"
// //             ) {
// //                 volumeCell.textContent = "N/A";
// //             } else {
// //                 const numericVolume =
// //                     Number(volume);
// //                 volumeCell.textContent =
// //                     Number.isFinite(numericVolume)
// //                         ? numericVolume.toLocaleString()
// //                         : "N/A";
// //             }
// //         });
// //         resultCount.textContent =
// //             `${visibleCount} record${visibleCount === 1 ? "" : "s"} shown`;
// //     }
// //     [
// //         dayFilter,
// //         hourFilter,
// //         descriptionFilter,
// //         directionFilter,
// //     ].forEach((filter) => {
// //         filter.addEventListener(
// //             "change",
// //             updateTable
// //         );
// //     });
// //     resetButton.addEventListener(
// //         "click",
// //         () => {
// //             dayFilter.value = "ALL";
// //             hourFilter.value = "ALL";
// //             descriptionFilter.value = "ALL";
// //             directionFilter.value = "ALL";
// //             updateTable();
// //         }
// //     );
// //     updateTable();


// //   // TEST END //

// // (() => {
 
// //     const tooltip =
// //         document.getElementById("road-map-tooltip");
 
// //     const previewElement =
// //         document.getElementById("road-preview-map");
 
// //     if (!tooltip || !previewElement || !window.L) {
// //         return;
// //     }
 
// //     const title =
// //         tooltip.querySelector(".road-map-tooltip-title");
 
// //     let previewMap = null;
// //     let previewMarker = null;
// //     let currentUrl = null;
// //     let hideTimer = null;
 
 
// //     function initializeMap() {
 
// //         if (previewMap) {
// //             return;
// //         }
 
// //         previewMap = L.map(
// //             previewElement,
// //             {
// //                 zoomControl: false,
// //                 attributionControl: false,
// //                 dragging: false,
// //                 scrollWheelZoom: false,
// //                 doubleClickZoom: false,
// //             }
// //         );
 
// //         L.tileLayer(
// //             "YOUR_TILE_URL/{z}/{x}/{y}.png",
// //             {
// //                 maxZoom: 19,
// //             }
// //         ).addTo(previewMap);
 
 
// //         previewMap.on("click", () => {
 
// //             if (currentUrl) {
// //                 window.location.href = currentUrl;
// //             }
 
// //         });
// //     }
 
 
// //     function showTooltip(trigger) {
 
// //         clearTimeout(hideTimer);
 
// //         const latitude =
// //             Number(trigger.dataset.lat);
 
// //         const longitude =
// //             Number(trigger.dataset.lng);
 
// //         if (
// //             !Number.isFinite(latitude) ||
// //             !Number.isFinite(longitude)
// //         ) {
// //             return;
// //         }
 
// //         currentUrl =
// //             trigger.dataset.mapUrl;
 
// //         title.textContent =
// //             trigger.dataset.road;
 
// //         tooltip.hidden = false;
 
 
// //         /* Position tooltip below road name */
 
// //         const rect =
// //             trigger.getBoundingClientRect();
 
// //         tooltip.style.left =
// //             `${rect.left + window.scrollX}px`;
 
// //         tooltip.style.top =
// //             `${rect.bottom + window.scrollY + 8}px`;
 
 
// //         initializeMap();
 
 
// //         const location = [
// //             latitude,
// //             longitude,
// //         ];
 
// //         previewMap.setView(
// //             location,
// //             13
// //         );
 
 
// //         if (previewMarker) {
 
// //             previewMarker.setLatLng(
// //                 location
// //             );
 
// //         } else {
 
// //             previewMarker = L.circleMarker(
// //                 location,
// //                 {
// //                     radius: 7,
// //                     color: "#ffffff",
// //                     weight: 1,
// //                     fillColor: "#e65100",
// //                     fillOpacity: 0.9,
// //                 }
// //             ).addTo(previewMap);
 
// //         }
 
 
// //         /*
// //          * Leaflet was initially created inside a
// //          * hidden element. Tell it the container
// //          * is now visible.
// //          */
 
// //         setTimeout(() => {
// //             previewMap.invalidateSize();
// //         }, 0);
// //     }
 
 
// //     function scheduleHide() {
 
// //         hideTimer = setTimeout(() => {
// //             tooltip.hidden = true;
// //         }, 200);
 
// //     }
 
 
// //     document
// //         .querySelectorAll(".road-map-trigger")
// //         .forEach((trigger) => {
 
// //             trigger.addEventListener(
// //                 "mouseenter",
// //                 () => showTooltip(trigger)
// //             );
 
// //             trigger.addEventListener(
// //                 "mouseleave",
// //                 scheduleHide
// //             );
 
// //             trigger.addEventListener(
// //                 "focus",
// //                 () => showTooltip(trigger)
// //             );
 
// //             trigger.addEventListener(
// //                 "blur",
// //                 scheduleHide
// //             );
 
// //         });
 
 
// //     /*
// //      * Keep tooltip open while user moves
// //      * from road name onto map.
// //      */
 
// //     tooltip.addEventListener(
// //         "mouseenter",
// //         () => clearTimeout(hideTimer)
// //     );
 
// //     tooltip.addEventListener(
// //         "mouseleave",
// //         scheduleHide
// //     );
 
// // })();
 

$(document).ready(function () {
    $("select").selectize({
        sortField: "text",
    });
});
 
 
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
 
 
function normaliseGeoJson(data) {
    if (!data) {
        return {
            type: "FeatureCollection",
            features: [],
        };
    }
 
    if (data.type === "FeatureCollection") {
        return data;
    }
 
    if (data.type === "Feature") {
        return {
            type: "FeatureCollection",
            features: [data],
        };
    }
 
    if (Array.isArray(data)) {
        return {
            type: "FeatureCollection",
            features: data,
        };
    }
 
    /*
     * Allow a bare GeoJSON geometry such as:
     * {type: "LineString", coordinates: [...]}
     */
    if (
        data.type === "LineString" ||
        data.type === "MultiLineString"
    ) {
        return {
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    properties: {},
                    geometry: data,
                },
            ],
        };
    }
 
    return {
        type: "FeatureCollection",
        features: [],
    };
}
 
 
(() => {
    const mapElement =
        document.getElementById("selected-road-map");
 
    const pointsElement =
        document.getElementById("road-map-points");
 
    const roadsElement =
        document.getElementById("roads-map-line");
 
    if (
        !mapElement ||
        !pointsElement ||
        !roadsElement ||
        !window.L
    ) {
        return;
    }
 
 
    /*
     * -----------------------------------------------------------
     * Parse source data once
     * -----------------------------------------------------------
     */
 
    const parsedPoints =
        parseJsonData(pointsElement);
 
    const points =
        Array.isArray(parsedPoints)
            ? parsedPoints
            : [];
 
    const parsedRoads =
        parseJsonData(roadsElement);
 
    const roads =
        normaliseGeoJson(parsedRoads);
 
 
    /*
     * -----------------------------------------------------------
     * Static UI elements
     * -----------------------------------------------------------
     */
 
    const statusElement =
        document.getElementById("selected-map-status");
 
    const subtitleElement =
        document.getElementById("selected-map-subtitle");
 
    const mainMapLink =
        document.getElementById("open-main-map");
 
 
    /*
     * -----------------------------------------------------------
     * One persistent Leaflet map
     * -----------------------------------------------------------
     */
 
    const defaultCentre = [
        -27.454178165442357,
        153.03858515277315,
    ];
 
    const map = L.map(
        mapElement,
        {
            zoomControl: true,
            attributionControl: true,
            scrollWheelZoom: false,
        }
    ).setView(defaultCentre, 7);
 
 
    /*
     * Create this tile layer once and add it only to this map.
     *
     * Replace the URL if using another licensed basemap provider.
     */
 
    L.tileLayer(
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            maxZoom: 19,
 
            attribution:
                "&copy; OpenStreetMap contributors",
 
            referrerPolicy:
                "strict-origin-when-cross-origin",
        }
    ).addTo(map);
 
 
    /*
     * Persistent reusable road layer.
     */
 
    const roadLayer = L.geoJSON(
        null,
        {
            style: {
                color: "#e65100",
                weight: 5,
                opacity: 0.9,
                lineCap: "round",
                lineJoin: "round",
            },
        }
    ).addTo(map);
 
 
    /*
     * Persistent reusable site layer.
     */
 
    const siteLayer =
        L.layerGroup().addTo(map);
 
 
    /*
     * Track the currently active matrix selection.
     */
 
    let activeSelection = null;
 
 
    /*
     * -----------------------------------------------------------
     * Data helpers
     * -----------------------------------------------------------
     */
 
    function normalise(value) {
        return String(value ?? "")
            .trim()
            .toUpperCase();
    }
 
 
    function valuesMatch(left, right) {
        return normalise(left) === normalise(right);
    }
 
 
    function firstDefined(object, keys) {
        for (const key of keys) {
            const value = object?.[key];
 
            if (
                value !== undefined &&
                value !== null &&
                value !== ""
            ) {
                return value;
            }
        }
 
        return "";
    }
 
 
    function getPointSectionId(point) {
        return firstDefined(
            point,
            [
                "rsect_id",
                "RSECT_ID",
                "road_section_id",
                "ROAD_SECTION_ID",
            ]
        );
    }
 
 
    function getPointSiteId(point) {
        return firstDefined(
            point,
            [
                "site_id",
                "SITE_ID",
                "ta_road_site_id",
                "TA_ROAD_SITE_ID",
            ]
        );
    }
 
 
    function getPointRoad(point) {
        return firstDefined(
            point,
            [
                "road",
                "ROAD_NAME",
                "road_name",
            ]
        );
    }
 
 
    function getPointDescription(point) {
        return firstDefined(
            point,
            [
                "description",
                "DESCRIPTION",
                "desc",
                "DESC",
            ]
        );
    }
 
 
    function getPointLatitude(point) {
        return Number(
            firstDefined(
                point,
                [
                    "latitude",
                    "LATITUDE",
                    "latitude_site",
                    "LATITUDE_SITE",
                ]
            ) ||
            point?.site?.latitude_site
        );
    }
 
 
    function getPointLongitude(point) {
        return Number(
            firstDefined(
                point,
                [
                    "longitude",
                    "LONGITUDE",
                    "longitude_site",
                    "LONGITUDE_SITE",
                ]
            ) ||
            point?.site?.longitude_site
        );
    }
 
 
    function getFeatureSectionId(feature) {
        return firstDefined(
            feature?.properties || {},
            [
                "rsect_id",
                "RSECT_ID",
                "road_section_id",
                "ROAD_SECTION_ID",
            ]
        );
    }
 
 
    function getFeatureRoad(feature) {
        return firstDefined(
            feature?.properties || {},
            [
                "road",
                "ROAD_NAME",
                "road_name",
                "ROAD_NAM_1",
            ]
        );
    }
 
 
    /*
     * -----------------------------------------------------------
     * Popup builder
     * -----------------------------------------------------------
     */
 
    function appendPopupLine(
        popup,
        label,
        value
    ) {
        if (
            value === undefined ||
            value === null ||
            value === ""
        ) {
            return;
        }
 
        const line =
            document.createElement("div");
 
        const labelElement =
            document.createElement("strong");
 
        labelElement.textContent =
            `${label}: `;
 
        line.append(labelElement);
 
        line.append(
            document.createTextNode(
                String(value)
            )
        );
 
        popup.append(line);
    }
 
 
    function createSitePopup(
        point,
        isSelected
    ) {
        const popup =
            document.createElement("div");
 
        const siteId =
            getPointSiteId(point);
 
        const heading =
            document.createElement("strong");
 
        heading.textContent =
            isSelected
                ? `Selected site ${siteId}`
                : `Site ${siteId}`;
 
        popup.append(heading);
 
        appendPopupLine(
            popup,
            "Road",
            getPointRoad(point)
        );
 
        appendPopupLine(
            popup,
            "Description",
            getPointDescription(point)
        );
 
        const linkUrl =
            point.url || point.map_url;
 
        if (linkUrl) {
            const link =
                document.createElement("a");
 
            link.href = linkUrl;
            link.textContent = "View road";
            link.className = "map-road-link";
 
            popup.append(link);
        }
 
        return popup;
    }
 
 
    /*
     * -----------------------------------------------------------
     * Main-map link
     * -----------------------------------------------------------
     */
 
    function updateMainMapLink(selection) {
        if (!mainMapLink) {
            return;
        }
 
        const url = new URL(
            mainMapLink.href,
            window.location.origin
        );
 
        url.searchParams.set(
            "road",
            selection.road || ""
        );
 
        url.searchParams.set(
            "rsect_id",
            selection.rsectId || ""
        );
 
        url.searchParams.set(
            "site_id",
            selection.siteId || ""
        );
 
        if (selection.description) {
            url.searchParams.set(
                "description",
                selection.description
            );
        }
 
        mainMapLink.href =
            url.toString();
    }
 
 
    /*
     * -----------------------------------------------------------
     * Road filtering
     * -----------------------------------------------------------
     */
 
    function getSelectedRoadFeatures(
        selection
    ) {
        const features =
            roads.features || [];
 
        /*
         * RSECT_ID is the preferred match because road names may
         * contain several engineering road sections.
         */
 
        if (selection.rsectId) {
            const bySection =
                features.filter((feature) =>
                    valuesMatch(
                        getFeatureSectionId(feature),
                        selection.rsectId
                    )
                );
 
            if (bySection.length) {
                return bySection;
            }
        }
 
        /*
         * Road-name fallback where RSECT_ID is unavailable.
         */
 
        if (selection.road) {
            return features.filter((feature) =>
                valuesMatch(
                    getFeatureRoad(feature),
                    selection.road
                )
            );
        }
 
        return [];
    }
 
 
    function getSelectedPoints(selection) {
        /*
         * Prefer all site locations sharing the selected RSECT_ID.
         */
 
        if (selection.rsectId) {
            const bySection =
                points.filter((point) =>
                    valuesMatch(
                        getPointSectionId(point),
                        selection.rsectId
                    )
                );
 
            if (bySection.length) {
                return bySection;
            }
        }
 
        /*
         * Road-name fallback.
         */
 
        if (selection.road) {
            return points.filter((point) =>
                valuesMatch(
                    getPointRoad(point),
                    selection.road
                )
            );
        }
 
        return [];
    }
 
 
    /*
     * -----------------------------------------------------------
     * Selection rendering
     * -----------------------------------------------------------
     */
 
    function displaySelection(selection) {
        activeSelection = selection;
 
        /*
         * Reuse the map and clear only its dynamic layers.
         */
 
        roadLayer.clearLayers();
        siteLayer.clearLayers();
 
 
        /*
         * Draw selected road section.
         */
 
        const selectedRoadFeatures =
            getSelectedRoadFeatures(selection);
 
        if (selectedRoadFeatures.length) {
            roadLayer.addData({
                type: "FeatureCollection",
                features: selectedRoadFeatures,
            });
        }
 
 
        /*
         * Draw all sites associated with the selected road section.
         */
 
        const selectedPoints =
            getSelectedPoints(selection);
 
        const siteMarkers = [];
 
        let selectedMarker = null;
 
        for (const point of selectedPoints) {
            const latitude =
                getPointLatitude(point);
 
            const longitude =
                getPointLongitude(point);
 
            if (
                !Number.isFinite(latitude) ||
                !Number.isFinite(longitude)
            ) {
                continue;
            }
 
            const pointSiteId =
                getPointSiteId(point);
 
            const isSelected =
                selection.siteId &&
                valuesMatch(
                    pointSiteId,
                    selection.siteId
                );
 
            const marker = L.circleMarker(
                [latitude, longitude],
                {
                    radius:
                        isSelected ? 9 : 6,
 
                    color:
                        "#ffffff",
 
                    weight:
                        isSelected ? 3 : 1.5,
 
                    fillColor:
                        isSelected
                            ? "#d9534f"
                            : "#1f5f8b",
 
                    fillOpacity:
                        0.95,
                }
            );
 
            marker.bindPopup(
                createSitePopup(
                    point,
                    isSelected
                )
            );
 
            marker.addTo(siteLayer);
 
            siteMarkers.push(marker);
 
            if (isSelected) {
                selectedMarker = marker;
            }
        }
 
 
        /*
         * Fit to the combination of road and site geometry.
         */
 
        const bounds =
            L.latLngBounds([]);
 
        if (
            roadLayer.getLayers().length &&
            roadLayer.getBounds().isValid()
        ) {
            bounds.extend(
                roadLayer.getBounds()
            );
        }
 
        for (const marker of siteMarkers) {
            bounds.extend(
                marker.getLatLng()
            );
        }
 
        if (bounds.isValid()) {
            map.fitBounds(
                bounds,
                {
                    padding: [25, 25],
                    maxZoom: 16,
                }
            );
        } else {
            map.setView(
                defaultCentre,
                7
            );
        }
 
 
        /*
         * Open the currently selected table site's popup.
         */
 
        if (selectedMarker) {
            /*
             * Delay until fitBounds has completed its first render.
             */
            setTimeout(() => {
                selectedMarker.openPopup();
            }, 150);
        }
 
 
        /*
         * Update map-card labels.
         */
 
        if (subtitleElement) {
            subtitleElement.textContent =
                selection.description
                    ? `${selection.road} — ${selection.description}`
                    : selection.road;
        }
 
        if (statusElement) {
            const featureCount =
                selectedRoadFeatures.length;
 
            const siteCount =
                siteMarkers.length;
 
            statusElement.textContent =
                `${featureCount} road feature` +
                `${featureCount === 1 ? "" : "s"}; ` +
                `${siteCount} site` +
                `${siteCount === 1 ? "" : "s"}`;
        }
 
        updateMainMapLink(selection);
 
 
        /*
         * Highlight the table whose title controls this selection.
         */
 
        document
            .querySelectorAll(".matrix-section")
            .forEach((section) => {
                section.classList.remove(
                    "is-map-selected"
                );
            });
 
        if (selection.trigger) {
            selection.trigger
                .closest(".matrix-section")
                ?.classList.add(
                    "is-map-selected"
                );
        }
 
 
        /*
         * Ensure correct sizing after the map card becomes visible.
         */
 
        requestAnimationFrame(() => {
            map.invalidateSize();
        });
    }
 
 
    /*
     * -----------------------------------------------------------
     * Matrix-title interaction
     * -----------------------------------------------------------
     */
 
    const triggers =
        Array.from(
            document.querySelectorAll(
                ".matrix-road-title"
            )
        );
 
    for (const trigger of triggers) {
        trigger.addEventListener(
            "click",
            () => {
                displaySelection({
                    road:
                        trigger.dataset.road || "",
 
                    description:
                        trigger.dataset.description || "",
 
                    rsectId:
                        trigger.dataset.rsectId || "",
 
                    siteId:
                        trigger.dataset.siteId || "",
 
                    trigger,
                });
            }
        );
    }
 
 
    /*
     * Initial selection:
     * use the first matrix title displayed by the server.
     */
 
    if (triggers.length) {
        triggers[0].click();
    } else {
        /*
         * Fallback for pages with map data but no matrix trigger.
         */
 
        const selectedRoad =
            mapElement.dataset.selectedRoad || "";
 
        const selectedSection =
            mapElement.dataset.rsectId || "";
 
        const selectedSite =
            mapElement.dataset.siteId || "";
 
        if (
            selectedRoad ||
            selectedSection ||
            selectedSite
        ) {
            displaySelection({
                road: selectedRoad,
                description: "",
                rsectId: selectedSection,
                siteId: selectedSite,
                trigger: null,
            });
        } else {
            map.setView(
                defaultCentre,
                7
            );
        }
    }
 
 
    /*
     * Keep map geometry correct after responsive layout changes.
     */
 
    window.addEventListener(
        "resize",
        () => {
            map.invalidateSize();
        }
    );
})();