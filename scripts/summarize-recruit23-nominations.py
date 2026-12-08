"""Report paired 52-week seasons and individual release selection records."""
import csv
import json
from pathlib import Path
from collections import Counter
from statistics import mean

root=Path(__file__).resolve().parents[1]/'artifact'
def read(name):
    return [json.loads(s) for s in (root/name).read_text(encoding='utf8').splitlines()]
previous={(r['seed'],r['player']):r for r in read('recruit23-trial.jsonl') if r['rotate']}
runs=read('recruit23-nomination-trial.jsonl')
assert len(runs)==22
summary, releases=[],[]
for a,b in zip(runs[::2],runs[1::2]):
    key=(a['seed'],a['player'])
    old=previous[key]
    assert key==(b['seed'],b['player']) and not a['reselect'] and b['reselect']
    assert len(a['weeks'])==len(b['weeks'])==52
    assert [w['trainee'] for w in a['weeks']]==[w['trainee'] for w in b['weeks']]
    assert [e['id'] for e in a['selections']]==[e['id'] for e in b['selections']]
    for r in [a,b]:
        seen=Counter()
        for e in r['selections']:
            ids=[i for i in e['selected'] if i.startswith('research_')]
            no_growth={v['id']:v['selected'] for v in e['withoutOwnGrowth']}
            needed=[i for i in ids if not no_growth[i]]
            recruits=lambda seq:'|'.join(r['names'][i]+' ['+i+']' for i in seq)
            releases.append(dict(seed=key[0],player=key[1],reselect=r['reselect'],week=e['week'],project=e['id'],nominees='|'.join(e['nominees']),
                                 actual='|'.join(e['selected']),recruits=recruits(ids),growth_decisive=recruits(needed),injury_decisive=recruits([i for i in ids if i not in e['withoutSeniorInjuries']])))
            seen.update(dict(selected=len(ids),growth=len(needed),nominated=sum(i in e['nominees'] for i in ids)))
        summary.append(dict(seed=key[0],player=key[1],reselect=r['reselect'],projects=len(r['selections']),**seen,
                            final23=sum(i.startswith('research_') for i in r['finalIds']),power=r['power'],ending=r['ending'],**r['checks']))
    print(key[0],key[1],old['power'],a['power'],b['power'],b['ending'],old['weeks']==a['weeks'] and old['selections']==a['selections'])
for mode in (False,True):
    g=[s for s in summary if s['reselect']==mode]
    print(mode,{k:sum(s[k] for s in g) for k in ['projects','selected','nominated','growth','final23','funds','fanTrust','coreFans','squadPower']},mean(s['power'] for s in g),Counter(s['ending'] for s in g))
for name,rows in [('summary',summary),('singles',releases)]:
    with (root/f'recruit23-nomination-{name}.csv').open('w',newline='',encoding='utf-8-sig') as f:
        writer=csv.DictWriter(f,fieldnames=rows[0]);writer.writeheader();writer.writerows(rows)
