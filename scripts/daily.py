"""Prepares everything for the end-of-day email: the work report, the updated schedule and the mail text.

Usage:
  python scripts/daily.py --sheet "path/to/latest schedule.xlsx"                  # today (Japan time)
  python scripts/daily.py --sheet "path/to/latest schedule.xlsx" --date 2026-12-10

Writes to reports/ (git-ignored):
  作業報告書_N日目_YYYY-MM-DD.xlsx   (scripts/report.py)
  <schedule>_YYYYMMDD実績.xlsx        (scripts/schedule.py)
  メール本文_YYYYMMDD.txt             the body for the reply to the schedule owner

Recipients are not kept in this public repository: they live in mail.local (git-ignored), read by
whoever makes the draft.
"""

import argparse
import json
import subprocess
import sys
from datetime import date as Date, datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import report  # noqa: E402
from schedule import JST  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
# Names and addresses stay out of this public repository: they live in a git-ignored file.
MAIL_FILE = ROOT / "mail.local"
TASK_NAME = {"door": "ドアSW 盤内接続変更", "sensor": "人感センサー 消音対策", "np": "ナイトパネル 反応遅延対策"}


def mail_body(rep: report.Report, day: str, greeting: str) -> str:
    d = Date.fromisoformat(day)
    done = rep.done_on(day)
    by_room: dict[int, list[str]] = {}
    for room, _ in done:
        by_room.setdefault(room["room"], []).append(room["task"])
    order = list(TASK_NAME)
    lines = [f"・{room}：{'、'.join(TASK_NAME[t] for t in sorted(tasks, key=order.index))}"
             for room, tasks in sorted(by_room.items())]
    note = (rep.day_ends.get(day) or {}).get("note") or "なし"
    return "\n".join([
        greeting,
        "",
        "いつもお世話になっております。",
        f"{d.month}/{d.day}の作業報告書と、タイムスケジュールに実績を反映したものを添付致します。",
        "",
        f"本日完了した作業（{len(done)}件）",
        *(lines or ["・なし"]),
        "",
        "特記事項",
        note,
        "",
        "以上よろしくお願いします。",
        "",
    ])


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--sheet", required=True, help="the latest schedule Excel from the hotel side")
    parser.add_argument("--date", help="work day (YYYY-MM-DD); default: today in Japan")
    args = parser.parse_args()
    day = args.date or datetime.now(JST).date().isoformat()

    scripts = Path(__file__).resolve().parent
    for script, extra in (("report.py", []), ("schedule.py", ["--sheet", args.sheet])):
        subprocess.run([sys.executable, str(scripts / script), "--date", day, *extra], check=True)

    job = json.loads((ROOT / "src/data/job.json").read_text(encoding="utf-8"))
    rooms = json.loads((ROOT / "src/data/rooms.json").read_text(encoding="utf-8"))
    rep = report.Report(rooms, report.load_records(None, job["recordsRepo"]), day)
    body = ROOT / "reports" / f"メール本文_{day.replace('-', '')}.txt"
    mail = json.loads(MAIL_FILE.read_text(encoding="utf-8")) if MAIL_FILE.exists() else {}
    body.write_text(mail_body(rep, day, mail.get("greeting", "")), encoding="utf-8")
    print(body)


if __name__ == "__main__":
    main()
