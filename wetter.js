/* Live-Wetter für Rom (Open-Meteo, ohne Schlüssel). Funktioniert ohne Daten still weiter. */
(function () {
  "use strict";
  var URL = "https://api.open-meteo.com/v1/forecast?latitude=41.89&longitude=12.48" +
    "&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunset" +
    "&timezone=Europe%2FRome&forecast_days=16";
  var KEY = "romreise.wetter.v1", MAXAGE = 30 * 60 * 1000;
  var TRIP = [["27", "2026-12-27", "So 27.12."], ["28", "2026-12-28", "Mo 28.12."], ["29", "2026-12-29", "Di 29.12."],
              ["30", "2026-12-30", "Mi 30.12."], ["31", "2026-12-31", "Do 31.12."], ["1", "2027-01-01", "Fr 1.1."],
              ["2", "2027-01-02", "Sa 2.1."], ["3", "2027-01-03", "So 3.1."], ["4", "2027-01-04", "Mo 4.1."], ["5", "2027-01-05", "Di 5.1."]];
  var WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

  function wmo(c) {
    if (c === 0) return ["☀️", "sonnig"];
    if (c === 1) return ["🌤️", "überwiegend sonnig"];
    if (c === 2) return ["⛅", "teils bewölkt"];
    if (c === 3) return ["☁️", "bewölkt"];
    if (c === 45 || c === 48) return ["🌫️", "Nebel"];
    if (c >= 51 && c <= 57) return ["🌦️", "Nieselregen"];
    if (c >= 61 && c <= 67) return ["🌧️", "Regen"];
    if (c >= 71 && c <= 77) return ["🌨️", "Schnee"];
    if (c >= 80 && c <= 82) return ["🌦️", "Regenschauer"];
    if (c === 85 || c === 86) return ["🌨️", "Schneeschauer"];
    if (c >= 95) return ["⛈️", "Gewitter"];
    return ["🌡️", "–"];
  }
  function r(x) { return Math.round(x); }
  var HIST = window.WETTER_HISTORIE || {};
  function hist(iso) { return HIST[iso.slice(5)]; }
  function histTxt(h) { return "Ø " + r(h.avgmax) + "° / " + r(h.avgmin) + "° · 🌧 " + h.raindays + " von " + h.n + " Jahren"; }
  function el(id) { return document.getElementById(id); }
  function fmtDay(iso) { var d = new Date(iso + "T12:00:00"); return WD[d.getDay()] + " " + d.getDate() + "." + (d.getMonth() + 1) + "."; }

  function load(cb) {
    try {
      var c = JSON.parse(localStorage.getItem(KEY) || "null");
      if (c && Date.now() - c.t < MAXAGE) return cb(c.d);
    } catch (e) {}
    fetch(URL).then(function (res) { return res.json(); }).then(function (d) {
      try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), d: d })); } catch (e) {}
      cb(d);
    }).catch(function () { cb(null); });
  }

  function byDate(d) {
    var m = {}; if (!d || !d.daily) return m;
    d.daily.time.forEach(function (t, i) {
      m[t] = { code: d.daily.weather_code[i], max: d.daily.temperature_2m_max[i], min: d.daily.temperature_2m_min[i],
               rain: d.daily.precipitation_probability_max[i], sunset: (d.daily.sunset[i] || "").slice(11, 16) };
    });
    return m;
  }

  load(function (d) {
    var days = byDate(d);
    var last = d && d.daily ? d.daily.time[d.daily.time.length - 1] : null;
    var firstTrip = TRIP[0][1];

    // Startseite: kleine Zeile
    var mini = el("wx-mini");
    if (mini && d && d.current) {
      var w = wmo(d.current.weather_code);
      mini.textContent = "Jetzt in Rom: " + w[0] + " " + r(d.current.temperature_2m) + " °C, " + w[1];
    }

    // Wetter-Seite: jetzt
    var now = el("wx-now");
    if (now) {
      if (!d || !d.current) { now.innerHTML = '<p class="hint">Live-Wetter gerade nicht erreichbar. Unten stehen die Klima-Richtwerte.</p>'; }
      else {
        var c = d.current, w2 = wmo(c.weather_code), today = days[d.daily.time[0]];
        now.innerHTML = '<div class="wx-now"><span class="wx-big">' + w2[0] + '</span><div><strong class="wx-temp">' + r(c.temperature_2m) +
          ' °C</strong><span>' + w2[1] + ', gefühlt ' + r(c.apparent_temperature) + ' °C, Wind ' + r(c.wind_speed_10m) + ' km/h</span>' +
          (today ? '<span>Heute ' + r(today.min) + '–' + r(today.max) + ' °C · Regen ' + today.rain + ' % · Sonnenuntergang ' + today.sunset + ' Uhr</span>' : '') +
          '</div></div>';
      }
    }

    // Wetter-Seite: 16 Tage
    var strip = el("wx-strip");
    if (strip && d && d.daily) {
      strip.innerHTML = d.daily.time.map(function (t) {
        var x = days[t], w3 = wmo(x.code), trip = t >= firstTrip ? " trip" : "";
        return '<div class="wx-day' + trip + '"><b>' + fmtDay(t) + '</b><span class="wx-ico">' + w3[0] + '</span><span>' + r(x.max) + '° / ' + r(x.min) +
          '°</span><span class="hint">💧 ' + x.rain + ' %</span></div>';
      }).join("");
    }

    // Wetter-Seite: Reisetage
    var trip = el("wx-trip");
    if (trip) {
      var rows = TRIP.map(function (t) {
        var x = days[t[1]], h = hist(t[1]);
        var hc = h ? '<td>' + r(h.avgmax) + '° / ' + r(h.avgmin) + '°<br><span class="hint">🌧 ' + h.raindays + ' von ' + h.n + ' Jahren</span></td>' : '<td>–</td>';
        if (x) { var w4 = wmo(x.code); return '<tr><td><strong>' + t[2] + '</strong></td><td>' + w4[0] + ' ' + w4[1] + '<br><span class="hint">' + r(x.max) + '° / ' + r(x.min) + '° · 💧 ' + x.rain + ' %</span></td>' + hc + '</tr>'; }
        var from = new Date(t[1] + "T12:00:00"); from.setDate(from.getDate() - 15);
        return '<tr class="wx-pending"><td><strong>' + t[2] + '</strong></td><td>noch keine Vorhersage<br><span class="hint">ab ca. ' + from.getDate() + '.' + (from.getMonth() + 1) + '.</span></td>' + hc + '</tr>';
      }).join("");
      trip.innerHTML = '<table class="mtable"><thead><tr><th>Tag</th><th>Vorhersage</th><th>Letzte 10 Jahre</th></tr></thead><tbody>' + rows + '</tbody></table>';
    }

    // Wetter-Seite: Historie je Tag aufklappbar
    var hl = el("wx-hist");
    if (hl && HIST) {
      hl.innerHTML = TRIP.map(function (t) {
        var h = hist(t[1]); if (!h) return "";
        var yrs = h.years.slice().sort(function (a, b) { return b.y - a.y; }).map(function (v) {
          var w6 = wmo(v.code);
          return '<tr><td>' + v.y + '</td><td>' + w6[0] + ' ' + w6[1] + '</td><td>' + r(v.max) + '° / ' + r(v.min) + '°</td><td>' + (v.rain >= 0.1 ? v.rain.toFixed(1).replace(".", ",") + ' mm' : '–') + '</td></tr>';
        }).join("");
        return '<details class="card wx-hd"><summary><strong>' + t[2] + '</strong> · ' + histTxt(h) + '</summary>' +
          '<p class="hint">Wärmster Wert: ' + h.warm.max.toFixed(1).replace(".", ",") + ' °C (' + h.warm.y + ') · Kältester Wert: ' + h.cold.min.toFixed(1).replace(".", ",") + ' °C (' + h.cold.y + ')</p>' +
          '<div style="overflow-x:auto"><table class="mtable"><thead><tr><th>Jahr</th><th>Wetter</th><th>Höchst / Tiefst</th><th>Niederschlag</th></tr></thead><tbody>' + yrs + '</tbody></table></div></details>';
      }).join("");
    }

    // Zeitplan: Wetter-Chip pro Tag
    TRIP.forEach(function (t) {
      var x = days[t[1]], h = hist(t[1]), det = el("tag-" + t[0]);
      if (!det || (!x && !h)) return;
      var chips = det.querySelector(".day-title .chips"); if (!chips) return;
      var li = document.createElement("li");
      if (x) {
        var w5 = wmo(x.code);
        li.className = "chip tiber wx-chip"; li.title = "Vorhersage: " + w5[1] + ", Regenwahrscheinlichkeit " + x.rain + " %";
        li.textContent = w5[0] + " " + r(x.max) + "° / " + r(x.min) + "° · 💧" + x.rain + " %";
      } else {
        li.className = "chip wx-chip"; li.title = "Noch keine Vorhersage. Mittelwerte dieses Tages aus den letzten " + h.n + " Jahren";
        li.textContent = "📊 Ø " + r(h.avgmax) + "° / " + r(h.avgmin) + "° · 🌧 " + h.raindays + "/" + h.n;
      }
      chips.insertBefore(li, chips.firstChild);
    });
    var note = el("wx-plan-note");
    if (note) {
      var covered = TRIP.filter(function (t) { return days[t[1]]; }).length;
      note.textContent = covered ? "🌦️ Wetter-Chips bei " + covered + " von 10 Reisetagen: Vorhersage von Open-Meteo, wird bei jedem Öffnen aktualisiert."
                                 : "📊 Noch keine Vorhersage: Die Chips zeigen die Mittelwerte jedes Tages aus den letzten 10 Jahren (Ø Höchst / Tiefst, Regentage). Ab ca. 11.12. kommt die echte Vorhersage dazu.";
    }
  });
})();
