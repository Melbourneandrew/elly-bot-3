"""Run only against private Elly staging, with test-only secrets from environment."""
import json,os,http.cookiejar,urllib.request,urllib.error
host='https://elly-staging.melbourneandrew.workers.dev'
jar=http.cookiejar.CookieJar()
opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
def req(path,body=None,expected=200,gate=True):
    headers={'User-Agent':'Elly-Deployment/1.0','Origin':host}
    if gate: headers['Authorization']='Bearer '+os.environ['STAGING_KEY']
    data=None
    if body is not None:
        headers['Content-Type']='application/json'
        data=json.dumps(body).encode()
    r=urllib.request.Request(host+path,headers=headers,data=data)
    try: resp=opener.open(r,timeout=60)
    except urllib.error.HTTPError as exc: resp=exc
    with resp:
        assert resp.status==expected,(path,resp.status,expected)
        return resp.read()
def data(*a,**kw):return json.loads(req(*a,**kw))
req('/',gate=False,expected=401)
assert b'<title>' in req('/') and b'<title>' in req('/admin')
assert data('/api/health')['environment']=='staging'
req('/api/knowledge',expected=401)
req('/api/clear-history',expected=401)
req('/api/login',{'username':'fixture-admin','password':'wrong'},401)
req('/api/login',{'username':'fixture-admin','password':os.environ['FIXTURE_PASSWORD']})
assert 'Cobalt Orchard' in data('/api/knowledge')['knowledgeBase']
assert 'Cobalt Orchard' in data('/api/retrieve',{'query':'garden'})[0]
r=data('/api/chat',{'message':'What is the imaginary garden named? Answer only the garden name.'})
assert 'cobalt orchard' in r['history'][-1]['content'].lower(), 'Grounding check failed'
assert len(r['history'])==2 and all(t['role'] in ('user','assistant') for t in r['history'])
req('/api/chat',{'message':'again','chatId':r['_id']},403)
s=data('/api/chat',{'message':'Repeat the name in lowercase.','chatId':r['_id'],'continuation':r['continuation']})
assert len(s['history'])==4 and s['_id']==r['_id']
history=data('/api/history'); assert len(history)>=1 and all(isinstance(x['_id'],str) and isinstance(x['initiatedAt'],str) for x in history)
assert not any(x['_id']=='333333333333333333333333' for x in history)
req('/api/login',{'username':'fixture-ordinary','password':os.environ['FIXTURE_PASSWORD']});data('/api/protected');req('/api/history',expected=403);req('/api/knowledge',expected=403)
req('/api/login',{'username':'fixture-admin','password':os.environ['FIXTURE_PASSWORD']})
req('/api/clear-history',expected=405)
print('PASS private gate, UI, health, login, access checks, synthetic retrieval, real AI grounding, conversation ownership, continuation, persisted admin history')
