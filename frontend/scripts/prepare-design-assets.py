"""Prepare bundled artwork from the supplied design exports (requires Pillow)."""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DESIGNS = ROOT.parent / "data" / "design"
OUTPUT = ROOT / "assets" / "images"


def prepare():
    assert DESIGNS.is_dir() and OUTPUT.is_dir()
    for source, target in [
        ("Component · Logo.png", "covid-logo.png"),
        ("Component · Thumbnail.png", "covid-vaccine.png"),
    ]:
        with Image.open(DESIGNS / source) as image:
            image.save(OUTPUT / target)

    # Only the decorative onboarding illustration, not the screen or its controls.
    with Image.open(DESIGNS / "1 · Onboarding.png") as image:
        image.crop((0, 240, 786, 960)).save(OUTPUT / "covid-onboarding-art.png")

    with Image.open(DESIGNS / "Global COVID-19 News Icon.png") as source:
        icon = source.convert("RGBA").resize((1024, 1024), Image.Resampling.LANCZOS)
        background = Image.new("RGBA", (1024, 1024), "#142D4E")
        background.alpha_composite(icon)
        background.convert("RGB").save(OUTPUT / "covid-app-icon.png")
        foreground = Image.new("RGBA", (1024, 1024))
        foreground.alpha_composite(icon.resize((768, 768), Image.Resampling.LANCZOS), (128, 128))
        foreground.save(OUTPUT / "covid-adaptive-icon.png")
        icon.resize((128, 128), Image.Resampling.LANCZOS).save(OUTPUT / "covid-favicon.png")
    print("Prepared logo, vaccine artwork, onboarding illustration, and app icons.")


if __name__ == "__main__":
    prepare()
