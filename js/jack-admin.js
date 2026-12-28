/* BDL PrepHub — js/jack-admin.js — Jack’s Admin: money promised, his cards, ask Jack, triage + due dates.
   Cut from the single app.js on 2026-09-10 (b560). Classic script: shared global scope, load order matters. */
/* ── MONEY PROMISED BUT NOT PAID ────────────────────────────────────────────
   Jack, 16 Aug: "turns grey as it's sorted and that gets put on my sheets
   after 24 hours… it goes off her sheet but stays on mine so I know I'm owed
   money." A supplier's promise closes Sarah's job, but the cash has not
   landed — so when the 24-hour undo window runs out the row leaves her queue
   and appears here instead. Deliberately NOT counted in `n`: this is not work
   waiting on him, it is a debt he is watching. Same row, his side of it —
   nothing is duplicated. */
function moneyOwed(){
  return rows.filter(r=>{
    const q=r.resolution;
    if(!q||q.state!=='approved')return false;
    if(q.what!=='refund-done'&&q.what!=='no-refund')return false;
    if(q.moneyIn)return false;                       // he has confirmed it landed
    if(q.moneyOff)return false;                      // written off — no money is coming
    const at=new Date(q.approvedAt||q.at||0).getTime();
    return Date.now()-at>=864e5;                     // after the undo window
  }).map(r=>{
    const q=r.resolution;
    const at=new Date(q.approvedAt||q.at||0).getTime();
    const cogs=parseSKU(r.sku).cogs||0;
    /* the claim is for the units that went missing. Once they are written off
       the row balances, so the live sum reads 0 — falling back to the whole
       order then billed Amazon for stock that actually turned up. */
    const units=(parseInt(q.refundUnits)||0)||Math.max(0,(r.exp||r.ship||0)-(parseInt(r.rcvd)||0)-(parseInt(r.cancelledQty)||0))||(parseInt(r.cancelledQty)||0)||(r.exp||0);   /* b701: the units taken off, never the whole order */
    return{r,q,units,waiting:Math.floor((Date.now()-at)/864e5),
      value:cogs*units};
  }).sort((a,b)=>b.waiting-a.waiting);
}
/* He has seen the money. This is the only thing that closes the debt. */
/* the refund has been raised in the Amazon account — job done, off the list */
async function refundRaised(rid){
  const r=_rowById(rid);if(!r||!r.resolution)return;
  r.resolution.refundRaised={by:_who(),at:new Date().toISOString()};
  const ch=r.resolution.chase;if(ch)ch.log=(ch.log||[]).concat([{at:new Date().toISOString(),by:_who(),what:'Refund raised in the Amazon account'}]);
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn\'t save — nothing was recorded','er');return;}
  logAudit('Refund raised',`${r.sku||r.asin||''} — by ${_who()}`);
  toast('Refund raised — done','ok');
  renderJack();try{renderAdmin();renderDashboard();}catch(e){}
}
/* a refund that is never going to be paid — off the money list, still on the
   record. Never silent: it says so in the log and the audit trail. */
async function amzWriteOff(rid){
  const r=_rowById(rid);if(!r||!r.resolution)return;
  const now=new Date().toISOString();
  const ch=r.resolution.chase||{path:'never-arrived',step:'',due:'',log:[]};
  ch.log=(ch.log||[]).concat([{at:now,by:_who(),what:'Written off — Amazon would not refund'}]);
  r.resolution=Object.assign({},r.resolution,{moneyOff:{by:_who(),at:now,why:'Amazon would not refund'},chase:ch});
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn\u2019t save — nothing was recorded','er');return;}
  logAudit('Refund written off',`${r.sku||r.asin||''} — no money coming, by ${_who()}`);
  toast('Written off — off the money list, still in the record','ok');
  renderJack();try{renderAdmin();renderDashboard();}catch(e){}
}
async function moneyLanded(rid){
  const r=_rowById(rid);if(!r||!r.resolution)return;
  r.resolution.moneyIn={by:_who(),at:new Date().toISOString()};
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn\'t save — nothing was recorded','er');return;}
  logAudit('Refund received',`${r.sku||r.asin||''} — confirmed by ${_who()}`);
  toast('Marked as received — off the money list','ok');
  renderJack();try{renderAdmin();renderDashboard();}catch(e){}
}
/* Jack, 16 Aug, on a refund that never lands: "I move it back on her sheet to
   escalate." The closure is undone, the row returns to her queue at the chase
   step carrying its whole history, and his reason is on it. */
async function escalateMoney(rid){
  const r=_rowById(rid);if(!r||!r.resolution)return;
  const keep=r.resolution.chase||{path:'never-arrived',step:'waiting',log:[]};
  keep.step='waiting';keep.due='';
  keep.log=(keep.log||[]).concat([{at:new Date().toISOString(),by:_who(),
    what:'Refund was promised but never arrived — sent back to escalate'}]);
  /* b713: closing it took the units off what is owed. Sent back, they are owed again, or Sarah gets a row with nothing to chase */
  const q=r.resolution,sn=q.closeSnap&&q.closeSnap.before&&q.closeSnap.after?q.closeSnap:null;
  if(sn){const moved=_SNAP_COUNT.filter(k=>!_snapSame(k,r[k],sn.after[k]));
    _SNAP_COUNT.forEach(k=>{if(!moved.includes(k)&&!_snapSame(k,r[k],sn.before[k]))r[k]=_snapBack(k,sn.before[k]);});
    if(!moved.length)_SNAP_LABEL.forEach(k=>{if(!_snapSame(k,r[k],sn.before[k]))r[k]=_snapBack(k,sn.before[k]);});}
  else if(q.refundRaised&&(parseInt(q.refundUnits)||0)>0)r.cancelledQty=Math.max(0,(parseInt(r.cancelledQty)||0)-(parseInt(q.refundUnits)||0));
  r.archived=false;
  r.resolution=Object.assign({},q,{state:'rejected',kind:'check',what:'jack-check',chase:keep,
    rejectedBy:_who(),rejectNote:'The refund never landed — chase them again and escalate it.',
    at:new Date().toISOString()});
  ['approvedBy','approvedAt','closeSnap','apprSnap','refundRaised','refundUnits','moneyIn','moneyOff'].forEach(k=>{delete r.resolution[k];});
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn\'t save — nothing was recorded','er');return;}
  logAudit('Refund escalated',r.sku||r.asin||'');
  try{fireWebhook(`${_who()} sent "${r.prod||r.sku||''}" back to Sarah — the promised refund never arrived`,{event:'money_escalated'});}catch(e){}
  toast('Back on Sarah\'s sheet to escalate','ok');
  renderJack();try{renderAdmin();renderDashboard();}catch(e){}
}

// ── JACK'S ADMIN ──────────────────────────────────────────────────────────────
/* Jack, 08 Aug: "I absolutely hate the current Issues page… it feels messy and
   doesn't fit how the process actually works." It was a list of problems with
   nobody's name on it, sitting beside a queue organised by who owns things, so
   the same row appeared twice and the two drifted apart.
   Every live item belongs to exactly one of them. This is his half. */
function paintJackBadge(){/* badge retired — Jack, 30 Aug: "get rid of the 4" */}
/* b670: an escalation is a row where we believe something is wrong — Sarah/Becki escalated past a refused check, or a
   close-off that the check says can't be right (looksWrong). Returns the reason, or ''. */
function _jkEscOf(id){
  /* an order-check card (one per product) is an escalation when any of its rows is */
  if(/^oc:/.test(String(id||''))){const A=String(id).slice(3).toUpperCase();
    const x=rows.find(r=>!r.archived&&String(r.asin||'').toUpperCase()===A&&(_jkEscLive(r.resolution||{})||(r.resolution||{}).looksWrong&&(r.resolution||{}).state==='proposed'));
    return x?_jkEscOf(x.uuid||x.id):'';}
  const r=typeof _rowById==='function'?_rowById(id):null;if(!r||r.archived)return '';
  const q=r.resolution||{};
  if(_jkEscLive(q))return q.escalation.why||'Escalated';
  if(q.looksWrong&&q.state==='proposed')return `${q.looksWrong.by||'Sarah'} wanted to close it, but the check says it can’t be right`;
  return '';
}
/* b680: an escalation belongs to the question it was raised with — once that question is answered (or replaced by a
   newer one) the old reason stops pinning the row to the top */
function _jkEscLive(q){if(!q||!q.escalation||q.state!=='asked')return false;
  const a=Date.parse(q.escalation.at||''),b=Date.parse(q.at||'');return !(a&&b)||Math.abs(a-b)<120000;}
/* escalations first, keeping the chosen sort inside each group */
function _jkEscFirst(items){const e=items.filter(it=>it.esc),o=items.filter(it=>!it.esc);items.length=0;items.push(...e,...o);return items;}
/* b678 (Jack, 13 Nov: "look how unsmooth this is — just not smooth at all"): what is on his screen stays where it is
   when the page redraws. _jkAnchor = what to keep in place (set by a press: the new card goes where the row was); with
   none set, the first card he can see stays put — an answered row closes up and the next one takes its place.
   _jkHold: a press that saves several things draws the page once, at the end, not once per save. */
let _jkHold=0,_jkHoldAt=0,_jkAnchor=null,_jkItemCache={};
const _ocAutoJoin=new Set();   /* b680: a card made on the old version heals itself once */
const _ocMoreOpen=new Set();
function _jkSel(id){try{return CSS.escape(String(id));}catch(e){return String(id).replace(/["\\]/g,'\\$&');}}
function _jkScroller(w){let s=w;while(s&&s!==document.body&&s!==document.documentElement){const oy=getComputedStyle(s).overflowY;
  if((oy==='auto'||oy==='scroll')&&s.scrollHeight>s.clientHeight+2)return s;s=s.parentElement;}return document.scrollingElement||document.documentElement;}
function _jkHoldOn(){_jkHold++;_jkHoldAt=Date.now();}
function _jkHoldOff(){_jkHold=Math.max(0,_jkHold-1);}
function _jkAnchorSet(id,top,flash){_jkAnchor={id:String(id),top:top==null?null:top,flash:!!flash};}
/* b678: a tick redraws its own card only */
function _ocRepaint(A){
  const w=document.getElementById('jackWrap');
  const tr=w&&w.querySelector(`tr[data-jk="${_jkSel('oc:'+A)}"]`),c=_jkItemCache['oc:'+A];
  if(!tr||!c||document.hidden||!_pageActive('page-jack')){renderJack();return;}
  const P=_ocPlan(A);if(!P||!P.stuck.length){renderJack();return;}
  const it=Object.assign({},c.it,{P,owedU:P.rows.reduce((t,x)=>t+x.owed,0)});
  const tb=document.createElement('tbody');tb.innerHTML=_ocCardHtml(it,c.x);
  const nw=tb.firstElementChild;if(!nw){renderJack();return;}
  tr.replaceWith(nw);_jkItemCache['oc:'+A]={it,x:c.x};
}
/* b678: the extra answers on an order that was booked in and sent in full — sheet quantity, part cancelled */
function ocMoreShow(A,key,btn){_ocMoreOpen.add(A+'|'+key);const s=btn&&btn.previousElementSibling;if(s&&s.classList.contains('ocMoreW'))s.classList.add('on');if(btn)btn.remove();}
/* 22 Dec 2026 (Jack: "any pain points"). 47 of the 54 things on his page were the same question — look the order up
   on its Amazon account, say what it shows — each on a card 250px tall, in date order, so he changed account almost
   every card. The short list: one line each, grouped by the account to be signed in to, the order numbers copied in
   one press. Its buttons ARE the card's own (same onclick), only with shorter words; More opens the full card. */
let _jkShort=(()=>{try{return localStorage.getItem('jk_short')==='1';}catch(e){return false;}})();
const _jkSlOpen=new Set();
/* b707 (Jack, 22 Dec: "the 10 biggest by value each day first, not all 61 at once"). The day's ten are picked once, so the
   number goes DOWN as he answers. Escalations always show. A search, a filter or "Show all" shows everything. */
const JK_TEN=10;let _jkTenOn=true,_jkSortPicked=false;
const _jkTenIds=it=>it.kind==='ordchk'&&it.P?[...(it.P.stuck||[]),...(it.P.rows||[]).map(x=>x.r)].filter(Boolean).map(r=>String(r.uuid||r.id)):[String(it.id)];
function _jkTenGet(){try{const t=JSON.parse(lsGet('jk_ten')||'null');return t&&t.d===todayISO()?t:null;}catch(e){return null;}}
function _jkTenPick(list,keep){
  if(!_jkTenOn||_jkKind!=='all'||_jkQ||_jkSup!=='all'||_jkAcct!=='all')return null;
  const all=list.filter(it=>it.kind!=='fix'&&!it.esc);
  let t=_jkTenGet();if(!t&&all.length<=JK_TEN)return null;
  if(!t){const top=all.slice().sort((a,b)=>(b.value||0)-(a.value||0)).slice(0,JK_TEN);
    t={d:todayISO(),n:top.length,ids:top.reduce((x,it)=>x.concat(_jkTenIds(it)),[])};
    if(typeof _handReady!=='function'||_handReady())lsSet('jk_ten',JSON.stringify(t));}   /* kept once everything has loaded */
  const S=new Set(t.ids),mine=it=>_jkTenIds(it).some(i=>S.has(i))||(keep&&String(it.id)===String(keep)&&it.kind==='ordchk');
  const ten=all.filter(mine);if(!_jkSortPicked)ten.sort((a,b)=>(b.value||0)-(a.value||0));   /* b713: biggest first until he picks a sort — then his */
  const rest=all.length-ten.length;
  return{show:list.filter(it=>it.kind==='fix'||it.esc).concat(ten),left:ten.length,n:t.n||JK_TEN,rest,val:ten.reduce((a,i)=>a+(i.value||0),0),all:list.filter(it=>it.kind!=='fix').length};
}
function jkTenAll(on){_jkTenOn=!on;renderJack();}
function jkTenMore(){try{localStorage.removeItem('jk_ten');}catch(e){}_jkTenOn=true;renderJack();}
function _jkTenBar(t){
  if(!t){return _jkTenOn||_jkKind!=='all'||_jkQ?'':`<div class="jkTenBar"><b>Showing everything</b><button class="csAct plain" onclick="jkTenAll(false)">Back to today’s ${JK_TEN}</button></div>`;}
  return `<div class="jkTenBar">${t.left?`<b>Today’s ${fmt(t.n)} biggest</b><span>${fmt(t.left)} left · ${fmtGBP2(t.val)}</span>`:`<b>Today’s ${fmt(t.n)} are done</b><span>${t.rest?fmt(t.rest)+' smaller ones waiting':'nothing else waiting'}</span>`}
    ${t.rest?`${t.left?'':`<button class="csAct go" onclick="jkTenMore()">Next ${fmt(Math.min(JK_TEN,t.rest))}</button>`}<button class="csAct plain" onclick="jkTenAll(true)">Show all ${fmt(t.all)}</button>`:''}</div>`;
}
const _jkSlE=s=>String(s).replace(/'/g,"\\'");
function jkShortTog(){_jkShort=!_jkShort;try{lsSet('jk_short',_jkShort?'1':'0');}catch(e){}_jkSlOpen.clear();renderJack();}
function jkSlTog(id){id=String(id);if(_jkSlOpen.has(id))_jkSlOpen.delete(id);else _jkSlOpen.add(id);renderJack();}
function jkSlCopy(btn){
  const t=String(btn.dataset.oids||'').split(' ').filter(Boolean);
  navigator.clipboard.writeText(t.join('\n')).then(()=>toast(`${t.length} order number${t.length===1?'':'s'} copied`),()=>toast('Could not copy','er'));
}
/* the card's own buttons, shortened — nothing is offered here when the question needs its full words */
function _jkSlActs(acts){
  const h=String(acts||'');
  if(/jackDupAnswer\(|not sent\. What does/.test(h))return '';
  const W=[[/onclick="ocStartFromJack\(/,'Delivered'],[/onclick="jackAnswered\('[^']*','Arrived/,'Delivered'],[/onclick="jkMoneyAsk\(/,'Cancelled'],
    [/onclick="amzClaimMine\(/,'Never arrived'],[/onclick="jackAnswered\('[^']*','NOT arrived/,'Never arrived'],
    /* b713: a "raise it with Amazon" card showed only its date button */
    [/onclick="amzMoneyBox\(/,'Sorted\u2026'],[/onclick="jkBeckiAgain\(/,'Give Becki longer'],[/onclick="ocCopyClaim\(/,'Copy message'],
    [/onclick="jackAmzDate\([\s\S]*>Replacement/,'Replacement coming\u2026'],[/onclick="jackAmzDate\(/,'Still coming\u2026']];
  return (h.match(/<button[\s\S]*?<\/button>/g)||[]).map(b=>{const w=W.find(([rx])=>rx.test(b));
    return w?b.replace(/>[^<>]*<\/button>$/,'>'+w[1]+'</button>'):'';}).join('');
}
function _jkSlRow(it){
  const r=_rowById(it.id)||{},id=_jkSlE(String(it.id)),got=parseInt(r.rcvd)||0,exp=parseInt(r.exp)||0;
  let sf='';try{const v=typeof sfLateFor==='function'?sfLateFor(r):null;
    if(v&&(v.state==='shipped'||v.state==='other'))sf='<span class="jkSlSf" title="SellerFuse shows extra units of this product at Amazon — open More before answering">may already be at Amazon</span>';}catch(e){}
  const L=it.left,cl=L==null?'':L<0?'<span class="jkSlBad">claim window shut</span>':`<span class="${L<=7?'jkSlBad':''}">${_claimWords(L)}</span>`;
  const acts=_jkSlActs(it.acts);
  return `<tr class="jkSlTr" data-jk="${esc(String(it.id))}"><td colspan="8"><div class="jkSl">
    <div class="jkSlP"><b title="${esc(it.prod||'')}">${esc(it.prod||it.sku||'')}</b>
      <span>${[`${fmt(got)} of ${fmt(exp)} in`,it.odate?`ordered ${esc(it.odate)}${it.age?` (${it.age.days}d)`:''}`:'',cl,sf].filter(Boolean).join(' · ')}</span></div>
    <button class="jkSlO" title="Copy the order number" onclick="copyVal('${_jkSlE(it.oid||'')}',this)">${esc(it.oid||'no order no.')}</button>
    <div class="jkSlV"><b>${it.value?fmtGBP2(it.value):'—'}</b>${it.owedU?`<span>${fmt(it.owedU)} unit${it.owedU===1?'':'s'}</span>`:''}</div>
    <div class="jkSlA">${acts||'<span class="jkSlQ">needs the full card</span>'}<button class="csAct plain" onclick="jkSlTog('${id}')">More</button></div>
  </div></td></tr>`;
}
function _jkSlHtml(needs,full){
  const chk=needs.filter(it=>it.kind==='check'&&!it.esc),rest=needs.filter(it=>!(it.kind==='check'&&!it.esc));
  const by={};chk.forEach(it=>{const a=String(it.acct||'').trim()||'No account';(by[a]=by[a]||[]).push(it);});
  let x=0;const head=(t,n,v,oids)=>`<tr class="jkSlHd"><td colspan="8"><div><b>${esc(t)}</b><span>${n} to answer${v?' · '+fmtGBP2(v):''}</span>${oids&&oids.length?`<button class="csAct plain" data-oids="${esc(oids.join(' '))}" onclick="jkSlCopy(this)">Copy ${oids.length} order number${oids.length===1?'':'s'}</button>`:''}</div></td></tr>`;
  const card=it=>full(it,x++);
  const top=rest.filter(it=>it.esc||it.kind==='ordchk'),end=rest.filter(it=>!top.includes(it));
  return top.map(card).join('')
    +Object.keys(by).sort((a,b)=>by[b].length-by[a].length||a.localeCompare(b)).map(a=>{const l=by[a];
      return head(a,l.length,l.reduce((t,i)=>t+(i.value||0),0),[...new Set(l.map(i=>i.oid).filter(Boolean))])
        +l.map(it=>_jkSlOpen.has(String(it.id))?card(it).replace('<div class="jkHead">',`<div class="jkHead"><button class="stMore jkSlLess" onclick="jkSlTog('${_jkSlE(String(it.id))}')">&#9652; Short</button>`):(x++,_jkSlRow(it))).join('');}).join('')
    +(end.length?head('Everything else',end.length,end.reduce((t,i)=>t+(i.value||0),0))+end.map(card).join(''):'');
}
function renderJack(){
  const w=document.getElementById('jackWrap');if(!w)return;
  /* Same gate as every other page: skip while unseen, note the debt, repaint on
     return. */
  if(document.hidden||!_pageActive('page-jack')){_dirtyR.jack=true;return;}
  if(_jkHold>0&&Date.now()-_jkHoldAt<15000){_dirtyR.jack=true;return;}   /* b678: one draw per press */
  _dirtyR.jack=false;
  const _st=w.scrollTop||0;   /* a repaint must not throw him back to the top */
  /* Jack, 15 Sep: 'not smooth' — whichever ancestor is actually scrolling (the
     shell's main pane, not the wrap) must be put back where it was */
  const _sc=[];{let _a=w.parentElement;while(_a){if(_a.scrollTop>0)_sc.push([_a,_a.scrollTop]);_a=_a.parentElement;}
    const _de=document.scrollingElement||document.documentElement;if(_de&&_de.scrollTop>0)_sc.push([_de,_de.scrollTop]);}
  /* b678: what he is looking at, so the redraw puts it back on the same spot */
  const _scr=_jkScroller(w);let _anc=_jkAnchor;_jkAnchor=null;
  try{const vt=(_scr===document.scrollingElement||_scr===document.documentElement)?0:_scr.getBoundingClientRect().top;
    if(_anc)_anc.vt=vt;
    else if((_scr.scrollTop||0)>4){const els=[...w.querySelectorAll('tr[data-jk]')],i=els.findIndex(e=>e.getBoundingClientRect().bottom>vt+8);
      if(i>=0)_anc={id:els[i].dataset.jk,top:els[i].getBoundingClientRect().top,vt,alt:els.slice(i+1,i+12).map(e=>e.dataset.jk)};}}catch(e){_anc=null;}
  _jkItemCache={};
  /* Jack, 17 Aug: "jack's admin needs a whole redesign — make it more table
     like, like Sarah's… way too much wasted space, but like the idea of having
     KPIs there." So: a slim KPI strip of real numbers, then ONE table in the
     same anatomy as her page — product, who sent it, the money, what is wrong,
     and his move inline on the row. No cards, no dead columns of air. */
  const{closures,checks,fixes,claimsQ,lavQ,lavLate,owed,n}=jackTodo();
  const esc1=s=>String(s).replace(/'/g,"\\'");
  const items=[];
  const days=t=>t?Math.floor((Date.now()-new Date(t).getTime())/864e5):0;
  (lavLate||[]).forEach(g=>{let tj={};try{tj=JSON.parse(g.toJack||'{}');}catch(e){}
    const _id='jkLD_'+String(g.key).replace(/[^a-z0-9]/gi,'_');
    /* a late order is his the day it goes late — nobody "sent" it */
    const _since=tj.at||(g.eta?g.eta+'T12:00:00Z':'');
    items.push({kind:'lavlate',id:g.key,prod:g.name,sup:g.sup,oid:g.oid,acct:g.acct||'',sku:'',asin:'',
      by:tj.by||'Late order',at:_since,wait:days(_since),type:['LATE ORDER','#c084fc','A PLUB order past its window with nothing booked in — yours first. A date clears it; a job goes to Sarah with your note.'],
      why:esc(`${fmt(g.owed)} still owed · ordered ${g.ordered?_dmy(g.ordered):'—'} · ${g.eta?'was due '+_dmy(g.eta):'no window'} · ${g.days}d`),
      note:'',value:g.cost||0,left:null,
      acts:`<input type="date" id="${_id}" class="jkAnsDate" min="${ukDayISO()}" max="2030-12-31" title="The date the supplier gave" onkeydown="if(event.key==='Enter'){event.preventDefault();lavLateNewDate('${esc1(g.key)}',this.value);}">
        <button class="csAct good" onclick="lavLateNewDate('${esc1(g.key)}',document.getElementById('${_id}').value)" title="The order's window moves to this date, it stops being late and clears everywhere">New date &mdash; done</button>
        <button class="csAct plain" onclick="lavLateSarahBox('${esc1(g.key)}',this)" title="Something for Sarah to do on this one — chase, check an invoice, ring them. It lands on her Admin with your note.">Send Sarah a job&hellip;</button>
        <button class="csAct plain" onclick="navToPage('lavarion');setTimeout(()=>{try{LV3.openDeliveries()}catch(e){}},300)" title="Opens PLUB Deliveries, where it can be booked in or closed as not coming">It’s here, or not coming&hellip;</button>`});});
  checks.forEach(r=>{const q=r.resolution||{};const Q=_ukQuery(r);const _id=r.uuid||r.id;
    if(q.what==='asin-orders')return;   /* b656: one card per product, below */
    if(q.what==='amz-missing'||q.what==='amz-claim'){
      const _owe=Math.max(0,(r.exp||0)-(parseInt(r.rcvd)||0)-(parseInt(r.cancelledQty)||0));
      /* b661: the order check found some booked against an order Amazon cancelled — claim only the rest */
      const _cp=(q.what==='amz-missing'&&typeof _amzClaimParts==='function')?_amzClaimParts(r):{claim:_owe,pending:0,cx:0},_oU=_cp.claim,_oMv=_cp.pending,_oCx=_cp.cx;
      items.push({kind:'check',id:_id,prod:r.prod||r.sku||'',sup:r.sup,oid:r.oid,acct:r.acct,sku:r.sku,asin:r.asin||'',
        by:q.by||'someone',at:q.at,wait:days(q.at),
        type:q.what==='amz-claim'
          ?['AMAZON — WITH YOU','#22d3ee','Amazon say it was never delivered — yours to claim']
          :['AMAZON SAYS DELIVERED','#22d3ee',_autoOf(r)?'Becki never answered. Raise it with Amazon.':'Becki checked the shelves — not there. Raise it with Amazon.'],
        why:esc(q.what==='amz-claim'
          ?`${fmt(_owe)} unit${_owe===1?'':'s'} never delivered — refund or reimbursement to raise`
          :`${fmt(_oU)} unit${_oU===1?'':'s'} Amazon say ${_oU===1?'was':'were'} delivered — not in the warehouse${_oMv>0?` · ${fmt(_oMv)} more booked against another order — Sarah is moving ${_oMv===1?'it':'them'} across`:''}${_oCx>0?` · ${fmt(_oCx)} cancelled by Amazon — ${_oCx===1?'it closes':'they close'} with the claim`:''}`),note:'',
        clog:(q.chase&&q.chase.log)||[],expDate:r.expectedDelivery||'',
        whyHtml:_autoWhy(r)+(typeof _ocClaimFacts==='function'?_ocClaimFacts(r):''),   /* b667: how it's missing */
        value:(parseSKU(r.sku).cogs||0)*_oU,owedU:_oU,left:refundLeft(r.date,r),
          acts:`<button class="csAct good" onclick="amzMoneyBox('${_id}',this)" title="Sorted with Amazon — it asks what happened to the money so a refund that never lands does not quietly disappear">Sorted with Amazon&hellip;</button>
          ${_autoOf(r)?`<button class="csAct plain" onclick="jkBeckiAgain('${_id}')" title="Back on her shelf list for another 7 days">Give Becki 7 more days</button>`:''}
          <button class="csAct plain" onclick="ocCopyClaim('${_id}',this)" title="Copies a short message for Amazon's claim: the order, how many, and that every other order of it arrived in full">Copy message for Amazon</button>
          <button class="csAct plain" onclick="jackAmzDate('${_id}',this)" title="Amazon are sending it again — record the date, the row parks">Replacement coming &mdash; date&hellip;</button>
          <button class="csAct plain" onclick="jackAnswerAsk('${_id}')">Back to Sarah with a note</button>`});
      return;
    }
    /* a warehouse question Sarah passed over is answered in its own terms —
       "is more on the way?" — not with Arrived YES/NO */
    items.push({kind:'check',id:_id,prod:r.prod||r.sku||'',sup:r.sup,oid:r.oid,acct:r.acct,sku:r.sku,
      asin:r.asin||'',by:q.by||'someone',at:q.at,wait:days(q.at),
      type:Q?['QUERY','#38bdf8','The warehouse asked whether more is on the way — Sarah passed it to you']:['CHECK','#60a5fa',_amazonRow(r)?'An Amazon order she cannot see — did it arrive?':'Not an Amazon order — she needs your answer: did it arrive?'],
      why:Q?esc(`${Q.by||'Warehouse'} asked: ${Q.got?Q.got+' of '+Q.exp+' booked in — is more on the way?':'nothing booked in — has it been dispatched?'}${Q.note?' — “'+Q.note+'”':''}${q.ask?' · Sarah: '+q.ask:''}`)
         /* her words first, in quotes, then which box she ticked — said once (22 Oct 2026) */
         :(q.note?`&ldquo;${esc(q.note)}&rdquo;<div class="jkTick">${esc(q.by||'Sarah')} ticked: ${esc(q.ask||'')}</div>`:esc(q.ask||'Check this order')),
      note:q.note||'',
      /* a fresh question has no chase yet — the question itself is the latest line */
      clog:((q.chase&&q.chase.log&&q.chase.log.length)?q.chase.log:(Q?[{at:Q.at,by:Q.by,what:'Asked — '+(Q.ask||'')+(Q.note?' — “'+Q.note+'”':'')}]:[])),expDate:r.expectedDelivery||'',
      /* owed units, or — when everything was booked in — the ones never sent */
      value:(parseSKU(r.sku).cogs||0)*(Math.max(0,(r.exp||r.ship||0)-(parseInt(r.rcvd)||0)-(parseInt(r.cancelledQty)||0))||(typeof _leftUnits==='function'?_leftUnits(r):0)),
      left:refundLeft(r.date,r),
      owedU:Math.max(0,(r.exp||r.ship||0)-(parseInt(r.rcvd)||0)-(parseInt(r.cancelledQty)||0))||(typeof _leftUnits==='function'?_leftUnits(r):0),
      age:_ordAge(r),odate:r.date||'',
      whyHtml:_autoWhy(r)+_jkCheckFacts(r),   /* b630: what SellerFuse found — Sarah no longer types it */
      acts:_jkCheckActs(r,_id)});});
  /* b656: "check every order" — one card per product, however many of its orders Becki can't find */
  [...new Set(checks.filter(r=>(r.resolution||{}).what==='asin-orders').map(r=>_asinKey(r.asin)))].forEach(A=>{
    const P=_ocPlan(A);if(!P)return;const s0=P.stuck[0],oc=(s0.resolution||{}).ordChk||{},at=oc.at||(s0.resolution||{}).at;
    const sAt=(typeof _ocSortAt==='function')?_ocSortAt(P.stuck):null;   /* b678 */
    const owe=P.rows.reduce((t,x)=>t+x.owed,0);
    items.push({kind:'ordchk',id:'oc:'+A,A,P,prod:s0.prod||s0.sku||'',sup:s0.sup,oid:'',acct:'',sku:'',asin:A,
      by:oc.by||'Becki',at,wait:days(at),sAt,sWait:sAt?days(sAt):null,inPlace:!!sAt,owedU:owe,
      type:['CHECK EVERY ORDER','#22d3ee','Not on the shelves — has any order of this product been cancelled?'],
      why:esc(`${fmt(owe)} not on the shelves · ${fmt(P.orders.length)} orders to check`),note:'',left:null,acts:'',
      value:P.rows.reduce((t,x)=>t+(parseSKU(x.r.sku).cogs||0)*x.owed,0)});});
  /* b680 (Jack, 14 Nov): a card opened on the old version can have an order outside it that is short too (the yellow
     "add it to this check" box, Send greyed out) — it joins by itself the first time he sees the card. Once per card. */
  try{if(typeof _isJack==='function'&&_isJack()&&typeof _ocJoinable==='function')
    items.forEach(it=>{if(it.kind!=='ordchk'||_ocAutoJoin.has(it.A)||(typeof _ocBusy!=='undefined'&&_ocBusy.has(it.A))||!_ocJoinable(it.P))return;
      _ocAutoJoin.add(it.A);setTimeout(()=>{try{ocJoin(it.A,true);}catch(e){}},30);});}catch(e){}
  /* Jack, 10 Sep, the Wella: one order number, two rows, 24 units shipped
     against 20 ordered. Not a decision the app can make — a card that puts the
     rows side by side so he can. Only fires when the rows between them have
     received MORE than the biggest order quantity among them. */
  (()=>{try{
    const byO={};rows.forEach(r=>{const o=String(r.oid||'').trim();if(!o||o==='—')return;if(!((parseInt(r.rcvd)||0)>0||(parseInt(r.ship)||0)>0))return;(byO[o]=byO[o]||[]).push(r);});
    Object.entries(byO).forEach(([o,list])=>{
      if(list.length<2)return;
      if(list.every(r=>r.archived))return;
      const gotSum=list.reduce((t,r)=>t+(parseInt(r.rcvd)||0),0);
      const skus=new Set(list.map(r=>String(r.sku||'').trim().toLowerCase()));
      const expMax=skus.size>1?list.reduce((t,r)=>t+(parseInt(r.exp)||0),0):Math.max(...list.map(r=>parseInt(r.exp)||0));
      if(gotSum<=expMax)return;
      const live=list.find(r=>!r.archived)||list[0];
      items.push({kind:'fix',id:live.uuid||live.id,prod:live.prod||live.sku||'',sup:live.sup,oid:o,acct:live.acct,sku:'',asin:live.asin||'',
        by:'Sheet',at:live.updated_at||live.date||'',wait:0,noNag:true,
        type:['ONE ORDER · TWO ROWS','#f97316','The same order number is on more than one row and, between them, more units have been booked than were ordered'],
        why:esc(`${fmt(gotSum)} units received across ${list.length} rows against ${fmt(expMax)} ordered${skus.size>1?' (different SKUs — counted as separate purchases)':''}`),
        note:list.map(r=>`${r.sku||'—'}: ${fmt(parseInt(r.rcvd)||0)} in · ${fmt(parseInt(r.ship)||0)} shipped${r.shipId?' on '+r.shipId:''}${r.archived?' · archived':''}`).join('  |  '),
        value:0,left:null,
        acts:list.map(r=>`<button class="csAct plain" onclick="openWork('${r.uuid||r.id}')" title="Open this row">${esc((r.sku||'row').slice(-14))}${r.archived?' (archived)':''}</button>`).join('')});
    });
  }catch(e){}})();
  closures.forEach(r=>{const q=r.resolution||{};
    items.push({kind:'dec',id:r.uuid||r.id,prod:r.prod||r.sku||'',sup:r.sup,oid:r.oid,acct:r.acct,sku:r.sku,
      asin:r.asin||'',by:q.by||'someone',at:q.at,wait:days(q.at),type:q.looksWrong?['LOOKS WRONG','#fbbf24','She wanted to close this, but the check says it can’t be right — your call']:['DECISION','#c084fc','She investigated — your call'],
      why:esc(_resText(q.what))+(q.claim?' · money at risk':''),note:q.note||'',fix:q.fix||'',
      /* b627: a close-off that looked wrong came here instead of closing */
      whyHtml:q.looksWrong?`<b style="color:#fcd34d">Looks wrong:</b> ${esc(q.looksWrong.why)}${q.looksWrong.her?` — <b>${esc(q.looksWrong.by||'Sarah')}’s reason:</b> “${esc(q.looksWrong.her)}”`:''}`:undefined,
      clog:(q.chase&&q.chase.log)||[],expDate:r.expectedDelivery||'',
      value:(parseSKU(r.sku).cogs||0)*(r.exp||r.ship||0),left:refundLeft(r.date,r),
      acts:`<button class="csAct good" onclick="approveResolution('${r.uuid||r.id}')">Approve &amp; close</button>
        <button class="csAct warn" onclick="rejectResolution('${r.uuid||r.id}')">Send back</button>
        <button class="csAct plain" onclick="backToSarah('${r.uuid||r.id}')" title="No decision needed from me">Not my call</button>`});});
  (claimsQ||[]).forEach(c=>{const gated=(c.issT||'')==='Gated';const sj=c.sentToJack||{};
    const _inR=gated&&typeof _gatedInRec==='function'?_gatedInRec(c):null;   /* b668: already in Recovery Stock — close it */
    const _sent=gated&&!_inR&&typeof _gatedSent==='function'?_gatedSent(c):null;   /* b697: ungated since and already shipped */
    const _lastSup=(c.log||[]).slice().reverse().find(l=>/supplier|replied|chased|case/i.test(String(l.msg||'')));
    const _cAsk=sj.at?(sj.ask?`<b>${esc(sj.by||'Sarah')} is asking:</b> ${esc(sj.ask)}`
      :`<b>${esc(sj.by||'Sarah')} sent it without saying what she needs</b>${_lastSup?` — her last step: ${esc(String(_lastSup.msg).replace(/\s*—\s*\w+$/,''))} (${esc(_lastSup.t||'')})`:''}. The newer Send to Jack asks her.`):'';
    items.push({kind:'claim',id:c.id,prod:c.prod||c.sku||'',sup:c.sup,oid:c.oid,acct:c.acct,sku:c.sku,asin:c.asin||'',
      claimLog:(c.log||[]).slice(-3).reverse(),units:c.dif||c.exp||0,
      perUnit:(c.claimValue&&(c.dif||c.exp))?(c.claimValue/(c.dif||c.exp)):0,
      raisedDays:c.raisedAt?Math.max(0,Math.floor((Date.now()-new Date(c.raisedAt).getTime())/864e5)):null,
      na:c.nextAction||'',
      /* a gated claim he took off Sarah himself is his, not something she is waiting on */
      by:sj.at?(sj.by||c.raisedBy||'someone'):(gated?'Yours — gated':(c.raisedBy||'someone')),at:sj.at||c.raisedAt,wait:days(sj.at||c.raisedAt),noNag:!sj.at,
      type:_inR?['GATED · IN RECOVERY','#c084fc','Its units are already in Recovery Stock — the claim was never closed']:gated?['GATED','#c084fc','Cannot be sold — eBay it or ungate it']:['CLAIM','#fbbf24','A claim she sent over'],
      whyHtml:_sent?`<b style="color:#86efac">Looks sent:</b> ${_sent.units} unit${_sent.units===1?'':'s'} of this product went out in ${esc(_sent.shipId||'a shipment')}${_sent.date?' on '+esc(_ddUK(new Date(_sent.date))):''} — after it was gated. If it was ungated, close it.`+(_cAsk?'<br>'+_cAsk:''):_cAsk,
      why:esc((c.issT||'Issue')+' · '+(c.dif||0)+' unit'+((c.dif||0)===1?'':'s')),note:c.notes||'',
      value:c.claimValue||0,left:null,
      acts:_inR?`<button class="csAct good" onclick="closeGatedInRec('${c.id}')" title="Closes the claim the normal way and files the Prep Sheet row — nothing is deleted; Show Archived keeps it, the claim stays on the Claims page as Resolved">Close it &mdash; the ${fmt(parseInt(_inR.qty)||c.dif||0)} ${(parseInt(_inR.qty)||0)===1?'is':'are'} in Recovery Stock</button><button class="csAct good" onclick="claimBackFromJack('${c.id}')">Answer &amp; hand back</button>`:(gated?`<button class="csAct go" onclick="recFromClaimModal('${c.id}')" title="Fill in what it is, then it lands in Recovery Stock under Needs Sorting">eBay it &rarr; Recovery</button>
          <button class="csAct good" onclick="closeGatedSent('${c.id}')" title="It was ungated and has already gone out — closes the claim as resolved, nothing goes back to Sarah. Undo is on the toast.">${_sent?'Ungated &amp; sent — close it':'Ungated — already sent'}</button>
          <button class="csAct go" onclick="setGatedDecision('${c.id}','Ungate')" title="Sends it to Sarah to GET it ungated — invoices, extra units">Get it ungated</button>
          <button class="csAct plain" onclick="takeGatedMine('${c.id}')" title="Nobody but you can act on a gated item — this takes it off Sarah's Admin and off the Prep Sheet and leaves it here. Undo puts it back.">Off their lists</button>`:'')+
        `<button class="csAct good" onclick="claimBackFromJack('${c.id}')">Answer &amp; hand back</button>`
        +(gated?'':`<button class="csAct plain" style="border-color:rgba(248,113,113,.55);color:#fca5a5;" onclick="jackClaimWriteOff('${c.id}')" title="Nothing will be recovered — the claim closes as a loss for you and Sarah. It stays on the Claims page as a Write-off and in the Audit Log.">Write it off${c.claimValue?' &mdash; '+fmtGBP2(c.claimValue):''}</button>`)});});
  (lavQ||[]).forEach(g=>{let tj={};try{tj=JSON.parse(g.toJack||'{}');}catch(e){}
    /* Jack, 13 Oct: "where is what she wants me to do with this — needs to say
       it in the tile". Her ask (v53.1 asks for one), what the Purchase Sheet
       says now (Becki's Arrived + Notes), and Becki's check-in note. */
    let sheet=[];try{sheet=(LV3.sheetSays&&LV3.sheetSays(g.ref))||[];}catch(e){}
    const _sh=sheet.filter(x=>x.notes||/issue|refund|cancel|oos/i.test(x.arrived||''));
    const _ask=tj.ask||'';
    const _askLine=g.toJack?(_ask?`<b>${esc(tj.by||'Sarah')} is asking:</b> ${esc(_ask)}`:`<b>${esc(tj.by||'Sarah')} sent it without saying what she needs</b> — the newer Send to Jack asks her.`):'';
    const _sheetLine=_sh.length?`<b>On the Purchase Sheet:</b> ${_sh.map(x=>esc((x.arrived?x.arrived+' — ':'')+(x.notes?'“'+x.notes+'”':''))).join(' · ')}`:'';
    /* Jack, 29 Oct (Simply Chocolate Duster): "if the Purchase Sheet says this, it should suggest the right button" */
    const _sug=g.short?_lavSheetSuggest(_sh,g.short):null;
    const _refund=!!(_sug&&_sug.kind==='auto'&&_sug.match!==false);
    const _sugLine=_sug?`<b class="jkSug">Suggested: ${_sug.kind==='auto'?'Auto refunded — close it':'Write it off'}</b> — the Purchase Sheet says “${esc(_sug.txt)}”`
      +(_sug.match===true?` · matches the ${fmt(g.short)} short`:_sug.match===false?` · <b class="tcWarn">the sheet says ${fmt(_sug.num)}, ${fmt(g.short)} are short — check before closing</b>`:''):'';
    items.push({kind:'lav',id:g.key,prod:g.lines.map(x=>x.name).join(', '),sup:g.sup,oid:g.ref,acct:'',sku:'',
      by:tj.by||'Check-in',at:tj.at||(g.on?g.on+'T12:00:00Z':''),wait:days(tj.at||(g.on?g.on+'T12:00:00Z':'')),
      type:['SHORTAGE','#38bdf8','Short or damaged at a PLUB check-in — yours first. Send Sarah a job with your note, or clear it.'],
      why:esc([g.short?g.short+' short':'',g.dmg?g.dmg+' damaged':''].filter(Boolean).join(' · ')+(g.sup?' · '+g.sup:'')),
      whyHtml:[_sugLine,_askLine,_sheetLine,g.note?`<b>Becki at check-in:</b> “${esc(g.note)}”`:''].filter(Boolean).join('<br>'),
      note:(_ask||_sh.length||g.note)?'':(g.log&&g.log.length?g.log[g.log.length-1].msg:''),value:g.val||0,left:null,
      acts:(g.toJack?`<button class="csAct ${_sug?'plain':'good'}" onclick="lavBackFromJack('${esc1(g.key)}')" title="Sarah sent this back to you — your answer goes on it and it returns to her">Answer &amp; hand back</button>`:'')
        +(g.short?`<button class="csAct ${_refund?'good':'plain'}" onclick="jackLavSettle('${esc1(g.key)}','auto')" title="The supplier refunded the missing units on their own — closes it for everyone. Nothing is lost.">${_refund?'<span class="jkSugTag">Suggested</span> ':''}Auto refunded &mdash; close it</button>`:'')
        +`<button class="csAct plain" style="border-color:rgba(248,113,113,.55);color:#fca5a5;" onclick="jackLavSettle('${esc1(g.key)}','writeoff')" title="Nothing is coming and nothing will be recovered — take the loss. It stops counting as incoming and stays in the history.">${_sug&&_sug.kind==='writeoff'?'<span class="jkSugTag">Suggested</span> ':''}Write it off${g.val?' &mdash; '+fmtGBP2(g.val):''}</button>
          <button class="csAct go" onclick="lavIssueSarahBox('${esc1(g.key)}',this)" title="Something for Sarah to do — chase the supplier, get a credit, ring them. It lands on her Admin with your note.">Send Sarah a job&hellip;</button>
          <button class="csAct plain" onclick="clearOldLav('${esc1(g.key)}')" title="Dealt with — off every list. Undo from the toast.">Sorted &mdash; clear it</button>
          <button class="csAct plain" onclick="openLavIssue('${esc1(g.key)}')" title="Photos, the conversation so far, every line">Open it</button>`});});
  fixes.forEach(r=>{const f=r.qtyFix||{};
    items.push({kind:'fix',id:r.uuid||r.id,prod:r.prod||r.sku||'',sup:r.sup,oid:r.oid,acct:r.acct,sku:r.sku,asin:r.asin||'',
      by:f.by||'someone',at:f.at,wait:days(f.at),type:['QTY FIX','#94a3b8','The sheet was wrong — read and wave through'],
      why:esc(String(f.from??'?'))+' &rarr; '+esc(String(f.to??'?'))+' units',note:f.why||'',value:0,left:null,
      acts:`<button class="csAct plain" onclick="ackQtyFix('${r.uuid||r.id}')">Seen it</button>`});});
  (owed||[]).forEach(o=>{const r=o.r;const _u=o.units||Math.max(0,(r.exp||r.ship||0)-(parseInt(r.rcvd)||0)-(parseInt(r.cancelledQty)||0));
    /* two different jobs on one list: a refund nobody has raised yet, and one
       you raised that Amazon has not paid. Only the second needs watching. */
    const _waitingOnMoney=o.q.what==='refund-done'&&o.q.refundRaised;
    items.push({kind:'refund',id:r.uuid||r.id,prod:r.prod||r.sku||'',sup:r.sup,oid:r.oid,acct:r.acct,sku:r.sku,asin:r.asin||'',
      by:o.q.by||'someone',at:o.q.approvedAt||o.q.at,wait:o.waiting,
      type:_waitingOnMoney?['WAITING ON THE MONEY','#fbbf24','You raised this with Amazon — it stays here until you say the money has landed']
        :['REFUND TO RAISE','#34d399','Sarah closed it as never arrived — only you can raise the refund in the Amazon account'],
      why:esc(_waitingOnMoney?`Raised ${o.waiting}d ago · ${fmt(_u)} unit${_u===1?'':'s'} · nothing received yet`
        :`Never arrived · ${fmt(_u)} unit${_u===1?'':'s'} · closed by ${o.q.by||'someone'}`),
      note:(o.q.chase&&(o.q.chase.log||[]).length)?o.q.chase.log.slice(-1)[0].what:'',
      clog:(o.q.chase&&o.q.chase.log)||[],expDate:'',
      value:o.value||0,left:refundLeft(r.date,r),
      acts:_waitingOnMoney
        ?`<button class="csAct good" onclick="moneyLanded('${r.uuid||r.id}')" title="The money is in the account — this is the only thing that closes the debt">Money landed &#10003;</button>
          <button class="csAct warn" onclick="amzWriteOff('${r.uuid||r.id}')" title="Amazon are not paying — written off. It stays in the record as a loss.">No money coming &mdash; write it off</button>
          <button class="csAct plain" onclick="escalateMoney('${r.uuid||r.id}')" title="Back on Sarah's sheet with the history, to chase and escalate">Back to Sarah</button>`
        :`<button class="csAct good" onclick="refundRaised('${r.uuid||r.id}')" title="Raised in the Amazon account — it moves to Waiting on the money">Refund raised &#10003;</button>
          <button class="csAct warn" onclick="escalateMoney('${r.uuid||r.id}')" title="Back on Sarah's sheet with the history, to chase and escalate">Back to Sarah</button>`});});
  const order={ordchk:0,check:0,dec:1,refund:2,claim:3,lav:4,lavlate:4,fix:5};
  /* b678: a card started from a row sorts where that row was */
  const _W=x=>x.sWait!=null?x.sWait:(x.wait||0),_T=x=>x.sAt||x.at||'',_top=x=>x.kind==='ordchk'&&!x.inPlace;
  items.sort((a,b)=>{
    switch(_jkSort){
      case 'oldest':return _W(b)-_W(a);
      case 'newest':{   /* b664: whole days first, then the exact time inside a day — the newest really is on top */
        const d=_W(a)-_W(b);if(d)return d;const ta=Date.parse(_T(a))||0,tb=Date.parse(_T(b))||0;return tb-ta;}
      case 'money':return (b.value||0)-(a.value||0);
      case 'claim':{const ax=a.left==null?9e9:(a.left<0?9e8:a.left),bx=b.left==null?9e9:(b.left<0?9e8:b.left);return ax-bx;}
      case 'supplier':return String(a.sup||'').localeCompare(String(b.sup||''))||(b.wait||0)-(a.wait||0);
      default:
        /* b661 (Jack: "do newest first pls"): Becki's order checks at the top, newest first */
        if(_top(a)!==_top(b))return _top(a)?-1:1;
        if(_top(a))return String(b.at||'').localeCompare(String(a.at||''));
        return (order[a.kind]-order[b.kind])||(_W(b)-_W(a));
    }
  });
  /* b670 (Jack: "if we think it's wrong it comes to me as an escalation — and priority"): pinned top, whatever the sort */
  items.forEach(it=>{const e=_jkEscOf(it.id);if(!e)return;it.esc=true;
    it.type=['ESCALATION','#f87171','We think something is wrong — the check disagrees. Top priority.'];
    it.whyHtml=`<b style="color:#f87171">Escalation:</b> ${esc(e)}`+(it.whyHtml?`<div>${it.whyHtml}</div>`:'');});
  _jkEscFirst(items);
  /* Same toolbar language as Sarah's page — search, chips with counts. */
  const _jkCounts={all:items.filter(it=>it.kind!=='fix').length,esc:items.filter(it=>it.esc).length};
  items.forEach(it=>{_jkCounts[it.kind]=(_jkCounts[it.kind]||0)+1;});
  let shown=items;
  const _q=(_jkQ||'').toLowerCase();
  if(_q)shown=shown.filter(it=>[it.prod,it.sup,it.oid,it.sku,it.asin,it.by,it.note,it.why].concat(it.kind==='ordchk'&&it.P?it.P.orders.map(o=>o.oid):[]).filter(Boolean).join(' ').toLowerCase().includes(_q));   /* b680: a card by any of its orders */
  if(_jkKind!=='all')shown=shown.filter(it=>_jkKind==='esc'?it.esc:it.kind===_jkKind);
  if(_jkSup!=='all')shown=shown.filter(it=>it.kind==='ordchk'?it.P.orders.some(o=>o.sup===_jkSup):String(it.sup||'')===_jkSup);   /* b662: a card spans several */
  if(_jkAcct!=='all')shown=shown.filter(it=>it.kind==='ordchk'?it.P.orders.some(o=>o.acct===_jkAcct):String(it.acct||'')===_jkAcct);
  const owedTotal=(owed||[]).reduce((a,o)=>a+(o.value||0),0);
  const atRisk=items.filter(i=>i.kind!=='fix').reduce((a,i)=>a+(i.value||0),0);
  const _ten=_jkTenPick(shown,_anc&&_anc.id);   /* b707 */
  const needs=(_ten?_ten.show:shown).filter(it=>it.kind!=='fix'),info=shown.filter(it=>it.kind==='fix');
  const needsAll=items.filter(it=>it.kind!=='fix');
  const fromSarah=needsAll.filter(it=>!/^(jack|prephub)/i.test(String(it.by||''))).length;
  const refundsN=(owed||[]).length,refundsVal=(owed||[]).reduce((a,o)=>a+(o.value||0),0);
  const decN=_jkCounts.dec||0;   /* b713: what the Decisions chip counts and a press shows — gated ones are under Claims */
  const oldest=needsAll.length?Math.max(...needsAll.map(i=>i.wait||0)):0;
  /* A KPI you can press IS the filter — click "to check" and the table shows
     only checks; click it again for everything. */
  /* Jack, 30 Aug: "more KPIs — how many sent to Jack, gated, waiting on
     reimbursements and refunds and replacements — what is Sarah doing or not
     done — what do I need to chase — do I need to tell her off?" */
  const _ps={chasing:0,quiet:0,quietOld:0,replacement:0,parked:0};
  rows.forEach(r=>{
    if(r.archived)return;
    const c=_caseOf(r);if(!c||c.path!=='never-arrived')return;
    if(c.step==='due-date')_ps.parked++;
    else if(c.step==='replacement')_ps.replacement++;
    else if(c.step==='waiting'||c.step==='contact'||c.step==='check-refund'){
      _ps.chasing++;
      const od=_caseDue(c);
      if(od!==null&&od>0){_ps.quiet++;_ps.quietOld=Math.max(_ps.quietOld,od);}
    }
  });
  const _gatedList=claims.filter(c=>!c.archived&&c.cst!=='Resolved'&&/gated/i.test(c.issT||''));
  const _gated=_gatedList.length;
  /* rolling 30 days — "what has been happening RECENTLY", not all-time */
  const _cut30=Date.now()-30*864e5;
  const _in30=s=>{const d=new Date(s||0).getTime();return d>=_cut30;};
  const _raised30=claims.filter(c=>_in30(c.raisedAt)).length;
  const _res30=claims.filter(c=>c.cst==='Resolved'&&_in30(c.resolvedAt));
  const _rec30=_res30.filter(claimPaid).reduce((t,c)=>t+(c.claimValue||0),0);
  const _stuck30=claims.filter(c=>!c.archived&&c.cst!=='Resolved'&&!/gated/i.test(c.issT||'')&&!_in30(c.raisedAt)).length;
  const _cut7=Date.now()-7*864e5;
  const _in7=s=>{const d=new Date(s||0).getTime();return d>=_cut7;};
  const _res7=claims.filter(c=>c.cst==='Resolved'&&_in7(c.resolvedAt));
  const _rec7=_res7.filter(claimPaid).reduce((t,c)=>t+(c.claimValue||0),0);
  const _new7=claims.filter(c=>_in7(c.raisedAt)).length;
  const _gAsins=new Set(_gatedList.map(c=>c.asin).filter(Boolean)).size;
  const _gUnits=_gatedList.reduce((t,c)=>t+(c.dif||c.exp||0),0);
  const _gVal=_gatedList.reduce((t,c)=>t+(c.claimValue||0),0);
  /* her page, summarised for him: open work, money tied up, untouched rows,
     oldest row, and when she last pressed Checked */
  let _sq=[],_sqVal=0,_sqNew=0,_sqOld=0;
  try{_sq=_adminItems();_sqVal=_sq.reduce((t,x)=>t+(x.value||0),0);
    _sqNew=_sq.filter(x=>!ROW_SEEN[String(x.rid)]&&!x.waiting&&!x.withBecki&&x.kind!=='job').length;   /* b630: Becki's rows aren't hers to open */
    _sqOld=Math.max(0,..._sq.map(x=>x.days||0));}catch(e){}
  let _chk='never';try{const ck=ADMIN_CHECK&&ADMIN_CHECK.at;if(ck){const dd=Math.floor((Date.now()-new Date(ck).getTime())/864e5);_chk=dd<=0?'today':dd+'d ago';}}catch(e){}
  if(window._jkFreshVisit){
    try{
      const last=parseInt(lsGet('jk_lastSeen')||'0');
      window._jkSince=last?{
        res:claims.filter(c=>c.cst==='Resolved'&&c.resolvedAt&&new Date(c.resolvedAt).getTime()>=last-864e5).length,
        newIn:items.filter(x=>x.at&&new Date(x.at).getTime()>last).length}:null;
      lsSet('jk_lastSeen',String(Date.now()));
    }catch(e){window._jkSince=null;}
    window._jkFreshVisit=false;
  }
  const _mrow=(l,v,c,tip,go)=>`<div ${go?`onclick="${go}" onmouseenter="this.style.background='var(--bg3)'" onmouseleave="this.style.background=''"`:''} style="display:flex;justify-content:space-between;gap:10px;align-items:baseline;${go?'cursor:pointer;border-radius:5px;margin:0 -5px;padding:0 5px;':''}" ${tip?`title="${tip}"`:''}>
      <span style="font-size:10.5px;color:var(--text3);font-weight:600;">${l}${go?' &#8599;':''}</span>
      <span class="num" style="font-size:12.5px;font-weight:800;color:${c};white-space:nowrap;">${v}</span></div>`;
  const _mpanel=(t,tc,rows2)=>`<div style="flex:1;min-width:215px;background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:9px 13px;display:flex;flex-direction:column;gap:5px;">
      <div style="font-size:9.5px;font-weight:800;letter-spacing:.08em;color:${tc};margin-bottom:2px;">${t}</div>${rows2.join('')}</div>`;
  /* Jack, 10 Sep: "looks a mess — you're gonna have to redesign it." Eight
     table columns with a six-button stack in the last one: every row grew to
     the height of the stack, and the middle was empty. Now one card per item,
     three panels — what it is, what has happened, what you do — with the
     answers in two columns so six of them take three lines, not six. */
  const _jkRow=(it,x)=>{
    const late=it.wait>=2&&it.kind!=='fix'&&!it.noNag;
    const _w=(String(it.acts).match(/<div class="jkWhere">[\s\S]*?<\/div>/)||[''])[0];
    const _b=(String(it.acts).match(/<button[\s\S]*?<\/button>/g)||[]);
    /* Jack, 15 Sep: "New date — done not working" — the card kept only the
       <button>s out of the action HTML, so the date box the button reads from
       was never drawn. Inputs ride along, in front of their buttons. */
    const _i=(String(it.acts).match(/<input[^>]*>/g)||[]);
    const _cl=_squashBounces(it.clog||[]).slice().reverse();const _open=_stOpen.has('jk:'+String(it.id));
    const _line=L=>`<div class="stLog"><span class="stLogWhen">${esc(_logWhen(L.at))}</span>${L.by?` · <b>${esc(L.by)}</b>`:''} — ${esc(L.what||'')}</div>`;
    const _r=(it.kind==='claim'||it.kind==='lav')?null:_rowById(it.id);
    const _story=[
      /* the heading already shows her note on a check — said once */
      (it.note&&!String(it.why||'').includes(esc(it.note)))?`<div class="tfuRaiseNote" title="What was written when it was raised or sent">&ldquo;${esc(it.note)}&rdquo;</div>`:'',
      it.fix?`<div class="tfuRaiseNote" style="color:#93c5fd;border-left-color:#60a5fa;">She suggests: ${esc(it.fix)}</div>`:'',
      it.expDate?(()=>{const aw=Math.round((new Date(it.expDate)-new Date())/864e5);const ds=new Date(it.expDate).toLocaleDateString('en-GB',{day:'2-digit',month:'short'});
        return `<div class="stExp" style="color:${aw<0?'#f87171':'#4ade80'};">&#128197; expected ${ds}${aw<0?` — slipped ${Math.abs(aw)}d ago`:aw===0?' — today':` — in ${aw}d`}</div>`;})():'',
      _cl.length?(_line(_cl[0])+(_cl.length>1?`<div class="stRest"${_open?'':' hidden'}>${_cl.slice(1).map(_line).join('')}</div><button class="stMore" data-rid="jk:${esc(String(it.id))}" data-n="${_cl.length-1}" onclick="jkMoreInPlace(this,event)">${_open?'&#9652; Less':'&#9662; More · '+(_cl.length-1)+' earlier'}</button>`:'')):'',
      it.kind==='claim'?`<div class="stExp" style="color:var(--text2);">${it.raisedDays!=null?`gated/raised ${it.raisedDays}d ago`:''}${it.units?` · ${fmt(it.units)} unit${it.units===1?'':'s'}`:''}${it.perUnit?` · ${fmtGBP2(it.perUnit)}/unit`:''}</div>`:'',
      (it.claimLog&&it.claimLog.length)?it.claimLog.map(L=>`<div class="stLog"><span class="stLogWhen">${esc(String(L.t||'').slice(0,17))}</span> — ${esc(L.msg||'')}</div>`).join(''):'',
      it.na?`<div class="stNext">&#10132; ${esc(it.na)}</div>`:'',
      (_r&&_r.notes)?`<div class="tfuRaiseNote" style="border-left-color:#fbbf24;color:#fde68a;" title="Packing note${_r.notesBy?' — '+esc(_r.notesBy):''}">&#128230; ${esc(_r.notes)}</div>`:'',
      /* Jack, 10 Sep: "where are these va notes here" — the card showed the FIRST
         220 characters of the row's VA Note column, which on the Wella was the
         close-off message Sarah pasted on 8 Sept. The note is a running column;
         only its latest line belongs here, and not when it is the same words as
         the quote above it. */
      (_r&&_r.vaNote)?(()=>{const _ls=String(_r.vaNote).split('\n').map(t=>t.trim()).filter(Boolean);const _last=_ls[_ls.length-1]||'';
        if(!_last||(it.note&&_last.endsWith(String(it.note).trim())))return '';
        return `<div class="tfuRaiseNote" style="border-left-color:#60a5fa;color:#93c5fd;" title="The VA Note column on the Prep Sheet row — latest line${_ls.length>1?' of '+_ls.length:''}">VA note: ${esc(_last.slice(0,220))}${_last.length>220?'…':''}${_ls.length>1?` <span style="color:var(--text3);font-weight:600;">· ${_ls.length-1} earlier on the row</span>`:''}</div>`;})():''
    ].filter(Boolean).join('');
    return `<tr class="jkCardRow${late?' jkLate':''}" data-jk="${esc(String(it.id))}"><td colspan="8">
      <div class="jkCard" style="border-left-color:${it.type[1]};">
        <div class="jkC1">
          <div class="jkHead">
            <span class="jkNum">${x+1}</span>
            <span class="jkType" style="color:${it.type[1]};background:${it.type[1]}1a;border-color:${it.type[1]}50;" title="${esc(it.type[2])}">${it.type[0]}</span>
          <div class="jkProd" title="${esc(it.prod||'')}">${esc(it.prod)}</div>
          <div class="jkMoney">${it.value?`<span class="tfuVal">${it.owedU?`<span class="jkUnits">${fmt(it.owedU)} unit${it.owedU===1?'':'s'}</span> `:''}${fmtGBP2(it.value)}</span>`:'<span style="color:var(--text3);font-size:12px;">no money at stake</span>'}
            ${(it.left!==null&&it.left>=0&&it.left<=7)?`<span class="tfuClock" style="color:#ef4444;background:rgba(239,68,68,.1);border:1px solid rgba(239,68,68,.5);" title="The Amazon claim window on this order — it closes ${it.left===0?'today':'in '+it.left+' day'+(it.left===1?'':'s')}">${_claimWords(it.left)}</span>`:(it.left!==null&&it.left>=0)?`<span class="tfuClock" style="color:#94a3b8;background:rgba(148,163,184,.08);border:1px solid rgba(148,163,184,.35);" title="The Amazon claim window on this order — it closes in ${it.left} days">${_claimWords(it.left)}</span>`:(it.left!==null&&it.left<0)?`<span class="tfuClock" style="color:#f87171;background:rgba(248,113,113,.08);border:1px solid rgba(248,113,113,.4);">claim window shut</span>`:''}</div>
          </div>
          <div class="jkMeta">
            <span class="jkBy"><b>${esc(it.by)}</b> · ${it.wait===0?'today':it.wait+'d ago'}</span>
          ${(it.sku||it.asin)?`<div class="jkIds">${it.sku?`<span onclick="copyVal('${esc1(it.sku)}',this)" title="Click to copy">${esc(it.sku)}</span>`:''}${it.asin?`<span class="s-asin" style="font-size:10.5px;" onclick="copyVal('${esc1(it.asin)}',this)" title="Click to copy">${esc(it.asin)}</span>`:''}</div>`:''}
          <div class="jkOrd">${esc(it.sup||'—')}${it.oid?` · <span class="tfuOid" title="Click to copy" onclick="copyVal('${esc1(it.oid)}',this)">${esc(it.oid)}</span>`:''}${it.acct?` <span class="tfuAcct">${esc(it.acct)}</span>`:''}</div>
          ${it.age?`<div class="jkAge">Ordered ${it.odate?esc(it.odate)+' &middot; ':''}${it.age.days} day${it.age.days===1?'':'s'} ago${it.age.late>0?` &middot; <b style="color:#f87171;">${it.age.late} day${it.age.late===1?'':'s'} past the ${it.age.clock}-day late clock</b>`:it.age.late===0?' &middot; <b style="color:#fbbf24;">hits the late clock today</b>':` &middot; ${Math.abs(it.age.late)} day${Math.abs(it.age.late)===1?'':'s'} before it counts as late`}</div>`:''}
          ${late?`<div class="jkNag">Waiting on you for ${it.wait} days</div>`:''}
          </div>
        </div>
        <div class="jkC2">
          <div class="jkWhy">${it.why}</div>
          <div class="jkWhySub">${esc(it.type[2])}</div>
          ${it.whyHtml?`<div class="jkAsk">${it.whyHtml}</div>`:''}
          ${_story||`<div style="font-size:10.5px;color:var(--text3);font-weight:600;">Nothing written yet</div>`}
          <button class="stMore" style="margin-top:8px;" onclick="jkStory('${it.kind}','${esc1(String(it.id))}')" title="Everything on this one — order, units, notes, every step, who and when">&#9656; Full story</button>
        </div>
        <div class="jkC3">
          ${_w}
          <div class="csActs">${_i.join('')}${_b.join('')}</div>
        </div>
      </div>
    </td></tr>`;};
  /* Jack, 5 Sep: "a grey done line for the rest of the day" + the 48-hour undo
     Sarah has. Approvals he made in the last 48 working hours can be pulled
     back; answers he gave today are listed so he can see what he dealt with. */
  const _doneHtml=(()=>{
    const ap=rows.filter(r=>r.resolution&&r.resolution.state==='approved'&&/^jack/i.test(String(r.resolution.approvedBy||''))&&!r.resolution.filed&&r.resolution.approvedAt&&_workMsSince(r.resolution.approvedAt)<TM.undoHours*3600e3&&!['in-transit','query-missing','query-cancelled','query-refunded'].includes(r.resolution.what));
    const T=new Date().toISOString().slice(0,10);
    const an=rows.filter(r=>r.resolution&&r.resolution.state==='rejected'&&/^jack/i.test(String(r.resolution.rejectedBy||''))&&String(r.resolution.at||'').slice(0,10)===T);
    const _an0=an.filter(r=>!((r.resolution.ordChk||{}).done)),_oc=(typeof _ocSends==='function')?_ocSends():[];   /* b661 */
    if(!ap.length&&!_an0.length&&!_oc.length)return '';
    /* b713: units, not orders. A row parked on a date has not lost or moved anything yet */
    const _ocU=(g,k,on)=>g.rows.reduce((t,x)=>{const d=x.resolution.ordChk.done;return on(d)?t+(parseInt(d[k])||0):t;},0);
    const _ocW=(n,t)=>n?`${fmt(n)} unit${n===1?'':'s'} ${t}`:'',_ocO=(n,t)=>n?`${fmt(n)} order${n===1?'':'s'} ${t}`:'';
    const line=(r,what,btn)=>`<div class="jkDoneRow"><span class="jkDoneP">${esc(r.prod||r.sku||'')}</span><span class="jkDoneW">${what}</span>${btn||''}</div>`;
    return `<details class="jkDone" open><summary><span class="jkInfoT">Done</span><span class="jkInfoN">${fmt(ap.length+_an0.length+_oc.length)}</span><span class="ovDim2">what you dealt with — approvals and order checks stay undoable for 48 working hours</span></summary>
      ${ap.map(r=>line(r,`approved — ${esc(_resText(r.resolution.what))} · ${esc(_logWhen(r.resolution.approvedAt))}`,`<button class="csAct plain" onclick="reopenResolution('${r.uuid||r.id}',true,true)" title="Back on your list to decide again — everything it knew is still on it">Undo</button>`)).join('')}
      ${_oc.map(g=>line({prod:g.prod},`order check sent — ${fmt(g.n)} order${g.n===1?'':'s'}: ${[_ocW(_ocU(g,'cx',d=>d.route!=='park'),'cancelled'),_ocW(_ocU(g,'moved',d=>d.route!=='park'),'booked against another order'),_ocW(_ocU(g,'miss',d=>d.route==='missing'&&!d.toBecki),'to raise with Amazon'),_ocW(_ocU(g,'miss',d=>d.route==='missing'&&d.toBecki),'really missing → Sarah, then Becki’s shelves'),_ocO(g.tl.park,'waiting for Amazon’s date'),_ocO(g.tl.none,'with nothing owed — Sarah closes')].filter(Boolean).join(' · ')} · ${esc(_logWhen(g.at))}`,
        g.ok?`<button class="csAct plain" onclick="ocUndoSend('${_ocJs(g.A)}','${_ocJs(g.at)}')" title="Bring the card back with your answers on it — off Sarah's list and your raise list, her move job withdrawn">Undo</button>`
          :`<span class="ovDim2" title="Sarah or you have already acted on part of what it sent — answer those rows instead">already acted on</span>`)).join('')}
      ${_an0.map(r=>line(r,`answered — ${esc((r.resolution.rejectNote||'').slice(0,90))} · ${esc(_logWhen(r.resolution.at))}`,'')).join('')}
    </details>`;})();
  const _woHtml=(()=>{
    const L=_writeOffs();if(!L.length)return '';
    const ym=todayISO().slice(0,7),sum=a=>a.reduce((t,x)=>t+(x.val||0),0),mon=L.filter(x=>x.on.slice(0,7)===ym);
    const SRC={'Prep Sheet':'#f87171','Amazon refund':'#22d3ee','Supplier refused':'#fbbf24','Backlog tidy-up':'#94a3b8','Claim':'#fbbf24','PLUB short':'#c084fc','PLUB damaged':'#fb7185'};
    return `<details class="jkInfo jkWo"><summary><span class="jkInfoT">Written off</span><span class="jkInfoN">${fmt(L.length)}</span>
      <span class="ovDim2">${sum(mon)?`<b style="color:#f87171;">${fmtGBP2(sum(mon))}</b> lost this month`:'nothing lost this month'} · ${fmtGBP2(sum(L))} in all &mdash; taken as a loss, nothing more coming</span></summary>
      ${L.slice(0,60).map(x=>`<div class="jkDoneRow jkWoRow" onclick="${x.open}" title="Open it">
        <span class="jkWoD">${esc(_woDay(x.on))}</span>
        <span class="jkWoS" style="color:${SRC[x.src]||'#cbd5e1'};border-color:${SRC[x.src]||'#cbd5e1'}66;">${esc(x.src)}</span>
        <span class="jkDoneP">${esc(x.prod)}</span>
        <span class="jkDoneW">${esc([x.sup,x.ref].filter(Boolean).join(' · '))}${x.why?' &mdash; '+esc(x.why):''}${x.by?' · '+esc(x.by):''}</span>
        <span class="jkWoU">${fmt(x.units)} unit${x.units===1?'':'s'}</span>
        <span class="jkWoV">${x.val?fmtGBP2(x.val):'—'}</span></div>`).join('')}
      ${L.length>60?`<div class="jkDoneRow"><span class="jkDoneW">&hellip;and ${fmt(L.length-60)} older</span></div>`:''}
    </details>`;})();
  const kpi=(v,l,cls,kind)=>`<div class="jkKpi ${cls||''}" style="flex:1;${kind?'cursor:pointer;':''}" ${kind?`onclick="_jkKind=_jkKind==='${kind}'?'all':'${kind}';renderJack();" title="Click to show only these"`:''}><b>${v}</b><span>${l}</span></div>`;
  w.innerHTML=`
    <div class="jkHero" style="padding:12px 16px 14px;margin-bottom:10px;flex-direction:column;align-items:stretch;gap:10px;">
      <div style="display:flex;align-items:baseline;gap:12px;">
        <h2 style="margin:0;">Jack's Admin</h2>
        <p style="margin:0;">${needsAll.length?`${needsAll.length} thing${needsAll.length===1?'':'s'} need your answer — ${_ten&&!_jkSortPicked?`today’s ${fmt(_ten.n)} biggest first`:_jkSort==='oldest'?'oldest first':_jkSort==='newest'?'newest first':'in the order you picked'}, work top to bottom.`:'Nothing needs your answer. Nobody is blocked on you.'}</p>
        ${_jkCounts.esc?`<span style="font-size:12px;font-weight:800;color:#f87171;white-space:nowrap;cursor:pointer;" onclick="_jkKind='esc';renderJack();" title="We think something is wrong — the check disagrees. They are pinned to the top.">&#9888; ${fmt(_jkCounts.esc)} escalation${_jkCounts.esc===1?'':'s'} at the top</span>`:''}
        ${window._jkSince&&(window._jkSince.res||window._jkSince.newIn)?`<span style="font-size:11px;font-weight:700;color:#93c5fd;white-space:nowrap;">Since you last looked: <b style="color:#4ade80;">${fmt(window._jkSince.res)}</b> resolved · <b>${fmt(window._jkSince.newIn)}</b> new</span>`:''}
        <span style="margin-left:auto;font-size:11px;font-weight:700;color:var(--text2);white-space:nowrap;" title="The last 7 days at a glance">This week: <b style="color:#4ade80;">${fmt(_res7.length)}</b> resolved · <b style="color:#4ade80;">${fmtGBP2(_rec7)}</b> recovered · <b style="color:#93c5fd;">${fmt(_new7)}</b> new</span>
      </div>
      <div class="jkKpis" style="width:100%;display:flex;gap:9px;">
        ${kpi(fmt(needsAll.length),'need your answer',needsAll.length?(oldest>=2?'bad':'hot'):'ok')}
        ${kpi(oldest?oldest+'d':'—','oldest waiting',oldest>=2?'bad':oldest?'warn':'ok')}
        ${kpi(fmt(fromSarah),'blocking Sarah',fromSarah?'hot':'ok')}
        ${kpi(fmtGBP2(atRisk),'£ at risk','warn')}
        ${kpi(refundsN?fmt(refundsN):'0','refunds to raise'+(refundsN?' · '+fmtGBP2(refundsVal):''),(refundsN?'owed':'ok')+(_jkKind==='refund'?' on':''),'refund')}
        ${kpi(fmt(decN),'decisions',(decN?'hot':'ok')+(_jkKind==='dec'?' on':''),'dec')}
      </div>
      ${(()=>{const n=(typeof _ocPullable==='function')?_ocPullable().length:0;if(!n)return '';   /* b667 */
        return `<div class="ocPull"><span><b>${fmt(n)}</b> order${n===1?'':'s'} Amazon say ${n===1?'was':'were'} delivered but ${n===1?'isn’t':'aren’t'} booked in (on Becki’s shelf check, or with Sarah to send there) &mdash; bring ${n===1?'it':'them'} to you first and check every order, so she only looks for what is really missing.</span>
          <button class="csAct go" onclick="ocBringBack(this)" title="One card per product on your list. Press twice — it asks first.">Bring ${n===1?'it':'them all'} to me</button></div>`;})()}
      <details class="jkMore"><summary>Sarah’s page &amp; the pipeline — <b>${fmt(_sq.length)}</b> on her queue · <b style="color:${_ps.quiet?'#ef4444':'#4ade80'}">${fmt(_ps.quiet)}</b> gone quiet · <b>${fmt(_ps.parked)}</b> parked · <b style="color:#c084fc">${fmt(_gated)}</b> gated <span class="jkMoreHint">open ▾</span></summary>
      <div style="display:flex;gap:9px;flex-wrap:wrap;align-items:stretch;padding-top:8px;">
        ${_mpanel('THE PIPELINE','var(--text3)',[
          _mrow('Being chased by Sarah',fmt(_ps.chasing),'#60a5fa','Open her page at the chase rows',"goPage('admin',null)"),
          _mrow('Gone quiet — chase overdue',_ps.quiet?fmt(_ps.quiet)+(_ps.quietOld?' · '+_ps.quietOld+'d':''):'0',_ps.quiet?'#ef4444':'#4ade80','Chases past their 2-working-day due — your tell-Sarah number. Click Nudge below to flag them all.',"goPage('admin',null)"),
          _mrow('Refunds to raise',fmt((owed||[]).length),'#34d399'),
          _mrow('Replacements promised',fmt(_ps.replacement),'#c084fc'),
          _mrow('Parked on a date',fmt(_ps.parked),'#93c5fd')]
          .concat(_ps.quiet?[`<button class="csAct warn" style="margin-top:4px;" onclick="jackNudgeQuiet()" title="Writes 'Jack flagged this — chase it today' into every overdue chase's log — it shows on her rows immediately">&#9889; Nudge Sarah — flag all ${fmt(_ps.quiet)}</button>`]:[]))}
        ${_mpanel("SARAH'S PAGE",'var(--text3)',[
          _mrow('Open on her queue',fmt(_sq.length),_sq.length>25?'#fbbf24':'#93c5fd','Open her page',"goPage('admin',null)"),
          _mrow('Tied up',fmtGBP2(_sqVal),'#fbbf24'),
          _mrow('Never opened by her',fmt(_sqNew),_sqNew>8?'#ef4444':_sqNew?'#fbbf24':'#4ade80','Rows with no open, no triage, no action — probably not seen. Click to open her page.',"goPage('admin',null)"),
          _mrow('Oldest row',_sqOld?_sqOld+'d':'—',_sqOld>30?'#ef4444':'#93c5fd'),
          ])}
        ${_mpanel('LAST 30 DAYS','var(--text3)',[
          _mrow('Issues raised',fmt(_raised30),'#93c5fd'),
          _mrow('Resolved',fmt(_res30.length),'#4ade80'),
          _mrow('Recovered — processed',fmtGBP2(_rec30),'#4ade80'),
          _mrow('Stuck over 30d (not gated)',fmt(_stuck30),_stuck30?'#ef4444':'#4ade80')])}
        ${_mpanel('GATED STOCK','#c084fc',[
          _mrow('ASINs',fmt(_gAsins),'#c084fc','See the gated rows on her page',"goPage('admin',null);setTimeout(()=>{_admKind='GATED';renderAdmin();},60)"),
          _mrow('Units',fmt(_gUnits),'#c084fc'),
          _mrow('Tied up',fmtGBP2(_gVal),'#c084fc'),
          _mrow('Its own clock','sits longer by nature','var(--text3)','Gated can stay unresolved far longer than normal admin — watched here, never counted as stuck')])}
      </div></details>
    </div>
    ${(()=>{try{return typeof LV3!=='undefined'&&LV3.diaryHtml?LV3.diaryHtml():'';}catch(e){return '';}})()}
    ${(()=>{try{return typeof sfAdminHtml==='function'?sfAdminHtml():'';}catch(e){return '';}})()}
    ${(()=>{try{return typeof closeMistakesHtml==='function'?closeMistakesHtml():'';}catch(e){return '';}})()}
    ${(()=>{try{return oldRefundsHtml();}catch(e){return '';}})()}
    ${items.length?`
    <div class="admBar" style="padding:0 2px 10px;">
      <div class="admSearch">
        <svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="6" cy="6" r="4"/><line x1="10" y1="10" x2="13" y2="13"/></svg>
        <input id="jkSrch" value="${esc(_jkQ||'')}" placeholder="Search product, supplier, order, SKU or note"
          oninput="_jkQ=this.value;renderJack();setTimeout(()=>{const b=document.getElementById('jkSrch');if(b){b.focus();b.setSelectionRange(b.value.length,b.value.length);}},0);" autocomplete="off">
      </div>
      ${(()=>{const _selCss='padding:8px 11px;background:var(--bg2);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:11.5px;font-weight:700;cursor:pointer;';
        const sups=[...new Set(items.map(x=>String(x.sup||'')).filter(Boolean))].sort();
        const accts=[...new Set(items.map(x=>String(x.acct||'')).filter(Boolean))].sort();
        return (sups.length>1?`<select onchange="_jkSup=this.value;renderJack();" title="Only this supplier" style="${_selCss}">
            <option value="all">All suppliers</option>
            ${sups.map(s=>`<option value="${esc(s)}" ${_jkSup===s?'selected':''}>${esc(s)} (${items.filter(x=>String(x.sup||'')===s).length})</option>`).join('')}</select>`:'')
          +(accts.length>1?`<select onchange="_jkAcct=this.value;renderJack();" title="Only this account" style="${_selCss}">
            <option value="all">All accounts</option>
            ${accts.map(s=>`<option value="${esc(s)}" ${_jkAcct===s?'selected':''}>${esc(s)} (${items.filter(x=>String(x.acct||'')===s).length})</option>`).join('')}</select>`:'');})()}
      <select onchange="_jkSort=this.value;_jkSortPicked=true;renderJack();" title="How the table is ordered"
        style="padding:8px 11px;background:var(--bg2);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:11.5px;font-weight:700;cursor:pointer;">
        ${[['priority','Sort: type — checks first, oldest within'],
           ['oldest','Sort: waiting longest first'],
           ['newest','Sort: newest first'],
           ['money','Sort: biggest money first'],
           ['claim','Sort: closest to the claim deadline'],
           ['supplier','Sort: supplier A–Z']]
          .map(([k,l])=>`<option value="${k}" ${(_ten&&!_jkSortPicked?'money':_jkSort)===k?'selected':''}>${l}</option>`).join('')}
      </select>
      <button class="admChip${_jkShort?' on':''}" onclick="jkShortTog()" title="One line each, grouped by the Amazon account to sign in to">&#9776; Short list</button>
      <div class="admChips">
        ${[['all','All'],['esc','Escalations'],['ordchk','Order checks'],['check','Checks'],['dec','Decisions'],['refund','Refunds to raise'],['claim','Claims'],['lav','Shortages'],['lavlate','Late PLUB orders'],['fix','Qty fixes']]
          .filter(([k])=>k==='all'||_jkCounts[k])
          .map(([k,l])=>`<button class="admChip${_jkKind===k?' on':''}" onclick="_jkKind='${k}';renderJack();">${l} <b>${_jkCounts[k]||0}</b></button>`).join('')}
      </div>
    </div>
    ${_jkTenBar(_ten)}
    <div class="admKey" style="padding:0 4px 8px;">
      <span class="admKeyT">The stripe</span>
      ${[['#60a5fa','Check an Amazon order'],['#c084fc','A decision or gated call'],['#34d399','A refund only you can raise'],['#fbbf24','A claim sent to you'],['#38bdf8','Short or damaged at check-in'],['#94a3b8','Qty fix — read and wave through']]
        .map(([c,t])=>`<span class="admKeyI"><span class="admKeyD" style="background:${c};"></span>${t}</span>`).join('')}
    </div>
    ${/* Jack, 4 Sep: "my sheet only goes to 4 — scrolling issue on Jack's admin
         page." `.tfuScroll` caps itself at calc(100vh - 250px), a guess made
         when this page was just a table. It now carries the KPI row, four stat
         panels, a search bar and the stripe legend above it — well over 250px —
         so the box ran off the bottom of the window while its own scrollbar
         thought it had already reached the end, and the last rows were
         unreachable. Two nested scrollers, neither able to finish the job.
         Here the outer #jackWrap does the scrolling and the table lays out in
         full; the sticky header still sticks, just to the outer one. */''}
    <div class="tfuScroll" style="margin:0;max-height:none;overflow:visible;">
    <table class="tfu">
      <tbody class="jkCards">
      ${(()=>{const full=(it,x)=>{if(it.kind==='ordchk')_jkItemCache[it.id]={it,x};return it.kind==='ordchk'?_ocCardHtml(it,x):_jkRow(it,x);};return _jkShort?_jkSlHtml(needs,full):needs.map(full).join('');})()}
      </tbody>
    </table>
    </div>
    ${!needs.length&&shown.length&&!_ten?`<div style="text-align:center;padding:18px;color:var(--text2);font-weight:700;font-size:12.5px;">Nothing needs your answer — the rest is information.</div>`:''}
    ${info.length?`<details class="jkInfo" ${_jkKind==='fix'?'open':''}><summary><span class="jkInfoT">For your information</span><span class="jkInfoN">${fmt(info.length)}</span><span class="ovDim2">quantity fixes Sarah made on the sheet — read and wave through · they clear themselves after a week</span></summary>
      <div class="tfuScroll" style="margin:0;max-height:none;overflow:visible;"><table class="tfu"><tbody>${info.map(_jkRow).join('')}</tbody></table></div></details>`:''}
    ${_doneHtml}
    ${!shown.length?`<div style="text-align:center;padding:26px;color:var(--text3);font-weight:700;font-size:12.5px;">Nothing matches — clear the search or press All.</div>`:''}`
    :`<div class="jkEmpty"><b>All clear</b><span>When Sarah sends something over it lands here.</span></div>`}
    ${_woHtml}
    `;/* Issues page killed — Jack, 30 Aug: "issues are split into Sarah Admin + Jack Admin. Remove it." */
  paintJackBadge();
  if(_st)w.scrollTop=_st;
  _sc.forEach(([el,t])=>{try{el.scrollTop=t;}catch(e){}});
  /* b678: the anchor back on its spot — the new card where the row was, or the next card where an answered one was */
  try{if(_anc){let el=w.querySelector(`tr[data-jk="${_jkSel(_anc.id)}"]`),moved=false;
    if(!el&&_anc.alt)for(const k of _anc.alt){el=w.querySelector(`tr[data-jk="${_jkSel(k)}"]`);if(el){moved=true;break;}}
    if(el){if(_anc.top!=null){const want=moved?Math.max(_anc.top,_anc.vt||0):_anc.top,d=el.getBoundingClientRect().top-want;if(Math.abs(d)>1)_scr.scrollTop+=d/(_scr.currentCSSZoom||1);}
      else el.scrollIntoView({block:'nearest'});
      if(_anc.flash){el.classList.add('jkFlash');setTimeout(()=>{try{el.classList.remove('jkFlash');}catch(e){}},1800);}}}}catch(e){}
}
/* Jack, 7 Sep: "buggy — typed date and then it went off this page." A live
   event from another laptop (or his own echo) rebuilt the page under his
   hands and threw away the half-typed date. Automatic repaints wait while a
   date pad or an answer box is open, or a field on the page has focus; the
   debt is paid the moment the box closes. His own button presses still
   repaint at once through renderJack(). */
/* which cards have their extra answers showing — survives every repaint */
const _jkOpen=new Set();
/* Jack, 15 Sep: "isn't smooth" — More/Less used to repaint the whole page. */
function jkMoreInPlace(btn,ev){
  if(ev){ev.stopPropagation();ev.preventDefault();}
  const k=String(btn.dataset.rid||'');const rest=btn.previousElementSibling;
  if(!rest||!rest.classList.contains('stRest'))return;
  const open=rest.hidden;rest.hidden=!open;
  if(open)_stOpen.add(k);else _stOpen.delete(k);
  btn.innerHTML=open?'&#9652; Less':'&#9662; More · '+(btn.dataset.n||'')+' earlier';
}
function jkMoreTog(btn,id){
  const p=btn&&btn.parentElement;if(!p)return;
  const open=p.classList.toggle('open');
  if(open)_jkOpen.add(String(id));else _jkOpen.delete(String(id));
  btn.innerHTML=open?'less &#9652;':'more &#9662;';
}
function _jkBusy(){
  const ae=document.activeElement;
  const typing=!!(ae&&ae.closest&&ae.closest('#page-jack')&&['INPUT','SELECT','TEXTAREA'].includes(ae.tagName));
  return typing||!!document.querySelector('#jackWrap .amzDateBox,#jackWrap [data-jk-edit]');
}
function renderJackAuto(){
  if(_pageActive('page-jack')&&!document.hidden&&_jkBusy()){
    _dirtyR.jack=true;
    const ae=document.activeElement;
    if(ae&&ae.closest&&ae.closest('#page-jack'))ae.addEventListener('blur',()=>{setTimeout(()=>{if(_dirtyR.jack&&!_jkBusy())renderJack();},150);},{once:true});
    return;
  }
  renderJack();
}
/* Answering is a real reply, not a status flip — he types what he found and it
   goes back to her with the answer attached. */
/* b656: the CHECK EVERY ORDER card — every order of the product by account and marketplace, his answer on each Amazon
   one, the sum underneath and the one press that sends each stuck order where its answer says (b662: supplier orders
   greyed, each unit's source named, quotes safe in the buttons) */
function _ocCardHtml(it,x){
  const P=it.P,A=it.A,q=_ocJs,nS=P.rows.length,owe=it.owedU||0,busy=typeof _ocBusy!=='undefined'&&_ocBusy.has(A);
  const sf=(()=>{try{return typeof sfJackHtml==='function'?sfJackHtml(P.stuck[0]):'';}catch(e){return '';}})();
  const _jo=typeof _ocOrigin==='function'&&_ocOrigin(P.stuck[0])==='jack';   /* b667: his own check — nobody has searched yet */
  const line=_ocLineHtml(P),SFB=_ocSfBal(A);
  let grp=null;
  const tr=P.orders.map(o=>{
    const a=o.ans&&o.ans.a,url=_ocOrderUrl(o.oid,o.sup),g=o.acct+'|'+o.sup,top=g!==grp;grp=g;
    const lost=o.stuck.reduce((t,s)=>t+_owedUnits(s),0);
    const chip=(v,t,cls,tip)=>`<button class="ocChip ${cls}${a===v?' on':''}" onclick="ocAns('${q(A)}','${q(o.key)}','${v}')" title="${esc(tip)}">${t}</button>`;
    /* b678: an order booked in and sent in full needs three answers; the sheet-quantity and part-cancelled ones wait under "more" */
    const _full=o.stuck.length>0||o.booked<o.want||a==='p'||a==='n'||_ocMoreOpen.has(A+'|'+o.key);
    const ansHtml=!o.amz
      ?`<span class="ocDim" title="Not an Amazon order — you can’t see it on the accounts. What the warehouse booked in counts as arrived; if that is wrong it is Sarah’s road.">Supplier order &mdash; counted as booked in</span>`
      :(P.squared&&!a)?`<span class="ocDim ocSq">Not needed &mdash; it&rsquo;s squared</span> ${chip('d','tick it anyway','good','Answer it anyway — it doesn’t change the result')}`
      :`${chip('d','Delivered','good',`Amazon show ${o.want===1?'it':'all '+fmt(o.want)} delivered`)}${chip('c','Cancelled','warn','Amazon cancelled or refunded the whole order')}${chip('n','Not delivered yet','plain','Amazon say it is still coming — put their date on it')}<span class="ocMoreW${_full?' on':''}">${(()=>{const qr=o.stuck[0]||o.rows[0];if(!qr)return '';const _qi=q(String(qr.uuid||qr.id));   /* the same two as his single CHECK card */
  return (o.booked>0&&o.booked<o.want?`<button class="ocChip" style="border-color:rgba(251,191,36,.5);color:#fcd34d;" onclick="openQtyFix('${_qi}',{to:${o.booked},why:'Jack checked the account — only ${o.booked} ordered'})" title="The account shows only ${fmt(o.booked)} ordered — the sheet says ${fmt(o.want)}. Corrects it; Sarah gets the Purchase Sheet job.">Only ${fmt(o.booked)} ${o.booked===1?'was':'were'} ordered &mdash; the sheet is wrong</button>`:'')
    +`<button class="ocChip" style="border-color:rgba(96,165,250,.5);color:#93c5fd;" onclick="openQtyFix('${_qi}',{why:'Jack checked the account — fewer were ordered'})" title="The Purchase Sheet quantity itself is wrong — correct it here. Sarah gets the Purchase Sheet job; the card adds it up again.">The sheet quantity is wrong&hellip;</button>`;})()}${a==='n'?`<input type="date" class="ocEta" value="${esc(String((o.ans&&o.ans.eta)||''))}" min="2024-01-01" max="2030-12-31" title="Amazon’s delivery date" onchange="ocEta('${q(A)}','${q(o.key)}',this.value)">`:''}${o.want>1?`<label class="ocPart${a==='p'?' on':''}" title="Amazon cancelled some of the ${fmt(o.want)} still expected${o.cxSheet?` — on top of the ${fmt(o.cxSheet)} the sheet already has cancelled`:''}. Type how many.">Part cancelled <input type="number" min="1" max="${o.want-1}" step="1" value="${a==='p'?esc(String(o.ans.k||'')):''}" placeholder="how many" onchange="ocAns('${q(A)}','${q(o.key)}','p',this.value)"></label>`:''}</span>${_full?'':`<button class="ocChip ocMoreBtn" onclick="ocMoreShow('${q(A)}','${q(o.key)}',this)" title="The sheet quantity is wrong, or Amazon part-cancelled it">more &#9662;</button>`}`;
    return `<tr class="${top?'ocGrp':''}${o.stuck.length?' ocStuck':''}${a?' ocDone':''}${o.amz?'':' ocSup'}">
      <td class="ocAcct">${top?esc(o.acct||'—'):''}</td>
      <td class="ocMkt">${top?esc(o.sup||'—'):''}</td>
      <td class="ocOid">${o.oid?`${url?`<a href="${esc(url)}" target="_blank" rel="noopener" title="Open this order on ${esc(o.sup)} — signed in as ${esc(o.acct||'that account')}">${esc(o.oid)}</a>`:`<span>${esc(o.oid)}</span>`}<span class="ocCp" title="Copy the order ID" onclick="copyVal('${q(o.oid)}',this)">copy</span>${o.twin?'<span class="ocTwin" title="Placed the same day at the same price as the stuck order — the likeliest place its units were booked. Tick this one first.">likely twin</span>':''}`:'<span class="ocDim">no order number</span>'}</td>
      <td class="ocOd">${o.od?esc(_dmy(o.od)):'—'}${o.old?`<small title="${o.stuck.length?'Older than 60 days — on the list because it is one of the stuck ones':'Older than 60 days — on the list because it is from the same weeks as the stuck one'}">over 60 days</small>`:''}</td>
      <td class="ocN">${fmt(o.want)}${o.cxSheet?`<small class="ocCxS" title="The Purchase Sheet already has ${fmt(o.cxSheet)} of this order cancelled — the ${fmt(o.want)} is what is still expected">+${fmt(o.cxSheet)} cancelled on the sheet</small>`:''}</td>
      <td class="ocN${o.booked<o.want?' ocShort':''}">${fmt(o.booked)}${o.stuck.length?`<small>${fmt(lost)} ${_jo?'not booked in':'not on the shelves'}</small>`:''}</td>
      <td class="ocSentC">${_ocSentHtml(o,SFB)}</td>
      <td class="ocAns"><div class="ocAnsW">${ansHtml}</div></td></tr>`;}).join('');
  /* where each covering unit was booked, said once per source */
  const srcLine=rs=>{const m={};rs.forEach(r=>r.srcs.forEach(s=>{const k=(s.inner?'i:':'o:')+s.o.key;(m[k]=m[k]||{s,n:0}).n+=s.n;}));
    return Object.values(m).map(({s,n})=>s.inner?`${fmt(n)} under the other line of order ${esc(s.o.oid||'')}`
      :`${fmt(n)} against ${esc(s.o.oid||'another order')} (${!s.o.amz?'supplier order, more booked in than ordered':s.o.cx>=s.o.want?'Amazon cancelled it':s.o.cx>0?'Amazon part-cancelled it':'more booked in than ordered'})`).join(', ');};
  const V=[];
  if(P.ready){
    const c=P.rows.filter(r=>r.route==='cancelled'),sR=P.rows.filter(r=>r.route==='sarah'),mR=P.rows.filter(r=>r.route==='missing');
    const mS=sR.reduce((t,r)=>t+r.moved,0),mJ=mR.reduce((t,r)=>t+r.moved,0),cJ=mR.reduce((t,r)=>t+r.cx,0);
    if(c.length)V.push(`<div class="ocV warn">${fmt(c.reduce((t,r)=>t+r.cx,0))} cancelled &mdash; Sarah notes the sheet and closes ${c.length===1?'it':'them'}</div>`);
    if(mS)V.push(`<div class="ocV go">${fmt(mS)} not missing &mdash; booked ${srcLine(sR)}. ${sR.every(r=>!r.cx)?`Sarah closes ${sR.length===1?'it':'them'} with one tick &mdash; booked in as that order`:`Sarah moves ${mS===1?'it':'them'} across`}</div>`);
    {const pR=P.rows.filter(r=>r.route==='park');if(pR.length){const e=P.orders.filter(o=>o.notYet).map(o=>o.eta).filter(Boolean).sort().pop()||'';
      const own=pR.filter(r=>r.coming&&!r.moved),tw=pR.filter(r=>!(r.coming&&!r.moved));   /* b680 */
      if(own.length)V.push(`<div class="ocV go">${fmt(own.reduce((t,r)=>t+r.coming,0))} still coming &mdash; Amazon&rsquo;s date${own.length===1&&own[0].o.eta?' '+esc(_dmy(own[0].o.eta)):''}; ${own.length===1?'it waits':'they wait'} off everyone&rsquo;s list until then</div>`);
      if(tw.length)V.push(`<div class="ocV go">${fmt(tw.reduce((t,r)=>t+r.moved,0))} came under the order Amazon say is still coming &mdash; this one waits${e?' until '+esc(_dmy(e)):''}, and the next one booked in squares it</div>`);}}
    if(mJ)V.push(`<div class="ocV go">${fmt(mJ)} not missing &mdash; booked ${srcLine(mR)}. Sarah gets the job to move ${mJ===1?'it':'them'}; you claim only what is really missing</div>`);
    if(P.M)V.push(_jo?`<div class="ocV bad">${fmt(P.M)} really missing &mdash; to Sarah first${mJ?' to move what was booked under another order':''}, then she sends it to Becki to check the shelves for ${fmt(P.M)}; if not there, it comes back to you to claim</div>`
      :`<div class="ocV bad">${fmt(P.M)} really missing &mdash; onto your list to raise with Amazon</div>`);
    {const nR=P.rows.filter(r=>r.route==='none');if(nR.length)V.push(`<div class="ocV go">${fmt(nR.length)} order${nR.length===1?'':'s'} owing nothing now the sheet quantity is fixed &mdash; to Sarah to close</div>`);}
    if(P.squared)V.push(`<div class="ocV dim">Squared after ${fmt(P.answered)} of ${fmt(P.amzN)} &mdash; the rest don&rsquo;t need ticking</div>`);
    if(cJ)V.push(`<div class="ocV warn">${fmt(cJ)} cancelled by Amazon on ${mR.length===1?'that order':'those orders'} &mdash; closed with the claim</div>`);
    if(P.extra)V.push(`<div class="ocV warn">${fmt(P.extra)} more booked in than Amazon delivered${(P.lone||[]).length?' (before the orders above are added)':''}${(()=>{const L=P.orders.filter(o=>o.over>0);return L.length?` on ${L.map(o=>esc(o.oid||'an order')).join(', ')}`:'';})()} &mdash; the sheet is wrong there; it goes to Sarah with the rest</div>`);
    if(P.held)V.push(`<div class="ocV dim">${fmt(P.held)} booked-in unit${P.held===1?' was':'s were'} already given to an earlier order check &mdash; not counted twice</div>`);
  }
  /* b674 (Jack, 10 Nov — HIGH5's 13/10 order): ticked Delivered, nothing booked in, and not one of the stuck orders —
     it is in "Delivered" above but Send doesn't touch it, so the card says so */
  {const lone=P.lone||[];
    if(lone.length){const u=lone.reduce((t,o)=>t+Math.max(0,o.want-o.booked),0);
      V.push(`<div class="ocV warn ocJoin"><span>${fmt(u)} more on ${lone.map(o=>`${esc(o.oid||'an order')} (${esc([o.acct,o.od?_dmy(o.od):''].filter(Boolean).join(', '))})`).join(', ')} &mdash; you ticked ${lone.length===1?'it':'them'} delivered and ${lone.length===1?'it isn’t':'they aren’t'} booked in, but ${lone.length===1?'it isn’t':'they aren’t'} part of this check yet. Add ${lone.length===1?'it':'them'}, so units booked over under another order can cover ${lone.length===1?'it':'them'} too.</span>
        <button class="csAct go" onclick="ocJoin('${q(A)}')"${busy?' disabled':''} title="Puts ${lone.length===1?'that order':'those orders'} on this check with your Delivered tick — the card adds it up again">Add ${lone.length===1?'it':'them'} to this check</button></div>`);}}
  /* b674 (Jack, 10 Nov: "how many up and or how many down are we"): booked in minus delivered, order by order */
  const _ud=P.orders.map(o=>({o,d:o.booked-o.del})).filter(x=>x.d);
  const udHtml=_ud.length?(()=>{const net=P.B-P.D;
    return `<div class="ocUD" title="Booked in minus delivered for each order — up = more booked in than Amazon delivered, down = fewer"><span class="ocUDk">Up and down</span>${_ud.map(x=>`<span class="${x.d>0?'up':'dn'}" title="${esc(`${x.o.acct||''} ${x.o.sup||''}: delivered ${fmt(x.o.del)}, booked in ${fmt(x.o.booked)}`)}">${esc(x.o.oid||'(no order number)')} <b>${x.d>0?'+':'−'}${fmt(Math.abs(x.d))}</b></span>`).join('')}<span class="ocUDn ${net>0?'up':net<0?'dn':'ok'}">overall <b>${net>0?'+':net<0?'−':''}${fmt(Math.abs(net))}</b> &mdash; ${net===0?'it balances':net>0?`${fmt(net)} more booked in than delivered`:`${fmt(-net)} fewer booked in than delivered`}${P.all?'':' (so far, counting the ones not answered as delivered)'}</span></div>`;})():'';

  const tl=P.rows.reduce((t,r)=>(t[r.route]=(t[r.route]||0)+1,t),{});
  const go=busy?'Sending&hellip;':(P.lone||[]).length?`Add the ${fmt(P.lone.length)} order${P.lone.length===1?'':'s'} above to the check first`:P.etaMissing?'Put Amazon&rsquo;s date on the one not delivered yet':P.ready?'Send it &mdash; '+[tl.cancelled||tl.sarah?`${fmt((tl.cancelled||0)+(tl.sarah||0))} to Sarah`:'',tl.missing?(_jo?`${fmt(tl.missing)} to Sarah, then Becki&rsquo;s shelves`:`${fmt(tl.missing)} to raise with Amazon`):'',tl.park?`${fmt(tl.park)} waiting for Amazon`:''].filter(Boolean).join(' &middot; '):`Answer every order first &mdash; ${fmt(P.amzN-P.answered)} to go`;
  const nSup=P.orders.length-P.amzN;
  return `<tr class="jkCardRow" data-jk="${esc(String(it.id))}"><td colspan="8"><div class="jkCard ocCard" style="border-left-color:#22d3ee;">
    <div class="ocTop">
      <span class="jkNum">${x+1}</span>
      <span class="jkType" style="color:#22d3ee;background:#22d3ee1a;border-color:#22d3ee50;" title="${esc(it.type[2])}">${it.type[0]}</span>
      <div class="ocProd" title="${esc(it.prod||'')}">${esc(it.prod)}</div>
      <span class="s-asin ocAsin" onclick="copyVal('${q(A)}',this)" title="Click to copy">${esc(A)}</span>
      <span class="jkBy"><b>${esc(it.by)}</b> &middot; ${it.wait===0?'today':it.wait+'d ago'}</span>
    </div>
    <div class="ocAsk">${_jo?`Amazon say delivered but ${fmt(owe)} ${owe===1?'isn’t':'aren’t'} booked in${nS>1?` (${fmt(nS)} orders)`:''} &mdash; before anyone searches the shelves, has any order of this product been cancelled, or is one still coming? Likely twins are at the top. Every order of it from the last 60 days`:`<b>${esc(it.by)}</b> can’t find ${fmt(owe)} on the shelves${nS>1?` (${fmt(nS)} orders)`:''} &mdash; has any order of this product been cancelled? Every order of it from the last 60 days`}${P.orders.some(o=>o.old)?', plus the stuck one older than that':''}.</div>
    ${(()=>{const pv=P.orders.map(o=>o.ans).filter(a=>a&&a.prev);if(!pv.length)return '';const w=pv.map(a=>a.at).sort().pop();   /* b668 */
      return `<div class="ocV go">Your answers from ${esc(_dmy(String(w).slice(0,10)))} are ticked for you &mdash; you checked this product before. Check them and press Send.</div>`;})()}
    ${line}
    ${sf?`<div class="ocSf">${sf}</div>`:''}
    <div class="ocBar">
      <button class="csAct good" onclick="ocAllDel('${q(A)}')" title="Every Amazon order you haven’t answered is Delivered — then change just the odd one"${P.answered===P.amzN||busy?' disabled':''}>All delivered</button>
      <span class="ocCnt"><b>${fmt(P.answered)}</b> of ${fmt(P.amzN)} answered${nSup?` <span class="ocDim">&middot; ${fmt(nSup)} supplier order${nSup===1?'':'s'} counted as booked in</span>`:''}</span>
      <button class="csAct plain" onclick="ocUndo('${q(A)}',this)" title="${_jo?'Puts it back exactly where it was before':'No order check needed — back on Becki’s shelf check with Not here'}"${busy?' disabled':''}>${_jo?'Undo':'Back to Becki'}</button>
    </div>
    <div class="ocScroll"><table class="ocT">
      <thead><tr><th>Account</th><th>Marketplace</th><th>Order ID</th><th>Ordered</th><th>Units</th><th>Booked in</th><th title="${esc(`What PrepHub sent of each order, shipment by shipment. ✓ = SellerFuse has the same units of that SKU on that shipment${SFB?` (its check on ${_dmy(SFB.at)}; its history starts ${_dmy(SFB.since)})`:''}.`)}">Sent</th><th>Amazon shows</th></tr></thead>
      <tbody>${tr}</tbody></table></div>
    <div class="ocFoot">
      <div class="ocSum">Delivered <b>${fmt(P.D)}</b> &middot; booked in <b>${fmt(P.B)}</b>${P.all?'':P.squared?' <span class="ocDim" style="color:#86efac">&mdash; squared &#10003; the rest aren&rsquo;t needed</span>':' <span class="ocDim">&mdash; so far, counting the ones not answered as delivered</span>'}</div>
      ${udHtml}
      ${V.join('')}
      <button class="csAct good ocGo" onclick="ocSendAsk('${q(A)}')"${P.ready&&!busy?'':' disabled'}>${go}</button>
    </div>
  </div></td></tr>`;
}
/* b674: SellerFuse's shipment lines for one product, the day they start from and the day of the check */
function _ocSfBal(A){
  try{const B=(typeof SFRUN!=='undefined'&&SFRUN&&SFRUN.summary&&SFRUN.summary.asinBal)||null;if(!B||!B.by)return null;
    const k=String(A||'');return{since:String(B.since||''),at:String(B.at||SFRUN.at||'').slice(0,10),lines:B.by[k]||B.by[k.toUpperCase()]||[]};}
  catch(e){return null;}
}
/* b674 (Jack, 10 Nov: "add in a column of how many sent via SF check"): what PrepHub sent of this order, shipment by
   shipment, each against SellerFuse's own line for that SKU on that shipment */
function _ocSentHtml(o,S){
  const segs=[];
  o.rows.forEach(y=>(typeof normaliseSegments==='function'?normaliseSegments(y):[]).forEach(s=>segs.push({id:String(s.shipId||''),n:parseInt(s.units)||0,d:String(s.date||'').slice(0,10),sku:String(y.sku||'')})));
  const sent=o.rows.reduce((t,y)=>t+(typeof _sentOut==='function'?_sentOut(y):(parseInt(y.ship)||0)),0);
  if(!sent&&!segs.length)return `<span class="ocDim0">0</span>`;
  const ln=segs.map(s=>{let st='',tip='';
    if(S){const Ls=S.lines.filter(l=>String(l.sku||'')===s.sku&&_sfSameShip(l.id,s.id)),sf=Ls.reduce((t,l)=>t+_sfGot(l),0);
      if(Ls.length){const ph=_sfPhOn(Ls[0].id,s.sku);
        if(sf===ph){st='ok';tip=`SellerFuse has the same ${fmt(sf)} of this SKU on ${s.id}`;}
        else{st='bad';tip=`SellerFuse has ${fmt(sf)} of this SKU on ${s.id} — PrepHub has ${fmt(ph)}`;}}
      else if(S.since&&s.d&&s.d<S.since){st='old';tip=`Sent before SellerFuse’s history starts (${_dmy(S.since)}) — nothing to check it against`;}
      else if(S.at&&s.d&&s.d>S.at){st='new';tip=`Sent after the last SellerFuse check (${_dmy(S.at)}) — the next check covers it`;}
      else{st='miss';tip=`SellerFuse has none of this SKU on ${s.id}`;}}
    const mk=st==='ok'?' <b class="ocSfOk">&#10003;</b>':st==='bad'?' <b class="ocSfBad">SellerFuse differs</b>':st==='miss'?' <b class="ocSfMiss">not on SellerFuse</b>'
      :st==='old'?' <i>before SellerFuse</i>':st==='new'?' <i>after the last check</i>':'';
    return `<small class="ocSeg ${st}" title="${esc(tip)}">${fmt(s.n)} &middot; ${esc(s.id)}${s.d?' &middot; '+esc(_dmy(s.d)):''}${mk}</small>`;});
  return `${fmt(sent)}${ln.slice(0,3).join('')}${ln.length>3?`<small class="ocSeg">+${fmt(ln.length-3)} more shipment${ln.length-3===1?'':'s'}</small>`:''}`;
}
/* b667: the 60-day line — what was ordered, booked in and sent, and what SellerFuse saw go to Amazon */
function _ocLineHtml(P){
  try{
    const ord=P.orders.reduce((t,o)=>t+o.want,0),snt=P.orders.reduce((t,o)=>t+o.rows.reduce((u,y)=>u+(typeof _sentOut==='function'?_sentOut(y):0),0),0);
    const bal=typeof sfAsinBalance==='function'?sfAsinBalance(P.stuck[0]):null,od0=P.stuck.map(s=>_sfOrderISO(s)).filter(Boolean).sort()[0]||'';
    const ex=(bal&&bal.extra)||[],aft=ex.filter(e=>String(e.date||'')>=od0),bef=ex.filter(e=>String(e.date||'')<od0);
    let h=`<div class="ocLine"><b>${fmt(P.orders.length)}</b> order${P.orders.length===1?'':'s'} &middot; ordered <b>${fmt(ord)}</b> &middot; booked in <b>${fmt(P.B)}</b> &middot; sent <b>${fmt(snt)}</b></div>`;
    /* b674 (Jack, 10 Nov — HIGH5: "49 (PrepHub 0) … seems well off"): SellerFuse's shipments against what PrepHub has on
       those SAME shipments, SKU by SKU — not against the orders placed since a date */
    const S=_ocSfBal(P.A);
    if(S){const Ls=S.lines,tot=Ls.reduce((t,l)=>t+_sfGot(l),0),ships=new Set(Ls.map(l=>l.id)).size,
        mat=Ls.reduce((t,l)=>t+Math.min(_sfGot(l),_sfPhOn(l.id,l.sku)),0);
      h+=`<div class="ocLine ocSfL" title="${esc(`SellerFuse’s own shipment lines for this product, from ${_dmy(S.since)} to its check on ${_dmy(S.at)}, matched shipment by shipment and SKU by SKU to what PrepHub recorded on them — older orders included. Each order’s own sends are in the Sent column.`)}"><span class="ocSfTag">SellerFuse</span> since ${esc(_dmy(S.since))}: ${tot
        ?`<b>${fmt(tot)}</b> of this product went to Amazon on <b>${fmt(ships)}</b> shipment${ships===1?'':'s'} &mdash; ${mat>=tot
          ?`<span class="ok">PrepHub has the same ${fmt(tot)} on ${ships===1?'it':'them'} &#10003;</span>`
          :`<span class="warn">PrepHub has ${fmt(mat)} of them &mdash; ${fmt(tot-mat)} went with nothing booked in behind ${tot-mat===1?'it':'them'}</span>`}`
        :'none of this product went to Amazon'}</div>`;}
    if(aft.length)h+=`<div class="ocV warn">${aft.map(e=>`${fmt(e.units)} went to Amazon under ${esc(e.sku)} on ${esc(e.id)} (${esc(_dmy(e.date))}) with nothing booked in behind ${e.units===1?'it':'them'} &mdash; after this order was placed, so ${e.units===1?'it':'they'} may be this order&rsquo;s`).join(' &middot; ')}</div>`;
    if(bef.length)h+=`<div class="ocV dim">${bef.map(e=>`${fmt(e.units)} extra went to Amazon on ${esc(e.id)} (${esc(_dmy(e.date))}), before this order was placed &mdash; can&rsquo;t be one of these`).join(' &middot; ')}</div>`;
    return h;
  }catch(e){return '';}
}
function jackAnswerAsk(rid){
  const r=_rowById(rid);if(!r)return;
  _askRid=rid;
  const q=r.resolution||{};
  let el=document.getElementById('askModal');
  if(!el){
    el=document.createElement('div');el.id='askModal';el.className='overlay';
    el.style.zIndex='140';document.body.appendChild(el);
    el.addEventListener('click',e=>{if(e.target===el)askShut();});
  }
  el.innerHTML=`<div class="modal srtCfm">
    <div class="srtCfmTtl">What did you find?</div>
    <div class="srtCfmSub">${esc(r.prod||r.sku||'')} · ${r.oid?oidHtml(r.oid,r.sup,r.acct):'no order id'}</div>
    <div class="srtCfmOpen"><b>${esc(q.by||'someone')} asked</b>
      <ul><li>${esc(q.ask||'Check this order')}</li></ul>
      ${q.note?`<span>${esc(q.note)}</span>`:''}</div>
    <div class="srtCfmLab">Still coming? Answer with the date — it parks the order and comes back by itself if it slips</div>
    <div style="display:flex;gap:8px;align-items:center;margin:2px 0 12px;">
      <input type="date" id="askDate" min="2024-01-01" max="2030-12-31" style="flex:0 0 150px;padding:8px 10px;background:var(--bg2);border:1px solid var(--border);border-radius:7px;color:var(--text);font-size:12.5px;">
      <button class="csAct go" style="margin:0;" onclick="askStillComing()">Record the date</button>
    </div>
    <div class="srtCfmLab">Or answer in words</div>
    <textarea id="askNote" class="srtNote" rows="3" oninput="jackAnsCheck()"
      placeholder="e.g. Amazon shows it delivered on 12 July, signed for — book it in"></textarea>
    ${_jkMeantHtml(r)}
    <div class="srtCfmKeep"><b>What happens</b><ul>
      <li>It goes straight back to ${esc(q.by||'someone')} with your answer on the row</li>
      <li>She can act on it and close it off herself</li>
      <li>The audit record is kept — no history is ever deleted</li></ul></div>
    <div class="srtCfmFoot">
      <button class="srtGhost" onclick="askShut()">Cancel</button>
      <button class="srtGo" id="jkAnsGo" onclick="jackAnsSend()">Send the answer back</button>
    </div></div>`;
  el.style.display='flex';
  jackAnsCheck();
  setTimeout(()=>{const t=document.getElementById('askNote');if(t)t.focus();},50);
}
function askStillComing(){
  const v=(document.getElementById('askDate')||{}).value;
  if(!v||!saneDate(v)){toast(dateBoxMsg(document.getElementById('askDate'),'Pick the date first'),'er');return;}
  const rid=_askRid;askShut();jackStillComing(rid,v);
}
/* b630 (Jack, 29 Oct): two rows went round twice — he typed "not eu 02" and "4 units not 10", and her card had no
   next move because a typed answer always read as "Jack needs you to check". Now he ticks what it means and her
   card gets the one press it already has for that answer: Delivered → the wrong-SKU step; Cancelled or refunded →
   "Note the sheet and close it"; Sheet quantity wrong → the quantity fix opens for him; Wrong account → he picks it,
   Sarah gets the Purchase Sheet job and the check stays with him; Just a note → "Jack needs you to check", as before. */
function _jkMeantOpts(r){
  const got=parseInt(r.rcvd)||0,owe=_owedUnits(r)||0;
  const left=(owe<=0&&got>0&&typeof _leftUnits==='function')?_leftUnits(r):0;
  return [
    ['delivered','Delivered','the account shows it arrived. Sarah checks for a wrong SKU, then Becki the shelf'],
    left>0?null:['cancelled','Cancelled or refunded',`Sarah notes the Purchase Sheet and closes it — ${fmt(owe)} cancelled, one press`],
    ['sheet','Sheet quantity wrong','opens the quantity fix for you, with your number filled in'],
    ['account','Wrong account','pick the account it is on. The check stays with you to answer there; Sarah fixes the Purchase Sheet'],
    ['note','Just a note for Sarah','she checks and sends you what she found']].filter(Boolean);
}
function _jkAccts(r){
  const s=new Set();rows.forEach(x=>{const a=String(x.acct||'').trim();if(a)s.add(a);});
  const mine=String((r&&r.acct)||'').trim();s.delete(mine);
  return [...s].sort();
}
function _jkMeantHtml(r){
  const q=(r&&r.resolution)||{};
  if(q.what==='amz-missing'||q.what==='amz-claim')return '';   /* his own Amazon claim — a note back, as before */
  return `<div class="srtCfmLab">What does your answer mean? <span style="color:#f87171;">pick one &mdash; it decides Sarah&rsquo;s next press</span></div>
    <div class="askOpts jkMeant">${_jkMeantOpts(r).map(([k,t,w])=>`<label class="srtChk"><input type="radio" name="jkMeant" value="${k}" onchange="jackAnsCheck()"><span><b>${esc(t)}</b> &mdash; ${esc(w)}${k==='account'
      ?` <select id="jkAcct" data-u="Wrong account — which" onchange="const x=document.querySelector('#askModal input[name=jkMeant][value=account]');if(x)x.checked=true;jackAnsCheck()"><option value="">pick the account&hellip;</option>${_jkAccts(r).map(a=>`<option value="${esc(a)}">${esc(a)}</option>`).join('')}</select>`:''}</span></label>`).join('')}</div>`;
}
/* "4 units not 10" → 4: the first whole number in his words that isn't the sheet's own (order numbers ignored) */
function _jkNumIn(s,r){
  const exp=parseInt(r&&r.exp)||0;
  const m=String(s||'').replace(/\d{3}-\d{7}-\d{7}/g,' ').match(/\b\d{1,4}\b/g)||[];
  for(const x of m){const n=parseInt(x,10);if(n!==exp)return n;}
  return null;
}
function jackAnsCheck(){
  const t=document.getElementById('askNote'),b=document.getElementById('jkAnsGo');
  if(!t||!b)return;
  const txt=t.value.trim().length>2;
  const ticks=document.querySelectorAll('#askModal input[name="jkMeant"]').length;
  const m=(document.querySelector('#askModal input[name="jkMeant"]:checked')||{}).value||'';
  const acct=(document.getElementById('jkAcct')||{}).value||'';
  /* no ticks on this card (his own Amazon claim): words, as before */
  const ok=!ticks?txt:m==='sheet'?true:m==='account'?!!acct:(!!m&&txt);
  b.disabled=!ok;b.style.opacity=ok?'1':'.45';b.style.cursor=ok?'pointer':'not-allowed';
  b.textContent=m==='sheet'?'Open the quantity fix':m==='account'?(acct?`It’s on ${acct} — I’ll check it there`:'Pick the account'):'Send the answer back';
}
function jackAnsSend(){
  const t=document.getElementById('askNote');if(!t)return;
  const rid=_askRid,ans=t.value.trim(),r=_rowById(rid);if(!r)return;
  const ticks=document.querySelectorAll('#askModal input[name="jkMeant"]').length;
  if(!ticks){if(ans.length<3)return;askShut();jackAnswered(rid,ans,{fromNote:true});return;}
  const m=(document.querySelector('#askModal input[name="jkMeant"]:checked')||{}).value||'';
  const acct=(document.getElementById('jkAcct')||{}).value||'';
  if(m==='sheet'){askShut();openQtyFix(rid,{to:_jkNumIn(ans,r),why:'Jack checked the account'+(ans?' — '+ans:'')});return;}
  if(m==='account'){if(!acct)return;askShut();jackAcctFix(rid,acct,ans);return;}
  if(!m||ans.length<3)return;
  askShut();
  if(m==='delivered')return jackAnswered(rid,ans,{meant:'delivered'});
  if(m==='cancelled'){const got=parseInt(r.rcvd)||0,owed=_owedUnits(r)||0;
    if(!owed)return jackAnswered(rid,ans,{meant:'cancelled',restGone:{why:'cancelled',ordered:got,owed,at:new Date().toISOString()}});
    return jkMoneyBox(r.prod||r.sku||'',`${fmt(owed)} unit${owed===1?'':'s'} · order ${r.oid||'—'}`,   /* b707 */
      money=>{if(!_rowStill(rid,owed))return;return jackAnswered(rid,ans,{meant:'cancelled',restGone:{why:'cancelled',ordered:got,owed,money,at:new Date().toISOString()}});},()=>jkMoneyNotYet(rid,ans));}
  return jackAnswered(rid,ans,{fromNote:true,meant:'note'});
}
/* Wrong account: recorded on the check (acctFix), a line in its case, the Purchase Sheet job for Sarah — and the
   check stays with him, so he answers it on the right account with one press. The Account column belongs to the
   sheet (the sync writes it), so the row shows the new account once Sarah has corrected the sheet. */
async function jackAcctFix(rid,acct,note){
  const r=_rowById(rid);if(!r||!r.resolution)return;
  const from=String(r.acct||'').trim()||'no account',now=new Date().toISOString();
  const q=r.resolution;
  q.acctFix={from,to:acct,by:_who(),at:now,note:note||''};
  if(q.chase)q.chase.log=(q.chase.log||[]).concat([{at:now,by:_who(),what:`Wrong account — the order is on ${acct}, not ${from}${note?' — '+note:''}`}]);
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn\'t save — nothing was recorded. Check the connection and try again.','er');renderJack();return;}
  try{await addVaActions(r,[`Purchase Sheet: change the Account on order ${r.oid||'(no order id)'} to ${acct} (it says ${from})`],
    `Jack checked the Amazon accounts: order ${r.oid||''} is on ${acct}, not ${from}.${note?' “'+note+'”':''}`);}catch(e){}
  try{logAudit('Jack — wrong account',`${r.sku||r.asin||''} — ${from} → ${acct}${note?' — '+note:''}`);}catch(e){}
  toast(`Recorded — it’s on ${acct}. It stays with you to answer; Sarah has the Purchase Sheet job`,'ok');
  renderJack();try{renderAdmin();}catch(e){}
}

// ── ASK JACK TO CHECK ─────────────────────────────────────────────────────────
/* Jack, 08 Aug: "if supplier is Amazon, Sarah often CAN'T properly check the
   order details herself." So the triage stops pretending every supplier is the
   same. Amazon rows get a hand-over button; everything else stays hers to
   investigate, because she genuinely can — emails, order history, tracking,
   contacting the supplier.
   This is NOT a proposed closure. She is not saying what happened, she is
   asking him to find out — so it gets its own state ('asked') and never lands
   in the approve/reject queue. It rides in `resolution`, which already
   round-trips to the database, so there is no migration to run. */
let _askRid=null;
let _askEsc='';   /* b670: the check's reason when this is an escalation */
/* Jack, 9 Sep: "don't need the required if the tick says what she needs from
   me — add other where she can freehand write the note, get rid of 3." The
   tick IS the message on the three named reasons; the note is only compulsory
   when she picks Something else, because then it is the only thing he gets. */
const ASK_REASONS=[
  'Check whether this order actually arrived',
  'Check whether it was cancelled or refunded',
  'Gated — this one is your decision',
  'Something else — I’ll explain below'
];
const ASK_FREE='Something else — I’ll explain below';
function askShut(){const el=document.getElementById('askModal');if(el)el.style.display='none';_askRid=null;}
function askJackAsk(rid,pick,escWhy){
  const r=_rowById(rid);if(!r){toast('Row not found','er');return;}
  _askRid=rid;_askEsc=String(escWhy||'');if(_askEsc)pick='free';
  let el=document.getElementById('askModal');
  if(!el){
    el=document.createElement('div');el.id='askModal';el.className='overlay';
    el.style.zIndex='140';document.body.appendChild(el);
    el.addEventListener('click',e=>{if(e.target===el)askShut();});
  }
  el.innerHTML=`<div class="modal srtCfm">
    <div class="srtCfmTtl">${_askEsc?'Escalate to Jack — we think something is wrong':'Send this to Jack'}</div>
    ${_askEsc?`<div class="srtNeed" style="margin:0 0 10px;border-color:rgba(248,113,113,.5);background:rgba(248,113,113,.1);"><b style="color:#f87171;">ESCALATION.</b> ${esc(_askEsc)} It goes to the top of Jack&rsquo;s page &mdash; say what you found and why you think it&rsquo;s still right.</div>`:''}
    <div class="srtCfmSub">${esc(r.prod||r.sku||'')} · ${r.oid?oidHtml(r.oid,r.sup,r.acct):'no order id'}${r.sup?' · '+esc(r.sup):''}${r.acct?' · '+esc(r.acct):''}</div>
    ${!_amazonRow(r)?`<div class="srtNeed" style="margin:0 0 10px;"><b>Not an Amazon order.</b> A refund from ${esc(r.sup||'this supplier')} is yours to see through: if they have promised it, wait 48 hours, check the emails, then close it as <b>Refund being processed — done</b> or chase again. Only send it to Jack if you need something only he can do.</div>`:''}
    <div class="srtCfmLab">What is it about?</div>
    <div class="askOpts">${ASK_REASONS.map((o,n)=>`<label class="srtChk">
      <input type="radio" name="askWhy" value="${esc(o)}" ${n===0?'checked':''} onchange="askNoteCheck()"><span>${esc(o)}</span></label>`).join('')}</div>
    <div class="srtCfmLab">Anything to add? <span id="askReq" style="color:#f87171;display:none;">required</span><span id="askOpt" style="color:var(--text3);font-weight:600;">optional</span></div>
    <textarea id="askNote" class="srtNote" rows="3" oninput="askNoteCheck()"
      placeholder="e.g. Argos say the refund went to a gift card on 06/09 — can you check it landed on the account?"></textarea>
    <div class="srtHint" id="askNoteHint">The option you ticked already tells Jack what you need. Add a line only if there is something he would not work out himself.</div>
    <div class="srtCfmKeep"><b>What happens</b><ul>
      <li>This row moves to Jack — it shows as waiting on him and you can’t close it until he answers</li>
      <li>It lands on his Admin page as a job with your name on it</li>
      <li>He answers it, or sends it straight back to you with a note</li>
      <li>Nothing is closed and nothing is deleted</li></ul></div>
    <div class="srtCfmFoot">
      <button class="srtGhost" onclick="askShut()">Cancel</button>
      <button class="srtGo" id="askGo" onclick="askSend()">${_askEsc?'Escalate to Jack':'Send to Jack'}</button>
    </div></div>`;
  el.style.display='flex';
  if(pick==='free'){const fr=[...el.querySelectorAll('input[name="askWhy"]')].find(x=>x.value===ASK_FREE);if(fr)fr.checked=true;}
  askNoteCheck();
  setTimeout(()=>{const t=document.getElementById('askNote');if(t)t.focus();},60);
}
/* Jack, 8 Sep: "if she is sending it to me — a reason why; this should say
   what I need to do." The line is required, and it is the headline on his row. */
function askNoteCheck(){
  const t=document.getElementById('askNote'),go=document.getElementById('askGo'),h=document.getElementById('askNoteHint');
  if(!t||!go)return;
  const picked=document.querySelector('#askModal input[name="askWhy"]:checked');
  const free=picked&&picked.value===ASK_FREE;
  const req=document.getElementById('askReq'),opt=document.getElementById('askOpt');
  if(req)req.style.display=free?'':'none';
  if(opt)opt.style.display=free?'none':'';
  const ok=free?t.value.trim().length>=3:true;
  go.disabled=!ok;go.style.opacity=ok?'1':'.45';go.style.cursor=ok?'pointer':'not-allowed';
  if(h)h.textContent=free?'Say what you need Jack to do — a sentence is enough.'
    :'The option you ticked already tells Jack what you need. Add a line only if there is something he would not work out himself.';
}
async function askSend(){
  const rid=_askRid,r=_rowById(rid);if(!r)return;
  const picked=document.querySelector('#askModal input[name="askWhy"]:checked');
  let why=picked?picked.value:ASK_REASONS[0];
  const note=((document.getElementById('askNote')||{}).value||'').trim();
  /* she picked Something else — her own sentence is the headline on his card */
  if(why===ASK_FREE)why=note.split('\n')[0].slice(0,120)||'Something else — see the note';
  /* Jack, 16 Aug: "It shouldn't be SARAH → SEND TO JACK → DISAPPEARS… it's the
     same underlying issue moving between us." This used to REPLACE the whole
     resolution, so a row with a live case lost every line of its chase the
     moment she handed it over — and came back to her blank. The case rides
     along untouched and picks up exactly where it left off. */
  const _p0=r.resolution?JSON.parse(JSON.stringify(r.resolution)):null,_prev=_p0&&_p0.state==='asked'?(_p0.askPrev||null):_p0;
  if(_prev)delete _prev.askPrev;
  const _riding=_caseOf(r);
  if(_riding)_riding.log=(_riding.log||[]).concat([{at:new Date().toISOString(),by:_who(),
    what:'Sent to Jack — '+why}]);
  r.resolution={notDup:(r.resolution&&r.resolution.notDup)||undefined,state:'asked',kind:'check',what:'jack-check',ask:why,note,
    chase:_riding||undefined,query:(r.resolution&&r.resolution.query)||undefined,
    escalation:_askEsc?{why:_askEsc,by:_who(),at:new Date().toISOString()}:undefined,   /* b670 */
    askPrev:_prev||undefined,                    /* b701: Undo puts this back */
    by:_who(),at:new Date().toISOString()};
  const _wasEsc=!!_askEsc,_esc0=_askEsc,_pick0=picked?picked.value:'';_askEsc='';
  /* Jack, 8 Sep: this line used to land in PACKING NOTES — Becki's column —
     which is where the twelve order references and "refund issued in gift
     card" came from. It is Sarah's finding, so it is a VA note. */
  if(note){
    const d=new Date(),dd=_ddUK(d);
    /* Jack, 10 Sep 22:13: "I'm pretty sure she didn't write that" — the note she
       types for HIM was being copied into the VA Note column as if she had
       written it there. It lives on the resolution: his card and her row show
       it. The column is hers to write in. (8 Sep echo removed.) */
  }
  r._dirty=true;
  askShut();
  renderAdmin();                 // it leaves her queue immediately
  try{
    await _mustSave(r);
    toast(_wasEsc?'✓ Escalated to Jack — it is at the top of his page':'✓ Sent to Jack — the row is grey at the bottom of your list until he answers');
    logAudit('Asked Jack to check',`${r.sku||r.asin||''} — ${why}`);
    fireWebhook(`${_who()} needs you to check "${r.prod||r.sku||''}" — ${why}${note?'. '+note:''}`,
      {event:'asked_jack',sku:r.sku||'',asin:r.asin||'',by:_who()});
  }catch(e){
    toast('Didn’t save — Jack has NOT got it. Your note is still here, press send again.','er');
    renderAdmin();
    try{askJackAsk(rid,undefined,_esc0);document.querySelectorAll('#askModal input[name="askWhy"]').forEach(x=>{x.checked=x.value===_pick0;});
      const t=document.getElementById('askNote');if(t)t.value=note;askNoteCheck();}catch(x){}
    return;}
  try{renderDashboard();}catch(e){}
}
/* Jack answering. Either he records what he found and it goes back to her with
   the answer attached, or he hands it straight back untouched. */
/* Jack, 30 Aug: "if it's not arrived it might still be arriving — don't jump
   too quickly to refund." NO forks on the row: the account often shows a new
   delivery date, and that date parks the order (off both lists, date on the
   Prep Sheet, straight back the moment it slips). Only "nothing coming" starts
   the chase-or-claim road. */
/* Jack, 30 Aug: "let her click OK before it clears so it doesn't go mid-work."
   Filing is HER action; the 48-working-hour clock is only the tidy-up backstop.
   Nothing is deleted — the row, its case and its history all stay. */
async function fileAway(rid){
  const r=_rowById(rid);if(!r)return;
  if(r.resolution&&r.resolution.state==='approved')r.resolution.filed=true;
  else{const c=_caseOf(r);if(c)c.filed=true;}
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn\'t save — nothing was recorded. Check the connection and try again.','er');return;}
  logAudit('Filed away',`${r.sku||r.asin||''} — cleared from Recently actioned by ${_who()}`);
  toast('Filed away — nothing deleted, History keeps the lot','ok');
  renderAdmin();
}
/* Jack's yes, 30 Aug: the chase email writes itself — order, what's missing,
   last contact, what we want. One copy, one paste. */
function copyChaseMsg(rid,btn){
  const r=_rowById(rid);if(!r)return;
  const c=_caseOf(r);
  const units=r.exp||r.ship||0,got=parseInt(r.rcvd)||0;
  const short=got>0?`${units-got} of ${units} units are missing (we received ${got})`:`nothing has arrived — ${units} unit${units===1?'':'s'} ordered`;
  const lastChase=c?(c.log||[]).slice().reverse().find(x=>/chas|contact/i.test(x.what||'')):null;
  const msg='Hello,\n\n'
    +`We are chasing order ${r.oid||'(no order id)'} placed on ${r.date||'—'} — ${r.prod||r.sku||''}. `
    +short.charAt(0).toUpperCase()+short.slice(1)+'.'
    +(lastChase?`\nWe last contacted you on ${_logWhen(lastChase.at)} and have not heard back.`:'')
    +'\n\nPlease confirm the delivery status and an expected date, or issue a refund for the outstanding units.'
    +'\n\nThank you.';
  copyVal(msg,btn);
}
/* Jack's yes, 30 Aug: one press flags every overdue chase in its own case
   log — the tell-Sarah moment, on the record where she works. */
async function jackNudgeQuiet(){
  const hit=[];
  rows.forEach(r=>{
    if(r.archived)return;
    const c=_caseOf(r);if(!c||c.path!=='never-arrived')return;
    if(!['contact','waiting','check-refund'].includes(c.step))return;
    const od=_caseDue(c);if(od===null||od<=0)return;
    if((c.log||[]).slice(-1)[0]&&/Flagged from Jack/.test((c.log||[]).slice(-1)[0].what||''))return; /* no double-flag spam */
    c.log=(c.log||[]).concat([{at:new Date().toISOString(),by:_who(),what:'\u26a1 Flagged from Jack\u2019s page — chase it today'}]);
    r._dirty=true;hit.push(r);
  });
  if(!hit.length){toast('Nothing is overdue a chase right now','ok');return;}
  let ok=0;for(const r of hit){try{await _mustSave(r);ok++;}catch(e){}}   /* b665: count what saved */
  if(!ok){toast('Didn\u2019t save — nothing was flagged. Check the connection and try again.','er');renderJack();return;}
  logAudit('Nudged Sarah',ok+' overdue chase'+(ok===1?'':'s')+' flagged');
  toast('&#9889; Flagged '+ok+(ok<hit.length?' — '+(hit.length-ok)+' didn\u2019t save, press again':' — it is on her rows now'),ok<hit.length?'er':'ok');
  renderJack();try{renderAdmin();}catch(e){}
}
async function unparkDate(rid){
  const r=_rowById(rid);if(!r)return;
  const c=_caseOf(r);if(!c)return;
  r.expectedDelivery='';
  c.step=c.prevStep||'check-refund';c.due='';c.parkedAt='';
  c.log=(c.log||[]).concat([{at:new Date().toISOString(),by:_who(),what:'Date cleared — brought back to work'}]);
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn\'t save — nothing was recorded. Check the connection and try again.','er');return;}
  logAudit('Date cleared',`${r.sku||r.asin||''} — un-parked`);
  toast('Back on the list — the date is cleared','ok');
  renderAdmin();try{renderPrep();}catch(e){}
}
function jackNoSplit(rid,btn){
  const td=btn&&(btn.closest('.jkC3')||btn.closest('td'));if(!td)return;
  /* Jack, 7 Sep: the three buttons sat on one line off the right edge of the
     cell — only the date box showed. Stack it, centre it, Enter saves. */
  td.innerHTML=`<div class="jkAnsBox" data-jk-edit="1">
    <div class="jkAnsT">Not arrived — is it still coming?</div>
    <input type="date" id="jkD_${rid}" min="2024-01-01" max="2030-12-31" class="jkAnsDate" onkeydown="if(event.key==='Enter'){event.preventDefault();jackStillComing('${rid}');}">
    <button class="csAct go" onclick="jackStillComing('${rid}')" title="The account shows a delivery date — it comes off your list and Sarah's until then, the date shows on the Prep Sheet">Still coming — save the date</button>
    ${_amazonRow(_rowById(rid))
      ?`<button class="csAct warn" onclick="amzClaimMine('${rid}')" title="Amazon say it was never delivered — it stays with you for the refund. Sarah sees the status, nothing lands on her list.">Not arrived &mdash; I&rsquo;ll claim it with Amazon</button>`
      :`<button class="csAct warn" onclick="jackAnswered('${rid}','NOT arrived — cancelled or nothing coming. Chase or claim.')" title="Cancelled, or no delivery showing — it goes back to Sarah with your answer and she closes it off">Cancelled / nothing coming — chase or claim</button>`}
    <button class="csAct plain" onclick="renderJack()">Back</button></div>`;
  setTimeout(()=>{const el=document.getElementById('jkD_'+rid);if(el)el.focus();},30);
}
/* Jack, 9 Sep: "can we have an option to say the rest is cancelled or not
   coming if missing some?" The Tefal row: 5 on the sheet, 3 in, and the truth
   was that only 3 were ever ordered. His only buttons were Arrived YES (which
   sent Sarah down the wrong-SKU road and on to Becki) or a typed note (which
   Sarah could not act on with one press). This is the structured answer:
   which of the two it is, and it hands Sarah a single close-it button. */
/* Jack, 9 Sep: "minimum clicks, very obvious actions, no unnecessary
   dropdowns." The card used to ask about the ORDER — "Arrived — YES" on a row
   where 6 of 8 had turned up, which he read (fairly) as "yes, some arrived".
   It asks about the units that have NOT turned up instead, every button says
   how many, and every common answer is one press: the sub-questions that used
   to live behind "Rest isn't coming" are buttons of their own. */
/* Jack, 10 Sep: "give me how many days the issue has been going on for —
   e.g. 2 days into the late period." Days since the order date, and how far
   past the late clock it is. */
/* Jack, 10 Sep: "0d to claim made me think it had gone to 0 to claim." The
   number alone read as "nothing to claim". Words, the same words everywhere:
   the clock is Amazon's claim window on the order and it never removes a row. */
function _claimWords(left){
  if(left===null||left===undefined||isNaN(left))return '';
  if(left<0)return 'claim window shut';
  if(left===0)return 'last day to claim';
  if(left===1)return '1 day left to claim';
  return left+' days left to claim';
}
function _ordAge(r){
  try{
    const today=new Date();let d=null;
    if(r&&r.date){const[dd,mm]=String(r.date).split('/');if(dd&&mm){d=new Date(`${today.getFullYear()}-${mm.padStart(2,'0')}-${dd.padStart(2,'0')}`);if(!isNaN(d)&&d>today)d.setFullYear(d.getFullYear()-1);}}
    if(!d||isNaN(d))return null;
    const days=Math.floor((today-d)/864e5);
    const after=(r.subSave==='Yes')?TM.ssLateDays:TM.lateDays;
    return{days,late:days-after,clock:after};
  }catch(e){return null;}
}
/* b630 — on his check card: what SellerFuse found for the order, and an account he corrected */
function _jkCheckFacts(r){
  const L=[];
  try{const s=typeof sfJackHtml==='function'?sfJackHtml(r):'';if(s)L.push(s);}catch(e){}
  const f=r&&r.resolution&&r.resolution.acctFix;
  if(f)L.push(`<b>Account:</b> you found order ${esc(r.oid||'')} on <b>${esc(f.to)}</b>, not ${esc(f.from)}${String(r.acct||'').trim()===f.to?' — the sheet says so now too':' — Sarah has the Purchase Sheet job'}.`);
  return L.join('');
}
function _jkCheckActs(r,_id){
  const exp=parseInt(r.exp)||0,got=parseInt(r.rcvd)||0;
  const owe=_owedUnits(r)||Math.max(0,exp-got);
  const amz=(typeof _amazonRow==='function')&&_amazonRow(r);
  const who=amz?'Amazon':'the supplier';
  const B=[];
  /* Jack, 22 Oct (BioEars, Centrum — "what happened to the other 0?"): everything was
     booked in and some never went. His job is the same as ever — what does the Amazon
     order show — and the answer goes back to Sarah: wrong SKU, then Becki's shelf. */
  const _left=(owe<=0&&got>0&&typeof _leftUnits==='function')?_leftUnits(r):0;
  if(_left>0){const sent=parseInt(r.ship)||0;
    B.push(`<div class="jkWhere"><b class="jkQ">All ${fmt(got)} booked in &mdash; ${fmt(sent)} sent to Amazon, ${fmt(_left)} not sent. What does the ${amz?'Amazon ':''}order show?</b><span class="jkQsub">Your answer goes back to Sarah &mdash; she checks for a wrong SKU, then Becki checks the shelves.</span></div>`);
    B.push(`<button class="csAct good" onclick="jackAnswered('${_id}','Arrived — YES, the account shows it delivered.')" title="The account shows all ${fmt(exp)} delivered. Back to Sarah: wrong SKU? If not, Becki checks the shelves.">All ${fmt(exp)} were delivered</button>`);
    B.push(`<button class="csAct plain" style="border-color:rgba(251,191,36,.5);color:#fcd34d;" onclick="openQtyFix('${_id}',{to:${sent},why:'Jack checked the account — only ${sent} ordered'})" title="The account shows only ${fmt(sent)} ordered — the sheet says ${fmt(exp)} and ${fmt(got)} were booked in. Corrects both; it closes and Sarah fixes the Purchase Sheet.">Only ${fmt(sent)} ${sent===1?'was':'were'} ordered &mdash; the sheet is wrong</button>`);
    B.push(`<button class="csAct plain" style="border-color:rgba(96,165,250,.5);color:#93c5fd;" onclick="openQtyFix('${_id}')" title="Nothing is missing — the Purchase Sheet quantity itself is wrong. Correct it here.">The sheet quantity is wrong&hellip;</button>`);
    B.push(asinChkTile(r,'jack'));
    B.push(`<button class="csAct plain" onclick="jackAnswerAsk('${_id}')">Answer with a note</button>`);
    return B.join('\n        ');
  }
  /* Jack, 28 Oct — the C920: the same order number and product on another line that arrived in full. Only
     the account tells a copy from a lost parcel, so the question is "2 or 4?" (_dupLineOf, js/prep.js) */
  const _dup=(typeof _dupLineOf==='function')?_dupLineOf(r):null;
  if(_dup){
    B.push(`<div class="jkWhere"><b class="jkQ">Is order ${esc(r.oid)} ${fmt(_dup.got)} unit${_dup.got===1?'':'s'} or ${fmt(_dup.total)}?</b><span class="jkQsub">It is on the Purchase Sheet twice: ${_dup.sibs.map(x=>esc(x.sku)).join(', ')} arrived ${fmt(_dup.got)} of ${fmt(_dup.got)}; this line is ${fmt(_dup.mine)} more and nothing of it arrived. ${fmt(_dup.got)} on the account means this line is a copy.</span></div>`);
    B.push(`<button class="csAct good" onclick="jackDupAnswer('${_id}')" title="The Amazon order is ${fmt(_dup.got)} and they all arrived under ${esc(_dup.sku)}. Back to Sarah with one press: close it as Duplicate record — no shelf check, no claim.">${fmt(_dup.got)} &mdash; this line is a duplicate</button>`);
  }
  if(!_dup)B.push(`<div class="jkWhere"><b class="jkQ">${got>0?`${fmt(got)} of ${fmt(exp)} booked in &mdash; what happened to the other ${fmt(owe)}?`:`Nothing booked in &mdash; what happened to all ${fmt(exp)}?`}</b><span class="jkQsub">${amz?'Look the order up on that Amazon account':`Look the order up with ${esc(r.sup||'the supplier')}`}, then press what it shows.</span></div>`);
  if(amz&&!_dup&&r.asin)B.push(`<button class="csAct good" onclick="ocStartFromJack('${_id}')" title="The account shows the full order delivered, so the missing ${fmt(owe)} are somewhere. Before anyone searches, every order of this product from the last 60 days comes up here for you to tick — b667.">All ${fmt(exp)} were delivered &mdash; check every order</button>`);
  else B.push(`<button class="csAct good" onclick="jackAnswered('${_id}','Arrived — YES, the account shows it delivered.'${_dup?',{notDup:true}':''})" title="The account shows the full order delivered, so the missing ${fmt(owe)} are somewhere. Sarah checks the wrong SKU next, then Becki the shelves.">${_dup?`It was ${fmt(_dup.total)} &mdash; all ${fmt(_dup.total)} were delivered`:`All ${fmt(exp)} were delivered`}</button>`);
  if(got>0){
    B.push(`<button class="csAct warn" onclick="jkMoneyAsk('${_id}')" title="${who} cancelled or refunded them. It asks if you have seen the money first; then Sarah gets one button: note the sheet and close it.">The other ${fmt(owe)} ${owe===1?'was':'were'} cancelled or refunded</button>`);
    B.push(`<button class="csAct plain" style="border-color:rgba(251,191,36,.5);color:#fcd34d;" onclick="openQtyFixAnswered('${_id}')" title="The Purchase Sheet says ${fmt(exp)} but only ${fmt(got)} were actually ordered — a sheet correction, not a cancellation. The popup opens filled in with ${fmt(got)}; Enter saves it and Sarah gets the Purchase Sheet job.">Only ${fmt(got)} ${got===1?'was':'were'} ordered &mdash; the sheet is wrong</button>`);
  }else{
    B.push(`<button class="csAct warn" onclick="jkMoneyAsk('${_id}')" title="${who} cancelled or refunded the order. It asks if you have seen the money first; then Sarah gets one button: note the sheet and close it.">The order was cancelled or refunded</button>`);
    B.push(amz
      ?`<button class="csAct plain" style="border-color:rgba(248,113,113,.5);color:#fca5a5;" onclick="amzClaimMine('${_id}')" title="Amazon say it was never delivered — it stays with you for the refund. Sarah sees the status, nothing lands on her list.">Never arrived &mdash; I&rsquo;ll claim it with Amazon</button>`
      :`<button class="csAct plain" style="border-color:rgba(248,113,113,.5);color:#fca5a5;" onclick="jackAnswered('${_id}','NOT arrived — cancelled or nothing coming. Chase or claim.')" title="Nothing is coming — it goes back to Sarah with your answer and she closes it off">Never arrived &mdash; nothing is coming</button>`);
  }
  B.push(`<button class="csAct go" onclick="jackAmzDate('${_id}',this)" title="${who} gave a date — the row parks on the Prep Sheet with the date on it, off your list and Sarah's, and comes straight back if the date slips.">${got>0?`The other ${fmt(owe)} ${owe===1?'is':'are'} still coming`:'Still coming'}&hellip;</button>`);
  /* b683 (Jack, 16 Nov — the Lindt: 50 ordered, 12 booked in, "23 still on the way — the others were all delivered"):
     part still coming AND the rest delivered. The row waits for the part coming (jackPartComing, js/admin-queue.js);
     the moment that many are booked in, the rest come back to him as "check every order" (_pcTick, js/prep.js). */
  if(amz&&!_dup&&r.asin&&owe>=2)B.push(`<button class="csAct go" onclick="jackPartComing('${_id}',this)" title="Amazon show some of the ${fmt(owe)} still on the way and the rest delivered. Say how many are coming and Amazon’s date: the row waits for them, off everyone’s list. The moment they are booked in, the rest come back to you as check every order. If the date passes first, Sarah chases.">Some still coming, the rest delivered&hellip;</button>`);
  /* Jack, 10 Sep, on the BioEars: "there's been a mistake with the original
     order quantity — we only ordered 9, not 10. None of the buttons relate to
     this. We need to distinguish a PHYSICAL stock discrepancy from a SYSTEM
     quantity error." The correction already existed and does the whole job —
     it was reachable from one button buried inside the row's own popup. */
  B.push(`<button class="csAct plain" style="border-color:rgba(96,165,250,.5);color:#93c5fd;" onclick="openQtyFix('${_id}')" title="Nothing is missing — the Purchase Sheet quantity itself is wrong. Correct it here and the shortfall, the red flag and any claim raised off the back of it recalculate from the real number.">The sheet quantity is wrong&hellip;</button>`);
  /* Jack, 10 Sep, on the Wella: "can we just remove it from everyone's sheets
     as we are taking the loss on this now anyway". Nothing on this card said
     that — the only write-off sat behind Becki's Not-here → Sorted with Amazon. */
  if(owe>0)B.push(`<button class="csAct plain" style="border-color:rgba(248,113,113,.55);color:#fca5a5;" onclick="jackWriteOff('${_id}')" title="Nothing more is coming and nothing will be claimed — the ${fmt(owe)} ${owe===1?'unit is':'units are'} taken as a loss. The row closes for you, Sarah and Becki, and the loss stays on the row's story and in the Audit Log.">Write ${got>0?'the other '+fmt(owe):'all '+fmt(owe)} off &mdash; taking the loss</button>`);
  B.push(asinChkTile(r,'jack'));
    B.push(`<button class="csAct plain" onclick="jackAnswerAsk('${_id}')">Answer with a note</button>`);
  return B.join('\n        ');
}
/* All arrived, some never sent (see the BioEars note above): a warehouse
   question. Nothing about the order is wrong, so none of the delivery answers
   apply. */
/* Jack, 22 Oct: "add a written off thing on Jack's page". Every loss in one list —
   Prep Sheet rows, Amazon refunds that never came, supplier refusals, the old
   backlog tidy-up, claims, PLUB shortages and binned damage. Read only: each line
   opens its own record. */
function _writeOffs(){
  const out=[],q=s=>String(s).replace(/'/g,"\\'");
  rows.forEach(r=>{const s=r.resolution;if(!s)return;
    const mo=s.moneyOff;
    if(!mo&&s.what!=='written-off'&&s.what!=='refused-loss')return;
    const units=parseInt(s.refundUnits)||Math.max(0,(parseInt(r.exp||r.ship)||0)-(parseInt(r.rcvd)||0)-(parseInt(r.cancelledQty)||0))||parseInt(r.cancelledQty)||0;
    out.push({src:mo&&/amazon/i.test(mo.why||'')?'Amazon refund':s.what==='written-off'?'Backlog tidy-up':s.what==='refused-loss'?'Supplier refused':'Prep Sheet',
      prod:r.prod||r.sku||'',sup:r.sup||'',ref:r.oid||'',units,val:units*(parseSKU(r.sku||'').cogs||0),
      on:String((mo&&mo.at)||s.approvedAt||s.at||''),by:(mo&&mo.by)||s.approvedBy||s.by||'',
      why:mo?(mo.why||''):s.what==='written-off'?'Claim window closed with nothing received':'Supplier refused to refund',
      open:`openWork('${q(r.uuid||r.id)}')`});});
  (typeof claims!=='undefined'?claims:[]).forEach(c=>{if(c.reimbursed!=='Write-off'&&c.outcome!=='written-off')return;
    const l=(c.log||[]).slice().reverse().find(x=>/^Written off/.test(String(x.msg||''))),m=l&&/ by ([^—]+)$/.exec(String(l.msg||''));
    out.push({src:'Claim',prod:c.prod||c.sku||'',sup:c.sup||'',ref:c.oid||'',units:parseInt(c.dif)||parseInt(c.exp)||0,val:+c.claimValue||0,
      on:String(c.resolvedAt||''),by:m?m[1].trim():'',why:(c.issT?c.issT+' — ':'')+(c.reimburseNote||'written off'),
      open:`openClaimCase('${q(c.id)}')`});});
  try{if(window.LV3&&LV3.isReady&&LV3.isReady()&&LV3.woList)LV3.woList().forEach(x=>out.push(Object.assign({},x,
    {open:`goPage('lavarion');setTimeout(()=>{try{LV3.${x.kind==='comp'?'openComp':'openProduct'}('${q(x.id)}');}catch(e){}},400)`})));}catch(e){}
  return out.sort((a,b)=>String(b.on).localeCompare(String(a.on)));
}
function _woDay(on){
  const s=String(on||'');if(!s)return '—';
  const d=new Date(s.length===10?s+'T12:00:00Z':s);
  return isNaN(d)?s.slice(0,10):d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',timeZone:'Europe/London'});
}
/* Taking the loss. Same shape as the Amazon "no money coming" close so every
   list, filter and money report already understands it: approved, no-refund,
   moneyOff, the units stop being owed, status follows the stock, the row files
   itself after the usual window. Confirmed once because it cannot be undone. */
function jackWriteOff(rid){
  const r=_rowById(rid);if(!r)return;
  const owe=_owedUnits(r);if(!owe){toast('Nothing is owed on this row','er');return;}
  const val=(parseSKU(r.sku||'').cogs||0)*owe;
  showConfirm('Write it off?',
    `<b>${fmt(owe)} unit${owe===1?'':'s'} · ${fmtGBP2(val)}</b> taken as a loss.\nThe row closes for you, Sarah and Becki — nothing is chased or claimed.\nThe loss stays on the row's story and in the Audit Log.`,
    async()=>{
      const r=_rowStill(rid,owe);if(!r)return;
      const now=new Date().toISOString();
      const _snB=_snapTake(r,_SNAP_COUNT.concat(_SNAP_LABEL)),_snP=_snapPrevRes(r);   /* b713: so Undo puts the units back too */
      const ch=(r.resolution&&r.resolution.chase)||{path:'never-arrived',step:'',due:'',log:[]};
      ch.log=(ch.log||[]).concat([{at:now,by:_who(),what:`Written off — ${fmt(owe)} unit${owe===1?'':'s'} · ${fmtGBP2(val)} taken as a loss`}]);
      ch.step='';
      r.resolution=Object.assign({},r.resolution||{},{state:'approved',kind:'ops',what:'no-refund',
        approvedBy:_who(),approvedAt:now,refundUnits:owe,
        moneyOff:{by:_who(),at:now,why:'Written off — taking the loss'},chase:ch});
      r.cancelledQty=(parseInt(r.cancelledQty)||0)+owe;
      try{_statusFollowsStock(r);if(/^Late/.test(String(r.transitAction||'')))r.transitAction='';}catch(e){}
      r.resolution.closeSnap={v:1,at:now,by:_who(),before:_snB,after:_snapTake(r,_SNAP_COUNT),prev:_snP};
      const d=new Date(),dd=_ddUK(d);
      r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+`${_who()} ${dd}: written off — ${fmt(owe)} unit${owe===1?'':'s'} taken as a loss, nothing more coming`;
      r.vaNoteBy=_who();r.vaNoteAt=now;
      r._dirty=true;
      try{await _mustSave(r);}catch(e){toast('Didn\u2019t save — nothing was recorded','er');return;}
      logAudit('Written off',`${r.sku||r.asin||''} — ${fmt(owe)} unit${owe===1?'':'s'} · ${fmtGBP2(val)} taken as a loss by ${_who()}`);
      toast('Written off — closed for everyone','ok');
      renderJack();try{renderAdmin();renderPrep();}catch(e){}
    },{icon:'\u26A0\uFE0F',ok:'Write it off'});
}
/* Lavarion shortage from Jack's card — auto refunded (nothing lost) or written
   off (take the loss). Confirmed once; the data is the same as the Lavarion
   page's own buttons write. */
function jackLavSettle(key,kind){
  let g=null;try{g=(LV3.supplierIssues()||[]).find(x=>x.key===key);}catch(e){}
  if(!g){toast('Could not find that shortage — open PLUB and try again','er');return;}
  const units=(g.short||0)+(g.dmg||0),val=g.val||0;
  const wo=kind==='writeoff';
  showConfirm(wo?'Write it off?':'Auto refunded?',
    wo?`<b>${fmt(units)} unit${units===1?'':'s'} · ${fmtGBP2(val)}</b> on ${esc(g.sup)} ${esc(g.ref||'')} taken as a loss.\nIt stops counting as incoming, closes for you, Sarah and Becki, and stays in the history.`
      :`<b>${fmt(units)} unit${units===1?'':'s'}</b> on ${esc(g.sup)} ${esc(g.ref||'')} — the supplier refunded them on their own.\nNothing is lost. It closes for you, Sarah and Becki.`,
    ()=>{
      let res=null;try{res=LV3.settleIssue(key,wo?'writeoff':'auto');}catch(e){console.warn(e);}
      if(!res||!res.units){toast('Nothing to close on that order','er');return;}
      logAudit(wo?'PLUB shortage written off':'PLUB shortage auto refunded',`${g.sup} ${g.ref||''} — ${fmt(res.units)} unit${res.units===1?'':'s'}${res.value?' · '+fmtGBP2(res.value):''} by ${_who()}`);
      toast(wo?'Written off — closed for everyone':'Recorded as auto refunded — closed for everyone','ok');
      renderJack();try{renderAdmin();}catch(e){}
    },{icon:wo?'\u26A0\uFE0F':'\u2705',ok:wo?'Write it off':'Yes, auto refunded'});
}
/* Jack, 30 Sep, on the Bob's Red Mill claim (2 damaged, £7.12, 21 days with
   him): "way for us to write it off". The claim closes as a loss: Resolved,
   reimbursed = Write-off, filed. That is the same final outcome the Claims page
   already records, so every list and money figure understands it, and its Prep
   Sheet row counts as finished by itself (nothing open against it). Confirmed
   once; if the save fails nothing changes. */
function jackClaimWriteOff(id){
  const c=claims.find(x=>String(x.id)===String(id));if(!c)return;
  const units=parseInt(c.dif)||parseInt(c.exp)||0,val=+c.claimValue||0;
  showConfirm('Write it off?',
    `<b>${fmt(units)} unit${units===1?'':'s'} · ${fmtGBP2(val)}</b> taken as a loss.\nThe claim closes for you and Sarah — nothing more is chased.\nThe loss stays on the claim's story, on the Claims page as a Write-off, and in the Audit Log.`,
    async()=>{
      const c=claims.find(x=>String(x.id)===String(id));
      if(!c||c.cst==='Resolved'||(parseInt(c.dif)||parseInt(c.exp)||0)!==units){toast('This claim has changed since you opened that — nothing was done','er');renderJack();return;}
      const was=JSON.stringify(c);
      if(!c.log)c.log=[];
      c.log.push({t:getNowUK(),msg:`Written off — ${fmt(units)} unit${units===1?'':'s'} · ${fmtGBP2(val)} taken as a loss by ${_who()}`});
      c.cst='Resolved';c.resolvedAt=todayISO();c.reimbursed='Write-off';c.outcome='written-off';
      if(!c.reimburseNote)c.reimburseNote='Written off from Jack\u2019s Admin — taking the loss';
      c.sentToJack=null;c.archived=true;
      let ok=false;try{ok=await saveClaim(c);}catch(e){ok=false;}
      if(!ok){Object.keys(c).forEach(k=>delete c[k]);Object.assign(c,JSON.parse(was));
        toast('Didn\u2019t save — nothing was recorded','er');renderJack();return;}
      logAudit('Claim written off',`${c.sku||c.sup||''} — ${fmt(units)} unit${units===1?'':'s'} · ${fmtGBP2(val)} taken as a loss by ${_who()}`);
      toast('Written off — closed for everyone','ok');
      renderJack();try{paintJackBadge();renderAdmin();renderClaims();}catch(e){}
    },{icon:'\u26A0\uFE0F',ok:'Write it off'});
}
/* Jack, 10 Sep: "2 never cancelled — this automated wrong on the webapp's side".
   "Only N were ordered" is a sheet correction, not a cancellation. Whoever
   presses it — Jack on his card, Sarah on the answer he sent her — gets the
   correction popup already filled in: Enter saves, exp becomes the real
   number, nothing is marked cancelled, the sheet job lands on Sarah's list. */
function openQtyFixAnswered(rid){
  const r=_rowById(rid);if(!r)return;
  const got=parseInt(r.rcvd)||0,exp=parseInt(r.exp)||0;
  const rg=(r.resolution&&r.resolution.restGone)||null;
  const to=(rg&&rg.why==='sheet'&&rg.ordered!=null)?parseInt(rg.ordered):got;
  const by=(rg&&rg.why==='sheet')?'Jack':_who();
  openQtyFix(rid,{to,
    why:`${by} checked the account — only ${fmt(to)} ${to===1?'was':'were'} ordered`,
    banner:`${by} checked the account: only ${fmt(to)} ${to===1?'was':'were'} ordered, the sheet says ${fmt(exp)}. Nothing is missing and nothing was cancelled — this corrects the row to ${fmt(to)} and puts the Purchase Sheet on Sarah's list.`});
}
function jackRestGone(rid,btn){
  const td=btn&&(btn.closest('.jkC3')||btn.closest('td'));if(!td)return;
  const r=_rowById(rid);if(!r)return;
  const got=parseInt(r.rcvd)||0,exp=r.exp||0,owed=Math.max(0,exp-got-(parseInt(r.cancelledQty)||0));
  td.innerHTML=`<div class="jkAnsBox" data-jk-edit="1">
    <div class="jkAnsT">${fmt(got)} in &middot; ${fmt(owed)} never coming &mdash; why?</div>
    <button class="csAct warn" onclick="jkMoneyAsk('${rid}')" title="It asks if you have seen the money first.">Amazon cancelled or refunded the rest</button>
    <button class="csAct go" onclick="openQtyFixAnswered('${rid}')" title="The Purchase Sheet says ${fmt(exp)} but only ${fmt(got)} were actually ordered — a sheet correction, not a cancellation. The popup opens filled in with ${fmt(got)}.">Only ${fmt(got)} ${got===1?'was':'were'} ordered &mdash; sheet is wrong</button>
    <button class="csAct plain" onclick="renderJack()">Back</button></div>`;
}
/* b707 (Jack, 22 Dec): 7 orders, £798.52, were closed as cancelled when the emails show they were sent. Before anything goes
   to Sarah as cancelled or refunded: has the money been seen? "Not yet" keeps it with him, and says so on the card. */
let _jkMoney=null;
function jkMoneyBox(title,sub,yes,notYet){
  let el=document.getElementById('jkMoneyModal');
  if(!el){el=document.createElement('div');el.id='jkMoneyModal';el.className='overlay';el.style.zIndex='130';document.body.appendChild(el);
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&_jkMoney)jkMoneyShut();});}
  _jkMoney={yes,notYet};
  el.innerHTML=`<div class="modal jkMoneyMod" role="dialog" aria-label="Have you seen the money?">
    <div class="mh"><div class="mh-title">Have you seen the money?</div><button class="mh-close" onclick="jkMoneyShut()" aria-label="Close">✕</button></div>
    <div class="mb"><div class="jkMoneyP">${esc(title)}</div><div class="jkMoneyS">${esc(sub)}</div>
      <button class="csAct good" onclick="jkMoneyGo('seen')"><b>Yes, it’s back</b><span>goes to Sarah to close</span></button>
      <button class="csAct plain" onclick="jkMoneyGo('nocharge')"><b>I was never charged</b><span>cancelled before they took it — goes to Sarah to close</span></button>
      <button class="csAct warn" onclick="jkMoneyGo('')"><b>Not yet</b><span>stays on your list</span></button></div></div>`;
  el.style.display='flex';
}
function jkMoneyShut(){const el=document.getElementById('jkMoneyModal');if(el)el.style.display='none';_jkMoney=null;}
function jkMoneyGo(m){const a=_jkMoney;jkMoneyShut();if(!a)return;return m?a.yes(m):a.notYet();}
const _moneySaid=m=>m==='nocharge'?'Jack was never charged for it':m==='seen'?'Jack has seen the refund':'the money is back by itself';
function jkMoneyAsk(rid){
  const r=_rowById(rid);if(!r)return;const owe=_owedUnits(r),val=(parseSKU(r.sku).cogs||0)*owe;
  jkMoneyBox(r.prod||r.sku||'',`${fmt(owe)} unit${owe===1?'':'s'}${val?' · '+fmtGBP2(val):''} · order ${r.oid||'—'}${r.acct?' · '+r.acct:''}`,
    m=>{if(!_rowStill(rid,owe))return;return jackRestGoneSend(rid,'cancelled',m);},()=>jkMoneyNotYet(rid));
}
async function jkMoneyNotYet(rid,note){
  const r=_rowById(rid);if(!r||!r.resolution)return;
  const now=new Date().toISOString(),c=Object.assign({path:'never-arrived',step:'',due:''},r.resolution.chase||{});
  c.log=(c.log||[]).concat([{at:now,by:_who(),what:'Cancelled or refunded, but the money hasn’t been seen yet — stays with Jack'+(note?' — '+note:'')}]);
  r.resolution=Object.assign({},r.resolution,{moneyWait:{at:now,by:_who()},chase:c});r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn’t save — nothing was recorded','er');return;}
  try{logAudit('Cancelled — money not seen yet',`${r.sku||r.asin||''} · order ${r.oid||''}`);}catch(e){}
  toast('Stays on your list until you’ve seen the money','ok');renderJack();try{renderPrep();}catch(e){}
}
/* the order-check card: the same question once, when any order on it is ticked cancelled */
function ocSendAsk(A){
  const P=_ocPlan(A);if(!P)return;
  const cx=(P.rows||[]).filter(x=>x.cx>0),n=cx.reduce((t,x)=>t+x.cx,0);
  if(!P.ready||!n)return ocSend(A);
  const v=cx.reduce((t,x)=>t+x.cx*(parseSKU(x.r.sku).cogs||0),0);
  jkMoneyBox(cx[0].r.prod||cx[0].r.sku||'',`${fmt(n)} unit${n===1?'':'s'} ticked cancelled${v?' · '+fmtGBP2(v):''} · ${[...new Set(cx.map(x=>x.r.oid).filter(Boolean))].join(', ')}`,
    m=>ocSend(A,m),()=>toast('Nothing sent — the card stays on your list with your ticks','ok'));
}
/* why a card is here when nobody sent it, and money he is still waiting to see */
function _autoWhy(r){
  const a=typeof _autoOf==='function'?_autoOf(r):null,w=(r&&r.resolution||{}).moneyWait,L=[];
  if(a)L.push(a.kind==='late'?`<b>Came by itself:</b> ${fmt(a.days)} days since the order.`:a.kind==='shop'?'<b>Came by itself:</b> Sarah chased, the shop hasn’t sorted it.':`<b>Came by itself:</b> ${fmt(a.days)} days with Becki, no answer. She hasn’t said it isn’t there.`);
  if(w)L.push(`<b style="color:#fcd34d">Money not seen yet</b> — you looked on ${esc(_ddUK(new Date(w.at)))}.`);
  return L.length?`<div class="jkAuto">${L.join('<br>')}</div>`:'';
}
async function jkBeckiAgain(rid){
  const r=_rowById(rid);if(!r||!r.resolution||!_autoOf(r))return;
  const now=new Date().toISOString(),q=r.resolution,c=Object.assign({},q.chase||{});
  c.log=(c.log||[]).concat([{at:now,by:_who(),what:`Back to Becki for another ${TM.beckiDays} days`}]);
  const a=Object.assign({},q.amzDelivered,{at:now});delete a.done;
  r.resolution=Object.assign({},q,{state:'rejected',what:'jack-check',rejectedBy:_who(),rejectNote:'Arrived — YES, the account shows it delivered.',at:now,auto:undefined,ocClaim:undefined,amzDelivered:a,chase:c});
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn’t save — nothing was recorded','er');return;}
  try{logAudit('Back to Becki',`${r.sku||r.asin||''} — ${TM.beckiDays} more days`);}catch(e){}
  toast(`Back on Becki’s list for ${TM.beckiDays} days`,'ok');renderJack();try{renderAdmin();renderPrep();}catch(e){}
}
function jackRestGoneSend(rid,why,money){
  const r=_rowById(rid);if(!r)return;
  const got=parseInt(r.rcvd)||0,exp=r.exp||0,owed=Math.max(0,exp-got-(parseInt(r.cancelledQty)||0));
  const text=why==='sheet'
    ?`Only ${fmt(got)} were ordered — the sheet says ${fmt(exp)}. The other ${fmt(owed)} never existed; fix the sheet and close it.`
    :`Amazon cancelled or refunded the other ${fmt(owed)} — ${_moneySaid(money)}. Note the sheet and close it.`;
  return jackAnswered(rid,text,{restGone:{why,ordered:got,owed,money:money||undefined,at:new Date().toISOString()}});
}
/* Jack, 21 Dec: "a button somewhere to send to Sarah if I know it's cancelled … only Jack can press it on
   the active Prep Sheet." Same road as jackRestGoneSend on his Admin page — his answer is a finding, Sarah
   notes the sheet and closes. Nothing closes from here. Only shown to Jack, and only on a row with units
   still owed that he has not already answered. */
/* the same test the Settings danger zone uses for Jack */
function _jkIsJack(){return typeof cu!=='undefined'&&!!cu&&(cu.id==='jack'||/^jack/i.test(String(cu.name||'')));}
function jkCancBtn(r){
  if(!_jkIsJack()||!r||r.archived)return '';
  const owed=Math.max(0,(parseInt(r.exp)||0)-(parseInt(r.rcvd)||0)-(parseInt(r.cancelledQty)||0));
  if(!(owed>0))return '';
  const rs=r.resolution||{};
  if(rs.state==='rejected'&&rs.restGone)return '';
  if(rs.state==='asked'||rs.state==='proposed')return '';   /* already with him */
  return `<button class="qryAsk jkCanc" onclick="jkMenu('${r.uuid||r.id}',this,event)" title="Only you see this. Bring the row to your Admin to chase it, or tell Sarah it was cancelled.">Jack &#9662;</button>`;
}
/* the two choices — a tiny menu hung under the button */
function jkMenuShut(){const m=document.getElementById('jkRowMenu');if(m)m.remove();document.removeEventListener('mousedown',_jkMenuOut,true);document.removeEventListener('keydown',_jkMenuKey,true);}
function _jkMenuOut(e){const m=document.getElementById('jkRowMenu');if(m&&!m.contains(e.target))jkMenuShut();}
function _jkMenuKey(e){if(e.key==='Escape')jkMenuShut();}
function jkMenu(rid,btn,ev){
  if(ev)ev.stopPropagation();
  if(document.getElementById('jkRowMenu')){jkMenuShut();return;}
  if(!_jkIsJack())return;
  const m=document.createElement('div');m.id='jkRowMenu';m.className='jkRowMenu';
  m.innerHTML=`<button onclick="jkMenuShut();jkTakeFromSheet('${rid}')"><b>I’ll chase this</b><span>comes to your Admin</span></button>
    <button onclick="jkMenuShut();jkCancFromSheet('${rid}')"><b>Cancelled</b><span>asks if you’ve seen the money</span></button>`;
  document.body.appendChild(m);
  const b=btn.getBoundingClientRect(),w=m.offsetWidth,h=m.offsetHeight;
  let x=b.left+b.width/2-w/2,y=b.bottom+4;
  x=Math.max(8,Math.min(x,window.innerWidth-w-8));if(y+h>window.innerHeight-8)y=b.top-h-4;
  m.style.left=x+'px';m.style.top=y+'px';
  setTimeout(()=>{document.addEventListener('mousedown',_jkMenuOut,true);document.addEventListener('keydown',_jkMenuKey,true);},0);
}
/* "I'll chase this" — the row comes to Jack's Admin exactly as if Sarah had sent it; her page shows With Jack */
async function jkTakeFromSheet(rid){
  if(!_jkIsJack()){toast('Only Jack can take a row from the Prep Sheet','er');return;}
  const r=_rowById(rid);if(!r)return;
  const rs=r.resolution||{};
  if(rs.state==='asked'){toast('Already on your Admin');return;}
  const was=r.expectedDelivery?` (was parked till ${_dmy(r.expectedDelivery)})`:'';
  const c=rs.chase;
  if(c){c.log=(c.log||[]).concat([{at:new Date().toISOString(),by:_who(),what:'Jack took it from the Prep Sheet to chase himself'+was}]);
    if(c.step==='due-date'){c.prevStep=c.prevStep||'';c.step='to-jack';c.due='';}}
  /* a parked date keeps a row off every list — he is taking it now */
  r.expectedDelivery='';r.chaseSnoozeUntil='';
  r.resolution=Object.assign({},rs,{state:'asked',kind:'check',what:'jack-check',ask:'Jack is chasing this himself',note:'Taken from the Prep Sheet'+was,chase:c||undefined,by:_who(),at:new Date().toISOString()});
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn’t save — the row is as it was','er');try{renderPrep();}catch(e){}return;}
  try{logAudit('Jack took it to chase (Prep Sheet)',`${r.sku||r.asin||''} · order ${r.oid||''}${was}`);}catch(e){}
  try{renderPrep();}catch(e){}
  toast('On your Admin — Sarah sees it as With Jack');
}
function jkCancFromSheet(rid){
  if(!_jkIsJack()){toast('Only Jack can send a cancelled order to Sarah','er');return;}
  const r=_rowById(rid);if(!r)return;
  const got=parseInt(r.rcvd)||0,exp=parseInt(r.exp)||0,owed=Math.max(0,exp-got-(parseInt(r.cancelledQty)||0));
  if(!(owed>0)){toast('Nothing is still owed on this row','er');return;}
  jkMoneyBox(r.prod||r.sku||'',`${got>0?`${fmt(got)} arrived, the other ${fmt(owed)} cancelled`:`All ${fmt(owed)} cancelled`} · order ${r.oid||'—'}`,
    async money=>{
      const r=_rowStill(rid,owed);if(!r)return;
      if(!r.resolution)r.resolution={state:'asked',kind:'check',what:'jack-check',ask:'Jack flagged it from the Prep Sheet',by:_who(),at:new Date().toISOString()};
      /* a parked date would keep it off her list until that day — he has just said it is not coming */
      if(r.resolution.chase&&r.resolution.chase.step==='due-date'){r.resolution.chase.step=r.resolution.chase.prevStep||'';r.resolution.chase.due='';}
      r.expectedDelivery='';r.chaseSnoozeUntil='';
      if(!(await jackRestGoneSend(rid,'cancelled',money))){try{renderPrep();}catch(e){}return;}
      try{logAudit('Cancelled — sent to Sarah (Prep Sheet)',`${r.sku||r.asin||''} — ${fmt(owed)} cancelled, ${fmt(got)} arrived`);}catch(e){}
      try{renderPrep();}catch(e){}
      toast('Sent to Sarah — cancelled, note the sheet and close');
    },
    /* not seen: his to watch, on his Admin */
    async()=>{if(!_rowStill(rid,owed))return;await jkTakeFromSheet(rid);const x=_rowById(rid);if(x&&x.resolution&&x.resolution.state==='asked')await jkMoneyNotYet(rid);});
}
async function jackStillComing(rid,vGiven){
  const el=document.getElementById('jkD_'+rid);const v=vGiven||(el&&el.value);
  if(!v||!saneDate(v)){toast('Pick the date the account shows','er');return;}
  const r=_rowById(rid);if(!r)return;
  const nice=new Date(v).toLocaleDateString('en-GB',{day:'2-digit',month:'short'});
  const asked=r.resolution||{};
  /* not arrived YET is not never-arrived — the date carries the state */
  r.delivered='';
  r.expectedDelivery=v;r.chaseSnoozeUntil='';
  if(r.transitAction==='Late — Needs Chasing')r.transitAction='';
  const chase=asked.chase||{path:'never-arrived',step:'',due:'',log:[]};
  if(chase.step!=='due-date')chase.prevStep=chase.step||'check-refund';
  chase.parkedAt=new Date().toISOString();
  chase.step='due-date';chase.due=v;
  chase.log=(chase.log||[]).concat([{at:new Date().toISOString(),by:_who(),
    what:'Checked the account — still coming, delivery expected '+nice}]);
  /* state 'working': hers again but parked — no sent-back banner, no queue row.
     The date on the Prep Sheet and the case log ARE the message to Sarah; the
     overdue machinery returns it to her queue by itself if the date slips. */
  r.resolution=Object.assign({},asked,{state:'working',chase});
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn\'t save — nothing was recorded. Check the connection and try again.','er');return;}
  logAudit('Jack answered a check',`${r.sku||r.asin||''} — still coming, expected ${nice}`);
  toast('✓ Parked until '+nice+' — on the Prep Sheet, back with Sarah the moment it slips');
  renderJack();try{renderAdmin();renderPrep();renderDashboard();paintJackBadge();}catch(e){}
}
/* the C920 answer: the Amazon order was N, this line is the same order typed twice (see _dupLineOf) */
/* what the Purchase Sheet's own words say happened — only plain words count, anything else suggests nothing */
function _lavSheetSuggest(sh,short){
  const txt=(sh||[]).map(x=>[x.arrived,x.notes].filter(Boolean).join(' — ')).filter(Boolean).join(' · ');
  if(!txt)return null;
  const kind=/refund/i.test(txt)?'auto':/write.?off|take the loss/i.test(txt)?'writeoff':'';
  if(!kind)return null;
  const m=txt.match(/(\d+)\s*(?:units?|pcs|items?)\b/i),num=m?parseInt(m[1]):null;
  return{kind,txt,num,match:num==null?null:num===(parseInt(short)||0)};
}
async function jackDupAnswer(rid){
  const r=_rowById(rid),d=r&&typeof _dupLineOf==='function'?_dupLineOf(r):null;
  if(!d){toast('That no longer looks like a duplicate — answer it another way','er');return;}
  await jackAnswered(rid,`Duplicate line — order ${r.oid} was ${d.got} unit${d.got===1?'':'s'}, all booked in under ${d.sku}. This line is the same order typed twice.`,
    {dupOf:{sku:d.sku,got:d.got,total:d.total}});
}
async function jackAnswered(rid,answer,extra){
  const r=_rowById(rid);if(!r||!r.resolution)return;
  const asked=r.resolution;
  /* This used to build a fresh object from four fields, throwing away
     everything else Sarah had written — her findings, her suggested fix, the
     steps she had ticked. She then got the row back with his answer and none
     of her own work on it. Spread the original and overwrite only the state. */
  r.resolution=Object.assign({},asked,{
    state:'rejected',kind:'check',what:'jack-check',
    ask:asked.ask||'',askedBy:asked.by||'',askedAt:asked.at||'',
    /* a structured answer (rest cancelled / fewer ordered) rides on the
       resolution so Sarah's page can offer the one press that follows from it;
       a plain answer clears any earlier one */
    restGone:(extra&&extra.restGone)||undefined,
    /* "it was 2 — this line is a copy" (jackDupAnswer): Sarah gets one press, Duplicate record. "It was 4"
       (notDup) puts the duplicate question away for good, so it is kept through later answers */
    dupOf:(extra&&extra.dupOf)||undefined,
    notDup:(extra&&extra.notDup)||asked.notDup||undefined,
    /* typed by him rather than pressed — a request for her, not a finding */
    jackNote:!!(extra&&extra.fromNote)||undefined,
    /* b630: what his typed answer means, ticked by him (jackAnsSend) — her card reads this before his words */
    meant:(extra&&extra.meant)||undefined,
    bookedAs:(extra&&extra.bookedAs)||undefined,   /* b667: his order check — Sarah's one tick, booked in as X */
    askPrev:undefined,rejectedBy:_who(),rejectNote:answer,at:new Date().toISOString()});
  /* A YES/NO delivery answer is also a triage FACT — write it to the row so
     Sarah's card moves straight to the next step (wrong SKU?) rather than
     making her re-enter what Jack just said. */
  if(extra&&extra.meant){if(extra.meant==='delivered')r.delivered='Yes';}   /* his tick, not his words */
  else if(/arrived — yes/i.test(answer))r.delivered='Yes';
  else if(/not arrived/i.test(answer))r.delivered='No';
  /* Jack, 8 Sep: his answer is a FINDING — Sarah decides what happens next and
     presses "Send to Becki" (amzToBecki). Nothing flags itself from his page. */
  /* His answer is a line in the case, not a separate note — and if he has just
     told her it never arrived, the chase opens itself on the next real step so
     the row lands back in her queue ready to work, not needing re-diagnosing. */
  let _back=r.resolution.chase;
  if(!_back&&r.delivered==='No')_back={path:'never-arrived',step:'check-refund',due:'',log:[]};
  if(_back){
    _back.log=(_back.log||[]).concat([{at:new Date().toISOString(),by:_who(),
      what:'Jack answered — '+answer}]);
    /* His answer moves the case on. It came to him BECAUSE she was stuck, so
       handing it back on the same step she was stuck at would just loop. */
    if(r.delivered==='No'&&(_back.step==='to-jack'||!_back.step))
      _back.step=_amazonRow(r)?'amazon-lost':'check-refund';
    else if(r.delivered==='Yes'&&_back.path==='never-arrived'){
      /* It turned up after all — so the never-arrived chase stops, but it is
         NOT deleted. A week of Sarah's chasing is exactly the history Jack
         asked for, and "no history should ever be fully deleted" does not
         stop applying because the diagnosis turned out wrong. */
      _back.path='closed-arrived';_back.step='';_back.closedWhy='Arrived after all';
    }
    if(_back)_back.due='';
    r.resolution.chase=_back||undefined;
  }
  r._dirty=true;
  let _saved=true;
  try{
    await _mustSave(r);   /* b701: and the row goes back, so an answer that never saved can't ride out with the next press */
    logAudit('Jack answered a check',`${r.sku||r.asin||''} — ${answer}`);
    fireWebhook(`${_who()} answered "${r.prod||r.sku||''}": ${answer}`,
      {event:'jack_answered',sku:r.sku||'',by:_who()});
    if(!(_jkHold>0))toast('✓ Sent back with your answer');   /* b678: inside a bigger press, that press says what happened */
  }catch(e){_saved=false;toast('Didn\'t save — check the connection','er');}
  renderJack();try{renderAdmin();renderDashboard();paintJackBadge();}catch(e){}
  return _saved;
}
function sarahTodo(){
  const open=VA_ACTIONS.filter(a=>!a.done);
  const sentBack=rows.filter(r=>!r.archived&&r.resolution&&r.resolution.state==='rejected');
  const chase=_adminItems().length;
  const chk=checkInState();
  return{open,sentBack,chase,late:chk.late,n:open.length+sentBack.length};
}


// ── TRIAGE + DUE DATES (the controls that replaced "Chased") ──────────────────
/* "Sent on wrong SKU" happens constantly — usually because another order was
   cancelled and the stock went out under a different listing. Recording it on
   the row means the answer is there next time instead of being re-worked out. */
async function setTriage(rid,field,val){
  markSeen(rid);
  const r=_rowById(rid);if(!r)return;
  /* b670: "wrong SKU — yes" is checked against SellerFuse before it is believed (sfWrongSkuDoubt) */
  let _wsOverride=false;
  if(field==='wrongSku'&&val==='Yes'&&r.wrongSku!=='Yes'){
    const d=(typeof sfWrongSkuDoubt==='function')?sfWrongSkuDoubt(r):null;
    if(d&&d.spare===0){
      const n=Math.max(0,(parseInt(r.exp)||0)-(parseInt(r.cancelledQty)||0));
      if(!(typeof canOverrideStock==='function'&&canOverrideStock())){
        try{renderAdmin();}catch(e){}
        askJackAsk(rid,'free',`Marked “wrong SKU”, but SellerFuse shows this product’s other SKUs only sent what their own orders had — nothing extra went out, so these can’t have gone out under another SKU. If it never came, cancel this and answer Arrived: No.`);
        return;}
      if(!confirm(`SellerFuse (${typeof sfWhen==='function'?sfWhen():'last check'}): this product's other ${d.judged===1?'SKU':d.judged+' SKUs'} only sent what ${d.judged===1?'its':'their'} own orders had — nothing extra went out under ${d.judged===1?'it':'any of them'} since this order.\n\n`
        +`So ${n===1?'this one':'these '+n} can't have gone out under another SKU. Check it really arrived — on an Amazon order, Amazon may have refunded it.\n\nMark it "wrong SKU" anyway?`)){
        try{renderAdmin();}catch(e){}return;}
      _wsOverride=true;
    }
  }
  r[field]=val;r._dirty=true;
  if(_wsOverride){const _n=new Date();
    r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+`${_who()} ${_ddUK(_n)}: marked wrong SKU although SellerFuse showed nothing extra under this product's other SKUs`;
    r.vaNoteBy=_who();r.vaNoteAt=_n.toISOString();}
  /* Answering "no" IS the diagnosis — the case opens itself on the next step
     so she is never left holding a verdict with nowhere to take it. Clearing
     the answer closes an untouched case again; one that has been worked on is
     never thrown away. */
  if(field==='delivered'){
    if(val==='No'&&!_caseOf(r))_caseSet(r,{path:'never-arrived',
      /* Amazon never routes through the auto-refund check — she has no account
         to look in, so the first step is Jack's, not one she cannot do. */
      step:_amazonRow(r)?'to-jack':'check-refund',
      log:[{at:new Date().toISOString(),by:_who(),what:'Never arrived — confirmed on the row'}]});
    else if(!val){
      /* Clearing the answer throws away an untouched case — but ONLY one that
         is genuinely untouched and genuinely hers. Once _caseOf also matched
         rows Jack had answered, this one line was deleting his reply, his
         note and the whole handover on a single dropdown change, with no
         confirm and no undo. Never touch anything he has been near. */
      const res=r.resolution,c=_caseOf(r);
      if(c&&res&&res.state==='working'&&!res.rejectNote&&!res.askedBy&&(c.log||[]).length<=1)
        r.resolution=null;
    }
  }
  try{await _mustSave(r);}catch(e){toast('Didn\'t save — nothing was recorded. Check the connection and try again.','er');return;}
  logAudit(field==='wrongSku'?'Wrong-SKU flag':'Arrived flag',`${r.sku||r.asin||''} — ${val||'cleared'}`);
  renderAdmin();
  /* Jack, 16 Aug: "why is a pop-up immediately appearing? … nothing else needs
     to pop up yet." Answering a triage question changes the row and NOTHING
     opens. The popup waits for Sorted, where it arrives pre-filled. */
}

/* b706 (Jack, 22 Dec: "unsure — put them on my admin sheet"): claims closed with nobody saying whether the money came
   back. They only showed on the old claims page. Same list and same total as the Dashboard's "£ still owed". */
function oldRefundsHtml(){
  if(!(typeof _isJack==='function'&&_isJack()))return '';
  const L=claims.filter(claimOwed).sort((a,b)=>(b.claimValue||0)-(a.claimValue||0));
  if(!L.length)return '';
  const line=c=>{const id=esc(String(c.id)),r=rows.find(x=>c.prepRowId&&(x.uuid===c.prepRowId||String(x.id)===String(c.prepRowId)));
    const n=parseInt(c.dif)||0,lg=(c.log||[]).filter(l=>l&&l.msg&&!/^Status changed/i.test(l.msg)).slice(-1)[0];
    const said=[c.notes,c.vaNote,c.jackNote,lg&&lg.msg,r&&r.vaNote].map(x=>String(x||'').trim()).filter((x,i,a)=>x&&a.indexOf(x)===i).slice(0,2);
    const amz=_amazonRow(c);
    return _sfLine('PAID BACK?','#60a5fa',`${n?fmt(n)+' × ':''}${esc(String(c.prod||c.sku||'Claim').slice(0,70))}`,
      `${esc(c.sup||'')}${c.oid?' order <b>'+esc(c.oid)+'</b>':''}${r&&r.acct?' · '+esc(r.acct):''} · ${esc(String(c.issT||'issue').toLowerCase())}${c.date?' · raised '+esc(/^\d{4}-/.test(c.date)?_dmy(c.date):c.date):''}${said.length?' · “'+said.map(esc).join('” · “')+'”':''}`,
      fmtGBP2(c.claimValue||0),
      `<button class="csAct good" onclick="oldRefundDo('${id}','paid')" title="The money came back — it counts as reimbursed">Money’s back</button>
       <button class="csAct plain" onclick="oldRefundDo('${id}','none')" title="A typing slip, it turned up, or it was cancelled before you paid">Nothing owed</button>
       ${amz?'':`<button class="csAct plain" onclick="oldRefundDo('${id}','sarah')" title="Goes back on Sarah’s page as a claim to chase">Ask Sarah to chase</button>`}
       <button class="csAct plain" onclick="oldRefundDo('${id}','loss')" title="You are not getting it back">Write it off</button>`);};
  return `<div class="vaSec sfSec orSec" style="border-left:4px solid #60a5fa">${_sfHead('Old refunds — did the money come back? · '+fmt(L.length),'#93c5fd',
    `Closed, but nobody ticked that you were paid · <b>${fmtGBP2(L.reduce((t,c)=>t+(c.claimValue||0),0))}</b>`)}${L.map(line).join('')}</div>`;
}
const _orBusy=new Set();
async function oldRefundDo(id,how){
  if(!_isJack()){toast('Jack only','er');return;}
  const c=claims.find(x=>String(x.id)===String(id));if(!c||!claimOwed(c)||_orBusy.has(String(id)))return;
  _orBusy.add(String(id));
  try{
    const keys=['log','reimbursed','archived','cst','resolvedAt','owner','nextAction'],was=JSON.stringify(keys.map(k=>c[k]===undefined?null:c[k]));
    const say=m=>{c.log=(c.log||[]).concat({t:getNowUK(),msg:m});};
    if(!(await _claimDo(c,()=>{
      if(how==='paid'){c.reimbursed='Yes';c.archived=true;say('Paid back — ticked by '+_who());}
      else if(how==='loss'){c.reimbursed='Write-off';c.archived=true;say('Written off — '+_who());}
      else if(how==='sarah'){c.cst='Chasing';c.owner='VA';c.archived=false;c.resolvedAt='';c.nextAction='Did the refund come? Chase it if not';say('Jack isn’t sure this was ever refunded — check, and chase it if not');}
      else{c.archived=true;say('Nothing owed — sorted outside the app ('+_who()+')');}})))return;
    try{logAudit('Old refund',`${c.sku||c.sup||''} — ${{paid:'money back',loss:'written off',sarah:'back to Sarah to chase',none:'nothing owed'}[how]}`);}catch(e){}
    const redraw=()=>{renderJack();try{renderAdmin();renderClaims();}catch(e){}};
    redraw();
    toastUndo({paid:'Marked as paid back',loss:'Written off',sarah:'Back on Sarah’s page to chase',none:'Cleared — nothing owed'}[how],async()=>{
      const w=JSON.parse(was);if(await _claimDo(c,()=>keys.forEach((k,i)=>{c[k]=w[i]===null?(k==='log'?[]:k==='archived'?false:''):w[i];})))toast('Put back','ok');
      redraw();});
  }finally{_orBusy.delete(String(id));}
}
