"""Standalone local WeChat Studio backend for qiao-wechat (127.0.0.1:8790).

Design invariants:
- Strictly decoupled from TraceMesh internals: never imports TraceMesh Python
  modules or reads TraceMesh SQLite directly; interacts solely via `tm` CLI.
- Never stores or reads WeChat AppSecret, access tokens, `.env`, or gateway DB.
  All WeChat draft-box operations delegate to local CLI bridges (`wechat-push-draft`
  and `wechat-pull-backup`) which route through the configured remote gateway.
- Renders real HTML + WeChat clipboard inline-styled HTML via `WeChatMarkdownRenderer`
  and `prepare_clipboard_export` across all local CSS themes (~99 themes).
"""
from __future__ import annotations

import json
import math
import os
import re
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from typing import Any

import markdown as md_lib
import tinycss2
from bs4 import BeautifulSoup
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .services.clipboard_export import prepare_clipboard_export
from .services.renderer import WeChatMarkdownRenderer, refresh_theme_cache
from .services.theme_manager import THEME_DIR, ThemeInfo, ThemeManager

PACKAGE_DIR = Path(__file__).resolve().parent
STUDIO_STATIC_DIR = PACKAGE_DIR / "static" / "studio"

def _resolve_default_bin(name: str) -> str:
    found = shutil.which(name)
    if found:
        return found
    candidate = Path.home() / ".local" / "bin" / name
    return str(candidate) if candidate.exists() else name


DEFAULT_TM_BIN = "tm"
DEFAULT_PUSH_BIN = "wechat-push-draft"
DEFAULT_PULL_BIN = "wechat-pull-backup"
DEFAULT_TASTE_LEDGER: Path | None = None

# Six featured high-frequency themes shown in the top ribbon in priority order.
FEATURED_THEME_IDS: tuple[str, ...] = (
    "xh_kami_pine",
    "xh_daimo",
    "xh_bytedance",
    "xh_magazine_serif",
    "xh_sspai",
    "xh_night_read",
)

# Concise curated labels for the 6 featured themes + Chinese fallbacks for legacy English names.
THEME_NAME_OVERRIDES: dict[str, str] = {
    "xh_kami_pine": "松绿纸感",
    "xh_daimo": "黛墨",
    "xh_bytedance": "字节极简",
    "xh_magazine_serif": "杂志衬线",
    "xh_sspai": "少数派",
    "xh_night_read": "夜读",
    "academic_paper": "学术论文 · 基线",
    "bauhaus": "包豪斯 · 基线",
    "default": "暖调社论 · 默认",
    "grace": "柔雅社论",
    "knowledge_base": "知识库笔记",
    "modern": "现代暖白",
    "morandi_forest": "莫兰迪森林",
    "receipt": "复古小票",
    "simple": "简绿长文",
    "wechat_baseline": "微信基线",
    "wemd_clean": "WeMD 清爽",
}

FEATURED_ACCENT_OVERRIDES: dict[str, str] = {
    "xh_kami_pine": "#1e5e42",
    "xh_daimo": "#b5512f",
    "xh_bytedance": "#b45309",
    "xh_magazine_serif": "#d11a2a",
    "xh_sspai": "#c81e1e",
    "xh_night_read": "#e08b6a",
    "xh_claude_scroll": "#b45030",
    "xh_kami_ink": "#1e3a5f",
    "xh_notion_doc": "#eb5757",
}

DARK_THEME_IDS: frozenset[str] = frozenset({
    "xh_night_read",
    "xh_dark_ocean",
    "xh_terminal_matrix",
    "xh_cyber_neon",
    "xh_vaporwave",
    "xh_blueprint",
    "xh_cosmic_gold",
    "xh_industrial",
})

DARK_THEME_BG: dict[str, str] = {
    "xh_night_read": "#1C1815",
    "xh_dark_ocean": "#0F172A",
    "xh_cosmic_gold": "#0B0118",
    "xh_cyber_neon": "#0D0F18",
    "xh_industrial": "#1F1F1F",
    "xh_terminal_matrix": "#0A0A0A",
    "xh_vaporwave": "#1A0D2E",
    "xh_blueprint": "#0B3D66",
}

CATEGORY_ORDER: dict[str, int] = {
    "人文书卷": 0,
    "杂志社论": 1,
    "科技极客": 2,
    "清爽简约": 3,
    "暗色夜读": 4,
    "英雄长文": 5,
    "创意风格": 6,
}

_CATEGORY_EXACT: dict[str, str] = {
    # 人文书卷
    "xh_kami_pine": "人文书卷",
    "xh_kami_ink": "人文书卷",
    "xh_kami_clay": "人文书卷",
    "xh_claude_scroll": "人文书卷",
    "xh_rice_paper_ink": "人文书卷",
    "xh_chinese": "人文书卷",
    "xh_kaiti_journal": "人文书卷",
    "xh_coffee_house": "人文书卷",
    "xh_ink": "人文书卷",
    "xh_ink_brush": "人文书卷",
    "xh_washi_red": "人文书卷",
    "xh_typewriter": "人文书卷",
    "xh_solarized_mint": "人文书卷",
    "xh_zen_minimal": "人文书卷",
    "morandi_forest": "人文书卷",
    "grace": "人文书卷",
    # 杂志社论
    "xh_daimo": "杂志社论",
    "xh_magazine_serif": "杂志社论",
    "xh_magazine": "杂志社论",
    "xh_sspai": "杂志社论",
    "xh_newspaper": "杂志社论",
    "xh_broadsheet": "杂志社论",
    "xh_interview": "杂志社论",
    "xh_elegant_classic": "杂志社论",
    "xh_elegant_blue": "杂志社论",
    "xh_elegant_green": "杂志社论",
    "xh_elegant_navy": "杂志社论",
    "xh_focus_blue": "杂志社论",
    "xh_focus_gold": "杂志社论",
    "xh_focus_red": "杂志社论",
    "default": "杂志社论",
    "modern": "杂志社论",
    # 科技极客
    "xh_bytedance": "科技极客",
    "xh_github": "科技极客",
    "xh_notion_doc": "科技极客",
    "xh_swiss_grid": "科技极客",
    "xh_data_report": "科技极客",
    "xh_apple_gradient": "科技极客",
    "xh_academic_paper": "科技极客",
    "academic_paper": "科技极客",
    "blue_gold_editorial": "科技极客",
    "wemd_card": "科技极客",
    "knowledge_base": "科技极客",
    # 清爽简约
    "wechat_baseline": "清爽简约",
    "wechat_standard_v2": "清爽简约",
    "wemd_clean": "清爽简约",
    "simple": "清爽简约",
    "xh_wechat_native": "清爽简约",
    "xh_nordic_cool": "清爽简约",
    "xh_mint_fresh": "清爽简约",
    "xh_fresh_card": "清爽简约",
    "xh_ocean_card": "清爽简约",
    "xh_warm_card": "清爽简约",
    "xh_minimal_blue": "清爽简约",
    "xh_minimal_gold": "清爽简约",
    "xh_minimal_gray": "清爽简约",
    "xh_minimal_navy": "清爽简约",
    "xh_minimal_red": "清爽简约",
    "xh_bold_blue": "清爽简约",
    "xh_bold_green": "清爽简约",
    "xh_bold_navy": "清爽简约",
    "xh_numbered_blue": "清爽简约",
    "xh_timeline_green": "清爽简约",
    "xh_band_orange": "清爽简约",
    "xh_quote_lavender": "清爽简约",
    # 创意风格
    "bauhaus": "创意风格",
    "receipt": "创意风格",
    "xh_bauhaus": "创意风格",
    "xh_baroque_gold": "创意风格",
    "xh_brutalism_raw": "创意风格",
    "xh_memphis": "创意风格",
    "xh_glass_light": "创意风格",
    "xh_lavender_dream": "创意风格",
    "xh_pastel_dream": "创意风格",
    "xh_sticky_note": "创意风格",
    "xh_storybook": "创意风格",
    "xh_sunset_amber": "创意风格",
    "xh_terracotta": "创意风格",
    "xh_midnight": "创意风格",
    "xh_sports": "创意风格",
}

_HEX_RE = re.compile(r"#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b")
_SAFE_ID_RE = re.compile(r"^[A-Za-z0-9_.:-]{1,128}$")
_CJK_RE = re.compile(r"[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]")
_WORD_RE = re.compile(r"[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*")
_FRONTMATTER_RE = re.compile(r"(?s)\A---\s*\n.*?\n(?:---|\.\.\.)\s*(?:\n|$)")

# Immutable (draft_id, revision) -> {"word_count": int, "char_count": int} cache.
_DRAFT_STATS_CACHE: dict[tuple[str, int], dict[str, int]] = {}


def get_tm_bin() -> str:
    return os.environ.get("QIAO_STUDIO_TM_BIN") or _resolve_default_bin(DEFAULT_TM_BIN)


def get_push_bin() -> str:
    return os.environ.get("QIAO_STUDIO_PUSH_BIN") or _resolve_default_bin(DEFAULT_PUSH_BIN)


def get_pull_bin() -> str:
    return os.environ.get("QIAO_STUDIO_PULL_BIN") or _resolve_default_bin(DEFAULT_PULL_BIN)


def get_taste_ledger_path() -> Path | None:
    raw = os.environ.get("QIAO_STUDIO_TASTE_LEDGER")
    if raw:
        return Path(raw).expanduser()
    return DEFAULT_TASTE_LEDGER


def _bin_available(bin_path: str) -> bool:
    p = Path(bin_path)
    if p.is_absolute():
        return p.exists() and os.access(p, os.X_OK)
    return shutil.which(bin_path) is not None


def _norm_hex(color: str) -> str:
    color = color.lower()
    if len(color) == 4:
        return "#" + "".join(ch * 2 for ch in color[1:])
    return color


def _hex_luma(color: str) -> float:
    hx = _norm_hex(color)
    r, g, b = int(hx[1:3], 16), int(hx[3:5], 16), int(hx[5:7], 16)
    return 0.299 * r + 0.587 * g + 0.114 * b


def _hex_saturation(color: str) -> float:
    hx = _norm_hex(color)
    r, g, b = int(hx[1:3], 16) / 255.0, int(hx[3:5], 16) / 255.0, int(hx[5:7], 16) / 255.0
    mx, mn = max(r, g, b), min(r, g, b)
    return 0.0 if mx == 0 else (mx - mn) / mx


def _classify_theme(theme_id: str, is_dark: bool, tags: list[str]) -> str:
    if theme_id in _CATEGORY_EXACT:
        return _CATEGORY_EXACT[theme_id]
    if is_dark or theme_id in DARK_THEME_IDS:
        return "暗色夜读"
    if theme_id.startswith("xh_hero_"):
        return "英雄长文"
    lower_tags = {t.lower() for t in tags}
    if lower_tags & {"editorial", "serif"}:
        return "杂志社论"
    if lower_tags & {"code", "github", "academic"}:
        return "科技极客"
    return "创意风格"


@lru_cache(maxsize=256)
def _inspect_theme_css(css_path_str: str, mtime_ns: int) -> tuple[str, bool]:
    """Extract (accent_hex, is_dark) deterministically from a CSS stylesheet."""
    del mtime_ns  # Used strictly as cache key.
    path = Path(css_path_str)
    theme_id = path.stem
    css = path.read_text(encoding="utf-8")

    rules: dict[str, dict[str, str]] = {}
    sheet = tinycss2.parse_stylesheet(css, skip_comments=True, skip_whitespace=True)
    for node in sheet:
        if node.type != "qualified-rule":
            continue
        sel = tinycss2.serialize(node.prelude).strip()
        decls: dict[str, str] = {}
        for item in tinycss2.parse_declaration_list(
            node.content, skip_comments=True, skip_whitespace=True
        ):
            if item.type == "declaration":
                decls[item.lower_name] = tinycss2.serialize(item.value).strip()
        for part in sel.split(","):
            key = " ".join(part.strip().split())
            rules.setdefault(key, {}).update(decls)

    is_dark = theme_id in DARK_THEME_IDS or "Legibility fix on WeChat white canvas" in css
    if not is_dark:
        wemd_bg = rules.get("#wemd", {}).get("background-color") or rules.get("#wemd", {}).get("background", "")
        bg_hexes = [_norm_hex(x) for x in _HEX_RE.findall(wemd_bg)]
        if bg_hexes and _hex_luma(bg_hexes[0]) < 95:
            is_dark = True

    if theme_id in FEATURED_ACCENT_OVERRIDES:
        return FEATURED_ACCENT_OVERRIDES[theme_id], is_dark

    neutrals = {
        "#ffffff", "#000000", "#fefefe", "#fafafa", "#f8f8f8", "#f5f5f5",
        "#f3f4f6", "#e5e7eb", "#e4e4e7", "#d8e4dc", "#e6e0d6",
    }
    candidates: list[str] = []
    for selector, props in (
        ("#wemd h2 .prefix", ("background", "background-color")),
        ("#wemd .editorial-lead", ("border-left", "border-left-color")),
        ("#wemd h2", ("border-left", "border-left-color", "background-color", "background", "color", "border-bottom")),
        ("#wemd h3", ("color", "border-left", "background-color")),
        ("#wemd strong", ("color",)),
        ("#wemd blockquote", ("border-left", "border-left-color")),
        ("#wemd a", ("color",)),
        ("#wemd h1", ("color", "border-bottom", "background-color")),
    ):
        decl_map = rules.get(selector, {})
        for prop in props:
            val = decl_map.get(prop, "")
            for hx in _HEX_RE.findall(val):
                nh = _norm_hex(hx)
                if nh not in neutrals:
                    candidates.append(nh)

    for cand in candidates:
        if _hex_saturation(cand) >= 0.18 and (is_dark or _hex_luma(cand) < 215):
            return cand, is_dark
    for cand in candidates:
        if is_dark or _hex_luma(cand) < 200:
            return cand, is_dark
    return "#1e5e42", is_dark


def list_studio_themes(theme_dir: Path = THEME_DIR) -> list[dict[str, Any]]:
    manager = ThemeManager(theme_dir=theme_dir, metadata_path=theme_dir / "metadata.json")
    infos: list[ThemeInfo] = manager.list_themes()
    featured_rank = {tid: idx for idx, tid in enumerate(FEATURED_THEME_IDS)}

    entries: list[dict[str, Any]] = []
    for info in infos:
        css_path = Path(info.css_path)
        accent, is_dark = _inspect_theme_css(str(css_path), css_path.stat().st_mtime_ns)
        meta = info.metadata
        tags = list(meta.tags or [])
        is_featured = info.name in featured_rank
        category = _classify_theme(info.name, is_dark, tags)
        display_name = THEME_NAME_OVERRIDES.get(info.name, meta.display_name)
        entries.append(
            {
                "id": info.name,
                "name": display_name,
                "full_name": meta.display_name,
                "category": category,
                "description": meta.description,
                "accent": accent,
                "is_dark": is_dark,
                "featured": is_featured,
                "bg": DARK_THEME_BG.get(info.name),
                "tags": tags,
                "source": meta.source,
            }
        )

    entries.sort(
        key=lambda item: (
            0 if item["featured"] else 1,
            featured_rank.get(item["id"], 999),
            CATEGORY_ORDER.get(item["category"], 99),
            item["id"],
        )
    )
    return entries


def count_words(text: str) -> int:
    """Count Chinese characters plus Latin/numeric word tokens."""
    if not text:
        return 0
    cjk = len(_CJK_RE.findall(text))
    latin_words = len(_WORD_RE.findall(text))
    return cjk + latin_words


def estimate_read_minutes(word_count: int) -> int:
    if word_count <= 0:
        return 0
    return max(1, math.ceil(word_count / 400))


def _plain_text_from_html(rendered_html: str) -> str:
    soup = BeautifulSoup(rendered_html, "html.parser")
    for tag in soup.find_all(["style", "script"]):
        tag.decompose()
    return soup.get_text(" ", strip=True)


def _markdown_starts_with_h1(markdown_text: str) -> bool:
    stripped = _FRONTMATTER_RE.sub("", markdown_text or "", count=1)
    for line in stripped.splitlines():
        if line.strip():
            return bool(re.match(r"^#\s+\S", line.strip()))
    return False


def render_article(title: str, markdown_text: str, theme: str) -> dict[str, Any]:
    available = set(WeChatMarkdownRenderer.available_themes())
    if theme not in available:
        refresh_theme_cache()
        available = set(WeChatMarkdownRenderer.available_themes())
    if theme not in available:
        raise HTTPException(status_code=400, detail=f"Unknown theme: {theme}")

    clean_title = (title or "").strip()
    body_md = markdown_text or ""

    if not clean_title and not body_md.strip():
        return {
            "ok": True,
            "theme": theme,
            "html": "",
            "clipboard_html": "",
            "word_count": 0,
            "read_minutes": 0,
            "clipboard_warning": None,
        }

    # Avoid duplicate H1 when the Markdown body already begins with an H1 heading.
    effective_title: str | None = None if _markdown_starts_with_h1(body_md) else (clean_title or None)
    renderer = WeChatMarkdownRenderer(
        theme_name=theme,
        external_links_as_footnotes=False,
        include_toc=False,
    )
    rendered_html = renderer.render(body_md, title=effective_title)

    clipboard_warning: str | None = None
    try:
        clip = prepare_clipboard_export(rendered_html)
        clipboard_html = clip["html"]
    except ValueError as exc:
        clipboard_warning = str(exc)
        clipboard_html = rendered_html

    plain = _plain_text_from_html(rendered_html)
    word_count = count_words(plain)
    return {
        "ok": True,
        "theme": theme,
        "html": rendered_html,
        "clipboard_html": clipboard_html,
        "word_count": word_count,
        "read_minutes": estimate_read_minutes(word_count),
        "clipboard_warning": clipboard_warning,
    }


def _validate_safe_id(value: str, label: str) -> str:
    cleaned = (value or "").strip()
    if not cleaned or cleaned.startswith("-") or not _SAFE_ID_RE.fullmatch(cleaned):
        raise HTTPException(status_code=400, detail=f"Invalid {label}: {value!r}")
    return cleaned


def _parse_json_output(raw: str) -> dict[str, Any] | None:
    text = (raw or "").strip()
    if not text:
        return None
    try:
        parsed = json.loads(text)
        return parsed if isinstance(parsed, dict) else {"data": parsed}
    except json.JSONDecodeError:
        pass
    # Fallback: scan lines from bottom for a JSON object (some scripts print logs before JSON).
    lines = text.splitlines()
    for idx in range(len(lines) - 1, -1, -1):
        candidate = "\n".join(lines[idx:]).strip()
        if candidate.startswith("{"):
            try:
                parsed = json.loads(candidate)
                if isinstance(parsed, dict):
                    return parsed
            except json.JSONDecodeError:
                continue
    return None


def _run_subprocess(
    cmd: list[str],
    *,
    stdin_text: str | None = None,
    timeout: int = 30,
) -> subprocess.CompletedProcess[str]:
    try:
        return subprocess.run(
            cmd,
            input=stdin_text,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=f"CLI tool not found: {cmd[0]}") from exc
    except subprocess.TimeoutExpired as exc:
        raise HTTPException(status_code=504, detail=f"CLI command timed out after {timeout}s: {cmd[0]}") from exc


def _run_tm(args: list[str], *, stdin_text: str | None = None, timeout: int = 30) -> tuple[int, dict[str, Any] | None, str, str]:
    tm_bin = get_tm_bin()
    proc = _run_subprocess([tm_bin, *args], stdin_text=stdin_text, timeout=timeout)
    payload = _parse_json_output(proc.stdout)
    if payload is None and proc.stderr.strip():
        payload = _parse_json_output(proc.stderr)
    return proc.returncode, payload, proc.stdout, proc.stderr


def _fetch_draft_stats(draft_id: str, revision: int) -> dict[str, int] | None:
    key = (draft_id, revision)
    if key in _DRAFT_STATS_CACHE:
        return _DRAFT_STATS_CACHE[key]
    rc, payload, _, _ = _run_tm(["draft", "show", draft_id], timeout=15)
    if rc != 0 or not isinstance(payload, dict):
        return None
    body = str(payload.get("body") or "")
    stats = {
        "word_count": count_words(body),
        "char_count": len(body.strip()),
    }
    _DRAFT_STATS_CACHE[key] = stats
    return stats


# ---------------------------------------------------------------------------
# Request Schemas
# ---------------------------------------------------------------------------

class RenderBody(BaseModel):
    title: str = ""
    markdown: str = ""
    theme: str = "xh_kami_pine"


class DraftSaveBody(BaseModel):
    id: str | None = None
    revision: int | None = None
    title: str = ""
    body: str = ""
    clip_ids: list[str] | None = None


class WeChatDryRunBody(BaseModel):
    draft_id: str = Field(..., min_length=1)
    theme: str = "xh_kami_pine"


class WeChatPushBody(BaseModel):
    draft_id: str = Field(..., min_length=1)
    theme: str = "xh_kami_pine"
    confirm: bool = False


class WeChatPullBackupBody(BaseModel):
    media_id: str | None = None


# ---------------------------------------------------------------------------
# FastAPI Application
# ---------------------------------------------------------------------------

def create_app(static_dir: Path | None = None) -> FastAPI:
    studio_app = FastAPI(title="Qiao WeChat Local Studio", version="0.3.0")
    studio_app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://127.0.0.1:8787",
            "http://localhost:8787",
            "http://127.0.0.1:8790",
            "http://localhost:8790",
        ],
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    @studio_app.get("/api/health")
    def api_health() -> dict[str, Any]:
        themes = list_studio_themes()
        return {
            "ok": True,
            "theme_count": len(themes),
            "tm_available": _bin_available(get_tm_bin()),
            "wechat_push_available": _bin_available(get_push_bin()),
            "wechat_pull_available": _bin_available(get_pull_bin()),
        }

    @studio_app.get("/api/themes")
    def api_themes() -> dict[str, Any]:
        return {"themes": list_studio_themes()}

    @studio_app.post("/api/render")
    def api_render(payload: RenderBody) -> dict[str, Any]:
        return render_article(payload.title, payload.markdown, payload.theme)

    @studio_app.get("/api/drafts")
    def api_drafts() -> dict[str, Any]:
        rc, payload, stdout, stderr = _run_tm(["draft", "list"])
        if rc != 0 or not isinstance(payload, dict):
            raise HTTPException(
                status_code=502,
                detail=f"tm draft list failed (rc={rc}): {(stderr or stdout).strip()}",
            )
        drafts = list(payload.get("drafts") or [])
        # Enrich word_count/char_count via cached `tm draft show` for compact lists.
        if drafts and len(drafts) <= 25:
            to_fetch = [
                (d["id"], int(d["revision"]))
                for d in drafts
                if isinstance(d.get("id"), str) and isinstance(d.get("revision"), int)
            ]
            uncached = [pair for pair in to_fetch if pair not in _DRAFT_STATS_CACHE]
            if uncached:
                with ThreadPoolExecutor(max_workers=4) as pool:
                    list(pool.map(lambda pair: _fetch_draft_stats(pair[0], pair[1]), uncached))
            for d in drafts:
                did = d.get("id")
                rev = d.get("revision")
                if isinstance(did, str) and isinstance(rev, int):
                    cached = _DRAFT_STATS_CACHE.get((did, rev))
                    if cached:
                        d.setdefault("word_count", cached["word_count"])
                        d.setdefault("char_count", cached["char_count"])
        return {"drafts": drafts}

    @studio_app.get("/api/drafts/{draft_id}")
    def api_draft_show(draft_id: str) -> dict[str, Any]:
        safe_id = _validate_safe_id(draft_id, "draft_id")
        rc, payload, stdout, stderr = _run_tm(["draft", "show", safe_id])
        if rc != 0 or not isinstance(payload, dict):
            err_code = payload.get("error") if isinstance(payload, dict) else ""
            status = 404 if err_code in {"writing_draft_missing", "writing_not_found"} or rc == 2 else 502
            raise HTTPException(
                status_code=status,
                detail=err_code or (stderr or stdout).strip() or f"Draft not found: {safe_id}",
            )
        body = str(payload.get("body") or "")
        rev = payload.get("revision")
        wc = count_words(body)
        if isinstance(rev, int):
            _DRAFT_STATS_CACHE[(safe_id, rev)] = {"word_count": wc, "char_count": len(body.strip())}
        payload.setdefault("clips", [])
        payload.setdefault("clip_ids", [])
        payload["word_count"] = wc
        return payload

    @studio_app.post("/api/drafts/save")
    def api_draft_save(payload: DraftSaveBody) -> Any:
        draft_id = (payload.id or "").strip() or None
        clip_ids: list[str] | None = None
        if payload.clip_ids is not None:
            clip_ids = [_validate_safe_id(cid, "clip_id") for cid in payload.clip_ids]

        if draft_id is not None:
            safe_id = _validate_safe_id(draft_id, "draft_id")
            if payload.revision is None:
                return JSONResponse(
                    status_code=400,
                    content={"error": "revision_required", "detail": "revision is required when updating a draft"},
                )
            cmd = [
                "draft",
                "update",
                safe_id,
                "--revision",
                str(payload.revision),
                "--title",
                payload.title,
                "--file",
                "-",
            ]
            if clip_ids is not None:
                if len(clip_ids) == 0:
                    cmd.append("--clear-clips")
                else:
                    for cid in clip_ids:
                        cmd.extend(["--clip", cid])
        else:
            cmd = ["draft", "create", "--title", payload.title, "--file", "-"]
            if clip_ids:
                for cid in clip_ids:
                    cmd.extend(["--clip", cid])

        rc, result, stdout, stderr = _run_tm(cmd, stdin_text=payload.body)
        err_code = result.get("error") if isinstance(result, dict) else ""
        if rc == 3 or err_code == "writing_revision_conflict" or "revision_conflict" in (stderr or ""):
            hint = (result or {}).get("hint") if isinstance(result, dict) else None
            msg = hint or "草稿已在别处更新，请重新载入最新版本后再保存。"
            return JSONResponse(
                status_code=409,
                content={
                    "error": "revision_conflict",
                    "detail": msg,
                    "message": msg,
                },
            )
        if rc != 0 or not isinstance(result, dict):
            return JSONResponse(
                status_code=400 if rc == 2 else 502,
                content={
                    "error": err_code or "draft_save_failed",
                    "detail": (stderr or stdout).strip() or "Failed to save draft via tm",
                },
            )
        saved_id = result.get("id")
        saved_rev = result.get("revision")
        saved_body = str(result.get("body") or payload.body)
        if isinstance(saved_id, str) and isinstance(saved_rev, int):
            _DRAFT_STATS_CACHE[(saved_id, saved_rev)] = {
                "word_count": count_words(saved_body),
                "char_count": len(saved_body.strip()),
            }
        return result

    @studio_app.get("/api/clips")
    def api_clips() -> dict[str, Any]:
        rc, payload, stdout, stderr = _run_tm(["clip", "list"])
        if rc != 0 or not isinstance(payload, dict):
            raise HTTPException(
                status_code=502,
                detail=f"tm clip list failed (rc={rc}): {(stderr or stdout).strip()}",
            )
        return {"clips": list(payload.get("clips") or [])}

    @studio_app.get("/api/taste-ledger")
    def api_taste_ledger() -> dict[str, Any]:
        path = get_taste_ledger_path()
        if path is None:
            raise HTTPException(
                status_code=404,
                detail="Taste ledger not configured (set QIAO_STUDIO_TASTE_LEDGER)",
            )
        if not path.is_file():
            raise HTTPException(status_code=404, detail=f"Taste ledger not found: {path}")
        raw_md = path.read_text(encoding="utf-8")
        stat = path.stat()
        updated_at = datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat()
        body_no_fm = _FRONTMATTER_RE.sub("", raw_md, count=1)
        rendered_html = md_lib.markdown(
            body_no_fm,
            extensions=["extra", "tables", "fenced_code", "sane_lists"],
            output_format="html5",
        )
        return {
            "ok": True,
            "path": str(path),
            "title": "写作取舍与审美账本",
            "markdown": raw_md,
            "content": raw_md,
            "html": rendered_html,
            "updated_at": updated_at,
        }

    def _validate_wechat_theme(theme: str) -> str:
        cleaned = (theme or "").strip() or "xh_kami_pine"
        if cleaned == "math-analysis-v1":
            return cleaned
        available = set(WeChatMarkdownRenderer.available_themes())
        if cleaned not in available:
            refresh_theme_cache()
            available = set(WeChatMarkdownRenderer.available_themes())
        if cleaned not in available:
            raise HTTPException(status_code=400, detail=f"Unknown theme: {cleaned}")
        return cleaned

    @studio_app.post("/api/wechat/dry-run")
    def api_wechat_dry_run(payload: WeChatDryRunBody) -> Any:
        draft_id = _validate_safe_id(payload.draft_id, "draft_id")
        theme = _validate_wechat_theme(payload.theme)
        cmd = [
            get_push_bin(),
            "--draft-id",
            draft_id,
            "--template",
            theme,
            "--dry-run",
        ]
        proc = _run_subprocess(cmd, timeout=180)
        parsed = _parse_json_output(proc.stdout) or _parse_json_output(proc.stderr)
        if proc.returncode != 0:
            return JSONResponse(
                status_code=400 if proc.returncode == 2 else 502,
                content={
                    "ok": False,
                    "dry_run": True,
                    "draft_id": draft_id,
                    "theme": theme,
                    "error": (parsed or {}).get("error") or (proc.stderr or proc.stdout).strip() or "dry-run failed",
                    "result": parsed,
                },
            )
        if isinstance(parsed, dict):
            parsed.setdefault("ok", True)
            parsed.setdefault("dry_run", True)
            return parsed
        return {"ok": True, "dry_run": True, "draft_id": draft_id, "theme": theme, "stdout": proc.stdout.strip()}

    @studio_app.post("/api/wechat/push")
    def api_wechat_push(payload: WeChatPushBody) -> Any:
        # Strict safety gate: never push without explicit boolean confirmation; never auto-publish.
        if payload.confirm is not True:
            return JSONResponse(
                status_code=400,
                content={
                    "ok": False,
                    "error": "confirmation_required",
                    "detail": "必须显式传入 confirm=true 二次确认后才允许推入微信草稿箱（仅存草稿，绝不自动发布）。",
                },
            )
        draft_id = _validate_safe_id(payload.draft_id, "draft_id")
        theme = _validate_wechat_theme(payload.theme)
        cmd = [
            get_push_bin(),
            "--draft-id",
            draft_id,
            "--template",
            theme,
            "--account-id",
            "1",
        ]
        proc = _run_subprocess(cmd, timeout=180)
        parsed = _parse_json_output(proc.stdout) or _parse_json_output(proc.stderr)
        if proc.returncode != 0:
            return JSONResponse(
                status_code=400 if proc.returncode == 2 else 502,
                content={
                    "ok": False,
                    "draft_id": draft_id,
                    "theme": theme,
                    "error": (parsed or {}).get("error") or (proc.stderr or proc.stdout).strip() or "wechat push failed",
                    "result": parsed,
                },
            )
        if isinstance(parsed, dict):
            parsed.setdefault("ok", True)
            return parsed
        return {"ok": True, "draft_id": draft_id, "theme": theme, "stdout": proc.stdout.strip()}

    @studio_app.post("/api/wechat/pull-backup")
    async def api_wechat_pull_backup(request: Request) -> Any:
        raw_body = await request.body()
        media_id: str | None = None
        if raw_body.strip():
            try:
                data = json.loads(raw_body.decode("utf-8"))
            except json.JSONDecodeError as exc:
                raise HTTPException(status_code=400, detail="Invalid JSON body") from exc
            parsed_body = WeChatPullBackupBody.model_validate(data)
            media_id = (parsed_body.media_id or "").strip() or None

        cmd = [get_pull_bin()]
        if media_id is not None:
            safe_media_id = _validate_safe_id(media_id, "media_id")
            cmd.extend(["--media-id", safe_media_id])
        else:
            cmd.append("--latest")

        proc = _run_subprocess(cmd, timeout=180)
        parsed = _parse_json_output(proc.stdout) or _parse_json_output(proc.stderr)
        if proc.returncode != 0:
            return JSONResponse(
                status_code=502,
                content={
                    "ok": False,
                    "error": (parsed or {}).get("error") or (proc.stderr or proc.stdout).strip() or "pull-backup failed",
                    "result": parsed,
                },
            )
        if isinstance(parsed, dict):
            parsed.setdefault("ok", True)
            return parsed
        return {"ok": True, "stdout": proc.stdout.strip()}

    mount_dir = static_dir or STUDIO_STATIC_DIR
    studio_app.mount("/", StaticFiles(directory=str(mount_dir), html=True, check_dir=False), name="studio")
    return studio_app


app = create_app()


def main() -> None:
    import uvicorn

    host = os.environ.get("QIAO_STUDIO_HOST", "127.0.0.1")
    port = int(os.environ.get("QIAO_STUDIO_PORT", "8790"))
    uvicorn.run("qiao_wechat.local_studio:app", host=host, port=port, reload=False)


if __name__ == "__main__":
    main()
