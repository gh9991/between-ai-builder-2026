#!/usr/bin/env python3
"""The public, read-only server of Between: the product for every user, the LLM Wiki, Tasks and the team pages.

    /                -> the single-user release and its Firestore archive endpoint (deploy/server.mjs, unchanged)
    /u/              -> the sign-in page: choose who to open the product as
    /u/<user>/...    -> the product, reading that user's archive
    .../memory/      -> the LLM Wiki
    /company/, /archive/ -> Tasks, Team Pulse and Team Memory, opened from the product in a frame (?embed=1) only

Nothing here writes: there is no POST, and the company database is opened read-only.

Environment: PORT (default 8080), BETWEEN_PUBLIC_DIR (the packaged release), BETWEEN_USERS_DIR (user archives),
BETWEEN_DATA_DIR (folder of palmtree.sqlite), BETWEEN_RELEASE_PORT (where deploy/server.mjs listens, default 8081).
"""
import gzip
import hashlib
import http.client
import json
import mimetypes
import os
import socket
import subprocess
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[1]
DIST = Path(os.environ.get("BETWEEN_PUBLIC_DIR") or ROOT / "dist-cloud")
USERS = Path(os.environ.get("BETWEEN_USERS_DIR") or ROOT / "data" / "users")
COMPANY_DB = Path(os.environ.get("BETWEEN_DATA_DIR") or ROOT / "data") / "palmtree.sqlite"
RELEASE_PORT = int(os.environ.get("BETWEEN_RELEASE_PORT") or 8081)
sys.path.insert(0, str(ROOT / "db"))
sys.path.insert(0, str(ROOT / "company-page"))
import company_access as ca  # noqa: E402
from export_view_data import view_data  # noqa: E402

PAGE = ROOT / "company-page"
PAGE_FILES = {"index.html", "main.js"} | {f"views/{p.name}" for p in (PAGE / "views").glob("*.js")}
ARCHIVE = ROOT / "company-archive"
ARCHIVE_FILES = {"index.html", "main.js", "studio.css", "materials.js"} | {
    f"views/{p.name}" for p in (ARCHIVE / "views").glob("*.js")}
SHARED = {"characters.js": ROOT / "work-memory/characters.js",
          "vendor/three.module.js": ROOT / "work-memory/vendor/three.module.js",
          "vendor/three.core.js": ROOT / "work-memory/vendor/three.core.js"}
ARCHIVE_URL = "data/user-archive.json"
# The loader hashes JSON.stringify(JSON.parse(file)); Node reproduces the browser's key order exactly.
HASH_JS = ("const fs=require('fs'),c=require('crypto');"
           "const t=JSON.stringify(JSON.parse(fs.readFileSync(process.argv[1],'utf8')));"
           "process.stdout.write(c.createHash('sha256').update(t).digest('hex'))")
LOADING = "Opening Grace\\2019s work world"      # CSS text in between.html, shown while the archive loads
_versions = {}
_data_cache = {}
_orb_cache = {}
_api_cache = {}


def first_name(user):
    title = json.loads((USERS / user / "scenario.json").read_text(encoding="utf-8")).get("title_en") or user
    name = title.split(" · ")[0].strip()
    return name if name.replace(" ", "").replace("-", "").isalnum() else user.capitalize()


def version(path):
    key = (path, path.stat().st_mtime_ns)
    stored = Path(str(path) + ".version")                 # written when the image is built
    if key not in _versions and stored.is_file():
        _versions[key] = stored.read_text().strip()
    if key not in _versions:
        _versions[key] = subprocess.run(["node", "-e", HASH_JS, str(path)], check=True, capture_output=True,
                                        text=True).stdout
    return _versions[key]


def users():
    return sorted(p.name for p in USERS.iterdir() if (p / "archive.json").is_file()) if USERS.is_dir() else []


def sign_in_people():
    """Who can sign in: name and role of each user with an archive, people who lead a team first, then by name."""
    ids = users()
    db = ca.connect_ro(COMPANY_DB)
    try:
        names = dict(db.execute("SELECT id, name FROM person"))
        leads = {row[0] for row in db.execute("SELECT DISTINCT manager_id FROM reporting_line WHERE valid_to IS NULL")}
        depth = {}
        managers = dict(db.execute("SELECT person_id, manager_id FROM reporting_line WHERE valid_to IS NULL"))
    finally:
        db.close()
    for u in ids:
        n, at = 0, u
        while at in managers and n < 20:
            at, n = managers[at], n + 1
        depth[u] = n
    people = []
    for u in ids:
        scenario = json.loads((USERS / u / "scenario.json").read_text(encoding="utf-8"))
        people.append({"id": u, "name": names.get(u) or first_name(u),
                       "role": scenario.get("persona_role_label_en") or "", "leads": u in leads})
    return sorted(people, key=lambda p: (not p["leads"], depth[p["id"]], p["name"]))


def sign_in_team(lead="dian", window=30):
    """The lead's team for the sign-in card, counted the way Team Pulse counts: tasks owned by the lead and everyone
    below, on the workspace's last day; finished tasks count for `window` days; stuck = waiting, blocked or late, or past
    due and not done."""
    import datetime as dt
    db = ca.connect_ro(COMPANY_DB)
    try:
        day = db.execute("SELECT period_end FROM workspace").fetchone()[0][:10]
        managers = dict(db.execute("SELECT person_id, manager_id FROM reporting_line WHERE valid_to IS NULL"))
        names = dict(db.execute("SELECT id, name FROM person"))
        events = {}
        for item, at, status in db.execute("""SELECT e.item_id, substr(e.at, 1, 10), e.status FROM work_item_event e
                JOIN work_item w ON w.id = e.item_id WHERE w.type = 'task' ORDER BY e.item_id, e.seq"""):
            events.setdefault(item, []).append((at, status))
        owners = dict(db.execute("""SELECT p.item_id, p.person_id FROM work_item_person p JOIN work_item w ON w.id = p.item_id
                WHERE w.type = 'task' AND p.role = 'owner'"""))
        due = dict(db.execute("SELECT id, due_date FROM work_item WHERE type = 'task'"))
    finally:
        db.close()
    since = (dt.date.fromisoformat(day) - dt.timedelta(days=window)).isoformat()
    def kind(item):
        seen = [(at, st) for at, st in events.get(item, []) if at <= day]
        if not seen:
            return None
        at, st = seen[-1]
        if st == "completed":
            return "done" if at >= since else None
        if st in ("waiting", "blocked", "late") or (due.get(item) and due[item] < day):
            return "stuck"
        return "doing"
    reports = sorted(p for p, m in managers.items() if m == lead)
    def below(person):
        return [p for p, m in managers.items() if m == person for p in [p, *below(p)]]
    def tally(people):
        n = {"done": 0, "doing": 0, "stuck": 0}
        for item, owner in owners.items():
            if owner in people and (k := kind(item)):
                n[k] += 1
        total = sum(n.values())
        n["total"], n["pct"] = total, round(n["done"] / total * 100) if total else 0
        n["kind"] = "none" if not total else "stuck" if n["stuck"] else "doing" if n["doing"] else "done"
        return n
    return {"lead": lead, **tally({lead, *below(lead)}),
            "members": [{"id": p, "name": names.get(p, p), **tally({p})} for p in reports]}


def db_stamp():
    st = COMPANY_DB.stat()
    return (st.st_mtime_ns, st.st_size)


def base_data():
    key = db_stamp()
    if key not in _data_cache:
        db = ca.connect_ro(COMPANY_DB)
        try:
            _data_cache.clear()
            _data_cache[key] = json.dumps(view_data(db), ensure_ascii=False, separators=(",", ":"))
        finally:
            db.close()
    return _data_cache[key]


def access_data(on):
    db = ca.connect_ro(COMPANY_DB)
    try:
        return {"day": on, "access": ca.access_on(db, on), "grants": ca.grants(db), "acting_admin": ca.acting_admin(db, on)}
    finally:
        db.close()


def orb_receipts():
    """For the archive's memory orbs: when each record first reached each user."""
    key = db_stamp()
    if key not in _orb_cache:
        db = ca.connect_ro(COMPANY_DB)
        try:
            _orb_cache.clear()
            _orb_cache[key] = [tuple(row) for row in db.execute("""
                SELECT r.record_id, r.user_id, s.kind, substr(r.first_seen_at, 1, 10)
                FROM record_receipt r JOIN source_record s ON s.id = r.record_id
                ORDER BY r.first_seen_at, r.record_id, r.user_id""")]
        finally:
            db.close()
    return _orb_cache[key]


def company_data(on, archive=False):
    db = ca.connect_ro(COMPANY_DB)
    try:
        extra = {"workspace": ca.workspace(db), "people": ca.names(db), "admins": ca.admins(db),
                 "access_projects": ca.projects(db)}
    finally:
        db.close()
    extra.update(access_data(on), exports={})
    if archive:
        extra["orbReceipts"] = orb_receipts()
    return base_data()[:-1] + "," + json.dumps(extra, ensure_ascii=False, separators=(",", ":"))[1:]


class Handler(BaseHTTPRequestHandler):
    def send(self, status, body, kind="text/plain; charset=utf-8", packed=None, tag=None, links=None):
        """`packed` is the same body already gzipped (a .gz file beside the file); other text is packed here.
        `tag` is the ETag of a file: the browser keeps the file for ten minutes and then asks whether it changed."""
        if tag and status == 200 and tag in (self.headers.get("If-None-Match") or ""):
            self.send_response(304)
            self.send_header("ETag", tag)
            self.send_header("Cache-Control", "public, max-age=600")
            self.end_headers()
            return
        if "gzip" in (self.headers.get("Accept-Encoding") or "") and status == 200:
            if packed is None and len(body) > 2048 and kind.split("/")[0] in ("text", "application"):
                packed = gzip.compress(body, 5)
        else:
            packed = None
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Vary", "Accept-Encoding")
        if packed is not None:
            body = packed
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "public, max-age=600" if tag else "no-cache")
        if tag:
            self.send_header("ETag", tag)
        if links:
            self.send_header("Link", links)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def file(self, path, links=None):
        if not path.is_file():
            return self.send(404, b"Not found")
        kind = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        if kind.startswith("text/") or kind in ("application/json", "application/javascript"):
            kind += "; charset=utf-8"
        st = path.stat()
        tag = None if path.suffix == ".html" else f'W/"{st.st_mtime_ns:x}-{st.st_size:x}"'   # pages are always asked for
        packed = Path(str(path) + ".gz")
        if packed.is_file() and "gzip" in (self.headers.get("Accept-Encoding") or ""):
            return self.send(200, b"", kind, packed.read_bytes(), tag, links)
        self.send(200, path.read_bytes(), kind, None, tag, links)

    def redirect(self, to):
        self.send_response(302)
        self.send_header("Location", to)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def release(self):
        """Everything outside the pages below is the single-user release, answered by deploy/server.mjs."""
        try:
            conn = http.client.HTTPConnection("127.0.0.1", RELEASE_PORT, timeout=70)
            keep = ("Accept-Encoding", "If-None-Match", "Accept")
            conn.request(self.command, self.path, headers={k: self.headers[k] for k in keep if self.headers.get(k)})
            res = conn.getresponse()
            body = res.read()
        except OSError:
            return self.send(503, b"Temporarily unavailable")
        self.send_response(res.status)
        for name, value in res.getheaders():
            if name.lower() not in ("connection", "transfer-encoding", "keep-alive", "date", "server", "content-length"):
                self.send_header(name, value)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)
        conn.close()

    def do_GET(self):
        url = self.path.split("?")[0].split("#")[0]
        parts = [p for p in url.split("/") if p]
        if ".." in parts or "\\" in url:
            return self.send(400, b"Bad path")
        if url.endswith(".gz"):                           # packed copies are sent only as an encoding
            return self.send(404, b"Not found")
        if parts[:1] in (["company"], ["archive"]):
            return self.company(url, parts[1:], parts[0])
        if parts[:1] == ["signin"] and len(parts) == 2:   # the pictures of the sign-in page
            return self.file(ROOT / "signin-page" / parts[1]) if parts[1].endswith(".webp") else self.send(404, b"Not found")
        user = None
        if parts[:1] == ["u"]:
            if len(parts) == 1:
                return self.index()
            user, parts = parts[1], parts[2:]
            if user not in users():
                return self.send(404, b"No archive for this user")
            if not parts and not url.endswith("/"):       # relative links need the trailing slash
                return self.redirect(f"/u/{user}/")
        if parts[:1] == ["memory"]:                       # the LLM Wiki, next to the product page
            if len(parts) == 1 and not url.endswith("/"):
                return self.redirect(url + "/")
            return self.file(ROOT / "memory-page" / ("/".join(parts[1:]) or "index.html"))
        if not user:
            return self.release()
        rel = "/".join(parts) or "between.html"
        if rel.startswith("api/") or rel.endswith(".gz"):
            return self.send(404, b"Not found")
        if rel == "archive-manifest.json":
            body = json.dumps({"version": version(USERS / user / "archive.json"), "file": ARCHIVE_URL})
            return self.send(200, body.encode(), "application/json; charset=utf-8")
        if rel == ARCHIVE_URL:
            return self.file(USERS / user / "archive.json")
        if rel == "between.html":
            page = (DIST / rel).read_text(encoding="utf-8")
            page = page.replace(LOADING, LOADING.replace("Grace", first_name(user)))
            return self.send(200, page.encode(), "text/html; charset=utf-8")
        self.file(DIST / rel)

    do_HEAD = do_GET

    def do_POST(self):
        self.send_response(405)
        self.send_header("Allow", "GET, HEAD")
        self.send_header("Content-Length", "0")
        self.end_headers()

    do_PUT = do_DELETE = do_PATCH = do_POST

    def json(self, status, value):
        self.send(status, json.dumps(value, ensure_ascii=False).encode(), "application/json; charset=utf-8")

    def company(self, url, parts, base):
        """Tasks and Team Pulse (/company/) and Team Memory (/archive/). The pages open only inside the product
        (?embed=1); their full, stand-alone form is not served here."""
        page, files = (ARCHIVE, ARCHIVE_FILES) if base == "archive" else (PAGE, PAGE_FILES)
        if not parts:
            if "embed" not in parse_qs(urlsplit(self.path).query):
                return self.send(404, b"Not found")
            if not url.endswith("/"):
                return self.redirect(f"/{base}/?" + urlsplit(self.path).query)
            scripts = sorted(f for f in files if f.endswith(".js")) + sorted(f for f in SHARED if f.endswith(".js"))
            links = [f"</{base}/{f}>; rel=modulepreload" for f in scripts]
            links += [f"</{base}/{f}>; rel=preload; as=style" for f in sorted(files) if f.endswith(".css")]
            return self.file(page / "index.html", ", ".join(links))
        rel = "/".join(parts)
        if parts[0] == "api":
            try:
                return self.api(parts[1:], base == "archive")
            except ca.Invalid as e:
                return self.json(400, {"error": str(e), "error_en": e.en})
            except Exception as e:  # noqa: BLE001
                print(f"api error: {type(e).__name__}: {e}", file=sys.stderr)
                return self.json(500, {"error": "Server error"})
        if rel in SHARED:
            return self.file(SHARED[rel])
        if rel in files and rel != "index.html":
            return self.file(page / rel)
        self.send(404, b"Not found")

    def query_day(self):
        value = (parse_qs(urlsplit(self.path).query).get("day") or [None])[0]
        db = ca.connect_ro(COMPANY_DB)
        try:
            end = ca.workspace(db)["end"]
        finally:
            db.close()
        return end if value is None else ca._date({"day": value}, "day")

    def api(self, parts, archive=False):
        if parts in (["data"], ["access"]):
            key = (parts[0], archive, self.query_day())
            if key not in _api_cache:
                if len(_api_cache) > 800:                 # more than two years of days: start again
                    _api_cache.clear()
                body = (company_data(key[2], archive) if parts == ["data"] else
                        json.dumps(access_data(key[2]), ensure_ascii=False)).encode()
                _api_cache[key] = (body, gzip.compress(body, 6), f'W/"{hashlib.sha256(body).hexdigest()[:24]}"')
            body, packed, tag = _api_cache[key]
            return self.send(200, body, "application/json; charset=utf-8", packed, tag)
        if parts == ["exports"]:
            return self.json(200, {})
        self.json(404, {"error": "No such endpoint"})

    def index(self):
        """The sign-in page: one card per user archive; choosing one opens the product as that person."""
        page = (ROOT / "signin-page" / "index.html").read_text(encoding="utf-8")
        page = page.replace("/*PEOPLE*/[]", json.dumps(sign_in_people(), ensure_ascii=False).replace("</", "<\\/"))
        page = page.replace("/*TEAM*/null", json.dumps(sign_in_team(), ensure_ascii=False).replace("</", "<\\/"))
        self.send(200, page.encode(), "text/html; charset=utf-8")

    def log_message(self, *args):
        pass


def main():
    port = int(os.environ.get("PORT") or 8080)
    for need in (DIST / "between.html", COMPANY_DB):
        if not need.is_file():
            raise SystemExit(f"Missing {need}")
    if not users():
        raise SystemExit(f"No user archives in {USERS}")
    for user in users():                                  # hash every archive once, before the first request
        version(USERS / user / "archive.json")
    for _ in range(300):                                  # take no request before the release server answers:
        try:                                              # a new instance would otherwise send 503 for its first seconds
            socket.create_connection(("127.0.0.1", RELEASE_PORT), timeout=1).close()
            break
        except OSError:
            time.sleep(0.1)
    print(f"Between listening on {port} ({', '.join(users())})", flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()


if __name__ == "__main__":
    main()
