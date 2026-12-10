"""Builds the daily work report (Excel) from the records file.

Usage:
  python scripts/report.py                       # latest ended day, records read from GitHub with `gh`
  python scripts/report.py --date 2026-12-09     # a specific day
  python scripts/report.py --records records.json --site "Site name"

The output goes to reports/ (git-ignored): it holds workers' names, which must not be committed here.
"""

import argparse
import base64
import json
import subprocess
from collections import Counter, defaultdict
from datetime import date as Date
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

ROOT = Path(__file__).resolve().parent.parent
# The site name stays out of this public repository: it lives in a git-ignored file (*.local).
SITE_FILE = ROOT / "site.local"
TASK_LABEL = {"door": "ドアSW バイパス", "sensor": "人感センサー 消音対策", "np": "ナイトパネル 反応遅延対策"}
TASK_SCOPE = {"door": "全室", "sensor": "スイート", "np": "スイート"}
TASK_MARK = {"sensor": "（人感）", "np": "（NP）"}
# "night" once covered both the motion sensor and the night panel; it now stands for both pieces of work.
NIGHT_SPLIT = ("sensor", "np")
WEEKDAYS = "月火水木金土日"

FONT = "Meiryo UI"
THIN = Side(style="thin", color="BFBFBF")
HEADER_FILL = PatternFill("solid", fgColor="F2F2F2")


def load_records(path: str | None, repo: str) -> dict:
    if path:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    # Read-only: the records repository is private, so this needs `gh` signed in to the company account.
    content = subprocess.run(
        ["gh", "api", f"repos/{repo}/contents/records.json", "--jq", ".content"],
        check=True, capture_output=True, text=True,
    ).stdout
    return json.loads(base64.b64decode(content).decode("utf-8"))


def day_label(iso_date: str) -> str:
    d = Date.fromisoformat(iso_date)
    return f"{d.month}/{d.day}（{WEEKDAYS[d.weekday()]}）"


def long_day_label(iso_date: str) -> str:
    d = Date.fromisoformat(iso_date)
    return f"{d.year}年{d.month}月{d.day}日（{WEEKDAYS[d.weekday()]}）"


def hm(iso: str) -> str:
    return iso[11:16]


class Report:
    def __init__(self, rooms: list[dict], data: dict, target: str):
        self.rooms = rooms
        self.target = target
        self.done = {f"{r['room']}:{task}": {**r, "task": task} for r in data.get("records", [])
                     for task in (NIGHT_SPLIT if r["task"] == "night" else (r["task"],))}
        self.blocks = {b["room"]: b for b in data.get("blocks", [])}
        self.day_ends = {d["date"]: d for d in data.get("dayEnds", [])}
        work_dates = {r["doneAt"][:10] for r in self.done.values()} | set(self.day_ends)
        self.dates = sorted(d for d in work_dates if d <= target)
        self.day_number = self.dates.index(target) + 1 if target in self.dates else len(self.dates) + 1

    def state(self, room: dict, until: str) -> str:
        record = self.done.get(f"{room['room']}:{room['task']}")
        if record and record["doneAt"][:10] <= until:
            return "done"
        return "blocked" if room["room"] in self.blocks else "open"

    def tally(self, rooms: list[dict], until: str) -> dict:
        states = Counter(self.state(r, until) for r in rooms)
        return {"done": states["done"], "total": states["done"] + states["open"], "open": states["open"],
                "blocked_rooms": len({r["room"] for r in rooms if r["room"] in self.blocks})}

    def done_on(self, day: str) -> list[tuple[dict, dict]]:
        pairs = [(r, self.done[f"{r['room']}:{r['task']}"]) for r in self.rooms
                 if self.done.get(f"{r['room']}:{r['task']}", {}).get("doneAt", "")[:10] == day]
        return sorted(pairs, key=lambda p: p[1]["doneAt"])


def style_row(ws, row: int, first: int, last: int, header: bool = False) -> None:
    for col in range(first, last + 1):
        cell = ws.cell(row, col)
        cell.border = Border(top=THIN, bottom=THIN, left=THIN, right=THIN)
        cell.font = Font(name=FONT, size=10, bold=header)
        cell.alignment = Alignment(vertical="center", wrap_text=True)
        if header:
            cell.fill = HEADER_FILL


def table(ws, row: int, headers: list[str], rows: list[list], first_col: int = 1) -> int:
    for i, h in enumerate(headers):
        ws.cell(row, first_col + i, h)
    style_row(ws, row, first_col, first_col + len(headers) - 1, header=True)
    for values in rows:
        row += 1
        for i, v in enumerate(values):
            ws.cell(row, first_col + i, v)
        style_row(ws, row, first_col, first_col + len(headers) - 1)
    return row + 2


def heading(ws, row: int, text: str) -> int:
    ws.cell(row, 1, text).font = Font(name=FONT, size=12, bold=True)
    return row + 1


def summary_sheet(ws, rep: Report, site: str) -> None:
    t = rep.target
    ws.title = "報告書"
    for col, width in zip("ABCDEF", [22, 14, 14, 14, 14, 22]):
        ws.column_dimensions[col].width = width

    ws["A1"] = f"作業報告書（{rep.day_number}日目）"
    ws["A1"].font = Font(name=FONT, size=16, bold=True)
    ws["A2"] = "GRMS 是正作業　ドアSW バイパス／人感センサー 消音対策／ナイトパネル 反応遅延対策"
    ws["A2"].font = Font(name=FONT, size=10, color="595959")
    end = rep.day_ends.get(t)
    meta = [("作業日", long_day_label(t)), ("現場", site or "（現場名）"),
            ("作業終了の操作", f"{hm(end['at'])}　{end['by']}" if end else "未操作")]
    for i, (k, v) in enumerate(meta):
        ws.cell(4 + i, 1, k).font = Font(name=FONT, size=10, color="595959")
        ws.cell(4 + i, 2, v).font = Font(name=FONT, size=10)
    row = 8

    today = rep.done_on(t)
    overall = rep.tally(rep.rooms, t)
    percent = round(overall["done"] / overall["total"] * 100) if overall["total"] else 100
    row = heading(ws, row, "本日の実績")
    row = table(ws, row, ["本日の完了", "累計", "対象", "進捗率", "残り", "ブロック中"],
                [[f"{len(today)}件", overall["done"], overall["total"], f"{percent}%", overall["open"],
                  f"{overall['blocked_rooms']}室"]])

    by_task = []
    for task in ("door", "sensor", "np"):
        rooms = [r for r in rep.rooms if r["task"] == task]
        tl = rep.tally(rooms, t)
        by_task.append([f"{TASK_LABEL[task]}（{TASK_SCOPE[task]}）", sum(1 for r, _ in today if r["task"] == task),
                        tl["done"], tl["total"], f"{round(tl['done'] / tl['total'] * 100) if tl['total'] else 100}%"])
    row = table(ws, row, ["作業", "本日", "累計", "対象", "進捗率"], by_task)

    row = heading(ws, row, "本日完了した部屋")
    per_floor = defaultdict(list)
    for r, _ in today:
        per_floor[r["floor"]].append(str(r["room"]) + TASK_MARK.get(r["task"], ""))
    floor_rows = [[f, len(v), "、".join(v)] for f, v in sorted(per_floor.items())] or [["なし", 0, ""]]
    end_row = table(ws, row, ["階", "件数", "部屋（（人感）＝人感センサー、（NP）＝ナイトパネル、ほかはドアSW）"], floor_rows)
    for r in range(row, end_row - 1):
        ws.merge_cells(start_row=r, start_column=3, end_row=r, end_column=6)
        ws.row_dimensions[r].height = 15 if r == row else 15 * max(1, len(ws.cell(r, 3).value or "") // 34 + 1)
    row = end_row

    floors = sorted({r["floor"] for r in rep.rooms})
    floor_table = []
    for f in floors:
        tl = rep.tally([r for r in rep.rooms if r["floor"] == f], t)
        note = []
        if tl["open"] == 0:
            finished = max(rep.done[f"{r['room']}:{r['task']}"]["doneAt"][:10]
                           for r in rep.rooms if r["floor"] == f and rep.state(r, t) == "done") if tl["done"] else t
            note.append(f"{day_label(finished)} 完了")
        if tl["blocked_rooms"]:
            note.append(f"ブロック{tl['blocked_rooms']}室")
        floor_table.append([f, tl["done"], tl["total"],
                            f"{round(tl['done'] / tl['total'] * 100) if tl['total'] else 100}%", "・".join(note)])
    row = heading(ws, row, "階別の進み具合")
    row = table(ws, row, ["階", "完了", "対象", "進捗率", "備考"], floor_table)

    # Only who was on site: no per-person counts or times.
    staff = list(dict.fromkeys(rec["by"] for _, rec in today))
    row = heading(ws, row, "作業に当たったスタッフ")
    end_row = table(ws, row, ["人数", "氏名"], [[f"{len(staff)}名", "、".join(staff) or "なし"]])
    for r in range(row, end_row - 1):
        ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=6)
    row = end_row

    row = heading(ws, row, "ブロック中の部屋（作業対象外）")
    block_rows = [[room, b["reason"], f"{day_label(b['at'][:10])} {hm(b['at'])}　{b['by']}"]
                  for room, b in sorted(rep.blocks.items())]
    row = table(ws, row, ["部屋", "理由", "ブロックした日時・人"], block_rows or [["なし", "", ""]])

    trend, cumulative = [], 0
    for i, d in enumerate(rep.dates, start=1):
        count = len(rep.done_on(d))
        cumulative += count
        trend.append([f"{i}日目　{day_label(d)}", f"{count}件", cumulative])
    row = heading(ws, row, "日別の推移")
    row = table(ws, row, ["日", "完了", "累計"], trend)

    row = heading(ws, row, "特記事項")
    ws.cell(row, 1, (end or {}).get("note") or "なし")
    ws.merge_cells(start_row=row, start_column=1, end_row=row + 2, end_column=6)
    ws.cell(row, 1).alignment = Alignment(vertical="top", wrap_text=True)
    ws.cell(row, 1).font = Font(name=FONT, size=10)
    for r in range(row, row + 3):
        for c in range(1, 7):
            ws.cell(r, c).border = Border(top=THIN, bottom=THIN, left=THIN, right=THIN)

    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--date", help="work day (YYYY-MM-DD); default: the latest ended day")
    parser.add_argument("--records", help="records.json on disk instead of reading GitHub")
    parser.add_argument("--site", help="site name for the header; default: the first line of site.local")
    parser.add_argument("--out", default=str(ROOT / "reports"), help="output folder")
    args = parser.parse_args()

    job = json.loads((ROOT / "src/data/job.json").read_text(encoding="utf-8"))
    rooms = json.loads((ROOT / "src/data/rooms.json").read_text(encoding="utf-8"))
    data = load_records(args.records, job["recordsRepo"])

    target = args.date or max((d["date"] for d in data.get("dayEnds", [])), default=None)
    if not target:
        raise SystemExit("No day has been ended yet. Pass --date YYYY-MM-DD.")
    Date.fromisoformat(target)

    rep = Report(rooms, data, target)
    wb = Workbook()
    site = args.site or (SITE_FILE.read_text(encoding="utf-8").strip() if SITE_FILE.exists() else "")
    summary_sheet(wb.active, rep, site)

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    path = out / f"作業報告書_{rep.day_number}日目_{target}.xlsx"
    wb.save(path)
    print(path)


if __name__ == "__main__":
    main()
