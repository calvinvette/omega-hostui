"""Start the optional HostUI developer server with a private listener behind Platform TLS."""
import argparse
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
IMAGE = 'localhost/omega-hostui-dev:local'
NAME = 'omega-hostui-vite-1'


def podman(*args):
    env = dict(os.environ)
    native = ROOT.parent / 'deploy/tls/native.conf'
    if native.is_file():
        env['CONTAINERS_CONF_OVERRIDE'] = str(native)
    subprocess.run(['podman', *args], env=env, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('build', 'up', 'stop'))
    parser.add_argument('--host', default=os.getenv('TLS_HOST'))
    args = parser.parse_args()
    if args.action == 'stop':
        podman('stop', '--ignore', NAME)
    elif args.action == 'build':
        with tempfile.TemporaryDirectory() as context:
            for path in ('package.json', 'package-lock.json', 'deploy/Dev.Containerfile'):
                target = Path(context) / Path(path).name
                shutil.copyfile(ROOT / path, target)
                target.chmod(0o644)  # These public build inputs must be readable by the node user.
            podman('build', '-t', IMAGE, '-f', context + '/Dev.Containerfile', context)
    else:
        if not re.fullmatch(r'(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}', args.host or ''):
            parser.error('Provide --host with the TLS certificate DNS name')
        mounts = []
        for path in ['src', 'public', 'packages/components', 'index.html', 'vite.config.ts',
                     *(p.name for p in ROOT.glob('tsconfig*.json'))]:
            if (ROOT / path).exists():
                mounts.extend(['-v', f'{ROOT / path}:/app/{path}:ro'])
        podman('run', '-d', '--replace', '--name', NAME, '--restart=unless-stopped',
               '--read-only', '--security-opt=no-new-privileges', '--cap-drop=all',
               '--label=com.docker.compose.project=omega-hostui', '--label=com.docker.compose.service=vite',
               '--tmpfs=/app/node_modules/.vite:rw,nosuid,nodev,mode=1777,size=128m',
               '-e', '__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=' + args.host,
               '-p', '127.0.0.1:5184:5184', *mounts, IMAGE)


if __name__ == '__main__':
    main()
