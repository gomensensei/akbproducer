"""Verify the replay against its source records and export paired, event-level evidence."""
import csv
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "artifact"

def runs(name):
    with (root / (name + ".jsonl")).open(encoding="utf8") as source:
        items = [json.loads(line) for line in source]
    indexed = {(r["seed"], r["profile"]["name"]): r for r in items}
    assert len(items) == len(indexed) == 32
    return indexed

def write(name, rows):
    with (root / (name + ".csv")).open("w", newline="", encoding="utf-8-sig") as dest:
        table = csv.DictWriter(dest, fieldnames=rows[0])
        table.writeheader()
        table.writerows(rows)

original = runs("persona-seasons")
singles = []
for key, run in runs("audit-seasons").items():
    prior = [v for w in original[key]["weeks"] for v in w["releases"]]
    assert len(prior) == len(run["releaseAudit"]) == 2
    for i, (old, row) in enumerate(zip(prior, run["releaseAudit"]), 1):
        assert (old["id"],old["sales"],old["expected"]) == (row["id"],row["actual"],row["expected"])
        singles.append(dict(seed=key[0],player=key[1],favorite=run["name"],release=i,**row,
                            ratio=row["actual"]/row["expected"], gap_to_80pct=round(0.8*row["expected"]-row["actual"],2)))
write("persona-64-single-sales", singles)

baseline, fixed, follow = map(runs, ["persona-adaptive","audit-adaptive","audit-adaptive-follow"])
events, summary = [], []
for key, r in fixed.items():
    f=follow[key]
    planned = [w for w in baseline[key]["weeks"] if w.get("live")]
    assert len(r["weeks"]) == len(f["weeks"]) == 52
    assert len(planned) == len(r["showAudit"]) == len(f["showAudit"])
    counts=dict(fixed=0, paired=0, season=0)
    for old, left, right in zip(planned,r["showAudit"],f["showAudit"]):
        a,b,c=left["settled"],left["alternative"],right["settled"]
        assert old["week"]==left["week"]==right["week"]
        assert old["live"]["ids"]==a["actual"] and old["live"]["status"]==a["status"]
        assert a["size"]==b["size"]==c["size"] and a["cast"]==b["cast"]
        record=dict(seed=key[0],player=key[1],favorite=r["name"],week=old["week"],size=a["size"])
        for tag,x in zip(counts, [a,b,c]):
            counts[tag]+=int(x["appeared"])
            for col in ["date","requested","appeared","status","cast","actual","reasons"]:
                val=x[col]
                record[tag+"_"+col]="|".join(val) if isinstance(val,list) else val
        events.append(record)
    summary.append(dict(seed=key[0],player=key[1],favorite=r["name"],shows=len(planned),**counts,
                        direct_gain=counts["paired"]-counts["fixed"],season_gain=counts["season"]-counts["fixed"]))
write("persona-show-date-events",events)
write("persona-show-date-summary",summary)
