#!/usr/bin/env python3
"""Checks sync.py's scoring settings and player points, with stand-in Yahoo and ESPN answers (no network).

  python3 tools/yahoo/check-points.py

Only players whose games are over and settled are kept (never one still playing, just finished or on a bye), a second
run changes nothing, a stat correction comes through, a new week starts clean, and a failure keeps what's on file.
"""
import datetime
import io
import json
import os
import sys
import urllib.request
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import sync as S  # noqa: E402

NOW = datetime.datetime.now(datetime.timezone.utc)


def game(home, away, hours, done):
    return {'date': (NOW - datetime.timedelta(hours=hours)).strftime('%Y-%m-%dT%H:%MZ'), 'status': {'type': {'completed': done}},
            'competitions': [{'competitors': [{'team': {'abbreviation': home}}, {'team': {'abbreviation': away}}]}]}


def player(name, pos, abbr, pts):
    kind = 'DT' if pos == 'DEF' else 'O'
    return (f'<player><name><full>{name}</full></name><editorial_team_abbr>{abbr}</editorial_team_abbr><display_position>{pos}'
            f'</display_position><position_type>{kind}</position_type><player_points><total>{pts}</total></player_points></player>')


GAMES = [game('MIN', 'WSH', 7, True), game('DET', 'NYG', 1, False), game('KC', 'SF', 3, True)]
PTS = {'9': [('Kirk Cousins', 'QB', 'Min', '14.34'), ('Minnesota', 'DEF', 'Min', '8.50'), ('Stefon Diggs', 'WR', 'Was', '1.70'),
             ('Jahmyr Gibbs', 'RB', 'Det', '4.10'), ('George Kittle', 'TE', 'SF', '4.70'), ('Rested Guy', 'WR', 'Buf', '0.00')],
       '4': [('Jared Goff', 'QB', 'Det', '3.00')]}
DOWN = set()


def fake_get(_tok, path):
    if 'yahoo' in DOWN:
        raise S.Stop('down')
    tid = path.split('.t.')[1].split('/')[0]
    return ET.fromstring('<x><team><roster><players>' + ''.join(player(*p) for p in PTS[tid]) + '</players></roster></team></x>')


def fake_open(req, timeout=0):
    if 'espn' in DOWN:
        raise OSError('down')
    return io.BytesIO(json.dumps({'events': GAMES}).encode())


def main():
    bad = []
    S.get, urllib.request.urlopen = fake_get, fake_open
    ids = {'9': 'evan', '4': 'corbin'}
    run = lambda s, w=16: S.sync_points('t', 'k', s, ids, 2026, w)

    lg = ET.fromstring('<league><settings><stat_modifiers><stats><stat><stat_id>84</stat_id><value>0.1</value></stat><stat><stat_id>33'
                       '</stat_id><value>3</value></stat><stat><stat_id>50</stat_id><value/></stat></stats></stat_modifiers></settings></league>')
    if S.read_scoring(lg) != {'84': 0.1, '33': 3.0} or S.read_scoring(ET.fromstring('<league/>')) != {}:
        bad.append(f'scoring settings: {S.read_scoring(lg)}')

    s = {'points': {'week': 15, 'teams': {'evan': {'Old': 1}}}}
    want = {'evan': {'Kirk Cousins': 14.34, 'Vikings': 8.5, 'Stefon Diggs': 1.7}}
    if not run(s) or s['points']['week'] != 16 or s['points']['teams'] != want:
        bad.append(f'only settled games, defenses by nickname, WSH as Yahoo\'s Was: {s}')
    before = json.dumps(s)
    if run(s) or json.dumps(s) != before:
        bad.append('a second run changed the file')
    PTS['9'][1] = ('Minnesota', 'DEF', 'Min', '6.50')
    if not run(s) or s['points']['teams']['evan']['Vikings'] != 6.5:
        bad.append('a stat correction was missed')
    before = json.dumps(s)
    for what in ('yahoo', 'espn'):
        DOWN.add(what)
        if run(s) or json.dumps(s) != before:
            bad.append(f'{what} down changed the file')
        DOWN.clear()
    GAMES[:] = [game('MIN', 'WSH', -20, False)]
    if run(s, 17) or 'points' in s:
        bad.append(f'a new week with nothing played: {s}')
    print('\n'.join(bad) if bad else 'ok')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
