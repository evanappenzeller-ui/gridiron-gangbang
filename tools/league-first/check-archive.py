"""Isolated Yahoo lifecycle tests; never connects to Yahoo or changes real league data."""
import copy, importlib.util, json, tempfile
from pathlib import Path
from xml.etree import ElementTree as ET
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('sync',ROOT/'tools/yahoo/sync.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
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
