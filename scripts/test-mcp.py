"""Loopback and stdio tests. Pass private API, MCP and seed binary paths in order."""
import json
import os
from pathlib import Path
import runpy
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time

base = runpy.run_path(str(Path(__file__).with_name('test-api.py')))
META = {'io.modelcontextprotocol/protocolVersion': '2026-07-28',
        'io.modelcontextprotocol/clientCapabilities': {}}


def request(method, **params):
    return dict(jsonrpc='2.0', id=11, method=method, params=params)


def initialize(version):
    return request('initialize', protocolVersion=version, clientInfo=dict(name='test', version='1'), capabilities={})


def exercise(c, config):
    c.call('/api/auth/session', 201, {})
    c.headers['Cookie'] = c.last['Set-Cookie'].split(';')[0]
    c.headers['X-CSRF-Token'] = c.call('/api/auth/csrf')['csrf']
    route = '/api/credentials'
    def credential(mode, allow):
        scopes = ['mcp:read'] + (['mcp:code'] if mode == 'code' else [])
        tools = dict(allowlist=allow, experimental=[], allExperimental=False)
        row = c.call(route, 201, dict(kind='mcp_credential', label='fixture', scopes=scopes, mode=mode, toolConfig=tools))
        return row['secretOnce'], route + '/' + row['credential']['id']

    token, detail = credential('direct', [])
    def rpc(body):
        return c.call('/mcp', data=body, token=token)
    def call(name, **args):
        result = rpc(request('tools/call', name=name, arguments=args))
        assert 'result' in result, result.get('error')
        return result['result']['structuredContent']
    def names():
        return [t['name'] for t in rpc(request('tools/list', _meta=META))['result']['tools']]

    assert rpc(initialize('2025-11-25'))['result']['protocolVersion'] == '2025-11-25'
    assert rpc(request('server/discover', _meta=META))['result']['resultType'] == 'complete'
    assert rpc(request('ping', _meta=META))['error']['code'] == -32601
    assert rpc(request('ping'))['result'] == {}
    assert len(names()) == 7
    assert call('get-upgrade-guide',libraryId='/vercel/next.js',fromVersion='14.0.0',toVersion='15.0.0')['upgrades']['guide']['changes'][0]['summary'] == 'cache changed'
    assert call('plan-upgrade',libraryId='/vercel/next.js',fromVersion='14.0.0')['upgrades']['preview']['findings'] == ['cache changed']
    assert call('plan-upgrade',libraryId='/vercel/next.js',fromVersion='14.0.0')['upgrades']['preview']['applyAvailable'] is False
    assert call('get-upgrade-guide',libraryId='/vercel/next.js',fromVersion='14.0.0',page=0)['credits']['used'] == 0
    c.call('/mcp',403,request('tools/call',name='execute',arguments={'code':'return 1'}),token=token)
    assert call('resolve-composition',manifests=[dict(path='package.json', ecosystem='npm',content='{"dependencies":{"react":"18.3.1"}}')])['composition']['edges']
    assert rpc(request('tools/call', name='grep-code', arguments={}))['error']['message'] == 'tool_disabled'
    assert call('search', query=33)['error']['code'] == 'invalid_arguments'
    assert call('search', query='routes', allExperimental=True)['credits']['used'] == 0
    assert call('resolve-library-id', libraryName='React', question='hooks')['libraryId'] == '/facebook/react'
    start = time.monotonic()
    docs = call('query-docs', context7CompatibleLibraryID='/facebook/react', userQuery='cleanup')
    print('direct ms/bytes', round((time.monotonic()-start)*1000), len(json.dumps(docs)))
    assert docs['citations'] and docs['docs']['snippets']
    assert call('get-dependents', libraryId='/facebook/react')['dependents']['dependents'][0]['relationKind'] == 'peer'
    assert call('resolve-composition', packages=['react'])['composition']
    assert call('resolve-composition', workspace=config['VESSEL_ALLOWED_ROOTS'])['composition']
    assert call('resolve-composition', workspace='/outside')['error']['code'] == 'workspace_path_denied'
    tools = dict(allowlist=['diff-code'], experimental=['source-code'], allExperimental=False)
    c.call(detail+'/config', data=dict(mode='direct', scopes=['mcp:read'], toolConfig=tools), method='PUT')
    assert len(names()) == 7 and 'search' not in names()
    repo = '/vercel/swr'
    assert call('grep-code', repo=repo, pattern='return [0-9]')['code']['entries'][0]['line'] == 2
    assert call('grep-code', repo=repo, pattern='return', glob='!**/*.ts')['code']['entries'] == []
    assert call('glob-code', repo=repo, sha='aaaaaaa', commit='bbbbbbb')['error']['code'] == 'invalid_arguments'
    page = call('read-code', repo=repo, file_path='src/a.ts', limit=1)
    assert page['citations'][0]['commit'] == page['code']['commit']
    offset = int(page['paging']['nextCursor'])
    assert call('read-code', repo=repo, file_path='src/a.ts', offset=offset)['code']['entries'][0]['line'] == 2
    assert call('glob-code', repo=repo, pattern='**/*.ts')['code']['entries'][0]['path'] == 'src/a.ts'
    assert call('read-code', repo=repo, file_path='src/a.ts#L2-L2')['code']['entries'][0]['text'].strip() == 'return 2'
    assert call('read-code', repo=repo, file_path='src/a.ts', limit=1)['paging']['truncated']
    assert call('find-symbol', repo=repo, operation='outline')['code']['entries'][0]['symbol'] == 'useSWR'
    assert call('diff-code', repo=repo, base='2.0.0', view='name-status')['code']['entries'][0]['change'] == 'modified'
    assert call('read-code', repo=repo, file_path='missing')['error']['code'] == 'source_not_searchable'
    assert call('glob-code', repo=repo, version='1.0.0')['error']['code'] == 'preparing'
    assert call('glob-code', repo=repo, version='9')['error']['code'] == 'version_not_found'
    assert call('glob-code', repo='/facebook/react')['error']['code'] == 'source_not_indexed'
    frames = [initialize('2025-06-18'),dict(jsonrpc='2.0',method='notifications/initialized'),request('ping'),
              request('tools/list'),request('tools/call', name='query-docs',arguments=dict(libraryID='react',question='cleanup'))]
    frames.append(request('tools/call',name='search',arguments={'query':'test'}))
    stream = subprocess.run([sys.argv[2]], env=config | dict(VESSEL_MCP_API_KEY=token),
        input=''.join(json.dumps(f)+'\n' for f in frames), capture_output=True, text=True, timeout=10, check=True)
    assert token not in stream.stdout + stream.stderr
    replies = [json.loads(line) for line in stream.stdout.splitlines()]
    assert replies.pop()['error']['message'] == 'tool_disabled'
    out = [reply['result'] for reply in replies]
    assert len(out) == 4 and out[0]['protocolVersion'] == '2025-06-18' and len(out[2]['tools']) == 7
    assert 'Source:' in out[3]['content'][0]['text']
    c.call(detail, method='DELETE')
    c.call('/mcp',401,request('tools/list'),token=token)
    token, _ = credential('code', ['get-dependents'])
    assert names() == ['docs','search','execute']
    assert len(call('docs')['methods']) == 3
    assert call('search', query='grep')['methods'] == []
    start = time.monotonic()
    result = call('execute', code='console.log("ok");return (await vessel.getDependents({libraryId:"/facebook/react"})).dependents')
    print('execute ms/bytes', round((time.monotonic()-start)*1000), len(json.dumps(result)))
    assert result['status'] == 'ok', result.get('error')
    assert result['result']['dependents'][0]['relationKind'] == 'peer'
    assert result['credits']['used'] == 2 and result['logs'] == ['ok']
    before = c.call('/api/usage')['usage']['creditsUsed']
    for code in ['throw Error()', 'return "x".repeat(65536)', 'while(true){}',
                 'for(let i=0;i<65;i++) vessel.getDependents({})']:
        assert call('execute',code=code)['credits']['used'] == 0
    assert c.call('/api/usage')['usage']['creditsUsed'] == before
    with sqlite3.connect(config['VESSEL_DB_PATH']) as db:
        for table, count in [('code_indexes', 2), ('snapshots', 7), ('ingestion_jobs', 0), ('plan_files', 0)]:
            assert db.execute('SELECT COUNT(*) FROM ' + table).fetchone()[0] == count
        db.execute("UPDATE credentials SET expires_at='2000-01-01T00:00:00Z'")
    c.call('/mcp',401,request('tools/list'),token=token)
    print(c.count, 'loopback requests and', len(out), 'stdio replies passed')


def run(root):
    c = base['Client'](base['free_port']())
    config = dict(PATH=os.environ['PATH'], HOME=root, VESSEL_DEPLOYMENT_PROFILE='local',
        VESSEL_DB_PATH=root+'/fixture.db',VESSEL_API_ADDR='127.0.0.1', VESSEL_API_PORT=str(c.port),
        VESSEL_PUBLIC_ORIGIN=c.origin, VESSEL_ALLOWED_ROOTS=root, VESSEL_MCP_BUN=shutil.which('bun'),
        VESSEL_MCP_SANDBOX=str(Path(__file__).resolve().parents[1]/'packages/mcp-sandbox/runner.ts'))
    Path(root,'package.json').write_text('{"dependencies":{"react":"18.3.1"}}')
    subprocess.run([sys.argv[3]], env=config|dict(VESSEL_TEST_MCP_FIXTURE=config['VESSEL_DB_PATH']),check=True)
    with sqlite3.connect(config['VESSEL_DB_PATH']) as db:
        db.execute("""INSERT INTO change_events(visibility,scope_key,library_id,from_version,to_version,
                   change_kind,breaking,summary,evidence,citation,created_at)
                   SELECT visibility,scope_key,id,'14.0.0','15.0.0','behavior',1,'cache changed',
                   'cache note','docs/caching.md',created_at FROM libraries WHERE canonical_id='/vercel/next.js'""")
        db.execute("""INSERT INTO library_versions(visibility,scope_key,library_id,raw_version,
                   normalized_version,is_latest,is_prerelease,created_at)
                   SELECT visibility,scope_key,id,'1.0.0','1.0.0',0,0,created_at FROM libraries
                   WHERE canonical_id='/vercel/swr'""")
    with open(root+'/log','wb') as log:
        server = subprocess.Popen([sys.argv[1]],cwd=root,env=config,stdout=log,stderr=log)
        try:
            subprocess.run(['curl','--noproxy','*','-fs','--retry','8','--retry-delay','1','--retry-connrefused',c.origin+'/api/healthz'],stdout=subprocess.DEVNULL,check=True)
            exercise(c, config)
        finally:
            server.terminate()
            server.wait(timeout=12)
    assert 'vsm_' not in Path(root,'log').read_text()


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as directory:
        run(directory)
