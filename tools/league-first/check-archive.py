"""Isolated Yahoo lifecycle tests; never connects to Yahoo or changes real league data."""
import copy, importlib.util, json, tempfile
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from xml.etree import ElementTree as ET
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('sync',ROOT/'tools/yahoo/sync.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

# Use Yahoo-shaped XML so metadata, slot and D/ST parsing are tested with the real sync.
sample = ET.fromstring('''<teams>
  <team><team_id>1</team_id><roster><players><player>
    <name><full>Player One</full></name><display_position>RB,WR</display_position>
    <editorial_team_abbr>chi</editorial_team_abbr><selected_position><position>BN</position></selected_position>
    <status>Q</status><bye_weeks><week>16</week></bye_weeks>
    <eligible_positions><position>RB</position><position>WR</position><position>W/R/T</position></eligible_positions>
  </player></players></roster></team>
  <team><team_id>2</team_id><roster><players><player>
    <display_position>DEF</display_position><editorial_team_full_name>New York Jets</editorial_team_full_name>
    <editorial_team_abbr>NYJ</editorial_team_abbr><selected_position><position>DEF</position></selected_position>
    <bye_weeks><week>99</week></bye_weeks>
  </player></players></roster></team>
</teams>''')
m.get = lambda *a: sample
m.read_transactions = m.read_weeks = lambda *a: []
season = {}
def update_roster():
    return m.sync_moves('test', 'test.l.1', {}, season, {'1': 'a', '2': 'b'}, 2026, 16)

assert update_roster() == ['rosters']
r = season['rosters']
assert r['week'] == 16 and r['at'].endswith('Z')
assert r['teams'] == {'a': [['Player One', 'RB', 'CHI', 'BN']], 'b': [['Jets', 'DEF', 'NYJ', 'DEF']]}
assert r['status'] == {'a': {'Player One': 'Q'}} and r['byes'] == {'a': {'Player One': 16}}
assert r['eligible'] == {'a': {'Player One': ['RB', 'WR', 'W/R/T']}}
assert not update_roster(), 'Unchanged metadata must not rewrite rosters'
sample.find('.//status').text = 'O'
assert update_roster() == ['rosters'] and season['rosters']['status']['a']['Player One'] == 'O'
sample.find('.//status').text = ''
assert update_roster() == ['rosters'] and not season['rosters']['status'], 'Clear resolved injuries'
before = copy.deepcopy(season)
sample.remove(sample[1])
with redirect_stdout(StringIO()) as output:
    assert not update_roster() and season == before, 'Keep prior roster if a team is absent'
assert 'Rosters not synced:' in output.getvalue()
print('PASS: Yahoo player rows, status transitions, eligibility, byes and incomplete rosters')

past={'year':2025,'teams':{'a':'Old A','b':'Old B'},'matchups':[{'week':17,'type':'final','a':'a','b':'b','sa':100,'sb':90}]}
base={'league':{'name':'Test'},'managers':[{'id':'a','name':'A','team':'A'},{'id':'b','name':'B','team':'B'}],'seasons':[past,{'year':2026,'teams':{'a':'A','b':'B'},'matchups':[],'inProgress':True,'schedule':[]}]}
state={'year':2026,'finished':False,'week':16,'incomplete':False}
seen=[]
m.access_token=lambda:'test'
m.find_league=lambda *a:'test.l.1'
m.read_teams=lambda *a:[{'id':'1','name':'A'},{'id':'2','name':'B'}]
m.match_teams=lambda *a:({'1':'a','2':'b'},{},False)
m.sync_moves=lambda *a:[]
m.sync_proj=lambda *a:False
m.get=lambda *a:ET.fromstring(f'<root><league><season>{state["year"]}</season><current_week>{state["week"]}</current_week><start_week>1</start_week><end_week>17</end_week><is_finished>{int(state["finished"])}</is_finished><settings><playoff_start_week>15</playoff_start_week></settings></league></root>')
def read_week(tok,key,w):
 seen.append(w)
 if state['incomplete'] and w==17:return []
 done=state['finished'] or w<state['week']
 return [{'status':'postevent' if done else 'preevent','consol': w in (15,16),'teams':[{'id':'1','pts':110,'proj':120,'win':.6},{'id':'2','pts':100,'proj':115,'win':.4}]}]
m.read_week=read_week
with tempfile.TemporaryDirectory() as t:
 m.LEAGUE_FILE=str(Path(t)/'league.json');m.TEAMS_FILE=str(Path(t)/'teams.json')
 Path(m.LEAGUE_FILE).write_text(json.dumps(base))
 m.sync();d=json.loads(Path(m.LEAGUE_FILE).read_text());s=d['seasons'][1]
 assert s['inProgress'] and 'archivedAt' not in s
 assert s['currentWeek']==16 and s['endWeek']==17 and s['source']=='Yahoo'
 assert s['yahoo']=={'league':'1', 'teams':{'a':'1','b':'2'}},'Roster links must use this season’s Yahoo team IDs'
 assert s['schedule'][0]['week']==16 and s['schedule'][0]['pa']==120,'Upcoming playoffs retained'
 assert d['seasons'][0]==past,'Historical seasons unchanged'
 state.update(finished=True,week=16);seen.clear();m.sync()
 d=json.loads(Path(m.LEAGUE_FILE).read_text());s=d['seasons'][1]
 assert 17 in seen and not s['inProgress'] and s['archivedAt'] and not s['schedule']
 assert any(g['week']==17 and g['type']=='final' for g in s['matchups'])
 before=Path(m.LEAGUE_FILE).read_text();m.sync();assert Path(m.LEAGUE_FILE).read_text()==before,'Archive idempotent'
 state['incomplete']=True
 try:m.sync();raise AssertionError('Incomplete final fetch was accepted')
 except m.Stop:pass
 assert Path(m.LEAGUE_FILE).read_text()==before
 state.update(year=2027,finished=False,week=1,incomplete=False);m.sync()
 new=json.loads(Path(m.LEAGUE_FILE).read_text())
 assert new['seasons'][:2]==d['seasons'],'New season preserves both old seasons'
 assert new['seasons'][2]['year']==2027 and new['seasons'][2]['inProgress']
print('PASS: playoffs, final-week completion, archive idempotency, incomplete-feed protection, new-season history')
