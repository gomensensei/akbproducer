"""Export one row for each week of an instrumented season-balance run."""
import csv
import json
import sys

with open(sys.argv[1], encoding="utf-8-sig") as source, open(sys.argv[2], "w", newline="", encoding="utf-8-sig") as dest:
    writer = None
    for line in source:
        run = json.loads(line)
        for week in run["weeks"]:
            records = week["records"]
            decisions = week["decisions"]
            before = week["beforeTick"]
            changes = week["phases"]
            assert abs(before + sum(changes.values()) - week["end"]) < 0.01
            row = {
                **run["config"], "week": week["week"], "start": round(week["start"], 3),
                "end": round(week["end"], 3), "weekChange": round(week["end"]-week["start"], 3),
                "beforeTickActions": round(before-week["start"], 3),
                "crisisDecisions": json.dumps(decisions, ensure_ascii=False), **changes,
                "liveRecord": json.dumps(records["live"], ensure_ascii=False),
                "jobsRecord": json.dumps(records["jobs"], ensure_ascii=False),
                "singleRecord": json.dumps(records["single"], ensure_ascii=False),
                "crisisRecord": json.dumps(records["crisis"], ensure_ascii=False),
                "ending": run["result"]["ending"] if week["week"] == 52 else "",
            }
            if writer is None:
                writer = csv.DictWriter(dest, fieldnames=row)
                writer.writeheader()
            writer.writerow(row)
