from __future__ import annotations

import json
import os
import stat
from pathlib import Path

from bs4 import BeautifulSoup
from fastapi.testclient import TestClient

from qiao_wechat import local_studio


def _write_exec_script(path: Path, body: str) -> Path:
    path.write_text("#!/usr/bin/env python3\n" + body, encoding="utf-8")
    path.chmod(path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    return path


def test_health_and_themes_catalog_returns_all_99_with_featured_first():
    client = TestClient(local_studio.app)
    health = client.get("/api/health")
    assert health.status_code == 200
    hdata = health.json()
    assert hdata["ok"] is True
    assert hdata["theme_count"] >= 99
    assert isinstance(hdata["tm_available"], bool)

    resp = client.get("/api/themes")
    assert resp.status_code == 200
    themes = resp.json()["themes"]
    assert len(themes) == hdata["theme_count"]
    assert len(themes) >= 99

    featured_ids = [t["id"] for t in themes[:6]]
    assert featured_ids == list(local_studio.FEATURED_THEME_IDS)
    assert all(t["featured"] is True for t in themes[:6])
    assert all(t["featured"] is False for t in themes[6:])

    by_id = {t["id"]: t for t in themes}
    assert by_id["xh_kami_pine"]["accent"] == "#1e5e42"
    assert by_id["xh_kami_pine"]["is_dark"] is False
    assert by_id["xh_night_read"]["is_dark"] is True

    for t in themes:
        assert t["id"]
        assert t["name"]
        assert t["category"]
        assert t["accent"].startswith("#")
        assert isinstance(t["is_dark"], bool)
        assert isinstance(t["featured"], bool)


def test_render_real_engine_avoids_duplicate_h1_and_switches_themes():
    client = TestClient(local_studio.app)

    # Body already begins with H1 -> must NOT produce two H1 tags.
    md_with_h1 = "# 唯一主标题\n\n第一段文字，验证中文与 English 统计。\n\n## 小节一\n\n第二段内容。"
    r1 = client.post(
        "/api/render",
        json={"title": "唯一主标题", "markdown": md_with_h1, "theme": "xh_kami_pine"},
    )
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["ok"] is True
    assert d1["theme"] == "xh_kami_pine"
    assert 'theme-xh_kami_pine' in d1["html"]
    assert d1["clipboard_html"]
    assert d1["word_count"] > 10
    assert d1["read_minutes"] >= 1
    assert len(BeautifulSoup(d1["html"], "html.parser").find_all("h1")) == 1

    # Body without H1 -> injects exactly one H1 from title.
    r2 = client.post(
        "/api/render",
        json={"title": "外部注入标题", "markdown": "没有一级标题的正文段落。", "theme": "xh_daimo"},
    )
    assert r2.status_code == 200
    d2 = r2.json()
    soup2 = BeautifulSoup(d2["html"], "html.parser")
    h1s = soup2.find_all("h1")
    assert len(h1s) == 1
    assert "外部注入标题" in h1s[0].get_text()
    assert d2["html"] != d1["html"]

    # Dark theme keeps body-first transparent root with light warm text for dark paper canvas.
    r_dark = client.post(
        "/api/render",
        json={"title": "夜读测试", "markdown": "夜读正文。", "theme": "xh_night_read"},
    )
    assert r_dark.status_code == 200
    dark_soup = BeautifulSoup(r_dark.json()["html"], "html.parser")
    assert "background:transparent" in dark_soup.find(id="wemd")["style"]
    assert "#E6D9C4" in dark_soup.find("p")["style"]

    # Unknown theme -> 400.
    r_bad = client.post("/api/render", json={"title": "t", "markdown": "body", "theme": "no_such_theme_xyz"})
    assert r_bad.status_code == 400

    # Empty document -> 200 empty without crashing clipboard export.
    r_empty = client.post("/api/render", json={"title": "", "markdown": "", "theme": "xh_kami_pine"})
    assert r_empty.status_code == 200
    assert r_empty.json()["word_count"] == 0
    assert r_empty.json()["html"] == ""

    # Local relative image degrades clipboard gracefully without 500.
    r_img = client.post(
        "/api/render",
        json={"title": "配图", "markdown": "![图](./local.png)\n\n说明。", "theme": "xh_sspai"},
    )
    assert r_img.status_code == 200
    assert r_img.json()["clipboard_warning"]
    assert r_img.json()["clipboard_html"]


def test_tm_cli_drafts_save_conflict_and_clips(tmp_path: Path, monkeypatch):
    log_file = tmp_path / "tm_calls.jsonl"
    fake_tm = _write_exec_script(
        tmp_path / "fake_tm",
        f"""
import json, sys
from pathlib import Path

args = sys.argv[1:]
stdin_text = sys.stdin.read() if not sys.stdin.isatty() else ""
with Path({str(log_file)!r}).open("a", encoding="utf-8") as fh:
    fh.write(json.dumps({{"args": args, "stdin": stdin_text}}, ensure_ascii=False) + "\\n")

if args == ["draft", "list"]:
    print(json.dumps({{"drafts": [{{"id": "d_alpha", "revision": 2, "title": "测试活稿", "time": 1700000000000, "clip_ids": ["c_1"]}}]}}))
elif args == ["draft", "show", "d_alpha"]:
    print(json.dumps({{
        "id": "d_alpha",
        "revision": 2,
        "title": "测试活稿",
        "body": "# 测试活稿\\n\\n十个字的正文内容。",
        "time": 1700000000000,
        "clip_ids": ["c_1"],
        "clips": [{{"id": "c_1", "title": "素材一", "body": "原话摘录"}}],
    }}))
elif args == ["draft", "show", "d_missing"]:
    print(json.dumps({{"error": "writing_draft_missing"}}), file=sys.stderr)
    sys.exit(2)
elif args[:2] == ["draft", "create"]:
    print(json.dumps({{"id": "d_new", "revision": 1, "title": "新建草稿", "body": stdin_text, "clip_ids": []}}))
elif args[:3] == ["draft", "update", "d_conflict"]:
    print(json.dumps({{"error": "writing_revision_conflict", "hint": "请重新读稿后再保存。"}}), file=sys.stderr)
    sys.exit(3)
elif args[:3] == ["draft", "update", "d_alpha"]:
    print(json.dumps({{"id": "d_alpha", "revision": 3, "title": "更新标题", "body": stdin_text, "clip_ids": []}}))
elif args == ["clip", "list"]:
    print(json.dumps({{"clips": [{{"id": "c_1", "title": "素材一", "body": "原话摘录"}}]}}))
else:
    print(json.dumps({{"error": "unexpected_args", "args": args}}), file=sys.stderr)
    sys.exit(2)
""",
    )
    monkeypatch.setenv("QIAO_STUDIO_TM_BIN", str(fake_tm))
    local_studio._DRAFT_STATS_CACHE.clear()
    client = TestClient(local_studio.create_app(static_dir=tmp_path))

    # Draft list + cached word_count enrichment
    r_list = client.get("/api/drafts")
    assert r_list.status_code == 200
    drafts = r_list.json()["drafts"]
    assert len(drafts) == 1
    assert drafts[0]["id"] == "d_alpha"
    assert drafts[0]["word_count"] > 0

    # Draft show
    r_show = client.get("/api/drafts/d_alpha")
    assert r_show.status_code == 200
    assert r_show.json()["clips"][0]["id"] == "c_1"

    # Draft missing -> 404
    assert client.get("/api/drafts/d_missing").status_code == 404

    # Save create (id=null)
    r_create = client.post(
        "/api/drafts/save",
        json={"id": None, "revision": None, "title": "新建草稿", "body": "第一版正文", "clip_ids": ["c_1"]},
    )
    assert r_create.status_code == 200
    assert r_create.json()["id"] == "d_new"

    # Save update with clear clips
    r_update = client.post(
        "/api/drafts/save",
        json={"id": "d_alpha", "revision": 2, "title": "更新标题", "body": "新正文", "clip_ids": []},
    )
    assert r_update.status_code == 200
    assert r_update.json()["revision"] == 3

    # Save update missing revision -> 400
    r_no_rev = client.post(
        "/api/drafts/save",
        json={"id": "d_alpha", "revision": None, "title": "无版本号", "body": "正文"},
    )
    assert r_no_rev.status_code == 400

    # Save update conflict -> HTTP 409 {"error": "revision_conflict"}
    r_conflict = client.post(
        "/api/drafts/save",
        json={"id": "d_conflict", "revision": 1, "title": "冲突稿", "body": "冲突正文"},
    )
    assert r_conflict.status_code == 409
    assert r_conflict.json()["error"] == "revision_conflict"

    # Clips list
    r_clips = client.get("/api/clips")
    assert r_clips.status_code == 200
    assert r_clips.json()["clips"][0]["id"] == "c_1"

    # Verify CLI arguments invoked
    calls = [json.loads(line) for line in log_file.read_text(encoding="utf-8").splitlines()]
    create_call = next(c for c in calls if c["args"][:2] == ["draft", "create"])
    assert "--title" in create_call["args"] and "--file" in create_call["args"] and "--clip" in create_call["args"]
    assert create_call["stdin"] == "第一版正文"

    update_call = next(c for c in calls if c["args"][:3] == ["draft", "update", "d_alpha"])
    assert "--revision" in update_call["args"] and "--clear-clips" in update_call["args"]
    assert update_call["stdin"] == "新正文"


def test_taste_ledger_readonly(tmp_path: Path, monkeypatch):
    ledger = tmp_path / "写作取舍与审美账本.md"
    original_text = "---\ntitle: 测试账本\n---\n\n# 审美账本\n\n1. 克制表达。\n"
    ledger.write_text(original_text, encoding="utf-8")
    monkeypatch.setenv("QIAO_STUDIO_TASTE_LEDGER", str(ledger))

    client = TestClient(local_studio.create_app(static_dir=tmp_path))
    resp = client.get("/api/taste-ledger")
    assert resp.status_code == 200
    data = resp.json()
    assert data["ok"] is True
    assert "克制表达" in data["markdown"]
    assert data["content"] == original_text
    assert "<h1>审美账本</h1>" in data["html"]
    assert ledger.read_text(encoding="utf-8") == original_text

    monkeypatch.setenv("QIAO_STUDIO_TASTE_LEDGER", str(tmp_path / "missing.md"))
    assert client.get("/api/taste-ledger").status_code == 404


def test_wechat_dry_run_push_confirmation_gate_and_pull_backup(tmp_path: Path, monkeypatch):
    push_log = tmp_path / "push_calls.jsonl"
    pull_log = tmp_path / "pull_calls.jsonl"

    fake_push = _write_exec_script(
        tmp_path / "fake_push",
        f"""
import json, sys
from pathlib import Path
args = sys.argv[1:]
with Path({str(push_log)!r}).open("a", encoding="utf-8") as fh:
    fh.write(json.dumps(args) + "\\n")
print(json.dumps({{"ok": True, "dry_run": "--dry-run" in args, "argv": args}}))
""",
    )
    fake_pull = _write_exec_script(
        tmp_path / "fake_pull",
        f"""
import json, sys
from pathlib import Path
args = sys.argv[1:]
with Path({str(pull_log)!r}).open("a", encoding="utf-8") as fh:
    fh.write(json.dumps(args) + "\\n")
print(json.dumps({{"ok": True, "count": 1, "argv": args}}))
""",
    )
    monkeypatch.setenv("QIAO_STUDIO_PUSH_BIN", str(fake_push))
    monkeypatch.setenv("QIAO_STUDIO_PULL_BIN", str(fake_pull))
    client = TestClient(local_studio.create_app(static_dir=tmp_path))

    # Dry-run
    r_dry = client.post("/api/wechat/dry-run", json={"draft_id": "d_demo", "theme": "xh_kami_pine"})
    assert r_dry.status_code == 200
    assert r_dry.json()["dry_run"] is True
    assert r_dry.json()["argv"] == ["--draft-id", "d_demo", "--template", "xh_kami_pine", "--dry-run"]

    # Push WITHOUT confirm=true -> blocked BEFORE subprocess runs
    r_block = client.post("/api/wechat/push", json={"draft_id": "d_demo", "theme": "xh_kami_pine", "confirm": False})
    assert r_block.status_code == 400
    assert r_block.json()["error"] == "confirmation_required"
    assert len(push_log.read_text(encoding="utf-8").splitlines()) == 1  # only dry-run ran

    # Push WITH confirm=true -> passes --account-id 1 (draft-only, never publish)
    r_push = client.post("/api/wechat/push", json={"draft_id": "d_demo", "theme": "xh_daimo", "confirm": True})
    assert r_push.status_code == 200
    assert r_push.json()["argv"] == ["--draft-id", "d_demo", "--template", "xh_daimo", "--account-id", "1"]

    # Pull backup default -> --latest
    r_pull_latest = client.post("/api/wechat/pull-backup", json={"media_id": None})
    assert r_pull_latest.status_code == 200
    assert r_pull_latest.json()["argv"] == ["--latest"]

    # Pull backup with specific media_id -> --media-id
    r_pull_id = client.post("/api/wechat/pull-backup", json={"media_id": "media_abc_123"})
    assert r_pull_id.status_code == 200
    assert r_pull_id.json()["argv"] == ["--media-id", "media_abc_123"]


def test_static_mount_and_strict_decoupling_invariants(tmp_path: Path):
    (tmp_path / "index.html").write_text("<!doctype html><title>Studio</title>", encoding="utf-8")
    client = TestClient(local_studio.create_app(static_dir=tmp_path))
    root = client.get("/")
    assert root.status_code == 200
    assert "<title>Studio</title>" in root.text

    source = Path(local_studio.__file__).read_text(encoding="utf-8")
    assert "history_core" not in source
    assert "sqlite3" not in source
    assert "AppSecret" not in source or "Never stores or reads WeChat AppSecret" in source
