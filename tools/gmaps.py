"""Erneuert die Google-Maps-Buttons in zeitplan.html und karte.html aus routen.js
und die Kilometer-Angaben unter den Tageskarten.  Aufruf im Ordner Rom-Reise:  python3 tools/gmaps.py"""
import json, re, html, os, urllib.parse as up

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DL = {"27": "So 27.12.", "28": "Mo 28.12.", "29": "Di 29.12.", "30": "Mi 30.12.", "31": "Do 31.12.",
      "1": "Fr 1.1.", "2": "Sa 2.1.", "3": "So 3.1.", "4": "Mo 4.1.", "5": "Di 5.1."}
NO_TRANSIT = {"4"}          # Tag 4 startet zu Fuß an der Unterkunft

R = json.loads(open(os.path.join(BASE, "routen.js"), encoding="utf-8").read().split("window.ROUTEN = ", 1)[1].rstrip().rstrip(";"))

def ll(m): return f"{m['lat']},{m['lng']}"
def route_url(marks):
    pts = []
    for m in marks:
        if not pts or ll(m) != pts[-1]: pts.append(ll(m))
    q = dict(api=1, origin=pts[0], destination=pts[-1], travelmode="walking")
    if len(pts) > 2: q["waypoints"] = "|".join(pts[1:-1][:9])
    return "https://www.google.com/maps/dir/?" + up.urlencode(q, safe=",")
def transit_url(m): return "https://www.google.com/maps/dir/?" + up.urlencode(dict(api=1, destination=ll(m), travelmode="transit"), safe=",")
def btn(lab, u, primary=False):
    return f'<a class="btn small{" primary" if primary else ""}" href="{html.escape(u)}" target="_blank" rel="noopener">{lab}</a>'
def buttons(day):
    out = []
    for si, seg in enumerate(R[day]):
        out.append(btn("🗺️ Tagesroute in Google Maps" if si == 0 else "🗺️ Abendweg in Google Maps", route_url(seg["marks"]), si == 0))
        if si == 0 and day not in NO_TRANSIT: out.append(btn("🚌 Anfahrt mit Bus/Metro", transit_url(seg["marks"][0])))
    return "".join(out)
GM = re.compile(r'(<a class="btn small(?: primary)?" href="https://www\.google\.com/maps/dir/[^"]*"[^>]*>[^<]*</a>)+')

z = open(os.path.join(BASE, "zeitplan.html"), encoding="utf-8").read()
for day in DL:
    i = z.index(f'id="tag-{day}"'); e = z.index("</details>", i); blk = z[i:e]
    blk = GM.sub(lambda m: buttons(day), blk, count=1)
    km = str(R[day][0]["km"]).replace(".", ",")
    blk = re.sub(r"🚶 Fußweg ca\. [\d,]+ km", f"🚶 Fußweg ca. {km} km", blk, count=1)
    z = z[:i] + blk + z[e:]
open(os.path.join(BASE, "zeitplan.html"), "w", encoding="utf-8").write(z)

k = open(os.path.join(BASE, "karte.html"), encoding="utf-8").read()
for day, lab in DL.items():
    i = k.index(f'<h3><i class="dot"></i>{lab}'); j = k.index('<p class="hint"><a href="zeitplan.html#tag-', i)
    blk = GM.sub(lambda m: buttons(day), k[i:j], count=1); k = k[:i] + blk + k[j:]
open(os.path.join(BASE, "karte.html"), "w", encoding="utf-8").write(k)
print("Google-Maps-Buttons und Kilometer aktualisiert.")
