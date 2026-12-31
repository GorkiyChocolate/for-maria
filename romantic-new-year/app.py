from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Any

from flask import Flask, jsonify, render_template, send_from_directory

BASE_DIR = Path(__file__).resolve().parent
DATA_FILE = BASE_DIR / "data" / "content.json"
PHOTOS_DIR = BASE_DIR / "static" / "images" / "photos"
AUDIO_FILE = BASE_DIR / "static" / "audio" / "music.mp3"

SUPPORTED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
EXTENSION_PRIORITY = {".jpg": 0, ".jpeg": 1, ".png": 2, ".webp": 3}


def load_content(data_file: Path = DATA_FILE) -> dict[str, Any]:
    with data_file.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def _numeric_sort_key(filepath: Path) -> tuple[int, int, int, str]:
    """
    Sort strictly by filename numeric value (never by mtime, ctime, or EXIF).
    Pure numeric stems (e.g. '01', '2', '08') sort first by integer value,
    followed by filenames containing numbers, then alphabetical fallback.
    """
    stem = filepath.stem.strip()
    ext_prio = EXTENSION_PRIORITY.get(filepath.suffix.lower(), 99)
    if stem.isdigit():
        return (0, int(stem), ext_prio, filepath.name.lower())
    match = re.search(r"(\d+)", stem)
    if match:
        return (1, int(match.group(1)), ext_prio, filepath.name.lower())
    return (2, 0, ext_prio, filepath.name.lower())


def discover_photos(
    photos_dir: Path = PHOTOS_DIR,
    total_slots: int = 8,
) -> list[dict[str, Any]]:
    """
    Discover user photos in static/images/photos/ supporting jpg, jpeg, png, webp
    (case-insensitive), sorted strictly by numeric filename.
    Pads up to `total_slots` (8) with placeholder descriptors when fewer photos exist.
    """
    valid_files: list[Path] = []
    if photos_dir.exists() and photos_dir.is_dir():
        for entry in photos_dir.iterdir():
            if not entry.is_file() or entry.name.startswith("."):
                continue
            if entry.suffix.lower() in SUPPORTED_IMAGE_EXTENSIONS:
                valid_files.append(entry)

    valid_files.sort(key=_numeric_sort_key)

    slots: list[dict[str, Any]] = []
    for idx in range(total_slots):
        slot_id = idx + 1
        if idx < len(valid_files):
            photo_path = valid_files[idx]
            try:
                version = photo_path.stat().st_mtime_ns
            except OSError:
                version = 1
            slots.append(
                {
                    "id": slot_id,
                    "isPlaceholder": False,
                    "filename": photo_path.name,
                    "url": f"/static/images/photos/{photo_path.name}?v={version}",
                }
            )
        else:
            slots.append(
                {
                    "id": slot_id,
                    "isPlaceholder": True,
                    "filename": None,
                    "url": None,
                }
            )
    return slots


def detect_audio(audio_file: Path = AUDIO_FILE) -> dict[str, Any]:
    if audio_file.exists() and audio_file.is_file():
        try:
            stat = audio_file.stat()
            if stat.st_size > 0:
                return {
                    "available": True,
                    "url": f"/static/audio/{audio_file.name}?v={stat.st_mtime_ns}",
                }
        except OSError:
            pass
    return {
        "available": False,
        "url": None,
    }


def create_app(test_config: dict[str, Any] | None = None) -> Flask:
    app = Flask(
        __name__,
        static_folder=str(BASE_DIR / "static"),
        template_folder=str(BASE_DIR / "templates"),
    )
    app.config.from_mapping(
        PHOTOS_DIR=PHOTOS_DIR,
        AUDIO_FILE=AUDIO_FILE,
        DATA_FILE=DATA_FILE,
        JSON_AS_ASCII=False,
    )
    if test_config:
        app.config.update(test_config)

    def build_state() -> dict[str, Any]:
        content = load_content(Path(app.config["DATA_FILE"]))
        total_photos = int(content.get("meta", {}).get("totalPhotos", 8))
        photos = discover_photos(Path(app.config["PHOTOS_DIR"]), total_slots=total_photos)
        audio_info = detect_audio(Path(app.config["AUDIO_FILE"]))
        return {
            "content": content,
            "photos": photos,
            "audio": {
                **content.get("audio", {}),
                **audio_info,
            },
        }

    @app.route("/")
    def index() -> str:
        state = build_state()
        # Escape '</' so inline <script type="application/json"> cannot break HTML parsing
        state_json = json.dumps(state, ensure_ascii=False).replace("</", "<\\/")
        return render_template(
            "index.html",
            page_title=state["content"]["meta"]["pageTitle"],
            initial_state_json=state_json,
        )

    @app.route("/api/state")
    def api_state():
        return jsonify(build_state())

    @app.route("/favicon.ico")
    def favicon():
        return send_from_directory(
            str(BASE_DIR / "static" / "images"),
            "favicon.svg",
            mimetype="image/svg+xml",
        )

    @app.after_request
    def add_security_and_cache_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        if response.mimetype == "text/html":
            response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
        return response

    return app


app = create_app()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    host = os.environ.get("HOST", "0.0.0.0")
    app.run(host=host, port=port, debug=False)
