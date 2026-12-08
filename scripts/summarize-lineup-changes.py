"""Reconcile both paths against the archived 52-week runs and cross-score their casts."""
import csv
import json
from pathlib import Path
from statistics import mean

root = Path(__file__).resolve().parents[1] / "artifact"
def load(name):
    return [json.loads(line) for line in (root/name).read_text(encoding="utf8").splitlines()]

old = {(r["seed"],r["profile"]["name"],r["rotate"]):r for r in load("persona-squad-trial.jsonl")}
audit = load("persona-lineup-evidence.jsonl")
pairs, changes = [], []
def ca(run, member):
    data = run["members"][member]
    value = data["ca"]
    assert 0 < data["pa"] <= 20
    return max(0,min(20,value))

def display(run, member):
    name = run['members'][member]['name']
    return name + '（23期研究生・遊戲生成）' if member.startswith('research_') else name

def details(run, archive, member):
    p = run["lastPlanning"]
    eligible = [r["id"] for r in p["ranks"]]
    bench = [m for m in eligible if m not in p["nominees"]]
    selected = p["selected"]
    prior = p["status"].get(member,{})
    if member not in eligible:
        reason = "、".join(k for k,yes in [("受傷",prior.get("injury",0)>0),("鎖定行程",prior.get("lock")),("已畢業",prior.get("status")=="graduated"),("未在團",not prior)] if yes)
        assert reason
    elif member in selected:
        reason = "原提名入選" if member in p["nominees"] else "按選拔分數補入"
    else:
        assert member not in p["nominees"]
        reason = "後備排名未入補位名額"
    sessions=[(w["week"],o) for w in archive["weeks"] for o in w["training"] if o["id"]==member]
    return dict(reason=reason,injury_days=prior.get("injury"),nominee=member in p["nominees"],bench_rank=bench.index(member)+1 if member in bench else "",
                vacancies=sum(m not in p["nominees"] for m in selected),score=next((r["score"] for r in p["ranks"] if r["id"]==member),""),
                year_end_ca=ca(run,member),xp_before_selection=sum(o["exp"] for week,o in sessions if week<=p["week"]),
                xp_year=sum(o["exp"] for _,o in sessions),training_ca_year=sum(o["ca"] for _,o in sessions))

assert len(audit)==44
for a,b in zip(audit[::2],audit[1::2]):
    key=a["seed"],a["player"]
    assert key==(b["seed"],b["player"]) and not a["rotate"] and b["rotate"]
    A,B=[r["lastPlanning"]["selected"] for r in (a,b)]
    for r,ids in [(a,A),(b,B)]:
        source=old[(*key,r["rotate"])]
        assert ids==source["finalIds"] and r["power"]==source["squad"]["averageAbility"]
        assert abs(mean(ca(r,m) for m in ids)-r["power"])<=.005001
    if set(A)==set(B):continue
    p,q=a["lastPlanning"],b["lastPlanning"]
    assert p["id"]==q["id"] and p["nominees"]==q["nominees"]
    fields=dict(seed=key[0],player=key[1],single=p["id"],fixed_week=p["week"],rotation_week=q["week"])
    aa,ab,ba,bb=[mean(ca(r,m) for m in ids) for r,ids in [(a,A),(a,B),(b,A),(b,B)]]
    train=((ba-aa)+(bb-ab))/2
    cast=((ab-aa)+(bb-ba))/2
    assert abs(train+cast-(bb-aa))<1e-10
    def trained(r,ids):
        return sum(o['ca'] for w in old[(*key,r['rotate'])]['weeks'] for o in w['training'] if o['id'] in ids)/len(ids)
    direct=mean(trained(b,ids)-trained(a,ids) for ids in [A,B])
    out=[m for m in A if m not in B]; inside=[m for m in B if m not in A]
    pairs.append(dict(**fields,outgoing='、'.join(display(a,m) for m in out),incoming='、'.join(display(b,m) for m in inside),
                      fixed_ca_fixed_cast=aa,fixed_ca_rotation_cast=ab,rotation_ca_fixed_cast=ba,rotation_ca_rotation_cast=bb,
                      ability=train,training_direct=direct,other_ability=train-direct,cast=cast,total=bb-aa))
    for m in out+inside:
        row=dict(**fields,member_id=m,name=display(b,m),change='落選' if m in out else '補上')
        for prefix,r in [('fixed',a),('rotation',b)]:
            row.update({prefix+'_'+k:v for k,v in details(r,old[(*key,r['rotate'])],m).items()})
        changes.append(row)
assert len(pairs)==15
for name,rows in [('decomposition',pairs),('members',changes)]:
    with (root/f'squad-lineup-{name}.csv').open('w',newline='',encoding='utf-8-sig') as f:
        w=csv.DictWriter(f,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
for k in ['total','ability','cast','training_direct','other_ability']:
    print(k,mean(r[k] for r in pairs))
from collections import Counter
print(Counter((r['change'],r['fixed_reason'],r['rotation_reason']) for r in changes))
for r in pairs: print(r['seed'],r['player'],r['outgoing'],r['incoming'],*[round(r[k],4) for k in ['ability','cast','total']])
