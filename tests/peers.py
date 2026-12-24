"""Fictional W1 peers. These handlers are never installed in a Stack image."""
from datetime import datetime
import hashlib
import json
import re
import secrets
from threading import RLock
from time import monotonic


BASE = '/v1/workspaces/W1/'
COURT = 'court.cases.open.v1'
MESSAGES = 'messages.timeline.open.v1'
RELEASES = {COURT: 'omega-court-research', MESSAGES: 'omega-message-analysis'}
ROWS = {
    COURT: [('case-1', 'P01', '2026-12-15T11:00:00Z', 'Hearing 101')],
    MESSAGES: [
        ('msg-1', 'P01', '2026-12-15T00:00:00Z', 'Confirmed arrival'),
        ('msg-2', 'P99', '2026-12-15T12:00:00Z', 'Different participant'),
        ('msg-3', 'P01', '2026-12-16T00:00:00Z', 'Next day'),
    ],
}


def manifest(action):
    package = {'id': RELEASES[action], 'action': action, 'api': 1, 'version': '1.0.0'}
    digest = hashlib.sha256(json.dumps(package, sort_keys=True, separators=(',', ':')).encode()).hexdigest()
    return {**package, 'digest': 'sha256:' + digest}


def timestamp(value):
    if not isinstance(value, str) or not value.endswith('Z'):
        raise ValueError('UTC required')
    return datetime.fromisoformat(value[:-1] + '+00:00')


class Peers:
    def __init__(self):
        self.revision = 0
        self.active = []
        self.blocked = set()
        self.links = {}
        self.lock = RLock()
        self.incompatible = False

    def configure(self, command):
        with self.lock:
            if command == 'expire':
                self.links.clear()
                return
            self.revision += 1
            self.blocked = {MESSAGES} if command == 'deny' else set()
            self.incompatible = command == 'incompatible'
            self.active = {'court': [COURT], 'messages': [MESSAGES], 'reverse': [MESSAGES, COURT],
                           'empty': []}.get(command, [COURT, MESSAGES])

    def allowed(self, action):
        return action in self.active and action not in self.blocked and not (action == MESSAGES and self.incompatible)

    def catalog(self):
        entries = [manifest(action) for action in self.active if action not in self.blocked]
        for entry in entries:
            if entry['action'] == MESSAGES and self.incompatible:
                entry['api'] = 2
        return {'workspace': 'W1', 'revision': self.revision, 'entries': entries}

    def permitted(self, data):
        target = data.get('targetAction')
        if not self.allowed(target) or data.get('participantRef') != 'P01':
            return False
        source = MESSAGES if target == COURT else COURT
        return self.allowed(source) and any(data.get('sourceRef') == ref and person == data['participantRef']
                                            and timestamp(data['from']) <= timestamp(at) < timestamp(data['to'])
                                            for ref, person, at, _ in ROWS[source])

    def post(self, actor, route, data):
        # A single neutral outcome for unknown, expired, unauthorized and invalid subjects.
        unavailable = (404, {})
        if actor != 'operator' or not isinstance(data, dict):
            return unavailable
        if route.startswith('links/'):
            receipt = self.links.pop(route.removeprefix('links/').removesuffix('/resolve'), None)
            if not receipt or not route.endswith('/resolve'):
                return unavailable
            owner, deadline, revision, intent = receipt
            if owner != actor or deadline <= monotonic() or self.revision != revision or not self.permitted(intent):
                return unavailable
            return 200, {key: value for key, value in intent.items() if key != 'sourceRef'}
        if set(data) - {'targetAction', 'sourceRef', 'participantRef', 'from', 'to'}:
            return unavailable
        start, end = timestamp(data['from']), timestamp(data['to'])
        if start >= end:
            return unavailable
        if route == 'links' and self.permitted(data):
            link = secrets.token_urlsafe(24)
            self.links[link] = (actor, monotonic() + 30, self.revision, data)
            return 201, {'linkId': link}
        for action, package in RELEASES.items():
            if route != f'solutions/{package}/records' or not self.allowed(action):
                continue
            rows = [{'ref': ref, 'participantRef': person, 'name': 'Alex Chen', 'at': at, 'title': title,
                     'mapped': person == 'P01'} for ref, person, at, title in ROWS[action]
                    if start <= timestamp(at) < end and data.get('participantRef', person) == person]
            return 200, {'workspace': 'W1', 'action': action, 'rows': rows}
        return unavailable

    def attach(self, base_handler):
        peers = self

        class Handler(base_handler):
            def reply(self, status, data, content_type='application/json'):
                if self.path == '/v1/workspaces/stack/solutions' and status == 200 and self.actor() == 'operator':
                    data['permissions'] = [*data['permissions'], 'reference.read']
                super().reply(status, data, content_type)

            def do_GET(self):
                if self.path == BASE + 'solutions':
                    with peers.lock:
                        if self.actor() == 'operator':
                            return self.reply(200, peers.catalog())
                        return self.reply(404, {})
                return super().do_GET()

            def do_POST(self):
                if not self.path.startswith(BASE):
                    return super().do_POST()
                try:
                    size = int(self.headers.get('Content-Length', 0))
                    if not 0 < size <= 8192:
                        raise ValueError()
                    data = json.loads(self.rfile.read(size))
                    route = self.path[len(BASE):]
                    if route.startswith('links/') and not re.fullmatch('links/[A-Za-z0-9_-]{32}/resolve', route):
                        return self.reply(404, {})
                    with peers.lock:
                        result = peers.post(self.actor(), route, data)
                except (ValueError, KeyError, TypeError, RecursionError):
                    result = 404, {}
                self.reply(*result)

        return Handler
