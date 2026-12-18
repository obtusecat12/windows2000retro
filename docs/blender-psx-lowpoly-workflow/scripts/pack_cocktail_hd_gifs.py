#!/usr/bin/env python3
"""
Pack 30-frame transparent-background looping turntable GIFs & 3-panel comparison sheet.

Outputs:
  1. turntable_hd_smooth.gif    (default 640x640, non-pixelated crisp low-poly)
  2. turntable_hd_pixelated.gif (default 216x216 -> 3x Nearest = 648x648, PS1 pixel sim)
  3. comparison_preview.png     (Original vs Smooth HD vs PS1 Pixelated over checkerboard)

Usage:
  python3 pack_cocktail_hd_gifs.py --work-dir ./psx_out
"""
import argparse
import os
from PIL import Image, ImageDraw, ImageFont


def parse_args():
    parser = argparse.ArgumentParser(description="Pack transparent looping PSX turntable GIFs")
    parser.add_argument("--work-dir", default="./psx_out", help="Directory containing rendered frames & stats.txt")
    parser.add_argument("--frames", type=int, default=30, help="Frame count (default: 30)")
    parser.add_argument("--smooth-res", type=int, default=640, help="Smooth frame directory suffix (default: 640)")
    parser.add_argument("--pixel-res", type=int, default=216, help="Pixel frame directory suffix (default: 216)")
    parser.add_argument("--pixel-upscale", type=int, default=3, help="Integer Nearest upscale factor for pixel GIF (default: 3)")
    parser.add_argument("--duration-ms", type=int, default=70, help="Per-frame GIF delay in ms (default: 70)")
    return parser.parse_args()


def rgba_to_transparent_gif_frame(rgba: Image.Image, palette_size: int = 255):
    rgba = rgba.convert("RGBA")
    alpha = rgba.getchannel("A")
    # Hard alpha threshold avoids translucent dark halo fringes on GIF transparency index 255
    mask = alpha.point(lambda a: 255 if a < 128 else 0)
    rgb = rgba.convert("RGB")
    p_img = rgb.quantize(colors=palette_size, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    p_img.paste(255, mask)
    return p_img


def build_transparent_gif(frame_dir: str, out_gif: str, num_frames: int = 30, upscale_nearest: int = 1, duration_ms: int = 70):
    p_frames = []
    for i in range(num_frames):
        im = Image.open(os.path.join(frame_dir, f"frame_{i:02d}.png")).convert("RGBA")
        if upscale_nearest > 1:
            im = im.resize((im.width * upscale_nearest, im.height * upscale_nearest), Image.NEAREST)
        p_frames.append(rgba_to_transparent_gif_frame(im, palette_size=255))

    p_frames[0].save(
        out_gif,
        save_all=True,
        append_images=p_frames[1:],
        optimize=False,
        duration=duration_ms,
        loop=0,
        transparency=255,
        disposal=2,
    )
    sz_kb = os.path.getsize(out_gif) / 1024.0
    print(f"Saved transparent GIF ({num_frames} frames, {sz_kb:.1f} KB) -> {out_gif}")


def make_checkerboard(w: int, h: int, cell: int = 16):
    bg = Image.new("RGBA", (w, h), (38, 42, 50, 255))
    d = ImageDraw.Draw(bg)
    for y in range(0, h, cell):
        for x in range(0, w, cell):
            if ((x // cell) + (y // cell)) % 2 == 0:
                d.rectangle([x, y, x + cell - 1, y + cell - 1], fill=(50, 55, 65, 255))
    return bg


def load_font(size: int):
    for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"):
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def build_preview_sheet(work_dir: str, smooth_dir: str, pixel_dir: str, smooth_res: int, pixel_res: int, upscale: int):
    stats = {}
    stats_path = os.path.join(work_dir, "stats.txt")
    if os.path.exists(stats_path):
        with open(stats_path) as f:
            for line in f:
                if "=" in line:
                    k, v = line.strip().split("=", 1)
                    stats[k] = v

    orig = Image.open(os.path.join(work_dir, f"preview_original_{smooth_res}.png")).convert("RGBA")
    sm0 = Image.open(os.path.join(smooth_dir, "frame_00.png")).convert("RGBA")
    px0 = Image.open(os.path.join(pixel_dir, "frame_00.png")).convert("RGBA").resize(
        (pixel_res * upscale, pixel_res * upscale), Image.NEAREST
    )

    sz = 420
    pad = 18
    head = 74
    w = pad * 4 + sz * 3
    h = head + pad * 2 + sz
    board = Image.new("RGBA", (w, h), (22, 24, 30, 255))
    draw = ImageDraw.Draw(board)

    draw.text((pad, 12), "Blender 5.2.5 + PSX Retro Tools  |  HD Detail-Protected Low-Poly Pipeline", fill=(248, 248, 248, 255), font=load_font(22))
    draw.text(
        (pad, 44),
        f"Voxel Remesh + 2-Pass Decimate -> {stats.get('new_tris','?')} tris ({stats.get('new_verts','?')} verts)  |  512px Lo-Fi  |  GTE Snap 320px",
        fill=(172, 184, 200, 255),
        font=load_font(13),
    )

    f_b = load_font(15)
    cols = [
        (orig.resize((sz, sz), Image.LANCZOS), f"1. Original ({stats.get('orig_tris','?')} tris)", (235, 235, 235, 255)),
        (sm0.resize((sz, sz), Image.LANCZOS), f"2. Smooth HD {smooth_res}px ({stats.get('new_tris','?')} tris)", (255, 224, 128, 255)),
        (px0.resize((sz, sz), Image.NEAREST), f"3. PS1 Pixel HD ({pixel_res}px -> {upscale}x = {pixel_res*upscale}px)", (140, 232, 255, 255)),
    ]
    for i, (im, lbl, col) in enumerate(cols):
        px = pad + i * (sz + pad)
        py = head
        chk = make_checkerboard(sz, sz, cell=16)
        chk.alpha_composite(im)
        board.paste(chk, (px, py))
        draw.rectangle([px, py, px + sz, py + sz], outline=(80, 88, 104, 255), width=2)
        bbox = draw.textbbox((0, 0), lbl, font=f_b)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        draw.rectangle([px + 8, py + 8, px + 8 + tw + 14, py + 8 + th + 10], fill=(16, 18, 24, 230))
        draw.text((px + 15, py + 12), lbl, fill=col, font=f_b)

    out_png = os.path.join(work_dir, "comparison_preview.png")
    board.convert("RGB").save(out_png)
    print("Saved 3-panel comparison preview ->", out_png)


def main():
    args = parse_args()
    work_dir = os.path.abspath(args.work_dir)
    smooth_dir = os.path.join(work_dir, f"frames_smooth_{args.smooth_res}")
    pixel_dir = os.path.join(work_dir, f"frames_pixel_{args.pixel_res}")

    build_transparent_gif(
        smooth_dir,
        os.path.join(work_dir, "turntable_hd_smooth.gif"),
        num_frames=args.frames,
        upscale_nearest=1,
        duration_ms=args.duration_ms,
    )
    build_transparent_gif(
        pixel_dir,
        os.path.join(work_dir, "turntable_hd_pixelated.gif"),
        num_frames=args.frames,
        upscale_nearest=args.pixel_upscale,
        duration_ms=args.duration_ms,
    )
    build_preview_sheet(work_dir, smooth_dir, pixel_dir, args.smooth_res, args.pixel_res, args.pixel_upscale)


if __name__ == "__main__":
    main()
