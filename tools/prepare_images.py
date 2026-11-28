"""
1) Скриншоты -> WebP (меньше в 3–5 раз, ширина не больше 1280 px):
     python tools/prepare_images.py screens screenshots_raw public/img/screens
2) Иконка приложения -> набор для PWA (192, 512, maskable 512, favicon 48):
     python tools/prepare_images.py icons my_icon.png public/icons
   Исходная иконка — квадратная PNG не меньше 512x512.
Нужна библиотека Pillow:  pip install pillow
"""
import sys
from pathlib import Path
from PIL import Image

IMG_EXT = {".png", ".jpg", ".jpeg", ".bmp", ".webp"}

RU = dict(zip("абвгдеёжзийклмнопрстуфхцчшщъыьэюя",
              ["a","b","v","g","d","e","e","zh","z","i","y","k","l","m","n","o","p","r","s","t","u","f","h","ts","ch","sh","sch","","y","","e","yu","ya"]))


def safe_name(stem):
    """«Скрин 1» -> «skrin_1»: латиница без пробелов, чтобы ссылки на сайте не ломались"""
    out = "".join(RU.get(ch, ch) for ch in stem.lower())
    return "".join(ch if ch.isascii() and (ch.isalnum() or ch in "-_") else "_" for ch in out)


def screens(src_dir, dst_dir, max_width=1280):
    src_dir, dst_dir = Path(src_dir), Path(dst_dir)
    dst_dir.mkdir(parents=True, exist_ok=True)
    for src in sorted(src_dir.iterdir()):
        if src.suffix.lower() not in IMG_EXT:
            continue
        img = Image.open(src).convert("RGB")
        if img.width > max_width:
            img = img.resize((max_width, round(img.height * max_width / img.width)), Image.LANCZOS)
        dst = dst_dir / (safe_name(src.stem) + ".webp")
        img.save(dst, "WEBP", quality=82)
        print(f"{src.name} -> {dst.name} ({dst.stat().st_size // 1024} КБ)")


def icons(src_file, dst_dir, background="#0f1b2d"):
    dst_dir = Path(dst_dir)
    dst_dir.mkdir(parents=True, exist_ok=True)
    img = Image.open(src_file).convert("RGBA")
    if img.width != img.height or img.width < 512:
        sys.exit("Нужна квадратная картинка не меньше 512x512")

    for size in (192, 512):
        img.resize((size, size), Image.LANCZOS).save(dst_dir / f"icon-{size}.png")
    img.resize((48, 48), Image.LANCZOS).save(dst_dir / "favicon-48.png")

    # maskable: телефон может обрезать края иконки кругом,
    # поэтому рисунок уменьшаем до 80% и кладём на цветной фон
    canvas = Image.new("RGBA", (512, 512), background)
    inner = img.resize((410, 410), Image.LANCZOS)
    canvas.paste(inner, (51, 51), inner)
    canvas.save(dst_dir / "icon-512-maskable.png")
    print("Готово: icon-192.png, icon-512.png, icon-512-maskable.png, favicon-48.png")


if __name__ == "__main__":
    if len(sys.argv) != 4 or sys.argv[1] not in ("screens", "icons"):
        sys.exit(__doc__)
    if sys.argv[1] == "screens":
        screens(sys.argv[2], sys.argv[3])
    else:
        icons(sys.argv[2], sys.argv[3])
