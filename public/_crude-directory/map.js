/* Map view and trip planner for the directory. Uses Leaflet (bundled in /static/vendor),
   OpenStreetMap tiles and the public OSRM router. Coordinates come from the local geocode cache. */
(() => {
  "use strict";
  const D = window.CrudeDir;
  const $ = (id) => document.getElementById(id);
  const esc = D.esc;

  const STATUS_ORDER = ["up_to_date", "updated", "unverified", "outdated", "inactive"];
  const STATUS_SHORT = {
    up_to_date: "Up to date", updated: "Updated", unverified: "Unverified",
    outdated: "Outdated", inactive: "Inactive",
  };
  const OSRM = "https://router.project-osrm.org";
  const M_PER_MILE = 1609.344;

  const S = {
    ready: false,
    offices: [],
    byId: new Map(),
    markers: new Map(),
    filters: { statuses: new Set(STATUS_ORDER), company: "", state: "", onlyConfirmed: false },
    trips: [],
    trip: blankTrip(),
    route: null,       // { legs:[{miles,minutes}], miles, minutes, estimated }
    picking: false,
    fitted: false,
  };
  let map, cluster, routeLayer, startMarker, saveTimer, routeSeq = 0;

  function blankTrip() {
    return { id: null, name: "", auto: true, start: null, stops: [], round: false };
  }

  // ---------- formatting ----------
  const fmtMiles = (mi) => (mi >= 100 ? Math.round(mi).toLocaleString() : mi.toFixed(1)) + " mi";
  function fmtMinutes(min) {
    const m = Math.round(min);
    if (m < 60) return `${m} min`;
    return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
  }
  function haversineMiles(a, b) {
    const R = 3958.8, toR = Math.PI / 180;
    const dLat = (b.lat - a.lat) * toR, dLon = (b.lon - a.lon) * toR;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  const companyLabel = (o) => (o.company_now && o.company_now !== o.company_name ? `${o.company_now} (was ${o.company_name})` : o.company_name);

  // ---------- map setup ----------
  function initMap() {
    map = L.map("mapCanvas", { zoomControl: true, preferCanvas: false }).setView([32.5, -98.5], 5);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    }).addTo(map);
    cluster = L.markerClusterGroup({
      maxClusterRadius: 38,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
      iconCreateFunction: (c) => L.divIcon({
        html: `<span>${c.getChildCount()}</span>`,
        className: "map-cluster",
        iconSize: [34, 34],
      }),
    });
    map.addLayer(cluster);
    routeLayer = L.layerGroup().addTo(map);
    map.on("click", (e) => {
      if (!S.picking) return;
      setPicking(false);
      setStart({ label: `Map point ${e.latlng.lat.toFixed(4)}, ${e.latlng.lng.toFixed(4)}`, lat: e.latlng.lat, lon: e.latlng.lng });
    });
    map.on("popupopen", (e) => bindPopup(e.popup.getElement()));
  }

  function markerIcon(o) {
    const idx = S.trip.stops.indexOf(o.id);
    const inner = idx >= 0 ? idx + 1 : (o.here > 0 ? o.here : "");
    const cls = ["map-pin", `pin-${o.status}`];
    if (o.precision === "city") cls.push("pin-approx");
    if (idx >= 0) cls.push("pin-stop");
    return L.divIcon({ html: `<span>${inner}</span>`, className: cls.join(" "), iconSize: [26, 26], iconAnchor: [13, 13], popupAnchor: [0, -12] });
  }

  function contactLine(p) {
    const name = `<button class="map-link" data-contact="${p.id}">${esc(p.name)}</button>`;
    const title = p.title ? ` <span class="map-muted">· ${esc(p.title)}</span>` : "";
    if (p.status === "updated" || p.status === "outdated" || p.status === "inactive") {
      const where = p.now_company ? `now at ${esc(p.now_company)}${p.now_region ? ", " + esc(p.now_region) : ""}` : STATUS_SHORT[p.status].toLowerCase();
      return `<li>${name} <span class="map-muted">— ${where}</span></li>`;
    }
    const phone = p.phone || p.cell;
    return `<li>${name}${title}${phone ? ` <span class="map-muted">· ${esc(phone)}</span>` : ""}</li>`;
  }

  function popupHtml(o) {
    const here = o.contacts.filter((p) => p.status === "up_to_date");
    const unchecked = o.contacts.filter((p) => p.status === "unverified");
    const gone = o.contacts.filter((p) => !["up_to_date", "unverified"].includes(p.status));
    const group = (label, arr) => arr.length ? `<div class="map-pop-group"><div class="map-pop-label">${label} (${arr.length})</div><ul>${arr.map(contactLine).join("")}</ul></div>` : "";
    const inTrip = S.trip.stops.includes(o.id);
    return `
      <div class="map-pop" data-office="${o.id}">
        <div class="map-pop-title">${esc(companyLabel(o))}</div>
        <div class="map-pop-status">${D.statusBadgeHtml(o.status)} <span class="map-muted">office address</span></div>
        <div class="map-pop-addr">${esc(o.address)}</div>
        ${o.precision === "city" ? `<div class="map-pop-warn">Approximate: placed at the city, not the street address.</div>` : ""}
        ${o.moved ? `<div class="map-muted map-pop-old">2014 address: ${esc(o.address_2014)}</div>` : ""}
        ${group("Confirmed still here", here)}
        ${group("Listed in 2014, not confirmed", unchecked)}
        ${group("Moved on or inactive", gone)}
        ${o.contacts.length ? "" : `<div class="map-muted">No contacts listed at this office.</div>`}
        <div class="map-pop-actions">
          <button class="btn btn-sm ${inTrip ? "btn-secondary" : "btn-primary"}" data-trip-toggle="${o.id}">${inTrip ? "Remove from trip" : "Add to trip"}</button>
          <button class="btn btn-sm btn-ghost" data-office-open="${o.id}">Office details</button>
        </div>
      </div>`;
  }

  function bindPopup(el) {
    if (!el) return;
    el.querySelectorAll("[data-contact]").forEach((b) => b.addEventListener("click", () => D.openContactDrawer(Number(b.dataset.contact))));
    el.querySelectorAll("[data-office-open]").forEach((b) => b.addEventListener("click", () => D.openOfficeDrawer(Number(b.dataset.officeOpen))));
    el.querySelectorAll("[data-trip-toggle]").forEach((b) => b.addEventListener("click", () => {
      toggleStop(Number(b.dataset.tripToggle));
      map.closePopup();
    }));
  }

  // ---------- data + filters ----------
  function passes(o, filtersOnly = false) {
    const f = S.filters;
    if (!filtersOnly && S.trip.stops.includes(o.id)) return true; // trip stops always stay visible
    if (!f.statuses.has(o.status)) return false;
    if (f.company && String(o.company_id) !== f.company) return false;
    if (f.state && o.state !== f.state) return false;
    if (f.onlyConfirmed && o.here === 0) return false;
    return true;
  }

  function renderMarkers() {
    cluster.clearLayers();
    S.markers.clear();
    let shown = 0;
    const layers = [];
    for (const o of S.offices) {
      if (o.lat == null || !passes(o)) continue;
      const m = L.marker([o.lat, o.lon], { icon: markerIcon(o), title: `${o.company_name} — ${STATUS_SHORT[o.status]}`, alt: `${o.company_name}, ${STATUS_SHORT[o.status]}` });
      m.bindPopup(() => popupHtml(o), { maxWidth: 340, minWidth: 260, autoPanPaddingTopLeft: [56, 12], autoPanPaddingBottomRight: [12, 12] });
      S.markers.set(o.id, m);
      layers.push(m);
      shown++;
    }
    cluster.addLayers(layers);
    const mappable = S.offices.filter((o) => o.lat != null).length;
    $("mapCount").textContent = `Showing ${shown} of ${mappable} mapped offices`;
    if (!S.fitted && layers.length) {
      const us = S.offices.filter((o) => o.lat != null && (o.country === "USA" || o.country === "Canada"));
      map.fitBounds(L.latLngBounds(us.map((o) => [o.lat, o.lon])).pad(0.05));
      S.fitted = true;
    }
  }

  function renderFilters() {
    const counts = {};
    for (const o of S.offices) if (o.lat != null) counts[o.status] = (counts[o.status] || 0) + 1;
    $("mapStatusPills").innerHTML = STATUS_ORDER.map((st) => `
      <button type="button" class="map-pill${S.filters.statuses.has(st) ? " on" : ""}" data-status="${st}" aria-pressed="${S.filters.statuses.has(st)}">
        <span class="map-dot pin-${st}"></span>${STATUS_SHORT[st]} <span class="map-pill-n">${counts[st] || 0}</span>
      </button>`).join("");
    $("mapStatusPills").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
      const st = b.dataset.status;
      if (S.filters.statuses.has(st)) S.filters.statuses.delete(st); else S.filters.statuses.add(st);
      renderFilters();
      renderMarkers();
    }));

    const keep = (sel, html) => { const v = sel.value; sel.innerHTML = html; sel.value = v; };
    const companies = new Map();
    const states = new Map();
    for (const o of S.offices) {
      companies.set(o.company_id, o.company_name);
      if (o.state) states.set(o.state, (states.get(o.state) || 0) + 1);
    }
    keep($("mapCompany"), `<option value="">All companies</option>` +
      [...companies].sort((a, b) => a[1].localeCompare(b[1])).map(([id, n]) => `<option value="${id}">${esc(n)}</option>`).join(""));
    keep($("mapState"), `<option value="">All</option>` +
      [...states].sort((a, b) => a[0].localeCompare(b[0])).map(([s, n]) => `<option value="${esc(s)}">${esc(s)} (${n})</option>`).join(""));
  }

  function renderFootnote() {
    const approx = S.offices.filter((o) => o.precision === "city");
    const failed = S.offices.filter((o) => o.precision === "failed");
    const pending = S.offices.filter((o) => o.precision === "pending");
    const parts = [
      `<span class="map-legend"><span class="map-pin-demo pin-up_to_date"><span>2</span></span> A number in a marker is how many contacts are confirmed still there. <span class="map-pin-demo pin-unverified pin-approx"><span></span></span> Dashed outline: placed at the city only.</span>`,
    ];
    if (approx.length) parts.push(`<span>${approx.length} offices are placed at city level (mostly PO boxes).</span>`);
    if (pending.length) parts.push(`<span>${pending.length} addresses have not been located yet. <button class="btn btn-sm btn-secondary" id="mapLocate" type="button">Locate them</button></span>`);
    if (failed.length) {
      parts.push(`<details class="map-failed"><summary>${failed.length} addresses could not be located and are not on the map</summary><ul>${failed.map((o) =>
        `<li><button class="map-link" data-office-open="${o.id}">${esc(o.company_name)}</button> <span class="map-muted">— ${esc(o.address)}</span></li>`).join("")}</ul></details>`);
    }
    const el = $("mapFootnote");
    el.innerHTML = parts.join("");
    el.querySelectorAll("[data-office-open]").forEach((b) => b.addEventListener("click", () => D.openOfficeDrawer(Number(b.dataset.officeOpen))));
    const loc = $("mapLocate");
    if (loc) loc.addEventListener("click", locateMissing);
  }

  async function locateMissing() {
    const btn = $("mapLocate");
    btn.disabled = true;
    try {
      let remaining = 1;
      while (remaining > 0) {
        const r = await D.apiSend("POST", "/api/map/locate-missing", { limit: 5 });
        remaining = r.remaining;
        btn.textContent = remaining ? `Locating… ${remaining} left` : "Done";
        if (!r.located) break;
      }
    } catch (e) {
      D.showToast("Address lookup failed. Try again later.");
    }
    await loadOffices();
  }

  async function loadOffices() {
    const data = await D.apiGet("/api/map/offices");
    S.offices = data.offices;
    S.byId = new Map(S.offices.map((o) => [o.id, o]));
    renderFilters();
    renderMarkers();
    renderFootnote();
    renderTrip();
  }

  // ---------- trip ----------
  function tripPoints() {
    const pts = [];
    if (S.trip.start) pts.push({ kind: "start", lat: S.trip.start.lat, lon: S.trip.start.lon, label: S.trip.start.label });
    for (const id of S.trip.stops) {
      const o = S.byId.get(id);
      if (o && o.lat != null) pts.push({ kind: "stop", id, lat: o.lat, lon: o.lon, label: o.address });
    }
    if (S.trip.round && pts.length > 1) pts.push({ ...pts[0], kind: "return" });
    return pts;
  }

  function toggleStop(id) {
    const i = S.trip.stops.indexOf(id);
    if (i >= 0) S.trip.stops.splice(i, 1); else S.trip.stops.push(id);
    tripChanged();
  }

  function setStart(start) {
    S.trip.start = start;
    $("tripStartInput").value = "";
    tripChanged();
  }

  function setPicking(on) {
    S.picking = on;
    $("mapCanvas").classList.toggle("picking", on);
    $("tripStartPick").textContent = on ? "Click the map… (cancel)" : "Pick on map";
  }

  function tripChanged({ reroute = true } = {}) {
    renderMarkers();
    renderTrip();
    if (reroute) updateRoute();
    scheduleSave();
  }

  function renderTrip() {
    const t = S.trip;
    if (document.activeElement !== $("tripName")) $("tripName").value = t.name;
    $("tripRound").checked = t.round;
    $("tripStartCurrent").innerHTML = t.start
      ? `<span class="map-dot pin-start"></span> ${esc(t.start.label)}`
      : `<span class="map-muted">No start set: the route begins at stop 1.</span>`;
    $("tripStopCount").textContent = t.stops.length ? `(${t.stops.length})` : "";
    $("tripEmpty").style.display = t.stops.length ? "none" : "";
    const legOffset = t.start ? 0 : -1; // leg index that arrives at stop i
    $("tripStops").innerHTML = t.stops.map((id, i) => {
      const o = S.byId.get(id);
      if (!o) return "";
      const leg = S.route && S.route.legs[i + legOffset];
      const legTxt = leg ? `${fmtMiles(leg.miles)} · ${fmtMinutes(leg.minutes)} from ${i + legOffset === 0 && t.start ? "start" : "previous"}` : "";
      const who = o.here ? `${o.here} confirmed here` : (o.unchecked ? `${o.unchecked} not confirmed` : "no one confirmed");
      return `<li class="trip-stop" data-id="${id}">
        <span class="trip-num pin-${o.status}">${i + 1}</span>
        <div class="trip-stop-body">
          <button class="map-link trip-stop-name" data-focus="${id}">${esc(companyLabel(o))}</button>
          <div class="map-muted trip-stop-addr">${esc(o.address)}</div>
          <div class="trip-stop-meta">${esc(STATUS_SHORT[o.status])} · ${who}${o.lat == null ? " · not on map" : ""}</div>
          ${legTxt ? `<div class="trip-leg">${legTxt}</div>` : ""}
        </div>
        <div class="trip-stop-btns">
          <button type="button" class="icon-btn" data-move="-1" aria-label="Move up" ${i === 0 ? "disabled" : ""}><svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 10 8 6 12 10"/></svg></button>
          <button type="button" class="icon-btn" data-move="1" aria-label="Move down" ${i === t.stops.length - 1 ? "disabled" : ""}><svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 6 8 10 12 6"/></svg></button>
          <button type="button" class="icon-btn" data-remove aria-label="Remove stop">✕</button>
        </div>
      </li>`;
    }).join("");
    $("tripStops").querySelectorAll(".trip-stop").forEach((li) => {
      const id = Number(li.dataset.id);
      li.querySelector("[data-focus]").addEventListener("click", () => focusOffice(id));
      li.querySelector("[data-remove]").addEventListener("click", () => toggleStop(id));
      li.querySelectorAll("[data-move]").forEach((b) => b.addEventListener("click", () => {
        const i = S.trip.stops.indexOf(id), j = i + Number(b.dataset.move);
        if (j < 0 || j >= S.trip.stops.length) return;
        [S.trip.stops[i], S.trip.stops[j]] = [S.trip.stops[j], S.trip.stops[i]];
        tripChanged();
      }));
    });
    renderSummary();
    renderLinks();
    $("tripOptimize").disabled = t.stops.length < 3 && !(t.start && t.stops.length >= 2);
    $("tripDelete").disabled = !t.id;
  }

  function renderSummary() {
    const el = $("tripSummary");
    const r = S.route;
    if (!r || !r.legs.length) { el.innerHTML = ""; return; }
    const back = S.trip.round ? r.legs[r.legs.length - 1] : null;
    el.innerHTML = `
      <div class="trip-total"><strong>${fmtMiles(r.miles)}</strong> · <strong>${fmtMinutes(r.minutes)}</strong> driving${r.estimated ? " (estimate)" : ""}</div>
      ${back ? `<div class="map-muted">Includes ${fmtMiles(back.miles)} · ${fmtMinutes(back.minutes)} back to the start.</div>` : ""}
      ${r.estimated ? `<div class="map-pop-warn">The routing service did not answer, so these are straight-line estimates.</div>` : ""}`;
  }

  function focusOffice(id) {
    const o = S.byId.get(id), m = S.markers.get(id);
    if (!o || o.lat == null) return;
    if (m) cluster.zoomToShowLayer(m, () => m.openPopup());
    else map.setView([o.lat, o.lon], 14);
  }

  // ---------- routing ----------
  const coordStr = (pts) => pts.map((p) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`).join(";");

  async function updateRoute() {
    const seq = ++routeSeq;
    const pts = tripPoints();
    routeLayer.clearLayers();
    if (startMarker) { map.removeLayer(startMarker); startMarker = null; }
    if (S.trip.start) {
      startMarker = L.marker([S.trip.start.lat, S.trip.start.lon], {
        icon: L.divIcon({ html: "<span>S</span>", className: "map-pin pin-start", iconSize: [26, 26], iconAnchor: [13, 13] }),
        title: "Trip start", zIndexOffset: 1000,
      }).addTo(map).bindPopup(`<strong>Start</strong><br>${esc(S.trip.start.label)}`);
    }
    if (pts.length < 2) { S.route = null; renderTrip(); return; }
    let route;
    try {
      const res = await fetch(`${OSRM}/route/v1/driving/${coordStr(pts)}?overview=full&geometries=geojson`);
      const data = await res.json();
      if (!res.ok || data.code !== "Ok") throw new Error(data.code || res.status);
      const r = data.routes[0];
      route = {
        legs: r.legs.map((l) => ({ miles: l.distance / M_PER_MILE, minutes: l.duration / 60 })),
        miles: r.distance / M_PER_MILE, minutes: r.duration / 60, estimated: false,
        line: r.geometry.coordinates.map(([x, y]) => [y, x]),
      };
    } catch (e) {
      // Straight-line fallback: 1.25x the distance at 50 mph
      const legs = pts.slice(1).map((p, i) => { const mi = haversineMiles(pts[i], p) * 1.25; return { miles: mi, minutes: mi / 50 * 60 }; });
      route = { legs, miles: legs.reduce((a, l) => a + l.miles, 0), minutes: legs.reduce((a, l) => a + l.minutes, 0), estimated: true, line: pts.map((p) => [p.lat, p.lon]) };
    }
    if (seq !== routeSeq) return;
    S.route = route;
    L.polyline(route.line, { className: "map-route-casing", weight: 8, opacity: 0.9 }).addTo(routeLayer);
    L.polyline(route.line, { className: "map-route", weight: 4, opacity: 1, dashArray: route.estimated ? "6 8" : null }).addTo(routeLayer);
    renderTrip();
  }

  async function durationMatrix(pts) {
    try {
      const res = await fetch(`${OSRM}/table/v1/driving/${coordStr(pts)}?annotations=duration`);
      const data = await res.json();
      if (!res.ok || data.code !== "Ok") throw new Error(data.code);
      if (data.durations.some((row) => row.some((v) => v == null))) throw new Error("unroutable");
      return data.durations;
    } catch (e) {
      return pts.map((a) => pts.map((b) => haversineMiles(a, b) / 50 * 3600));
    }
  }

  function tourCost(order, m, round) {
    let c = 0;
    for (let i = 1; i < order.length; i++) c += m[order[i - 1]][order[i]];
    if (round) c += m[order[order.length - 1]][order[0]];
    return c;
  }

  // Best visiting order with the first point fixed. Exact for up to 9 points, otherwise nearest-neighbour + 2-opt.
  function bestOrder(m, round) {
    const n = m.length;
    const rest = [...Array(n).keys()].slice(1);
    if (n <= 9) {
      let best = null, bestCost = Infinity;
      const permute = (arr, k) => {
        if (k === arr.length) {
          const order = [0, ...arr], c = tourCost(order, m, round);
          if (c < bestCost) { bestCost = c; best = order.slice(); }
          return;
        }
        for (let i = k; i < arr.length; i++) {
          [arr[k], arr[i]] = [arr[i], arr[k]];
          permute(arr, k + 1);
          [arr[k], arr[i]] = [arr[i], arr[k]];
        }
      };
      permute(rest, 0);
      return best;
    }
    const order = [0], left = new Set(rest);
    while (left.size) {
      const last = order[order.length - 1];
      let pick = null;
      for (const j of left) if (pick === null || m[last][j] < m[last][pick]) pick = j;
      order.push(pick); left.delete(pick);
    }
    let improved = true;
    while (improved) {
      improved = false;
      for (let i = 1; i < n - 1; i++) for (let k = i + 1; k < n; k++) {
        const cand = [...order.slice(0, i), ...order.slice(i, k + 1).reverse(), ...order.slice(k + 1)];
        if (tourCost(cand, m, round) + 1e-6 < tourCost(order, m, round)) { order.splice(0, n, ...cand); improved = true; }
      }
    }
    return order;
  }

  async function optimize() {
    const stops = S.trip.stops.filter((id) => S.byId.get(id) && S.byId.get(id).lat != null);
    const unmapped = S.trip.stops.filter((id) => !stops.includes(id));
    const pts = [];
    if (S.trip.start) pts.push(S.trip.start);
    for (const id of stops) pts.push(S.byId.get(id));
    if (pts.length < 3) return;
    const btn = $("tripOptimize");
    btn.disabled = true; btn.textContent = "Working…";
    try {
      const m = await durationMatrix(pts);
      const order = bestOrder(m, S.trip.round);
      const off = S.trip.start ? 1 : 0;
      const before = S.trip.stops.join(",");
      S.trip.stops = [...order.slice(off ? 1 : 0).map((i) => stops[i - off]), ...unmapped];
      D.showToast(before === S.trip.stops.join(",") ? "Already in the best order." : "Stops reordered for the shortest drive.");
      tripChanged();
    } finally {
      btn.textContent = "Find best order";
      renderTrip();
    }
  }

  // ---------- taking the trip out ----------
  function renderLinks() {
    const el = $("tripLinks");
    const names = [];
    if (S.trip.start) names.push(S.trip.start.label.startsWith("Map point") ? `${S.trip.start.lat},${S.trip.start.lon}` : S.trip.start.label);
    for (const id of S.trip.stops) { const o = S.byId.get(id); if (o) names.push(o.address); }
    if (S.trip.round && names.length > 1) names.push(names[0]);
    if (names.length < 2) { el.innerHTML = ""; return; }
    // Google Maps links take an origin, a destination and up to 9 waypoints.
    const chunks = [];
    for (let i = 0; i < names.length - 1; i += 10) chunks.push(names.slice(i, i + 11));
    el.innerHTML = chunks.map((c, i) => {
      const p = new URLSearchParams({ api: "1", travelmode: "driving", origin: c[0], destination: c[c.length - 1] });
      if (c.length > 2) p.set("waypoints", c.slice(1, -1).join("|"));
      return `<a class="btn btn-sm btn-secondary" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?${p.toString()}">Open in Google Maps${chunks.length > 1 ? ` (part ${i + 1})` : ""}</a>`;
    }).join("");
  }

  function stopListText() {
    const t = S.trip, lines = [t.name || "Trip"];
    if (S.route) lines.push(`${fmtMiles(S.route.miles)}, ${fmtMinutes(S.route.minutes)} driving${S.route.estimated ? " (estimate)" : ""}`);
    if (t.start) lines.push("", `Start: ${t.start.label}`);
    t.stops.forEach((id, i) => {
      const o = S.byId.get(id);
      if (!o) return;
      lines.push("", `${i + 1}. ${companyLabel(o)} [${STATUS_SHORT[o.status]}]`, `   ${o.address}`);
      const leg = S.route && S.route.legs[i + (t.start ? 0 : -1)];
      if (leg) lines.push(`   ${fmtMiles(leg.miles)}, ${fmtMinutes(leg.minutes)} from ${i === 0 && t.start ? "start" : "previous stop"}`);
      for (const p of o.contacts.filter((p) => p.status === "up_to_date")) lines.push(`   - ${p.name}${p.title ? ", " + p.title : ""}${p.phone || p.cell ? " · " + (p.phone || p.cell) : ""} (confirmed here)`);
      for (const p of o.contacts.filter((p) => p.status === "unverified")) lines.push(`   - ${p.name}${p.title ? ", " + p.title : ""}${p.phone || p.cell ? " · " + (p.phone || p.cell) : ""} (2014 listing, not confirmed)`);
    });
    if (t.round && t.start) lines.push("", `Return to: ${t.start.label}`);
    return lines.join("\n");
  }

  function printTrip() {
    const w = window.open("", "_blank");
    if (!w) { D.showToast("Allow pop-ups to print, or use Copy stop list."); return; }
    w.document.write(`<!doctype html><title>${esc(S.trip.name || "Trip")}</title><pre style="font:14px/1.5 -apple-system,Segoe UI,sans-serif;white-space:pre-wrap;margin:24px">${esc(stopListText())}</pre>`);
    w.document.close();
    w.focus();
    w.print();
  }

  // ---------- saving ----------
  function tripData() {
    return { start: S.trip.start, stops: S.trip.stops, round: S.trip.round, auto: S.trip.auto };
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveTrip, 600);
  }

  async function saveTrip() {
    const t = S.trip;
    if (!t.id && !t.stops.length && !t.start && !t.name) return;
    try {
      if (t.auto || !t.name) { t.auto = true; t.name = defaultName(); }
      const body = { name: t.name, data: tripData() };
      const saved = t.id ? await D.apiSend("PUT", `/api/trips/${t.id}`, body) : await D.apiSend("POST", "/api/trips", body);
      if (S.trip !== t) return;
      t.id = saved.id; t.name = saved.name;
      localStorage.setItem("crudeDirTrip", String(t.id));
      const i = S.trips.findIndex((x) => x.id === saved.id);
      if (i >= 0) S.trips[i] = saved; else S.trips.unshift(saved);
      renderTripSelect();
      if (document.activeElement !== $("tripName")) $("tripName").value = t.name;
      $("tripDelete").disabled = false;
    } catch (e) {
      D.showToast("Could not save the trip.");
    }
  }

  function defaultName() {
    const cities = [];
    for (const id of S.trip.stops) { const o = S.byId.get(id); if (o && o.city && !cities.includes(o.city)) cities.push(o.city); }
    if (!cities.length) return "Untitled trip";
    return cities.length <= 2 ? `${cities.join(" & ")} trip` : `${cities[0]} to ${cities[cities.length - 1]} trip`;
  }

  function renderTripSelect() {
    const sel = $("tripSelect");
    sel.innerHTML = `<option value="">${S.trips.length ? "Unsaved new trip" : "No saved trips yet"}</option>` +
      S.trips.map((t) => `<option value="${t.id}">${esc(t.name)} (${(t.data.stops || []).length} stops)</option>`).join("");
    sel.value = S.trip.id ? String(S.trip.id) : "";
  }

  function openTrip(saved) {
    clearTimeout(saveTimer);
    S.trip = saved
      ? { id: saved.id, name: saved.name, auto: !!saved.data.auto, start: saved.data.start || null, stops: (saved.data.stops || []).filter((id) => S.byId.has(id)), round: !!saved.data.round }
      : blankTrip();
    S.route = null;
    if (saved) localStorage.setItem("crudeDirTrip", String(saved.id)); else localStorage.removeItem("crudeDirTrip");
    renderTripSelect();
    renderMarkers();
    renderTrip();
    updateRoute();
    const pts = tripPoints();
    if (pts.length > 1) map.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lon])).pad(0.2));
  }

  async function loadTrips() {
    S.trips = (await D.apiGet("/api/trips")).items;
    const last = Number(localStorage.getItem("crudeDirTrip"));
    const saved = S.trips.find((t) => t.id === last);
    if (saved) openTrip(saved); else renderTripSelect();
  }

  // ---------- controls ----------
  function bindControls() {
    $("mapCompany").addEventListener("change", (e) => { S.filters.company = e.target.value; renderMarkers(); zoomToShown(); });
    $("mapState").addEventListener("change", (e) => { S.filters.state = e.target.value; renderMarkers(); zoomToShown(); });
    $("mapOnlyConfirmed").addEventListener("change", (e) => { S.filters.onlyConfirmed = e.target.checked; renderMarkers(); });

    $("tripName").addEventListener("input", (e) => { S.trip.name = e.target.value; S.trip.auto = !e.target.value.trim(); scheduleSave(); });
    $("tripRound").addEventListener("change", (e) => { S.trip.round = e.target.checked; tripChanged(); });
    $("tripStartPick").addEventListener("click", () => setPicking(!S.picking));
    $("tripStartClear").addEventListener("click", () => { setPicking(false); S.trip.start = null; tripChanged(); });
    const setFromInput = async () => {
      const q = $("tripStartInput").value.trim();
      if (!q) return;
      $("tripStartSet").disabled = true;
      try {
        const g = await D.apiGet("/api/map/geocode", { q });
        setStart({ label: q, lat: g.lat, lon: g.lon });
        const pts = tripPoints();
        if (pts.length > 1) map.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lon])).pad(0.2));
        else map.setView([g.lat, g.lon], 10);
      } catch (e) {
        D.showToast("Could not find that address. Try a city, or pick the start on the map.");
      } finally {
        $("tripStartSet").disabled = false;
      }
    };
    $("tripStartSet").addEventListener("click", setFromInput);
    $("tripStartInput").addEventListener("keydown", (e) => { if (e.key === "Enter") setFromInput(); });

    $("tripOptimize").addEventListener("click", optimize);
    $("tripCopy").addEventListener("click", () => {
      D.copyText(stopListText(), "Stop list");
    });
    $("tripPrint").addEventListener("click", printTrip);
    $("tripNew").addEventListener("click", () => openTrip(null));
    $("tripSelect").addEventListener("change", (e) => openTrip(S.trips.find((t) => String(t.id) === e.target.value) || null));
    $("tripDelete").addEventListener("click", async () => {
      if (!S.trip.id || !window.confirm(`Delete the trip “${S.trip.name}”?`)) return;
      const id = S.trip.id;
      await D.apiSend("DELETE", `/api/trips/${id}`);
      S.trips = S.trips.filter((t) => t.id !== id);
      openTrip(null);
    });
  }

  function zoomToShown() {
    const pts = S.offices.filter((o) => o.lat != null && passes(o, true) && (S.filters.company || S.filters.state));
    if (pts.length) map.fitBounds(L.latLngBounds(pts.map((o) => [o.lat, o.lon])).pad(0.2), { maxZoom: 14 });
  }

  async function show() {
    try {
      if (!S.ready) {
        S.ready = true;
        initMap();
        bindControls();
        await loadOffices();
        await loadTrips();
      } else {
        await loadOffices(); // statuses and addresses may have been edited in a drawer
      }
      setTimeout(() => map.invalidateSize(), 50);
    } catch (e) {
      console.error(e);
      D.showToast("Failed to load the map.");
    }
  }

  window.CrudeMap = { show };
  // app.js may have switched to #map before this file loaded
  if (window.location.hash === "#map" && document.getElementById("panel-map").classList.contains("active")) show();
})();
