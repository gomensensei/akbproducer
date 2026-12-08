"""Summarize each completed hard-mode run, including early endings."""
import csv
import json
from pathlib import Path

folder = Path(__file__).resolve().parents[1] / "artifact"
rows = []
for cohort in ("seasons", "adaptive", "finale"):
    runs = [json.loads(line) for line in (folder / f"persona-{cohort}.jsonl").read_text(encoding="utf8").splitlines()]
    assert len({(run["seed"], run["profile"]["name"]) for run in runs}) == 32
    for run in runs:
        weeks = run["weeks"]
        assert len(run["counts"]) == 10 and set(run["counts"].values()) == {len(weeks)}
        oshi = run["oshi"]
        shows = [w["live"] for w in weeks if w.get("live")]
        releases = [s for w in weeks for s in w.get("releases", [])]
        rows.append(dict(cohort=cohort, seed=run["seed"], player=run["profile"]["name"], favorite=run["name"], member_id=oshi,
                         weeks=len(weeks), ending=run["ending"], trust=round(weeks[-1]["trust"], 2), funds=weeks[-1]["funds"],
                         **{"passed_"+key:value for key,value in run["checks"].items()},
                         favorite_lead_weeks=sum(w.get("lead")==oshi for w in weeks),
                         theater_bookings=len(shows), favorite_theater_appearances=sum(oshi in s["ids"] and s["status"]!="cancelled" for s in shows),
                         shoots_booked_for_favorite=sum(w["actions"].get("media")==oshi for w in weeks),
                         releases=len(releases), favorite_center_releases=sum(s["center"]==oshi for s in releases),
                         copies_sold=sum(s["sales"] for s in releases)))
with (folder / "persona-summary.csv").open("w", encoding="utf-8-sig", newline="") as out:
    writer = csv.DictWriter(out, fieldnames=rows[0])
    writer.writeheader()
    writer.writerows(rows)
