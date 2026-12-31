from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import create_app, detect_audio, discover_photos, load_content


def test_content_json_completeness():
    content = load_content()
    assert content["meta"]["pageTitle"] == "Для Марии ♡"
    assert content["meta"]["boyfriendName"] == "Нурасыл"
    assert content["meta"]["girlfriendName"] == "Мария"
    assert content["meta"]["meetingDate"] == "2026-06-17"
    assert content["meta"]["timezone"] == "Asia/Almaty"
    assert content["meta"]["totalPhotos"] == 8

    assert content["intro"]["questionLine1"] == "Мария,"
    assert content["intro"]["questionLine2"] == "ты меня любишь?"
    assert content["intro"]["buttonLeft"] == "Да"
    assert content["intro"]["buttonRight"] == "Да"
    assert content["intro"]["hint"] == "Других вариантов нет :)"
    assert content["intro"]["acceptedText"] == "Я так и знал ❤️"

    assert content["secretStar"]["word"] == "одна."
    assert content["infinity"]["message"] == "Я люблю тебя и буду любить всегда"

    reasons = content["gifts"]["reasons"]["items"]
    assert len(reasons) == 10
    assert reasons[-1] == "И просто потому, что ты мой боссик ❤️"

    wishes = content["gifts"]["wishes2027"]["items"]
    assert len(wishes) == 6
    assert wishes[4] == "Вместе бухать."

    assert content["envelope"]["coverLabel"] == "Для моей Марии"
    assert "Твой Нурасыл ❤️" in content["envelope"]["signature"]


def test_discover_photos_empty_directory_returns_8_placeholders(tmp_path: Path):
    (tmp_path / ".gitkeep").write_text("", encoding="utf-8")
    photos = discover_photos(tmp_path, total_slots=8)
    assert len(photos) == 8
    assert all(p["isPlaceholder"] is True for p in photos)
    assert [p["id"] for p in photos] == [1, 2, 3, 4, 5, 6, 7, 8]


def test_discover_photos_numeric_sort_and_case_insensitive_extensions(tmp_path: Path):
    # Create files in reverse chronological / misleading mtime order and uppercase extensions
    files_to_create = [
        ("10.JPG", 100),
        ("02.PNG", 500),
        ("1.webp", 900),
        ("03.jpeg", 200),
        ("04.jpg", 50),
        ("notes.txt", 10),
        (".hidden.jpg", 10),
    ]
    for name, mtime in files_to_create:
        f = tmp_path / name
        f.write_bytes(b"fake-image-bytes")
        os.utime(f, (mtime, mtime))

    photos = discover_photos(tmp_path, total_slots=8)
    assert len(photos) == 8
    real = [p for p in photos if not p["isPlaceholder"]]
    placeholders = [p for p in photos if p["isPlaceholder"]]

    assert len(real) == 5
    assert len(placeholders) == 3
    # Sorted strictly by numeric filename: 1, 2, 3, 4, 10 (never by mtime or ASCII '10' < '2')
    assert [p["filename"] for p in real] == [
        "1.webp",
        "02.PNG",
        "03.jpeg",
        "04.jpg",
        "10.JPG",
    ]


def test_detect_audio_missing_and_present(tmp_path: Path):
    missing = tmp_path / "music.mp3"
    assert detect_audio(missing)["available"] is False

    # Empty file treated as unavailable
    missing.write_bytes(b"")
    assert detect_audio(missing)["available"] is False

    # Non-empty mp3 detected
    missing.write_bytes(b"ID3-audio-mock")
    detected = detect_audio(missing)
    assert detected["available"] is True
    assert detected["url"].startswith("/static/audio/music.mp3?v=")


def test_flask_routes_work_without_photos_or_audio(tmp_path: Path):
    photos_dir = tmp_path / "photos"
    photos_dir.mkdir()
    audio_file = tmp_path / "music.mp3"

    test_app = create_app(
        {
            "TESTING": True,
            "PHOTOS_DIR": photos_dir,
            "AUDIO_FILE": audio_file,
        }
    )

    with test_app.test_client() as client:
        res_index = client.get("/")
        assert res_index.status_code == 200
        html = res_index.data.decode("utf-8")
        assert "<title>Для Марии ♡</title>" in html
        assert 'id="initial-state"' in html
        assert 'id="snow-canvas"' in html

        res_fav = client.get("/favicon.ico")
        assert res_fav.status_code == 200
        assert "image/svg+xml" in res_fav.mimetype

        res_state = client.get("/api/state")
        assert res_state.status_code == 200
        payload = json.loads(res_state.data.decode("utf-8"))
        assert len(payload["photos"]) == 8
        assert all(p["isPlaceholder"] for p in payload["photos"])
        assert payload["audio"]["available"] is False

        # Add a real photo dynamically without restarting Flask
        (photos_dir / "01.JPG").write_bytes(b"jpeg-content")
        res_after = client.get("/api/state")
        payload_after = json.loads(res_after.data.decode("utf-8"))
        assert payload_after["photos"][0]["isPlaceholder"] is False
        assert payload_after["photos"][0]["filename"] == "01.JPG"


def test_static_builder_without_and_with_media(tmp_path: Path):
    repo_root = Path(__file__).resolve().parents[2]
    sys.path.insert(0, str(repo_root))
    import build

    # 1. Default build (without --include-media): excludes personal photos & audio
    out_safe = tmp_path / "docs_safe"
    res_safe = build.build_static_site(output_dir=out_safe, include_media=False)
    assert res_safe["photos"] == 0
    assert res_safe["audio"] == 0
    assert (out_safe / "index.html").is_file()
    assert (out_safe / ".nojekyll").is_file()
    html_safe = (out_safe / "index.html").read_text(encoding="utf-8")
    assert '"./static/' in html_safe
    assert '"/static/' not in html_safe

    # 2. Build with --include-media
    out_media = tmp_path / "docs_media"
    res_media = build.build_static_site(output_dir=out_media, include_media=True)
    assert (out_media / "index.html").is_file()
    assert (out_media / ".nojekyll").is_file()
    html_media = (out_media / "index.html").read_text(encoding="utf-8")
    assert '"/static/' not in html_media
    fonts_css = (out_media / "static" / "fonts" / "fonts.css").read_text(encoding="utf-8")
    assert "url('./" in fonts_css
    assert "/static/fonts/" not in fonts_css


