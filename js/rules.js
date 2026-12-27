/* BDL PrepHub — js/rules.js — THE ONE DOOR.
   Jack, 10 Sep 2026: "when somebody performs an action I need to know the correct
   thing actually happens — not random behaviour depending on which page or person".
   Rows used to be changed in ~125 places and the agreed rules were bolted onto a
   few of them. Now every persisted change passes rowRules() inside saveRow(), so a
   rule agreed once holds on every button, for every login, on every page.
   Loaded right after core.js. Classic script: shared global scope. */

/* The rules that hold whenever a row is saved. Returns what changed (for the audit). */
function rowRules(r,ctx){
  const notes=[];
  if(!r||r.__noRules)return notes;
  const exp=parseInt(r.exp)||0;
  /* R1 · booking in clears the Amazon-says-delivered flag (was only on the Received cell) */
  try{if(typeof _amzFoundBySave==='function'&&_amzFoundBySave(r))notes.push('Amazon-says-delivered cleared — all booked in');}catch(e){}
  /* R5 · the part-arrival clock needs to know WHEN the first units were counted.
     Only the Received cell stamped it; the count-in box and the status dropdown
     did not, so a part-arrived row could sit with no clock at all (L'Oréal PS_12,
     15 Sep). A row with units in and no stamp gets one now — better late than never. */
  if((parseInt(r.rcvd)||0)>0&&!r.rcvdAt){r.rcvdAt=new Date().toISOString();}
  /* R4 · received can never be below what has gone out on a shipment —
     units on a shipment IS saying they were here (matches the Received cell) */
  try{
    const out=(typeof _sentOut==='function')?_sentOut(r):(parseInt(r.ship)||0);
    if(out>0&&(parseInt(r.rcvd)||0)<out){notes.push(`received raised ${parseInt(r.rcvd)||0} → ${out} to match what shipped`);r.rcvd=out;}
  }catch(e){}
  /* R7 · shipped = what its shipments hold (29 Oct, FBA15MSC66QL: 12 rows read 0 against 120 units). Rows with
     no shipment record keep their number. */
  try{
    const segs=Array.isArray(r.shipSegments)?r.shipSegments.filter(s=>s&&s.shipId&&(parseInt(s.units)||0)>0):[];
    if(segs.length){const t=segs.reduce((a,s)=>a+(parseInt(s.units)||0),0),was=parseInt(r.ship)||0;
      if(t!==was){r.ship=t;notes.push(`shipped ${was} → ${t} to match its shipments`);}}
  }catch(e){}
  /* R6 · the row's story is closed → a stale issue flag goes with it (Jack,
     21 Sep: the GoPro still showed "Missing · 1" after the refund landed).
     Outside the nothing-owed gate — a closed row keeps no flag either way. */
  if(r.issueType&&r.issueType!=='—'&&r.resolution&&r.resolution.state==='approved'&&!_openClaims(r).length){
    notes.push(`issue flag "${r.issueType}" cleared — the row is closed (${r.resolution.what||''})`);
    r.issueType='';r.issueQty=0;
  }
  if(exp>0&&!r.archived&&_owedUnits(r)===0){
    /* R2 · nothing owed → status follows the stock (Jack, 10 Sep, decision B).
       Never backwards, never touches Issue/Returned, never archives — archiving
       stays a close-off decision. */
    const got=parseInt(r.rcvd)||0,ship=parseInt(r.ship)||0;
    const left=(typeof remainingToShip==='function')?remainingToShip(r):Math.max(0,got-ship);
    if(ship>0&&left===0&&r.status!=='Sent to Amazon'){
      r.status='Sent to Amazon';r.sent='Yes';
      if(!r.sentDate)r.sentDate=((r.shipSegments||[]).slice(-1)[0]||{}).date||new Date().toISOString().slice(0,10);
      notes.push('status → Sent to Amazon (everything it holds has shipped)');
    }else if(got>0&&left>0&&['In-Transit',''].includes(r.status||'')){
      r.status='In Warehouse';notes.push(`status → In Warehouse (${fmt(left)} on the shelf, nothing owed)`);
    }
    /* R3 · nothing owed → a stale Late label goes */
    if(/^(Late|Urgent)/.test(String(r.transitAction||''))){r.transitAction='';notes.push('Late label cleared — nothing owed');}
  }
  return notes;
}

/* The door for new code: change a row, run the rules, save, audit — in one call.
   applyRow(r,{rcvd:10},{why:'Counted in',by:'Becki'}) */
async function applyRow(r,patch,ctx){
  ctx=ctx||{};
  if(patch&&typeof patch==='object')Object.assign(r,patch);
  else if(typeof patch==='function')patch(r);
  r._dirty=true;
  if(ctx.why){try{logAudit(ctx.why,`${r.sku||r.asin||''}${ctx.detail?' — '+ctx.detail:''}`);}catch(e){}}
  return saveRow(r);   /* saveRow runs rowRules and audits what they changed */
}

/* ONE ANSWER to "is this row finished, and whose is it?" — every list reads this.
   Jack, 10 Sep: the Corsair was hidden by one rule (an open gated claim owned by
   Jack) and brought back by another (Recovery closes the claim). Four pages had
   four definitions. This is the definition; the checks' audit flags any page
   that disagrees with it. Returns {owner:'jack'|'sarah'|'becki'|'none', finished, why}. */
/* The 48-hour part-arrival clock (Jack, 6 Sep: "9 of 10 arrive — if the other
   one hasn't within 48 hours it gets flagged"), in one place. Working hours;
   S&S the same. When the count time is unknown the last shipment date stands in. */
function _partOverdue(r){
  if(!r||r.archived)return false;
  const got=parseInt(r.rcvd)||0,owed=_owedUnits(r);
  if(got<=0||owed<=0)return false;
  if(typeof _ukQuery==='function'&&_ukQuery(r))return false;   /* a live question to the warehouse outranks it */
  const since=r.rcvdAt||(r.sentDate?String(r.sentDate).slice(0,10)+'T12:00:00Z':'');
  if(!since)return false;
  const ms=(typeof _workMsSince==='function')?_workMsSince(since):(Date.now()-new Date(since).getTime());
  return ms>=(TM.partDays||2)*24*3600e3;
}
/* Jack, 11 Sep, Cadbury: 70 in, 23 shipped on 27 Aug, 47 'on the shelf' two
   weeks later (the note says they went out under the old SKU). Parts of one
   order ship within 2–3 days of each other; a remainder that never follows is
   a question for the warehouse: still here, or sent under another SKU? */
function _partShipStale(r){
  if(!r||r.archived)return false;
  const exp=parseInt(r.exp)||0,ship=parseInt(r.ship)||0;
  if(exp<=0||ship<=0||_owedUnits(r)>0)return false;
  const left=(typeof remainingToShip==='function')?remainingToShip(r):Math.max(0,(parseInt(r.rcvd)||0)-ship);
  if(left<=0)return false;
  const last=(r.shipSegments||[]).map(s=>s.date).filter(Boolean).sort().pop()||r.sentDate||'';
  if(!last)return false;
  const ms=(typeof _workMsSince==='function')?_workMsSince(String(last).slice(0,10)+'T12:00:00Z'):(Date.now()-new Date(last).getTime());
  return ms>=(TM.partDays||2)*24*3600e3;
}
/* 22 Oct 2026, the X56: Sarah pressed Send to Jack 12 times between 13 and 22 Oct
   and every press bounced straight back (fixed in v54.3) — 24 lines of the same
   two. Read as one line. Display only: the saved log is never changed. */
function _squashBounces(log){
  const L=log||[],out=[];
  const pair=j=>{const a=L[j],b=L[j+1];return !!(a&&b&&/^Sent to Jack/.test(String(a.what||''))&&String(b.by||'')==='PrepHub'
    &&/back with Sarah/.test(String(b.what||''))&&Math.abs(new Date(b.at)-new Date(a.at))<10000);};
  const dm=t=>{try{return new Date(t).toLocaleDateString('en-GB',{day:'2-digit',month:'short',timeZone:'Europe/London'});}catch(e){return '';}};
  for(let i=0;i<L.length;i++){
    if(pair(i)){let j=i,n=0;while(pair(j)){n++;j+=2;}
      if(n>=2){out.push({at:L[j-1].at,by:'PrepHub',what:`Sent to Jack ${n} times (${dm(L[i].at)} – ${dm(L[j-2].at)}) — each one bounced straight back to Sarah. That was a bug, fixed in v54.3.`});i=j-1;continue;}}
    out.push(L[i]);
  }
  return out;
}
/* Jack, 15 Sep, Gtech: "10 of 10 booked in — what happened to the other 0?"
   A question about missing stock that the stock has since answered. Same rule
   as the Becki flag: booking in clears it, nothing to press. Files the question
   with a line on the row; never touches a proposed closure or an open claim. */
function _stockAnsweredCheck(r){
  const res=r&&r.resolution;if(!r||r.archived||!res)return false;
  if(!['asked','rejected'].includes(res.state)||res.what!=='jack-check')return false;
  const exp=parseInt(r.exp)||0;if(exp<=0||_owedUnits(r)>0)return false;
  if(typeof _partShipStale==='function'&&_partShipStale(r))return false;
  if(typeof _isAmzDel==='function'&&_isAmzDel(r))return false;   /* Becki is still checking */
  const now=new Date().toISOString();
  const ch=res.chase||{path:'never-arrived',step:'',due:'',log:[]};
  ch.log=(ch.log||[]).concat([{at:now,by:'PrepHub',what:`All ${fmt(exp)} booked in — the stock answered the question, nothing left to ask`}]);
  ch.step='';
  r.resolution=Object.assign({},res,{state:'approved',kind:'ops',what:'stock-answered',approvedBy:'PrepHub',approvedAt:now,chase:ch});
  r._dirty=true;
  try{logAudit('Question closed by the stock',`${r.sku||r.asin||''} — all ${fmt(exp)} booked in; the check sent ${res.by?'by '+res.by:''} is filed`);}catch(e){}
  return true;
}
/* Jack, 15 Sep, Corsair: the gated claim went to Recovery Stock on 7 Sep and the
   row stayed on the Prep Sheet (the Recovery fix on 10 Sep only covered new
   ones). Derived from the claim's own log — nothing new stored. */
function _recoveryClaim(r){
  if(!r)return null;
  return (typeof claims!=='undefined'?claims:[]).find(c=>c&&!c.archived&&String(c.prepRowId)===String(r.uuid||r.id)&&/gated|ebay/i.test(c.issT||'')&&c.cst==='Resolved'&&(c.log||[]).some(l=>/^Sent to Recovery Stock/.test(String(l.msg||''))))||null;
}
function _recoveryFiled(r){
  if(!r||r.archived)return false;
  const c=_recoveryClaim(r);if(!c)return false;
  const isEbay=/ebay/i.test(c.issT||'');
  /* eBay units are already held out of "to send", so what decides it is the
     shelf: everything still here went to eBay */
  const left=isEbay?Math.max(0,(parseInt(r.rcvd)||0)-(parseInt(r.ship)||0))
    :(typeof remainingToShip==='function')?remainingToShip(r):Math.max(0,(parseInt(r.rcvd)||0)-(parseInt(r.ship)||0));
  if(left<=0)return false;
  /* 13 Oct 2026: sending PART of a row to Recovery still closed the claim, and
     this then filed the whole row — the units still on the shelf vanished off
     the Prep Sheet. Only file when Recovery took what was left. */
  const _sentRec=(c.log||[]).filter(l=>/^Sent to Recovery Stock/.test(String(l.msg||''))).reduce((t,l)=>{const m=/^Sent to Recovery Stock\D*?(\d+)/.exec(String(l.msg||''));return t+(m?parseInt(m[1]):0);},0);
  if(_sentRec&&_sentRec<left)return false;
  const when=((c.log||[]).find(l=>/^Sent to Recovery Stock/.test(String(l.msg||'')))||{}).t||'';
  /* the note and the audit line are written ONCE — refiling a row that came
     back (the Oct 2026 ping-pong) must not grow its notes forever */
  const line=`→ Recovery Stock (${isEbay?'eBay stock':'gated'}${when?', '+when:''}) — filed`;
  const first=!String(r.notes||'').includes(line);
  if(first)r.notes=((r.notes||'').trim()?(r.notes.trim()+'\n'):'')+`${_ddUK()}: ${fmt(left)} ${line}`;
  r.archived=true;r._dirty=true;
  if(first)try{logAudit('Filed — units are in Recovery Stock',`${r.sku||r.asin||''} — ${fmt(left)} unit${left===1?'':'s'} · ${isEbay?'eBay stock':'gated claim closed'} ${when}`);}catch(e){}
  return true;
}
/* one short label for the Prep Sheet's Issues column — what the row is waiting on */
function _rowStateTag(r){
  const c=_recoveryClaim(r);if(c)return /ebay/i.test(c.issT||'')
    ?{t:'eBay → Recovery Stock',col:'#c084fc',tip:'Units set aside to sell on eBay are on Recovery Stock'}
    :{t:'Gated → Recovery Stock',col:'#c084fc',tip:'The gated units went to Recovery Stock — this row is filed'};
  const o=_rowOwner(r);
  if(o.finished)return null;
  if(o.owner==='jack')return{t:'With Jack',col:'#60a5fa',tip:o.why};
  if(o.owner==='becki')return null;   /* the Becki flag already says it */
  if(o.owner==='sarah'){const late=(typeof _prepRowLate==='function')&&_prepRowLate(r);
    return{t:(/^flagged/.test(o.why)?'Flagged — Sarah'
      :/Jack answered/.test(o.why)?'Jack answered — Sarah closes':/part shipped/.test(o.why)?'Part shipped — Sarah':/part arrived/.test(o.why)?'Part arrived — Sarah':/slipped/.test(o.why)?'Date slipped — Sarah':/claim/.test(o.why)?'Claim — Sarah':late?'Late — Sarah chasing':'With Sarah'),col:late?'#f87171':'#fbbf24',tip:o.why};}
  /* Jack, 22 Oct: "whose page is it on" — parked is nobody's until the date, then Sarah's */
  if(/parked/.test(o.why))return{t:'Parked till '+(r.expectedDelivery?_dmy(r.expectedDelivery):'its date')+' → Sarah',col:'#94a3b8',tip:o.why+' — then it is back on Sarah\'s list'};
  if(/snoozed/.test(o.why))return{t:'Snoozed',col:'#94a3b8',tip:o.why};
  return null;
}
/* Jack, 21 Sep, Logitech: a red "Not Arrived · 2" flag sat on a live row with
   its claim already resolved — so nobody had it and nothing happened. A flag IS
   a report: while the row is live it is Sarah's; when the row's story closes the
   flag goes (R6 below), the way a stale Late label does. */
function _openClaims(r){
  if(!r)return [];
  return (typeof claims!=='undefined'?claims:[]).filter(c=>c&&!c.archived&&c.cst!=='Resolved'&&c.cst!=='Closed'&&String(c.prepRowId)===String(r.uuid||r.id));
}
function _liveFlag(r){
  if(!r||r.archived)return '';
  const t=String(r.issueType||'').trim();
  if(!t||t==='—'||t==='None')return '';
  if(_openClaims(r).length)return '';            /* the claim is the job, not the flag */
  const res=r.resolution;
  if(res&&res.state==='approved')return '';      /* the row's story is closed — R6 clears it */
  return t;
}
/* Jack, 21 Sep, Logitech: HE raised the Not-Arrived claim and closed it "Refund
   received" the same minute — the money was back and the row still sat at 0 of 2
   In-Transit with a red flag on it. Closing the CLAIM never settled the ROW.
   Units that were claimed as never-arrived and paid for are not coming: they come
   off the row the same way a cancelled unit does, and the row files itself. */
/* b702: money somebody still owes. "Resolved, not marked paid" used to be the whole test, so gated and eBay stock (nobody
   owes for those) and refunds already recorded as received were in the total — £1,677 on 22 Dec, about £476 really owed. */
/* b705: the money came back — ticked Yes, or closed with "Refund received / confirmed". Only the tick used to count */
function claimPaid(c){
  if(!c||(c.cst||'')!=='Resolved'||!['No','Yes'].includes(c.reimbursed||'No'))return false;
  return c.reimbursed==='Yes'||c.outcome==='refunded'||(c.log||[]).some(l=>/^Refund (received|confirmed)/i.test(String((l&&l.msg)||'')));
}
function claimOwed(c){
  if(!c||(c.cst||'')!=='Resolved'||(c.reimbursed||'No')!=='No')return false;
  if(/gated|ebay/i.test(c.issT||'')||/ebay/i.test(c.gatedDecision||'')||/ebay|recovery|refunded/i.test(c.outcome||''))return false;
  const l=(c.log||[]).slice(-1)[0];
  return !/refund (received|confirmed)|sorted outside the app/i.test(String((l&&l.msg)||''));
}
/* b701: the claim is only marked settled once the row has saved. Two redraws before that took the units off twice */
const _clSettling=new Set();
function _refundedClaims(r){
  if(!r)return [];
  return (typeof claims!=='undefined'?claims:[]).filter(c=>c&&!c.settledOnRow&&!_clSettling.has(String(c.uuid||c.id))&&String(c.prepRowId)===String(r.uuid||r.id)
    &&c.cst==='Resolved'&&/not arrived|missing/i.test(String(c.issT||''))
    &&(c.outcome==='refunded'||(c.log||[]).some(l=>/^Refund (received|confirmed)/i.test(String(l.msg||'')))));
}
let _settleAfterSave=[];
function _claimSettledRow(r){
  if(!r||r.archived)return false;
  const owed=_owedUnits(r);if(owed<=0)return false;
  const cs=_refundedClaims(r);if(!cs.length)return false;
  let took=0;
  cs.forEach(c=>{
    const want=Math.min(Math.max(0,owed-took),parseInt(c.dif)||parseInt(c.exp)||owed);
    if(want>0){r.cancelledQty=(parseInt(r.cancelledQty)||0)+want;took+=want;}
    /* 13 Oct 2026: the claim is marked settled only once the ROW is saved — a
       reload in between used to leave a "settled" claim and a row still owing */
    _settleAfterSave.push(c);
  });
  if(!took){_settleAfterSave.splice(0);return false;}
  const now=new Date().toISOString();
  const ch=(r.resolution&&r.resolution.chase)||{path:'never-arrived',step:'',due:'',log:[]};
  ch.log=(ch.log||[]).concat([{at:now,by:'PrepHub',what:`${fmt(took)} unit${took===1?'':'s'} refunded on the claim — not coming, taken off the row`}]);
  ch.step='';
  r.resolution=Object.assign({},r.resolution||{},{state:'approved',kind:'ops',what:'refund-done',
    approvedBy:'PrepHub',approvedAt:now,refundRaised:{by:(cs[0].raisedBy||'Jack'),at:cs[0].raisedAt||now},
    refundUnits:took,moneyIn:{by:'claim',at:cs[0].resolvedAt||now},chase:ch});
  r.issueType='';r.issueQty=0;
  try{_statusFollowsStock(r);if(/^(Late|Urgent)/.test(String(r.transitAction||'')))r.transitAction='';}catch(e){}
  r.notes=((r.notes||'').trim()?(r.notes.trim()+'\n'):'')+`${_ddUK()}: ${fmt(took)} refunded on the claim — off the row`;
  r._dirty=true;
  try{logAudit('Row settled by its claim',`${r.sku||r.asin||''} — ${fmt(took)} unit${took===1?'':'s'} refunded (claim closed ${cs[0].resolvedAt||''})`);}catch(e){}
  const _cs=_settleAfterSave.splice(0);
  const _ks=_cs.map(c=>String(c.uuid||c.id));_ks.forEach(k=>_clSettling.add(k));
  _saveOk(r).then(ok=>{
    if(!ok){setTimeout(()=>_ks.forEach(k=>_clSettling.delete(k)),60000);return;}   /* the row is back as it was — tried again in a minute */
    _ks.forEach(k=>{const c=claims.find(x=>String(x.uuid||x.id)===k);if(c){c.settledOnRow=new Date().toISOString();saveClaim(c);}});
  }).catch(()=>{});
  return true;
}
/* "Asked" with a due-date chase means a date was promised and the row waits on
   it; once the date passes it is Sarah's chase. But a question sent to Jack
   AFTER the date had already passed is not that promise — it is someone asking
   him something new. Logitech X56, 13 Oct: Sarah pressed "Send to Jack — has
   Amazon delivered it?" on a row whose 1 Oct date had slipped; the old promise
   was still on the row, so her list put it straight back ("back with Sarah to
   chase") and Jack's list never showed it. */
function _askIsSlippedDate(r){
  const res=r&&r.resolution;
  if(!res||res.state!=='asked'||!res.chase||res.chase.step!=='due-date'||!r.expectedDelivery)return false;
  const asked=new Date(res.at||0);
  if(isNaN(asked.getTime()))return true;
  return !(ukDayISO(asked)>String(r.expectedDelivery).slice(0,10));     /* asked after the promised UK day → a new question */
}
/* b707 (Jack, 22 Dec): stop orders getting stuck. Three hand-overs, each only a question landing on HIS list — nothing
   closes, no count moves:
     late  — a late Amazon order nobody has asked him about. Sarah's only button was "Send to Jack", so it comes by itself.
     shop  — a shop Sarah has chased twice with no reply, or 7 days after she first contacted them.
     becki — an Amazon order Becki has been looking for for 7 days: he claims it.
   Stays where it is: anything Jack has answered, a warehouse question, an open claim, a flag, a promised date (running or
   slipped), a snooze, and a row SellerFuse shows already went (Sarah closes that one herself). */
const SHOP_CHASES=2;
const _daysAgo=t=>{const x=new Date(t||0).getTime();return isNaN(x)||!x?0:Math.floor((Date.now()-x)/864e5);};
function _orderAgeDays(r){
  const[dd,mm]=String((r&&r.date)||'').split('/');if(!dd||!mm)return 0;
  const t=new Date();let d=new Date(`${t.getFullYear()}-${mm.padStart(2,'0')}-${dd.padStart(2,'0')}`);
  if(isNaN(d))return 0;if(d>t)d.setFullYear(d.getFullYear()-1);return Math.floor((t-d)/864e5);
}
/* what a shop case has had since Jack last answered it (or Sarah pulled it back): first contact, and chases */
function _shopChase(c){
  const L=(c&&c.log)||[];let from=0;
  L.forEach((l,i)=>{if(/^(Jack answered|Pulled back)/.test(String(l.what||'')))from=i+1;});
  const M=L.slice(from).filter(l=>/^(Contacted the supplier|Chased again)/.test(String(l.what||'')));
  return{days:M.length?_daysAgo(M[0].at):0,chases:M.filter(l=>/^Chased again/.test(l.what)).length,first:M.length?M[0].at:''};
}
function _handTo(r){
  if(!r||r.archived||!(_owedUnits(r)>0))return null;
  const q=r.resolution||{},st=q.state||'',amz=typeof _amazonRow==='function'&&_amazonRow(r);
  if(typeof _isAmzDel==='function'&&_isAmzDel(r)){
    const a=q.amzDelivered;if(!amz||a.kind==='leftover'||st==='asked'||st==='proposed')return null;
    const d=_daysAgo(a.at);return d>=TM.beckiDays?{kind:'becki',days:d}:null;}
  if(st&&st!=='working')return null;
  if(q.autoOff&&_daysAgo(q.autoOff)<7)return null;                                  /* Sarah pulled it back */
  if(typeof _ukQuery==='function'&&_ukQuery(r))return null;
  if(_openClaims(r).length||_liveFlag(r)||_partShipStale(r))return null;
  if(typeof _offPrepSheet==='function'&&_offPrepSheet(r))return null;
  if(r.chaseSnoozeUntil&&new Date()<new Date(r.chaseSnoozeUntil))return null;
  if(typeof _parkedOnDate==='function'&&_parkedOnDate(r))return null;
  const c=q.chase||null,step=(c&&c.step)||'';
  if(!amz){
    if(!c||c.path!=='never-arrived'||step!=='waiting')return null;
    const s=_shopChase(c);
    return s.first&&(s.days>=TM.shopDays||s.chases>SHOP_CHASES)?{kind:'shop',days:s.days,chases:Math.min(s.chases,SHOP_CHASES)}:null;}
  if(r.delivered==='Yes'||(c&&c.path&&c.path!=='never-arrived')||(step&&step!=='to-jack'))return null;
  const lim=r.subSave==='Yes'?TM.ssLateDays:TM.lateDays,age=_orderAgeDays(r);
  if(!(_prepRowLate(r)||(_partOverdue(r)&&age>lim)))return null;
  try{const v=typeof sfLateFor==='function'?sfLateFor(r):null;if(v&&(v.state==='shipped'||v.state==='other'))return null;}catch(e){}
  return{kind:'late',days:age};
}
/* never on half-loaded data: the archive in, and SellerFuse read (or 30 seconds gone without it) */
function _handReady(){
  if(window._handOff)return false;
  return rows.length>0&&(typeof _historyReady==='undefined'||_historyReady)&&((typeof SFRUN!=='undefined'&&!!SFRUN)||performance.now()>30000);
}
function _autoHand(r){
  if(!_handReady())return false;
  let h=null;try{h=_handTo(r);}catch(e){}if(!h)return false;
  const now=new Date().toISOString(),q=r.resolution||{},owe=_owedUnits(r);
  const ch=Object.assign({path:'never-arrived',step:'',due:''},q.chase||{});
  const say=what=>{ch.log=(ch.log||[]).concat([{at:now,by:'PrepHub',what}]);};
  const base={state:'asked',kind:'check',note:'',by:'PrepHub',at:now,auto:{kind:h.kind,at:now,days:h.days},autoOff:undefined,chase:ch};
  if(h.kind==='late'){ch.step='to-jack';ch.due='';
    say(`${h.days} days since the order — late, so straight to Jack to check the Amazon account`);
    r.resolution=Object.assign({},q,base,{what:'jack-check',ask:'Has Amazon delivered it?'});
  }else if(h.kind==='shop'){
    const why=h.days>=TM.shopDays?`${h.days} days since Sarah first contacted them`:`chased ${h.chases} times, no reply`;
    say(`The shop hasn’t sorted it — ${why}. To Jack`);
    r.resolution=Object.assign({},q,base,{what:'jack-check',ask:`The shop hasn’t sorted it — ${why}`});
  }else{
    say(`With Becki ${h.days} days and not found — to Jack to raise with Amazon`);
    r.resolution=Object.assign({},q,base,{what:'amz-missing',ask:`Amazon say delivered — ${h.days} days with Becki and not found. Raise it with Amazon.`,
      amzDelivered:Object.assign({},q.amzDelivered,{done:{by:'PrepHub',at:now,how:'timed-out',days:h.days}})});
    const d=(q.ordChk||{}).done;
    if(d&&q.amzDelivered.how==='order-check')r.resolution.ocClaim={at:now,miss:d.miss,moved:d.moved,cx:d.cx,owed0:d.owed0!=null?d.owed0:owe};
  }
  r._dirty=true;
  debounce('hand_'+(r.uuid||r.id),()=>{_saveOk(r).then(ok=>{if(ok)try{logAudit('Handed to Jack by itself',`${r.sku||r.asin||''} — ${r.resolution&&r.resolution.ask||h.kind}`);}catch(e){}}).catch(()=>{});},1500);
  return true;
}
/* his card says it came by itself, and why — only while that hand-over is still the question */
function _autoOf(r){const q=(r&&r.resolution)||{};return q.state==='asked'&&q.auto&&q.auto.at===q.at?q.auto:null;}
function _rowOwner(r){
  if(!r)return{owner:'none',finished:true,why:'no row'};
  const res=r.resolution||null,st=(res&&res.state)||'';
  const exp=parseInt(r.exp)||0,owed=_owedUnits(r);
  if(r.archived)return{owner:'none',finished:true,why:'filed'};
  if(st==='proposed')return{owner:'jack',finished:false,why:'closure proposed — Jack approves'};
  /* Jack, 21 Sep, Cadbury: closed "arrived and correct" with 47 units still
     sitting as to-send. Closing the ARRIVAL does not account for the units. */
  /* Oct 2026, Logitech X56 (due 1 Oct, found 13 Oct on nobody's list): Jack's
     "Amazon says it'll arrive…" answer records the row approved / in-transit
     with a promised date. The line below made "approved" mean finished before
     the date was ever looked at, so the slip heal in _adminItems became
     unreachable and a missed date simply vanished. A promise is parked until
     its date, then it is Sarah's chase — the button always said it would be. */
  if(st==='approved'&&res.what==='in-transit'&&r.expectedDelivery&&owed>0){
    if(typeof _parkedOnDate==='function'&&_parkedOnDate(r))return{owner:'none',finished:false,why:'parked on a promised date — comes back by itself if it slips'};
    return{owner:'sarah',finished:false,why:'the promised date slipped — Sarah chases'};
  }
  /* b684 (the Canon SELPHY CP1500, Biz 01 06/10): Sarah closed it "arrived and correct" on 29 Oct; Jack's order check
     on 10 Nov then sent 1 to Becki's shelves. The close below won, so the row was "finished" and on nobody's list while
     the Prep Sheet tagged it Becki. An open shelf check is Becki's, whatever was closed before it. */
  if(st==='approved'&&typeof _isAmzDel==='function'&&_isAmzDel(r))
    return{owner:'becki',finished:false,why:res.amzDelivered.kind==='leftover'?'booked in, never sent — Becki checks the shelves':'Amazon say delivered — Becki checks the shelves'};
  if(st==='approved'&&!_partShipStale(r))return{owner:'none',finished:true,why:'closed: '+(res.what||'')};
  /* parked on a promised delivery date — off every list until the date slips (Jack, 7 Sep) */
  if(typeof _parkedOnDate==='function'&&_parkedOnDate(r))return{owner:'none',finished:false,why:'parked on a promised date — comes back by itself if it slips'};
  /* a promised date that has slipped is a chase — Sarah's, whoever put the date on */
  if(_askIsSlippedDate(r))return{owner:'sarah',finished:false,why:'the promised date slipped — Sarah chases'};
  /* a live question to Jack outranks the claim paperwork on the same row */
  if(st==='asked')return{owner:'jack',finished:false,why:'with Jack: '+(res.ask||'check')};
  /* an open claim on the row (damage, short, gated…) is somebody's job even when the stock itself is fine */
  const _cl=(typeof claims!=='undefined'?claims:[]).filter(c=>c&&!c.archived&&c.cst!=='Resolved'&&c.cst!=='Closed'&&String(c.prepRowId)===String(r.uuid||r.id));
  if(_cl.some(c=>String(c.owner||'VA')==='Jack'))return{owner:'jack',finished:false,why:'claim with Jack: '+(_cl.find(c=>String(c.owner||'VA')==='Jack').issT||'claim')};
  if(_cl.length)return{owner:'sarah',finished:false,why:'claim in hand: '+(_cl[0].issT||'claim')};
  if(typeof _offPrepSheet==='function'&&_offPrepSheet(r))return{owner:'jack',finished:false,why:'gated — Jack took it off their lists'};
  /* with Becki for a shelf check — before "nothing owed": a leftover check owes nothing */
  if(typeof _isAmzDel==='function'&&_isAmzDel(r)&&r.resolution.amzDelivered.kind==='leftover')return{owner:'becki',finished:false,why:'booked in, never sent — Becki checks the shelves'};
  /* the stock answers a question about missing stock — nothing left to ask */
  if(exp>0&&owed<=0&&!_partShipStale(r))return{owner:'none',finished:true,why:'nothing owed — the stock answered it'+(st==='asked'||st==='rejected'?' (question still open on the row)':'')};
  if(typeof _isAmzDel==='function'&&_isAmzDel(r))return{owner:'becki',finished:false,why:'Amazon say delivered — Becki checks the shelves'};
  /* snoozed by Sarah — nobody's until the snooze runs out */
  if(r.chaseSnoozeUntil&&new Date()<new Date(r.chaseSnoozeUntil))return{owner:'none',finished:false,why:'snoozed until '+String(r.chaseSnoozeUntil).slice(0,10)};
  if(st==='rejected')return{owner:'sarah',finished:false,why:'Jack answered — Sarah closes'};
  if(st==='working')return{owner:'sarah',finished:false,why:'Sarah is chasing it'};
  if(_partOverdue(r))return{owner:'sarah',finished:false,why:'part arrived — the rest never followed within '+(TM.partDays||2)+' working days'};
  if(_partShipStale(r))return{owner:'sarah',finished:false,why:'part shipped — the rest never followed: still on the shelf, or sent under another SKU?'};
  if(_refundedClaims(r).length&&_owedUnits(r)>0)return{owner:'none',finished:true,why:'refunded on the claim — the units are not coming'};
  {const _fl=_liveFlag(r);if(_fl)return{owner:'sarah',finished:false,why:`flagged "${_fl}${(parseInt(r.issueQty)||0)?' · '+fmt(parseInt(r.issueQty)):''}" — nothing open on it`};}
  if(typeof _prepRowLate==='function'&&_prepRowLate(r))return{owner:'sarah',finished:false,why:'late — Sarah chases'};
  return{owner:'none',finished:false,why:'in transit — nothing to do yet'};
}
