/* BDL PrepHub — js/stock-moves.js — status change, shipment segments, counting in, undoing a send, confirm/shipment-id modals, all arrived/shipped, send-to-Amazon file.
   Cut from the single app.js on 2026-09-10 (b560). Classic script: shared global scope, load order matters. */
// ── STATUS CHANGE HANDLER ─────────────────────────────────────────────────────
let _issuesFilterActive=false;
// When true, the prep sheet also shows archived rows (otherwise they're hidden
// from the active sheet but still kept on the shipments page + in stats).
let _showArchived=false;
let _lateFilterActive=false;
let _ssFilterActive=false;   /* Jack, 8 Sep: show only Subscribe & Save rows */
function toggleArchivedView(){
  _showArchived=!_showArchived;
  updateArchivedBtn();
  renderPrep();
  const n=rows.filter(r=>r.archived&&!_offPrepSheet(r)).length;   /* b713: it counted rows the table leaves out */
  toast(_showArchived?(_historyReady?`Showing ${n} archived row${n!==1?'s':''} (sent to Amazon)`
                                    :'Showing archived \u2014 history still loading\u2026')
                     :'Back to active prep sheet');
}
// Keep the Show/Hide Archived button label + count in sync.
function updateArchivedBtn(){
  const btn=document.getElementById('showArchivedBtn');
  if(!btn)return;
  const n=rows.filter(r=>r.archived).length; // only shipped rows get archived now
  btn.style.background=_showArchived?'rgba(245,158,11,.16)':'var(--bg2)';
  btn.style.color=_showArchived?'#fff':'var(--text3)';
  btn.textContent=_showArchived?'← Active Sheet':'Archived';
  btn.classList.toggle('on',_showArchived);
}
function toggleIssuesFilter(){
  _issuesFilterActive=!_issuesFilterActive;
  const btn=document.getElementById('showIssuesBtn');
  if(btn){
    btn.style.background=_issuesFilterActive?'rgba(248,113,113,.35)':'rgba(248,113,113,.15)';
    btn.style.borderColor=_issuesFilterActive?'#f87171':'rgba(248,113,113,.4)';
    btn.textContent=_issuesFilterActive?'⚑ Issues ✓':'⚑ Issues';
  }
  filterPrep();
}
function toggleSubSaveFilter(){
  _ssFilterActive=!_ssFilterActive;
  const btn=document.getElementById('showSSBtn');
  if(btn){
    btn.textContent=_ssFilterActive?'S&S ✓':'S&S';btn.classList.toggle('on',_ssFilterActive);
    btn.style.background=_ssFilterActive?'rgba(96,165,250,.35)':'rgba(96,165,250,.13)';
    btn.style.borderColor=_ssFilterActive?'#60a5fa':'rgba(96,165,250,.4)';
  }
  renderPrep();
}
function toggleLateFilter(){
  _lateFilterActive=!_lateFilterActive;
  if(_lateFilterActive&&_issuesFilterActive){
    _issuesFilterActive=false;
    const ib=document.getElementById('showIssuesBtn');
    if(ib){ib.textContent='⚑ Issues';ib.style.background='rgba(248,113,113,.15)';ib.style.borderColor='rgba(248,113,113,.4)';}
  }
  const btn=document.getElementById('showLateBtn');
  if(btn){
    btn.textContent=_lateFilterActive?'⏱ Late ✓':'⏱ Late';
    btn.style.background=_lateFilterActive?'rgba(251,146,60,.35)':'rgba(251,146,60,.15)';
    btn.style.borderColor=_lateFilterActive?'#fb923c':'rgba(251,146,60,.4)';
  }
  renderPrep();
}

// Units actually sendable to Amazon = what we have (received, or expected if
// not yet counted) minus any units flagged as an issue (damaged/missing/
// incorrect). e.g. expected 30, 4 damaged → 26 sendable. Floored at 0.
/* What can actually go into a shipment.
   The old sum double-counted a shortfall. `issueQty` is set to exp − rcvd, i.e.
   the units that did NOT turn up — and the base is already `rcvd`, which counts
   only the ones that DID. Subtracting the shortfall from the arrived count
   removes real stock: 2 ordered, 1 arrived, 1 raised missing gave 1 − 1 = 0,
   and Part Send refused with "all available units are already in a shipment"
   while a GoPro sat on the shelf.
   Which issue it is decides whether it comes off:
     Missing   — never arrived, so `rcvd` has already excluded it. Do not subtract.
     Damaged   — arrived and counted in, but cannot be sent. Subtract.
     Incorrect — arrived and counted in, but is the wrong thing. Subtract.
   When nothing has been counted in yet the row still ships against what was
   expected, so the shortfall does come off there. */
/* what can still turn up on a row: ordered less anything cancelled (22 Dec: booking in or shipping "all" of 5 with
   2 cancelled counted 5 arrived) */
function _dueUnits(r){return Math.max(0,(parseInt(r&&r.exp)||0)-(parseInt(r&&r.cancelledQty)||0));}
/* sent, or part sent while the supplier still owes some — said once, at the moment of the send */
function _stampSent(r,shipId){
  const part=remainingToShip(r)>0||_owedUnits(r)>0;
  r.status=part?'Part Sent':'Sent to Amazon';r.sent=part?'No':'Yes';r.sentDate=shipDateFor(shipId);r.sentAt=getNowUK();
}
/* every unit on the row is held back (damaged, cancelled) and none has gone: pressing Shipped used to mark it sent with 0 units */
function _noneToSend(r){return remainingToShip(r)<=0&&!(_sentOut(r)>0);}
/* one-row version of _bulkSave: "done" is only said once it is */
function _saveThen(r,done){return _saveOk(r).then(ok=>{if(ok)done();else renderPrep();return ok;});}
/* A bulk press used to say "26 rows shipped" whatever the database answered. Now: any row that did not save is put
   back to what is saved, and named. */
async function _bulkSave(list,what){
  const bad=[];
  await Promise.all(list.map(async r=>{let ok=false;try{ok=await _saveOk(r);}catch(e){}if(!ok)bad.push(r);}));
  if(bad.length){
    bad.forEach(r=>_selectedIds.add(r.uuid||r.id));
    try{updateBulkUI();renderPrep();}catch(e){}
    showConfirm(`${bad.length} row${bad.length===1?'':'s'} did not save`,`${what} did not go through on: ${bad.map(r=>r.sku||r.asin||'').join(' · ')}. ${bad.length===1?'It is':'They are'} back as before and still ticked — check the connection and press it again.`,()=>{},{icon:'⚠',ok:'OK',hideOk:true,cancel:'Close'});
  }
  return bad.length;
}
/* Jack, 22 Dec (two ASUS stamped on a shipment that were still on the shelf): rows with nothing booked in are named
   before a bulk stamp counts them as arrived AND sent */
function _askZeroIn(ids,shipId,go0){
  const go=()=>_askGated(ids.map(id=>rows.find(x=>x.uuid===String(id)||String(x.id)===String(id))),shipId,go0);
  const z=ids.map(id=>rows.find(x=>x.uuid===String(id)||String(x.id)===String(id))).filter(r=>r&&!(parseInt(r.rcvd)>0));
  if(!z.length){go();return;}
  const n=z.length,e=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  showConfirm(`${n} row${n===1?' shows':'s show'} 0 arrived`,
    z.slice(0,8).map(r=>`<b>${_dueUnits(r)}</b> × ${e(String(r.prod||r.sku||r.asin||'').slice(0,60))}`).join('<br>')+(n>8?`<br>and ${n-8} more`:'')
    +`<br><br>Nobody has booked ${n===1?'it':'them'} in. Really in the boxes on ${e(shipId)}?`,go,{icon:'⚠',ok:'Yes, ship them all',cancel:'No, go back'});
}
function sendableQty(r){
  const got=parseInt(r.rcvd)||0;
  const exp=parseInt(r.exp)||0;
  const issues=Math.max(0,parseInt(r.issueQty)||0);
  /* units that arrived here but physically went out under another SKU — closed
     off as wrong-SKU, so they are not on this row's shelf to send (Jack, 21 Sep) */
  const away=Math.max(0,parseInt(r.resolution&&r.resolution.elsewhereShipped)||0);
  if(got>0){
    const heldBack=/damag|incorrect|wrong|ebay/i.test(String(r.issueType||''))?issues:0;   /* eBay stock: here, but going to eBay */
    return Math.max(0,got-heldBack-away);
  }
  return Math.max(0,exp-(parseInt(r.cancelledQty)||0)-issues-away);
}

// ── SHIPMENT SEGMENTS ─────────────────────────────────────────────────────────
// A "segment" records that N units of this row went into a specific FBA
// shipment on a specific date: {shipId, units, date, type}. This is what lets a
// single SKU row be split across multiple shipments (8u → FBA1 yesterday, 2u →
// FBA2 today) instead of collapsing everything under one shipId.
//
// normaliseSegments returns a clean array for a row. If the row has no explicit
// segments yet (old data, or a row sent before this feature existed) it
// synthesises a single segment from the legacy shipId/ship fields so nothing in
// the shipments view changes for existing rows.
function normaliseSegments(r){
  let segs=Array.isArray(r.shipSegments)?r.shipSegments.filter(s=>s&&s.shipId&&(s.units||0)>0):[];
  if(!segs.length&&r.shipId&&(r.ship||0)>0){
    segs=[{shipId:r.shipId,units:r.ship||0,date:r.sentDate||'',type:r.shipType||'Standard'}];
  }
  return segs;
}

// Total units already committed to shipments for a row.
function segmentsSentTotal(r){
  return normaliseSegments(r).reduce((a,s)=>a+(s.units||0),0);
}

// Units of this row NOT yet attached to any shipment — what's still in the
// warehouse and available to send in a fresh shipment.
function remainingToShip(r){
  return Math.max(0,sendableQty(r)-segmentsSentTotal(r));
}

// Add (or merge) a segment onto a row and keep legacy fields coherent.
// The row's primary shipId/ship/allShipIds are kept in sync so older code paths
// and the prep-sheet display continue to work, while shipSegments stays the
// authoritative breakdown for the shipments page.
// A shipment's date belongs to the shipment, not to the day you touched it.
// Adding an ASIN to (or editing) an existing FBA shipment must NOT drag that
// shipment forward to today — a 27 July shipment stays 27 July forever.
// Returns the earliest date already recorded against this shipId, or today if
// it is genuinely a brand-new shipment.

/* A shipment's date can drift — a line added weeks later used to drag the whole
   thing to today. New lines now inherit the shipment's own date, but anything
   already dragged forward needs putting back, so the date is editable and the
   correction lands on every line at once. */
function openShipDate(shipId){
  if(histGate())return;
  const cur=shipDateFor(shipId);
  const counts={oa:0,lav:0,ret:0};
  rows.forEach(r=>{if((r.allShipIds||[]).includes(shipId)||r.shipId===shipId)counts.oa++;});
  lavShipments.forEach(x=>{if(x.shipId===shipId)counts.lav++;});
  returnShipments.forEach(x=>{if(x.shipId===shipId)counts.ret++;});
  const total=counts.oa+counts.lav+counts.ret;
  let host=document.getElementById('shipDateModal');
  if(!host){host=document.createElement('div');host.id='shipDateModal';host.className='overlay';
    host.addEventListener('click',e=>{if(e.target===host)cm('shipDateModal');});
    document.body.appendChild(host);}
  host.innerHTML=`<div class="modal" style="max-width:430px">
    <div class="mh"><div class="mh-title">Shipment date</div>
      <button class="mh-close" onclick="cm('shipDateModal')">✕</button></div>
    <div style="padding:16px 18px">
      <div style="font-family:var(--mono);font-size:12px;color:var(--accent);font-weight:800;margin-bottom:10px">${shipId}</div>
      <p style="margin:0 0 12px;font-size:12.5px;line-height:1.6;color:var(--text)">The date this shipment actually went to Amazon.
        Changing it moves <b>every line in it</b> — ${counts.oa} prep row${counts.oa===1?'':'s'}${counts.lav?`, ${counts.lav} PLUB line${counts.lav===1?'':'s'}`:''}${counts.ret?`, ${counts.ret} return line${counts.ret===1?'':'s'}`:''} — so the whole shipment stays on one date.</p>
      <label style="display:block;font-size:10px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;color:var(--text3);margin-bottom:5px">Shipment date</label>
      <input type="date" id="shipDateFix" value="${cur}" style="width:100%;padding:10px 12px;background:var(--bg2);border:1px solid var(--border);border-radius:7px;color:var(--text);font-size:15px;font-weight:700">
      <p style="margin:11px 0 0;font-size:11.5px;color:var(--text3);line-height:1.55">Monthly reporting follows the date, so this puts the units back in the month they were really sent.</p>
    </div>
    <div class="mf" style="display:flex;justify-content:flex-end;gap:8px;padding:12px 18px;border-top:1px solid var(--border)">
      <button onclick="cm('shipDateModal')" style="padding:7px 14px;background:var(--bg2);border:1px solid var(--border);color:var(--text);border-radius:6px;font-size:12px;font-weight:700;cursor:pointer">Cancel</button>
      <button onclick="applyShipDate('${shipId.replace(/'/g,"\\'")}')" style="padding:7px 14px;background:var(--btn-amber-bg);border:1px solid var(--btn-amber-border);color:var(--btn-amber-text);border-radius:6px;font-size:12px;font-weight:800;cursor:pointer">Set the date</button>
    </div></div>`;
  om('shipDateModal');
  setTimeout(()=>{const el=document.getElementById('shipDateFix');if(el)el.focus();},60);
}
function applyShipDate(shipId){
  const v=(document.getElementById('shipDateFix')||{}).value||'';
  if(!v){toast(dateBoxMsg(document.getElementById('shipDateFix'),'Pick a date'),'er');return;}
  if(_shipDateBad(v)){toast(_shipDateBad(v),'er');return;}
  cm('shipDateModal');
  setShipmentDate(shipId,v);
}
/* b713: 2062, 2027 and the year 26 all saved, and the shipment dropped out of its month */
function _shipDateBad(iso){
  const s=String(iso||''),max=new Date(Date.now()+7*864e5).toISOString().slice(0,10);
  if(!/^\d{4}-\d\d-\d\d$/.test(s)||s<'2024-01-01')return 'Check the year on that date';
  return s>max?'That date is in the future. A shipment is dated the day it went.':'';
}
async function setShipmentDate(shipId,iso){
  if(histGate())return;
  if(_shipDateBad(iso)){toast(_shipDateBad(iso),'er');return false;}
  const jobs=[];
  rows.forEach(r=>{
    let hit=false;
    (r.shipSegments||[]).forEach(sg=>{if(sg.shipId===shipId){sg.date=iso;hit=true;}});
    if(r.shipId===shipId||(r.allShipIds||[]).includes(shipId)){
      /* only move the row's own sent date when this shipment is the only one on it */
      const others=(r.shipSegments||[]).filter(sg=>sg.shipId!==shipId);
      if(!others.length){r.sentDate=iso;}
      hit=true;
    }
    if(hit){r._dirty=true;jobs.push(_saveOk(r));}
  });
  /* returns load their date from `date`; only `sent_date` was written, so a return's date came back on refresh (b700) */
  const line=(x,t,cols)=>{const was=x.date;x.date=iso;if(!x.uuid)return;
    jobs.push((async()=>{let e=null;try{e=(await sb.from(t).update(cols).eq('id',x.uuid)).error;}catch(err){e=err;}
      if(e){x.date=was;return false;}return true;})());};
  lavShipments.forEach(x=>{if(x.shipId===shipId)line(x,'lavarion_shipments',{sent_date:iso});});
  returnShipments.forEach(x=>{if(x.shipId===shipId)line(x,'returns_shipments',{date:iso,sent_date:iso});});
  renderShipments();
  const bad=(await Promise.all(jobs)).filter(x=>x===false).length,n=jobs.length;
  if(bad){renderShipments();toast(`${bad} of ${n} line${n===1?'':'s'} on ${shipId} didn\u2019t save the new date — press it again`,'er');return false;}
  logAudit('Shipment date',`${shipId} → ${iso} (${n} line${n===1?'':'s'})`);
  toast(`${shipId} moved to ${new Date(iso).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}`,'ok');
  return true;
}
/* Becki, 20 Aug: added a Lavarion ASIN to today's shipment, pressed confirm,
   and the whole shipment jumped to yesterday and vanished off the Today tab.

   This function collected EVERY date attached to a shipment id — segment dates,
   Lavarion dates, RETURN dates, and bare `sentDate` off the legacy mirrors —
   and returned the earliest of the lot. `sentDate` is the date of a row's FIRST
   send and is never updated when that row ships again, so it frequently does
   not describe this shipment at all; a return is stock coming BACK and never
   dated a shipment even before this.
   One of those older dates won the sort, the new Lavarion line was stamped with
   it, and because a shipment is dated by the earliest of its lines the entire
   shipment moved with it.

   The Shipments page read path was taught this rule in v26.9 (returns and stale
   sentDates carry units but never vote on the date); the WRITE path never was.
   Same rule both sides now: segments and Lavarion decide the date, and the
   others are only consulted when there is nothing authoritative at all — which
   is what keeps a returns-only or brand-new shipment from defaulting to today
   and losing its real date. */
/* The last three places that turned a row's own `sentDate` into a segment date
   without asking the shipment. Narrower than what bit Becki — they only fire
   when a row has no segment yet — but it is the same ingredient, so they go
   through the same rule: if the shipment already has an authoritative date, use
   THAT; only fall back to the row's own date when the shipment has none. */
function _segDateFor(r,shipId){
  const d=shipId?shipDateFor(shipId):'';
  if(d&&d!==todayISO())return d;
  return (r&&r.sentDate)||d||todayISO();
}
/* And the alarm. A segment dated before the shipment it belongs to is the
   signature of every version of this bug; say so in the console rather than
   quietly moving a shipment off Today again. */
function _assertSegDate(shipId,date,where){
  try{
    if(!shipId||!date)return;
    const auth=shipDateFor(shipId);
    if(auth&&date<auth)console.warn('[ship-date] '+(where||'')+': segment dated '+date+
      ' is earlier than shipment '+shipId+' ('+auth+') — this is the bug that moved a shipment to yesterday');
  }catch(e){}
}
function shipDateFor(shipId){
  if(!shipId)return todayISO();
  const auth=[],fallback=[];
  (rows||[]).forEach(r=>{
    (r.shipSegments||[]).forEach(sg=>{if(sg.shipId===shipId&&sg.date)auth.push(sg.date);});
    /* a row that keeps real segments, none of them on this shipment, says nothing about this shipment's date (21 Dec) */
    const _own=Array.isArray(r.shipSegments)&&r.shipSegments.some(sg=>sg&&sg.shipId&&(sg.units||0)>0);
    if(_own)return;
    if(r.shipId===shipId&&r.sentDate)fallback.push(r.sentDate);
    if((r.allShipIds||[]).includes(shipId)&&r.sentDate)fallback.push(r.sentDate);
  });
  (lavShipments||[]).forEach(x=>{if(x.shipId===shipId&&x.date)auth.push(x.date);});
  (returnShipments||[]).forEach(x=>{if(x.shipId===shipId&&x.date)fallback.push(x.date);});
  if(auth.length)return auth.sort()[0];
  /* Jack, 29 Oct: a shipment SellerFuse knows has Amazon's date — not the day someone typed the ID in */
  try{const s=(typeof SF_DATES_TRUSTED!=='undefined'&&SF_DATES_TRUSTED)&&window.SFRUN&&(SFRUN.shipments||[]).find(x=>typeof _sfSameShip==='function'?_sfSameShip(x.id,shipId):x.id===shipId);
    const d=s&&!/cancel/i.test(s.status||'')&&String(s.created||'').slice(0,10);if(d&&/^\d{4}-\d\d-\d\d$/.test(d))return d;}catch(e){}
  if(fallback.length)return fallback.sort()[0];
  return todayISO();
}

/* ── MOVE TO ANOTHER SHIPMENT ───────────────────────────────────────────────
   Jack, 29 Oct: Becki put a batch on FBA15MS5FS83 that went on FBA15MSC66QL. There was no way to move rows
   between shipments (Rename moves the WHOLE shipment), so she set them back to In Warehouse, shipped them
   again and retyped every ID — and 12 rows lost their shipped number. One action now: the units, numbers and
   history move with them, the date follows the shipment they land on, and Undo puts it all back.
   items: [{kind:'oa',row,from}|{kind:'lav'|'ret',line,from}] (from defaults to fromId). */
async function moveShipLines(items,fromId,toId,opts){
  opts=opts||{};
  const same=(a,b)=>typeof _sfSameShip==='function'?_sfSameShip(a,b):a===b;
  const _ct=_cleanShipId(toId);toId=_ct.id;
  if(!toId){toast('Type the shipment ID they really went on','er');return 0;}
  if(!_ct.ok){toast('That isn\u2019t an FBA shipment ID — it looks like FBA15 and 7 letters/numbers','er');return 0;}   /* b713: "CAT" was accepted */
  const sdate=shipDateFor(toId),done=[];let units=0;
  for(const it of (items||[])){
    const from=it.from||fromId;if(!from||same(from,toId))continue;
    if(it.kind==='oa'){
      const r=it.row;if(!r)continue;
      const snap=JSON.parse(JSON.stringify(r));
      const segs=normaliseSegments(r).map(s=>Object.assign({},s));let moved=0;
      segs.forEach(s=>{if(same(s.shipId,from)){s.shipId=toId;s.date=sdate;moved+=parseInt(s.units)||0;}});
      if(!moved)continue;
      const merged=[];
      segs.forEach(s=>{const m=merged.find(x=>x.shipId===s.shipId&&(x.date||'')===(s.date||''));if(m)m.units=(parseInt(m.units)||0)+(parseInt(s.units)||0);else merged.push(s);});
      r.shipSegments=merged;r.allShipIds=[...new Set(merged.map(s=>s.shipId))];
      if(!r.shipId||same(r.shipId,from))r.shipId=toId;
      r.ship=segmentsSentTotal(r);
      {const ds=merged.map(s=>s.date).filter(Boolean).sort();if(ds.length)r.sentDate=ds[0];}
      r._dirty=true;
      /* b665: saveRow says false, it never throws — a failed row was counted as moved and kept the move in memory */
      if(!(await saveRow(r))){Object.keys(r).forEach(k=>{if(!(k in snap))delete r[k];});Object.assign(r,snap);r._dirty=false;continue;}
      done.push({kind:'oa',row:r,snap});units+=moved;
      try{logAudit('Moved to another shipment',`${r.sku||r.asin||''} — ${moved} unit${moved===1?'':'s'} ${from} → ${toId}`);}catch(e){}
    }else if(it.kind==='lav'||it.kind==='ret'){
      const ls=it.line;if(!ls||!same(ls.shipId,from))continue;
      const tbl=it.kind==='lav'?'lavarion_shipments':'returns_shipments',wasD=ls.date;
      /* b713: the line kept its old date, and a shipment is dated by its earliest line: moving one PLUB line took 21 Dec back to 19 Nov */
      const cols=d=>it.kind==='lav'?{sent_date:d||null}:{date:d||null,sent_date:d||null};
      ls.shipId=toId;ls.date=sdate;
      if(ls.uuid){try{const w=await sb.from(tbl).update(Object.assign({ship_id:toId},cols(sdate))).eq('id',ls.uuid);if(w&&w.error)throw w.error;}
        catch(e){ls.shipId=from;ls.date=wasD;toast('One line didn’t save — '+(e&&e.message||e),'er');continue;}}
      done.push({kind:it.kind,line:ls,from,tbl,wasD,cols});units+=parseInt(ls.units||ls.qty)||0;
      try{logAudit('Moved to another shipment',`${it.kind==='lav'?'PLUB':'Return'} ${ls.sku||ls.asin||''} — ${ls.units||ls.qty||0} ${from} → ${toId}`);}catch(e){}
    }
  }
  if(!done.length){toast('Nothing moved — none of those lines is on that shipment','er');return 0;}
  const paint=()=>{try{renderShipments();}catch(e){}try{renderPrep();}catch(e){}try{renderDashboard();}catch(e){}};
  paint();
  if(!opts.noUndo)toastUndo(`✓ ${done.length} line${done.length===1?'':'s'} · ${fmt(units)} unit${units===1?'':'s'} moved to ${toId}`,async()=>{
    let bad=0;
    for(const d of done.slice().reverse()){
      if(d.kind==='oa'){Object.keys(d.row).forEach(k=>{if(!(k in d.snap))delete d.row[k];});Object.assign(d.row,d.snap);d.row._dirty=true;if(!(await _saveOk(d.row)))bad++;}
      else{d.line.shipId=d.from;d.line.date=d.wasD;if(d.line.uuid)try{const w=await sb.from(d.tbl).update(Object.assign({ship_id:d.from},d.cols(d.wasD))).eq('id',d.line.uuid);if(w&&w.error)throw w.error;}catch(e){d.line.shipId=toId;d.line.date=sdate;bad++;}}
    }
    try{logAudit('Undone — move to another shipment',`${done.length-bad} line(s) back from ${toId}${bad?` · ${bad} didn’t save`:''}`);}catch(e){}
    if(bad)toast(`${bad} line${bad===1?'':'s'} didn’t go back — check the connection and move ${bad===1?'it':'them'} again`,'er');
    paint();});
  return done.length;
}
/* Prep Sheet bulk bar: the selected rows, each from the one shipment it is on */
function doBulkMoveShip(){
  const sel=getSelectedRows().map(id=>rows.find(x=>x.uuid===String(id)||String(x.id)===String(id))).filter(Boolean);
  if(!sel.length){toast('No rows selected','er');return;}
  const go=[],skip=[];
  sel.forEach(r=>{const ids=[...new Set(normaliseSegments(r).map(s=>s.shipId).filter(Boolean))];if(ids.length===1)go.push({kind:'oa',row:r,from:ids[0]});else skip.push(r.sku||r.asin||'');});
  if(!go.length){toast('None of these is on exactly one shipment — move them from the Shipments page (Edit)','er');return;}
  const froms=[...new Set(go.map(x=>x.from))];
  showShipIdModal(`Move ${go.length} row${go.length===1?'':'s'} to another shipment`,
    `They are on ${froms.join(', ')}. Type the shipment ID they really went on — units, numbers and history move with them.`+(skip.length?` ${skip.length} not on exactly one shipment are left out: ${skip.slice(0,3).join(', ')}${skip.length>3?'…':''}.`:''),
    'Standard',async(toId)=>{await moveShipLines(go,null,toId);try{clearBulkSelect();}catch(e){}});
}
/* bulk "In Warehouse" on rows that are on a shipment: the road Becki took by mistake — ask first */
function _bulkUnsendAsk(n,ids,go){
  let el=document.getElementById('bulkUnsendAsk');
  if(!el){el=document.createElement('div');el.id='bulkUnsendAsk';el.className='overlay';el.style.zIndex='140';document.body.appendChild(el);
    el.addEventListener('click',e=>{if(e.target===el)el.style.display='none';});}
  el.innerHTML=`<div class="modal srtCfm">
    <div class="srtCfmTtl">${n} of these ${n===1?'is':'are'} on a shipment</div>
    <div class="srtCfmSub">${esc(ids.join(', '))}</div>
    <div class="srtHint" style="margin:8px 0 12px;">Did they go on the wrong shipment ID? Move them — the units, numbers and history go with them. Only set them back to In Warehouse if they really came back off the shipment.</div>
    <div class="srtCfmFoot">
      <button class="srtGhost" onclick="document.getElementById('bulkUnsendAsk').style.display='none'">Cancel</button>
      <button class="srtGhost" id="bulkUnsendYes">They really came back off it</button>
      <button class="srtGo" id="bulkUnsendMove">Move them to another shipment&hellip;</button>
    </div></div>`;
  el.style.display='flex';
  document.getElementById('bulkUnsendMove').onclick=()=>{el.style.display='none';doBulkMoveShip();};
  document.getElementById('bulkUnsendYes').onclick=()=>{el.style.display='none';go();};
}
/* b713: a send on a row nobody had booked in counts the units in itself. The batch remembers how many it counted (up), so
   undoing the send takes them back off: 30 In Transit, shipped, undone, used to leave 30 on the shelf that never came.
   Booking a count in by hand clears it, because then somebody really did count them. */
function _segUp(r,shipId,date,n){const s=(r.shipSegments||[]).find(x=>x.shipId===shipId&&(x.date||'')===(date||''));if(s&&n>0)s.up=(parseInt(s.up)||0)+n;}
function _segUpClear(r){(r.shipSegments||[]).forEach(s=>{delete s.up;});}
function _segUpBack(r,gone){
  const n=(gone||[]).reduce((a,s)=>a+(parseInt(s&&s.up)||0),0);if(!(n>0))return 0;
  const was=parseInt(r.rcvd)||0,left=(r.shipSegments||[]).reduce((a,s)=>a+(parseInt(s.units)||0),0);
  r.rcvd=Math.max(left,was-n);
  if(!r.rcvd&&!left&&r.status==='In Warehouse')r.status='In-Transit';
  return was-r.rcvd;
}
/* a row with nothing booked in, sent whole: count it in, and remember on the batch that the send did it */
function _countInForSend(r,shipId){
  if((parseInt(r.rcvd)||0)>0)return ()=>{};
  const n=_dueUnits(r);r.rcvd=n;return ()=>_segUp(r,shipId,shipDateFor(shipId),n);
}
/* gated stock can't be sold, so putting it on a shipment is asked about first */
function _askGated(list,shipId,go){
  const g=list.filter(r=>r&&/gated/i.test(String(r.issueType||''))&&remainingToShip(r)>0);
  if(!g.length){go();return;}
  const n=g.length;
  showConfirm(`${n} row${n===1?' is':'s are'} marked gated`,
    g.slice(0,8).map(r=>`<b>${parseInt(r.issueQty)||remainingToShip(r)}</b> × ${esc(String(r.prod||r.sku||r.asin||'').slice(0,60))}`).join('<br>')+(n>8?`<br>and ${n-8} more`:'')
    +`<br><br>Gated means we can't sell ${n===1?'it':'them'} yet. Send ${n===1?'it':'them'}${shipId?' on '+esc(shipId):''} anyway?`,go,{icon:'⚠',ok:'Yes, send',cancel:'No, go back'});
}
let _bxWait=null;   /* boxes typed in the send pop-up, saved only once the shipment really exists */
function _bxTake(id){
  if(!_bxWait||_bxWait.id!==id)return;const w=_bxWait;_bxWait=null;
  shipBoxes[id]=w.n;_shipTypeCache[id]=_shipTypeCache[id]||w.type;
  setTimeout(()=>{try{shipBoxes[id]=w.n;saveShipBoxes(id,w.n);}catch(e){}},600);
}
function addSegment(r,shipId,units,type){
  if(shipId&&typeof _cleanShipId==='function'){const _cs=_cleanShipId(shipId);if(_cs.ok)shipId=_cs.id;}
  if(!shipId||!(units>0))return;
  const segs=normaliseSegments(r).slice();
  const sdate=shipDateFor(shipId);
  const existing=segs.find(s=>s.shipId===shipId&&(s.date||'')===sdate);
  if(existing){existing.units+=units;if(type)existing.type=type;}
  else{_assertSegDate(shipId,sdate,'addSegment');segs.push({shipId,units,date:sdate,type:type||r.shipType||'Standard'});}
  r.shipSegments=segs;
  // Keep legacy mirrors in sync.
  const ids=r.allShipIds||[];
  if(!ids.includes(shipId))ids.push(shipId);
  r.allShipIds=ids;
  r.shipId=shipId;                       // primary = most recent
  if(type)r.shipType=type;
  r.ship=segmentsSentTotal(r);           // legacy cumulative total
  /* THE INVARIANT — Jack, 17 Aug: "how can we received 0 but sent 2 out?"
     Stock cannot leave the building without having arrived in it. `sendableQty`
     falls back to the EXPECTED quantity when nothing has been booked in, so
     every path that ships through this function could put units on a shipment
     while received stayed 0. Attaching units to a shipment IS an assertion that
     they were here, so received is raised to match what has gone out — and the
     correction is named in the audit log rather than done quietly. */
  const _out=r.ship||0;
  const _was=parseInt(r.rcvd)||0;
  /* b713: 6 ordered, 2 damaged, none booked in: sending the 4 said "2 still to arrive". The damaged ones are here too */
  const _need=_was===0&&/damag|incorrect|wrong|ebay/i.test(String(r.issueType||''))?_out+Math.max(0,parseInt(r.issueQty)||0):_out;
  if(_was<_need){
    r.rcvd=_need;_segUp(r,shipId,sdate,_need-_was);
    try{logAudit('Received corrected to match what shipped',
      `${r.sku||r.asin||''} — was ${_was}, now ${r.rcvd} (${shipId})`);}catch(e){}
  }
  if(type&&type!=='Standard'&&(!_shipTypeCache[shipId]||_shipTypeCache[shipId]==='Standard'))_shipTypeCache[shipId]=type;   /* b713: DG boxes were priced as standard until a refresh */
  _bxTake(shipId);
}

// Open the shipment-ID modal to send units of a row to a shipment.
//  - isPartial=true  → asks for a quantity (1..remaining); row becomes Part Sent
//                      if units are still left afterwards, else Sent to Amazon.
//  - isPartial=false → sends ALL remaining units in one go (Sent to Amazon).
// Only units not already attached to a shipment are offered, so this is safe to
// call repeatedly on a Part-Sent row to send each subsequent batch to its own
// FBA shipment ID / date.
function openSendModal(r,isPartial,allowExtra){
  /* The "All shipped" button already asks this question — the send modal did
     not, so shipping via the status dropdown or "Send more" walked straight
     past it and produced rows reading 0 received / N sent. Same guard, same
     wording, so the answer is the same wherever she starts from. */
  if(!(parseInt(r.rcvd)>0)&&!r._sendOk){
    const want=parseInt(r.exp)||0;
    showConfirm('Nothing has been booked in yet',
      `This row still shows 0 of ${want} received. Sending it records the units as arrived and sent in one go. `
      +`If the stock is here that is fine — confirm and carry on. If it is not, count it in first with the arrived tick, then send.`,
      ()=>{r._sendOk=true;openSendModal(r,isPartial,allowExtra);});
    return;
  }
  if(!r._gatedOk&&/gated/i.test(String(r.issueType||''))&&remainingToShip(r)>0){_askGated([r],'',()=>{r._gatedOk=true;try{openSendModal(r,isPartial,allowExtra);}finally{delete r._gatedOk;}});return;}
  delete r._sendOk;
  const remaining=remainingToShip(r);
  if(remaining<=0&&!allowExtra){toast('All available units are already in a shipment','er');return;}
  const alreadyOut=segmentsSentTotal(r);
  const forcePartial=isPartial||allowExtra;
  const maxUnits=remaining>0?remaining:9999; // allowExtra: don't clamp the typed qty
  showShipIdModal(
    forcePartial?'Partial Send — Enter Shipment ID':'Shipment ID Required',
    allowExtra
      ?`Everything expected is already shipped — this sends additional unit(s) to a shipment. Enter how many and the FBA ID for THIS shipment.`
      :isPartial
        ?`Sending partial units (${remaining} available to send${alreadyOut?`, ${alreadyOut} already shipped`:''}${r.issueQty?`, ${r.issueQty} held for issue`:''}). Enter the FBA ID for THIS shipment.`
        :`Enter the FBA Shipment ID for these ${remaining} units.${alreadyOut?` (${alreadyOut} already shipped separately)`:''}${r.issueQty?` (${r.issueQty} held for issue)`:''}`,
    shipTypeFor(r),
    (shipId,type,partialUnits)=>{
      const sendQty=forcePartial?(allowExtra?(partialUnits||0):Math.min(partialUnits||0,maxUnits)):remaining;
      if(!(sendQty>0)){toast('Enter a quantity greater than 0','er');return;}
      // Record this shipment as its own segment — never merge into a prior one.
      addSegment(r,shipId,sendQty,type);
      r.sentDate=shipDateFor(shipId);r.sentAt=getNowUK();
      // Fully sent only when nothing is left to ship AND nothing is still owed
      // (Jack, 6 Sep: 3 expected, 2 in, 2 sent must read Part Sent, not Sent).
      if(remainingToShip(r)>0||_owedUnits(r)>0){
        r.status='Part Sent';r.sent='No';
      }else{
        r.status='Sent to Amazon';r.sent='Yes';
        if(!r.rcvd||r.rcvd===0)r.rcvd=_dueUnits(r);
      }
      r._dirty=true;
      {const _w=r.status==='Part Sent'?'Part Sent':'Sent to Amazon';_saveThen(r,()=>logAudit(_w,`${r.sku} → ${shipId} (${sendQty}u)`));}
      renderPrep();
    },
    forcePartial,maxUnits
  );
}

// "↗ Send more" — send the NEXT batch of an already-Part-Sent row to a new
// shipment. Re-selecting "Part Sent" in the dropdown can't trigger this (the
// value hasn't changed, so no change event fires), so this gives a reliable,
// repeatable entry point for multi-shipment splits.
function sendMore(id){
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));
  if(!r)return;
  // If the maths says nothing is outstanding, still allow sending extra unit(s)
  // (e.g. you want to send 1 more on the same shipment for various reasons).
  const allowExtra=remainingToShip(r)<=0;
  openSendModal(r,true,allowExtra);
}
// Kept for the status-dropdown finalise path.
function sendMoreExtra(id){
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));
  if(!r)return;
  openSendModal(r,true,true);
}

// "Send more" on a row the maths says is fully shipped — lets the user push
// ADDITIONAL unit(s) to a shipment (e.g. just 1 more on the same FBA ID) for
// ad-hoc reasons. Opens the send modal in allow-extra mode so the typed qty
// isn't clamped to the (zero) remaining count.
function sendExtra(id){
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));
  if(!r)return;
  openSendModal(r,true,true);
}

// When a Part-Sent row has nothing left to send (every sendable unit is already
// in a shipment — e.g. after the Expected qty was corrected down), flip it to
// fully "Sent to Amazon" instead of leaving it stuck on Part Sent with "0 left".
function markFullySent(id){
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));
  if(!r)return;
  if(remainingToShip(r)>0){toast('There are still units left to send','er');return;}
  r.status='Sent to Amazon';r.sent='Yes';
  if(!r.sentDate)r.sentDate=todayISO();
  if(!r.sentAt)r.sentAt=getNowUK();
  if(!r.rcvd||r.rcvd===0)r.rcvd=_dueUnits(r);
  r._dirty=true;
  _saveThen(r,()=>logAudit('Sent to Amazon',`${r.sku} — marked complete (0 left)`));
  renderPrep();
}

/* ── COUNTING IN ──────────────────────────────────────────────────────────
   "In Warehouse" is a claim that somebody physically has the stock. Setting it
   with nothing booked in was one click and left Qty Received on 0 — so the row
   read as arrived while every number that matters said none of it had. The
   status now cannot get ahead of the count. */
/* ── UNDOING A SEND ───────────────────────────────────────────────────────
   The shipment record lives on the prep row and nowhere else, so this is a
   one-way door. Everything about the dialog is built to slow it down. */
let _unsendCtx=null;
function unsendOpen(id,val){
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));
  if(!r)return;
  _unsendCtx={id,val};
  document.getElementById('unsendWho').textContent=r.prod||r.sku||r.asin||'this row';
  document.getElementById('unsendSub').textContent=
    [r.sku,r.oid?('order '+r.oid):'',r.sup].filter(Boolean).join(' · ');
  /* Every shipment this row went out on, named. "Some shipment data" is not
     something anybody can make a decision about. */
  let segs=(r.shipSegments||[]).filter(s=>s&&s.shipId&&(s.units||0)>0);
  if(!segs.length&&r.shipId&&(r.ship||0)>0)segs=[{shipId:r.shipId,units:r.ship,date:r.sentDate||''}];
  const total=segs.reduce((a,s)=>a+(s.units||0),0)||(r.ship||0);
  document.getElementById('unsendList').innerHTML=segs.length
    ? segs.map(s=>`<div style="display:flex;justify-content:space-between;gap:12px;padding:4px 0;
        border-bottom:1px solid rgba(248,113,113,.18);font-size:12.5px;">
        <span style="font-family:var(--mono);font-weight:800;color:var(--text);">${esc(s.shipId)}</span>
        <span style="color:var(--text2);">${s.date?esc(String(s.date).slice(0,10)):'no date'}</span>
        <span style="font-family:var(--num);font-weight:800;color:#fca5a5;">${s.units} units</span>
      </div>`).join('')
      +`<div style="display:flex;justify-content:space-between;padding:7px 0 0;font-size:12.5px;font-weight:800;">
        <span style="color:var(--text);">${segs.length} shipment${segs.length===1?'':'s'}</span>
        <span style="font-family:var(--num);color:#fca5a5;">${total} units in total</span></div>`
    : `<div style="font-size:12.5px;color:var(--text2);">This row is marked sent but has no shipment ID recorded
         against it — so there is little to lose here, but it will still go back to unsent.</div>`;
  const also=[];
  if(r.sentDate)also.push('the sent date ('+String(r.sentDate).slice(0,10)+')');
  if(val==='In-Transit'||val==='Not Arrived')also.push('the received count ('+(r.rcvd||0)+' back to 0)');
  document.getElementById('unsendAlso').textContent=also.length?('Also cleared: '+also.join(' · ')):'';
  om('unsendModal');
}
function unsendCancel(){cm('unsendModal');_unsendCtx=null;renderPrep();}
async function unsendConfirm(){
  if(!_unsendCtx)return;
  const {id,val}=_unsendCtx;
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));
  _unsendCtx=null;cm('unsendModal');
  if(!r)return;
  const gone=(r.shipSegments||[]).map(s=>s.shipId).filter(Boolean).join(', ')||r.shipId||'none';
  const units=(typeof _sentOut==='function'?_sentOut(r):0)||r.ship||0;   /* r.ship read 0 on the FBA15MSC66QL rows */
  r._dirty=true;
  r.status=val;r.sent='No';r.sentDate='';r.ship=0;r.shipId='';r.allShipIds=[];r.shipSegments=[];
  // Reverting to a "not here / not counted" state clears the received count
  // too, so the row is fully back to its pre-arrival state.
  if(val==='In-Transit'||val==='Not Arrived'){r.rcvd=0;}
  renderPrep();
  if(!(await _saveOk(r))){toast('Didn’t save, so the shipment record is still there. Try again.','er');renderPrep();return;}   /* b713: it said erased either way */
  /* Named in the audit log, because this is the one action with no undo — if it
     turns out to have been wrong, this line is the only way back to the facts. */
  logAudit(`Shipment record erased — status reverted to ${val}`,
    `${r.sku||r.asin||''} · ${units} units · was on ${gone}`);
  renderPrep();
  toast(`Shipment record erased — ${units} unit${units===1?'':'s'} back to unsent`,'er');
}
let _ciCtx=null;
function countInOpen(id,sel,val){
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));
  if(!r)return;
  _ciCtx={id,val,prev:r.status,sel};
  sel.value=r.status;                                   // don't move until it is counted
  document.getElementById('countInWho').textContent=r.prod||r.sku||r.asin||'this row';
  document.getElementById('countInSub').textContent=
    [r.sku,r.oid?('order '+r.oid):'',r.sup].filter(Boolean).join(' · ');
  const exp=_dueUnits(r);   /* cancelled units are not coming */
  const q=document.getElementById('countInQty');
  q.value=exp||'';q.max='';
  const all=document.getElementById('countInAll');
  all.textContent=exp?('All '+exp):'—';
  all.style.display=exp?'':'none';
  om('countInModal');
  countInPreview();
  setTimeout(()=>{q.focus();q.select();},80);
}
function countInSet(){
  if(!_ciCtx)return;
  const r=rows.find(x=>x.uuid===String(_ciCtx.id)||String(x.id)===String(_ciCtx.id));
  const q=document.getElementById('countInQty');
  if(r&&q){q.value=_dueUnits(r);countInPreview();q.focus();q.select();}
}
function countInPreview(){
  if(!_ciCtx)return;
  const r=rows.find(x=>x.uuid===String(_ciCtx.id)||String(x.id)===String(_ciCtx.id));
  const box=document.getElementById('countInSay'),go=document.getElementById('countInGo');
  if(!r||!box)return;
  const exp=_dueUnits(r);
  const raw=(document.getElementById('countInQty')||{}).value;
  const n=parseInt(raw);
  const bad=!(n>=0)||raw==='';
  if(go){go.disabled=bad;go.style.opacity=bad?'.45':'1';}
  if(bad){box.innerHTML='<span style="color:var(--text2)">Type how many came out of the box.</span>';return;}
  if(n===0){box.innerHTML='<span style="color:#f87171;font-weight:700">Nothing arrived — so it is not in the warehouse.</span>'
    +'<div style="color:var(--text2);margin-top:3px">Leave the status where it is and raise an issue instead.</div>';
    if(go){go.disabled=true;go.style.opacity='.45';}return;}
  if(n<exp)box.innerHTML=`<span style="color:#fbbf24;font-weight:700">${n} of ${exp} counted in · ${exp-n} still outstanding.</span>`
    +'<div style="color:var(--text2);margin-top:3px">The shortfall stays on the row so it can be chased.</div>';
  else if(n>exp)box.innerHTML=`<span style="color:#60a5fa;font-weight:700">${n} counted in — ${n-exp} more than expected.</span>`
    +'<div style="color:var(--text2);margin-top:3px">Worth checking the invoice before it goes out.</div>';
  else box.innerHTML=`<span style="color:#4ade80;font-weight:700">All ${exp} counted in.</span>`;
}
function countInCancel(){cm('countInModal');_ciCtx=null;}
async function countInSave(){
  if(!_ciCtx)return;
  const {id,val}=_ciCtx;
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));
  const n=parseInt((document.getElementById('countInQty')||{}).value);
  if(!r||!(n>0)){toast('Enter how many were counted in','er');return;}
  if(n>=1e7){toast('That is a barcode, not a count. Type how many turned up.','er');const q=document.getElementById('countInQty');if(q){q.value=_dueUnits(r)||'';q.focus();q.select();}countInPreview();return;}   /* b710 */
  _ciCtx=null;
  cm('countInModal');
  if(n!==(parseInt(r.rcvd)||0))r.rcvdAt=new Date().toISOString();   /* the part-arrival clock starts here too */
  r.rcvd=n;_segUpClear(r);r.delivered='Yes';r.status=val;r._dirty=true;
  const _due=_dueUnits(r);
  if(!await _saveOk(r)){renderPrep();renderStats();return;}
  logAudit('Counted in',`${r.sku||r.asin||''} — ${n} of ${_due} · status ${val}`);
  renderPrep();renderStats();
  toast(`${n} counted in${n<_due?` · ${_due-n} still outstanding`:''}`,n<_due?'er':'ok');
}
function handleStatusChange(id,sel){
  const val=sel.value;
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));
  if(!r)return;
  const prevStatus=r.status;
  /* Nothing is in the warehouse until somebody has counted it. */
  if((val==='In Warehouse'||val==='Delivered')&&!(parseInt(r.rcvd)>0)){
    countInOpen(id,sel,val);
    return;
  }
  // Only unarchive if the row hasn't been sent — sent rows stay archived permanently
  if(r.archived&&r.sent!=='Yes'&&r.status!=='Sent to Amazon'){r.archived=false;}
  else if(r.archived&&(r.sent==='Yes'||r.status==='Sent to Amazon')){
    // Don't allow status changes on sent+archived rows
    sel.value=r.status;
    toast('This row has been sent and archived — it cannot be edited','er');
    return;
  }
  // Use the row's actual local id for DOM element / debounce keys (the <tr>
  // element id is row-<localId>), while the row itself was resolved via the
  // unique uuid passed in — this prevents local-id collisions from saving the
  // wrong row.
  const domKey=r.id;
  const saveKey='save_'+(r.uuid||r.id);
  if(val==='Sent to Amazon'&&remainingToShip(r)<=0&&segmentsSentTotal(r)>0){
    // All sendable units are already in shipments (e.g. after the expected qty was
    // corrected to even out). Selecting "Sent to Amazon" should just finalise the
    // row — opening the send modal here would have nothing to send and would bounce
    // the dropdown back to the previous status (the bug being fixed).
    sel.value=r.status;
    markFullySent(r.uuid||r.id);
    return;
  }
  if(val==='Sent to Amazon'||val==='Part Sent'){
    sel.value=r.status;
    // Open the shared send modal. 'Part Sent' = partial (asks for a quantity),
    // 'Sent to Amazon' = send all remaining. Same code path is reused by the
    // "↗ Send more" button on already-Part-Sent rows (see sendMore / openSendModal).
    openSendModal(r,val==='Part Sent');
  }else if((r.status==='Sent to Amazon'||r.status==='Part Sent')&&val!=='Sent to Amazon'&&val!=='Part Sent'){
    /* This wipes sentDate, ship, shipId, allShipIds and shipSegments — and the
       prep row is the ONLY place that history lives. It used to happen on one
       click of a dropdown with nothing said. Ask, and name what is going. */
    sel.value=r.status;
    unsendOpen(r.uuid||r.id,val);
    return;
  }else{
    r._dirty=true;
    r.status=val;
    if(val==='In Warehouse'&&(!r.rcvd||r.rcvd===0))r.rcvd=_dueUnits(r);
    // Reverse an accidental "In Warehouse"/All-Arrived: if we're leaving
    // In Warehouse for a status that means "not counted in yet" and the
    // received qty was auto-filled to expected, clear it back to 0.
    if(prevStatus==='In Warehouse'&&(val==='Delivered'||val==='In-Transit'||val==='Not Arrived')&&r.rcvd===r.exp&&r.exp>0){
      /* The unsend gate above is keyed on STATUS, so a row that has shipped but
         is parked on "In Warehouse" slips past it and lands here — where the
         received count was zeroed with the shipment left attached. Send it
         through the proper one-way-door dialog instead. */
      if(_sentOut(r)>0){sel.value=r.status;unsendOpen(r.uuid||r.id,val);return;}
      r.rcvd=0;
      debounce(saveKey,()=>{saveRow(r);},300);
      logAudit('Status',val+' (received reset)');
      renderPrep();
      return;
    }
    debounce(saveKey,()=>{saveRow(r);},300);
    logAudit('Status',val);
    // Update row class in-place without full re-render
    const tr=document.getElementById('row-'+domKey);
    if(tr){
      const hasIssue=claims.some(cl=>(cl.prepRowId===(r.uuid||String(r.id))||cl.prepRowId===r.id)&&cl.cst!=='Resolved');
      const newClass=hasIssue?'st-issue':
        val==='Sent to Amazon'?'row-sent':
        val==='Part Sent'?'st-partsent':
        val==='In Warehouse'?'st-warehouse':
        val==='Delivered'?'st-delivered':
        val==='Issue'?'st-issue':'';
      tr.className='';
      if(newClass)tr.classList.add(newClass);
      // Update the select to show new value
      sel.value=val;
    } else {
      renderPrep();
    }
  }
}

// Flush all pending debounced saves before re-rendering
function flushPending(){
  Object.keys(_debTimers).forEach(key=>{
    if(_debTimers[key]){
      clearTimeout(_debTimers[key]);
      delete _debTimers[key];
    }
  });
  // Force save any dirty rows
  rows.forEach(r=>{if(r._dirty){r._dirty=true;saveRow(r);}});
}

/* The rows actually on screen. This used to re-run its own filter — status and
   search only — missing the archived split, the Issues filter and the Late
   filter that the renderer applies. It reported 743 where the sheet showed 33.
   There is one list now and the renderer owns it. */
function getFilteredRows(){
  /* b713: the search hides rows without redrawing, so _prepShown still held all of them — "select all" after a search ticked
     103 rows with 8 showing, and All Arrived booked in the lot */
  if(_prepShown&&_prepShown.length){const q0=((document.getElementById('prepSrch')||{}).value||'').trim().toLowerCase();
    return q0?_prepShown.filter(r=>_prepMatch(r,q0)):_prepShown.slice();}
  // nothing drawn yet (first paint) — fall back, still excluding archived
  const q=((document.getElementById('prepSrch')||{}).value||'').trim().toLowerCase();
  const st=(document.getElementById('prepStF')||{}).value||'';
  return rows.filter(r=>{
    if(_showArchived?!r.archived:r.archived)return false;
    if(st&&!_stMatches(r,st))return false;
    if(q&&!_prepMatch(r,q))return false;
    return true;
  });
}
const _debTimers={};
function debounce(key,fn,delay=400){
  clearTimeout(_debTimers[key]);
  _debTimers[key]=setTimeout(fn,delay);
}

// ── CONFIRM MODAL ─────────────────────────────────────────────────────────────
let _confirmCb=null;
/* The box wears a bin because most callers are deletions. One that is not —
   a preview, or a tidy-up that moves text rather than removing it — says so:
   a bin on a read-only list reads as "this is about to delete something". */
function showConfirm(title,text,cb,opts){
  opts=opts||{};
  const _i=document.getElementById('confirmIco');if(_i)_i.textContent=opts.icon||'🗑️';
  const _ok=document.getElementById('confirmOkBtn');
  if(_ok){_ok.textContent=opts.ok||'Confirm';_ok.style.display=opts.hideOk?'none':'';}
  const _cx=document.querySelector('#confirmModal .btn-cancel');
  if(_cx)_cx.textContent=opts.cancel||'Cancel';
  document.getElementById('confirmTitle').textContent=title;
  /* Jack, 7 Sep: the box showed "<b>60 × Tea &amp; Biscuits Hamper</b><br>" as
     letters. Our own emphasis and line breaks render; anything else is text. */
  const _ct=document.getElementById('confirmText'),_t=String(text||'');
  if(/<(b|br|i|u)\b[^>]*>/.test(_t))_ct.innerHTML=_t.replace(/\n/g,'<br>');else _ct.textContent=_t;
  _confirmCb=cb;
  om('confirmModal');
}
function confirmOk(){
  cm('confirmModal');
  if(_confirmCb)_confirmCb();
  _confirmCb=null;
}
let _selectedIds=(()=>{try{return new Set(JSON.parse(sessionStorage.getItem('bulkSel')||'[]'));}catch(e){return new Set();}})(); // survives re-renders AND a hard refresh (same tab)

function getSelectedRows(){
  return Array.from(_selectedIds);
}
function updateBulkUI(){
  try{sessionStorage.setItem('bulkSel',JSON.stringify([..._selectedIds]));}catch(e){}
  const selected=_selectedIds.size;
  try{cntTodayPaint();}catch(e){}   /* b710 */
  const bulkEl=document.getElementById('bulkActions');
  const countEl=document.getElementById('bulkCount');
  if(selected>0){
    bulkEl.style.display='flex';
    /* b713: ticks kept through a search are on purpose (search, tick, search, tick) — but say so, the buttons act on them too */
    let _hid=0;try{const on=new Set(getFilteredRows().map(r=>String(r.uuid||r.id)));_hid=[..._selectedIds].filter(k=>!on.has(String(k))).length;}catch(e){}
    if(countEl){countEl.textContent=selected+' selected'+(_hid?` · ${_hid} not showing`:'');countEl.title=_hid?'Ticked earlier and hidden by the search or a filter. The buttons act on these too.':'';}
  }else{bulkEl.style.display='none';}
}
function toggleSelectAll(checked){
  if(checked){
    getFilteredRows().forEach(r=>_selectedIds.add(r.uuid||r.id));
  }else{
    _selectedIds.clear();
  }
  // Update visible checkboxes
  document.querySelectorAll('.bulk-check').forEach(c=>{
    const rk=c.getAttribute('data-rk');
    c.checked=_selectedIds.has(rk);
  });
  updateBulkUI();
}
function doBulkAction(){
  const action=document.getElementById('bulkActionDropdown').value;
  if(!action)return;
  // Block Sent to Amazon via bulk dropdown — must use Stamp ID button instead
  if(action==='Sent to Amazon'){
    toast('Use "Stamp ID" to send to Amazon — Shipment ID is required','er');
    document.getElementById('bulkActionDropdown').value='';
    return;
  }
  /* Jack, 29 Oct: on rows that are on a shipment, "In Warehouse" is nearly always "they went on the wrong
     shipment" — offer the move first */
  if(action==='In Warehouse'&&!window.__bulkUnsendOk){
    const _on=getSelectedRows().map(id=>rows.find(x=>x.uuid===String(id)||String(x.id)===String(id))).filter(r=>r&&(r.sent==='Yes'||_sentOut(r)>0));
    if(_on.length){const _ids=[...new Set(_on.flatMap(r=>normaliseSegments(r).map(s=>s.shipId)).filter(Boolean))];
      _bulkUnsendAsk(_on.length,_ids,()=>{window.__bulkUnsendOk=true;try{doBulkAction();}finally{window.__bulkUnsendOk=false;}});return;}
  }
  const selected=getSelectedRows();
  /* b700: "Issue" on a part-sent row took the units already at Amazon off the Shipments page and the sent totals */
  const _kept=[],_sv=[];
  selected.forEach(id=>{
    const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));
    if(r&&action!=='In Warehouse'&&action!=='Part Sent'&&_sentOut(r)>0){_kept.push(r.sku||r.asin||'');return;}
    if(r){
      r.status=action;
      if(action==='In Warehouse'){
        if(!r.rcvd||r.rcvd===0)r.rcvd=_dueUnits(r);
      }
      // Reverting to In Warehouse from Sent to Amazon — clear shipment data
      /* 29 Oct (FBA15MSC66QL): this cleared the number but left the shipment record, so the next bulk ship
         added nothing and 12 rows read "0 shipped" against 120 units. Clear both, like the single-row undo. */
      if(action==='In Warehouse'&&(r.sent==='Yes'||_sentOut(r)>0)){
        const _gone=normaliseSegments(r).map(s=>s.shipId).filter(Boolean).join(', ')||r.shipId||'none',_units=_sentOut(r);
        r.sent='No';r.sentDate='';r.ship=0;r.shipId='';r.allShipIds=[];r.shipSegments=[];
        try{logAudit('Shipment record erased — status reverted to In Warehouse',`${r.sku||r.asin||''} · ${_units} units · was on ${_gone} (bulk)`);}catch(e){}
      }
      r._dirty=true;_sv.push(r);logAudit('Bulk Status Update',r.sku);
    }
  });
  clearBulkSelect();renderPrep();
  _bulkSave(_sv,'Set Status').then(bad=>{const n=_sv.length-bad;if(n>0&&!_kept.length)toast(`${n} row${n!==1?'s':''} updated`);});
  if(_kept.length)showConfirm(`${_kept.length} row${_kept.length===1?' was':'s were'} left as ${_kept.length===1?'it is':'they are'}`,
    `Units from ${_kept.length===1?'this row are':'these rows are'} already on a shipment, so the status can't be changed in bulk: ${_kept.map(x=>esc(x)).join(' · ')}. Use the status box on the row itself.${_sv.length?` The other ${_sv.length} ${_sv.length===1?'was':'were'} updated.`:''}`,()=>{},{icon:'⚠',ok:'OK',cancel:'Close'});
}
function clearBulkSelect(){
  _selectedIds.clear();
  document.querySelectorAll('.bulk-check').forEach(c=>c.checked=false);
  document.getElementById('selectAll').checked=false;
  updateBulkUI();
  document.getElementById('bulkActionDropdown').value='';
  const sid=document.getElementById('bulkShipId');if(sid)sid.value='';
  const sty=document.getElementById('bulkShipType');if(sty)sty.value='Standard';   /* b712: DG stayed picked for the next shipment */
}

// ── SHIPMENT ID MODAL ─────────────────────────────────────────────────────────
let _shipIdCallback=null;
/* b700 (Jack, 20 Dec — "any ASINs put in an oversized shipment by my UK staff are saved and remembered … it saves
   a click"): no new table — the answer is already in the rows. Every shipment this ASIN has gone on carries the
   type staff chose, so the popup opens on the type it USUALLY went as (a tie goes to the latest one). A row that
   has already shipped keeps its own type. She can still change it, and whatever she picks is what is remembered
   next time. Keepa has no size label (checked 20 Dec) — staff's own choices are the record. */
let _shipTypeWhy='';
function shipTypeFor(r){
  _shipTypeWhy='';
  if(!r)return 'Standard';
  try{
    if(normaliseSegments(r).length&&r.shipType)return r.shipType;
    if(!r.asin)return r.shipType||'Standard';
    const n={},last={};
    rows.forEach(x=>{if(x===r||x.asin!==r.asin)return;
      normaliseSegments(x).forEach(sg=>{const t=sg.type||x.shipType||'Standard',d=String(sg.date||'');
        n[t]=(n[t]||0)+1;if(!last[t]||d>last[t].d)last[t]={d,id:sg.shipId};});});
    const ks=Object.keys(n);if(!ks.length)return r.shipType||'Standard';
    ks.sort((a,b)=>(n[b]-n[a])||(last[b].d>last[a].d?1:-1));
    const t=ks[0];
    if(t!=='Standard'){const tot=ks.reduce((a,k)=>a+n[k],0);
      _shipTypeWhy=t+' — remembered: this product went as '+t+' on '+n[t]+' of its last '+tot+' shipment'+(tot===1?'':'s')+' (latest '+last[t].id+'). Change it if this one is different.';}
    return t;
  }catch(e){return r.shipType||'Standard';}
}
let _pendingPrepRender=false;
function showShipIdModal(title,desc,defaultType,callback,isPartial,maxUnits){
  document.getElementById('shipIdModalTitle').textContent=title;
  document.getElementById('shipIdModalDesc').textContent=desc;
  const inp=document.getElementById('shipIdModalInput');
  inp.value='';
  inp.style.borderColor='';                       // clear any prior red error border
  inp.placeholder='e.g. FBA15LPFRNPN';
  inp.oninput=function(){this.value=this.value.toUpperCase();}; // restore uppercasing
  const typeFi=document.getElementById('shipIdModalType').closest('.fi');
  if(typeFi)typeFi.style.display='';              // restore type field (editClaimNote hides it)
  document.getElementById('shipIdModalType').value=defaultType||'Standard';
  {const sel=document.getElementById('shipIdModalType');let why=document.getElementById('shipIdTypeWhy');
    if(!why&&sel){why=document.createElement('div');why.id='shipIdTypeWhy';why.style.cssText='font-size:11px;color:var(--accent);margin-top:4px;line-height:1.4;';sel.parentElement.appendChild(why);}
    if(why){why.textContent=(_shipTypeWhy&&sel.value!=='Standard')?_shipTypeWhy:'';}
    _shipTypeWhy='';
    if(sel)sel.onchange=function(){const w=document.getElementById('shipIdTypeWhy');if(w)w.textContent='';};}
  // Show/hide partial units field
  const partialRow=document.getElementById('shipIdPartialRow');
  const partialInp=document.getElementById('shipIdPartialUnits');
  if(partialRow){
    partialRow.style.display=isPartial?'flex':'none';
    if(partialInp){partialInp.value='';partialInp.style.borderColor='';partialInp.max=maxUnits||999;partialInp.placeholder=maxUnits>0&&maxUnits<9999?`1–${maxUnits} units`:'How many units';}
  }
  /* b700 (Jack, 20 Dec): boxes asked for HERE — All Shipped / Partial Send had no box field, so every Prep Sheet
     shipment meant a second trip to the Shipments page (Becki typed boxes on the row ~41 times in 52 days).
     Not on the move-rows use of this popup. */
  const bxRow=document.getElementById('shipIdBoxesRow'),bxIn=document.getElementById('shipIdModalBoxes');
  if(bxRow&&bxIn){
    bxRow.style.display=/^Move /.test(String(title||''))?'none':'';
    bxIn.value='';delete bxIn.dataset.touched;
    const bh=document.getElementById('shipIdBoxesHint');if(bh)bh.textContent='Fill it in now and there is no trip to the Shipments page.';
    inp.oninput=function(){this.value=this.value.toUpperCase();
      const c=_cleanShipId(this.value);
      if(c.ok&&shipBoxes[c.id]>0){if(!bxIn.dataset.touched)bxIn.value=shipBoxes[c.id];
        if(bh)bh.textContent='This shipment already has '+shipBoxes[c.id]+' box'+(shipBoxes[c.id]===1?'':'es')+' — change it only if these rows add boxes.';}
      else if(bh){if(!bxIn.dataset.touched)bxIn.value='';bh.textContent='Fill it in now and there is no trip to the Shipments page.';}
    };
  }
  _shipIdCallback=callback;
  om('shipIdModal');
  setTimeout(()=>{const el=document.getElementById('shipIdModalInput');if(el)el.focus();},120);
}
function confirmShipIdModal(){
  /* 23 Oct 2026: "SHIPMENT ID: FBA15M720K7G" was saved as the ID — cleaned, or refused */
  const _cs=_cleanShipId(document.getElementById('shipIdModalInput').value);
  if(document.getElementById('shipIdModalInput').value.trim()&&!_cs.ok){toast('That isn\u2019t an FBA shipment ID — it looks like FBA15 and 7 letters/numbers','er');return;}
  const id=_cs.id;
  const type=document.getElementById('shipIdModalType').value;
  if(!id){document.getElementById('shipIdModalInput').style.borderColor='var(--red)';return;}
  // Detect partial mode from the partial row's actual visibility (robust —
  // the old .closest('[style*="flex"]') check could miss/throw, which made the
  // confirm silently no-op on the first click and only work on a retry).
  const partialRow=document.getElementById('shipIdPartialRow');
  const partialInp=document.getElementById('shipIdPartialUnits');
  const isPartialMode=partialRow&&partialRow.style.display!=='none';
  /* b712: the units are checked BEFORE the pop-up shuts. It used to shut first, so a blank or a wrong number lost the
     shipment ID and boxes just typed, and too many was quietly cut down to what was left */
  let partialUnits=null;
  if(isPartialMode&&partialInp){
    const raw=String(partialInp.value).trim(),max=parseInt(partialInp.max)||0;
    const stop=m=>{partialInp.style.borderColor='var(--red)';partialInp.focus();toast(m,'er');};
    partialInp.style.borderColor='';
    if(!/^\d+$/.test(raw)||!(+raw>0)){stop('Type how many units are going');return;}
    if(max>0&&max<9999&&+raw>max){stop('Only '+max+' available to send. Change the number.');return;}
    partialUnits=+raw;
  }
  {const b=document.getElementById('shipIdModalBoxes'),br=document.getElementById('shipIdBoxesRow');
    if(b&&br&&br.style.display!=='none'&&(+b.value>999||+b.value<0)){toast('Check the box count','er');b.focus();return;}}
  // Capture the callback locally BEFORE clearing/closing so nothing can race
  // it to null between close and invocation.
  const cb=_shipIdCallback;
  _shipIdCallback=null;
  cm('shipIdModal');
  /* b700: the box count typed in the popup — set before the callback (which saves the shipment's type row)
     and saved again after it, so neither order can drop it. A blank field changes nothing. */
  const _bxRow=document.getElementById('shipIdBoxesRow'),_bxIn=document.getElementById('shipIdModalBoxes');
  const _bx=(_bxRow&&_bxRow.style.display!=='none'&&_bxIn&&_bxIn.value.trim()!=='')?Math.max(0,parseInt(_bxIn.value)||0):null;
  _bxWait=_bx!=null&&_bx>0?{id,n:_bx,type}:null;   /* b713: "No, go back" kept the count on a shipment that was never made */
  if(cb)cb(id,type,partialUnits);
  if(_bxWait&&(rows||[]).some(r=>normaliseSegments(r).some(s=>s.shipId===id)))_bxTake(id);
}
// Allow Enter key inside modal input to confirm — deferred so DOM is ready
// ── ROW TOOLTIP ──────────────────────────────────────────────────────────────
/* Amazon titles are a brand and model followed by a paragraph of specs.
   "DJI Mini 4K, Drone with Camera 4K Professional, Under 249 g, 3-Axis Gimbal…"
   — everything from the third comma on is noise. Cut at a real boundary rather
   than at character 27, so the name always ends on a whole word. */
function shortTitle(t){
  t=(t||'').trim();
  if(t.length<=74)return esc(t);
  const cut=t.slice(0,88);
  let i=Math.max(cut.lastIndexOf(', '),cut.lastIndexOf(' – '),cut.lastIndexOf(' - '),cut.lastIndexOf(' ('));
  if(i<22)i=cut.lastIndexOf(' ');
  if(i<22)i=42;
  return esc(t.slice(0,i).replace(/[,\-–(\s]+$/,''))+'<span class="s-more">…</span>';
}
function showRowTip(e,el){
  const tip=el.getAttribute('data-tip');
  if(!tip)return;
  let div=document.getElementById('_rowTip');
  if(!div){div=document.createElement('div');div.id='_rowTip';
    /* A 90-character product name on ONE line ran off the side of the screen
       and had to be read like a ticker. It wraps into a block now. */
    div.style.cssText='position:fixed;z-index:9999;background:#1e293b;border:1px solid rgba(96,165,250,.4);color:#e2e8f0;font-size:11.5px;line-height:1.45;padding:7px 11px;border-radius:6px;pointer-events:none;white-space:normal;max-width:330px;box-shadow:0 4px 12px rgba(0,0,0,.4);';
    document.body.appendChild(div);}
  div.textContent=tip;
  div.style.display='block';
  /* measure AFTER the text is in, or a wrapped tip is placed off the bottom */
  const w=div.offsetWidth,h=div.offsetHeight;
  const x=Math.min(e.clientX+14,window.innerWidth-w-8);
  const y=(e.clientY-h-10)<4?(e.clientY+18):(e.clientY-h-10);
  div.style.left=Math.max(8,x)+'px';
  div.style.top=Math.min(y,window.innerHeight-h-8)+'px';
}
function hideRowTip(){
  const div=document.getElementById('_rowTip');
  if(div)div.style.display='none';
}
/* Jack, 10 Sep: a Prep Sheet product tooltip was still floating over the
   Lavarion Purchases page — the row under the mouse was re-rendered or the
   page changed, so no mouseleave ever fired. Anything that moves the page
   hides it. */
['scroll','wheel','click','keydown','touchstart'].forEach(ev=>document.addEventListener(ev,hideRowTip,true));
document.addEventListener('mouseout',e=>{if(!e.relatedTarget)hideRowTip();});
document.addEventListener('DOMContentLoaded',()=>{
  const inp=document.getElementById('shipIdModalInput');
  if(inp){
    inp.addEventListener('keydown',e=>{
      if(e.key==='Enter'){e.preventDefault();confirmShipIdModal();}
      if(e.key==='Escape'){cm('shipIdModal');_shipIdCallback=null;}
    });
  }
});

// ── PER-ROW: ALL ARRIVED ──────────────────────────────────────────────────────
/* Jack, 22 Dec: one press, no Confirm — and Undo for a few seconds. Undo puts back everything the press changed
   (a save can also clear a flag or an answer), and refuses if somebody has moved the row on since. */
const _arrAt={};
const _arrSnap=r=>{const o={};Object.keys(r).forEach(k=>{if(k[0]!=='_'&&typeof r[k]!=='function')o[k]=JSON.stringify(r[k]);});return o;};
/* puts back every field the press changed. A row somebody has moved on since is left alone. */
async function _arrUndo(list){
  const back=[],moved=[];
  list.forEach(({key,before,after})=>{
    const x=rows.find(y=>(y.uuid||y.id)===key);if(!x)return;
    const now=_arrSnap(x);
    if(['rcvd','status','ship','sent','shipSegments','cancelledQty'].some(k=>now[k]!==after[k])){moved.push(x);return;}
    Object.keys(Object.assign({},before,after)).forEach(k=>{
      if(before[k]===after[k]||now[k]!==after[k])return;
      if(before[k]===undefined)delete x[k];else x[k]=JSON.parse(before[k]);});
    x._dirty=true;back.push(x);});
  if(!back.length){toast(moved.length>1?'These rows have changed since — nothing undone':'This row has changed since — nothing undone','er');return;}
  renderPrep();
  const bad=await _bulkSave(back,'Undo');
  if(bad<back.length){back.forEach(x=>logAudit('Undo All Arrived',`${x.sku} — back to ${x.rcvd||0} received`));renderPrep();
    toast(back.length===1?`Undone — ${back[0].rcvd||0} received`:`Undone — ${back.length-bad} rows back as they were${moved.length?` · ${moved.length} changed since, left alone`:''}`);}
}
function _arriveNow(r,status,said,logIt){
  const before=_arrSnap(r),key=r.uuid||r.id;_arrAt[key]=Infinity;
  r.rcvd=_dueUnits(r);_segUpClear(r);r.status=status;r._dirty=true;
  if(status==='In Warehouse'||/short|missing|not arrived/i.test(r.issueType||'')){r.issueType='';r.issueQty=0;}
  renderPrep();
  return _saveThen(r,()=>{
    logIt();renderPrep();const after=_arrSnap(r);
    toastUndo(said,()=>_arrUndo([{key,before,after}]),8);
  }).finally(()=>{_arrAt[key]=Date.now();});   /* counted from when the page has caught up, not from the press */
}
function doAllArrived(id){
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));if(!r)return;
  if(Date.now()-(_arrAt[r.uuid||r.id]||0)<900)return;   /* a double click is one press */
  // Toggle: if already all arrived, undo it
  /* Both halves of this toggle used to ignore shipments entirely: one click
     relabelled a row that was out the door as "In Warehouse", and a second
     click zeroed its received count while the FBA segments stayed attached.
     Two clicks of one button produced the impossible row. */
  /* Jack, 22 Dec (Logitech G432: 10 ordered, 5 arrived and went, then the other 5 turned up): the tick refused
     with "undo the send first" — the opposite of what he wanted. On a part-sent row with units still to come,
     the tick now books in THE REST. What already went stays exactly as it is. */
  if(_sentOut(r)>0&&(parseInt(r.rcvd)||0)<_dueUnits(r)){
    const had=parseInt(r.rcvd)||0,want=_dueUnits(r),rest=want-had,out=_sentOut(r);
    _arriveNow(r,'Part Sent',`${rest} more booked in — ${want-out} ready to send`,
      ()=>logAudit('Rest arrived',`${r.sku} — received ${had} → ${want}; ${out} already sent, ${want-out} here to send`));
    return;
  }
  if(_sentOut(r)>0&&remainingToShip(r)>0){
    toast(`All ${r.rcvd} are booked in — ${remainingToShip(r)} here ready to send. Press Send, or tick the row into your next shipment.`);
    return;
  }
  if(_sentOut(r)>0){
    const ids=(r.allShipIds&&r.allShipIds.length?r.allShipIds:[r.shipId]).filter(Boolean).join(', ');
    toast(`${_sentOut(r)} unit${_sentOut(r)===1?'':'s'} are already on ${ids||'a shipment'} — undo the send first (↺), then change what arrived`,'er');
    return;
  }
  if(r.rcvd===_dueUnits(r)&&r.status==='In Warehouse'){
    showConfirm('Undo All Arrived?','Resets Qty Received to 0 and Status back to In-Transit.',()=>{
      r.rcvd=0;r.status='In-Transit';
      r._dirty=true;renderPrep();_saveThen(r,()=>{logAudit('Undo All Arrived',r.sku);toast('All Arrived undone — '+r.sku.split('_')[0]);});
    });
  }else{
    const want=_dueUnits(r),had=parseInt(r.rcvd)||0;
    if(want<=0){toast('Nothing is due on this row — every unit is cancelled','er');return;}
    const go=()=>_arriveNow(r,'In Warehouse',`${want} arrived — ${String(r.prod||r.sku||'').slice(0,40)}`,()=>logAudit('All Arrived',r.sku));
    /* still asks when the press would wipe something somebody typed */
    const _iss=(r.issueType||'').trim();
    if(_iss||had>want||r.status==='Returned'){
      showConfirm(_iss?`Clear “${_iss}” and book all ${want} in?`:had>want?`Book in ${want}, not ${had}?`:`Book all ${want} back in?`,
        _iss?`This row has an issue on it (${_iss}${parseInt(r.issueQty)?' × '+parseInt(r.issueQty):''}). Booking all ${want} in clears it.`
        :had>want?`This row says ${had} arrived, but only ${want} are due. The tick would set it to ${want}.`
        :'This row is marked Returned. The tick puts it back In Warehouse.',go,{icon:'✈',ok:`Yes, book in ${want}`,cancel:'Cancel'});
      return;
    }
    go();
  }
}

// ── PER-ROW: ALL SHIPPED ──────────────────────────────────────────────────────
function doAllShipped(id){
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));if(!r)return;
  /* Nothing booked in? Ask. This used to quietly set received = expected, which
     is how stock got shipped that the app had no record of receiving. */
  if((!r.rcvd||r.rcvd===0)&&!r._sendOk){
    const want=_dueUnits(r);
    /* This reached for LV3.confirmBox, which is not on LV3's API — so it threw
       every single time and fell through to the browser's own confirm() box.
       The guard worked; the dialog nobody wanted was the one they always got.
       showConfirm is this page's dialog and is right here. */
    showConfirm('Nothing has been booked in yet',
      `This row still shows 0 of ${want} received. Shipping it records all ${want} as arrived and sent in one go. `
      +`If the stock is here that is fine — confirm and carry on. If it is not, count it in first, then send.`,
      ()=>{r._sendOk=true;doAllShipped(id);});   /* received is raised by the send itself — backing out of the ID box used to leave it filled in */
    return;
  }
  if(!r._gatedOk&&/gated/i.test(String(r.issueType||''))&&remainingToShip(r)>0){_askGated([r],'',()=>{r._gatedOk=true;try{doAllShipped(id);}finally{delete r._gatedOk;}});return;}
  delete r._sendOk;
  const remaining=remainingToShip(r);
  const alreadyOut=segmentsSentTotal(r);
  if(_noneToSend(r)){toast('Nothing to send on this row — every unit is held as an issue or cancelled','er');return;}
  // Nothing left to ship — already fully accounted for across its shipments.
  if(remaining<=0&&alreadyOut>0){
    /* b700: the rest has not arrived yet — this used to flip the row to "Sent to Amazon" and say
       "already fully shipped", and the heal flipped it back to Part Sent a moment later */
    const _owe=(typeof _owedUnits==='function')?_owedUnits(r):0;
    if(_owe>0){toast(`${alreadyOut} sent, ${_owe} still to arrive — press “+${_owe} in” when ${_owe===1?'it comes':'they come'}, then send ${_owe===1?'it':'them'}`);return;}
    if(r.status!=='Sent to Amazon'){r.status='Sent to Amazon';r.sent='Yes';r._dirty=true;saveRow(r);renderPrep();}
    toast('Already fully shipped — '+r.sku.split('_')[0]);
    return;
  }
  const finalise=(shipId,type)=>{
    addSegment(r,shipId,remaining>0?remaining:sendableQty(r),type);
    _stampSent(r,shipId);
    r._dirty=true;renderPrep();
    const _q=remaining>0?remaining:sendableQty(r);
    _saveThen(r,()=>{logAudit('All Shipped',`${r.sku} → ${shipId} (${_q}u)`);
      const _o=_owedUnits(r);toast(_o>0?`${remaining} sent ✓ — ${_o} still to arrive`:'All shipped ✓ — '+r.sku.split('_')[0]);});
  };
  // PART-SENT ROW: the remaining units are going out in a SEPARATE shipment, so
  // we must ask for a NEW Shipment ID rather than silently reusing the original
  // one (which would wrongly merge yesterday's units into today's shipment).
  if(alreadyOut>0&&remaining>0){
    const prior=normaliseSegments(r).map(s=>`${s.shipId} (${s.units}u)`).join(', ');
    showShipIdModal(
      'Ship Remaining Units — New Shipment ID',
      `${alreadyOut} unit${alreadyOut!==1?'s':''} already shipped under: ${prior}. Enter a NEW FBA ID for the remaining ${remaining} unit${remaining!==1?'s':''}.`,
      shipTypeFor(r),
      (shipId,type)=>{
        if(normaliseSegments(r).some(s=>s.shipId===shipId)){
          // Same ID re-used: warn but allow — merges into that shipment's segment.
          showConfirm('Reuse the same Shipment ID?',
            `${shipId} already holds units from this SKU. Sending the remaining ${remaining} unit${remaining!==1?'s':''} to it will combine them under one shipment. Use a different ID to keep them separate.`,
            ()=>finalise(shipId,type));
          return;
        }
        finalise(shipId,type);
      }
    );
    return;
  }
  // FRESH ROW (no shipment yet): send everything under one new ID.
  showShipIdModal('All Shipped — Enter Shipment ID','No Shipment ID on this row yet. Enter the FBA ID to confirm.',shipTypeFor(r),(shipId,type)=>{
    finalise(shipId,type);
  });
}

// ── BULK: ALL ARRIVED ─────────────────────────────────────────────────────────
async function doBulkAllArrived(){
  const selected=getSelectedRows();
  if(!selected.length){toast('No rows selected','er');return;}
  let _part=0,_left=0;const _sv=[],_held=[],_u=[];
  selected.forEach(id=>{
    const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));
    if(!r)return;
    /* b700: a row with units already on a shipment keeps its shipment status. This used to set every
       ticked row to In Warehouse — a fully sent row read as still on the shelf */
    const _out=_sentOut(r),had=parseInt(r.rcvd)||0,due=_dueUnits(r);
    if(due<=0||(_out>0&&had>=due)||(had===due&&r.status==='In Warehouse'&&!r.issueType)){_left++;return;}
    /* b701: Damaged, Returned, or more in than are due — somebody typed that. The bulk press wiped it without a word. */
    if((r.issueType||'').trim()||had>due||r.status==='Returned'){_held.push(r);return;}
    const key=r.uuid||r.id;_u.push({key,before:_arrSnap(r),r});
    r.rcvd=due;_segUpClear(r);
    if(_out>0){r.status='Part Sent';_part++;}else r.status='In Warehouse';
    r._dirty=true;_sv.push(r);
  });
  clearBulkSelect();
  _held.forEach(r=>_selectedIds.add(r.uuid||r.id));
  renderPrep();try{updateBulkUI();}catch(e){}
  if(_held.length)showConfirm(`${_held.length} row${_held.length===1?'':'s'} left alone`,
    `${_held.map(r=>`${r.sku||r.asin||''} (${(r.issueType||'').trim()||(r.status==='Returned'?'Returned':`${r.rcvd} in, ${_dueUnits(r)} due`)})`).join(' · ')}. ${_held.length===1?'It has':'They have'} something noted already, so ${_held.length===1?'it is':'they are'} still ticked. If it did all arrive, press the arrived tick on the row.`,
    ()=>{},{icon:'⚠',ok:'OK',hideOk:true,cancel:'Close'});
  if(!_sv.length){if(!_held.length)toast('Nothing to book in — these rows are already in or sent');return;}
  const bad=await _bulkSave(_sv,'Booking in');
  const ok=_u.filter(x=>!_selectedIds.has(x.key));
  if(bad>=_sv.length)return;
  ok.forEach(x=>{const r=rows.find(y=>(y.uuid||y.id)===x.key)||x.r;x.after=_arrSnap(r);
    logAudit('Bulk All Arrived',r.sku+(_sentOut(r)>0?` — rest booked in, ${_sentOut(r)} already sent`:''));});
  renderPrep();
  toastUndo(`✈ ${ok.length} row${ok.length!==1?'s':''} booked in`+(_part?` (${_part} part-sent, rest now ready to send)`:'')+(_left?` · ${_left} already in or sent, left alone`:''),
    ()=>_arrUndo(ok.map(({key,before,after})=>({key,before,after}))),10);
}

// ── BULK: ALL SHIPPED ─────────────────────────────────────────────────────────
function doBulkAllShipped(){
  const selected=getSelectedRows();
  if(!selected.length){toast('No rows selected','er');return;}
  showShipIdModal(
    `All Shipped — ${selected.length} Row${selected.length!==1?'s':''}`,
    `Enter one Shipment ID to stamp across all ${selected.length} selected row${selected.length!==1?'s':''}.`,
    'Standard',
    (shipId,type)=>_askZeroIn(selected,shipId,()=>{
      const _skipped=[],_sv=[],_held=[];
      selected.forEach(id=>{
        const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));
        if(r){
          /* nothing left to send and not on this shipment: it is on another one — stamping it here only
             wrote "→ <ID>" into the log and moved its sent date (29 Oct) */
          if(remainingToShip(r)<=0&&_sentOut(r)>0&&!normaliseSegments(r).some(s=>s.shipId===shipId)){_skipped.push(r.sku||r.asin||'');return;}
          if(_noneToSend(r)){_held.push(r.sku||r.asin||'');return;}
          const _in=_countInForSend(r,shipId);
          const remain=remainingToShip(r);
          if(remain>0)addSegment(r,shipId,remain,type);_in();
          _stampSent(r,shipId);
          r._dirty=true;_sv.push(r);logAudit('Bulk All Shipped',`${r.sku} → ${shipId} (${type})`);
        }
      });
      if(_skipped.length)toast(`${_skipped.length} row${_skipped.length===1?' is':'s are'} already on another shipment — left as ${_skipped.length===1?'it was':'they were'}: ${_skipped.slice(0,4).join(', ')}${_skipped.length>4?'…':''}`,'er');
      if(_held.length)toast(`Not sent, every unit is held or cancelled: ${_held.slice(0,4).join(', ')}${_held.length>4?'…':''}`,'er');
      if(shipBoxes)shipBoxes[shipId]=shipBoxes[shipId]||0;
      clearBulkSelect();renderPrep();
      {const _ok=_sv.length;   /* b713: held rows were counted as shipped, and it said so before the save had answered */
        if(_ok)_bulkSave(_sv,'Shipping').then(bad=>{if(_ok>bad)toast(`✓ ${_ok-bad} row${_ok-bad!==1?'s':''} shipped → ${shipId}`);if(!bad&&!(shipBoxes&&shipBoxes[shipId]>0))bxAskOpen(shipId);});}
    })
  );
}

// ── BULK SHIPMENT ID ──────────────────────────────────────────────────────────
/* ── AMAZON SEND-TO-AMAZON FILE ────────────────────────────────────────────
   Step 3 of the bench process was: copy a SKU, switch to Seller Central, paste,
   switch back — once per product. Twenty-seven round trips for one shipment,
   and a SKU missed in the shuffle is invisible until Amazon's count disagrees.
   Amazon's own upload accepts a tab-delimited file needing only Merchant SKU
   and Quantity, so the app can hand her the whole shipment in one file.
   Proven against the live Send to Amazon on 28 Aug: 16 of 16 real SKUs loaded
   as "Ready to pack" with correct units, so PrepHub SKUs are the MSKUs. No
   pre-flight guessing about which SKUs Amazon will accept — the file is always
   well formed, and Amazon is the only thing that knows the rest.
   Built from ticked rows only — Jack: "less work for her" — because a batch of
   stock is not always sent in one go. */
function doBulkAmazonFile(){
  const selected=getSelectedRows();
  if(!selected.length){toast('Tick the rows you are sending first','er');return;}
  const picked=[],skipped=[],uncounted=[],gated=[];
  selected.forEach(id=>{
    const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));
    if(!r)return;
    const sku=String(r.sku||'').trim();
    /* what is left to send. It used the received count, so a part-sent row (10 in, 5 already gone) asked Amazon for 10 */
    const qty=remainingToShip(r);
    if(!sku||qty<1){skipped.push(sku||('row '+(r.id||'')));return;}
    /* b712: with nothing booked in, "left to send" is what was ORDERED, so Amazon was told to expect stock nobody had counted */
    if(!((parseInt(r.rcvd)||0)>0)){uncounted.push(sku);return;}
    if(/gated/i.test(String(r.issueType||''))){gated.push(sku);return;}   /* b713 */
    picked.push({sku,qty});
  });
  if(gated.length)toast(`${gated.length} left out, marked gated: ${gated.slice(0,4).join(', ')}${gated.length>4?` and ${gated.length-4} more`:''}`,'er');
  if(uncounted.length)toast(`${uncounted.length} left out, not counted in yet: ${uncounted.slice(0,4).join(', ')}${uncounted.length>4?` and ${uncounted.length-4} more`:''}`,'er');
  if(!picked.length){if(!uncounted.length&&!gated.length)toast('Nothing usable — those rows have no SKU or no quantity','er');return;}
  /* one line per SKU: Amazon adds duplicates together, but a single line reads
     better on screen when she checks it */
  const merged={};
  picked.forEach(p=>{merged[p.sku]=(merged[p.sku]||0)+p.qty;});
  const lines=[
    'Please review the Example tab before you complete this template','',
    'Default prep owner\tSeller','Default labeling owner\tSeller','','',
    '\t\tOptional\t\tOptional: Use only for case-packed SKUs',
    'Merchant SKU\tQuantity\tExpiration date (MM/DD/YYYY)\tManufacturing lot code\tUnits per box\tNumber of boxes\tBox length (cm)\tBox width (cm)\tBox height (cm)\tBox weight (kg)'
  ];
  Object.keys(merged).forEach(k=>lines.push(k+'\t'+merged[k]));
  const stamp=todayISO();
  const name=`send-to-amazon-${stamp}.txt`;
  const blob=new Blob([lines.join('\n')+'\n'],{type:'text/plain;charset=utf-8'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},2000);
  const nSku=Object.keys(merged).length;
  const nUnit=Object.values(merged).reduce((x,y)=>x+y,0);
  try{logAudit('Amazon file created',`${nSku} SKUs · ${nUnit} units → ${name}`);}catch(e){}
  toast(`✓ ${name} — ${nSku} SKU${nSku===1?'':'s'}, ${fmt(nUnit)} units. Upload it in Send to Amazon → File upload.`);
  if(skipped.length)toast(`${skipped.length} row${skipped.length===1?'':'s'} left out — no SKU, or nothing left to send`,'er');
}
function doBulkShipId(){
  const _cs=_cleanShipId(document.getElementById('bulkShipId').value);
  const shipId=_cs.id;
  if(!shipId){toast('Enter a Shipment ID first','er');return;}
  if(!_cs.ok){toast('That isn\u2019t an FBA shipment ID — it looks like FBA15 and 7 letters/numbers','er');return;}
  const shipType=(document.getElementById('bulkShipType')||{}).value||'Standard';
  const selected=getSelectedRows();
  if(!selected.length){toast('No rows selected','er');return;}
  _askZeroIn(selected,shipId,()=>_bulkStampGo(selected,shipId,shipType));
}
function _bulkStampGo(selected,shipId,shipType){
  const _skip=[],_sv=[];
  selected.forEach(id=>{
    const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));
    if(r){
      /* Jack, 21 Dec (FBA15N4D2S59): a part-sent row with nothing booked in left to send got the new ID
         stamped on it with NO units — and its old sent date (11 Nov) then became the date of the whole
         new shipment. Nothing to send = leave the row alone and say so. */
      if(remainingToShip(r)<=0&&segmentsSentTotal(r)>0&&!normaliseSegments(r).some(s=>s.shipId===shipId)){
        const owed=Math.max(0,(parseInt(r.exp)||0)-(parseInt(r.rcvd)||0));
        _skip.push((r.sku||r.asin||'')+(owed>0?` (${r.rcvd} of ${r.exp} booked in, all already sent — book in the other ${owed} first)`:' (all already sent)'));return;}
      if(_noneToSend(r)){_skip.push((r.sku||r.asin||'')+' (every unit is held as an issue or cancelled)');return;}
      const _in=_countInForSend(r,shipId);
      r.shipType=shipType;
      const remain=remainingToShip(r);
      if(remain>0){addSegment(r,shipId,remain,shipType);_in();}
      else{ // already fully allocated — just (re)stamp the primary id/type
        const ids=r.allShipIds||[];if(!ids.includes(shipId))ids.push(shipId);r.allShipIds=ids;r.shipId=shipId;
      }
      _stampSent(r,shipId);
      r._dirty=true;_sv.push(r);logAudit('Bulk Shipment ID',`${r.sku} → ${shipId} (${shipType})`);
    }
  });
  clearBulkSelect();renderPrep();
  const _done=selected.length-_skip.length;
  if(_skip.length){showConfirm(`${_skip.length} row${_skip.length===1?' was':'s were'} NOT put on ${shipId}`,
    `Nothing was left to send on ${_skip.length===1?'this row':'these rows'}, so ${_skip.length===1?'it was':'they were'} left as ${_skip.length===1?'it was':'they were'}: `+_skip.join(' · ')
    +`. If more units went on this shipment, book them in on the row, then press Send.`,()=>{},{icon:'⚠',ok:'OK',cancel:'Close'});}
  toast(`ID stamped on ${_done} row${_done!==1?'s':''} ✓`+(_skip.length?` — ${_skip.length} left alone`:''),_skip.length?'er':undefined);
  _bulkSave(_sv,'Stamping '+shipId).then(bad=>{if(_done>0&&!bad&&!(shipBoxes&&shipBoxes[shipId]>0))bxAskOpen(shipId);});
}
/* 21 Dec 2026 (Jack, FBA15N4FH0XJ: stamped 26 rows, then went to the Shipments page, scrolled to find the
   red NO BOXES row and typed it there — "can improve this process surely"). The box count is asked for the
   moment the ID is stamped, while the boxes are in front of you. Later = the red banner stays, as before. */
function bxAskOpen(sid){
  bxAskShut();
  const units=(rows||[]).reduce((a,r)=>a+normaliseSegments(r).filter(s=>s.shipId===sid).reduce((x,s)=>x+(+s.units||0),0),0);
  const d=document.createElement('div');d.id='bxAsk';d.className='bxAsk';
  d.innerHTML=`<div class="bxAskCard" role="dialog" aria-label="Box count">
    <div class="bxAskL">Box count</div>
    <div class="bxAskT">How many boxes went on <b>${sid}</b>?</div>
    <div class="bxAskS">${units?units+' unit'+(units===1?'':'s')+' on it so far · ':''}prep cost needs this</div>
    <div class="bxAskRow"><input id="bxAskIn" class="bxAskIn" type="number" min="1" inputmode="numeric" placeholder="Boxes"
      onkeydown="if(event.key==='Enter')bxAskSave('${sid}');if(event.key==='Escape')bxAskShut()">
      <button class="bxAskGo" onclick="bxAskSave('${sid}')">Save</button>
      <button class="bxAskNo" onclick="bxAskShut()">Later</button></div>
  </div>`;
  document.body.appendChild(d);
  setTimeout(()=>{const i=document.getElementById('bxAskIn');if(i)i.focus();},60);
}
function bxAskShut(){const d=document.getElementById('bxAsk');if(d)d.remove();}
async function bxAskSave(sid){
  const i=document.getElementById('bxAskIn');const n=parseInt(i&&i.value,10);
  if(!(n>0)){toast('Type how many boxes','er');if(i)i.focus();return;}
  await nbxSave(sid,i);
  if(shipBoxes&&shipBoxes[sid]===n)bxAskShut();else if(i)i.disabled=false;
}

/* 21 Dec 2026 (Jack: "what does Becki do — anything we can improve"). The audit log, last 30 days: Becki typed in the
   Prep Sheet search 497 times, clicked a SKU 329 times and ticked 286 rows — finding each line of a shipment one by
   one. Jack's own FBA15N4FH0XJ (26 rows) took ~21 searches. Amazon's shipment contents already list every SKU, so:
   paste it, and the matching open rows are ticked. Nothing is changed or saved here — it only ticks; the person still
   checks the list and presses Stamp ID / All Shipped exactly as before. */
let _pkl=null;
function _pklOpenRows(){
  return (rows||[]).filter(r=>!r.archived&&r.status!=='Sent to Amazon'&&r.status!=='Returned'&&(parseInt(r.exp)||0)>0
    &&(remainingToShip(r)>0||!(parseInt(r.rcvd)||0)));
}
function pklOpen(){
  pklShut();
  const d=document.createElement('div');d.id='pklOv';d.className='pklOv';
  d.onclick=e=>{if(e.target===d)pklShut();};
  d.innerHTML=`<div class="pklCard" role="dialog" aria-label="Tick from list">
    <div class="pklHd"><div><div class="pklL">Tick from list</div>
      <div class="pklT">Paste the shipment's SKUs — the rows get ticked for you</div></div>
      <button class="pklX" onclick="pklShut()">✕</button></div>
    <div class="pklB">
      <textarea id="pklIn" class="pklIn" placeholder="Copy the contents table from Seller Central (Send to Amazon → the shipment → Contents) and paste it here. SKUs or ASINs, any layout — one per line is fine too." oninput="pklRead()"></textarea>
      <div id="pklOut" class="pklOut"><div class="pklHint">Nothing pasted yet.</div></div>
    </div>
    <div class="pklF"><span id="pklSum" class="pklSum"></span>
      <button class="pklNo" onclick="pklShut()">Cancel</button>
      <button id="pklGo" class="pklGo" onclick="pklTick()" disabled>Tick rows</button></div>
  </div>`;
  document.body.appendChild(d);
  setTimeout(()=>{const i=document.getElementById('pklIn');if(i)i.focus();},60);
}
function pklShut(){const d=document.getElementById('pklOv');if(d)d.remove();_pkl=null;}
function pklRead(){
  const txt=(document.getElementById('pklIn')||{}).value||'';
  const open=_pklOpenRows();
  const bySku={},byAsin={};
  open.forEach(r=>{const k=String(r.sku||'').trim().toLowerCase();if(k)(bySku[k]=bySku[k]||[]).push(r);
    const a=String(r.asin||'').trim().toUpperCase();if(a)(byAsin[a]=byAsin[a]||[]).push(r);});
  const allSku=new Set((rows||[]).map(r=>String(r.sku||'').trim().toLowerCase()).filter(Boolean));
  const pick=new Map(),miss=[],sent=[],many=[],over=[];const seen=new Set();
  const oldest=(a,b)=>(orderDay(a.date)||0)-(orderDay(b.date)||0);   /* DD/MM as text put 02/12 before 15/11 */
  txt.split(/\r?\n/).forEach(line=>{
    const toks=line.split(/[\s,;|]+/).map(t=>t.replace(/^["'(]+|["'),.:]+$/g,'')).filter(Boolean);
    let hit=null,kind='';
    for(const t of toks){const k=t.toLowerCase();if(bySku[k]||allSku.has(k)){hit=k;kind='sku';break;}}
    let shown='';
    if(hit)shown=toks.find(t=>t.toLowerCase()===hit)||hit;
    if(!hit)for(const t of toks){const a=t.toUpperCase();if(/^B0[A-Z0-9]{8}$/.test(a)){hit=a;shown=a;kind='asin';break;}}
    if(!hit){const sk=toks.find(t=>(t.match(/_/g)||[]).length>=3);if(sk&&!seen.has(sk.toLowerCase())){seen.add(sk.toLowerCase());miss.push(sk);}return;}
    if(seen.has(hit))return;seen.add(hit);
    const nums=toks.filter(t=>/^\d{1,4}$/.test(t)).map(Number);const qty=nums.length?nums[nums.length-1]:0;
    const cand=(kind==='sku'?bySku[hit]:byAsin[hit])||[];
    if(!cand.length){(kind==='sku'&&allSku.has(hit)?sent:miss).push(shown);return;}
    /* b713: what is booked in comes first — an ASIN on two orders ticked the older one, which had never arrived */
    cand.sort((a,b)=>((_onShelf(b)>0)-(_onShelf(a)>0))||oldest(a,b));
    if(qty>0){const can=cand.reduce((t,r)=>t+Math.max(remainingToShip(r),(parseInt(r.exp)||0)-segmentsSentTotal(r)),0);if(qty>can)over.push(`${shown} (list says ${qty}, only ${can} here)`);}
    let use=cand;
    if(cand.length>1&&qty>0){use=[];let got=0;for(const r of cand){if(got>=qty)break;use.push(r);got+=Math.max(remainingToShip(r),(parseInt(r.exp)||0)-segmentsSentTotal(r));}}
    if(cand.length>1&&!qty)many.push(shown);
    use.forEach(r=>pick.set(r.uuid||r.id,{r,q:qty,code:hit}));
  });
  _pkl={pick};
  const out=document.getElementById('pklOut'),sum=document.getElementById('pklSum'),go=document.getElementById('pklGo');
  if(!txt.trim()){out.innerHTML='<div class="pklHint">Nothing pasted yet.</div>';sum.textContent='';go.disabled=true;return;}
  const list=[...pick.values()];
  const units=list.reduce((a,x)=>a+Math.max(remainingToShip(x.r),(parseInt(x.r.exp)||0)-segmentsSentTotal(x.r)),0);
  const e=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  out.innerHTML=(list.length?`<div class="pklSec">Will tick · ${list.length} row${list.length===1?'':'s'}</div>`+list.map(x=>{
      const left=Math.max(remainingToShip(x.r),(parseInt(x.r.exp)||0)-segmentsSentTotal(x.r));
      return `<div class="pklRow"><span class="pklN">${e(x.r.prod||'').slice(0,70)}</span><span class="pklS">${e(x.r.sku)}</span>
        <span class="pklQ">${left} to send</span><span class="pklSt">${e(x.r.status)}</span></div>`;}).join(''):'')
    +(many.length?`<div class="pklWarn">On more than one open row, and no unit count on the line — all of them ticked, untick the extras: ${many.map(e).join(', ')}</div>`:'')
    +(over.length?`<div class="pklWarn">More on the list than we have: ${over.map(e).join(', ')}</div>`:'')
    +(sent.length?`<div class="pklWarn">Already sent or archived — not ticked: ${sent.map(e).join(', ')}</div>`:'')
    +(miss.length?`<div class="pklBad">Not on the Prep Sheet: ${miss.map(e).join(', ')}</div>`:'')
    +(!list.length&&!miss.length&&!sent.length?'<div class="pklHint">No SKUs or ASINs found in what was pasted.</div>':'');
  sum.textContent=list.length?`${list.length} row${list.length===1?'':'s'} · ${units} unit${units===1?'':'s'}`:'';
  go.disabled=!list.length;
}
function pklTick(){
  if(!_pkl||!_pkl.pick.size)return;
  const n=_pkl.pick.size;
  _pkl.pick.forEach((v,id)=>_selectedIds.add(id));
  pklShut();updateBulkUI();renderPrep();
  try{logAudit('Ticked from a pasted list',n+' row'+(n===1?'':'s'));}catch(e){}
  toast(n+' row'+(n===1?'':'s')+' ticked — check them, then Stamp ID');
  setTimeout(()=>{const i=document.getElementById('bulkShipId');if(i)i.focus();},120);
}
