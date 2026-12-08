import csv
import json
from collections import Counter
from pathlib import Path

root=Path(__file__).resolve().parents[1]/'artifact'
runs=[json.loads(row) for row in (root/'persona-squad-trial.jsonl').read_text(encoding='utf8').splitlines()]
assert len(runs)==44
weekly=[]
seasons=[]
for run in runs:
    lineup=set(run['finalIds'])
    assert len(lineup)==16 and len(run['weeks'])==52
    common=dict(seed=run['seed'],player=run['profile']['name'],oshi=run['name'],rotation=run['rotate'])
    totals=Counter()
    for w in run['weeks']:
        gains=Counter()
        for row in w['training']:
            for k in ['exp','skills','ca']:
                gains[k]+=row[k]
                if row['id'] in lineup:
                    gains['squad_'+k]+=row[k]
        totals.update(gains)
        weekly.append(dict(**common,week=w['week'],trainee=w['trainee'],in_final=w['trainee'] in lineup,**gains))
    seasons.append(dict(**common,final_ids='|'.join(run['finalIds']),ending=run['ending'],power=run['squad']['averageAbility'],trust=run['weeks'][-1]['trust'],**totals))
for name,rows in [('weekly',weekly),('summary',seasons)]:
    with (root/f'squad-training-{name}.csv').open('w',newline='',encoding='utf-8-sig') as f:
        writer=csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for r in rows for k in r)))
        writer.writeheader()
        writer.writerows(rows)
for mode in [False,True]:
    g=[r for r in seasons if r['rotation']==mode]
    print(mode,dict(Counter(r['ending'] for r in g)),min(r['power'] for r in g),max(r['power'] for r in g),sum(r['power'] for r in g)/22)
    for k in ['exp','skills','ca']:
        total=sum(r[k] for r in g)
        part=sum(r['squad_'+k] for r in g)
        print(k,round(part,2),round(total,2),round(100*part/total,1))
print('higher equal lower',Counter((b['power']>a['power'])-(b['power']<a['power']) for a,b in zip(seasons[::2],seasons[1::2])))
