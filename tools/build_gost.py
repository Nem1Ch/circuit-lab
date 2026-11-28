"""
Собирает миссии «как на скрине» из описаний в tools/gost_specs/*.py.

Каждое описание — модуль со словарём SPEC:
  id, shot (файл скрина), crop [x0, y0, x1, y1] — участок скрина, который станет полем;
  slots   — места элементов: {id, type, name, x, y, geo}
  io      — входы/выходы схемы: {id, type, label, x, y (подпись), pin [x, y], ...}
  routes  — провода как на скрине: (откуда, куда, [точки], [точки-развилки])
  decor   — рисунок без логики: подписи, «…», рамки
  mission — остальные поля миссии (title, task, check, palette, theory, video ...)
Результат: public/data/missions/<id>.json, public/circuits/<id>_reference.json,
вырезка скрина для «кальки» и картинка сверки tools/gost_check/<id>.png.

Запуск: python tools/build_gost.py [имя_описания ...]
"""
import importlib.util, json, sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SPECS = ROOT / "tools" / "gost_specs"
SHOTS = ROOT / "tools" / "screens_src"   # оригиналы скринов (копии из папки «Скрины»)
OUT_CHECK = ROOT / "tools" / "gost_check"


sys.path.insert(0, str(SPECS))  # общие помощники описаний: tools/gost_specs/_ff.py


def load(name):
    spec = importlib.util.spec_from_file_location(name, SPECS / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.SPEC


def pin_of(slot, kind, k):
    g = slot["geo"]
    p = (g["ins"] if kind == "in" else g["outs"])[k]
    if isinstance(p, list):
        return slot["x"] + p[0], slot["y"] + p[1]
    if kind == "in":
        return slot["x"], slot["y"] + p
    inv = g.get("invOuts")
    inverted = (k in inv) if inv is not None else slot.get("_inv", False) or (slot.get("_two") and k == 1)
    r = g.get("invR", 4.5)
    return slot["x"] + g["w"] + ((g.get("invDx", r) + r) if inverted else 0), slot["y"] + p


INVERTING = {"NOT", "NAND", "NOR"}


def build(name):
    S = load(name)
    mid = S["id"]
    x0, y0, x1, y1 = S["crop"]
    slots = []
    for s in S["slots"]:
        s = dict(s)
        base = "".join(ch for ch in s["type"] if not ch.isdigit())
        s["_inv"] = base in INVERTING
        s["_two"] = s["type"] in ("RSL", "RSCL", "DL", "DMS", "RSCMS", "JKMS", "JKSR", "DFFC", "DFF", "JKFF", "TFF")
        slots.append(s)
    by_slot = {s["id"]: s for s in slots}
    io = {c["id"]: c for c in S["io"]}

    def endpoint(ref, kind):
        cid, pin = ref.split(".")
        k = int(pin[2:] if pin.startswith("in") else pin[3:])
        if cid in by_slot:
            return pin_of(by_slot[cid], kind, k)
        return tuple(io[cid]["pin"])

    routes = []
    for r in S["routes"]:
        frm, to, pts = r[0], r[1], [list(p) if p else None for p in r[2]]
        dots = [list(d) for d in (r[3] if len(r) > 3 else [])]
        a, b = endpoint(frm, "out"), endpoint(to, "in")
        # концы провода всегда точно на выводах
        if not pts or tuple(pts[0]) != a: pts.insert(0, list(a))
        if tuple(pts[-1]) != b: pts.append(list(b))
        route = {"from": frm, "to": to, "points": pts}
        if dots: route["dots"] = dots
        if len(r) > 4: route.update(r[4])  # например {"fix": True} — линия, которой нет на скрине
        routes.append(route)

    fixed = []
    for c in S["io"]:
        px, py = c["pin"]
        geo = {k: c[k] for k in ("fs", "italic", "anchor", "box", "v", "sans", "normal", "ghost") if k in c}
        rel = [px - c["x"], py - c["y"]]
        if c["type"] == "LED":
            geo["ins"], geo["outs"] = [rel], []
        else:
            geo["ins"], geo["outs"] = [], [rel]
        f = {"id": c["id"], "type": c["type"], "x": c["x"], "y": c["y"], "geo": geo}
        if "label" in c: f["label"] = c["label"]
        if "src" in c: f["src"] = c["src"]
        fixed.append(f)

    clean_slots = [{k: v for k, v in s.items() if not k.startswith("_")} for s in slots]
    layout = {
        "viewBox": [x0, y0, x1 - x0, y1 - y0],
        "overlay": {"src": f"img/screens/{mid}_scheme.png", "x": x0, "y": y0, "w": x1 - x0, "h": y1 - y0},
        "slots": clean_slots, "routes": routes,
    }
    for k in ("decor", "open", "caption", "ioNames", "dotR", "stroke"):
        if k in S: layout[k] = S[k]

    # Тексты миссии (теория, таблица, проверка, видео) — из прежней версии миссии, если она была
    base_dir = ROOT / "tools" / "gost_base"; base_dir.mkdir(exist_ok=True)
    base_file = base_dir / f"m_{mid}.json"
    cur = ROOT / "public/data/missions" / f"m_{mid}.json"
    if not base_file.exists() and cur.exists():
        base_file.write_text(cur.read_text())
    base = json.loads(base_file.read_text()) if base_file.exists() else {}
    for k in ("layout", "fixed", "reference", "palettePins", "palette"):
        base.pop(k, None)
    palette = []
    for s_ in slots:
        if s_["type"] not in palette: palette.append(s_["type"])
    mission = {**base, "id": f"m_{mid}", "palette": palette, **S["mission"], "layout": layout, "fixed": fixed,
               "reference": f"circuits/{mid}_reference.json"}
    mission["check"] = {**mission["check"], "identical": True}
    mission.setdefault("slide", f"img/screens/{mid}.png")
    v = mission.get("video")
    if isinstance(v, dict) and v.get("subtitles") and not (ROOT / "public" / v["subtitles"]).exists():
        v.pop("subtitles"); v.pop("subtitlesOn", None)  # подписи вшиты в ролик, отдельной дорожки нет
    if isinstance(v, dict) and mid == "d_trigger":
        v["subtitles"], v["subtitlesOn"] = "video/d_trigger.ru.vtt", False

    # Эталон: каждый слот получает элемент, провода — по линиям со скрина
    ids = {s["id"]: f"{s['type'].lower()}_{s['id']}" for s in slots}
    ref = {"components": [dict(f) for f in fixed] + [
        {"id": ids[s["id"]], "type": s["type"], "x": s["x"], "y": s["y"], "slot": s["id"], "geo": s["geo"]} for s in clean_slots],
        "wires": []}
    for r in routes:
        f, fp = r["from"].split("."); t, tp = r["to"].split(".")
        ref["wires"].append({"from": f"{ids.get(f, f)}.{fp}", "to": f"{ids.get(t, t)}.{tp}"})

    (ROOT / "public/data/missions" / f"m_{mid}.json").write_text(json.dumps(mission, ensure_ascii=False, indent=1))
    (ROOT / "public/circuits" / f"{mid}_reference.json").write_text(json.dumps(ref, ensure_ascii=False, indent=1))

    shot = Image.open(SHOTS / S["shot"]).convert("RGB")
    shot.save(ROOT / "public/img/screens" / f"{mid}.png")
    shot.crop((x0, y0, x1, y1)).save(ROOT / "public/img/screens" / f"{mid}_scheme.png")

    # Сверка: наши линии красным поверх скрина + доля точек, попавших на линии скрина
    gray = shot.convert("L")
    W, H = gray.size
    px = gray.load()

    def dark_near(x, y, r=2):
        for dx in range(-r, r + 1):
            for dy in range(-r, r + 1):
                xx, yy = int(round(x)) + dx, int(round(y)) + dy
                if 0 <= xx < W and 0 <= yy < H and px[xx, yy] < S.get("thr", 150):
                    return True
        return False

    vis = shot.crop((x0, y0, x1, y1)).resize(((x1 - x0) * 3, (y1 - y0) * 3), Image.NEAREST).convert("RGB")
    d = ImageDraw.Draw(vis)
    T = lambda p: ((p[0] - x0) * 3, (p[1] - y0) * 3)
    bad = []
    for r in routes:
        pts = r["points"]
        miss = tot = 0
        for pa, pb in zip(pts, pts[1:]):
            if not pa or not pb: continue  # разрыв линии
            (ax, ay), (bx, by) = pa, pb
            n = max(1, int(max(abs(bx - ax), abs(by - ay))))
            for i in range(n + 1):
                x, y = ax + (bx - ax) * i / n, ay + (by - ay) * i / n
                tot += 1
                if not dark_near(x, y): miss += 1
        ok = miss / max(tot, 1) < 0.08 or r.get("fix")
        for seg in [list(g) for k, g in __import__("itertools").groupby(pts, key=bool) if k]:
            d.line([T(p) for p in seg], fill=(220, 0, 0) if ok else (255, 0, 255), width=2)  # noqa
        if not ok: bad.append(f"{r['from']}->{r['to']} мимо {miss}/{tot}")
    for s in clean_slots:
        g = s["geo"]
        d.rectangle([T((s["x"], s["y"])), T((s["x"] + g["w"], s["y"] + g["h"]))], outline=(0, 120, 255), width=2)
    for c in S["io"]:
        x, y = T(c["pin"]); d.ellipse([x - 5, y - 5, x + 5, y + 5], outline=(0, 160, 0), width=2)
        x, y = T((c["x"], c["y"])); d.line([x - 6, y, x + 6, y], fill=(0, 160, 0), width=2)
    OUT_CHECK.mkdir(exist_ok=True)
    vis.save(OUT_CHECK / f"{mid}.png")
    print(f"{mid}: слотов {len(slots)}, проводов {len(routes)}" + ("; ПРОВЕРИТЬ: " + "; ".join(bad) if bad else "; все провода лежат на линиях скрина"))


if __name__ == "__main__":
    names = sys.argv[1:] or sorted(p.stem for p in SPECS.glob("*.py") if not p.stem.startswith("_"))
    for n in names:
        build(n)
