"""Generate the placeholder images used until real photos/screenshots arrive.

Run from the project root:
    python scripts/generate-assets.py

Requires Pillow and the Noto Sans SC font installed on Windows. The generated
files are committed; rerun only when you want to refresh the placeholders.
The Open Graph image is produced separately by scripts/make-og.py.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT_DIR = Path(r"C:\Windows\Fonts")

MUTED = "#3D4A66"
PLACEHOLDER = "#D9E2EC"


def pick_font(names):
    for name in names:
        candidate = FONT_DIR / name
        if candidate.exists():
            return candidate
    raise FileNotFoundError(f"None of these fonts exist: {names}")


NOTO_MEDIUM = pick_font(["Noto Sans SC Medium (TrueType).otf", "msyh.ttc"])


def label_font(size):
    return ImageFont.truetype(str(NOTO_MEDIUM), size)


def placeholder(path, size, label):
    path.parent.mkdir(parents=True, exist_ok=True)
    image = Image.new("RGB", size, PLACEHOLDER)
    draw = ImageDraw.Draw(image)
    font = label_font(max(28, size[1] // 18))
    draw.text((size[0] / 2, size[1] / 2), label, fill=MUTED, font=font, anchor="mm")
    image.save(path, optimize=True)
    print("wrote", path.relative_to(ROOT))


if __name__ == "__main__":
    placeholder(ROOT / "src" / "assets" / "photo-placeholder.png", (900, 900), "你的照片")
    placeholder(ROOT / "src" / "content" / "work" / "_images" / "project-cover.png", (1200, 750), "项目截图")
    placeholder(ROOT / "src" / "content" / "work" / "_images" / "project-screen-1.png", (1200, 750), "项目截图")
    placeholder(ROOT / "src" / "content" / "work" / "_images" / "project-screen-2.png", (1200, 750), "项目截图")
