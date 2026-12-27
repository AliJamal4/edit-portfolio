#!/usr/bin/env python3
"""
build_showcase.py — media pipeline for the video-editor portfolio.

Pure standard library. FFmpeg/FFprobe are optional but recommended
(https://ffmpeg.org/download.html, or `winget install ffmpeg` on Windows).

Commands
--------
  add       Add a template or project from a local video file.
            Creates a thumbnail + a light web preview and updates the JSON.
  build     Generate missing thumbnails/previews for local media, validate
            the data files and write sitemap.xml (used by GitHub Actions).
  validate  Check data/*.json for missing or broken fields.
  serve     Run a local web server (needed because the site fetches JSON).

Examples
--------
  python scripts/build_showcase.py add template "D:/Renders/glitch.mp4" \
      --title "Glitch Title Pack" --category Titles \
      --software "After Effects,Premiere Pro" --price "$19" \
      --download "https://yourname.gumroad.com/l/glitch"

  python scripts/build_showcase.py add project "D:/Renders/musicvideo.mp4" \
      --title "Neon Nights" --category "Music Video" --client "Indie Artist"

  python scripts/build_showcase.py build --base-url https://USERNAME.github.io/REPO/
  python scripts/build_showcase.py serve --port 8000
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import re
import shutil
import socketserver
import subprocess
import sys
import webbrowser
from datetime import date
from fractions import Fraction
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
MEDIA = ROOT / "media"
FILES = {"template": DATA / "templates.json", "project": DATA / "projects.json"}

PREVIEW_SECONDS = 8          # length of the hover-preview clip
PREVIEW_HEIGHT = 720         # preview resolution (keeps the repo small)
THUMB_WIDTH = 1280

REQUIRED = {
    "template": ["id", "title", "category", "thumbnail", "preview"],
    "project": ["id", "title", "category", "thumbnail", "preview"],
}


# ----------------------------------------------------------------- helpers
def log(msg: str, kind: str = "•") -> None:
    print(f"{kind} {msg}")


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "item"


def load(kind: str) -> list[dict]:
    path = FILES[kind]
    if not path.exists():
        return []
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def save(kind: str, items: list[dict]) -> None:
    with FILES[kind].open("w", encoding="utf-8") as f:
        json.dump(items, f, indent=2, ensure_ascii=False)
        f.write("\n")


def has_ffmpeg() -> bool:
    return bool(shutil.which("ffmpeg") and shutil.which("ffprobe"))


def run(cmd: list[str]) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True, check=False)


def is_local(ref: str) -> bool:
    return bool(ref) and not re.match(r"^https?://", ref)


def fmt_duration(seconds: float) -> str:
    seconds = int(round(seconds))
    m, s = divmod(seconds, 60)
    return f"{m}:{s:02d}"


def aspect_label(w: int, h: int) -> str:
    known = {(16, 9): "16:9", (9, 16): "9:16", (1, 1): "1:1", (4, 5): "4:5", (21, 9): "21:9", (4, 3): "4:3"}
    ratio = Fraction(w, h).limit_denominator(25)
    for (a, b), label in known.items():
        if abs(w / h - a / b) < 0.03:
            return label
    return f"{ratio.numerator}:{ratio.denominator}"


def res_label(w: int, h: int) -> str:
    short = min(w, h)
    if short >= 2160:
        return "4K"
    if short >= 1440:
        return "2K"
    if short >= 1080:
        return "1080p"
    return f"{short}p"


# ---------------------------------------------------------------- ffmpeg ops
def probe(video: Path) -> dict:
    """Return duration, width and height using ffprobe."""
    out = run([
        "ffprobe", "-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=width,height:format=duration",
        "-of", "json", str(video),
    ])
    if out.returncode != 0:
        raise RuntimeError(out.stderr.strip())
    info = json.loads(out.stdout)
    stream = info["streams"][0]
    return {
        "duration": float(info["format"].get("duration", 0)),
        "width": int(stream["width"]),
        "height": int(stream["height"]),
    }


def make_thumbnail(video: Path, dest: Path, at: float) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    out = run([
        "ffmpeg", "-y", "-loglevel", "error", "-ss", f"{at:.2f}", "-i", str(video),
        "-frames:v", "1", "-vf", f"scale='min({THUMB_WIDTH},iw)':-2", "-q:v", "3", str(dest),
    ])
    if out.returncode != 0:
        raise RuntimeError(out.stderr.strip())


def make_preview(video: Path, dest: Path, start: float) -> None:
    """Short, muted, H.264 clip with faststart so it plays instantly on hover."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    out = run([
        "ffmpeg", "-y", "-loglevel", "error", "-ss", f"{start:.2f}", "-t", str(PREVIEW_SECONDS),
        "-i", str(video), "-an",
        "-vf", f"scale=-2:'min({PREVIEW_HEIGHT},ih)',fps=30",
        "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", str(dest),
    ])
    if out.returncode != 0:
        raise RuntimeError(out.stderr.strip())


def process_media(item: dict, source: Path, folder: Path) -> dict:
    """Fill thumbnail/preview/duration/aspect/resolution from a local source video."""
    rel = lambda p: p.relative_to(ROOT).as_posix()  # noqa: E731
    if not has_ffmpeg():
        log("FFmpeg not found: the original video will be used as the preview (install FFmpeg for thumbnails).", "!")
        item.setdefault("preview", rel(source))
        item.setdefault("thumbnail", "")
        return item

    meta = probe(source)
    mid = max(0.0, meta["duration"] * 0.3)
    thumb, prev = folder / "thumb.jpg", folder / "preview.mp4"
    if not thumb.exists():
        make_thumbnail(source, thumb, mid)
        log(f"thumbnail → {rel(thumb)}", "✓")
    if not prev.exists():
        start = 0.0 if meta["duration"] <= PREVIEW_SECONDS else min(mid, meta["duration"] - PREVIEW_SECONDS)
        make_preview(source, prev, start)
        size_mb = prev.stat().st_size / 1_048_576
        log(f"preview   → {rel(prev)} ({size_mb:.1f} MB)", "✓")

    item["thumbnail"] = rel(thumb)
    item["preview"] = rel(prev)
    item.setdefault("duration", fmt_duration(meta["duration"]))
    item.setdefault("aspect", aspect_label(meta["width"], meta["height"]))
    item.setdefault("resolution", res_label(meta["width"], meta["height"]))
    return item


# ------------------------------------------------------------------ commands
def cmd_add(args: argparse.Namespace) -> int:
    src = Path(args.video).expanduser().resolve()
    if not src.exists():
        log(f"File not found: {src}", "✗")
        return 1

    items = load(args.kind)
    slug = slugify(args.id or args.title)
    if any(i["id"] == slug for i in items):
        log(f"An entry with id '{slug}' already exists in {FILES[args.kind].name}", "✗")
        return 1

    folder = MEDIA / f"{args.kind}s" / slug
    folder.mkdir(parents=True, exist_ok=True)
    source = folder / f"source{src.suffix.lower()}"
    if args.keep_source:
        shutil.copy2(src, source)
    else:
        source = src  # read in place; only the light preview is stored in the repo

    item: dict = {
        "id": slug,
        "title": args.title,
        "category": args.category,
        "description": args.description or "",
    }
    if args.kind == "template":
        item.update({
            "software": [s.strip() for s in (args.software or "").split(",") if s.strip()],
            "price": args.price or "Free",
            "featured": args.featured,
            "includes": args.includes or "",
            "tags": [t.strip() for t in (args.tags or "").split(",") if t.strip()],
            "download": args.download or "",
        })
    else:
        item.update({
            "client": args.client or "",
            "role": args.role or "Editor",
            "year": str(date.today().year),
            "tools": [s.strip() for s in (args.software or "").split(",") if s.strip()],
            "link": args.download or "",
        })

    try:
        process_media(item, source, folder)
    except RuntimeError as err:
        log(f"FFmpeg failed: {err}", "✗")
        return 1

    items.insert(0, item)
    save(args.kind, items)
    log(f"Added '{args.title}' to {FILES[args.kind].relative_to(ROOT).as_posix()}", "✓")
    return 0


def cmd_validate(_: argparse.Namespace | None = None) -> int:
    errors = 0
    for kind, path in FILES.items():
        try:
            items = load(kind)
        except json.JSONDecodeError as err:
            log(f"{path.name}: invalid JSON ({err})", "✗")
            errors += 1
            continue
        ids = set()
        for n, item in enumerate(items):
            label = f"{path.name}[{n}] {item.get('title', '?')}"
            for key in REQUIRED[kind]:
                if not item.get(key):
                    log(f"{label}: missing '{key}'", "✗")
                    errors += 1
            if item.get("id") in ids:
                log(f"{label}: duplicate id '{item['id']}'", "✗")
                errors += 1
            ids.add(item.get("id"))
            for key in ("thumbnail", "preview"):
                ref = item.get(key, "")
                if is_local(ref) and not (ROOT / ref).exists():
                    log(f"{label}: {key} file not found → {ref}", "✗")
                    errors += 1
        log(f"{path.name}: {len(items)} entries checked")

    try:
        json.loads((DATA / "site.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as err:
        log(f"site.json: {err}", "✗")
        errors += 1

    log("All data files valid." if not errors else f"{errors} problem(s) found.", "✓" if not errors else "✗")
    return 1 if errors else 0


def cmd_build(args: argparse.Namespace) -> int:
    # Regenerate media for entries that point at a local source but lack a thumbnail/preview
    if has_ffmpeg():
        for kind in FILES:
            items = load(kind)
            changed = False
            for item in items:
                folder = MEDIA / f"{kind}s" / item["id"]
                sources = sorted(folder.glob("source.*")) if folder.exists() else []
                if sources and (not (folder / "thumb.jpg").exists() or not (folder / "preview.mp4").exists()):
                    log(f"Processing {kind} '{item['id']}'")
                    process_media(item, sources[0], folder)
                    changed = True
            if changed:
                save(kind, items)
    else:
        log("FFmpeg not installed: skipping media generation.", "!")

    if args.base_url:
        base = args.base_url.rstrip("/") + "/"
        today = date.today().isoformat()
        sitemap = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            f"  <url><loc>{base}</loc><lastmod>{today}</lastmod><priority>1.0</priority></url>\n"
            "</urlset>\n"
        )
        (ROOT / "sitemap.xml").write_text(sitemap, encoding="utf-8")
        (ROOT / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {base}sitemap.xml\n", encoding="utf-8")
        log("sitemap.xml + robots.txt written", "✓")

    return cmd_validate()


# ------------------------------------------------------------ demo media
# Original, procedurally generated placeholder clips (no third-party footage),
# so the site works out of the box. Replace them with your own renders.
GRAIN = "noise=alls=7:allf=t,vignette=PI/5"
DEMO_CLIPS = {
    "neon-spiral":   ("gradients=s=1280x720:r=30:d={d}:c0=0xff3b2f:c1=0x3d6bff:c2=0xa35bff:c3=0x0a0a0b:nb_colors=4:speed=0.035:type=spiral", GRAIN),
    "fractal-dive":  ("mandelbrot=s=1280x720:r=30:end_pts=300:start_scale=3:end_scale=0.05:start_x=-0.743643887037151:start_y=0.131825904205330", "trim=duration={d},hue=h=150+t*10:s=0.85," + GRAIN),
    "ember":         ("gradients=s=1280x720:r=30:d={d}:c0=0xff6a00:c1=0xff3b2f:c2=0x1a0500:nb_colors=3:speed=0.05:type=radial", GRAIN),
    "deep-sea":      ("gradients=s=1280x720:r=30:d={d}:c0=0x003b46:c1=0x07575b:c2=0x66a5ad:c3=0x0a0a0b:nb_colors=4:speed=0.03:type=linear", GRAIN),
    "life":          ("life=s=320x180:r=30:mold=25:ratio=0.12:death_color=#0a0a14:life_color=#ff3b2f:mold_color=#2a1a5e", "trim=duration={d},scale=1280:720:flags=neighbor,lagfun=decay=0.92," + GRAIN),
    "glitch":        ("gradients=s=1280x720:r=30:d={d}:c0=0x00ffd5:c1=0xff00aa:c2=0x0a0a0b:nb_colors=3:speed=0.08:type=square", "rgbashift=rh=14:bh=-14:gv=6,noise=alls=22:allf=t+u,vignette=PI/5"),
    "warm-leak":     ("gradients=s=1280x720:r=30:d={d}:c0=0xffb800:c1=0xff3b8b:c2=0x2a0a1a:nb_colors=3:speed=0.03:type=circular", GRAIN),
    "aurora":        ("gradients=s=1280x720:r=30:d={d}:c0=0x1fcf8e:c1=0x3d6bff:c2=0xa35bff:c3=0x050510:nb_colors=4:speed=0.025:type=linear", "tblend=all_mode=average," + GRAIN),
    "cells":         ("cellauto=s=320x180:r=30:rule=110:scroll=1:full=1", "trim=duration={d},scale=1280:720:flags=neighbor,colorchannelmixer=rr=1:gg=0.25:bb=0.2," + GRAIN),
    "vertical-pop":  ("gradients=s=720x1280:r=30:d={d}:c0=0xff3b8b:c1=0xffb800:c2=0x3d6bff:c3=0x0a0a0b:nb_colors=4:speed=0.06:type=spiral", GRAIN),
    "showreel":      ("gradients=s=1280x720:r=30:d={d}:c0=0xff3b2f:c1=0xffb800:c2=0x3d6bff:c3=0x0a0a0b:nb_colors=4:speed=0.02:type=radial", "rgbashift=rh=3:bh=-3," + GRAIN),
}

# A sunset landscape rendered with geq, used by the before/after grading slider
_GROUND = "gt(Y,H*(0.66+0.05*sin(X/W*9)+0.025*sin(X/W*27+1)))"
_SUN = "hypot(X-W*0.6,Y-H*0.55)"
SUNSET = (
    f"r='if({_GROUND},18+40*Y/H,min(255,120+120*Y/H+200*exp(-{_SUN}/(H*0.12))))':"
    f"g='if({_GROUND},14+22*Y/H,min(255,50+120*pow(Y/H,1.5)+170*exp(-{_SUN}/(H*0.09))))':"
    f"b='if({_GROUND},28+14*Y/H,min(255,140-80*Y/H+90*exp(-{_SUN}/(H*0.06))))'"
)


def cmd_demo(args: argparse.Namespace) -> int:
    if not has_ffmpeg():
        log("FFmpeg is required for demo media (winget install ffmpeg / apt install ffmpeg).", "✗")
        return 1
    out = MEDIA / "demo"
    out.mkdir(parents=True, exist_ok=True)

    for name, (source, chain) in DEMO_CLIPS.items():
        dur = 12 if name == "showreel" else args.duration
        clip, thumb = out / f"{name}.mp4", out / f"{name}.jpg"
        if clip.exists() and thumb.exists() and not args.force:
            continue
        res = run([
            "ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", source.format(d=dur),
            "-t", str(dur), "-vf", chain.format(d=dur) + ",format=yuv420p",
            "-c:v", "libx264", "-preset", "medium", "-crf", "27", "-movflags", "+faststart", "-an", str(clip),
        ])
        if res.returncode != 0:
            log(f"{name}: {res.stderr.strip()[:300]}", "✗")
            return 1
        make_thumbnail(clip, thumb, min(2.5, dur / 2))
        log(f"{clip.relative_to(ROOT).as_posix()} ({clip.stat().st_size / 1_048_576:.1f} MB)", "✓")

    still = out / "grading-sunset.jpg"
    if not still.exists() or args.force:
        res = run([
            "ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=black:s=1600x900:d=1",
            "-vf", f"format=rgb24,geq={SUNSET},noise=alls=5:allf=u,vignette=PI/6",
            "-frames:v", "1", "-q:v", "3", str(still),
        ])
        if res.returncode != 0:
            log(f"grading still: {res.stderr.strip()[:300]}", "✗")
            return 1
        log(f"{still.relative_to(ROOT).as_posix()}", "✓")

    log("Demo media ready. Replace it with your own work when you're ready.", "✓")
    return 0


def cmd_serve(args: argparse.Namespace) -> int:
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", args.port), handler) as httpd:
        url = f"http://127.0.0.1:{args.port}/"
        log(f"Serving portfolio at {url}  (Ctrl+C to stop)", "▶")
        if not args.no_open:
            webbrowser.open(url)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            log("Stopped.")
    return 0


# ---------------------------------------------------------------------- CLI
def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")  # so ✓/✗ print on Windows consoles

    p = argparse.ArgumentParser(description="Media pipeline for the video-editor portfolio.")
    sub = p.add_subparsers(dest="command", required=True)

    a = sub.add_parser("add", help="add a template or project from a video file")
    a.add_argument("kind", choices=["template", "project"])
    a.add_argument("video", help="path to the rendered video")
    a.add_argument("--title", required=True)
    a.add_argument("--category", required=True)
    a.add_argument("--id")
    a.add_argument("--description")
    a.add_argument("--software", help="comma separated, e.g. 'After Effects,Premiere Pro'")
    a.add_argument("--price", help="'Free' or '$19'")
    a.add_argument("--download", help="template download/buy link, or project full-video link")
    a.add_argument("--includes")
    a.add_argument("--tags", help="comma separated")
    a.add_argument("--featured", action="store_true")
    a.add_argument("--client")
    a.add_argument("--role")
    a.add_argument("--keep-source", action="store_true", help="also copy the full source video into media/ (large!)")
    a.set_defaults(func=cmd_add)

    b = sub.add_parser("build", help="generate media, validate data, write sitemap")
    b.add_argument("--base-url", help="e.g. https://username.github.io/portfolio/")
    b.set_defaults(func=cmd_build)

    v = sub.add_parser("validate", help="validate data/*.json")
    v.set_defaults(func=cmd_validate)

    d = sub.add_parser("demo", help="generate original placeholder clips into media/demo")
    d.add_argument("--duration", type=int, default=8)
    d.add_argument("--force", action="store_true", help="regenerate even if files exist")
    d.set_defaults(func=cmd_demo)

    s = sub.add_parser("serve", help="local preview server")
    s.add_argument("--port", type=int, default=8000)
    s.add_argument("--no-open", action="store_true")
    s.set_defaults(func=cmd_serve)

    args = p.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
