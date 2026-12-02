"""Who may see what, and since when: the access rule for project history (design §10, "新成员能看到多少加入前的项目历史").

One function, `can_see`, answers for (user, item, as-of date): may this user see the item in a view dated
`as_of`, at which level, and what is the effective first-seen time. It reads `record_receipt`,
`project_member`, `access_default` and `access_grant` at query time; nothing is copied or written.

Layers (decided from the existing `kind`, `scope` and `type` columns, never set row by row):

    personal       scope = 'private'. The owner only; no grant or membership opens it.
    participants   records whose attrs.visibility = 'management'. Their participants only; never opened.
    project        records with scope 'project' or 'workspace', or kind 'document' (file and drawing records)
                   or 'task_update' (task tracker states); work items of type task, decision, file_pointer;
                   milestones; project status events; project phases.
    exchange       every other record (email, chat, meeting, calendar, note, weekly_report, ...) and every other
                   work item type (feedback, promise, question, update, small_talk, story).

Paths, in this order:

1. Receipt. A user with a `record_receipt` sees the record from its recorded `first_seen_at`, at level
   'participant'; when a receipt exists it decides alone (a grant never makes it earlier). For a work item,
   milestone or status event the receipt path is the earliest receipt among its evidence records (§6.1, rule 2).
2. Membership. A project member sees the project layer of that project. Material from inside a membership
   period is seen when it happens; material from before joining is seen at the workspace default level
   (`access_default`, 'project' when no row), from the project's start, first seen on the day the membership
   began (or the default took effect, if later). Material after the member left is not opened. Operations
   projects (`project.is_operations = 1`, the studio) give nothing through membership.
3. Grant. A valid `access_grant` opens the project at its level from `history_from` (NULL = the project's start).
   For a member it applies only to material from outside their membership periods, i.e. it raises the level of
   their history from before joining. First seen = the later of the item's time and the grant's `valid_from`.
   A grant counts only while valid: `valid_from <= as_of < valid_to`, and also `now < valid_to` when `now` is given.
   Level 'files' (the folder grant an admin makes: person + project + folders + from which date + validity) opens
   only document records whose `attrs.path` lies in one of the grant's `folders` (a folder and everything under it;
   NULL = every folder of the project), and file-pointer work items with such a document among their evidence.
   Nothing else: no emails, chats, tasks, tracker records, milestones, status events or phases.

A view dated before the effective first-seen time never contains the item. Item times: a record's
`occurred_at` (a meeting's `end_at`); a work item's or milestone's earliest evidence record; a status event's
`at`; a phase's `start_date` (else the project's start).
"""
import datetime as dt
import json
from collections import namedtuple

Access = namedtuple("Access", "level via first_seen source")
Access.__doc__ = """level: 'participant' | 'files' | 'project' | 'all'. via: 'receipt' | 'owner' | 'membership' | 'grant'.
first_seen: ISO timestamp. source: the grant id, 'project_member:<project>:<valid_from>', or the record id."""

RANK = {"none": 0, "files": 1, "project": 2, "all": 3}
NEEDS = {"project": 2, "exchange": 3}           # level a layer needs ('files' is checked per item: in_folders)
PROJECT_RECORD_KINDS = {"document", "task_update"}
PROJECT_ITEM_TYPES = {"task", "decision", "file_pointer"}


def can_see(db, user, target_type, target_id, as_of, now=None):
    """May `user` see the item in a view dated `as_of`? Returns an Access or None.

    target_type: 'record' (source_record.id), 'work_item', 'milestone', 'project_status_event' (its id) or
                 'project_phase' ('<project_id>/<phase_id>').
    as_of:       'YYYY-MM-DD' (the view at the end of that day) or an ISO timestamp.
    now:         when the question is asked, for user-facing pages ('YYYY-MM-DD' or timestamp). A grant revoked
                 by then no longer counts even in a view of an earlier date. Leave it out to replay what the
                 user could see at the time.
    """
    t = _target(db, target_type, target_id)
    if t is None:
        return None
    _with_receipt(db, user, t)
    if t["receipt"] is not None and target_type == "project_status_event":
        t["receipt"] = max(t["receipt"], t["time"], key=_moment)       # a status is not known before it holds
    if t["receipt"] is not None:                                    # 1. receipt decides alone
        return Access("participant", "receipt", t["receipt"], t["receipt_record"]) \
            if _not_after(t["receipt"], as_of) else None
    if t["layer"] == "personal":
        if t["owner"] == user and _not_after(t["time"], as_of):
            return Access("participant", "owner", t["time"], target_id)
        return None
    if t["layer"] == "participants" or t["project"] is None:
        return None
    person = _one(db, "SELECT person_id FROM user_account WHERE id = ?", user)
    project = db.execute("SELECT start_date, is_operations FROM project WHERE id = ?", (t["project"],)).fetchone()
    if person is None or project is None:
        return None
    start, operations = project
    day, time, zone = t["time"][:10], t["time"], t["time"][19:]
    as_of_day = as_of[:10]
    periods = db.execute("SELECT valid_from, valid_to FROM project_member WHERE project_id = ? AND person_id = ? "
                         "AND valid_from <= ?", (t["project"], person, as_of_day)).fetchall()
    paths = []

    # 2. membership
    if not operations and periods:
        default = db.execute("SELECT member_history_level, valid_from FROM access_default WHERE workspace_id = ? "
                             "AND valid_from <= ? AND (valid_to IS NULL OR valid_to > ?) ORDER BY valid_from DESC",
                             (t["workspace"], as_of_day, as_of_day)).fetchone() or ("project", None)
        for joined, left in periods:
            if left and day > left:
                continue
            if day >= joined:
                level = max(("project", default[0]), key=RANK.get)
                paths.append((time, level, "membership", f"project_member:{t['project']}:{joined}"))
            elif not (start and day < start):
                since = max(joined, default[1] or joined)
                paths.append((max(time, f"{since}T00:00:00{zone}"), default[0], "membership",
                              f"project_member:{t['project']}:{joined}"))

    # 3. grants
    valid_on = max(as_of_day, now[:10]) if now else as_of_day
    inside_membership = any(joined <= day and (left is None or day <= left) for joined, left in periods)
    if not inside_membership:
        for gid, level, history_from, since, folders in db.execute(
                "SELECT id, level, history_from, valid_from, folders FROM access_grant WHERE person_id = ? "
                "AND project_id = ? AND valid_from <= ? AND (valid_to IS NULL OR valid_to > ?)",
                (person, t["project"], as_of_day, valid_on)):
            lower = history_from or start
            if lower and day < lower:
                continue
            if level == "files" and not in_folders(t.get("paths") or [], json.loads(folders) if folders else None):
                continue
            paths.append((max(time, f"{since}T00:00:00{zone}"), level, "grant", gid))

    ok = [p for p in paths if (p[1] == "files" or RANK[p[1]] >= NEEDS[t["layer"]]) and _not_after(p[0], as_of)]
    if not ok:
        return None
    # earliest first; on a tie membership before a grant, so a grant is credited only with what it alone opens
    first, level, via, source = min(ok, key=lambda p: (_moment(p[0]), p[2] != "membership", -RANK[p[1]], p[3]))
    return Access(level, via, first, source)


# ---------------------------------------------------------------- helpers
def in_folders(paths, folders):
    """Does any of the document paths lie in one of the folders (the folder itself or anything under it)?
    folders None = every folder of the project; a document without a path is in no folder."""
    paths = [p for p in paths if p]
    if folders is None:
        return bool(paths)
    return any(p == f or p.startswith(f.rstrip("/") + "/") for p in paths for f in folders)


def _one(db, sql, *args):
    row = db.execute(sql, args).fetchone()
    return row[0] if row else None


def _moment(value):
    if len(value) == 10:
        value += "T00:00:00+00:00"
    return dt.datetime.fromisoformat(value)


def _not_after(first_seen, as_of):
    if len(as_of) == 10:
        return first_seen[:10] <= as_of
    return _moment(first_seen) <= _moment(as_of)


def _record_time(kind, occurred_at, end_at):
    return end_at if kind == "meeting" and end_at else occurred_at


def _target(db, target_type, target_id):
    """Project, time, layer and the user's receipt for one item; None if it does not exist."""
    if target_type == "record":
        row = db.execute("SELECT workspace_id, project_id, kind, scope, owner_user_id, occurred_at, end_at, "
                         "json_extract(attrs, '$.visibility'), json_extract(attrs, '$.path') FROM source_record WHERE id = ?",
                         (target_id,)).fetchone()
        if row is None:
            return None
        ws, project, kind, scope, owner, occurred, end, visibility, path = row
        layer = ("personal" if scope == "private" else "participants" if visibility == "management"
                 else "project" if scope in ("project", "workspace") or kind in PROJECT_RECORD_KINDS else "exchange")
        return {"workspace": ws, "project": project, "time": _record_time(kind, occurred, end), "layer": layer,
                "owner": owner, "records": [target_id], "receipt": None, "receipt_record": None,
                "paths": [path] if kind == "document" else []}

    if target_type == "work_item":
        row = db.execute("SELECT workspace_id, project_id, type, known_at, effective_at FROM work_item WHERE id = ?",
                         (target_id,)).fetchone()
        if row is None:
            return None
        ws, project, kind, known, effective = row
        records = _evidence(db, "work_item", target_id, ("origin",)) or _evidence(db, "work_item", target_id, None)
        base = "project" if kind in PROJECT_ITEM_TYPES else "exchange"
        t = _derived(db, ws, project, records, base, known or effective)
        if t is not None and kind == "file_pointer":   # level 'files' opens a file pointer through its document
            t["paths"] = [r[0] for r in db.execute(
                "SELECT json_extract(r.attrs, '$.path') FROM evidence e JOIN source_record r ON r.id = e.record_id "
                "WHERE e.target_type = 'work_item' AND e.target_id = ? AND r.kind = 'document' ORDER BY e.seq, e.id",
                (target_id,))]
        return t

    if target_type == "milestone":
        row = db.execute("SELECT m.project_id, p.workspace_id, COALESCE(m.planned_date, m.actual_date) FROM milestone m "
                         "JOIN project p ON p.id = m.project_id WHERE m.id = ?", (target_id,)).fetchone()
        if row is None:
            return None
        return _derived(db, row[1], row[0], _evidence(db, "milestone", target_id, None), "project", row[2])

    if target_type == "project_status_event":
        row = db.execute("SELECT e.project_id, p.workspace_id, e.at FROM project_status_event e "
                         "JOIN project p ON p.id = e.project_id WHERE e.id = ?", (int(target_id),)).fetchone()
        if row is None:
            return None
        t = _derived(db, row[1], row[0], _evidence(db, "project_status_event", str(target_id), None), "project", row[2])
        t["time"] = row[2]
        return t

    if target_type == "project_phase":
        project, phase = target_id.split("/", 1)
        row = db.execute("SELECT p.workspace_id, COALESCE(ph.start_date, p.start_date), "
                         "(SELECT occurred_at FROM source_record WHERE project_id = p.id ORDER BY occurred_at LIMIT 1) "
                         "FROM project_phase ph JOIN project p ON p.id = ph.project_id "
                         "WHERE ph.project_id = ? AND ph.id = ?", (project, phase)).fetchone()
        if row is None or row[1] is None:
            return None
        zone = (row[2] or "")[19:] or "+00:00"
        return {"workspace": row[0], "project": project, "time": f"{row[1]}T00:00:00{zone}", "layer": "project",
                "owner": None, "records": [], "receipt": None, "receipt_record": None}
    raise ValueError(f"unknown target_type {target_type!r}")


def _evidence(db, target_type, target_id, roles):
    sql = "SELECT DISTINCT record_id FROM evidence WHERE target_type = ? AND target_id = ?"
    args = [target_type, target_id]
    if roles:
        sql += f" AND role IN ({','.join('?' * len(roles))})"
        args += list(roles)
    return [r[0] for r in db.execute(sql, args)]


def _derived(db, ws, project, records, base_layer, fallback_day):
    """A work item, milestone or status event: its time and receipt come from its evidence records."""
    rows = [db.execute("SELECT kind, scope, occurred_at, end_at, owner_user_id, json_extract(attrs, '$.visibility') "
                       "FROM source_record WHERE id = ?", (r,)).fetchone() for r in records]
    times = sorted((_record_time(k, o, e) for k, _, o, e, _, _ in rows), key=_moment)
    sealed = [s == "private" or v == "management" for _, s, _, _, _, v in rows]
    layer = base_layer
    if rows and all(sealed):
        layer = "personal" if all(s == "private" for _, s, _, _, _, _ in rows) else "participants"
    owner = rows[0][4] if layer == "personal" else None
    if times:
        time = times[0]
    elif fallback_day:
        time = fallback_day if len(fallback_day) > 10 else f"{fallback_day}T00:00:00+00:00"
    else:
        return None
    return {"workspace": ws, "project": project, "time": time, "layer": layer, "owner": owner, "records": records,
            "receipt": None, "receipt_record": None}


def _with_receipt(db, user, t):
    """Fill in the earliest receipt the user holds among the item's records (private ones only for the owner)."""
    best = None
    for record in t["records"]:
        row = db.execute("SELECT c.first_seen_at, r.scope, r.owner_user_id FROM record_receipt c "
                         "JOIN source_record r ON r.id = c.record_id WHERE c.record_id = ? AND c.user_id = ?",
                         (record, user)).fetchone()
        if row is None or row[0] is None or (row[1] == "private" and row[2] != user):
            continue
        if best is None or _moment(row[0]) < _moment(best[0]):
            best = (row[0], record)
    if best:
        t["receipt"], t["receipt_record"] = best
    return t
