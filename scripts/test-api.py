"""Run with python3 scripts/test-api.py /absolute/path/to/vessel-api.

Uses a disposable SQLite DB, or an isolated Postgres database when VESSEL_TEST_PG_URL is set.
Never log query strings, request/response bodies or credential values on failure.
"""
import http.client
import json
import os
import sqlite3
import tempfile
from pathlib import Path
from time import monotonic
from urllib.parse import parse_qs, urlencode, urlsplit

from api_catalog import catalog, jobs, validate, validated
from api_runtime import configure, expiry, free_port, hosted, lifecycle, serve


class Client:
    def __init__(self, port):
        self.port = port
        self.origin = f'http://127.0.0.1:{port}'
        self.headers = {'Origin': self.origin}
        self.count = 0

    def call(self, path, status=200, data=None, method=None, form=False, token=None, **extra):
        original = data
        headers = self.headers | extra
        if token is not None:
            headers = {'Authorization': 'Bearer ' + token}
        if data is not None:
            headers['Content-Type'] = 'application/x-www-form-urlencoded' if form else 'application/json'
            data = urlencode(data) if form else json.dumps(data)
        conn = http.client.HTTPConnection('127.0.0.1', self.port, timeout=15)
        verb = method or ('POST' if data is not None else 'GET')
        started = monotonic()
        conn.request(verb, path, data, headers)
        response = conn.getresponse()
        self.last = response.headers
        raw = response.read()
        conn.close()
        self.elapsed = (monotonic()-started)*1000
        label = f'{verb} {path.split("?")[0]}: {response.status}'
        try:
            payload = json.loads(raw)
        except ValueError:
            raise AssertionError(label + ' malformed JSON') from None
        if status != response.status:
            error = payload.get('error', {})
            code = error.get('code') if isinstance(error, dict) else error
            raise AssertionError(f'{label} expected {status}, error={code}')
        if 'requestId' in payload:
            assert payload['requestId'] == self.last['X-Request-Id'], label
        validate(path,verb,original,payload,status)
        self.count += 1
        return payload


def oauth(c, client, redirect, deny_only=False):
    call = c.call
    verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
    authorize = {'response_type': 'code', 'client_id': client, 'redirect_uri': redirect,
                     'code_challenge': 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
                     'code_challenge_method': 'S256', 'scope': 'mcp:read', 'state': 'test state', 'resource': c.origin + '/mcp'}

    def start(status=302, **changes):
        return call('/oauth/authorize?' + urlencode(authorize | changes), status)

    start(400, redirect_uri=redirect + 'x')
    assert not c.last.get('Location')
    start(resource=c.origin + '/wrong')
    assert 'invalid_target' in c.last['Location']
    start(scope='openid')
    assert 'invalid_scope' in c.last['Location']

    def decide(action):
        request_id = start()['request_id']
        assert c.last['Location'].endswith('/connect/authorize?request_id=' + request_id)
        route = '/api/oauth/consent'
        pending = call(route + '?request_id=' + request_id)
        assert pending['client_id'] == client
        assert 'read-code' in pending['permitted_tools'] and 'read-code' not in pending['default_tools']
        body = {'request_id': request_id, 'action': action}
        if action == 'approve':
            body['tool_config'] = {'allowlist': ['read-code'],'experimental': [],'allExperimental': False}
        call(route, 403, body, **{'X-CSRF-Token': 'wrong'})
        result = call(route, data=body)
        call(route, 400, body)
        query = parse_qs(urlsplit(result['redirect_url']).query)
        assert query['iss'] == [c.origin] and query['state'] == ['test state']
        return query

    if client == 'configured':
        settings = '/api/admin/settings'
        call(settings, data={'allowedExperimentalTools':['grep-code']}, method='PUT')
        rid = start()['request_id']
        route = '/api/oauth/consent'
        choices = call(route + '?request_id=' + rid)['permitted_tools']
        assert 'grep-code' in choices and 'read-code' not in choices
        call(route, 400, {'request_id':rid, 'action':'approve', 'tool_config':{'allowlist':['read-code']}})
        call(route, data={'request_id':rid, 'action':'deny'})
        call(settings, data={'allowedExperimentalTools':None}, method='PUT')
    assert decide('deny')['error'] == ['access_denied']
    if deny_only:
        return

    def exchange():
        code = decide('approve')['code'][0]
        body = {'grant_type': 'authorization_code', 'client_id': client, 'redirect_uri': redirect,
                    'code': code, 'code_verifier': verifier, 'resource': c.origin + '/mcp'}
        assert call('/oauth/token', 400, body | {'code_verifier': 'z' * 43}, form=True)['error'] == 'invalid_grant'
        assert call('/oauth/token', 400, body | {'resource': c.origin}, form=True)['error'] == 'invalid_target'
        result = call('/oauth/token', data=body, form=True)
        assert result['expires_in'] == 900 and 'no-store' in c.last['Cache-Control']
        assert call('/oauth/token', 400, body, form=True)['error'] == 'invalid_grant'
        return result

    tokens = exchange()
    rpc(c, tokens['access_token'])
    refresh = {'grant_type': 'refresh_token', 'client_id': client, 'refresh_token': tokens['refresh_token']}
    rotated = call('/oauth/token', data=refresh, form=True)
    assert rotated['refresh_token'] != tokens['refresh_token']
    rpc(c, rotated['access_token'])
    assert call('/oauth/token', 400, refresh, form=True)['error'] == 'invalid_grant'
    rpc(c, rotated['access_token'], 401)
    tokens = exchange()
    for _ in range(2):
        call('/oauth/revoke', data={'client_id': client, 'token': tokens['refresh_token']}, form=True)
    rpc(c, tokens['access_token'], 401)
    grants = [x for x in call('/api/credentials')['credentials']
              if x['kind'] == 'mcp_oauth_grant' and x['clientId'] == client]
    assert grants and grants[0]['status'] == 'active'
    assert grants[0]['createdAt'] and 'read-code' in grants[0]['effectiveTools'] and 'diff-code' not in grants[0]['effectiveTools']
    detail = '/api/credentials/' + grants[0]['id']
    call(detail+'/config',403,{'toolConfig': {'allowlist': ['diff-code'],'experimental': [],'allExperimental': False}},method='PUT')
    call(detail, method='DELETE')
    assert any(x['id'] == grants[0]['id'] and x['status'] == 'revoked'
               for x in call('/api/credentials')['credentials'])


def rpc(c, token, status=200, method='initialize'):
    result = c.call('/mcp', status, {'jsonrpc': '2.0', 'id': 1, 'method': method}, token=token)
    if status == 200:
        assert result['error']['code'] == -32601
    else:
        assert 'resource_metadata=' in c.last['WWW-Authenticate']


def exercise(c, redirect):
    call = c.call
    assert call('/api/readyz')['writable']
    assert call('/.well-known/oauth-authorization-server')['client_id_metadata_document_supported']
    assert call('/.well-known/oauth-protected-resource/mcp')['resource'] == c.origin + '/mcp'
    call('/api/healthz', 405, {})
    assert 'GET' in c.last['Allow']
    for name in ('apply', 'verify', 'rollback'):
        call('/api/upgrade/' + name, 404, {})
    session = '/api/auth/session'
    call(session, 403, {}, Origin='https://example.org')
    call(session, 400, {'returnTo': '//example.org'})
    call(session, 201, {})
    cookie = c.last['Set-Cookie']
    assert 'HttpOnly' in cookie and 'SameSite=Lax' in cookie and 'Path=/' in cookie
    c.headers['Cookie'] = cookie.split(';')[0]
    call(session, 401, Cookie=c.headers['Cookie'] + 'x')
    assert call(session)['session']['csrfRequired']
    call(session, 403, method='DELETE')
    c.headers['X-CSRF-Token'] = call('/api/auth/csrf')['csrf']
    route = '/api/credentials'
    for invalid in ('2099-01-01 00:00:00', 'bad', False, 123):
        call(route, 400, {'kind': 'api_token', 'label': 'invalid', 'expiresAt': invalid})
    for kind in ('api_token', 'mcp_credential'):
        result = call(route, 201, {'kind': kind, 'label': 'client'})
        secret = result['secretOnce']
        detail = route + '/' + result['credential']['id']
        assert secret not in json.dumps(call(route)) and secret not in json.dumps(call(detail))
        call(detail + '/config',data={'toolConfig': {'allowlist':['search']}},method='PUT')
        call(detail + '/config')
        call(detail + '/config', data={'mode': 'direct'}, method='PUT')
        if kind == 'api_token':
            call('/api/usage', token=secret)
            call('/api/admin/audit', 403, token=secret)
            rpc(c, secret, 401)
        else:
            rpc(c, secret)
            rpc(c, secret, 403, 'code')
            call('/mcp?access_token=forbidden', 401, {}, token=secret)
        call(detail, method='DELETE')
        rpc(c, secret, 401)
        call('/api/usage', 401, token=secret)
    registration = {'client_name': 'Native', 'redirect_uris': [redirect], 'token_endpoint_auth_method': 'none'}
    call('/oauth/register', 400, registration | {'grant_types': ['authorization_code', 'urn:ietf:params:oauth:grant-type:device_code']})
    if os.getenv('VESSEL_TEST_VSCODE_CIMD') == '1':
        oauth(c, 'https://vscode.dev/oauth/client-metadata.json', 'http://127.0.0.1:33418/', deny_only=True)
    client = call('/oauth/register', 201, registration)['client_id']
    oauth(c, client, redirect)
    oauth(c, 'configured', redirect)
    call('/api/search?q=test')
    missing=call('/api/composition/resolve', data={'requested': ['react@18.0.0']})
    assert missing['status']=='not_found' and missing['warnings']
    composition = '/api/composition/resolve'
    call(composition, 403, {'workspace': c.workspace + '-sibling'})
    call(composition, 403, {'workspace': c.workspace + '/linked'})
    call(composition, data={'workspace': c.workspace})
    manifest = {'path': 'package.json', 'ecosystem': 'npm', 'content': '{}'}
    call(composition, 413, {'manifests': [manifest] * 65})
    call(composition, 413, {'manifests': [manifest | {'content': 'x' * 262145}]})
    call('/api/upgrade/plan-preview',404,{'targetLibrary':'react'})
    catalog(c)
    call('/api/libraries/missing', 400)
    call('/api/catalog/example/missing', 404)
    call('/api/jobs', 403, {'kind': 'index'}, **{'X-CSRF-Token': 'wrong'})
    job = jobs(c)
    assert call('/api/jobs/' + job['id'])['id'] == job['id']
    for action in ['pause', 'drain', 'resume']:
        call('/api/admin/jobs/' + action, data={})
    for path in ['audit', 'diagnostics', 'settings', 'sources', 'jobs']:
        call('/api/admin/' + path)
    src = '/api/admin/sources'
    saved = call(src, 201, {'kind': 'registry', 'rawLocator': 'npm/react'})
    item = src + '/' + saved['id']
    call(item, data={'crawlProfile': 'quick'}, method='PUT')
    assert call(item)['crawlProfile'] == 'quick'
    assert call(item + '/test', data={})['details']['fetched'] is False
    for action in ('disable', 'enable'):
        call(item + '/' + action, data={})
        assert call(item)['enabled'] == (action == 'enable')
    call('/api/admin/jobs/cancel', data={'ids': [job['id']]})
    assert call('/api/jobs/' + job['id'])['status'] == 'cancelled'
    lifecycle(c)
    settings = '/api/admin/settings'
    call(settings, data={'apiKeysEnabled': False}, method='PUT')
    assert not call(settings)['apiKeysEnabled']
    call(route, 403, {'kind': 'api_token', 'label': 'disabled'})
    assert len(call('/api/admin/audit')['audit']) >= 8
    previous = c.headers['Cookie']
    call(session, 201, {})
    c.headers['Cookie'] = c.last['Set-Cookie'].split(';')[0]
    call(session, 401, Cookie=previous)
    call(session, 403, method='DELETE')
    c.headers['X-CSRF-Token'] = call('/api/auth/csrf')['csrf']
    call(session, method='DELETE')
    call(session, 401)


def run(root):
    c = Client(free_port())
    redirect = 'http://127.0.0.1:8599/callback'
    config = {'PATH': os.environ['PATH'], 'HOME': root, 'VESSEL_DEPLOYMENT_PROFILE': 'local',
                  'VESSEL_API_ADDR': '127.0.0.1', 'VESSEL_API_PORT': str(c.port), 'VESSEL_PUBLIC_ORIGIN': c.origin,
                  'VESSEL_DB_PATH': root + '/fixture.db', 'VESSEL_PRE_REGISTERED_CLIENTS': json.dumps([
                      {'client_id': 'configured', 'client_name': 'Configured', 'redirect_uris': [redirect]}])}
    c.db = config["VESSEL_DB_PATH"]
    c.workspace = root + '/workspace'
    Path(c.workspace).mkdir()
    Path(c.workspace, 'linked').symlink_to(root)
    Path(c.workspace, 'package.json').write_text('{"dependencies":{"react":"18.0.0"}}')
    config['VESSEL_ALLOWED_ROOTS'] = c.workspace
    pg = os.getenv('VESSEL_TEST_PG_URL')
    if pg:
        config.update(VESSEL_DB_BACKEND='postgres', VESSEL_PG_URL=os.environ['VESSEL_TEST_PG_APP_URL'],
                      VESSEL_PG_MIGRATE_URL=pg, VESSEL_PG_APP_ROLE=os.environ['VESSEL_TEST_PG_APP_ROLE'])
    with open(root + '/log', 'wb') as log:
        configure(c,config,root,log)
        with serve(c,config,root,log):
            exercise(c, redirect)
            expiry(c)
            if not pg:
                with sqlite3.connect(config['VESSEL_DB_PATH']) as db:
                    assert 'vsm_' not in db.execute('SELECT secret_hash FROM credentials LIMIT 1').fetchone()[0]
                    assert not db.execute("SELECT 1 FROM oauth_cimd_cache WHERE client_id = 'https://vscode.dev/oauth/client-metadata.json'").fetchone()
                    db.execute('DROP TABLE usage_ledger')
                assert not c.call('/api/readyz', 503)['ok']
        hosted(c)
    logs = Path(root, 'log').read_text()
    assert all(x not in logs for x in ('vses_', 'vsm_', 'vsl_', 'access_token=', 'code_verifier'))
    print('Schema checks:', validated)
    print('Postgres' if pg else 'SQLite', c.count, 'HTTP assertions passed; clean shutdown')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as directory:
        run(directory)
