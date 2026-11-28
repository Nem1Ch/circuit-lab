# Помощники для описаний: корпус триггера по ГОСТ (столбец выводов, черта, «T»/«TT», номер)
def T(s, x, y, fs=15, it=False, sans=False, bold=False):
    return {"t": "text", "s": s, "x": x, "y": y, "fs": fs, "italic": it, "sans": sans, "bold": bold}


def block(w, h, sep, ins, outs, labels, title, title_at, inv_r=4, inv_dx=0, extra=(), sep_w=None, invOuts=None):
    """labels: [(текст, dx, dy)] — буквы выводов; title — «T»/«TT»; extra — номер разряда и т. п."""
    deco = [{"t": "line", "x1": sep, "y1": 0, "x2": sep, "y2": h, **({"w": sep_w} if sep_w else {})}]
    deco += [T(s, x, y, **kw) for (s, x, y, *rest) in labels for kw in [rest[0] if rest else {}]]
    if title:
        deco.append(T(title, *title_at[:2], **(title_at[2] if len(title_at) > 2 else {})))
    deco += list(extra)
    g = {"w": w, "h": h, "ins": ins, "outs": outs, "invR": inv_r, "invDx": inv_dx, "deco": deco}
    if invOuts is not None: g["invOuts"] = invOuts
    return g
