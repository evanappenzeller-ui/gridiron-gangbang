// Visual-only arcade dressing. No gameplay randomness, collision bounds, saves or timers.
import {FLOOR, playerX, zoneAt, SCENES} from '../core/blitz.js';
import {hash} from './blitz-art.js';
const TAU=Math.PI*2;
const PALETTES=[['76,224,210','255,181,83'],['116,219,173','255,225,155'],['95,175,255','255,211,122'],['255,123,101','255,202,125'],['211,116,255','77,227,244'],['255,180,101','255,220,164'],['98,226,225','255,195,142']];
export function atmosphere(ctx,v,motion=true){
 const z=zoneAt(Math.max(0,v.cam+v.vw/2)),[cool,warm]=PALETTES[z.sc],t=motion?v.t:0;
 ctx.save();
 // Grade the scenery, keeping the middle of the playable band bright and readable.
 const grade=ctx.createLinearGradient(0,v.top,0,v.bot);
 grade.addColorStop(0,'rgba(5,16,30,.62)');grade.addColorStop(.25,'rgba('+cool+',.035)');grade.addColorStop(.68,'rgba(7,18,32,.04)');grade.addColorStop(1,'rgba(5,15,27,.64)');
 ctx.fillStyle=grade;ctx.fillRect(v.cam,v.top,v.vw,v.bot-v.top);
 // Distant pools of light scroll more slowly than the room: an extra depth plane.
 const spacing=240,offset=v.cam*.28;
 for(let i=Math.floor(offset/spacing)-1;i<(offset+v.vw)/spacing+1;i++){
  const x=v.cam+i*spacing-offset,y=v.top+40;
  const light=ctx.createRadialGradient(x,y,2,x,y,210);
  light.addColorStop(0,`rgba(${warm},.14)`);light.addColorStop(1,`rgba(${warm},0)`);
  ctx.fillStyle=light;ctx.fillRect(x-210,y-40,420,250);
  ctx.fillStyle=`rgba(${cool},.055)`;ctx.beginPath();ctx.moveTo(x-7,y);ctx.lineTo(x+7,y);ctx.lineTo(x+100,260);ctx.lineTo(x-32,260);ctx.fill();
 }
 // Quiet drifting dust, fixed in reduced motion; never mistaken for coins or hazards.
 for(let i=0;i<15;i++){
  const w=v.vw+40,x=v.cam+((hash(i,17)*w-v.cam*.12+t*(2+hash(i,4)*3))%w+w)%w-20;
  const y=v.top+35+hash(i,8)*Math.max(50,FLOOR-v.top-80);
  ctx.fillStyle=`rgba(220,244,255,${.08+hash(i,3)*.12})`;ctx.fillRect(x,y,.65+hash(i,5),.65+hash(i,5));
 }
 // Foreground track and numbered ground plates sit below collision space.
 ctx.fillStyle='rgba(4,13,23,.42)';ctx.fillRect(v.cam,FLOOR+2,v.vw,Math.max(0,v.bot-FLOOR));
 ctx.fillStyle=`rgba(${cool},.45)`;ctx.fillRect(v.cam,FLOOR+3,v.vw,1);
 const off=v.cam*1.15;
 for(let i=Math.floor(off/100)-1;i<(off+v.vw)/100+1;i++){
  const x=v.cam+i*100-off;
  ctx.fillStyle='rgba(188,222,237,.13)';ctx.fillRect(x,FLOOR+8,66,1);ctx.fillRect(x,FLOOR+8,1,18);
  ctx.fillStyle=`rgba(${warm},.44)`;
  for(let j=0;j<3;j++){ctx.beginPath();ctx.moveTo(x+7+j*5,FLOOR+12);ctx.lineTo(x+10+j*5,FLOOR+12);ctx.lineTo(x+5+j*5,FLOOR+19);ctx.lineTo(x+2+j*5,FLOOR+19);ctx.fill();}
  ctx.font='700 6px monospace';ctx.fillStyle='rgba(220,237,248,.35)';ctx.fillText(String(Math.abs(i)%100).padStart(2,'0'),x+49,FLOOR+19);
 }
 ctx.restore();
}
export function runnerLight(ctx,run,v,t,motion=true){
 if(!run||run.phase!=='run')return;
 const p=run.p,x=run.x+playerX(run.vw),h=Math.max(0,FLOOR-p.y),r=run.veh?42:24;
 ctx.save();
 ctx.globalAlpha=Math.max(.07,.23-h*.00045);ctx.fillStyle='#030b16';ctx.beginPath();ctx.ellipse(x,FLOOR+2,r/(1+h*.003),3,0,0,TAU);ctx.fill();ctx.globalAlpha=1;
 if(p.thrust){
  const glow=ctx.createRadialGradient(x-7,p.y-22,2,x-7,p.y-22,58);
  glow.addColorStop(0,'rgba(255,183,65,.24)');glow.addColorStop(1,'rgba(255,140,35,0)');ctx.fillStyle=glow;ctx.fillRect(x-65,p.y-80,116,116);
  if(motion&&!p.ground){ctx.strokeStyle='rgba(192,246,255,.44)';ctx.lineWidth=1;for(let i=0;i<3;i++){const len=10+(Math.sin(t*12+i)*.5+.5)*15;ctx.beginPath();ctx.moveTo(x-16,p.y-14-i*13);ctx.lineTo(x-16-len,p.y-12-i*13);ctx.stroke();}}
 }
 if(p.inv>0&&!run.boostTo){ctx.strokeStyle='rgba(141,245,249,.7)';ctx.lineWidth=1.2;ctx.setLineDash([5,4]);ctx.lineDashOffset=motion?-t*15:0;ctx.beginPath();ctx.ellipse(x,p.y-28,run.veh?51:29,run.veh?44:39,0,0,TAU);ctx.stroke();}
 ctx.restore();
}
export function route(run){const x=run?run.x+playerX(run.vw):0,z=zoneAt(Math.max(0,x));return {name:SCENES[z.sc].name.replace(/^The /,''),n:z.n+1,progress:run?Math.max(0,Math.min(1,(x-z.start)/z.len)):0};}
