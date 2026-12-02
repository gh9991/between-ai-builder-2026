#!/usr/bin/env python3
"""The company page's view data, read from the company database (read only).

As a module: `view_data(db)` returns the structure the fifteen views draw (users, months, kinds, records, projects,
...); db/serve_users.py serves it at /company/api/data, adding the access data from db/company_access.py.
As a script it writes the same structure to a file, for looking at it or for a static copy:

    python3 company-page/export_view_data.py [path/to/palmtree.sqlite] [--out view-data.json|view-data.js]
"""
import argparse
import datetime as dt
import json
import sqlite3
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_DB = HERE.parent / "db/build/palmtree.sqlite"
MONTHS = [f"{y}-{m:02d}" for y, m in [(2025, 9), (2025, 10), (2025, 11), (2025, 12)] + [(2026, m) for m in range(1, 10)]]


def view_data(db):
    q = lambda sql, *a: db.execute(sql, a).fetchall()
    users = [dict(id=i, name=n, role=r.split(" (")[0], joined=j, manager=m) for i, n, r, j, m in q("""
      SELECT u.id, p.name,
        (SELECT role FROM person_affiliation a WHERE a.person_id = p.id ORDER BY valid_from DESC LIMIT 1),
        (SELECT min(valid_from) FROM person_affiliation a WHERE a.person_id = p.id),
        (SELECT manager_id FROM reporting_line r WHERE r.person_id = p.id ORDER BY valid_from DESC LIMIT 1)
      FROM user_account u JOIN person p ON p.id = u.person_id""")]
    ids = [u["id"] for u in users]
    months = list(MONTHS)
    kinds = [k for k, in q("SELECT kind FROM source_record GROUP BY kind ORDER BY count(*) DESC")]

    seen = {u: {m: {} for m in months} for u in ids}       # user -> month first seen -> kind -> count
    for u, m, k, n in q("""SELECT r.user_id, substr(r.first_seen_at, 1, 7), s.kind, count(*)
                           FROM record_receipt r JOIN source_record s ON s.id = r.record_id GROUP BY 1, 2, 3"""):
        if m in seen[u]:
            seen[u][m][k] = n
    totals = dict(q("SELECT user_id, count(*) FROM record_receipt GROUP BY 1"))
    private = dict(q("""SELECT owner_user_id, count(*) FROM source_record WHERE scope = 'private' GROUP BY 1"""))
    shared_by = dict(q("SELECT n, count(*) FROM (SELECT count(*) n FROM record_receipt GROUP BY record_id) GROUP BY n"))
    pairs = [dict(a=a, b=b, n=n) for a, b, n in q("""SELECT x.user_id, y.user_id, count(*) FROM record_receipt x
             JOIN record_receipt y ON y.record_id = x.record_id AND x.user_id < y.user_id GROUP BY 1, 2""")]

    projects = []
    for pid, name, start, ops in q("SELECT id, name, start_date, is_operations FROM project"):
        members = [dict(id=p, role=r, start=a, end=b) for p, r, a, b in q(
            "SELECT person_id, role, valid_from, valid_to FROM project_member WHERE project_id = ? ORDER BY valid_from", pid)
            if p in ids]
        if not members:
            continue
        phases = [dict(label=l, start=a, end=b) for l, a, b in q(
            "SELECT label_en, start_date, end_date FROM project_phase WHERE project_id = ? ORDER BY start_date, seq", pid)]
        by_month = dict(q("SELECT substr(occurred_at, 1, 7), count(*) FROM source_record WHERE project_id = ? GROUP BY 1", pid))
        by_user = dict(q("""SELECT r.user_id, count(*) FROM record_receipt r JOIN source_record s ON s.id = r.record_id
                            WHERE s.project_id = ? GROUP BY 1""", pid))
        title, _, plain = name.partition(" — ")
        projects.append(dict(id=pid, name=title, plain=plain, start=start, ops=bool(ops), members=members, phases=phases,
                             records=sum(by_month.values()), by_month=by_month, by_user=by_user))
    projects.sort(key=lambda p: -p["records"])

    items = [dict(type=t, n=n) for t, n in q("SELECT type, count(*) FROM work_item GROUP BY 1 ORDER BY 2 DESC")]
    states = [dict(status=s, origin=o, n=n) for s, o, n in q("""SELECT e.status, e.origin, count(*) FROM work_item_event e
              WHERE e.seq = (SELECT max(seq) FROM work_item_event x WHERE x.item_id = e.item_id) GROUP BY 1, 2 ORDER BY 3 DESC""")]

    # One record that several users received, with the moment each first saw it.
    rid, = q("""SELECT record_id FROM record_receipt GROUP BY record_id
                HAVING count(*) >= 4 AND count(DISTINCT first_seen_at) >= 2 ORDER BY count(DISTINCT first_seen_at) DESC, record_id LIMIT 1""")[0]
    kind, title, at, actor = q("SELECT kind, title, occurred_at, actor_id FROM source_record WHERE id = ?", rid)[0]
    example = dict(id=rid, kind=kind, title=title, at=at, actor=actor,
                   seen=[dict(user=u, at=a) for u, a in q("SELECT user_id, first_seen_at FROM record_receipt WHERE record_id = ? ORDER BY 2", rid)])

    # Every record once: [days since 2025-09-01, kind index, project index (-1 none), bit mask of users who received it].
    pidx = {p["id"]: i for i, p in enumerate(projects)}
    masks = {}
    for r, u in q("SELECT record_id, user_id FROM record_receipt"):
        masks[r] = masks.get(r, 0) | 1 << ids.index(u)
    recs = [[int(d), kinds.index(k), pidx.get(p, -1), masks.get(r, 0)] for r, d, k, p in q(
        "SELECT id, julianday(substr(occurred_at, 1, 10)) - julianday('2025-09-01'), kind, project_id FROM source_record ORDER BY occurred_at")]

    # For the New tools page: every task with its owner, who handed it out, its due date and each change of status
    # ([days since 2025-09-01, status]); and the reporting lines, so progress can be added up level by level.
    day = "CAST(julianday(substr(e.at, 1, 10)) - julianday('2025-09-01') AS INTEGER)"
    events, roles = {}, {}
    for i, d, s in q(f"""SELECT e.item_id, {day}, e.status FROM work_item_event e JOIN work_item w ON w.id = e.item_id
                           WHERE w.type = 'task' ORDER BY e.item_id, e.seq"""):
        events.setdefault(i, []).append([d, s])
    for i, person, role in q("""SELECT p.item_id, p.person_id, p.role FROM work_item_person p
                                JOIN work_item w ON w.id = p.item_id WHERE w.type = 'task' ORDER BY p.rowid"""):
        roles.setdefault(i, {}).setdefault(role, person)
    project_names = {i: n.partition(" — ")[0] for i, n in q("SELECT id, name FROM project")}
    tasks = [dict(id=i, text=text, project=project_names.get(p, ""), owner=roles.get(i, {}).get("owner"),
                  by=roles.get(i, {}).get("delegator") or roles.get(i, {}).get("requester"), due=due, events=events[i])
             for i, text, p, due in q("SELECT id, text, project_id, due_date FROM work_item WHERE type = 'task' ORDER BY id")
             if i in events and roles.get(i, {}).get("owner")]
    manager_of = dict(q("SELECT person_id, manager_id FROM reporting_line ORDER BY valid_from"))
    staff = [dict(id=i, name=n, role=(r or "").split(" (")[0], manager=manager_of.get(i)) for i, n, r in q("""
      SELECT p.id, p.name, (SELECT role FROM person_affiliation a WHERE a.person_id = p.id ORDER BY valid_from DESC LIMIT 1)
      FROM person p ORDER BY p.id""") if i in manager_of or i in manager_of.values()]

    # Which projects each of them is working on, and when: [project name, first day, last day] (days since 2025-09-01).
    # A membership counts while the project has a phase and until it closes, is put on hold or is handed back;
    # the studio's own work is not a project here.
    span = {p: (a, z) for p, a, z in q("SELECT project_id, min(start_date), max(end_date) FROM project_phase GROUP BY 1")}
    ended = {}
    for p, at in q("SELECT project_id, substr(at, 1, 10) FROM project_status_event WHERE status IN ('closed', 'on_hold', 'handed_back') ORDER BY at DESC"):
        ended[p] = at
    ops = {i for i, in q("SELECT id FROM project WHERE is_operations")}
    days = lambda d: (dt.date.fromisoformat(d[:10]) - dt.date(2025, 9, 1)).days
    on = {}
    for person, p, a, z in q("SELECT person_id, project_id, valid_from, valid_to FROM project_member ORDER BY valid_from"):
        if p in ops or p not in span:
            continue
        # someone who joins after the project closed is there for the follow-up work, and counts for their own period
        stop = None if ended.get(p, "9") < a[:10] else ended.get(p)
        first, last = max(a[:10], span[p][0][:10]), min(x[:10] for x in (z, span[p][1], stop) if x)
        if first <= last:
            on.setdefault(person, []).append([project_names[p], days(first), days(last)])
    for person in staff:
        person["projects"] = on.get(person["id"], [])

    return dict(recs=recs, users=users, months=months, kinds=kinds, seen=seen, totals=totals, private=private,
                records=q("SELECT count(*) FROM source_record")[0][0], shared_by=shared_by, pairs=pairs,
                projects=projects, items=items, states=states, example=example, tasks=tasks, staff=staff)


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("db", nargs="?", type=Path, default=DEFAULT_DB)
    parser.add_argument("--out", type=Path, help="write the data here (.js: as an ES module, else JSON)")
    args = parser.parse_args()
    db = sqlite3.connect(f"file:{args.db}?mode=ro", uri=True)
    data = view_data(db)
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    if args.out:
        if args.out.suffix == ".js":
            text = f"// Generated by export_view_data.py from {args.db.name}. Do not edit.\nexport default {text};"
        args.out.write_text(text + "\n", encoding="utf-8")
    print(f"{len(data['users'])} users, {len(data['projects'])} projects, {data['records']} records"
          + (f" -> {args.out}" if args.out else " (pass --out to write them)"))


if __name__ == "__main__":
    main()
