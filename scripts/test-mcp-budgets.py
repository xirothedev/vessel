"""Bounded tests of the actual process bridge. No database or credentials."""
import ctypes
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time

root = Path(__file__).resolve().parents[1]
bun = shutil.which('bun')
script = str(root/'packages/mcp-sandbox/runner.ts')
os.environ.update(VESSEL_MCP_BUN=bun,VESSEL_MCP_SANDBOX=script)
with tempfile.TemporaryDirectory() as tmp:
    lib = str(Path(tmp)/'bridge.so')
    subprocess.run(['cc','-shared','-fPIC',str(root/'apps/api/ffi/sandbox.c'),'-o',lib],check=True)
    bridge = ctypes.CDLL(lib)
    i64 = ctypes.c_int64
    bridge.vessel_js_open.restype = i64
    bridge.vessel_js_open.argtypes = [i64, i64]
    bridge.vessel_js_budget.argtypes = [i64]
    bridge.vessel_js_close.argtypes = [i64]
    bridge.vessel_js_turn.argtypes = [i64,ctypes.c_char_p,i64,ctypes.c_char_p,i64]
    output = ctypes.create_string_buffer(65537)
    for wall, cpu in [(500,1000),(2000,250)]:
        worker = bridge.vessel_js_open(wall,cpu)
        assert worker
        try:
            msg = b'{"methods":["search"],"code":"async () => vessel.search({})"}\n'
            n = bridge.vessel_js_turn(worker,msg,len(msg),output,len(output))
            assert n>0 and json.loads(output.raw[:n])['method']=='search'
            assert bridge.vessel_js_budget(worker)
            if wall==500:
                # Model a blocked synchronous parent operation, independent of guest CPU.
                time.sleep(0.51)
            else:
                start = time.thread_time()
                while time.thread_time()-start < 0.26:
                    sum(range(100))
            assert not bridge.vessel_js_budget(worker)
            assert bridge.vessel_js_turn(worker,b'{}\n',3,output,len(output))<0
        finally:
            bridge.vessel_js_close(worker)
    print('Parent wall and CPU deadline checks passed')
    # Test the bridge cap independently of Store latency.
    for count in (64,65):
        code = 'async () => {for(let i=0;i<%d;i++) vessel.search({});return 42}' % count
        frame = json.dumps(dict(code=code, methods=['search'])).encode()+b'\n'
        worker = bridge.vessel_js_open(2000,1000)
        assert worker
        try:
            for i in range(65):
                n = bridge.vessel_js_turn(worker,frame,len(frame),output,len(output))
                assert n>0
                result = json.loads(output.raw[:n])
                if i<64:
                    assert result['method']=='search'
                    frame = b'{}\n'
            if count==64:
                assert result['result']==42
            else:
                assert result['code']=='call_limit'
        finally:
            bridge.vessel_js_close(worker)
    print('64/65 calls passed')
    for _ in range(7):
        proc = subprocess.run(['/usr/bin/time','-f','wall=%e user=%U system=%S peakKiB=%M',bun,'--no-env-file',script],
            env={},input=b'{"methods":[],"code":"async () => 42"}\n',capture_output=True,timeout=3,check=True)
        assert json.loads(proc.stdout)['result']==42
        print(proc.stderr.decode().strip())
