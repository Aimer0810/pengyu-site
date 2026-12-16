"""Build the default 1200x630 Open Graph image from the current homepage capture.

Usage:
    node scripts/shoot.mjs        # needs astro preview running, creates shots/home-desktop.png
    python scripts/make-og.py

The crop keeps the top 756px of the 1440px-wide hero capture, which is the same
1.905:1 aspect ratio as the 1200x630 OG image. If you change the hero layout,
recapture and regenerate this file.
"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "shots" / "home-desktop.png"
OUTPUT = ROOT / "public" / "og-default.png"

TARGET = (1200, 630)


def main():
    if not SOURCE.exists():
        raise SystemExit(f"Missing {SOURCE}. Run `node scripts/shoot.mjs` first.")
    image = Image.open(SOURCE).convert("RGB")
    crop_height = round(image.width * TARGET[1] / TARGET[0])
    if image.height < crop_height:
        raise SystemExit("Homepage capture is shorter than the expected crop.")
    crop = image.crop((0, 0, image.width, crop_height))
    og = crop.resize(TARGET, Image.Resampling.LANCZOS)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    og.save(OUTPUT, optimize=True)
    print(f"wrote {OUTPUT.relative_to(ROOT)} ({TARGET[0]}x{TARGET[1]})")


if __name__ == "__main__":
    main()
