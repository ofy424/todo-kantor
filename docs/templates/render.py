import argparse
import os
import shutil
import subprocess
import sys
import urllib.parse
from pathlib import Path
from PIL import Image

DEFAULT_CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"


def render_image(
    template_path: Path,
    output_path: Path,
    tag: str,
    title: str,
    subtitle: str,
    screens: list[str],
    layout: str = "hero-android",
    accent: str = "#b4861e",
    accent_soft: str = "rgba(180, 134, 30, 0.12)",
    features: list[str] | None = None,
    cta: str = "",
    chrome_path: str = DEFAULT_CHROME,
) -> None:
    if not Path(chrome_path).is_file():
        raise FileNotFoundError(f"Chrome not found at {chrome_path}")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    rel_screens = [
        ("laptop:" + os.path.relpath(s[7:], template_path.parent).replace("\\", "/"))
        if s.startswith("laptop:")
        else os.path.relpath(s, template_path.parent).replace("\\", "/")
        for s in screens
    ]

    query = urllib.parse.urlencode(
        {
            "tag": tag,
            "title": title,
            "subtitle": subtitle,
            "layout": layout,
            "accent": accent,
            "accentSoft": accent_soft,
            "screens": ",".join(rel_screens),
            "features": "|".join(features or []),
            "cta": cta,
        }
    )
    file_url = template_path.resolve().as_uri() + "?" + query

    raw_png = output_path.resolve().with_suffix(".raw.png")
    user_data_dir = output_path.resolve().parent / ".chrome-tmp"
    user_data_dir.mkdir(parents=True, exist_ok=True)
    cmd = [
        chrome_path,
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--hide-scrollbars",
        f"--user-data-dir={user_data_dir}",
        "--window-size=1600,900",
        "--force-device-scale-factor=1",
        f"--screenshot={raw_png}",
        file_url,
    ]
    subprocess.run(cmd, check=True)

    with Image.open(raw_png) as img:
        if img.size != (1600, 900):
            img = img.resize((1600, 900), Image.Resampling.LANCZOS)
        rgb = img.convert("RGB")
        rgb.save(output_path, format="PNG", optimize=True)
        if output_path.stat().st_size > 500 * 1024:
            quantized = rgb.quantize(colors=256, method=Image.Quantize.MEDIANCUT)
            quantized.save(output_path, format="PNG", optimize=True)

    raw_png.unlink(missing_ok=True)
    shutil.rmtree(user_data_dir, ignore_errors=True)
    size_kb = output_path.stat().st_size / 1024
    print(f"Generated {output_path} ({size_kb:.1f} KB)")


def main() -> int:
    parser = argparse.ArgumentParser(description="Render 1600x900 showcase PNG from template.")
    parser.add_argument("--output", required=True)
    parser.add_argument("--tag", required=True)
    parser.add_argument("--title", required=True)
    parser.add_argument("--subtitle", required=True)
    parser.add_argument("--screens", nargs="+", required=True)
    parser.add_argument("--layout", default="hero-android")
    parser.add_argument("--accent", default="#b4861e")
    parser.add_argument("--accent-soft", default="rgba(180, 134, 30, 0.12)")
    parser.add_argument("--features", nargs="*", default=[])
    parser.add_argument("--cta", default="")
    args = parser.parse_args()

    template_path = Path(__file__).parent / "showcase.html"
    render_image(
        template_path=template_path,
        output_path=Path(args.output),
        tag=args.tag,
        title=args.title,
        subtitle=args.subtitle,
        screens=args.screens,
        layout=args.layout,
        accent=args.accent,
        accent_soft=args.accent_soft,
        features=args.features,
        cta=args.cta,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
