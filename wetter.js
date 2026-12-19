/* Live-Wetter für Rom (Open-Meteo, ohne Schlüssel). Funktioniert ohne Daten still weiter. */
(function () {
  "use strict";
  var URL = "https://api.open-meteo.com/v1/forecast?latitude=41.89&longitude=12.48" +
    "&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunset" +
    "&timezone=Europe%2FRome&forecast_days=16";
  var HOME_URL = "https://api.open-meteo.com/v1/forecast?latitude=50.906&longitude=7.543" +
    "&current=temperature_2m,apparent_temperature,weather_code" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunset" +
    "&timezone=Europe%2FBerlin&forecast_days=16";
  var HOME = "Nümbrecht";
  var KEY = "romreise.wetter.v1", HOME_KEY = "romreise.wetter.heimat.v1", MAXAGE = 30 * 60 * 1000;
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
  /* Ab dem 8. Tag sind Einzelheiten unsicher: dann zeigen wir einen Trend nach Regenwahrscheinlichkeit
     statt des schlimmsten Wettersymbols des Tages (sonst steht schnell „Gewitter“ bei 40 % Regenrisiko). */
  var TREND_AB = 8, TODAY = null;
  function ahead(iso) { if (!TODAY) return 0; return Math.round((new Date(iso + "T12:00:00") - new Date(TODAY + "T12:00:00")) / 864e5); }
  function isTrend(iso) { return ahead(iso) >= TREND_AB; }
  function look(iso, x) {
    if (!isTrend(iso)) return wmo(x.code);
    if (x.rain >= 55) return ["🌧️", "Regen wahrscheinlich"];
    if (x.rain >= 25) return ["🌦️", "Regen möglich"];
    return x.code <= 2 ? wmo(x.code) : ["⛅", "wechselhaft, eher trocken"];
  }
  var HIST = window.WETTER_HISTORIE || {};
  function hist(iso) { return HIST[iso.slice(5)]; }
  var HHIST = window.WETTER_HEIMAT || {};
  function hhist(iso) { return HHIST[iso.slice(5)]; }
  /* Unterschied Rom minus Nümbrecht, gerundet */
  function dnum(a, b) { return Math.round(a) - Math.round(b); }
  function dtxt(d) { return d > 0 ? "+" + d + "°" : d < 0 ? "−" + Math.abs(d) + "°" : "±0°"; }
  function dword(d) { return d > 0 ? d + " Grad wärmer" : d < 0 ? Math.abs(d) + " Grad kälter" : "genauso warm"; }
  function histTxt(h) { return "Ø " + r(h.avgmax) + "° / " + r(h.avgmin) + "° · 🌧 " + h.raindays + " von " + h.n + " Jahren"; }
  function el(id) { return document.getElementById(id); }
  function fmtDay(iso) { var d = new Date(iso + "T12:00:00"); return WD[d.getDay()] + " " + d.getDate() + "." + (d.getMonth() + 1) + "."; }

  function fetchCached(url, key) {
    try {
      var c = JSON.parse(localStorage.getItem(key) || "null");
      if (c && Date.now() - c.t < MAXAGE) return Promise.resolve(c.d);
    } catch (e) {}
    return fetch(url).then(function (res) { return res.json(); }).then(function (d) {
      try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), d: d })); } catch (e) {}
      return d;
    }).catch(function () { return null; });
  }
  function load(cb) {
    Promise.all([fetchCached(URL, KEY), fetchCached(HOME_URL, HOME_KEY)]).then(function (r) { cb(r[0], r[1]); });
  }

  function byDate(d) {
    var m = {}; if (!d || !d.daily) return m;
    d.daily.time.forEach(function (t, i) {
      m[t] = { code: d.daily.weather_code[i], max: d.daily.temperature_2m_max[i], min: d.daily.temperature_2m_min[i],
               rain: d.daily.precipitation_probability_max[i], sunset: (d.daily.sunset[i] || "").slice(11, 16) };
    });
    return m;
  }

  load(function (d, hd) {
    var days = byDate(d), hdays = byDate(hd);
    TODAY = d && d.daily ? d.daily.time[0] : null;
    var last = d && d.daily ? d.daily.time[d.daily.time.length - 1] : null;
    var firstTrip = TRIP[0][1];

    // Startseite: kleine Zeile
    var mini = el("wx-mini");
    if (mini && d && d.current) {
      var w = wmo(d.current.weather_code);
      mini.textContent = "Jetzt in Rom: " + w[0] + " " + r(d.current.temperature_2m) + " °C, " + w[1] +
        (hd && hd.current ? " · in " + HOME + " " + r(hd.current.temperature_2m) + " °C (Rom " + dtxt(dnum(d.current.temperature_2m, hd.current.temperature_2m)) + ")" : "");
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
        if (hd && hd.current) {
          var hc = hd.current, hw = wmo(hc.weather_code), hdy = hdays[hd.daily.time[0]], dd = dnum(c.temperature_2m, hc.temperature_2m);
          now.innerHTML += '<div class="wx-home"><span class="wx-mid">🏠 ' + hw[0] + '</span><div><strong>Zu Hause in ' + HOME + ': ' + r(hc.temperature_2m) + ' °C</strong>' +
            '<span>' + hw[1] + ', gefühlt ' + r(hc.apparent_temperature) + ' °C' + (hdy ? ' · heute ' + r(hdy.min) + '–' + r(hdy.max) + ' °C' : '') + '</span></div>' +
            '<span class="wx-diff' + (dd < 0 ? ' cold' : '') + '">In Rom gerade<br><b>' + dword(dd) + '</b></span></div>';
        }
      }
    }

    // Wetter-Seite: 16 Tage
    var strip = el("wx-strip");
    if (strip && d && d.daily) {
      strip.innerHTML = d.daily.time.map(function (t) {
        var x = days[t], w3 = look(t, x), trip = (t >= firstTrip ? " trip" : "") + (isTrend(t) ? " trend" : "");
        var hx = hdays[t];
        return '<div class="wx-day' + trip + '"><b>' + fmtDay(t) + '</b><span class="wx-ico">' + w3[0] + '</span><span>' + r(x.max) + '° / ' + r(x.min) +
          '°</span><span class="hint">💧 ' + x.rain + ' %</span>' + (isTrend(t) ? '<span class="wx-trend">Trend</span>' : '') +
          (hx ? '<span class="wx-home-day" title="' + HOME + ': ' + r(hx.max) + '° / ' + r(hx.min) + '°">🏠 ' + r(hx.max) + '° · <b>' + dtxt(dnum(x.max, hx.max)) + '</b></span>' : '') + '</div>';
      }).join("");
    }

    // Wetter-Seite: Reisetage
    var trip = el("wx-trip");
    if (trip) {
      var rows = TRIP.map(function (t) {
        var x = days[t[1]], h = hist(t[1]), hx = hdays[t[1]], hh = hhist(t[1]);
        var hc = h ? '<td>' + r(h.avgmax) + '° / ' + r(h.avgmin) + '°<br><span class="hint">🌧 ' + h.raindays + ' von ' + h.n + ' Jahren</span></td>' : '<td>–</td>';
        // Vergleich: Vorhersage gegen Vorhersage, sonst 10-Jahres-Mittel gegen 10-Jahres-Mittel
        var home, diff;
        if (x && hx) { home = r(hx.max) + '° / ' + r(hx.min) + '°<br><span class="hint">Vorhersage</span>'; diff = dnum(x.max, hx.max); }
        else if (h && hh) { home = r(hh.avgmax) + '° / ' + r(hh.avgmin) + '°<br><span class="hint">Ø 10 Jahre</span>'; diff = dnum(h.avgmax, hh.avgmax); }
        var hcell = home ? '<td>' + home + '</td><td class="wx-dcell' + (diff < 0 ? ' cold' : '') + '"><b>' + dtxt(diff) + '</b></td>' : '<td>–</td><td>–</td>';
        if (x) { var w4 = look(t[1], x), tr = isTrend(t[1]);
          return '<tr' + (tr ? ' class="wx-trendrow"' : '') + '><td><strong>' + t[2] + '</strong></td><td>' + w4[0] + ' ' + w4[1] + (tr ? ' <span class="wx-trend">Trend</span>' : '') +
            '<br><span class="hint">' + r(x.max) + '° / ' + r(x.min) + '° · 💧 ' + x.rain + ' %</span></td>' + hcell + hc + '</tr>'; }
        var from = new Date(t[1] + "T12:00:00"); from.setDate(from.getDate() - 15);
        return '<tr class="wx-pending"><td><strong>' + t[2] + '</strong></td><td>noch keine Vorhersage<br><span class="hint">ab ca. ' + from.getDate() + '.' + (from.getMonth() + 1) + '.</span></td>' + hcell + hc + '</tr>';
      }).join("");
      trip.innerHTML = '<table class="mtable"><thead><tr><th>Tag</th><th>Rom</th><th>🏠 ' + HOME + '</th><th>Rom wärmer um</th><th>Rom, letzte 10 Jahre</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        '<p class="hint"><span class="wx-trend">Trend</span> = mehr als 7 Tage entfernt. So weit voraus sind sich die Wettermodelle oft uneinig, deshalb zeigen wir dort nur die Tendenz nach Regenwahrscheinlichkeit. Ab ca. 7 Tagen vorher kommt das genaue Wettersymbol. Der Unterschied vergleicht die Tageshöchstwerte. Solange es noch keine Vorhersage gibt, werden die Mittelwerte der letzten 10 Jahre beider Orte verglichen.</p>';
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
        var hh = hhist(t[1]);
        return '<details class="card wx-hd"><summary><strong>' + t[2] + '</strong> · ' + histTxt(h) +
          (hh ? ' · 🏠 ' + HOME + ' Ø ' + r(hh.avgmax) + '° / ' + r(hh.avgmin) + '° (Rom ' + dtxt(dnum(h.avgmax, hh.avgmax)) + ')' : '') + '</summary>' +
          '<p class="hint">Wärmster Wert: ' + h.warm.max.toFixed(1).replace(".", ",") + ' °C (' + h.warm.y + ') · Kältester Wert: ' + h.cold.min.toFixed(1).replace(".", ",") + ' °C (' + h.cold.y + ')</p>' +
          '<div style="overflow-x:auto"><table class="mtable"><thead><tr><th>Jahr</th><th>Wetter</th><th>Höchst / Tiefst</th><th>Niederschlag</th></tr></thead><tbody>' + yrs + '</tbody></table></div></details>';
      }).join("");
    }

    // Zeitplan: Wetter-Chip pro Tag
    TRIP.forEach(function (t) {
      var x = days[t[1]], h = hist(t[1]), hx = hdays[t[1]], hh = hhist(t[1]), det = el("tag-" + t[0]);
      if (!det || (!x && !h)) return;
      var chips = det.querySelector(".day-title .chips"); if (!chips) return;
      var li = document.createElement("li");
      if (x) {
        var w5 = look(t[1], x), tr5 = isTrend(t[1]);
        li.className = "chip tiber wx-chip" + (tr5 ? " trend" : ""); li.title = (tr5 ? "Trend (noch unsicher): " : "Vorhersage: ") + w5[1] + ", Regenwahrscheinlichkeit " + x.rain + " %";
        li.textContent = w5[0] + " " + r(x.max) + "° / " + r(x.min) + "° · 💧" + x.rain + " %" + (hx ? " · 🏠 " + dtxt(dnum(x.max, hx.max)) : "");
        if (hx) li.title += ". " + HOME + ": " + r(hx.max) + "° / " + r(hx.min) + "°, Rom ist " + dword(dnum(x.max, hx.max));
      } else {
        li.className = "chip wx-chip"; li.title = "Noch keine Vorhersage. Mittelwerte dieses Tages aus den letzten " + h.n + " Jahren";
        li.textContent = "📊 Ø " + r(h.avgmax) + "° / " + r(h.avgmin) + "° · 🌧 " + h.raindays + "/" + h.n + (hh ? " · 🏠 " + dtxt(dnum(h.avgmax, hh.avgmax)) : "");
        if (hh) li.title += ". " + HOME + " im Mittel " + r(hh.avgmax) + "° / " + r(hh.avgmin) + "°, Rom ist " + dword(dnum(h.avgmax, hh.avgmax));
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
