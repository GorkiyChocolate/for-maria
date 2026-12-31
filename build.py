#!/usr/bin/env python3
"""
Static site builder for GitHub Pages deployment (~/Projects/Nura/docs/).

Uses the Flask application's test_client() from romantic-new-year/app.py to render
docs/index.html, copies required static assets into docs/static/, converts all
root-absolute paths (/static/...) to relative paths (./static/..., ./font.woff2),
and creates docs/.nojekyll.

Usage:
    python3 build.py                  # Build without personal photos/music (uses SVG placeholders)
    python3 build.py --include-media  # Include personal photos (01..08) and music.mp3 in docs/
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys
import tempfile
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent
APP_DIR = REPO_ROOT / "romantic-new-year"
DEFAULT_OUTPUT_DIR = REPO_ROOT / "docs"

# Automatically re-exec inside romantic-new-year/.venv if system Python lacks Flask
try:
    import flask  # noqa: F401
except ImportError:
    venv_dir = APP_DIR / ".venv"
    venv_python = venv_dir / "bin" / "python"
    if venv_python.exists() and Path(sys.prefix).resolve() != venv_dir.resolve():
        os.execv(str(venv_python), [str(venv_python), str(Path(__file__).resolve()), *sys.argv[1:]])
    raise

if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

from app import SUPPORTED_IMAGE_EXTENSIONS, create_app  # noqa: E402


def _relativize_json_value(value: Any) -> Any:
    """Recursively convert '/static/...' and '/data/...' strings inside embedded JSON."""
    if isinstance(value, str):
        if value.startswith("/static/"):
            return "." + value
        if value.startswith("/data/"):
            return "." + value
        return value
    if isinstance(value, list):
        return [_relativize_json_value(item) for item in value]
    if isinstance(value, dict):
        return {k: _relativize_json_value(v) for k, v in value.items()}
    return value


def relativize_rendered_html(html: str) -> str:
    """
    Convert all root-absolute paths in Flask-rendered HTML to relative './static/...' paths,
    including <link>, <script>, <img> attributes and the embedded #initial-state JSON payload.
    """
    script_pattern = re.compile(
        r'(<script\s+id="initial-state"\s+type="application/json">)(.*?)(</script>)',
        re.DOTALL,
    )

    def _replace_initial_state(match: re.Match[str]) -> str:
        prefix, raw_json, suffix = match.groups()
        # Unescape '<\/' from app.py before parsing JSON, then re-escape safely
        parsed = json.loads(raw_json.replace(r"<\/", "</"))
        rel_data = _relativize_json_value(parsed)
        clean_json = json.dumps(rel_data, ensure_ascii=False).replace("</", r"<\/")
        return f"{prefix}{clean_json}{suffix}"

    html, count = script_pattern.subn(_replace_initial_state, html, count=1)
    if count != 1:
        raise RuntimeError("Could not locate <script id='initial-state'> in rendered HTML")

    # Convert href="/static/..." and src="/static/..."
    html = re.sub(r'((?:href|src)\s*=\s*["\'])/static/', r"\1./static/", html)
    html = re.sub(r'((?:href|src)\s*=\s*["\'])/favicon\.ico(["\'])', r"\1./static/images/favicon.svg\2", html)
    return html


def fix_fonts_css_paths(fonts_css_path: Path) -> None:
    """Ensure all font URLs inside docs/static/fonts/fonts.css are relative to fonts.css ('./...')."""
    if not fonts_css_path.is_file():
        return
    css = fonts_css_path.read_text(encoding="utf-8")
    css = re.sub(
        r"""url\(\s*(['"]?)(?:\./)?(?:/?static/fonts/)([^)'"]+)\1\s*\)""",
        r"url('./\2')",
        css,
    )
    fonts_css_path.write_text(css, encoding="utf-8")


def fix_stylesheet_and_js_paths(static_out_dir: Path) -> None:
    """Rewrite any accidental '/static/...' references inside copied CSS and JS assets."""
    css_dir = static_out_dir / "css"
    if css_dir.is_dir():
        for css_file in css_dir.glob("*.css"):
            text = css_file.read_text(encoding="utf-8")
            updated = re.sub(r"""url\(\s*(['"]?)/static/""", r"url(\1../", text)
            if updated != text:
                css_file.write_text(updated, encoding="utf-8")

    js_dir = static_out_dir / "js"
    if js_dir.is_dir():
        for js_file in js_dir.glob("*.js"):
            text = js_file.read_text(encoding="utf-8")
            updated = text.replace('"/static/', '"./static/').replace("'/static/", "'./static/")
            if updated != text:
                js_file.write_text(updated, encoding="utf-8")


def copy_static_assets(src_static: Path, dst_static: Path, include_media: bool) -> dict[str, int]:
    """Copy required static directories into docs/static/, honoring --include-media."""
    dst_static.mkdir(parents=True, exist_ok=True)

    for folder_name in ("css", "js", "fonts", "vendor"):
        shutil.copytree(src_static / folder_name, dst_static / folder_name)

    # Copy SVG illustrations
    src_images = src_static / "images"
    dst_images = dst_static / "images"
    dst_images.mkdir(parents=True, exist_ok=True)
    svg_count = 0
    for svg_file in sorted(src_images.glob("*.svg")):
        shutil.copy2(svg_file, dst_images / svg_file.name)
        svg_count += 1

    # Handle photos directory
    dst_photos = dst_images / "photos"
    dst_photos.mkdir(parents=True, exist_ok=True)
    (dst_photos / ".gitkeep").write_text("", encoding="utf-8")
    copied_photos = 0
    if include_media:
        src_photos = src_images / "photos"
        if src_photos.is_dir():
            for entry in sorted(src_photos.iterdir()):
                if (
                    entry.is_file()
                    and not entry.name.startswith(".")
                    and entry.suffix.lower() in SUPPORTED_IMAGE_EXTENSIONS
                ):
                    shutil.copy2(entry, dst_photos / entry.name)
                    copied_photos += 1

    # Handle audio directory
    dst_audio = dst_static / "audio"
    dst_audio.mkdir(parents=True, exist_ok=True)
    (dst_audio / ".gitkeep").write_text("", encoding="utf-8")
    copied_audio = 0
    if include_media:
        src_music = src_static / "audio" / "music.mp3"
        if src_music.is_file() and src_music.stat().st_size > 0:
            shutil.copy2(src_music, dst_audio / "music.mp3")
            copied_audio = 1

    fix_fonts_css_paths(dst_static / "fonts" / "fonts.css")
    fix_stylesheet_and_js_paths(dst_static)

    return {
        "svgs": svg_count,
        "photos": copied_photos,
        "audio": copied_audio,
    }


def verify_built_output(output_dir: Path) -> None:
    """Assert zero root-absolute '/static/' or '/data/' references and zero Jinja leftovers."""
    index_html = output_dir / "index.html"
    assert index_html.is_file(), "docs/index.html was not created"
    assert (output_dir / ".nojekyll").is_file(), "docs/.nojekyll was not created"

    html_text = index_html.read_text(encoding="utf-8")
    assert "url_for" not in html_text, "Unrendered url_for found in docs/index.html"
    assert "{{" not in html_text and "{%" not in html_text, "Unrendered Jinja syntax in docs/index.html"

    files_to_check = [
        index_html,
        output_dir / "static" / "fonts" / "fonts.css",
        *(output_dir / "static" / "css").glob("*.css"),
        *(output_dir / "static" / "js").glob("*.js"),
    ]
    forbidden = [
        re.compile(r"""(?:href|src)\s*=\s*["']/(?!/)"""),
        re.compile(r"""url\(\s*["']?/(?!/)"""),
        re.compile(r"""["']/static/"""),
        re.compile(r"""["']/data/"""),
    ]
    for fpath in files_to_check:
        content = fpath.read_text(encoding="utf-8")
        for pat in forbidden:
            m = pat.search(content)
            if m:
                raise RuntimeError(f"Root-absolute path {m.group(0)!r} remained in {fpath}")


def build_static_site(
    output_dir: Path = DEFAULT_OUTPUT_DIR,
    include_media: bool = False,
) -> dict[str, Any]:
    """Render Flask app via test_client() and assemble static GitHub Pages bundle in output_dir."""
    with tempfile.TemporaryDirectory() as empty_tmp:
        empty_path = Path(empty_tmp)
        empty_photos = empty_path / "photos"
        empty_photos.mkdir()
        missing_audio = empty_path / "music.mp3"

        flask_cfg: dict[str, Any] = {"TESTING": True}
        if not include_media:
            flask_cfg["PHOTOS_DIR"] = empty_photos
            flask_cfg["AUDIO_FILE"] = missing_audio

        flask_app = create_app(flask_cfg)
        with flask_app.test_client() as client:
            response = client.get("/")
            if response.status_code != 200:
                raise RuntimeError(f"Flask test_client GET / failed with HTTP {response.status_code}")
            rendered_html = response.data.decode("utf-8")

    static_html = relativize_rendered_html(rendered_html)

    if output_dir.exists():
        shutil.rmtree(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    (output_dir / "index.html").write_text(static_html, encoding="utf-8")
    (output_dir / ".nojekyll").write_text("", encoding="utf-8")

    counts = copy_static_assets(APP_DIR / "static", output_dir / "static", include_media=include_media)
    verify_built_output(output_dir)

    return {
        "output_dir": str(output_dir),
        "include_media": include_media,
        **counts,
    }


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Build static GitHub Pages bundle into ./docs using Flask test_client."
    )
    parser.add_argument(
        "--include-media",
        action="store_true",
        help="Include personal photos (static/images/photos/) and audio (static/audio/music.mp3) in docs/.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="Target output directory (defaults to ~/Projects/Nura/docs).",
    )
    args = parser.parse_args()

    summary = build_static_site(output_dir=args.output.resolve(), include_media=args.include_media)
    mode_label = "WITH personal media (--include-media)" if summary["include_media"] else "WITHOUT personal media (placeholders only)"
    print(f"[BUILD OK] Output: {summary['output_dir']}")
    print(f"           Mode:   {mode_label}")
    print(f"           SVGs:   {summary['svgs']} | Photos: {summary['photos']} | Audio: {summary['audio']}")


if __name__ == "__main__":
    main()
