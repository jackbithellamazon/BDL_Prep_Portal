/* BDL PrepHub — js/plub-bridge.js — Lavarion page glue + the Lavarion picker (the Lavarion area itself is js/plub.js).
   Cut from the single app.js on 2026-09-10 (b560). Classic script: shared global scope, load order matters. */
// ── LAVARION ──────────────────────────────────────────────────────────────────
let _lavNid=0;

function renderLavarion(){
  const w=document.getElementById('lavList');
  const q=(document.getElementById('lavSrch')||{}).value?.toLowerCase()||'';
  let data=lavAsins.filter(a=>!q||(a.asin+a.sku+a.prod).toLowerCase().includes(q));

  if(!data.length){
    w.innerHTML=`<div class="empty"><div class="empty-ico">📦</div><div class="empty-t">${q?'No PLUB ASINs match your search':'No PLUB ASINs yet — click "+ Add PLUB ASIN" to get started'}</div></div>`;
    return;
  }

  w.innerHTML=`<table id="lavTable">
    <thead><tr>
      <th class="th-left">ASIN / SKU</th>
      <th class="th-left">Product Name</th>
      <th style="width:90px;">VAT</th>
      <th class="th-left">Notes</th>
      <th style="width:80px;"></th>
    </tr></thead>
    <tbody>${data.map(a=>{
      const vv=(a.vat||a.vat==='0')?String(a.vat):'20';
      const vatCell=vatTag(vv);
      return`<tr>
        <td class="td-left">
          <div class="stack">
            <div class="s-asin" onclick="copyVal('${a.asin}',this)" style="display:inline-flex;">${a.asin}</div>
            <div class="s-sku" onclick="copyVal('${a.sku}',this)" style="display:inline-flex;">${a.sku}</div>
          </div>
        </td>
        <td class="td-left" style="font-weight:600;font-size:12px;">${a.prod}</td>
        <td style="text-align:center;">${vatCell}</td>
        <td class="td-left" style="font-size:10px;color:var(--text3);">${a.notes||'—'}</td>
        <td>
          <div style="display:flex;gap:4px;">
            <button onclick="openEditLav('${a.id}')" style="padding:3px 8px;background:var(--btn-orange-bg);border:1px solid var(--btn-orange-border);color:var(--btn-orange-text);border-radius:3px;font-size:10px;font-weight:700;cursor:pointer;">Edit</button>
            <button onclick="deleteLav('${a.id}')" style="padding:3px 8px;background:var(--btn-red-bg);border:1px solid var(--btn-red-border);color:var(--btn-red-text);border-radius:3px;font-size:10px;cursor:pointer;">✕</button>
          </div>
        </td>
      </tr>`;
    }).join('')}</tbody>
  </table>`;
}

function openAddLav(){
  lavEditId=null;
  document.getElementById('lavModalTitle').textContent='Add PLUB ASIN';
  ['lav-asin','lav-sku','lav-prod','lav-notes'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
  const v=document.getElementById('lav-vat');if(v)v.value='20';
  om('lavModal');
}
function openEditLav(id){
  const a=lavAsins.find(x=>x.id===id);if(!a)return;
  lavEditId=id;
  document.getElementById('lavModalTitle').textContent='Edit PLUB ASIN';
  document.getElementById('lav-asin').value=a.asin||'';
  document.getElementById('lav-sku').value=a.sku||'';
  document.getElementById('lav-prod').value=a.prod||'';
  document.getElementById('lav-notes').value=a.notes||'';
  const v=document.getElementById('lav-vat');if(v)v.value=(a.vat||a.vat==='0')?String(a.vat):'20';
  om('lavModal');
}
function saveLav(){
  const asin=document.getElementById('lav-asin').value.trim();
  const sku=document.getElementById('lav-sku').value.trim();
  const prod=document.getElementById('lav-prod').value.trim();
  if(!asin||!prod){toast('ASIN and Product Name required','er');return;}
  const obj={
    id:lavEditId||++_lavNid,
    asin,sku,prod,
    cost:0,total:0,dg:'No',
    vat:(document.getElementById('lav-vat')||{}).value||'20',
    notes:document.getElementById('lav-notes').value.trim(),
  };
  // Preserve the existing uuid so we update (not duplicate) the DB row on edit.
  if(lavEditId){const i=lavAsins.findIndex(x=>x.id===lavEditId);if(i>=0){obj.uuid=lavAsins[i].uuid;lavAsins[i]=obj;}}
  else lavAsins.push(obj);
  saveLavAsin(obj);
  cm('lavModal');renderLavarion();
  toast(lavEditId?'PLUB ASIN updated':'PLUB ASIN added ✓');
  logAudit('PLUB ASIN '+(lavEditId?'updated':'added'),sku);
}
function deleteLav(id){
  const a=lavAsins.find(x=>x.id===id);
  const usedIn=lavShipments.filter(s=>s.asin===a?.asin||s.sku===a?.sku);
  const histNote=usedIn.length
    ? ` It has been sent in ${usedIn.length} shipment ${usedIn.length===1?'entry':'entries'} — that shipment data is kept and stays on your reports; only the catalogue entry is removed.`
    : '';
  showConfirm('Delete PLUB ASIN?',`This removes ${a?.prod||'this ASIN'} from your PLUB stock list.${histNote}`,()=>{
    deleteLavAsin_db(a);
    if(a&&lv2Recipes[a.asin]){delete lv2Recipes[a.asin];if(typeof lv2Save==='function')lv2Save();}
    lavAsins=lavAsins.filter(x=>x.id!==id);
    renderLavarion();toast('PLUB ASIN deleted — shipment history kept');
    logAudit('PLUB ASIN deleted',(a?.sku||a?.asin||'')+(usedIn.length?` (history in ${usedIn.length} shipment${usedIn.length!==1?'s':''} preserved)`:''));
  });
}

// Called from Shipments page — "Add Lavarion Units" button
let _lavLineCount=0;
function openLavShip(shipId){
  _lavShipId=shipId;
  _lavLineCount=0;
  document.getElementById('lavShipModalTitle').textContent='Add PLUB to '+shipId;
  document.getElementById('lavShipLines').innerHTML='';
  addLavShipLine();
  om('lavShipModal');
}
function addLavShipLine(){
  const idx=_lavLineCount++;
  const container=document.getElementById('lavShipLines');
  const div=document.createElement('div');
  div.id='lsl-'+idx;
  div.style.cssText='background:var(--bg3);border:1px solid var(--border);border-radius:6px;padding:10px 12px;margin-bottom:8px;';
  div.innerHTML=`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <div style="font-size:10px;font-weight:700;color:var(--accent);">ASIN ${idx+1}</div>
      ${idx>0?`<button onclick="document.getElementById('lsl-${idx}').remove();pkFoot('lsl');" title="Drop this line" style="background:none;border:none;color:var(--text3);cursor:pointer;font-size:14px;">&#10005;</button>`:''}
    </div>
    <div style="display:grid;grid-template-columns:1fr 76px 92px;gap:8px;align-items:end;">
      <div style="position:relative;">
        <div style="font-size:11px;color:var(--text3);margin-bottom:3px;">Product</div>
        ${/* Was a bare <select> of every Lavarion ASIN — Jack, 20 Aug: "search
             can't do". You cannot type in a select, so finding one product
             among dozens meant scrolling a list ordered by nothing useful.
             Type-to-filter, matching name, SKU or ASIN, with the stock and the
             cost shown on each row so the choice is made before you click. */''}
        <input class="fi-in" id="lsl-search-${idx}" autocomplete="off"
          placeholder="Type a product, SKU or ASIN…" style="font-size:12px;"
          oninput="pkFilter('lsl',${idx})" onfocus="pkFilter('lsl',${idx})"
          onkeydown="if(event.key==='Escape'){pkHide('lsl',${idx});this.blur();}">
        <input type="hidden" id="lsl-asin-${idx}" value="">
        <div id="lsl-pop-${idx}" style="display:none;position:absolute;z-index:60;left:0;right:0;top:100%;
          margin-top:3px;max-height:230px;overflow:auto;background:var(--bg2);border:1px solid var(--border2);
          border-radius:7px;box-shadow:0 12px 26px rgba(0,0,0,.55);"></div>
      </div>
      <div>
        <div style="font-size:11px;color:var(--text3);margin-bottom:3px;">Units</div>
        <input class="fi-in" type="number" id="lsl-units-${idx}" min="1" placeholder="0" style="font-size:12px;"
          oninput="pkCheck('lsl',${idx})">
      </div>
      <div>
        <div style="font-size:11px;color:var(--text3);margin-bottom:3px;">COG/Unit £</div>
        <input class="fi-in" type="number" id="lsl-cost-${idx}" min="0" step="0.01" placeholder="auto"
          title="Worked out from the oldest stock first. Type over it only if this batch genuinely cost something else."
          style="font-size:12px;" oninput="this.dataset.touched='1';pkCheck('lsl',${idx});">
      </div>
    </div>
    <div id="lsl-info-${idx}" style="font-size:11px;color:var(--text3);margin-top:6px;"></div>
  `;
  container.appendChild(div);
  pkFoot('lsl');
  setTimeout(()=>{const el=document.getElementById('lsl-search-'+idx);if(el)el.focus();},30);
}
/* ── THE LAVARION PICKER ──────────────────────────────────────────────────
   One implementation, two screens. "Add Lavarion to shipment" and "New
   Shipment" ask the identical question — can these units go, and at what cost
   — so they run the same code and cannot drift apart. The only difference is
   the id prefix on the inputs and which footer button they drive.        */
const PK={
  'lsl'   :{go:'lavShipGo',label:n=>n?`Add ${n} to Shipment`:'Add to Shipment'},
  'ns-lav':{go:'nsGo',label:n=>n?`Create Shipment · ${n} PLUB line${n===1?'':'s'}`:'Create Shipment'}
};
const _pk=(pfx,part,idx)=>document.getElementById(`${pfx}-${part}-${idx}`);

/* The picker came up empty on every search. LV3.lavShipList reads the Lavarion
   module's own product list, and that module only loads when you OPEN the
   Lavarion page — from Shipments it had nothing to offer. The old dropdown
   worked because it used `lavAsins`, which dbLoad always fills.
   So: lavAsins is the list, always. If the Lavarion module happens to be
   loaded, its buildable count and FIFO cost are merged in on top; if not, the
   ASIN's own stored cost is used, which is what it is there for. */
function _lslRows(){
  const base=(typeof lavAsins!=='undefined'?lavAsins:[])
    .filter(a=>!a.archived)
    .map(a=>({asin:a.asin||'',sku:a.sku||'',name:a.prod||a.asin||'',
              available:null,cog:(a.cost>0?a.cost:null)}));
  let rich=[];
  try{if(window.LV3&&LV3.lavShipList)rich=LV3.lavShipList()||[];}catch(e){}
  if(rich.length){
    const by={};rich.forEach(r=>{if(r.asin)by[String(r.asin).toLowerCase()]=r;});
    base.forEach(b=>{const r=by[String(b.asin).toLowerCase()];
      if(r){if(r.available!=null)b.available=r.available;if(r.cog!=null)b.cog=r.cog;
            if(r.sku&&!b.sku)b.sku=r.sku;}});
  }
  return base.sort((a,b)=>a.name.localeCompare(b.name));
}
function _lslInfo(asin,units){
  let info=null;
  try{if(window.LV3&&LV3.lavShipInfo)info=LV3.lavShipInfo(asin,units);}catch(e){}
  if(info)return info;
  const a=(typeof lavAsins!=='undefined'?lavAsins:[]).find(x=>String(x.asin||'').toLowerCase()===String(asin||'').toLowerCase());
  return a?{asin:a.asin||'',sku:a.sku||'',name:a.prod||'',available:null,
            cog:(a.cost>0?a.cost:null),blocked:[],unpriced:[],mixed:false,fallback:true}:null;
}
/* A blended cost is an average, so it lands on fractions of a penny. Jack, 20
   Aug: it rounds UP — a COG guessed high costs you nothing, a COG guessed low
   quietly flatters every margin downstream. */
const pkBlendUp=n=>Math.ceil((n||0)*100-1e-6)/100;   // b694: £2.81 summed in floats must not round up to £2.82
function pkReasons(){
  try{if(window.LV3&&LV3.ovReasons)return LV3.ovReasons();}catch(e){}
  return [['other','Something else']];
}

function pkHide(pfx,idx){const p=_pk(pfx,'pop',idx);if(p)p.style.display='none';}
function pkFilter(pfx,idx){
  const inp=_pk(pfx,'search',idx),pop=_pk(pfx,'pop',idx);
  if(!inp||!pop)return;
  const q=(inp.value||'').trim().toLowerCase();
  let rows=_lslRows();
  {const h=_pk(pfx,'asin',idx);if(h&&h.value&&inp.value!==inp.dataset.picked){h.value='';delete h.dataset.blend;delete h.dataset.why;pkCheck(pfx,idx);}}   /* b713 */
  if(q)rows=rows.filter(r=>((r.name||'')+' '+(r.sku||'')+' '+(r.asin||'')).toLowerCase().includes(q));
  if(!rows.length){
    pop.innerHTML='<div style="padding:9px 11px;font-size:11.5px;color:var(--text3)">Nothing matches that</div>';
    pop.style.display='block';return;
  }
  pop.innerHTML=rows.slice(0,40).map(r=>{
    const stock=(r.available==null)?'<span style="color:var(--text3)">no build list</span>'
      :`<span style="color:${r.available>0?'var(--green)':'var(--red)'}">${r.available} buildable</span>`;
    const cog=(r.cog==null)?'<span style="color:var(--text3)">no price yet</span>'
      :`<span style="color:var(--amber)">£${r.cog.toFixed(2)}</span>`;
    return `<div onclick="pkPick('${pfx}',${idx},'${String(r.asin).replace(/'/g,"\\'")}')"
      style="padding:8px 11px;cursor:pointer;border-bottom:1px solid var(--border);"
      onmouseover="this.style.background='var(--bg3)'" onmouseout="this.style.background='transparent'">
      <div style="font-size:12.5px;font-weight:700;color:var(--text);">${esc(r.name||r.asin)}</div>
      <div style="font-size:11px;color:var(--text3);margin-top:2px;">
        ${esc(r.sku||'no SKU')} · ${esc(r.asin||'')} &nbsp;·&nbsp; ${stock} &nbsp;·&nbsp; ${cog}</div>
    </div>`;}).join('');
  pop.style.display='block';
}
function pkPick(pfx,idx,asin){
  const u=parseInt((_pk(pfx,'units',idx)||{}).value)||1;
  const info=_lslInfo(asin,u);
  const inp=_pk(pfx,'search',idx),hid=_pk(pfx,'asin',idx),cost=_pk(pfx,'cost',idx);
  if(hid){hid.value=asin;delete hid.dataset.blend;delete hid.dataset.why;}
  if(inp){inp.value=(info&&info.name)||asin;inp.dataset.picked=inp.value;}
  /* the auto COG Jack expected and never got — the FIFO cost of one unit,
     filled in for you and still editable if this shipment really did cost
     something else */
  if(cost&&info&&info.cog!=null&&!cost.dataset.touched)cost.value=info.cog.toFixed(2);
  /* b695 audit: switching to a product with no price kept the previous product's cost */
  else if(cost&&info&&info.cog==null&&!cost.dataset.touched)cost.value='';
  pkHide(pfx,idx);
  pkCheck(pfx,idx);
}
function pkSetUnits(pfx,idx,n){
  const u=_pk(pfx,'units',idx);if(!u)return;
  u.value=n;
  const c=_pk(pfx,'cost',idx);if(c)delete c.dataset.touched;
  const h=_pk(pfx,'asin',idx);if(h){delete h.dataset.blend;delete h.dataset.why;delete h.dataset.extra;delete h.dataset.xwhy;delete h.dataset.xnote;}
  pkCheck(pfx,idx);
}
/* Becki, 21 Oct: the supplier sent more than the order and nobody counted the
   extras in. Ticked on deliberately, with a reason — the parts are booked into
   stock first (LV3.bookExtraForBuild), so nothing goes out that the app does
   not have. */
const PK_XWHY=[['supplier','Supplier sent extra'],['case','Case held more than it said'],['found','Found stock that was never booked in'],['other','Something else']];
function pkExtraToggle(pfx,idx,on){
  const h=_pk(pfx,'asin',idx);if(!h)return;
  if(on)h.dataset.extra='1'; else {delete h.dataset.extra;delete h.dataset.xwhy;delete h.dataset.xnote;}
  pkCheck(pfx,idx);
}
function pkExtraWhy(pfx,idx,k){const h=_pk(pfx,'asin',idx);if(!h)return;h.dataset.xwhy=k||'';pkCheck(pfx,idx);}
function pkExtraNote(pfx,idx,v){const h=_pk(pfx,'asin',idx);if(!h)return;h.dataset.xnote=v||'';pkFoot(pfx);}
/* Blending is a decision, so it is made the way the Lavarion page makes it:
   ticked on deliberately, with a reason that can be counted afterwards. */
function pkBlendToggle(pfx,idx,on){
  const h=_pk(pfx,'asin',idx);if(!h)return;
  if(on)h.dataset.blend='1'; else {delete h.dataset.blend;delete h.dataset.why;}
  const c=_pk(pfx,'cost',idx);if(c)delete c.dataset.touched;
  pkCheck(pfx,idx);
}
function pkBlendWhy(pfx,idx,k){
  const h=_pk(pfx,'asin',idx);if(!h)return;
  h.dataset.why=k||'';
  pkCheck(pfx,idx);
}
function pkBlendNote(pfx,idx,v){
  const h=_pk(pfx,'asin',idx);if(!h)return;
  h.dataset.note=v||'';
  pkFoot(pfx);
}
function pkVerdict(pfx,idx){
  const hid=_pk(pfx,'asin',idx);
  const asin=hid&&hid.value;
  if(!asin)return{k:'empty'};
  const want=parseInt((_pk(pfx,'units',idx)||{}).value)||0;
  const info=_lslInfo(asin,want||1);
  if(!info)return{k:'empty'};
  const cost=_pk(pfx,'cost',idx);
  const typed=parseFloat(cost&&cost.value)||0;
  if(!want)return{k:'nounits',info};
  if((info.unpriced||[]).length&&typed<=0)return{k:'noprice',info,want};
  /* You cannot send stock you do not have. There is no tick and no override —
     Jack, 20 Aug: "they can't send 14 units as we only have 12". The units
     that are not there yet go out on a later shipment, once they exist. */
  if(info.available!=null&&want>info.available){
    const ex=hid.dataset.extra==='1',xwhy=hid.dataset.xwhy||'',xnote=hid.dataset.xnote||'';
    const base={info,want,can:info.available,gap:want-info.available,ex,xwhy,xnote};
    /* b695 audit: the extras are booked in at the newest price, so the line goes at the dearer of
       today's cost and the next price — never the cheaper covered-units figure */
    const xper=pkBlendUp(Math.max(info.coveredPer||0,info.nextPer||0,info.cog||0));
    if(ex&&xwhy&&!(xwhy==='other'&&!xnote.trim()))return{k:'extra',...base,per:Math.max(typed||0,xper)};
    return{k:'short',...base};
  }
  /* The stock IS there, but it was bought in two batches at two prices. Same
     rule as the Lavarion page: blocked by default, overridable with a reason. */
  let split=null;
  if(info.mixed){try{if(window.LV3&&LV3.lavShipSplit)split=LV3.lavShipSplit(asin,want);}catch(e){}}
  if(split){
    const on=hid.dataset.blend==='1',why=hid.dataset.why||'',note=hid.dataset.note||'';
    /* b694, Jack 9 Dec (Option 2): the dearest price really paid in this send,
       not the average and not a guess at the next lot */
    const per=pkBlendUp(split.dear!=null?split.dear:info.cog);
    if(!on)return{k:'mixed',info,want,split,per};
    if(!why||(why==='other'&&!note.trim()))return{k:'mixed',info,want,split,per,on:true,why,note};
    return{k:'blended',info,want,split,per,why,note};
  }
  return{k:'ok',info,want,per:typed||info.cog};
}
function pkCheck(pfx,idx){
  const box=_pk(pfx,'info',idx);
  if(!box)return;
  const v=pkVerdict(pfx,idx);
  if(v.k==='empty'){box.innerHTML='';pkFoot(pfx);return;}
  const info=v.info,cost=_pk(pfx,'cost',idx);
  /* keep the auto figure honest as the quantity moves — the whole reason the
     COG engine exists is so nobody works this out by hand. A short line has no
     price for the full quantity, so show the cost of the units that do exist. */
  const fill=(v.k==='blended'||v.k==='extra')?v.per
            :(info.cog!=null)?info.cog
            :(info.coveredPer!=null)?info.coveredPer:null;
  /* b695 audit: a blended line always carries the dearer price — a typed figure can no longer undercut it */
  if(cost&&fill!=null&&(!cost.dataset.touched||v.k==='blended'||(v.k==='extra'&&(parseFloat(cost.value)||0)<v.per)))cost.value=fill.toFixed(2);
  const gbp=n=>'£'+(n||0).toFixed(2);
  const pp=n=>n<1?Math.round(n*100)+'p':gbp(n);
  const chg=sp=>(sp&&sp.changes&&sp.changes.length)?` (${sp.changes.map(c=>c.costs.length>2?`${esc(c.name)} came at ${c.costs.map(pp).join(', ')}`:`${esc(c.name)} went from ${pp(c.from)} to ${pp(c.to)}`).join(', ')})`:'';
  const line=(col,txt)=>`<div style="font-size:12px;color:${col};font-weight:700;">${txt}</div>`;
  const sub=t=>`<div style="font-size:11px;color:var(--text3);margin-top:2px;">${t}</div>`;
  const btn=(on,txt)=>`<button type="button" onclick="${on}" style="padding:4px 10px;background:var(--bg4);border:1px solid var(--border2);color:var(--text);border-radius:5px;font-size:11.5px;font-weight:700;cursor:pointer;">${txt}</button>`;
  const row=h=>`<div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-top:6px;">${h}</div>`;
  const tick=(on,txt)=>`<label style="display:flex;align-items:center;gap:6px;font-size:11.5px;color:${on?'var(--amber)':'var(--text2)'};cursor:pointer;font-weight:${on?'700':'400'};">
      <input type="checkbox" ${on?'checked':''} onchange="pkBlendToggle('${pfx}',${idx},this.checked)" style="cursor:pointer;">${txt}</label>`;
  const whyBox=(why,note)=>`<div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-top:6px;">
      <select class="fi-in" style="font-size:11.5px;max-width:230px;" onchange="pkBlendWhy('${pfx}',${idx},this.value)">
        <option value="">Why are you blending them?…</option>
        ${pkReasons().map(r=>`<option value="${r[0]}" ${why===r[0]?'selected':''}>${esc(r[1])}</option>`).join('')}
      </select>
      ${why==='other'?`<input class="fi-in" style="font-size:11.5px;max-width:230px;" placeholder="Say what the reason is"
        value="${esc(note||'')}" oninput="pkBlendNote('${pfx}',${idx},this.value)">`:''}
    </div>`;
  let html='';
  if(v.k==='nounits'){
    html=sub(`${esc(info.sku||'no SKU set')}${info.available!=null?` · ${info.available} buildable`:''}${info.cog!=null?` · ${gbp(info.cog)} each`:''} — enter units`);
  }else if(v.k==='noprice'){
    html=line('var(--amber)',`No purchase price on ${(info.unpriced||[]).map(u=>esc(u.name)).join(', ')||'a component'}`)
      +sub('The COG cannot be worked out, so this line needs one typed in. It will be recorded as a typed figure, not a calculated one.');
  }else if(v.k==='short'||v.k==='extra'){
    const short=(info.blocked||[]).map(b=>`${esc(b.name)} (need ${b.need}, have ${b.have})`).join(', ');
    let plan=[];try{if(window.LV3&&LV3.extraPlan)plan=LV3.extraPlan(info.asin||(_pk(pfx,'asin',idx)||{}).value,v.want)||[];}catch(e){}
    const xtick=`<label style="display:flex;align-items:center;gap:6px;font-size:11.5px;color:${v.ex?'var(--amber)':'var(--text2)'};cursor:pointer;font-weight:${v.ex?'700':'400'};">
      <input type="checkbox" ${v.ex?'checked':''} onchange="pkExtraToggle('${pfx}',${idx},this.checked)" style="cursor:pointer;">We have extra parts — send all ${v.want}</label>`;
    const xwhy=`<div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-top:6px;">
      <select class="fi-in" style="font-size:11.5px;max-width:250px;" onchange="pkExtraWhy('${pfx}',${idx},this.value)">
        <option value="">Where did the extra come from?…</option>
        ${PK_XWHY.map(r=>`<option value="${r[0]}" ${v.xwhy===r[0]?'selected':''}>${esc(r[1])}</option>`).join('')}
      </select>
      ${v.xwhy==='other'?`<input class="fi-in" style="font-size:11.5px;max-width:230px;" placeholder="Say where it came from"
        value="${esc(v.xnote||'')}" oninput="pkExtraNote('${pfx}',${idx},this.value)">`:''}
    </div>`;
    /* extra of ONE part is a supplier being generous; a whole build's worth is a
       stock count that is wrong somewhere — say so before anyone books it in */
    const wide=plan.length>1||v.can===0;
    const books=plan.length?`Booked into stock first: ${plan.map(p=>`<b>${esc(p.name)} +${p.qty}</b> at ${gbp(p.cost)}`).join(', ')} — so all ${v.want} go out at the same ${v.per!=null?gbp(v.per):'COG'} each.`
      +(wide?`<div style="color:var(--red);font-weight:700;margin-top:4px;">That is ${plan.length} different part${plan.length===1?'':'s'}${v.can===0?' and none can be built':''} — only tick this if every one of them is physically on the bench. If the stock count is wrong across the board, correct each part on the PLUB page instead.</div>`:''):'';
    html=(v.k==='extra'
        ? line('var(--amber)',`Sending ${v.want} — ${v.gap} more than the stock said, from extra parts`)+sub(books)
        : line('var(--red)',`Only ${v.can} can be built — you are asking for ${v.want}`)
          +sub((short?`Short on ${short}. `:'')+`If the parts are not here, the other ${v.gap} go out on a later shipment once they land.`))
      +row((v.can>0?btn(`pkSetUnits('${pfx}',${idx},${v.can})`,`Send ${v.can} instead`):'')+xtick)
      +(v.ex?xwhy+(v.k==='short'&&books?sub(books):''):'');
  }else if(v.k==='mixed'&&!v.split.first.units){
    html=line('var(--amber)',`These ${v.want} come from two purchase prices`)
      +sub(`Not one of them can go at the older price on its own${chg(v.split)}. Tick Blend and all ${v.want} go at ${gbp(v.per)}, the dearer price.`)
      +row(tick(!!v.on,`Blend all ${v.want} at ${gbp(v.per)} (the dearer price)`))
      +(v.on?whyBox(v.why,v.note):'');
  }else if(v.k==='mixed'){
    const f=v.split.first,r=v.split.rest;
    html=line('var(--amber)',`Only ${f.units} were bought at ${f.per!=null?gbp(f.per):'this price'}`)
      +sub(`The other ${r.units} came in at ${r.per!=null?(r.even===false?'up to ':'')+gbp(r.per):'a different price'}${chg(v.split)}. One shipment carries one cost, so send ${f.units} now and put the remaining ${r.units} on the next shipment — or blend them if you have to.`)
      +row(btn(`pkSetUnits('${pfx}',${idx},${f.units})`,`Send ${f.units} at ${f.per!=null?gbp(f.per):'this price'}`)
        +tick(!!v.on,`Blend all ${v.want} at ${gbp(v.per)} (the dearer price)`))
      +(v.on?whyBox(v.why,v.note):'');
  }else if(v.k==='blended'){
    const f=v.split.first,r=v.split.rest;
    const label=(pkReasons().find(x=>x[0]===v.why)||[])[1]||v.why;
    html=line('var(--amber)',`Blended — all ${v.want} at ${gbp(v.per)}, the dearer price`)
      +sub(`${f.units?`${f.units} bought at ${f.per!=null?gbp(f.per):'—'} and ${r.units}`:`All ${r.units}`} at ${r.per!=null?(r.even===false?'up to ':'')+gbp(r.per):'—'}${chg(v.split)}. All go out at the dearer one, so the cost is never too low. Recorded as an override: ${esc(label)}${v.why==='other'&&v.note?` — ${esc(v.note)}`:''}.`)
      +row((f.units?btn(`pkSetUnits('${pfx}',${idx},${f.units})`,`Actually, send ${f.units} at one price`):'')
        +tick(true,`Blend all ${v.want} at ${gbp(v.per)} (the dearer price)`))
      +whyBox(v.why,v.note);
  }else{
    const total=(v.per||0)*v.want;
    html=line('var(--text2)',`${v.want} × ${gbp(v.per||0)} = <span style="color:var(--text)">${gbp(total)}</span>`)
      +sub(`${esc(info.sku||'no SKU set')}${info.available!=null?` · ${info.available} buildable, ${info.available-v.want} left after this`:''}${info.fallback?" · price is the ASIN's own cost, open PLUB for the built-up figure":''}`);
  }
  box.innerHTML=html;
  pkFoot(pfx);
}
/* the footer button should never be a surprise */
function pkFoot(pfx){
  const cfg=PK[pfx]||{};
  const b=document.getElementById(cfg.go);if(!b)return;
  let n=0,bad=0,blend=0,xtra=0;
  document.querySelectorAll(`[id^="${pfx}-asin-"]`).forEach(sel=>{
    const idx=sel.id.split('-').pop();
    if(!sel.value)return;
    const v=pkVerdict(pfx,idx);
    if(v.k==='empty'||v.k==='nounits')return;
    n++;
    if(v.k==='short'||v.k==='noprice'||v.k==='mixed')bad++;
    if(v.k==='blended')blend++;
    if(v.k==='extra')xtra++;
  });
  b.textContent=(cfg.label?cfg.label(n):'Save')+(blend?` · ${blend} blended COG`:'')+(xtra?` · extra parts booked in`:'');
  b.style.opacity=bad?'.55':'1';
  b.title=bad?'One or more lines cannot go as they are':'';
}
/* every line has to have been decided — returns the reasons it cannot save */
function pkStops(pfx){
  const stop=[];
  /* b695 audit: two lines of one product were each checked against ALL the stock */
  {const seen={};document.querySelectorAll(`[id^="${pfx}-asin-"]`).forEach(sel=>{const idx=sel.id.split('-').pop();
    if(!sel.value||!(parseInt((_pk(pfx,'units',idx)||{}).value)>0))return;const k=sel.value.toLowerCase();
    if(seen[k])stop.push(`${(_pk(pfx,'search',idx)||{}).value||sel.value} is on two lines — put all of them on one line.`);seen[k]=1;});}
  document.querySelectorAll(`[id^="${pfx}-asin-"]`).forEach(sel=>{
    const idx=sel.id.split('-').pop();
    const typed=((_pk(pfx,'search',idx)||{}).value||'').trim();
    const units=parseInt((_pk(pfx,'units',idx)||{}).value)||0;
    if(!sel.value){if(typed)stop.push(`“${typed.slice(0,40)}” is not picked from the list. Pick it, or clear that line.`);return;}   /* b713 */
    if(units<=0){stop.push(`${typed||sel.value}: type how many units.`);return;}
    const cost=parseFloat((_pk(pfx,'cost',idx)||{}).value)||0;
    const v=pkVerdict(pfx,idx);
    const who=(v.info&&v.info.name)||sel.value;
    if(v.k==='short'&&v.ex)
      stop.push(`${who}: say where the extra parts came from${v.xwhy==='other'?', in your own words':''}.`);
    else if(v.k==='short')
      stop.push(`${who}: only ${v.can} can be built, so ${v.want} cannot go. Send ${v.can} now and the other ${v.gap} on a later shipment — or tick "We have extra parts" if they are on the bench.`);
    else if(v.k==='noprice')
      stop.push(`${who}: no purchase price on record — type the COG for this line.`);
    else if(v.k==='mixed'&&v.on)
      stop.push(`${who}: pick a reason for blending the two costs${v.why==='other'?', and say what it is':''}.`);
    else if(v.k==='mixed'&&!v.split.first.units)
      stop.push(`${who}: these come from two purchase prices — tick Blend and pick a reason.`);
    else if(v.k==='mixed')
      stop.push(`${who}: only ${v.split.first.units} were bought at that price. Send ${v.split.first.units} now and the rest on the next shipment, or tick to blend them.`);
    else if(cost<=0)
      stop.push(`${who}: no COG on the line.`);
  });
  return stop;
}
/* what a saved line should record about how it was decided */
function pkMeta(pfx,idx){
  const v=pkVerdict(pfx,idx);
  if(v.k==='extra'){const lab=(PK_XWHY.find(r=>r[0]===v.xwhy)||[])[1]||v.xwhy;return{extra:true,why:lab,note:v.xwhy==='other'?v.xnote:''};}
  return (v.k==='blended')?{blended:true,per:v.per,why:v.why,note:v.note}:null;
}

/* book the found-extra parts in before the send takes them off (both shipment screens) */
function pkBookExtra(entry,meta){
  try{if(!(window.LV3&&LV3.bookExtraForBuild))return null;
    const r=LV3.bookExtraForBuild(entry.asin,entry.units,meta.why||'Extra parts',meta.note||'');
    if(r&&r.added&&r.added.length)toast('Extra parts booked in: '+r.added.map(a=>a.name+' +'+a.qty).join(', '),'ok');
    return r;}catch(e){console.warn('[pk] extra',e);return null;}
}
/* 13 Oct 2026: two quick clicks ran this twice — two shipment rows and the
   stock taken off twice. One at a time. */
let _lsmBusy=false;
async function confirmLavShipMulti(){
  if(_lsmBusy)return;_lsmBusy=true;
  try{return await _confirmLavShipMultiGo();}finally{_lsmBusy=false;}
}
async function _confirmLavShipMultiGo(){
  if(!_lavShipId){toast('No shipment selected','er');return;}
  const stop=pkStops('lsl');
  if(stop.length){toast(stop[0],'er');return;}
  const lines=[];
  document.querySelectorAll('[id^="lsl-asin-"]').forEach(sel=>{
    const idx=sel.id.split('-').pop();
    const asin=sel.value;
    const units=parseInt(document.getElementById('lsl-units-'+idx)?.value)||0;
    const cost=parseFloat(document.getElementById('lsl-cost-'+idx)?.value)||0;
    if(!asin||units<=0)return;
    const a=lavAsins.find(x=>x.asin===asin);
    lines.push({shipId:_lavShipId,asin,sku:a?.sku||'',prod:a?.prod||asin,units,cost,
      date:shipDateFor(_lavShipId),_meta:pkMeta('lsl',idx)});
  });
  if(!lines.length){toast('Add at least one ASIN with units','er');return;}
  let _saved=0;
  for(const entry of lines){
    const meta=entry._meta;delete entry._meta;
    if(meta&&meta.extra)pkBookExtra(entry,meta);
    lavShipments.push(entry);
    const _ok=await saveLavShipment(entry);
    if(_ok===false){const _i=lavShipments.indexOf(entry);if(_i>=0)lavShipments.splice(_i,1);continue;}
    _saved++;
    logAudit('PLUB added to shipment',entry.asin+' x '+entry.units+' -> '+_lavShipId
      +(meta&&meta.blended?` — COG £${entry.cost} blended across two purchase prices by ${window.currentUserName||'someone'} (${meta.why}${meta.note?': '+meta.note:''})`:'')
      +(meta&&meta.extra?` — extra parts booked in at packing by ${window.currentUserName||'someone'} (${meta.why}${meta.note?': '+meta.note:''})`:''));
    /* a blend is a decision, counted the same way the Lavarion page counts its own */
    if(meta&&meta.blended){try{if(window.LV3&&LV3.noteOverride)LV3.noteOverride({k:meta.why||'other',
      shipId:_lavShipId,prod:entry.prod,units:entry.units,cost:entry.cost,note:meta.note});}catch(e){}}
  }
  cm('lavShipModal');
  renderShipments();renderLavarion();
  if(_saved===lines.length)toast('✓ '+_saved+' PLUB ASIN'+(_saved!==1?'s':'')+' added to '+_lavShipId);
  else toast(`${_saved} of ${lines.length} added to ${_lavShipId} — ${lines.length-_saved} could not go (see the message above)`,'er');
}
