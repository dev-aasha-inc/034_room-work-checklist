"""Updates the hotel's work schedule (Excel) with the day's finished work, for the daily email.

Usage:
  python scripts/schedule.py --sheet "path/to/GRMS_schedule.xlsx"                     # today (Japan time)
  python scripts/schedule.py --sheet "path/to/GRMS_schedule.xlsx" --date 2026-12-09

What it does to a copy of the sheet (the original is left as it is):
  - Adds a "進捗" column right after column D (once), and fills a task row red when the work is done
    by the end of the day, according to the records the phones write.
  - Draws a red box around the day's finished work: the cells of that day the schedule had coloured
    for the room's task rows, or, if none were, the half-hour slot the work was marked done in.

The sheet is edited by Excel itself (through schedule_apply.ps1) so its shapes, comments and merged
cells survive. Needs Windows with Excel. The output goes to reports/ (git-ignored).
"""

import argparse
import json
import re
import subprocess
import sys
from datetime import datetime, time, timedelta, timezone
from pathlib import Path

from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

sys.path.insert(0, str(Path(__file__).resolve().parent))
import report  # noqa: E402  (reuses the records loading and the old "night" split)

ROOT = Path(__file__).resolve().parent.parent
APPLY = Path(__file__).resolve().parent / "schedule_apply.ps1"
TASK_BY_LABEL = {"ドア": "door", "人感": "sensor", "NP": "np"}
PROGRESS_HEADER = "進捗"
DATE_ROW, TIME_ROW, FIRST_ROW = 7, 8, 9
ROOM_COL, TASK_COL = 2, 4
SLOT = timedelta(minutes=30)
JST = timezone(timedelta(hours=9))


def filled(cell) -> bool:
    fill = cell.fill
    if not fill or fill.fill_type != "solid":
        return False
    color = fill.fgColor
    return not (color.type == "rgb" and color.rgb in ("FFFFFFFF", "00000000"))


def read_sheet(path: Path):
    ws = load_workbook(path).active
    has_progress = ws.cell(DATE_ROW, 5).value == PROGRESS_HEADER
    first_slot_col = 6 if has_progress else 5
    rows = {}  # (room, task) -> row
    room = None
    for r in range(FIRST_ROW, ws.max_row + 1):
        if isinstance(ws.cell(r, ROOM_COL).value, int):
            room = ws.cell(r, ROOM_COL).value
        task = TASK_BY_LABEL.get(str(ws.cell(r, TASK_COL).value or "").strip())
        if room and task:
            rows[(room, task)] = r
    slots = {}  # date -> [(col, time)]
    day = None
    for c in range(first_slot_col, ws.max_column + 1):
        if isinstance(ws.cell(DATE_ROW, c).value, datetime):
            day = ws.cell(DATE_ROW, c).value.date().isoformat()
        slot = ws.cell(TIME_ROW, c).value
        if day and isinstance(slot, time):
            slots.setdefault(day, []).append((c, slot))
    return ws, has_progress, rows, slots


def slot_for(done_at: str, day_slots: list[tuple[int, time]]) -> int:
    """The column of the half-hour slot the tap fell in, clamped to the day's first and last slot."""
    tapped = datetime.fromisoformat(done_at).astimezone(JST).time()
    col = day_slots[0][0]
    for c, start in day_slots:
        if start <= tapped:
            col = c
    return col


def plan(sheet: Path, data: dict, rooms: list[dict], day: str) -> dict:
    ws, has_progress, rows, slots = read_sheet(sheet)
    if day not in slots:
        raise SystemExit(f"{day} is not a day on this schedule. Days on it: {', '.join(sorted(slots))}")
    rep = report.Report(rooms, data, day)
    shift = 0 if has_progress else 1  # every column from E moves right once the progress column goes in
    done_rows = sorted(r for (room, task), r in rows.items()
                       if rep.done.get(f"{room}:{task}", {}).get("doneAt", "9")[:10] <= day)

    boxes = []
    by_room: dict[int, list[tuple[int, str]]] = {}
    for (room, task), r in rows.items():
        record = rep.done.get(f"{room}:{task}")
        if record and record["doneAt"][:10] == day:
            by_room.setdefault(room, []).append((r, record["doneAt"]))
    for room, items in sorted(by_room.items()):
        task_rows = [r for r, _ in items]
        coloured = [c for c, _ in slots[day] for r in task_rows if filled(ws.cell(r, c))]
        cols = coloured or [slot_for(at, slots[day]) for _, at in items]
        left, right = get_column_letter(min(cols) + shift), get_column_letter(max(cols) + shift)
        boxes.append({"room": room, "range": f"{left}{min(task_rows)}:{right}{max(task_rows)}"})
    return {"addProgress": not has_progress, "firstRow": FIRST_ROW, "lastRow": max(rows.values()),
            "taskRows": sorted(rows.values()), "doneRows": done_rows, "date": day, "boxes": boxes}


def output_name(sheet: Path, day: str) -> str:
    stem = re.sub(r"_\d{8}(実績)?(_進捗付き)?$", "", sheet.stem)
    return f"{stem}_{day.replace('-', '')}実績.xlsx"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--sheet", required=True, help="the latest schedule Excel from the hotel side")
    parser.add_argument("--date", help="work day (YYYY-MM-DD); default: today in Japan")
    parser.add_argument("--records", help="records.json on disk instead of reading GitHub")
    parser.add_argument("--out", default=str(ROOT / "reports"), help="output folder")
    parser.add_argument("--dry-run", action="store_true", help="print what would change and stop")
    args = parser.parse_args()

    day = args.date or datetime.now(JST).date().isoformat()
    job = json.loads((ROOT / "src/data/job.json").read_text(encoding="utf-8"))
    rooms = json.loads((ROOT / "src/data/rooms.json").read_text(encoding="utf-8"))
    data = report.load_records(args.records, job["recordsRepo"])
    sheet = Path(args.sheet)
    steps = plan(sheet, data, rooms, day)
    print(f"{day}: progress {len(steps['doneRows'])}/{len(steps['taskRows'])}, "
          f"boxes {', '.join(str(b['room']) for b in steps['boxes']) or 'none'}")
    if args.dry_run:
        print(json.dumps(steps, ensure_ascii=False))
        return

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    target = out / output_name(sheet, day)
    plan_file = out / ".schedule-plan.json"
    plan_file.write_text(json.dumps(steps), encoding="utf-8")
    try:
        subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(APPLY),
                        "-Src", str(sheet.resolve()), "-Dst", str(target.resolve()), "-Plan", str(plan_file.resolve())],
                       check=True)
    finally:
        plan_file.unlink(missing_ok=True)
    print(target)


if __name__ == "__main__":
    main()
