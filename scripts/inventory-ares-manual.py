#!/usr/bin/env python3
"""Inventory exact upstream documentation and repository baseline. No assets or docs bodies exported."""
import argparse
from collections import Counter
from hashlib import sha256
from pathlib import Path
import csv
import json
import re
import subprocess

DOCS_PIN = '84147a4f224d106f3b1ab503a4a07bf8fed3d6ab'
ENGINE_PIN = 'c0e100cd4f3922b27348174d78614f36c27c3faa'
CATALOG = 'redalert2/src/extensions/ares/AresFeatureCatalog.ts'
TAG = re.compile(r'^(\s*)\[([^\]\n]+)\](►?)([\w.:%#?*<>-]+)\s*=')

def git(root, *args):
    return subprocess.check_output(['git','-C',str(root),*args])
def text(root,rev,p):
    return git(root,'show',rev+':'+p).decode('utf-8')
def dump_tsv(path, header, rows):
    with path.open('w',encoding='utf-8',newline='') as f:
        w=csv.writer(f, delimiter='\t',lineterminator='\n')
        w.writerow(header)
        w.writerows([cell if cell != '' else '-' for cell in row] for row in rows)
def count(items):
    return dict(sorted(Counter(items).items()))
def lookup(evidence, page, key=None):
    # Never expand a page-level claim into all its specific authored keys.
    return [item for item in evidence if item['page']==page and (key is None or key in item['keys'])]
def state(items, layer):
    entries={i[layer] for i in items if i[layer]!='unclassified'}
    if not entries: return 'unclassified'
    if len(entries)>1: return 'mixed-partial/unsupported'
    return entries.pop()

ap=argparse.ArgumentParser(description=__doc__)
ap.add_argument('--docs',type=Path,required=True)
ap.add_argument('--engine',type=Path,required=True)
ap.add_argument('--out',type=Path,required=True)
args=ap.parse_args()
for root,pin in [(args.docs,DOCS_PIN),(args.engine,ENGINE_PIN)]:
    actual=git(root,'rev-parse',pin+'^{commit}').decode().strip()
    if actual!=pin: raise ValueError('Reference revision mismatch: '+str(pin))
catalog=text(args.engine,ENGINE_PIN,CATALOG)
catalog_set=set(re.findall(r'"([^"\n]+\.rst)"',catalog.split('const DOCUMENTATION_PATHS:',1)[1].split('] as const;',1)[0]))
catalog_roots=set(re.findall(r'"([^"\n]+\.rst)"',catalog.split('const ARES_DOCUMENTATION_ROOTS =',1)[1].split('] as const;',1)[0]))
manual=sorted(p for p in git(args.docs,'ls-tree','-r','--name-only',DOCS_PIN,'_sources').decode().splitlines() if p.endswith('.txt'))
ledger=json.loads((Path(__file__).resolve().parents[1]/'docs/mod-qualification/ares-3.0/evidence.json').read_text(encoding='utf-8'))
evidence=ledger['evidence']
doc_paths={p.removeprefix('_sources/') for p in manual}
for entry in evidence:
    if entry['page'] not in doc_paths:
        raise ValueError('unknown ledger doc: '+entry['page'])
    for path in entry['baseline_files']:
        git(args.engine,'cat-file','-e',ENGINE_PIN+':'+path)
page_rows=[]; key_rows=[]; found=set()
for f in manual:
    doc=f.removeprefix('_sources/')
    body=git(args.docs,'show',DOCS_PIN+':'+f)
    lines=body.decode('utf-8').splitlines()
    kind='index/reference' if '/' not in doc or doc.endswith('/index.txt') else ('bugfix' if doc.startswith('bugfixes/') else 'feature')
    n=0
    for ln,line in enumerate(lines,1):
        m=TAG.match(line)
        if not m: continue
        whitespace,scope,link,key=m.groups()
        row_kind='reference/example candidate' if whitespace or link or kind=='index/reference' else 'declaration candidate'
        items=lookup(evidence,doc,scope+':'+key)
        found.add((doc,scope+':'+key))
        key_rows.append([doc,ln,row_kind,scope,key,
            state(items,'baseline'),state(items,'candidate'),','.join(i['id'] for i in items)])
        n+=1
    items=lookup(evidence,doc)
    page_rows.append([doc,doc.split('/')[0] if '/' in doc else 'other',kind,sha256(body).hexdigest(),
        'yes' if doc.removesuffix('.txt')+'.rst' in catalog_set else 'no',n,
        'n/a' if kind=='index/reference' else state(items,'baseline'),
        'n/a' if kind=='index/reference' else state(items,'candidate'),','.join(i['id'] for i in items)])
unknown=[(i['page'],k) for i in evidence for k in i['keys'] if (i['page'],k) not in found]
if unknown: raise ValueError('unmatched exact scope:key ledger: '+repr(unknown))
args.out.mkdir(parents=True,exist_ok=True)
dump_tsv(args.out/'pages.tsv',['path','manual_category','kind','source_sha256','exact_catalog_path','candidate_rows','baseline_page_status','candidate_page_status','evidence_ids'],page_rows)
dump_tsv(args.out/'scoped_keys.tsv',['page','source_line','kind','scope','key','baseline_scope_status','candidate_scope_status','evidence_ids'],key_rows)
missing_paths=sorted(catalog_set-{d.removesuffix('.txt')+'.rst' for d in doc_paths})
(args.out/'stale_catalog_paths.txt').write_text('\n'.join(missing_paths)+'\n')
summary={
 'docs_commit':DOCS_PIN,'engine_baseline_commit':ENGINE_PIN,
 'pages':len(page_rows),'manual_categories':count(r[1] for r in page_rows),'manual_kinds':count(r[2] for r in page_rows),
 'catalog_paths':len(catalog_set),'exact_path_matches':sum(r[4]=='yes' for r in page_rows),
 'separately_listed_catalog_roots':len(catalog_roots),
 'exact_matches_including_catalog_roots':len({d.removesuffix('.txt')+'.rst' for d in doc_paths} & (catalog_roots|catalog_set)),
 'manual_pages_not_exactly_named_by_catalog':sum(r[4]=='no' for r in page_rows),
 'baseline_page_statuses':count(r[6] for r in page_rows),'candidate_page_statuses':count(r[7] for r in page_rows),
 'scoped_candidate_occurrences':len(key_rows),'scoped_candidate_kinds':count(r[2] for r in key_rows),
 'unique_casefolded_scope_key_candidates':len({(r[3].casefold(),r[4].casefold()) for r in key_rows}),
 'baseline_scoped_statuses':count(r[5] for r in key_rows),'candidate_scoped_statuses':count(r[6] for r in key_rows),
 'evidence_ids':[i['id'] for i in evidence],
}
(args.out/'summary.json').write_text(json.dumps(summary,indent=2,sort_keys=True)+'\n')
print(json.dumps(summary,indent=2,sort_keys=True))
