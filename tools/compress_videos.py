"""
Сжимает все видео из папки для сайта: 720p, H.264, быстрый старт воспроизведения.
Нужен установленный ffmpeg (Windows: winget install ffmpeg; Kali: sudo apt install ffmpeg).

Запуск:  python tools/compress_videos.py videos_raw public/video
"""
import subprocess
import sys
from pathlib import Path

VIDEO_EXT = {".mp4", ".mov", ".mkv", ".avi", ".webm"}
LIMIT_MB = 20  # с запасом под лимит 25 МБ на файл у Cloudflare Pages

RU = dict(zip("абвгдеёжзийклмнопрстуфхцчшщъыьэюя",
              ["a","b","v","g","d","e","e","zh","z","i","y","k","l","m","n","o","p","r","s","t","u","f","h","ts","ch","sh","sch","","y","","e","yu","ya"]))


def safe_name(stem):
    """«Скрин 1» -> «skrin_1»: латиница без пробелов, чтобы ссылки на сайте не ломались"""
    out = "".join(RU.get(ch, ch) for ch in stem.lower())
    return "".join(ch if ch.isascii() and (ch.isalnum() or ch in "-_") else "_" for ch in out)


def compress(src: Path, dst: Path):
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error", "-i", str(src),
        "-vf", "scale=-2:'min(720,ih)'",  # не больше 720 строк, маленькие видео не растягиваем
        "-c:v", "libx264", "-crf", "28", "-preset", "veryfast",
        "-c:a", "aac", "-b:a", "64k",
        "-movflags", "+faststart",          # видео начинает играть, не дожидаясь загрузки
        str(dst),
    ]
    subprocess.run(cmd, check=True)


def main(src_dir, dst_dir):
    src_dir, dst_dir = Path(src_dir), Path(dst_dir)
    dst_dir.mkdir(parents=True, exist_ok=True)
    files = sorted(p for p in src_dir.iterdir() if p.suffix.lower() in VIDEO_EXT)
    if not files:
        sys.exit(f"В папке {src_dir} нет видео")

    for src in files:
        dst = dst_dir / (safe_name(src.stem) + ".mp4")
        print(f"{src.name} -> {dst.name} ... ", end="", flush=True)
        compress(src, dst)
        before = src.stat().st_size / 1_000_000
        after = dst.stat().st_size / 1_000_000
        warn = "  ⚠ больше лимита, сократи ролик или подними crf" if after > LIMIT_MB else ""
        print(f"{before:.1f} МБ -> {after:.1f} МБ{warn}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Использование: python compress_videos.py <папка с видео> <папка для сайта>")
    main(sys.argv[1], sys.argv[2])
