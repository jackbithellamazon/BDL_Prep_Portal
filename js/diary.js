/* BDL PrepHub — js/diary.js — the PLUB planner's diary (b713, Jack 28 Dec): what the planner said each day, what then happened, and whose
   fault a miss was. Pure sums: it saves, fetches and asks nothing. js/plub.js (diaryRun) reads and writes its one row, app_settings
   'plub_diary'; only Jack's Admin shows it. One flat map, so two laptops writing the same day write the same thing:
     d261228  the lines that CHANGED that day {b:build,t:time,f:1 when every line is written,p:'..',c:'..'}
     s261227  units each product sold that day (last 5 of the ASIN + units)
     jXXXXX261116  one judged miss {k,f,t,n,u,g,c,q,w} · m2612  the month's totals */
(function(root){
'use strict';
/* Jack, 28 Dec: slow check-in is on us, the planner holds a buffer for it. So Amazon is never a cause: it counts as our buffer being too short. */
const CAUSE={P:'Planner asked too late or for too little',C:'Sold faster than planned',S:'Parts short or ordered late',D:'Sends or details entered late',T:'Team did not send in time'};
const KIND={o:'Ran out',v:'Too much stock',f:'Pace was wrong',l:'Delivery late',n:'Asked, not done'};
const RULE={trip:10,act:2,jump:1.5,over:90,paceOff:.3,test:14,keepDays:110,keepParts:75,maxJ:200,capDays:60};
const OFF=new Set(['12-24','12-25','12-26']);                       /* write-off days: never evidence, never a loss */
const BH=new Set(['2026-08-31','2026-12-25','2026-12-28','2027-01-01','2027-03-26','2027-03-29','2027-05-03','2027-05-31','2027-08-30','2027-12-27','2027-12-28']);
const N=d=>Math.round(Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10))/864e5),S=n=>new Date(n*864e5).toISOString().slice(0,10);
const add=(d,n)=>S(N(d)+n),gap=(a,b)=>N(b)-N(a),off=d=>OFF.has(d.slice(5));
let isWork=d=>{const w=new Date(N(d)*864e5).getUTCDay();return w>0&&w<6&&!BH.has(d);};
const wdAdd=(d,n)=>{const s=n<0?-1:1;n=Math.abs(n);let g=0;while(n>0&&g++<900){d=add(d,s);if(isWork(d))n--;}return d;};
const wdGap=(a,b)=>{if(b<a)return -wdGap(b,a);let n=0;while(a<b){a=add(a,1);if(isWork(a))n++;}return n;};
const dk=d=>d.slice(2,4)+d.slice(5,7)+d.slice(8,10),kd=k=>'20'+k.slice(0,2)+'-'+k.slice(2,4)+'-'+k.slice(4,6);
const pk=a=>String(a).slice(-5).toUpperCase(),ck=id=>String(id).replace(/-/g,'').slice(0,5);
const r2=n=>String(Math.round((+n||0)*100)/100).replace(/^0\./,'.');
const SRC={sf:'s',hub:'h',quiet:'q',season:'t',prev30:'p',zero:'z'};
const ST={critical:'c',act:'a',waiting:'w',watch:'h',safe:'o',paused:'z',nodata:'n',nocount:'u',parts:'g',gap:'x',buy:'b',soon:'s',upcoming:'l',noroute:'r',nosup:'e',chase:'k'};
/* 1. WHAT THE PLANNER SAYS NOW, from the app's own plData() */
function snapshot(P,meta){meta=meta||{};
  const p={},c={};
  (P.az.rows||[]).forEach(r=>{if(!r.p||!r.p.asin||r.state==='paused')return;const pc=(r.demand||{}).pace||{},b=r.lim&&(r.lim.id||(r.lim.o&&r.lim.o.id)||(r.lim.c&&r.lim.c.id));
    p[pk(r.p.asin)]=[ST[r.state]||'?',r2(r.ads),(x=>r.upP&&meta.upNow&&meta.upNow(r.upP)?x.toUpperCase():x)(SRC[pc.why||(r.demand||{}).src]||'-'),r.sell==null?'':r.sell,r.inb||0,r.rec||0,r.alloc||0,b&&(r.alloc||0)<(r.rec||0)?ck(b):'',r.sizeAds!=null&&Math.abs(r.sizeAds-(r.ads||0))>=.05?r2(r.sizeAds):''].join();});
  (P.buys||[]).forEach(L=>{if(L.isProd||!L.o)return;const s=ST[L.state]||'?';if(!(L.buyQty>0&&(s==='b'||s==='s'))){c[ck(L.o.id)]=s==='r'||s==='e'?s:'o';return;}   /* a part that needs nothing is one letter */
    c[ck(L.o.id)]=[ST[L.state]||'?',L.buyQty||0,Math.round(L.cost||0),L.hand||0,L.inTime||0,r2(L.daily),L.lead||0,L.buyByDays==null?'':L.buyByDays].join();});
  return{p,c};
}
const un=s=>{const o={};String(s||'').split(';').forEach(x=>{const i=x.indexOf(':');if(i>0)o[x.slice(0,i)]=x.slice(i+1);});return o;},pack=o=>Object.keys(o).map(k=>k+':'+o[k]).join(';');
const P_=s=>{const f=s.split(',');return{st:f[0],pace:+f[1],src:f[2],at:f[3]===''?null:+f[3],inb:+f[4],rec:+f[5],can:+f[6],by:f[7]||'',size:f[8]?+f[8]:+f[1]};   /* size = the pace the send is sized on; pace = the run-out one */};
const C_=s=>{const f=(s+',0,0,0,0,0,0,').split(',');return{st:f[0],buy:+f[1],cost:+f[2],hand:+f[3],inT:+f[4],daily:+f[5],lead:+f[6],by:f[7]===''?null:+f[7]};};
const far=(a,b,pc,min)=>Math.abs(a-b)>=min&&Math.abs(a-b)>pc*Math.max(a,b);
function changed(kind,was,now){if(!was)return true;if(was===now)return false;
  if(kind==='p'){const a=P_(was),b=P_(now);return a.st!==b.st||a.by!==b.by||(a.at===0)!==(b.at===0)||(a.can>0)!==(b.can>0)||(a.rec>0)!==(b.rec>0)||far(a.pace,b.pace,.2,.2)||far(a.size,b.size,.2,.2)||far(a.rec,b.rec,.35,10);}
  const a=C_(was),b=C_(now);return a.st!==b.st||(a.buy>0)!==(b.buy>0)||a.lead!==b.lead||far(a.buy,b.buy,.5,20);}
const days=st=>Object.keys(st).filter(k=>/^d\d{6}$/.test(k)).sort();
/* the plan as it stood on a day (the last thing written about every line) */
function asOf(st,day){const o={p:{},c:{}},m='d'+dk(day);for(const k of days(st)){if(k>m)break;if(st[k].f)o.p={},o.c={};Object.assign(o.p,un(st[k].p));Object.assign(o.c,un(st[k].c));}return o;}
/* 2. RECORD: first open of the day only. ready=false (sales still loading, test copy, nothing loaded) writes nothing. */
function record(st,day,now,meta){
  meta=meta||{};const key='d'+dk(day);if(meta.ready===false||st[key])return null;
  const ks=days(st),full=!ks.some(k=>k.slice(0,5)===key.slice(0,5)&&st[k].f===1),was=asOf(st,day),e={b:meta.build||0,t:meta.time||''};if(full)e.f=1;
  ['p','c'].forEach(x=>{const o={};Object.keys(now[x]).forEach(k=>{if(full?now[x][k]!=='o':changed(x,was[x][k]||(x==='c'?'o':undefined),now[x][k]))o[k]=now[x][k];});
    Object.keys(was[x]).forEach(k=>{if(!full&&!(k in now[x])&&was[x][k][0]!=='z')o[k]=x==='p'?'z,0,z,,0,0,0,':'z';});if(Object.keys(o).length)e[x]=pack(o);});
  st[key]=e;return e;
}
/* daily = SFRUN.summary.daily, meta = its dailyMeta: a finished day is written once and left alone */
function recordSales(st,daily,meta,asins){const mine=new Set(asins.map(a=>a.toUpperCase()));
  (meta||[]).forEach(m=>{const k='s'+dk(m.day);if(st[k]!=null&&!(m.complete&&/^~/.test(st[k])))return;const u={};
    (daily||[]).forEach(x=>{const a=String(x.asin).toUpperCase();if(x.day===m.day&&mine.has(a))u[pk(a)]=(u[pk(a)]||0)+(+x.units||0);});
    st[k]=(m.complete?'':'~')+Object.keys(u).filter(a=>u[a]).map(a=>a+u[a]).join(';');});}
const _sc=new Map();
function sold(st,a,d){const v=st['s'+dk(d)];if(v==null)return null;let m=_sc.get(v);if(!m){m={};v.replace(/^~/,'').split(';').forEach(x=>{if(x)m[x.slice(0,5)]=+x.slice(5);});if(_sc.size>400)_sc.clear();_sc.set(v,m);}return m[pk(a)]||0;}
/* 3. JUDGE. F = facts the app already holds: {today,products:[{asin,name,profit,cost,parts:[[id,q]]}],partName:{},counts:{asin:[[day,q]]},ships:[{asin,date,at,units,id}],
   recv:{shipId:{shipped,received,last}},parts:[{c,bought,qty,on,sup}],corr:[{c,on,diff}]} */
function emptySpells(st,F,a){
  const H=(F.counts[a]||[]).slice().sort((x,y)=>x[0]<y[0]?-1:1);if(!H.length)return[];const D={};
  /* an empty day = Amazon counts 0 and it sold a third or less of its usual (the odd reserved unit still ships) */
  const U=[],low=d=>{const u=sold(st,a,d);if(u==null)return null;if(!U.length)return u===0;return u<=U.reduce((t,x)=>t+x,0)/U.length/3;},runLow=(f,t)=>{for(let d=f;d<=t;d=add(d,1))if(low(d)===false)return false;return true;};
  for(let d=H[0][0];d<F.today;d=add(d,1)){let b=null,n=null;for(const h of H){if(h[0]<=d)b=h;else{n=h;break;}}const u=sold(st,a,d),l=low(d);
    let e=false;if(b&&b[1]===0&&(!n||n[1]===0))e=l!==false;
    else if(b&&b[1]===0)e=u!=null&&d!==b[0]?runLow(add(b[0],1),d):l===false?false:gap(b[0],d)<=gap(d,n[0]);
    else if(n&&n[1]===0)e=u!=null&&runLow(d,add(n[0],-1));
    if(d===b[0]&&u>0&&l===false)e=false;
    D[d]={e,u:u||0};if(!e&&u!=null&&!off(d)){U.push(u);if(U.length>7)U.shift();}}
  const out=[];let c=null;Object.keys(D).sort().forEach(d=>{if(D[d].e){if(c&&gap(c.t,d)<=3){c.t=d;}else{c={a,f:d,t:d};out.push(c);}}});
  out.forEach(x=>{x.n=0;x.u=0;for(let d=x.f;d<=x.t;d=add(d,1)){if(off(d))continue;if(D[d].e)x.n++;x.u+=D[d].u;}const l=H[H.length-1];x.open=l[1]===0&&gap(x.t,F.today)<=1;});
  out.forEach(x=>{x.old=H[0][1]===0&&x.f===H[0][0];});return out.filter(x=>x.n>=1);   /* old = already empty when the diary began: not its miss */
}
const rowAt=(st,x,k,d)=>{const s=asOf(st,d)[x][k];return s?(x==='p'?P_:C_)(s):null;};
/* pace on the last n days it was really on sale before a day */
function paceBefore(st,F,a,day,n){const bad=new Set();(F._sp[a]||[]).forEach(x=>{for(let d=x.f;d<=x.t;d=add(d,1))bad.add(d);});let u=0,k=0;
  for(let d=add(day,-1),i=0;i<21&&k<n;i++,d=add(d,-1)){const s=sold(st,a,d);if(s==null)break;if(off(d)||bad.has(d))continue;u+=s;k++;}return k>=3?u/k:null;}
function lostOf(st,F,p,x){const before=paceBefore(st,F,p.asin,x.f,7);let g=0,k=0,u=0;
  for(let d=x.f;d<=x.t&&k<RULE.capDays;d=add(d,1)){if(off(d))continue;k++;const r=rowAt(st,'p',pk(p.asin),d)||{pace:0,src:''};
    u+=before!=null&&k<=14&&r.src.toLowerCase()!=='q'?before:r.pace;}
  u=Math.max(0,u-x.u);return{u:Math.round(u*10)/10,g:Math.round(u*(p.profit||0)),before};}
/* 4. THE CAUSE. The question is always: could a send on the last safe day (10 working days before empty) have saved it? First rule that fits wins. */
function pickCause(st,F,p,x){
  const a=pk(p.asin),L=wdAdd(x.f,-RULE.trip),first=days(st)[0]?kd(days(st)[0].slice(1)):x.f,seen=L>=first,base=seen?L:first,
    r=rowAt(st,'p',a,base),mine=F.ships.filter(s=>s.asin===p.asin),q=seen?1:0,nm=c=>F.partName[c]||'a part',dd=d=>+d.slice(8)+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+d.slice(5,7)-1];
  const out=(c,w,sure)=>({c,q:sure===0?0:q,w});if(!r)return out('D','The planner had no line for it then',0);
  const lost=lostOf(st,F,p,x),need=Math.max(1,(lost.before||r.pace)*x.n);
  /* data: a send put in days after it left */
  const late=mine.filter(s=>s.at&&gap(s.date,s.at)>=2&&s.date<=L&&s.date>=add(L,-14)&&s.units>=Math.min(need,(lost.before||r.pace)*30)*.5);if(late.length)return out('D',late[0].units+' sent '+dd(late[0].date)+' were put in on '+dd(late[0].at));
  /* enough left in time but was not on the shelf: the buffer for check-in was too short */
  const stuck=mine.filter(s=>s.date<=L&&s.date>=add(L,-30)).map(s=>{const v=F.recv[s.id];return{s,m:v?(v.received<v.shipped?Math.min(s.units,v.shipped-v.received):(v.first?v.first>x.f:v.last&&v.last>x.t)?s.units:0):0};}).filter(z=>z.m>=5&&z.m>=Math.min(need,(lost.before||r.pace)*30)*.5);
  if(stuck.length)return out('P',stuck[0].s.units+' sent '+dd(stuck[0].s.date)+' were still being checked in: our buffer was too short');
  /* every spell of 'send' up to the last safe day */
  let ask=null,block=null;for(let d=add(base,-9)<first?first:add(base,-9);d<=base;d=add(d,1)){const z=rowAt(st,'p',a,d);if(!z)continue;if(z.rec>0&&z.can>=Math.min(5,z.rec)&&!ask)ask={d,z};if(z.rec>0&&z.by)block={d:block?block.d:d,z};}
  const went=ask?mine.filter(s=>s.date>=ask.d&&s.date<=wdAdd(ask.d,RULE.act)).reduce((t,s)=>t+s.units,0):0,
    after=mine.filter(s=>s.date>=(ask?ask.d:base)&&s.date<=L).reduce((t,s)=>t+s.units,0),jump=lost.before!=null&&r.pace>0&&lost.before>=r.pace*RULE.jump&&lost.before-r.pace>=.5;
  if(ask&&went<ask.z.can*.5&&after<Math.min(need,ask.z.can)){const said=F.said&&F.said[p.asin+x.f];if(said&&/^(safe|nothing)/.test(said))return out('P','The screen said "'+said+'"; the rules of today ask for '+ask.z.can+' on '+dd(ask.d));const seenIt=!F.screen||F.screen[p.asin]<=L;const s1=mine.filter(s=>s.date>L).sort((m,n)=>m.date<n.date?-1:1)[0];
    return out('T','Asked for '+ask.z.can+' on '+dd(ask.d)+', '+(after?after+' went by '+dd(L):s1?'first send '+dd(s1.date):'none sent')+' (last safe day '+dd(L)+')',seenIt?1:0);}
  /* a part held it back: asked for in time? */
  if(block&&block.z.can<block.z.rec*.5){const c=block.z.by;let first_=null,row=null;for(const k of days(st)){const d=kd(k.slice(1));if(d>(seen&&x.n<10?L:x.f))break;const z=rowAt(st,'c',c,d);if(z&&z.buy>0&&(z.st==='b'||z.st==='s')){if(!first_){first_=d;row=z;}}else first_=null;}
    const ord=F.parts.filter(o=>ck(o.c)===c&&first_&&o.bought>=add(first_,-3)).sort((m,n)=>m.bought<n.bought?-1:1)[0];
    const fix=F.corr.find(k=>ck(k.c)===c&&k.diff>0&&k.on>=L&&k.on<=add(x.t,14)&&k.diff>=need);if(fix)return out('D',nm(c)+': '+fix.diff+' more found on the count of '+dd(fix.on));
    const set=rowAt(st,'c',c,base);if(!first_&&set&&(set.st==='e'||set.st==='r'))return out('D',nm(c)+' had no '+(set.st==='e'?'supplier':'delivery route')+' set, so it could not be put on the buy list');
    /* ordered within 2 days and it came on time: not the part's fault */
    const okd=ord&&ord.on&&ord.bought<=add(first_,2)&&(!row||wdGap(ord.bought,ord.on)<=wdGap(ord.bought,add(ord.bought,row.lead)));if(first_&&okd)return jump?out('C','Sold '+r2(lost.before)+' a day, planned on '+r2(r.pace)+'; '+nm(c)+' came on time but was not enough'):out('P',nm(c)+' came on time but the planner had not asked for enough');
    const lag=first_&&ord&&x.n>=10?wdGap(first_,ord.bought):0;if(lag>5&&ord.bought>x.f)return out('S','Empty '+x.n+' days: '+nm(c)+' was asked for on '+dd(first_)+' and ordered on '+dd(ord.bought)+', '+lag+' working days later',gap(first,first_)>1?1:0);
    const got=first_?F.parts.filter(o=>ck(o.c)===c&&o.on&&o.bought>=add(first_,-3)&&o.on<=x.f).reduce((t,o)=>t+o.qty,0):0;
    if(ord&&row&&got>0&&got<row.buy*.5)return out('S',nm(c)+': asked for '+row.buy+' on '+dd(first_)+', only '+got+' came before it ran out',gap(first,first_)>1?1:0);
    if(first_&&gap(first,first_)>1&&row&&add(first_,row.lead)>L)return jump?out('C','Sold '+r2(lost.before)+' a day, planned on '+r2(r.pace)+'; '+nm(c)+' then ran short'):out('P','Asked for '+nm(c)+' on '+dd(first_)+', too late for its '+row.lead+' days (last safe day '+dd(L)+')');
    if(first_)return out('S',nm(c)+' ran short: asked for '+dd(first_)+', '+(!ord?'no order found since':'ordered '+dd(ord.bought)+(ord.on?', in '+dd(ord.on)+' ('+wdGap(ord.bought,ord.on)+' working days'+(row&&row.lead?', '+row.lead+' days allowed':'')+')':', not in yet')),gap(first,first_)>1?1:0);
    if(jump)return out('C','Sold '+r2(lost.before)+' a day, planned on '+r2(r.pace)+'; '+nm(c)+' then ran short');
    return out('P','Did not ask for '+nm(c)+' in time');}
  if(jump)return out('C','Sold '+r2(lost.before)+' a day, planned on '+r2(r.pace));
  if(ask)return out('P','Asked for '+ask.z.can+' on '+dd(ask.d)+(ask.d>L?', after the last safe day '+dd(L):' and '+after+' went: not enough'));
  return out('P',r.rec>0?'Wanted '+r.rec+' but showed only '+r.can+' to send':'Said nothing to send on '+dd(base)+' ('+(r.at||0)+' at Amazon, '+(r.inb||0)+' on the way)');
}
function put(st,F,key,v){const o=st[key];if(o&&(o.t||o.o))return;                                                     /* closed, or corrected by Jack: never judged again */
  if(o&&o.c===v.c&&!v.t&&gap(o.z||F.today,F.today)<7)return;if(!v.t)v.z=F.today;st[key]=v;}
function judge(st,F){
  F._sp={};F.products.forEach(p=>{F._sp[p.asin]=emptySpells(st,F,p.asin);});const by={};F.products.forEach(p=>by[p.asin]=p);
  F.products.forEach(p=>{const a=pk(p.asin);
    /* ran out for a full day or more */
    F._sp[p.asin].filter(x=>!x.old).forEach(x=>{const old=Object.keys(st).find(k=>k[0]==='j'&&st[k].k==='o'&&k.slice(1,6)===a&&st[k].f<=x.t&&(st[k].t||F.today)>=x.f);const l=lostOf(st,F,p,x);if(!(l.u>0))return;
      const c=pickCause(st,F,p,x),T=(F.target||{})[p.asin],gone=T?F.ships.filter(s=>s.asin===p.asin&&s.date>=T.from&&s.date<=x.f).reduce((t,s)=>t+s.units,0):0,plan=T&&x.f<=T.to&&gone>=T.u*.95;if(plan){c.c='C';c.q=1;c.w='Sold out: '+gone+' sent against a target of '+T.u;}put(st,F,old||'j'+a+dk(x.f),{k:'o',f:x.f,t:x.open?null:x.t,n:x.n,u:l.u,g:l.g,c:c.c,q:c.q,w:c.w,x:plan?1:undefined});});
    /* too much: only once units have really sat 90 days after they became sellable, oldest sold first */
    const H=(F.counts[p.asin]||[]).slice(-1)[0];if(H&&H[1]>=5){let left=H[1];F.ships.filter(s=>s.asin===p.asin).sort((m,n)=>m.date<n.date?1:-1).forEach(s=>{const u=Math.min(left,s.units);left-=u;
      const due=add(wdAdd(s.date,RULE.trip),RULE.over);if(u>=5&&due<=F.today){const r=rowAt(st,'p',a,s.date),now=rowAt(st,'p',a,F.today);const slow=r&&now&&r.pace>=now.pace*RULE.jump;
        put(st,F,'j'+a+dk(s.date)+'v',{k:'v',f:s.date,t:F.today,n:gap(due,F.today)+RULE.over,u,g:Math.round(u*(p.cost||0)),c:slow?'C':'P',q:r?1:0,w:s.units+' sent, '+u+' left after '+(gap(due,F.today)+RULE.over)+' days on sale'+(!r?'; it went before the diary began':r.rec&&s.units>r.rec*1.25?'; the planner asked for '+r.rec:'')});}});}
    /* was the pace right? tested on the 1st and the 15th, after 14 selling days, never while a season uplift runs */
    days(st).filter((k,i,A)=>st[k].f===1||(+k.slice(5)>=15&&i&&(A[i-1].slice(0,5)!==k.slice(0,5)||+A[i-1].slice(5)<15))).forEach(k=>{const d0=kd(k.slice(1)),r=rowAt(st,'p',a,d0),key='j'+a+k.slice(1)+'f';if(!r||st[key]||!(r.pace>0)||/[A-Z]/.test(r.src))return;let u=0,n=0,miss=0,d=d0;
      const bad=d=>F._sp[p.asin].some(x=>d>=x.f&&d<=x.t);for(;d<F.today&&n<RULE.test;d=add(d,1)){if(off(d))continue;const s=sold(st,p.asin,d);if(s==null){if(n)continue;return;}if(bad(d)){if(++miss>14)return;continue;}u+=s;n++;}
      if(n<RULE.test)return;const real=u/n;if(!far(real,r.size,RULE.paceOff,.2)||Math.abs(u-r.size*n)<5)return;const b4=paceBefore(st,F,p.asin,d0,14);
      const c=miss>=7?'S':r.src.toLowerCase()==='t'?'P':b4!=null&&!far(b4,r.size,RULE.paceOff,.2)?'C':'P';
      put(st,F,key,{k:'f',f:d0,t:d,n,u:Math.round(u-r.size*n),g:0,c,q:b4!=null?1:0,w:'Planned '+r2(r.size)+' a day, sold '+r2(real)});});});
  /* asked for, parts ready, and more than 5 working days before anything went (or never): kept only where no stock-out already says so */
  F.products.forEach(p=>{const a=pk(p.asin);let s0=null;const end=(d1)=>{if(!s0)return;const f=s0.d,go=F.ships.filter(s=>s.asin===p.asin&&s.date>=f).sort((m,n)=>m.date<n.date?-1:1)[0],to=go&&(!d1||go.date<=d1)?go.date:d1||F.today,n=wdGap(f,to);
      const H=(F.counts[p.asin]||[]).slice(-1)[0],T=(F.target||{})[p.asin],sent=go&&go.date===to,done=T&&F.ships.filter(s=>s.asin===p.asin&&s.date>=T.from&&s.date<=f).reduce((t,s)=>t+s.units,0)>=T.u*.95;
      if(n>5&&(sent||!d1)&&!done&&!F._sp[p.asin].some(x=>!x.old&&x.t>=f&&x.f<=wdAdd(to,RULE.trip))){const typed=s0.z.src.toLowerCase()==='t',idle=!sent&&n>20&&H&&H[1]>0;
        put(st,F,'j'+a+dk(f)+'n',{k:'n',f,t:sent?to:null,n,u:s0.z.can,g:0,c:typed?'D':idle?'P':'T',q:typed||idle?0:1,w:'Asked for '+s0.z.can+', '+(sent?go.units+' went after '+n+' working days':'nothing sent in '+n+' working days'+(typed?'; it runs on a typed monthly figure, which may be out of date':idle?' and it still has '+H[1]+' at Amazon: it asked too early':''))});}s0=null;};
    days(st).forEach(k=>{const r=un(st[k].p)[a];if(!r)return;const z=P_(r),d=kd(k.slice(1)),ask=z.can>=5&&z.rec>0;if(ask&&!s0)s0={d,z};else if(!ask&&s0)end(d);});end(null);});
  /* deliveries: working days, against what the planner allowed on the day it was ordered */
  F.parts.forEach((o,i)=>{if(!o.on||o.on<o.bought)return;const r=rowAt(st,'c',ck(o.c),o.bought);if(!r||!r.lead)return;const allow=wdGap(o.bought,add(o.bought,r.lead)),took=wdGap(o.bought,o.on);
    if(took<allow+3)return;put(st,F,'l'+ck(o.c)+dk(o.bought),{k:'l',f:o.bought,t:o.on,n:took-allow,u:o.qty,g:0,c:'S',q:1,w:(F.partName[ck(o.c)]||'A part')+': '+took+' working days, '+allow+' allowed'});});
  /* the month's score: sends asked for, and done within 2 working days */
  const M={};F.products.forEach(p=>{let on=false;const a=pk(p.asin);days(st).forEach(k=>{const s=un(st[k].p)[a];if(!s)return;const z=P_(s),d=kd(k.slice(1)),ask=z.can>=5&&z.rec>0;
    if(ask&&!on&&wdAdd(d,RULE.act)<F.today){const m=M['m'+k.slice(1,5)]=M['m'+k.slice(1,5)]||{a:0,s:0};m.a++;if(F.ships.some(x=>x.asin===p.asin&&x.date>=d&&x.date<=wdAdd(d,RULE.act)))m.s++;}on=ask;});});
  Object.keys(M).forEach(k=>{const o=st[k]||{};if(!o.z||o.z===0)st[k]=Object.assign({},o,M[k]);});
  delete F._sp;return st;
}
/* 5. THIN. Product rows live 110 days (90 at Amazon + the trip + a margin), part rows 75 (the 66-day rail route + a margin); then only the month's totals and the judged misses stay. */
function thin(st,today){const cut=add(today,-RULE.keepDays);
  Object.keys(st).forEach(k=>{if(!/^[ds]\d{6}$/.test(k))return;const d=kd(k.slice(1));if(k[0]==='d'&&d<add(today,-RULE.keepParts))delete st[k].c;if(d>=cut)return;const m='m'+k.slice(1,5);
    if(st[m])st[m].z=1;delete st[k];});                              /* z = the month is closed, its totals are final */
  /* small ones go first: pace, delivery and not-done notes after 180 days, then the cheapest once there are 200 */
  const old=add(today,-180);Object.keys(st).forEach(k=>{if(/^[jl]/.test(k)&&/[fln]/.test(st[k].k)&&st[k].f<old&&st[k].t)delete st[k];});
  const J=Object.keys(st).filter(k=>/^[jl]/.test(k)).sort((a,b)=>(st[a].g||0)-(st[b].g||0)||(st[a].f<st[b].f?-1:1));while(J.length>RULE.maxJ)delete st[J.shift()];return st;}
/* the oldest day kept must stand alone: it is made a full row (f:2) before the days it leaned on go */
function thinSafe(st,today){const cut=add(today,-RULE.keepDays),k=days(st).find(k=>kd(k.slice(1))>=cut);
  if(k&&!st[k].f&&days(st)[0]<k){const o=asOf(st,kd(k.slice(1)));st[k]=Object.assign({},st[k],{f:st[k].f||2,p:pack(o.p),c:pack(o.c)});}return thin(st,today);}
const setCause=(st,key,c)=>{if(st[key]&&CAUSE[c])st[key].o=c;return st[key];};                                       /* Jack's own answer beats the rule */
const size=st=>JSON.stringify(st).length;
/* 6. SHOW */
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
function entries(st,F){const nm={};F.products.forEach(p=>nm[pk(p.asin)]=p.name);
  return Object.keys(st).filter(k=>/^[jl]/.test(k)).map(k=>{const e=st[k];return Object.assign({key:k,cause:e.o||e.c,name:k[0]==='l'?(F.partName[k.slice(1,6)]||'A part'):(nm[k.slice(1,6)]||k.slice(1,6))},e);}).sort((a,b)=>(b.g||0)-(a.g||0)||(b.f<a.f?-1:1));}
const dm=d=>d?+d.slice(8)+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+d.slice(5,7)-1]:'';
const line=e=>e.x?`${dm(e.f)}: ${e.name}. Sold out as planned, not a miss (about £${e.g} more was there). ${e.w}.`:`${dm(e.f)}${e.t?(e.t!==e.f?' to '+dm(e.t):''):' to now'}: ${e.name}. ${KIND[e.k]}${e.k==='o'?`, ${e.n} day${e.n===1?'':'s'}, about £${e.g} lost`:e.k==='v'?`, £${e.g} tied up`:''}. ${CAUSE[e.cause]}${e.q?'':' (likely)'}: ${e.w}.`;
function summary(st,F,from){const E=entries(st,F).filter(e=>!from||(e.t||F.today)>=from),o=E.filter(e=>e.k==='o'&&!e.x),c={};o.forEach(e=>{const z=c[e.cause]=c[e.cause]||{n:0,g:0};z.n++;z.g+=e.g;});const x=E.filter(e=>e.x);return{E,o,c,xn:x.length,xg:x.reduce((t,e)=>t+(+e.g||0),0),lost:o.reduce((t,e)=>t+e.g,0),over:E.filter(e=>e.k==='v').reduce((t,e)=>t+e.g,0)};}
/* planned against sold, day by day: what the planner said THAT day against that day's sales. Only days on sale, never 24-26 Dec, never
   a day a Christmas target was running (a capital letter in the pace source) — that is a target, not a pace. */
function score(st,F){const D=days(st)[0];if(!D)return[];const d0=kd(D.slice(1)),by={},out=[];
  F.products.forEach(p=>{const bad=new Set();emptySpells(st,F,p.asin).forEach(x=>{for(let d=x.f;d<=x.t;d=add(d,1))bad.add(d);});by[pk(p.asin)]={p,bad,u:0,n:0,w:0};});
  let cur={};for(let d=d0;d<F.today;d=add(d,1)){const e=st['d'+dk(d)];if(e){if(e.f)cur={};Object.assign(cur,un(e.p));}if(off(d))continue;
    Object.keys(by).forEach(k=>{const b=by[k];if(!cur[k]||b.bad.has(d))return;const z=P_(cur[k]);if(!(z.pace>0)||/[A-Z]/.test(z.src))return;const v=sold(st,b.p.asin,d);if(v==null)return;b.u+=v;b.n++;b.w+=z.size;});}
  Object.values(by).forEach(b=>{if(b.n)out.push({name:b.p.name,plan:b.w/b.n,real:b.u/b.n,n:b.n,u:b.u,want:b.w,gap:Math.abs(b.u-b.w)*(b.p.profit||1)});});
  return out.sort((x,y)=>y.gap-x.gap);}
/* what a better plan would have saved: asked too late or too little, and sold faster than planned */
function plan(s){const z=k=>s.c[k]||{n:0,g:0};return{n:z('P').n+z('C').n,g:z('P').g+z('C').g};}
function render(st,F,from){const s=summary(st,F,from),m=st['m'+dk(F.today).slice(0,4)]||{a:0,s:0},g=n=>'£'+Math.round(n).toLocaleString('en-GB'),t=asOf(st,F.today).p,nm={};F.products.forEach(p=>nm[pk(p.asin)]=p.name);
  const today=Object.keys(t).map(k=>[k,P_(t[k])]).filter(z=>z[1].rec>0).sort((a,b)=>b[1].rec-a[1].rec),SC=score(st,F).filter(x=>x.n>=3),P=plan(s),ds=days(st),f1=n=>(Math.round(n*10)/10).toFixed(1);
  const k=(v,l,c)=>`<div class="jkKpi ${c||''}"><b>${v}</b><span>${l}</span></div>`,off2=x=>x.n>=7&&Math.abs(x.real-x.plan)>.3*Math.max(x.real,x.plan)&&Math.abs(x.u-x.want)>=5;
  /* Jack, 28 Dec: "improve dead space" — full width, three panels the same height, one line a miss */
  const C=Object.keys(CAUSE).map(c=>[CAUSE[c],(s.c[c]||{n:0}).n,(s.c[c]||{g:0}).g]).concat(s.xn?[['Christmas target too low (planned)',s.xn,s.xg]]:[]).sort((x,y)=>y[2]-x[2]),top=Math.max(1,...C.map(c=>c[2])),
    say=w=>esc(String(w||'').replace(/\d+\.\d+/g,x=>f1(+x))),off=x=>{const d=x.plan>0?Math.round((x.real/x.plan-1)*100):0;return Math.abs(d)<10?'about right':Math.abs(d)+'% '+(d<0?'less':'more');};
  const f2=(x,v)=>Math.min(x.plan,x.real)<.5?v.toFixed(2):f1(v);
  const box=(h,sub,b,cl)=>`<section class="pBox ${cl||''}"><header><b>${h}</b><span>${sub}</span></header><div class="pBoxB">${b}</div></section>`;
  return `<div class="pDry"><div class="jkKpis">${k(g(s.lost),'lost by running out · '+s.o.length+' time'+(s.o.length===1?'':'s'),s.lost?'bad':'ok')}${k(g(P.g),'plan too low or too late · '+P.n+' time'+(P.n===1?'':'s'),P.n?'warn':'ok')}${k(m.a?m.s+' of '+m.a:'—','sends done in 2 working days')}${k(g(s.over),'sat at Amazon over 90 days',s.over?'warn':'ok')}</div>
<div class="pDryG">${box('Why we ran out','where the money went',C.map(c=>`<div class="pBar${c[2]?'':' nil'}"><span>${c[0]}</span><b>${g(c[2])}</b><i><u style="width:${c[2]?Math.max(2,Math.round(c[2]/top*100)):0}%"></u></i><em>${c[1]} time${c[1]===1?'':'s'}</em></div>`).join(''),'pWhy')}
${box('Was the pace right?','a day, while in stock',SC.length?`<table><tr><th>Product</th><th class="n">Planned</th><th class="n">Sold</th><th>Sold v plan</th></tr>${SC.slice(0,12).map(x=>`<tr class="${off2(x)?'bad':''}" title="${x.n} days on sale"><td>${esc(x.name)}</td><td class="n">${f2(x,x.plan)}</td><td class="n">${f2(x,x.real)}</td><td>${off(x)}</td></tr>`).join('')}</table>`:'<p>Needs three days of sales first.</p>')}
${box('What it said first thing today',today.length+' to send',`<table><tr><th>Product</th><th class="n">Send</th><th></th></tr>${today.map(([a,z])=>`<tr><td>${esc(nm[a]||a)}</td><td class="n">${z.can} of ${z.rec}</td><td>${z.by?'waiting for '+esc(F.partName[z.by]||'a part'):z.can?'ready':'nothing ready'}</td></tr>`).join('')}</table>`,'pToday')}</div>
${box('Biggest misses','wrong cause? pick the right one',s.E.length?`<table><tr><th>When</th><th>Product</th><th class="n">Empty</th><th class="n">Lost</th><th>What happened</th><th>Cause</th></tr>${s.E.slice(0,10).map(e=>`<tr data-k="${esc(e.key)}"><td>${dm(e.f)}${e.t?(e.t!==e.f?' to '+dm(e.t):''):' to now'}</td><td><b>${esc(e.name)}</b></td><td class="n">${e.k==='o'?e.n+' day'+(e.n===1?'':'s'):esc(KIND[e.k])}</td><td class="n"><b class="pLost">${g(e.g||0)}</b></td><td>${say(e.w)}${e.q||e.x?'':' <i>(likely)</i>'}</td><td>${e.x?'Sold out as planned':`<select title="Wrong cause? Pick the right one" onchange="LV3.diaryCause('${esc(e.key)}',this.value)">${Object.keys(CAUSE).map(c=>`<option value="${c}"${c===e.cause?' selected':''}>${CAUSE[c]}</option>`).join('')}</select>`}</td></tr>`).join('')}</table>`:'<p>None so far.</p>','pMiss')}
<div class="pDryH"><span>Started ${ds[0]?dm(kd(ds[0].slice(1))):'today'} · ${ds.length} day${ds.length===1?'':'s'} written</span><button class="csAct" onclick="LV3.diaryMd()">Download .md</button></div></div>`;}
function markdown(st,F,from){const s=summary(st,F,from);let o=`# Planner diary to ${F.today}\n\nLost by running out: about £${s.lost} over ${s.o.length} times.\n\n## Why\n`;Object.keys(CAUSE).forEach(c=>{const z=s.c[c];if(z)o+=`- ${CAUSE[c]}: ${z.n} times, about £${z.g}\n`;});if(s.xn)o+=`- Christmas target too low (sold out as planned): ${s.xn} times, about £${Math.round(s.xg)} not taken\n`;
  const SC=score(st,F).filter(x=>x.n>=3);if(SC.length)o+='\n## Was the pace right?\n'+SC.map(x=>'- '+x.name+': planned '+r2(x.plan)+' a day, sold '+r2(x.real)+' over '+x.n+' days on sale').join('\n')+'\n';
  o+='\n## Every miss, biggest first\n'+s.E.map(e=>'- '+line(e)).join('\n')+'\n\n## What the planner said, day by day (only lines that changed)\n';const nm={};F.products.forEach(p=>nm[pk(p.asin)]=p.name);
  days(st).slice(-14).reverse().forEach(k=>{o+=`\n### ${kd(k.slice(1))}\n`;const p=un(st[k].p);Object.keys(p).forEach(a=>{const z=P_(p[a]);o+=`- ${nm[a]||a}: sells ${z.pace} a day, ${z.at==null?'?':z.at} at Amazon, ${z.inb} on the way, wants ${z.rec}, can send ${z.can}${z.by?', waiting for '+(F.partName[z.by]||z.by):''}\n`;});});return o;}
/* 7. IN THE APP: facts from what PLUB already holds. `x` = {D,SFRUN,ships,profitOf,unitCostOf,today} */
function factsFromApp(x){const D=x.D,S=D.settings,F={today:x.today,products:[],partName:{},counts:S.amzHist||{},recv:{},parts:[],corr:[],ships:[]};
  D.products.forEach(p=>{if(!p.archived&&p.asin)F.products.push({asin:p.asin,name:p.name,profit:x.profitOf(p)||0,cost:x.unitCostOf(p)||0});});
  D.components.forEach(c=>{F.partName[ck(c.id)]=c.name;(c.layers||[]).forEach(l=>{if(l.corr||!l.date||l.ofOrd)return;F.parts.push({c:c.id,bought:l.date,qty:+l.ord||+l.qty||0,on:l.arr?String(l.recvOn||l.closed||'').slice(0,10)||null:null,sup:l.sup});});});
  (x.ships||[]).forEach(s=>F.ships.push({asin:s.asin,date:String(s.date).slice(0,10),at:s.at?String(s.at).slice(0,10):null,units:+s.units||0,id:s.shipId}));
  (((S.sfRecv||{}).list)||[]).forEach(r=>{F.recv[r.id]={shipped:+r.shipped||0,received:+r.received||0,last:r.lastReceived||null,first:((S.sfRecvFirst||{})[r.id]||{}).exact?S.sfRecvFirst[r.id].d:null};});
  Object.values(S.corrections||{}).forEach(k=>{if(!k.undone&&k.kind==='component')F.corr.push({c:k.oid,on:k.on,diff:+k.diff||0});});return F;}
const API={CAUSE,KIND,RULE,snapshot,record,recordSales,asOf,judge,pickCause,emptySpells,thin:thinSafe,setCause,size,entries,summary,plan,score,line,render,markdown,factsFromApp,P_,C_,pk,ck,add,wdAdd,wdGap,setWork:f=>{isWork=f;}};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.PLUBDIARY=API;
})(typeof globalThis!=='undefined'?globalThis:this);
