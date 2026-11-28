# T-триггер из D-триггера (схема «а»): инверсный выход заведён на вход D
TXT = lambda s, x, y, fs=22: {"t": "text", "s": s, "x": x, "y": y, "fs": fs, "sans": True}
IO = dict(fs=22, sans=True, normal=True, box=[-4, -20, 26, 26])
SPEC = {
    "id": "t_trigger", "shot": "t_trigger.png", "crop": [28, 118, 300, 380],
    "stroke": 2.2, "dotR": 3,
    "slots": [
        {"id": "ff", "type": "DFFC", "name": "D-триггер", "hint": "T", "x": 97, "y": 130,
         "geo": {"w": 124, "h": 186, "ins": [30, 155], "outs": [54, 132], "invR": 6.5, "invDx": 0,
                 "deco": [{"t": "line", "x1": 39, "y1": 0, "x2": 39, "y2": 186, "w": 4},
                          {"t": "dyn", "x": 1, "y": 30, "s": 6},
                          TXT("C", 14, 40), TXT("D", 14, 166), TXT("T", 72, 40)]}},
    ],
    "io": [
        {"id": "C", "type": "SWITCH", "x": 36, "y": 152, "pin": [35, 160], "ghost": True, "fs": 14, "box": [-2, -16, 40, 22]},
        {"id": "Q", "type": "LED", "x": 245, "y": 175, "pin": [282, 184], **IO, "v": [22, -14]},
        {"id": "/Q", "label": "~Q", "type": "LED", "x": 245, "y": 253, "pin": [282, 262], **IO, "v": [22, -16]},
    ],
    "ioNames": {"/Q": "Q̄"},
    "routes": [
        ("C.out0", "ff.in0", []),
        ("ff.out0", "Q.in0", []),
        ("ff.out1", "/Q.in0", [], [[257, 262]]),
        ("ff.out1", "ff.in1", [[257, 262], [257, 337], [64, 337], [64, 285]], [[257, 262], [64, 285]]),
    ],
    "decor": [{"t": "line", "x1": 34, "y1": 285, "x2": 64, "y2": 285}, TXT("а", 153, 371, 20)],
    "mission": {},
}
