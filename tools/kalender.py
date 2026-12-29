"""Erzeugt rom-reise.ics aus zeitplan.html (Termine pro Station + Ganztag pro Tag + Flüge).
Aufruf im Ordner Rom-Reise:  python3 tools/kalender.py"""
import re, html, datetime, hashlib, os

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://itdevelopmenthgn.github.io/ausflug/"
DATES = {"27": "2026-12-27", "28": "2026-12-28", "29": "2026-12-29", "30": "2026-12-30", "31": "2026-12-31",
         "1": "2027-01-01", "2": "2027-01-02", "3": "2027-01-03", "4": "2027-01-04", "5": "2027-01-05"}
LABEL_TIME = {"Vormittag": "10:00", "Mittag": "12:30", "Nachmittag": "14:30", "Abend": "19:00"}
# Ticket-Status: (Tag, Stichwort im Titel) -> (Zeichen, Text)
TICKETS = [
 ("30", "San Clemente", "✅", "GEBUCHT: San Clemente Ausgrabungen, 9:00 Uhr – Ticket auf dem Handy bereithalten."),
 ("30", "Kolosseum", "✅", "GEBUCHT: Kolosseum mit Forum und Palatin, 11:15 Uhr (ohne Arena), spätestens 10:55 an der Kontrolle – Ticket auf dem Handy bereithalten."),
 ("30", "Palatin", "✅", "Im Kolosseum-Ticket enthalten (Forum Romanum und Palatin). Nur ein Einlass, letzter Einlass 15:30."),
 ("29", "Ostia Antica", "🎫", "Ticket VOR ORT kaufen: ca. 18 € für Erwachsene, unter 18 meist frei, bar oder mit Karte."),
 ("2", "Santa Maria Immacolata", "🎫", "Ticket VOR ORT kaufen, kein Zeitfenster. Pünktlich zur Öffnung um 10 Uhr da sein."),
 ("2", "Palazzo Massimo", "🎫", "Ticket VOR ORT kaufen, kein Zeitfenster. Unter 18 meist frei."),
 ("28", "Kuppel", "🎫", "Optional: Ticket für die Kuppel VOR ORT an der Kasse."),
 ("31", "San Crisogono", "💶", "Unterkirche ca. 3 € BAR vor Ort."),
 ("3", "Bocca della Verità", "💶", "Kleine SPENDE (Bargeld)."),
 ("27", "Piazza Navona", "🎫", "Bustickets: Am Flughafen für Samuel, Elana und Benjamin je 2 BIT (1,50 €) kaufen (Bus 98 hin und zurück), Papa, Mama und Mathi zahlen mit Tap&Go (kontaktlos, max. 8,50 €/Tag). Amelia und Liora fahren gratis."),
 ("27", "SIT-Shuttle", "🎫", "SIT-Shuttle: Ticket online gebucht? (13 € Hin+Rück p. P., Liora gratis) – Ticket auf dem Handy. Ab Fiumicino T3, Stallo 16, 15 Min. vorher da sein."),
 ("5", "SIT-Shuttle", "🎫", "SIT-Shuttle-Ticket (Rückfahrt) auf dem Handy bereithalten. Ab Circonvallazione Aurelia 19, 15 Min. vorher da sein."),
 ("28", "Metro Lepanto", "🎫", "An der Metro Lepanto für Papa, Mama, Mathi, Samuel, Elana und Benjamin je eine CIS (7 Tage, 29 €) auf die aufladbare Karte laden, erst am 29.12. benutzen. Gilt 29.12.–4.1."),
]
SPECIAL_DUR = {"7:15": 135, "18:35": 135, "0:00": 30}     # Flüge ca. 2:15 h, Mitternacht kurz
ALARM = {("27", "5:15"): 120, ("27", "10:40"): 30, ("5", "13:50"): 30, ("5", "14:40"): 30, ("27", "7:15"): 180, ("30", "9:00"): 60, ("30", "11:15"): 60}   # Minuten vorher

s = open(os.path.join(BASE, "zeitplan.html"), encoding="utf-8").read()

def text(x):
    x = re.sub(r"<br\s*/?>", "\n", x)
    return html.unescape(re.sub(r"<[^>]+>", "", x)).strip()

def esc(v):
    return v.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")

def fold(line):
    b = line.encode("utf-8"); out = []
    while len(b) > (75 if not out else 74):
        cut = 75 if not out else 74
        while (b[cut] & 0xC0) == 0x80: cut -= 1        # nicht mitten in einem UTF-8-Zeichen trennen
        out.append(b[:cut].decode("utf-8")); b = b[cut:]
    out.append(b.decode("utf-8"))
    return "\r\n ".join(out)

def uid(*p): return hashlib.md5("|".join(p).encode()).hexdigest() + "@roma-con-bambini"

events = []
day_tickets = {}
stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")

for key, date in DATES.items():
    i = s.index(f'id="tag-{key}"'); end = s.index("</details>", i); block = s[i:end]
    title = text(re.search(r"<h3>(.*?)</h3>", block, re.S).group(1))
    items = re.findall(r'<li class="[^"]*"><span class="t">(.*?)</span>(.*?)</li>', block, re.S)
    route = text(re.search(r'<div class="route">(.*?)</div>', block, re.S).group(1)) if '<div class="route">' in block else ""
    gm = re.findall(r'href="(https://www\.google\.com/maps/dir/[^"]+)"[^>]*>([^<]*)<', block)
    gm_lines = "\n".join(f"{html.unescape(l).strip()}: {html.unescape(u)}" for u, l in gm)
    d = datetime.date.fromisoformat(date)
    # Ganztagstermin
    plan = "\n".join(f"• {text(t)} – {text(x)}" for t, x in items)
    desc = f"{plan}\n\nWEG: {route}\n\n{gm_lines}\n\nZeitplan: {SITE}zeitplan.html#tag-{key}"
    events.append(dict(uid=uid(key, "tag"), allday=d, summary=f"🇮🇹 Rom: {title}", desc=desc, loc="Rom, Italien"))
    # Einzeltermine
    timed = []; last_end = None
    for t, x in items:
        lab = text(t); body = text(x)
        m = re.search(r"(\d{1,2}):(\d{2})", lab)
        if m: hm = f"{int(m.group(1))}:{m.group(2)}"
        elif lab in LABEL_TIME: hm = LABEL_TIME[lab]
        elif last_end is not None: hm = last_end.strftime("%H:%M").lstrip("0") or "0:00"
        else: continue
        h, mi = map(int, hm.split(":"))
        start = datetime.datetime.combine(d + (datetime.timedelta(days=1) if (key == "31" and h == 0) else datetime.timedelta()), datetime.time(h, mi))
        timed.append([start, lab, body, hm, x]); last_end = start + datetime.timedelta(minutes=45)
    for n, (start, lab, body, hm, raw) in enumerate(timed):
        if hm in SPECIAL_DUR: stop = start + datetime.timedelta(minutes=SPECIAL_DUR[hm])
        elif n + 1 < len(timed) and timed[n + 1][0] > start: stop = timed[n + 1][0]
        else: stop = start + datetime.timedelta(minutes=60)
        names = []
        linked = re.findall(r'<a class="pl"[^>]*><strong>(.*?)</strong></a>', raw, re.S)
        for st in (linked or re.findall(r"<strong>(.*?)</strong>", raw, re.S)):
            t2 = text(st)
            if t2 and t2 not in names and len(t2) < 45: names.append(t2)
        lead = re.match(r"^([^\w<]{1,3})", text(raw))
        if names: summary = (lead.group(1).strip() + " " if lead else "") + " → ".join(names[:3])
        else:
            first = re.split(r"(?<!ca)(?<!Min)(?<!Std)(?<!ggf)(?<!z\.B)(?<=[.!?:])\s", body, maxsplit=1)[0].rstrip(".:")
            summary = first if len(first) <= 60 else first[:57] + "…"
        FIX = {("27", "9:30"): "✈️ Landung in Rom", ("27", "10:40"): "🚐 SIT-Shuttle Flughafen → Circonvallazione Aurelia",
               ("27", "11:25"): "🚶 Zu Fuß zur Unterkunft (1,5 km)", ("5", "13:50"): "🚶 Zu Fuß zur SIT-Haltestelle (1,5 km)",
               ("5", "14:40"): "🚐 SIT-Shuttle zum Flughafen", ("5", "15:20"): "✈️ Am Flughafen: Koffer aufgeben", ("27", "5:15"): "✈️ Am Abflughafen sein"}
        if (key, hm) in FIX: summary = FIX[(key, hm)]
        if lab == "optional": summary = "Optional: " + summary
        if hm == "7:15": summary = "✈️ Hinflug nach Rom (Abflug 7:15)"
        if hm == "18:35": summary = "✈️ Rückflug (Abflug 18:35)"
        strong = re.findall(r"<strong>(.*?)</strong>", "")
        ev = dict(uid=uid(key, hm, body[:40]), start=start, end=stop, summary=summary,
                  desc=f"{body}\n\nTag: {title}\nZeitplan: {SITE}zeitplan.html#tag-{key}", loc="Rom, Italien")
        if (key, hm) in ALARM: ev["alarm"] = ALARM[(key, hm)]
        for tk, word, mark, ttext in TICKETS:
            if tk == key and word in summary and "ticket" not in ev:
                ev["summary"] = f"{mark} {ev['summary']}"; ev["desc"] = f"🎟 TICKET: {ttext}\n\n{ev['desc']}"; ev["ticket"] = f"{mark} {ttext}"
                day_tickets.setdefault(key, []).append(f"{mark} {ttext}")
        events.append(ev)

for e in events:
    if "allday" in e:
        k = next(k for k, v in DATES.items() if v == e["allday"].isoformat())
        if k in day_tickets: e["desc"] = "🎟 TICKETS HEUTE:\n" + "\n".join(day_tickets[k]) + "\n\n" + e["desc"]; e["summary"] = e["summary"] + " 🎟"
# Rückflug als eigener Termin (steht im Zeitplan im Satz „Am Flughafen …“)
events.append(dict(uid=uid("rueckflug"), start=datetime.datetime(2027, 1, 5, 18, 35), end=datetime.datetime(2027, 1, 5, 20, 50),
                   summary="✈️ Rückflug nach Hause (Abflug 18:35)", desc="Ca. 15:20 Uhr mit dem SIT-Shuttle am Flughafen. Buggy bis zum Gate.", loc="Flughafen Rom", alarm=180))
# zusätzliche Erinnerung am Vorabend des Hinflugs
events.append(dict(uid=uid("packen"), start=datetime.datetime(2026, 12, 26, 18, 0), end=datetime.datetime(2026, 12, 26, 19, 0),
                   summary="🧳 Koffer fertig packen & Reisekleidung bereitlegen",
                   desc=f"Morgen Abflug um 7:15 Uhr, um ca. 5:15 Uhr am Flughafen sein.\nPacklisten: {SITE}packen.html", loc="", alarm=30))

L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Roma con Bambini//Reiseplan//DE", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
     "X-WR-CALNAME:Rom-Reise 27.12.–5.1.", "X-WR-TIMEZONE:Europe/Rome",
     "BEGIN:VTIMEZONE", "TZID:Europe/Rome",
     "BEGIN:STANDARD", "DTSTART:19701025T030000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "TZNAME:CET", "END:STANDARD",
     "BEGIN:DAYLIGHT", "DTSTART:19700329T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "TZNAME:CEST", "END:DAYLIGHT",
     "END:VTIMEZONE"]
for e in events:
    L += ["BEGIN:VEVENT", f"UID:{e['uid']}", f"DTSTAMP:{stamp}"]
    if "allday" in e:
        L += [f"DTSTART;VALUE=DATE:{e['allday']:%Y%m%d}", f"DTEND;VALUE=DATE:{e['allday'] + datetime.timedelta(days=1):%Y%m%d}", "TRANSP:TRANSPARENT"]
    else:
        L += [f"DTSTART;TZID=Europe/Rome:{e['start']:%Y%m%dT%H%M%S}", f"DTEND;TZID=Europe/Rome:{e['end']:%Y%m%dT%H%M%S}"]
    L += [f"SUMMARY:{esc(e['summary'])}", f"DESCRIPTION:{esc(e['desc'])}"]
    if e.get("loc"): L.append(f"LOCATION:{esc(e['loc'])}")
    if e.get("alarm"):
        L += ["BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{esc(e['summary'])}", f"TRIGGER:-PT{e['alarm']}M", "END:VALARM"]
    L.append("END:VEVENT")
L.append("END:VCALENDAR")
out = os.path.join(BASE, "rom-reise.ics")
open(out, "w", encoding="utf-8", newline="").write("\r\n".join(fold(x) for x in L) + "\r\n")
print(f"{len(events)} Termine -> {out}")
