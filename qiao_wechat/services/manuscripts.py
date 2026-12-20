"""Version the publisher's editable article fields in its existing SQLite database."""

from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
import posixpath
from urllib.parse import urlsplit


def delivery_revision(article, meta):
    """Identify the exact source, rendered bytes and draft metadata accepted via the mobile adapter."""
    fields = (
        "account_id",
        "title",
        "markdown",
        "html",
        "theme",
        "author",
        "digest",
        "cover_source",
        "cover_media_id",
        "content_source_url",
    )
    values = [getattr(article, name, None) for name in fields] + [(meta or {}).get("cover_info")]
    return hashlib.sha256(json.dumps(values, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


class ManuscriptError(Exception):
    def __init__(self, code, status):
        self.code, self.status = code, status
        super().__init__(code)


def _table_exists(db):
    return (
        db.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='article_source_versions'"
        ).fetchone()
        is not None
    )


def _snapshot(article_id, version, title, markdown, timestamp):
    data = json.dumps([article_id, version, title, markdown], ensure_ascii=False, separators=(",", ":"))
    return {
        "article_id": article_id,
        "version": version,
        "title": title,
        "markdown": markdown,
        "revision": hashlib.sha256(data.encode()).hexdigest(),
        "saved_at": timestamp or "",
    }


def _article(db, article_id):
    row = db.execute("SELECT * FROM articles WHERE id=?", (article_id,)).fetchone()
    if row is None:
        raise ManuscriptError("article_not_found", 404)
    return row


def _current(db, row):
    last = None
    if _table_exists(db):
        last = db.execute(
            "SELECT * FROM article_source_versions WHERE article_id=? ORDER BY version DESC LIMIT 1",
            (row["id"],),
        ).fetchone()
    if last and last["title"] == row["title"] and last["markdown"] == row["markdown"]:
        return dict(last)
    if not last and not (row["markdown"] or "").strip():
        raise ManuscriptError("source_unavailable", 422)
    return _snapshot(
        row["id"],
        last["version"] + 1 if last else 1,
        row["title"],
        row["markdown"],
        row["updated_at"] or row["created_at"],
    )


def read(db, article_id):
    return _current(db, _article(db, article_id))


def list_sources(db, before):
    # A Markdown manuscript can exist before its first rendered HTML.
    rows = db.execute(
        "SELECT id, title FROM articles WHERE id < ? AND length(trim(markdown)) > 0 "
        "ORDER BY id DESC LIMIT 51",
        (before,),
    ).fetchall()
    return {"articles": [dict(r) for r in rows[:50]], "more": len(rows) > 50}


def wechat_image(url):
    try:
        u = urlsplit(url or "")
        return (
            u.scheme in ("http", "https")
            and u.hostname in ("mmbiz.qpic.cn", "mmbiz.qlogo.cn")
            and not u.username
            and not u.password
        )
    except ValueError:
        return False


def images(db, article_id, before):
    row = _article(db, article_id)
    page = []
    for item in db.execute(
        "SELECT id,source,wx_url FROM media_assets WHERE account_id=? AND id<? "
        "AND purpose='inline' AND wx_url IS NOT NULL ORDER BY id DESC",
        (row["account_id"], before),
    ):
        if wechat_image(item["wx_url"]):
            name = posixpath.basename((item["source"] or "").split("?", 1)[0]) or f"配图 {item['id']}"
            page.append({"id": item["id"], "name": name[:120], "url": item["wx_url"]})
            if len(page) == 51:
                break
    return {"article_id": article_id, "images": page[:50], "more": len(page) > 50}


def image_url(db, row, source):
    if not source or wechat_image(source) or not row.get("account_id"):
        return source
    meta = json.loads(row.get("meta") or "{}") or {}
    candidates = [source]
    if not urlsplit(source).scheme and not posixpath.isabs(source):
        for base in (meta.get("asset_base_dir"), posixpath.dirname(meta.get("source_path") or "")):
            if isinstance(base, str) and posixpath.isabs(base):
                candidates.append(posixpath.normpath(posixpath.join(base, source)))
    # Only translate an exact mapping recorded by this account's uploader.
    # An ambiguous path may refer to different historical file contents.
    for candidate in candidates:
        urls = {
            r[0]
            for r in db.execute(
                "SELECT wx_url FROM media_assets WHERE account_id=? AND purpose='inline' "
                "AND source=? AND wx_url IS NOT NULL",
                (row["account_id"], candidate),
            )
        }
        if len(urls) == 1 and wechat_image(next(iter(urls))):
            return urls.pop()
    return source


def versions(db, article_id, before):
    current = read(db, article_id)
    items = [current] if current["version"] < before else []
    if _table_exists(db):
        items.extend(
            dict(r)
            for r in db.execute(
                "SELECT version,revision,title,saved_at FROM article_source_versions WHERE article_id=? "
                "AND version < ? ORDER BY version DESC LIMIT 51",
                (article_id, min(current["version"], before)),
            )
        )
    return {
        "article_id": article_id,
        "versions": [{k: r[k] for k in ("version", "revision", "title", "saved_at")} for r in items[:50]],
        "more": len(items) > 50,
    }


def save(db, article_id, expected, *, title=None, markdown=None, restore=None):
    # The caller owns the commit. BEGIN IMMEDIATE serializes read/compare/snapshot/update across processes.
    if not db.in_transaction:
        db.execute("BEGIN IMMEDIATE")
    row = _article(db, article_id)
    current = _current(db, row)
    if row["status"] in ("published", "publish_submitted") or row["wx_publish_id"] or row["wx_article_id"]:
        raise ManuscriptError("published_article", 409)
    if current["revision"] != expected:
        raise ManuscriptError("source_changed", 409)
    if restore is not None:
        if restore == current["version"]:
            return current
        stored = (
            None
            if not _table_exists(db)
            else db.execute(
                "SELECT title, markdown FROM article_source_versions WHERE article_id=? AND version=?",
                (article_id, restore),
            ).fetchone()
        )
        if stored is None:
            raise ManuscriptError("version_not_found", 404)
        title, markdown = stored
    if (
        not isinstance(title, str)
        or not title.strip()
        or len(title) > 128
        or not isinstance(markdown, str)
        or not markdown.strip()
    ):
        raise ManuscriptError("invalid_request", 400)
    if len(markdown.encode()) > 1024 * 1024:
        raise ManuscriptError("input_too_large", 413)
    if (title, markdown) == (current["title"], current["markdown"]):
        return current
    db.execute("""CREATE TABLE IF NOT EXISTS article_source_versions (
        article_id INTEGER NOT NULL REFERENCES articles(id), version INTEGER NOT NULL,
        title TEXT NOT NULL, markdown TEXT NOT NULL, revision TEXT NOT NULL, saved_at TEXT NOT NULL,
        PRIMARY KEY(article_id, version))""")
    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S.%f")
    new = _snapshot(article_id, current["version"] + 1, title, markdown, now)
    for value in (current, new):
        db.execute(
            """INSERT INTO article_source_versions(article_id,version,title,markdown,revision,saved_at)
                      VALUES(:article_id,:version,:title,:markdown,:revision,:saved_at)
                      ON CONFLICT(article_id,version) DO NOTHING""",
            value,
        )
    meta = json.loads(row["meta"] or "{}") or {}
    meta.setdefault("lifegame_source_base_title", row["title"])
    db.execute(
        "UPDATE articles SET title=?,markdown=?,meta=?,updated_at=? WHERE id=?",
        (title, markdown, json.dumps(meta, ensure_ascii=False), now, article_id),
    )
    return new
