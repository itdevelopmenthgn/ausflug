/* Tageskarten im Zeitplan: fest eingezeichnete Fußroute pro Tag (Daten in routen.js) */
(function () {
  "use strict";
  if (typeof L === "undefined" || !window.ROUTEN) return;

  var COL = { "27": "#e4572e", "28": "#8e44ad", "29": "#c0392b", "30": "#16a085", "31": "#2f7da8",
              "1": "#d4a017", "2": "#d35400", "3": "#27ae60", "4": "#34495e", "5": "#e84393", "27m": "#d35400", "29l": "#c0392b", "29t": "#c0392b", "30r": "#16a085", "3a": "#27ae60", "parade": "#d9372b", "paradeplatz": "#d9372b" };
  var EVENING = "#1f2a44";

  function pin(html, color, cls) {
    return L.divIcon({ className: "pin-wrap", html: '<span class="pin ' + (cls || "") + '" style="--c:' + color + '">' + html + "</span>",
                       iconSize: [34, 34], iconAnchor: [17, 17], popupAnchor: [0, -16] });
  }

  /* Pfeile in Laufrichtung, alle "step" Meter entlang der Linie */
  function arrows(map, line, color, step) {
    var next = step / 2, done = 0;
    for (var i = 1; i < line.length; i++) {
      var a = line[i - 1], b = line[i], k = Math.cos(a[0] * Math.PI / 180);
      var dy = (b[0] - a[0]) * 111320, dx = (b[1] - a[1]) * 111320 * k, len = Math.sqrt(dx * dx + dy * dy);
      if (!len) continue;
      var deg = Math.atan2(dx, dy) * 180 / Math.PI;
      while (next <= done + len) {
        var f = (next - done) / len;
        L.marker([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], { interactive: false, keyboard: false, zIndexOffset: -1000,
          icon: L.divIcon({ className: "pin-wrap", iconSize: [20, 20], iconAnchor: [10, 10],
            html: '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" style="display:block;transform:rotate(' + deg.toFixed(0) + 'deg)"><path d="M10 1 L18 18 L10 13.5 L2 18 Z" fill="' + color + '" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>' }) }).addTo(map);
        next += step;
      }
      done += len;
    }
  }

  function build(box) {
    if (box._map) { box._map.invalidateSize(); return; }
    var day = box.getAttribute("data-day");
    var segs = window.ROUTEN[day];
    if (!segs) return;
    var map = L.map(box, { scrollWheelZoom: false, tap: true });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);

    var bounds = [], n = 0;
    segs.forEach(function (seg, si) {
      var evening = si > 0;
      var color = seg.c || (evening ? EVENING : (COL[day] || "#d9572b"));
      if (!seg.d) L.polyline(seg.line, { color: "#fff", weight: seg.c ? 11 : 9, opacity: .9 }).addTo(map);
      L.polyline(seg.line, { color: color, weight: seg.c && !seg.d ? 7 : 5, opacity: .95, dashArray: seg.d || (evening && !seg.c ? "8 9" : null) }).addTo(map);
      var step = +box.getAttribute("data-arrows");
      if (step) arrows(map, seg.line, color, step);
      seg.line.forEach(function (p) { bounds.push(p); });
      var seen = {};
      seg.marks.forEach(function (m) {
        var key = m.lat + "," + m.lng;
        if (seen[key]) return;           // Start = Ende nur einmal zeigen
        seen[key] = 1;
        var html, cls;
        if (m.k === "s") { html = m.e; cls = "stop"; }
        else { n++; html = '<b class="num">' + n + "</b>" + m.e; cls = "num-pin"; }
        L.marker([m.lat, m.lng], { icon: pin(html, color, cls), title: m.n })
          .bindPopup("<strong>" + (m.k === "s" ? "" : n + ". ") + m.e + " " + m.n + "</strong>")
          .addTo(map);
      });
    });
    if (box.hasAttribute("data-focus")) bounds = segs[0].marks.map(function (m) { return [m.lat, m.lng]; });
    map.fitBounds(L.latLngBounds(bounds), { padding: [24, 24] });
    box._map = map;
  }

  document.querySelectorAll(".daymap[data-solo]").forEach(build);
  document.querySelectorAll("details.day").forEach(function (d) {
    var boxes = d.querySelectorAll(".daymap");
    function all() { boxes.forEach(build); }
    if (d.open) all();
    d.addEventListener("toggle", function () { if (d.open) setTimeout(all, 30); });
  });
})();
