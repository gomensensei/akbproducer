"""Summarize trainee development and test two independent selection counterfactuals."""
import csv
import json
from collections import Counter
from pathlib import Path
from statistics import mean

root=Path(__file__).resolve().parents[1]/'artifact'
runs=[json.loads(line) for line in (root/'recruit23-trial.jsonl').read_text(encoding='utf8').splitlines()]
assert len(runs)==22
summary,decisions,weekly=[],[],[]
for run in runs:
    base=dict(seed=run['seed'],player=run['player'],rotation=run['rotate'])
    totals=Counter()
    for w in run['weeks']:
        for g in w['training']:
            weekly.append(dict(**base,week=w['week'],member=g['id'],name=run['names'][g['id']],designated=w['trainee']==g['id'],**{k:g[k] for k in ('exp','ca','skills')}))
            totals.update({k:g[k] for k in ('exp','ca','skills')})
    n=inj=growth=both=0
    for e in run['selections']:
        signed=[m for m in e['status'] if m.startswith('research_')]
        absent=[m for m in e['nominees'] if not m.startswith('research_') and e['status'].get(m,{}).get('injury',0)>0]
        for m in signed:
            selected=m in e['selected']
            recovered=m in e['withoutSeniorInjuries']
            frozen=next((x for x in e['withoutOwnGrowth'] if x['id']==m),None)
            lost_without_growth=selected and frozen is not None and not frozen['selected']
            lost_without_injury=selected and not recovered
            n+=selected;inj+=lost_without_injury;growth+=lost_without_growth;both+=lost_without_growth and lost_without_injury
            decisions.append(dict(**base,week=e['week'],single=e['id'],member=m,name=run['names'][m],nominee=m in e['nominees'],selected=selected,
                                  injured_senior_nominees='|'.join(run['names'].get(i,i) for i in absent),selected_if_seniors_fit=recovered,
                                  selected_at_signing_attributes=frozen['selected'] if frozen else False,score_at_signing_attributes=frozen['score'] if frozen else '',
                                  nominee_if_seniors_fit=m in run['nominationChecks'][e['id']]['fitSeniors'],nominee_at_signing_attributes=m in run['nominationChecks'][e['id']]['frozen'] if m in e['nominees'] else '',
                                  current_score=next((x['score'] for x in e['ranks'] if x['id']==m),'')))
    summary.append(dict(**base,power=run['power'],ending=run['ending'],final_recruits=sum(m.startswith('research_') for m in run['finalIds']),selections=n,
                        injury_needed=inj,growth_needed=growth,both_needed=both,**totals,**run['checks']))
for a,b in zip(summary[::2],summary[1::2]):
    assert (a['seed'],a['player'])==(b['seed'],b['player'])
    print(a['seed'],a['player'],a['power'],b['power'],a['final_recruits'],b['final_recruits'])
for mode in [False,True]:
    rows=[r for r in summary if r['rotation']==mode]
    print(mode,mean(r['power'] for r in rows),Counter(r['ending'] for r in rows),{k:round(sum(r[k] for r in rows),3) for k in ['final_recruits','selections','injury_needed','growth_needed','both_needed','exp','ca','skills','fanTrust']})
for suffix,rows in [('summary',summary),('weekly',weekly),('selections',decisions)]:
    with (root/f'recruit23-{suffix}.csv').open('w',newline='',encoding='utf-8-sig') as f:
        writer=csv.DictWriter(f,fieldnames=rows[0]);writer.writeheader();writer.writerows(rows)
