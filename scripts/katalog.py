"""Baut katalog/ aus einem Klon der Open Filament Database (MIT).
Aufruf: pnpm katalog <pfad-zum-ofd-klon>"""
import json, sys, shutil
from pathlib import Path
from collections import Counter

src = Path(sys.argv[1]) / "data"
out = Path(__file__).resolve().parent.parent / "katalog"
load = lambda p: json.loads(p.read_text(encoding="utf-8"))
brands, codes = [], {}
shutil.rmtree(out, ignore_errors=True); out.mkdir()
for b in sorted(src.iterdir()):
    if not (b / "brand.json").exists(): continue
    name, lines = {"esun_3d": "eSUN"}.get(b.name) or load(b / "brand.json")["name"], []
    for f in sorted(b.glob("*/*/filament.json")):
        fil, colors = load(f), []
        for v in sorted(f.parent.glob("*/variant.json")):
            d = load(v)
            hx = d["color_hex"]; hx = hx if isinstance(hx, list) else [hx]
            sp = v.parent / "sizes.json"
            raw = load(sp) if sp.exists() else []
            raw = [s for s in raw if s.get("diameter", 1.75) == 1.75]
            sizes = {}
            for s in raw:
                w = s.get("filament_weight")
                if not w: continue
                for k in ("gtin", "ean"):
                    c = str(s.get(k) or "").lstrip("0")
                    e = [b.name, d["uuid"], int(w)]
                    if c.isdigit() and e not in codes.setdefault(c, []): codes[c].append(e)
                t = s.get("empty_spool_weight")
                if sizes.get(int(w)) is None: sizes[int(w)] = int(t) if t else None
            if not sizes and sp.exists(): continue  # nur 2,85 mm
            colors.append({"id": d["uuid"], "name": d["name"], "hex": [h.upper() for h in hx],
                           "sizes": sorted(sizes.items())})
        if colors:
            lines.append({"material": f.parent.parent.name, "line": fil["name"], "colors": colors})
    if not lines: continue
    (out / f"{b.name}.json").write_text(json.dumps(lines, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    brands.append({"id": b.name, "name": name})
(out / "index.json").write_text(json.dumps(brands, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
(out / "barcodes.json").write_text(json.dumps(codes, separators=(",", ":")), encoding="utf-8")
shutil.copy(Path(sys.argv[1]) / "LICENSE", out / "LICENSE-OpenFilamentDatabase")
print(len(brands), "Marken")
