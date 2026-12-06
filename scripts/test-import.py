import json,pathlib,sqlite3,subprocess,sys,tempfile
root=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    p=pathlib.Path(tmp)
    for i,name in enumerate(('users','chathistories','knowledgeprofiles')):
        original={'_id':{'$oid':str(i)*24},'datetime':{'$date':{'$numberLong':'123456789'}},'test':"Elly’s 'test'\nline",'long':{'$numberLong':'9007199254740993'}}
        (p/(name+'.jsonl')).write_text(json.dumps(original)+'\n')
    sql=subprocess.check_output([sys.executable,root/'scripts/import-mongo.py',p],text=True)
    db=sqlite3.connect(':memory:');
    for m in sorted((root/'migrations').glob('*.sql')):db.executescript(m.read_text())
    db.executescript(sql);assert db.execute('select count(*) from documents where imported=1').fetchone()==(3,)
    dump=p/'d1.sql';dump.write_text('\n'.join(db.iterdump()))
    subprocess.run([sys.executable,root/'scripts/check-parity.py',p,dump],check=True)
