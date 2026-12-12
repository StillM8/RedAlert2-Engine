#!/usr/bin/env python3
"""Generate the neutral Open RTS Engine brand assets.

The previous icons and loading screens were the retail Red Alert 2 "Allied"
crest and the Yuri's Revenge wordmark, both Electronic Arts trademarks. They
were committed to the repository and therefore shipped in every release
artifact. This script draws original, geometry-only replacements so a
distributable carries no third-party artwork.

The mark is deliberately abstract: concentric command-range rings around a
chevron, over a dark field. It reads at 32x32 and does not imitate any
existing faction or publisher logo.

Usage:
    python3 scripts/generate-brand-assets.py
"""
from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]

# Neutral palette. Deliberately not red/blue/gold faction colours.
BACKDROP_TOP = (18, 22, 30)
BACKDROP_BOTTOM = (10, 12, 18)
ACCENT = (86, 182, 194)
ACCENT_DIM = (44, 104, 118)
HIGHLIGHT = (214, 232, 236)


def _rounded_square_mask(size: int) -> Image.Image:
    """Return a rounded-rectangle alpha mask covering the whole canvas."""
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * 0.22), fill=255)
    return mask


def _vertical_gradient(size: int) -> Image.Image:
    """Build the dark backdrop as a vertical gradient."""
    image = Image.new("RGB", (size, size))
    draw = ImageDraw.Draw(image)
    for y in range(size):
        t = y / max(size - 1, 1)
        colour = tuple(
            round(BACKDROP_TOP[i] + (BACKDROP_BOTTOM[i] - BACKDROP_TOP[i]) * t)
            for i in range(3)
        )
        draw.line([(0, y), (size, y)], fill=colour)
    return image


def _draw_mark(size: int, line_width: float) -> Image.Image:
    """Draw the command-ring-and-chevron mark on a transparent layer."""
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    centre = size / 2
    unit = size / 512

    # Two concentric range rings, open at the top to suggest a sweep.
    for radius, colour, width in (
        (size * 0.30, ACCENT_DIM, line_width * 1.6),
        (size * 0.21, ACCENT, line_width),
    ):
        extent = radius * 2
        box = [centre - radius, centre - radius, centre + radius, centre + radius]
        draw.arc(box, start=-58, end=238, fill=colour, width=max(1, round(width)))

    # Radial ticks on the outer ring.
    for angle in (-58, 0, 58, 118, 178, 238):
        radians = math.radians(angle)
        inner = size * 0.30
        outer = size * 0.345
        draw.line(
            [
                (centre + inner * math.cos(radians), centre + inner * math.sin(radians)),
                (centre + outer * math.cos(radians), centre + outer * math.sin(radians)),
            ],
            fill=ACCENT_DIM,
            width=max(1, round(line_width * 1.2)),
        )

    # Central chevron: the "advance" glyph, drawn as a thick upward stroke.
    arm = size * 0.125
    stroke = size * 0.062
    apex_y = centre - size * 0.115
    foot_y = centre + size * 0.045
    for direction in (-1, 1):
        draw.line(
            [
                (centre + direction * arm, foot_y),
                (centre, apex_y),
            ],
            fill=HIGHLIGHT,
            width=max(1, round(stroke)),
            joint="curve",
        )
    # Vertical stem continues the advance vector below the chevron.
    draw.line(
        [(centre, apex_y + stroke * 0.30), (centre, foot_y + size * 0.105)],
        fill=ACCENT,
        width=max(1, round(stroke * 0.72)),
    )
    return layer


def render_icon(size: int) -> Image.Image:
    """Render the square app icon at the requested pixel size."""
    scale = 512
    base = _vertical_gradient(scale)
    mark = _draw_mark(scale, 16.0)
    base = base.convert("RGBA")
    base.alpha_composite(mark)

    mask = _rounded_square_mask(scale)
    base.putalpha(mask)
    if size == scale:
        return base
    return base.resize((size, size), Image.LANCZOS)


def render_loading(width: int, height: int) -> Image.Image:
    """Render a neutral loading backdrop with a centred mark."""
    scale = 2
    w, h = width * scale, height * scale
    image = _vertical_gradient(max(w, h)).resize((w, h), Image.LANCZOS)

    mark_size = int(min(w, h) * 0.42)
    mark = render_icon(mark_size)
    # The icon carries its own rounded mask; fade the mask so the backdrop
    # shows through and only the glyph remains.
    alpha = mark.getchannel("A")
    faded = Image.new("RGBA", (mark_size, mark_size), (0, 0, 0, 0))
    faded.paste(mark, (0, 0), alpha)
    pixels = faded.load()
    source = mark.load()
    for y in range(mark_size):
        for x in range(mark_size):
            r, g, b, a = source[x, y]
            # Keep only the bright glyph, drop the rounded-square backdrop.
            if r + g + b > 120:
                pixels[x, y] = (r, g, b, a)
            else:
                pixels[x, y] = (0, 0, 0, 0)

    image = image.convert("RGBA")
    image.alpha_composite(faded, ((w - mark_size) // 2, (h - mark_size) // 2))
    return image.convert("RGB").resize((width, height), Image.LANCZOS)


def write_icon(path: Path, size: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    render_icon(size).save(path, "PNG")
    print(f"wrote {path} ({size}x{size})")


def render_wordmark(width: int, height: int) -> Image.Image:
    """Render the neutral in-app wordmark.

    The previous menulogo.png was the retail "RED ALERT 2" wordmark. The main
    menu draws it at a fixed 400x44 via the --res-menu-logo CSS variable, so
    the replacement keeps those exact dimensions.
    """
    image = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)

    text = "OPEN RTS ENGINE"
    font_path = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
    font_size = int(height * 0.52)
    font = ImageFont.truetype(font_path, font_size)

    left, top, right, bottom = draw.textbbox((0, 0), text, font=font)
    text_w, text_h = right - left, bottom - top
    x = (width - text_w) // 2 - left
    y = (height - text_h) // 2 - top

    # A single faint dark halo keeps the wordmark legible over bright game
    # art without turning it into a glowing blob.
    draw.text(
        (x, y),
        text,
        font=font,
        fill=(0, 0, 0, 0),
        stroke_width=1,
        stroke_fill=(0, 0, 0, 160),
    )
    draw.text((x, y), text, font=font, fill=HIGHLIGHT + (255,))
    return image


def write_wordmark(path: Path, width: int, height: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    render_wordmark(width, height).save(path, "PNG")
    print(f"wrote {path} ({width}x{height})")


def main() -> int:
    # Android launcher icon.
    write_icon(ROOT / "android/app/src/main/res/drawable/app_icon.png", 1024)
    write_icon(ROOT / "android/app/src/main/res/drawable/app_icon_ra2.png", 1024)

    # Tauri desktop icons.
    icons = ROOT / "redalert2/src-tauri/icons"
    for size in (32, 64, 128, 256, 512):
        write_icon(icons / f"{size}x{size}.png", size)
    write_icon(icons / "128x128@2x.png", 256)
    write_icon(icons / "icon.png", 512)

    # Windows Store logos.
    for size in (30, 44, 71, 89, 107, 142, 150, 284, 310):
        write_icon(icons / f"Square{size}x{size}Logo.png", size)
    write_icon(icons / "StoreLogo.png", 50)

    # iOS app icon.
    write_icon(
        ROOT / "ios/Resources/Assets.xcassets/AppIcon.appiconset/AppIcon.png",
        1024,
    )

    # Neutral loading backdrops replace the retail splash artwork.
    loading = ROOT / "redalert2/public/res/img"
    loading.mkdir(parents=True, exist_ok=True)
    for name in ("ra2-loading.png", "yr-loading.png"):
        render_loading(1024, 1024).save(loading / name, "PNG")
        print(f"wrote {loading / name} (1024x1024)")

    # In-app wordmark. The main menu sizes it to exactly 400x44 through the
    # --res-menu-logo CSS variable, so the replacement keeps those dimensions.
    write_wordmark(ROOT / "redalert2/public/res/menulogo.png", 400, 44)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
