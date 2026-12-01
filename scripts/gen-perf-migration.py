#!/usr/bin/env python3
"""Generates the policy section of migration 10 from the live policy definitions (see the header comment it writes)."""
import json,re,sys
pol=json.load(open(sys.argv[1])); outpath=sys.argv[2]
rules=[
 (r'can_view_student\(([\w.]+)\)', r'(\1 IN (SELECT visible_students()))'),
 (r'in_batch\(([\w.]+)\)',          r'(\1 IN (SELECT my_batches()))'),
 (r'teaches_batch\(([\w.]+)\)',     r'(\1 IN (SELECT taught_batches()))'),
 (r'is_admin\(\)',                  r'(SELECT is_admin())'),
 (r'my_student_id\(\)',             r'(SELECT my_student_id())'),
 (r'my_teacher_id\(\)',             r'(SELECT my_teacher_id())'),
 (r"has_role\(('[^']*'::\w+)\)",    r'(SELECT has_role(\1))'),
 (r'auth\.uid\(\)',                 r'(SELECT auth.uid())'),
]
def tx(s):
    if s is None: return None
    for a,b in rules: s=re.sub(a,b,s)
    return s
out=[]
for p in pol:
    q,w=tx(p['q']),tx(p['w'])
    if q==p['q'] and w==p['w']: continue
    parts=[]
    if q is not None: parts.append(f"using ({q})")
    if w is not None: parts.append(f"with check ({w})")
    out.append(f'alter policy "{p["n"]}" on public.{p["t"]} {" ".join(parts)};')
open(outpath,'w').write('\n'.join(out)+'\n'); print('policies total',len(pol),'rewritten',len(out))
