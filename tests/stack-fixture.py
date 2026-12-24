"""Exercise the two real HTTP handlers with a deterministic database probe."""
import importlib.util
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from threading import Event, Thread
import time

from peers import Peers

root = Path(__file__).resolve().parents[1]


def serve(name):
    spec = importlib.util.spec_from_file_location(name, root.parent / 'omega-stack/deploy/tools/status.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    server = module.ThreadingHTTPServer(('127.0.0.1', 0), module.Handler)
    Thread(target=server.serve_forever, daemon=True).start()
    return module, server, f'http://127.0.0.1:{server.server_port}'


sys.path.insert(0, str(root.parent / 'omega-stack/deploy/tools'))
temp = TemporaryDirectory()
os.environ.update(HOSTUI_DB=temp.name + '/registry.db', HOSTUI_RUNTIME_TOKEN='runtime')
os.environ.pop('PIPELINE_HEALTH_URL', None)
os.environ.pop('HOSTUI_AIRFLOW_TASK_URL', None)
pipeline, backend, origin = serve('pipeline')
pipeline.ready = lambda: True
os.environ.update(PIPELINE_HEALTH_URL=origin + '/health', HOSTUI_DIST=str(root / 'dist'), HOSTUI_DEMO_RUN=str(root / 'src/pipeline/r1.json'),
                  HOSTUI_STACK_TOKEN='fixture', HOSTUI_VIEWER_TOKEN='viewer', HOSTUI_STACK_DIGEST=pipeline.DIGEST)
gateway, web, url = serve('gateway')
peers = Peers()
web.RequestHandlerClass = peers.attach(gateway.Handler)


def start_runtime():
    stop = Event()
    worker = Thread(target=pipeline.register, args=(url + '/v1/registrations', 'runtime', pipeline.DIGEST, stop), daemon=True)
    worker.start()
    for _ in range(100):
        if gateway.registry.snapshot()[1]:
            return worker, stop
        time.sleep(0.05)
    raise RuntimeError('Registration timed out')


worker, stop = start_runtime()
print(url, flush=True)
for command in sys.stdin:
    if command.startswith('peers '):
        peers.configure(command.strip().split(' ', 1)[1])
    elif command.strip() == 'airflow':
        os.environ['HOSTUI_AIRFLOW_TASK_URL'] = 'https://airflow.example.test/dags/R1/extract/1'
    elif command.strip() == 'deliver':
        # In-process transport for browser tests. The container trial runs real Kafka.
        assert gateway.inbox.publish(gateway.inbox.record)
    elif command.strip() == 'demote':
        os.environ.update(HOSTUI_STACK_TOKEN='new-operator', HOSTUI_VIEWER_TOKEN='fixture')
    elif command.strip() == 'restrict':
        gateway.DEMO_RECORDS['operator'] = ('M01',)
    elif command.strip() == 'revoke':
        stop.set()
        worker.join(5)
        assert not gateway.registry.snapshot()[1]
        os.environ.pop('HOSTUI_STACK_DIGEST', None)
    elif command.strip() == 'restore':
        os.environ['HOSTUI_STACK_DIGEST'] = pipeline.DIGEST
        worker, stop = start_runtime()
    elif command.strip() == 'fail':
        pipeline.ready = lambda: False
    elif command.strip() == 'stop':
        backend.shutdown()
        backend.server_close()
    print('done', flush=True)
web.shutdown()
