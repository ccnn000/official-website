class InterviewConflict(ValueError):
    pass


class InterviewNotFound(LookupError):
    pass


AVAILABLE = """
    NOT EXISTS (
        SELECT 1 FROM interview_queue_entries AS active
        WHERE active.cycle = entry.cycle AND active.application_id = entry.application_id
          AND active.status = 'called'
    )
"""


def list_groups(db, cycle):
    return [row["number"] for row in db.execute(
        "SELECT number FROM interview_groups WHERE cycle = ? ORDER BY number", (cycle,)
    )]


def create_group(db, cycle, number):
    with db:
        db.execute("INSERT OR IGNORE INTO interview_groups VALUES (?, ?)", (cycle, number))


def list_entries(db, cycle):
    return [dict(row) for row in db.execute(f"""
        SELECT entry.id AS number, entry.group_number, entry.status, application.name,
               application.studentId, {AVAILABLE} AS available
        FROM interview_queue_entries AS entry
        JOIN membership_applications AS application ON application.id = entry.application_id
        WHERE entry.cycle = ?
        ORDER BY entry.queue_position, entry.id
    """, (cycle,))]


def called_numbers(db, cycle):
    return [dict(row) for row in db.execute("""
        SELECT groups.number AS group_number, entry.id AS number
        FROM interview_groups AS groups
        LEFT JOIN interview_queue_entries AS entry
          ON entry.cycle = groups.cycle AND entry.group_number = groups.number
          AND entry.status = 'called'
        WHERE groups.cycle = ? ORDER BY groups.number
    """, (cycle,))]


def next_position(db, cycle, group):
    return db.execute("""
        SELECT COALESCE(MAX(queue_position), 0) + 1 FROM interview_queue_entries
        WHERE cycle = ? AND group_number = ?
    """, (cycle, group)).fetchone()[0]


def check_in(db, cycle, group, application_id):
    with db:
        db.execute("BEGIN IMMEDIATE")
        if not db.execute("SELECT 1 FROM interview_groups WHERE cycle = ? AND number = ?",
                          (cycle, group)).fetchone():
            raise InterviewNotFound("面试组不存在")
        if not db.execute("SELECT 1 FROM membership_applications WHERE id = ?",
                          (application_id,)).fetchone():
            raise InterviewNotFound("入会申请不存在")
        existing = db.execute("""
            SELECT id FROM interview_queue_entries
            WHERE cycle = ? AND group_number = ? AND application_id = ?
        """, (cycle, group, application_id)).fetchone()
        if existing:
            return existing["id"]
        return db.execute("""
            INSERT INTO interview_queue_entries
                (cycle, group_number, application_id, status, queue_position)
            VALUES (?, ?, ?, 'waiting', ?)
        """, (cycle, group, application_id, next_position(db, cycle, group))).lastrowid


def call_next(db, cycle, group, expected_number):
    with db:
        db.execute("BEGIN IMMEDIATE")
        active = db.execute("""
            SELECT id FROM interview_queue_entries
            WHERE cycle = ? AND group_number = ? AND status = 'called'
        """, (cycle, group)).fetchone()
        if active:
            if active["id"] == expected_number:
                return
            raise InterviewConflict("本组已有叫号，请先完成面试或标记过号")
        candidate = db.execute(f"""
            SELECT entry.id FROM interview_queue_entries AS entry
            WHERE entry.cycle = ? AND entry.group_number = ? AND entry.status = 'waiting'
              AND {AVAILABLE}
            ORDER BY entry.queue_position, entry.id LIMIT 1
        """, (cycle, group)).fetchone()
        if not candidate or candidate["id"] != expected_number:
            raise InterviewConflict("候场队列已变化，请刷新后重新叫号")
        db.execute("UPDATE interview_queue_entries SET status = 'called' WHERE id = ?",
                   (expected_number,))


TRANSITIONS = {
    "pass": ("called", "passed"),
    "requeue": ("passed", "waiting"),
    "complete": ("called", "completed"),
}


def change_status(db, cycle, number, action):
    source, target = TRANSITIONS[action]
    with db:
        db.execute("BEGIN IMMEDIATE")
        entry = db.execute("""
            SELECT status, group_number, queue_position FROM interview_queue_entries
            WHERE cycle = ? AND id = ?
        """, (cycle, number)).fetchone()
        if entry is None:
            raise InterviewNotFound("候场号码不存在")
        if entry["status"] == target:
            return target
        if entry["status"] != source:
            raise InterviewConflict("候场状态已变化，请刷新后重试")
        position = (next_position(db, cycle, entry["group_number"])
                    if action == "requeue" else entry["queue_position"])
        db.execute("UPDATE interview_queue_entries SET status = ?, queue_position = ? WHERE id = ?",
                   (target, position, number))
        return target
