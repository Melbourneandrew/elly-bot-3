"""Compare the source canonical JSONL and private SQL export from fresh production D1."""
import sqlite3,pathlib,sys,json
root=pathlib.Path(sys.argv[1])
conn=sqlite3.connect(':memory:')
conn.executescript(pathlib.Path(sys.argv[2]).read_text())
expected={'users','knowledgeprofiles','chathistories'}
paths={p.stem for p in root.glob('*.jsonl')}
if paths!=expected: raise ValueError('Reconcile the Mongo collection inventory before proceeding')
for name in sorted(expected):
    rows={r['_id']['$oid']:r for r in map(json.loads,(root/(name+'.jsonl')).read_text().splitlines())}
    fresh={k:json.loads(v) for k,v in conn.execute('select id,doc from documents where collection=?',(name,))}
    if conn.execute('select count(*) from documents where collection=? and imported=1',(name,)).fetchone()[0]!=len(rows): raise ValueError(name+' has missing archive markers')
    if rows!=fresh: raise ValueError(name+' differs')
    print(name,len(rows),'documents match in full')
