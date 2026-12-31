#!/usr/bin/env python3
"""CamTech Library: sends the books that came back in Koha to the CamTech Digital Library (Admin -> Library Books).

  python3 koha-sync.py setup      asks for the Koha account once, makes the key for Vercel, and starts the timer (Linux)
  python3 koha-sync.py run        sends the list now
  python3 koha-sync.py auto       for the timer: sends the list once a week, does nothing if this week is done
  python3 koha-sync.py remove     stops the timer and deletes the saved password

It must run on a computer inside the campus network. It only reads Koha. Outside the campus it does nothing and tries again later."""
import csv, getpass, http.cookiejar, io, json, os, re, secrets, shutil, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from html.parser import HTMLParser

HOME = os.path.expanduser('~')
CONF_DIR = os.path.join(HOME, '.config', 'camtech-koha')
CONF = os.path.join(CONF_DIR, 'config.json')
COPY = os.path.join(HOME, '.local', 'share', 'camtech-koha', 'koha-sync.py')
UNITS = os.path.join(HOME, '.config', 'systemd', 'user')
KOHA, PORTAL, REPORT = 'http://172.16.102.254:8080', 'https://camtech-ebook-portal.vercel.app', '27'


class Problem(Exception):
    pass


class WrongPassword(Problem):
    pass


class Forms(HTMLParser):
    def __init__(self):
        super().__init__(); self.forms = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'form': self.forms.append({'action': a.get('action') or '', 'inputs': []})
        elif tag == 'input' and self.forms: self.forms[-1]['inputs'].append((a.get('type') or 'text', a.get('name'), a.get('value') or ''))


def login_form(page):
    p = Forms(); p.feed(page)
    return next((f for f in p.forms if any(t == 'password' for t, _, _ in f['inputs'])), None)


def day(v):
    """2027-01-05 15:52, or 01/05/2027 as this Koha shows it (month first) -> 2027-01-05"""
    v = str(v or '').strip()
    m = re.match(r'(\d{4})-(\d\d)-(\d\d)', v)
    if m: return m.group(0)
    m = re.match(r'(\d\d?)/(\d\d?)/(\d{4})', v)
    return f'{m.group(3)}-{int(m.group(1)):02d}-{int(m.group(2)):02d}' if m else ''


def read_koha(c):
    """Signs in and downloads the report. Koha is slow, so every page may take some minutes."""
    web = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def get(path, data=None):
        body = urllib.parse.urlencode(data).encode() if data else None
        with web.open(urllib.request.Request(urllib.parse.urljoin(c['koha'] + '/', path), body), timeout=300) as r:
            return r.geturl(), r.read().decode('utf-8', 'replace')
    try:
        url, page = get('/cgi-bin/koha/mainpage.pl')
        form = login_form(page)
        if not form: raise Problem('The Koha sign-in page was not found.')
        data = {n: x for t, n, x in form['inputs'] if n and t == 'hidden'}
        data[next(n for t, n, _ in form['inputs'] if t in ('text', 'email') and n)] = c['user']
        data[next(n for t, n, _ in form['inputs'] if t == 'password')] = c['password']
        _, page = get(urllib.parse.urljoin(url, form['action'] or url), data)
        if login_form(page): raise WrongPassword('Koha did not accept the user name or password. Run setup again.')
        _, text = get(f"/cgi-bin/koha/reports/guided_reports.pl?op=export&format=csv&id={c['report']}&reportname=loans&param_name=After&sql_params=0")
        try: get('/cgi-bin/koha/mainpage.pl?logout.x=1')
        except OSError: pass
    except urllib.error.HTTPError as e:
        raise Problem(f'Koha gave error {e.code}. Can this account run reports?')
    text = text.lstrip('\ufeff'); head = text.split('\n', 1)[0]
    if 'issue_id' not in head: raise Problem(f"Koha did not give report {c['report']}. Can this account run reports?")
    rows = list(csv.DictReader(io.StringIO(text), delimiter=max(',;\t|', key=head.count)))
    need = ['issue_id', 'email', 'title', 'date_due', 'returndate']
    if rows and any(k not in rows[0] for k in need): raise Problem('The report does not have the right columns.')
    # an email that is not a school email never leaves this computer
    school = lambda m: m if m.endswith('@camtech.edu.kh') else ''
    return [[r['issue_id'].strip(), school((r['email'] or '').strip().lower()), re.sub(r'[\s/:;,]+$', '', r['title'] or ''), day(r['date_due']), day(r['returndate']), (r.get('borrowernumber') or '').strip(), ' '.join((r.get('name') or '').split())] for r in rows]


def send(c, rows):
    added = given = waiting = 0
    for i in range(0, max(len(rows), 1), 500):
        body = json.dumps({'action': 'kohaPush', 'key': c['key'], 'first': i == 0, 'rows': rows[i:i + 500]}).encode()
        try:
            with urllib.request.urlopen(urllib.request.Request(c['portal'] + '/api/portal', body, {'Content-Type': 'application/json'}), timeout=60) as r:
                d = json.load(r); added += d['added']; given += d.get('given', 0); waiting = d.get('waiting', 0)
        except urllib.error.HTTPError as e:
            try: msg = json.load(e)['error']
            except Exception: msg = f'error {e.code}'
            raise Problem(f'The library website said: {msg}')
    return added, given, waiting


def week():
    return time.strftime('%G-%V')               # weeks start on Monday


def auto():
    if os.path.exists(CONF):
        with open(CONF) as f:
            if json.load(f).get('sent') == week(): print('This week is done.'); return
    run()


def run():
    if not os.path.exists(CONF): raise Problem('Run setup first: python3 koha-sync.py setup')
    with open(CONF) as f: c = json.load(f)
    if os.path.exists(COPY) and os.path.abspath(__file__) != COPY: shutil.copy(__file__, COPY)      # the weekly timer uses this version too
    if c.get('refused'): raise Problem('Koha refused this user name or password last time. Run setup again.')
    print('Reading Koha. This can take 1 to 3 minutes...', flush=True)
    try: rows = read_koha(c)
    except WrongPassword:                          # do not try again every 2 hours: Koha could lock the account
        with open(CONF, 'w') as f: json.dump({**c, 'refused': True}, f)
        raise
    except OSError as e:
        print(f'Koha does not answer ({e}). Are you on the campus network? It tries again later.'); return
    bad = sum(not r[4] for r in rows)
    print(f'{len(rows)} returned books in Koha: {sum(bool(r[1]) for r in rows)} with a school email, {sum(bool(r[3]) and r[4] > r[3] for r in rows)} late.' + (f' {bad} have a date I cannot read.' if bad else ''))
    if rows and not any(r[6] for r in rows): print('The report has no names yet, so people are found by email only.')
    try: added, given, waiting = send(c, rows)
    except OSError as e: raise Problem(f'The library website does not answer ({e}).')
    with open(CONF, 'w') as f: json.dump({**c, 'sent': week()}, f)
    print(f'{time.strftime("%Y-%m-%d %H:%M")} Sent. {added} new books to check.' + (f' {given} older books got points.' if given else '') + (f' {waiting} books wait for an account or a check.' if waiting else '') + ' See Admin -> Library Books.')


def ctl(*a):
    return subprocess.run(['systemctl', '--user', *a], capture_output=True, text=True)


def setup():
    old = {}
    if os.path.exists(CONF):
        with open(CONF) as f: old = json.load(f)
    user = input('Koha user name: ').strip()
    pw = getpass.getpass('Koha password (nothing shows while you type): ')
    report = input(f'Koha report number [{REPORT}]: ').strip() or REPORT
    if not user or not pw or not report.isdigit(): raise Problem('Please fill in everything.')
    c = {'koha': old.get('koha', KOHA), 'portal': old.get('portal', PORTAL), 'report': report, 'user': user, 'password': pw, 'key': old.get('key') or secrets.token_urlsafe(32)}
    os.makedirs(CONF_DIR, mode=0o700, exist_ok=True); os.chmod(CONF_DIR, 0o700)
    with os.fdopen(os.open(CONF, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'w') as f: json.dump(c, f)
    os.chmod(CONF, 0o600)
    print(f'\nSaved. Only your user on this computer can read {CONF}')
    if shutil.which('systemctl'):
        os.makedirs(os.path.dirname(COPY), exist_ok=True); os.makedirs(UNITS, exist_ok=True)
        if os.path.abspath(__file__) != COPY: shutil.copy(__file__, COPY)
        with open(os.path.join(UNITS, 'camtech-koha.service'), 'w') as f:
            f.write(f'[Unit]\nDescription=CamTech Library: send returned books from Koha\n\n[Service]\nType=oneshot\nExecStart=/usr/bin/python3 "{COPY}" auto\n')
        with open(os.path.join(UNITS, 'camtech-koha.timer'), 'w') as f:
            f.write('[Unit]\nDescription=CamTech Library: once a week (looks in the day until the week is done)\n\n[Timer]\nOnCalendar=*-*-* 08..18/2:10:00\nPersistent=true\n\n[Install]\nWantedBy=timers.target\n')
        ctl('daemon-reload'); r = ctl('enable', '--now', 'camtech-koha.timer')
        print('The timer is on: once a week, from Monday, when this computer is on the campus network.' if r.returncode == 0 else f'The timer did not start: {r.stderr.strip()}')
    else:
        print('This computer has no systemd timer. Ask Claude how to run it every day here.')
    print('\nNow add this in Vercel -> Settings -> Environment Variables:\n\n   Name:   KOHA_KEY\n   Value:  ' + c['key'] + '\n\nThis value is a password. Do not send it in a chat or a screenshot.')


def remove():
    if shutil.which('systemctl'): ctl('disable', '--now', 'camtech-koha.timer')
    for p in (os.path.join(UNITS, 'camtech-koha.timer'), os.path.join(UNITS, 'camtech-koha.service'), COPY, CONF):
        if os.path.exists(p): os.remove(p)
    if shutil.which('systemctl'): ctl('daemon-reload')
    print('Removed: the timer and the saved password.')


if __name__ == '__main__':
    todo = {'setup': setup, 'run': run, 'auto': auto, 'remove': remove}.get(sys.argv[1] if len(sys.argv) > 1 else '')
    if not todo: print(__doc__); sys.exit(2)
    try: todo()
    except Problem as e: print('\nSTOP:', e); sys.exit(1)
    except (KeyboardInterrupt, EOFError): print('\nStopped.'); sys.exit(1)
