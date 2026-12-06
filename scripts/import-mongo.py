"""Translate complete, canonical Extended JSON mongoexport files into private SQL on stdout."""
import hashlib,json,pathlib,sys
root=pathlib.Path(sys.argv[1])
if {p.stem for p in root.glob('*.jsonl')} != {'users','knowledgeprofiles','chathistories'}: raise ValueError('Unexpected source collections')
def quote(x): return "'"+x.replace("'","''")+"'"
for name in ('users','knowledgeprofiles','chathistories'):
    f=root/(name+'.jsonl')
    ids=set()
    with f.open() as stream:
        for line in stream:
            d=json.loads(line); i=d['_id']['$oid']
            assert len(i)==24 and all(c in 'abcdef0123456789' for c in i) and i not in ids
            ids.add(i)
            raw=json.dumps(d,ensure_ascii=False,separators=(',',':'))
            print('INSERT INTO documents(collection,id,doc,imported) VALUES('+','.join(map(quote,(name,i,raw)))+',1);')
    print(name,len(ids),hashlib.sha256(f.read_bytes()).hexdigest(),file=sys.stderr)
