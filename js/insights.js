/* BDL PrepHub — js/insights.js — Insights + engine + detail popups.
   Cut from the single app.js on 2026-09-10 (b560). Classic script: shared global scope, load order matters. */
// ── INSIGHTS ─────────────────────────────────────────────────────────────────
let insightRange='mtd';

function getInsightRange(){
  const now=new Date();
  const todayStr=todayISO();
  function localISO(d){return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
  if(insightRange==='week'){const{s,e}=getWeekRange();return{s:localISO(s),e:localISO(e),label:'This Week'};}
  if(insightRange&&insightRange.indexOf('m:')===0){
    const[y,mo]=insightRange.slice(2).split('-').map(Number);
    const s=new Date(y,mo-1,1),e=new Date(y,mo,0);
    return{s:localISO(s),e:localISO(e),label:new Date(y,mo-1,1).toLocaleString('en-GB',{month:'long',year:'numeric'})};
  }
  if(insightRange==='mtd'){const s=new Date(now.getFullYear(),now.getMonth(),1);return{s:localISO(s),e:todayStr,label:'Month to Date'};}
  if(insightRange==='30d'){const s=new Date();s.setDate(s.getDate()-29);return{s:localISO(s),e:todayStr,label:'Last 30 Days'};}
  if(insightRange==='90d'){const s=new Date();s.setDate(s.getDate()-89);return{s:localISO(s),e:todayStr,label:'Last 90 Days'};}
  if(insightRange==='ytd'){return{s:`${now.getFullYear()}-01-01`,e:todayStr,label:'Year to Date'};}
  if(insightRange==='custom'){
    const f=document.getElementById('insightFrom')?.value||window._insF||`${now.getFullYear()}-01-01`;
    const t=document.getElementById('insightTo')?.value||window._insT||todayStr;
    window._insF=f;window._insT=t;   /* b701: both boxes keep what was picked */
    return{s:f,e:t,label:`${f} → ${t}`};
  }
  return{s:'2000-01-01',e:todayStr,label:'All Time'};
}

function renderInsights(){
  const w=document.getElementById('insightsWrap');
  const{s:rs,e:re,label:rlabel}=getInsightRange();
  const inRange=d=>{if(!d)return false;return d>=rs&&d<=re;};
  const inRangeISO=iso=>{if(!iso)return false;const d=new Date(iso);return d>=rs&&d<=re;};

  // ── UNIFIED SENT DATA LAYER ────────────────────────────────────────────────
  // One row per shipment allocation, segment-aware, with OA + Lavarion + Returns
  // all treated as sent volume. Every section aggregates from this.
  // line = {kind, units, value, sup, acct, type, shipId, date, sku, asin, prod}
  const lines=[];
  rows.filter(r=>r.sent==='Yes'||r.status==='Part Sent').forEach(r=>{
    const cogs=parseSKU(r.sku).cogs;
    const segs=normaliseSegments(r);
    if(segs.length){
      segs.forEach(sg=>{ if(!inRange(sg.date||r.sentDate))return;
        lines.push({kind:'oa',units:sg.units||0,value:cogs*(sg.units||0),sup:r.sup||'Unknown',acct:r.acct||'—',
          type:_shipTypeCache[sg.shipId]||sg.type||r.shipType||'Standard',shipId:sg.shipId,date:sg.date||r.sentDate,sku:r.sku,asin:r.asin,prod:r.prod}); });
    }else if(inRange(r.sentDate)){
      lines.push({kind:'oa',units:r.ship||0,value:cogs*(r.ship||0),sup:r.sup||'Unknown',acct:r.acct||'—',
        type:r.shipType||'Standard',shipId:r.shipId,date:r.sentDate,sku:r.sku,asin:r.asin,prod:r.prod});
    }
  });
  lavShipments.filter(s=>inRange(s.date)).forEach(s=>lines.push({kind:'lav',units:s.units||0,value:(s.cost||0)*(s.units||0),
    sup:'PLUB',acct:'PLUB',type:_shipTypeCache[s.shipId]||'Standard',shipId:s.shipId,date:s.date,sku:s.sku,asin:s.asin,prod:s.prod}));
  returnShipments.filter(s=>inRange(s.date)).forEach(s=>lines.push({kind:'return',units:s.units||0,value:(s.cost||0)*(s.units||0),
    sup:'Return',acct:'Returns',type:_shipTypeCache[s.shipId]||'Standard',shipId:s.shipId,date:s.date,sku:s.sku,asin:s.asin,prod:s.prod}));

  const sum=(arr,f)=>arr.reduce((a,x)=>a+(f(x)||0),0);
  const byKind=k=>lines.filter(l=>l.kind===k);
  const oaLines=byKind('oa'),lavLines=byKind('lav'),retLines=byKind('return');

  const totalUnits=sum(lines,l=>l.units);
  // COG excludes Returns to match the Shipments page (source of truth): returns are
  // stock coming back, counted as units but not as new outbound COG value. retValue
  // is still computed separately below for the Returns KPI.
  const totalValue=sum(lines.filter(l=>l.kind!=='return'),l=>l.value);
  const allShipIds=new Set(lines.filter(l=>l.shipId).map(l=>l.shipId));
  const totalBoxes=Object.entries(shipBoxes).reduce((t,[sid,b])=>allShipIds.has(sid)?t+(b||0):t,0);
  const avgUPS=allShipIds.size?Math.round(totalUnits/allShipIds.size):0;
  const avgBPS=allShipIds.size?(totalBoxes/allShipIds.size).toFixed(1):0;
  const avgCogUnit=totalUnits?(totalValue/totalUnits):0;

  const stockUnits=sum(oaLines,l=>l.units),stockValue=sum(oaLines,l=>l.value);
  const lavUnits=sum(lavLines,l=>l.units),lavValue=sum(lavLines,l=>l.value);
  const retUnits=sum(retLines,l=>l.units),retValue=sum(retLines,l=>l.value);
  const stockShipIds=new Set(oaLines.filter(l=>l.shipId).map(l=>l.shipId));
  const lavShipIds=new Set(lavLines.filter(l=>l.shipId).map(l=>l.shipId));
  const retShipIds=new Set(retLines.filter(l=>l.shipId).map(l=>l.shipId));

  // Type breakdown (OA only — lav/returns shown separately)
  let stdUnits=0,dgUnits=0,osUnits=0;
  oaLines.forEach(l=>{ if(l.type==='DG')dgUnits+=l.units; else if(l.type==='Oversize')osUnits+=l.units; else stdUnits+=l.units; });

  // ── SUPPLIER ANALYSIS (segment-based) ──────────────────────────────────────
  const supMap={};
  const ensureSup=s=>{if(!supMap[s])supMap[s]={units:0,value:0,orders:new Set(),issues:0,issueVal:0,days:[],claims:0,claimVal:0};return supMap[s];};
  oaLines.forEach(l=>{const m=ensureSup(l.sup);m.units+=l.units;m.value+=l.value;});
  /* b701: issues on orders placed in the period being looked at — all-time issues over one week's units read as 200% */
  const _oISO=r=>{const d=orderDay(r.date,r.sentDate||r.createdISO||undefined);return d?d.toISOString().slice(0,10):'';};
  const _inP=r=>{const d=_oISO(r)||r.sentDate||'';return d?d>=rs&&d<=re:insightRange==='all';};
  rows.filter(r=>r.issueQty>0&&_inP(r)).forEach(r=>{const m=ensureSup(r.sup||'Unknown');m.issues+=r.issueQty||0;m.issueVal+=parseSKU(r.sku).cogs*(r.issueQty||0);if(r.oid)m.orders.add(r.oid);});
  rows.filter(r=>r.sentDate&&r.date&&r.sentDate>=rs&&r.sentDate<=re).forEach(r=>{const[dd,mm]=(r.date||'').split('/');if(!dd||!mm)return;const ordered=orderDay(r.date,r.sentDate,0);if(!ordered)return null;const sent=new Date(r.sentDate);const days=Math.round((sent-ordered)/864e5);if(days>=0&&days<200)ensureSup(r.sup||'Unknown').days.push(days);});
  claims.forEach(c=>{const m=ensureSup(c.sup||'Unknown');m.claims++;m.claimVal+=c.claimValue||0;});
  const supEntries=Object.entries(supMap).filter(([s])=>s!=='PLUB'&&s!=='Return').sort((a,b)=>b[1].value-a[1].value);

  // ── ACCOUNT ANALYSIS (new) ─────────────────────────────────────────────────
  const acctMap={};
  const ensureAcct=a=>{if(!acctMap[a])acctMap[a]={units:0,value:0,ships:new Set(),issues:0,issueVal:0};return acctMap[a];};
  lines.forEach(l=>{const m=ensureAcct(l.acct||'—');m.units+=l.units;m.value+=l.value;if(l.shipId)m.ships.add(l.shipId);});
  rows.filter(r=>r.issueQty>0&&_inP(r)).forEach(r=>{const m=ensureAcct(r.acct||'—');m.issues+=r.issueQty||0;m.issueVal+=parseSKU(r.sku).cogs*(r.issueQty||0);});
  const acctEntries=Object.entries(acctMap).sort((a,b)=>b[1].value-a[1].value);
  const acctMaxU=Math.max(...acctEntries.map(e=>e[1].units),1);

  // ── CLAIMS (from claims array, correct statuses) ───────────────────────────
  const cStatus=c=>c.cst||'Open';
  const openClaims=claims.filter(c=>cStatus(c)!=='Resolved');
  const resolvedClaims=claims.filter(c=>cStatus(c)==='Resolved');
  const byIssue=t=>claims.filter(c=>(c.issT||'').toLowerCase()===t);
  const missingC=byIssue('missing'),damagedC=byIssue('damaged'),incorrectC=byIssue('incorrect');
  const missingUnits=sum(missingC,c=>c.dif||0),damagedUnits=sum(damagedC,c=>c.dif||0),incorrectUnits=sum(incorrectC,c=>c.dif||0);
  const missingVal=sum(missingC,c=>c.claimValue||0),damagedVal=sum(damagedC,c=>c.claimValue||0);
  const totalAtRisk=sum(openClaims,c=>c.claimValue||0);
  const recovered=sum(resolvedClaims.filter(claimPaid),c=>c.claimValue||0);
  const stillOwed=sum(resolvedClaims.filter(claimOwed),c=>c.claimValue||0);

  // ── WEEKLY TREND (units + value, all-in) ───────────────────────────────────
  const weekTrend=[];
  for(let i=7;i>=0;i--){
    const base=new Date();base.setDate(base.getDate()-i*7);
    const dow=base.getDay()||7;
    const ws2=new Date(base);ws2.setDate(base.getDate()-dow+1);ws2.setHours(0,0,0,0);
    const we2=new Date(ws2);we2.setDate(ws2.getDate()+6);
    const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const wss=iso(ws2),wes=iso(we2);
    const inW=d=>d&&d>=wss&&d<=wes;
    let u=0,v=0;
    rows.filter(r=>r.sent==='Yes'||r.status==='Part Sent').forEach(r=>{const cogs=parseSKU(r.sku).cogs;normaliseSegments(r).forEach(sg=>{if(inW(sg.date||r.sentDate)){u+=sg.units||0;v+=cogs*(sg.units||0);}});});
    lavShipments.forEach(s=>{if(inW(s.date)){u+=s.units||0;v+=(s.cost||0)*(s.units||0);}});
    returnShipments.forEach(s=>{if(inW(s.date)){u+=s.units||0;v+=(s.cost||0)*(s.units||0);}});
    const m=ws2.getMonth()+1;
    weekTrend.push({lbl:`${ws2.getDate()} ${['','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m]}`,u,v});
  }
  const weekMaxU=Math.max(...weekTrend.map(x=>x.u),1);
  const weekMaxV=Math.max(...weekTrend.map(x=>x.v),1);

  // ── MONTHLY HISTORY (permanent) ────────────────────────────────────────────
  const monthMap={};
  const addMonth=(date,u,v,pc)=>{if(!date)return;const k=date.slice(0,7);if(!monthMap[k])monthMap[k]={units:0,value:0,prep:0};monthMap[k].units+=u;monthMap[k].value+=v;};
  rows.filter(r=>r.sent==='Yes'||r.status==='Part Sent').forEach(r=>{const cogs=parseSKU(r.sku).cogs;normaliseSegments(r).forEach(sg=>{const d=sg.date||r.sentDate;if(d)addMonth(d,sg.units||0,cogs*(sg.units||0));});});
  lavShipments.forEach(s=>{if(s.date)addMonth(s.date,s.units||0,(s.cost||0)*(s.units||0));});
  returnShipments.forEach(s=>{if(s.date)addMonth(s.date,s.units||0,(s.cost||0)*(s.units||0));});
  // Prep cost per month — b628: the shared engine, each month at its own band
  const _PE=prepEngine();
  Object.keys(monthMap).forEach(k=>{monthMap[k].prep=_PE.priceMonth(k).withVat;});
  const monthEntries=Object.entries(monthMap).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,12);

  // ── MONTH-OVER-MONTH ANALYSIS (for the trends/insights strip) ──────────────
  /* b702: THIS calendar month (the newest month with a send was used, so on 1 January it said December was "this month"),
     against the same number of days last month — 22 days of December next to all of November always looked like a drop */
  const _z={units:0,value:0,prep:0},_tdy=ukDayISO(),_kNow=_tdy.slice(0,7),_dNow=parseInt(_tdy.slice(8,10));
  const _kPrev=(()=>{const [y,m]=_kNow.split('-').map(Number);return m===1?(y-1)+'-12':y+'-'+String(m-1).padStart(2,'0');})();
  const _curM=monthMap[_kNow]||_z,_prevM=monthMap[_kPrev]||_z;
  const _prevSame=(()=>{const lim=_kPrev+'-'+String(_dNow).padStart(2,'0'),inP=d=>d&&d.slice(0,7)===_kPrev&&d<=lim;let n=0;
    rows.filter(r=>r.sent==='Yes'||r.status==='Part Sent').forEach(r=>normaliseSegments(r).forEach(sg=>{if(inP(sg.date||r.sentDate))n+=sg.units||0;}));
    lavShipments.forEach(s=>{if(inP(s.date))n+=s.units||0;});returnShipments.forEach(s=>{if(inP(s.date))n+=s.units||0;});return n;})();
  const momPct=(a,b)=>b>0?((a-b)/b*100):(a>0?100:0);
  const ppuCur=_curM.units?(_curM.prep/_curM.units):0;
  const ppuPrev=_prevM.units?(_prevM.prep/_prevM.units):0;
  const ratioCur=_curM.prep>0?(_curM.value/_curM.prep):0;

  // ── PREP COST (range) ──────────────────────────────────────────────────────
  const oaForPrep=(()=>{const map={};oaLines.forEach(l=>{const key=l.sku+'|'+l.shipId;if(!map[key])map[key]={sku:l.sku,shipType:l.type,shipId:l.shipId,inBundle:'No',_segUnits:0,ship:0};map[key]._segUnits+=l.units;});
    // attach inBundle from source rows
    return Object.values(map).map(o=>{const src=rows.find(r=>r.sku===o.sku);return{...o,inBundle:src?src.inBundle:'No'};});})();
  /* b628: priced month by month at each month's band — a 90-day range was one giant "month" at 30p,
     and This Week was priced on its own few hundred units */
  const pc=_PE.priceRange(rs,re);
  const prepDays=new Set(lines.map(l=>l.date)).size;
  const prepShips=allShipIds.size;
  const prepTotal=pc.withVat;
  const efficiency=prepTotal>0?(totalValue/prepTotal):0;

  // ── UI HELPERS ─────────────────────────────────────────────────────────────
  const filterBtns=[['week','This Week'],['mtd','MTD'],['30d','30 Days'],['90d','90 Days'],['ytd','YTD'],['all','All Time'],['custom','Custom']]
    .map(([v,l])=>`<button onclick="insightRange='${v}';renderInsights();" style="padding:5px 12px;border-radius:4px;font-size:11px;font-weight:700;cursor:pointer;border:1px solid ${insightRange===v?'var(--accent)':'var(--border)'};background:${insightRange===v?'var(--btn-amber-bg)':'var(--bg2)'};color:${insightRange===v?'var(--btn-amber-text)':'var(--text3)'};">${l}</button>`).join('');
  // Quick-pick buttons for each recent calendar month — clicking re-renders the
  // whole page for that month (Jan, Feb, last month, etc.).
  const _MON=['','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const monthBtns=monthEntries.slice(0,8).map(([k])=>{const[y,m]=k.split('-');const v='m:'+k;const active=insightRange===v;return `<button onclick="insightRange='${v}';renderInsights();" style="padding:5px 10px;border-radius:14px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;border:1px solid ${active?'var(--accent)':'var(--border2)'};background:${active?'var(--btn-amber-bg)':'var(--bg3)'};color:${active?'var(--btn-amber-text)':'var(--text2)'};">${_MON[+m]} '${y.slice(2)}</button>`;}).join('');
  const sectionHead=t=>`<div style="font-size:10px;font-weight:800;color:var(--accent);text-transform:uppercase;letter-spacing:.1em;padding-bottom:6px;border-bottom:2px solid var(--border);margin-top:6px;">${t}</div>`;
  const kpi=(t,v,sub,c='var(--text)',borderC='')=>`<div class="ic" style="${borderC?`border-color:${/^#[0-9a-f]{6}$/i.test(borderC)?borderC+'38':borderC};border-top:3px solid ${borderC};`:''}"><div class="ic-title">${t}</div><div class="ic-val" style="color:${c};">${v}</div><div class="ic-sub">${sub||''}</div></div>`;
  const bar=(label,val,max,col,valText,lblW=80)=>`<div class="brow"><div class="blabel" style="width:${lblW}px;font-size:11px;">${label}</div><div class="btrack"><div class="bfill" style="width:${Math.round((val/max)*100)}%;background:${col};"></div></div><div class="bval" style="font-size:11px;">${valText}</div></div>`;

  // Last-6-calendar-month series for the overview sparklines + compare popup.
  const _mm=buildMonthMap(null);
  const _recent=Object.keys(_mm).sort().slice(-6);
  const _series={units:[],cog:[],ships:[],prep:[]};
  _recent.forEach(k=>{const md=_mm[k];const bm=Object.fromEntries(Object.entries(shipBoxes).filter(([sid])=>md.shipIds.has(sid)));const mm=calcInsMetrics(md.rows,md.lavRows,bm);_series.units.push(mm.totalUnits||0);_series.cog.push(mm.cog||0);_series.ships.push(mm.ships||0);_series.prep.push(_PE.priceMonth(k).withVat||0);});
  const spark=(vals,color)=>{
    if(!vals||vals.length<2||!vals.some(v=>v>0))return'';
    const max=Math.max(...vals),min=Math.min(...vals,0),rng=(max-min)||1,W=120,H=24;
    const pts=vals.map((v,i)=>`${((i/(vals.length-1))*W).toFixed(1)},${(H-((v-min)/rng)*H).toFixed(1)}`).join(' ');
    const lx=W,ly=(H-((vals[vals.length-1]-min)/rng)*H).toFixed(1);
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="20" preserveAspectRatio="none" style="margin-top:6px;display:block;overflow:visible;opacity:.85;"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${lx}" cy="${ly}" r="2.2" fill="${color}"/></svg>`;
  };

  w.innerHTML=`<div style="padding:14px;display:flex;flex-direction:column;gap:14px;">

    <!-- DATE FILTER -->
    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
      ${filterBtns}
      ${insightRange==='custom'?`
        <input type="date" id="insightFrom" value="${rs}" onchange="renderInsights()" style="padding:4px 8px;background:var(--bg2);border:1px solid var(--border);border-radius:4px;color:var(--text);font-size:11px;">
        <span style="color:var(--text3);font-size:11px;">→</span>
        <input type="date" id="insightTo" value="${re}" onchange="renderInsights()" style="padding:4px 8px;background:var(--bg2);border:1px solid var(--border);border-radius:4px;color:var(--text);font-size:11px;">
      `:''}
      <span style="font-size:11px;color:var(--accent);font-weight:700;margin-left:4px;">${rlabel}</span>
    </div>
    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:-4px;">
      <span style="font-size:10px;color:var(--text3);text-transform:uppercase;letter-spacing:.08em;font-weight:700;margin-right:2px;">Jump to month:</span>
      ${monthBtns||'<span style="font-size:10px;color:var(--text3);">no months yet</span>'}
    </div>

    <!-- HEADLINE -->
    ${sectionHead('Overview — '+rlabel)}
    <div class="ig-row ig-4">
      <div onclick="openUnitsExplorer()" style="cursor:pointer;" title="Click for units trend & breakdown">${kpi('Total Units Sent ▸',fmt(totalUnits),`Stock ${fmt(stockUnits)} · PLUB ${fmt(lavUnits)} · Ret ${fmt(retUnits)}`+spark(_series.units,'#4ade80'),'#4ade80','#4ade80')}</div>
      <div onclick="openCogExplorer()" style="cursor:pointer;" title="Click for COG trend & by-supplier">${kpi('Total COG Value ▸',fmtGBP2(totalValue),`avg £${avgCogUnit.toFixed(2)}/unit`+spark(_series.cog,'#ffaa33'),'#ffaa33','#ffaa33')}</div>
      <div onclick="openInsCompare()" style="cursor:pointer;" title="Click to compare months">${kpi('Shipments ▸',fmt(allShipIds.size),`${fmt(totalBoxes)} boxes · ${avgUPS} units/ship`+spark(_series.ships,'#5599ff'),'#5599ff','#5599ff')}</div>
      <div onclick="openPrepHistory(${insightRange.startsWith('m:')?`'${insightRange.slice(2)}'`:''})" style="cursor:pointer;" title="Open the full prep bill">${kpi('Prep Cost (inc VAT) ▸',fmtGBP2(prepTotal),`${efficiency?'£'+efficiency.toFixed(0)+' of stock per £1 of prep':'click for the full bill'}`+spark(_series.prep,'#cc99ff'),'#cc99ff','#cc99ff')}</div>
    </div>

    <!-- TRENDS & ANALYSIS (top) -->
    ${sectionHead('Trends & Analysis — latest months')}
    ${(()=>{
      const aCard=(label,big,sub,deltaPct,goodWhenDown)=>{
        const col=(deltaPct==null)?'var(--text3)':(((goodWhenDown?deltaPct<-0.5:deltaPct>0.5))?'#4ade80':((goodWhenDown?deltaPct>0.5:deltaPct<-0.5)?'#f87171':'var(--text3)'));
        const arrow=deltaPct==null?'':(deltaPct>0.5?'▲':deltaPct<-0.5?'▼':'→');
        return `<div style="background:var(--bg3);border:1px solid var(--border);border-radius:10px;padding:14px 16px;">
          <div style="font-size:10px;font-weight:800;color:var(--text3);text-transform:uppercase;letter-spacing:.08em;margin-bottom:8px;">${label}</div>
          <div style="font-size:26px;font-weight:900;font-family:var(--num);font-variant-numeric:tabular-nums;color:var(--text);line-height:1;">${big}</div>
          <div style="display:flex;align-items:center;gap:6px;margin-top:7px;">${deltaPct==null?'':`<span style="font-size:11px;font-weight:800;font-family:var(--mono);color:${col};">${arrow} ${Math.abs(deltaPct).toFixed(0)}%</span>`}<span style="font-size:10px;color:var(--text3);">${sub}</span></div>
        </div>`;
      };
      const topSup=supEntries[0];
      const supShare=topSup&&stockValue>0?Math.round(topSup[1].value/stockValue*100):0;
      return `<div class="ig-row ig-4" style="margin-bottom:8px;">
        ${aCard('Units (this mo, so far)',fmt(_curM.units),'vs the first '+_dNow+' day'+(_dNow===1?'':'s')+' of last month ('+fmt(_prevSame)+')',_prevSame?momPct(_curM.units,_prevSame):null,false)}
        <div onclick="openPrepHistory('','bill','unit')" style="cursor:pointer;" title="See it month by month">${aCard('Prep £/unit ▸',ppuCur?'£'+ppuCur.toFixed(2):'—','vs last month'+(ppuPrev?` (was £${ppuPrev.toFixed(2)})`:''),ppuPrev?momPct(ppuCur,ppuPrev):null,true)}</div>
        <div onclick="openPrepHistory('','bill','stock')" style="cursor:pointer;" title="See it month by month">${aCard('Stock per £1 of prep ▸',ratioCur?'£'+ratioCur.toFixed(2):'—','higher is better',null)}</div>
        ${aCard('Top supplier share',topSup?supShare+'%':'—',topSup?topSup[0].slice(0,18):'by COG value',null)}
      </div>`;
    })()}

    <!-- PREP COST (b704: there were two of these panels, same four figures) -->
    ${pcInsights(_PE,pc,rs,re,rlabel)}

    <!-- COG VALUE BY MONTH (clickable) -->
    ${(()=>{const chron=[...monthEntries].reverse();if(!chron.length)return'';const mx=Math.max(...chron.map(([,v])=>v.value),1);
      return `<div style="background:var(--bg2);border:1px solid var(--border);border-radius:8px;padding:14px 16px;">
        <div style="font-size:10px;font-weight:800;color:var(--text3);text-transform:uppercase;letter-spacing:.08em;margin-bottom:12px;">COG Value by Month — tap a month to drill in</div>
        <div style="display:flex;align-items:flex-end;gap:6px;height:120px;">
          ${chron.map(([k,v])=>{const[y,m]=k.split('-');const h=Math.max(4,Math.round((v.value/mx)*92));const active=insightRange==='m:'+k;return `<div onclick="insightRange='m:${k}';renderInsights();" title="${_MON[+m]} ${y}: ${fmtGBP2(v.value)} · ${fmt(v.units)} units" style="flex:1;display:flex;flex-direction:column;align-items:center;gap:5px;cursor:pointer;min-width:0;"><div style="font-size:8px;font-family:var(--mono);color:${active?'#ffaa33':'var(--text3)'};white-space:nowrap;">${v.value>=1000?'£'+(v.value/1000).toFixed(0)+'k':'£'+Math.round(v.value)}</div><div style="width:76%;height:${h}px;background:${active?'#ffaa33':'rgba(255,170,51,.35)'};border-radius:3px 3px 0 0;transition:height .2s;"></div><div style="font-size:10.5px;color:${active?'#ffaa33':'var(--text3)'};font-weight:${active?'800':'400'};">${_MON[+m]} '${y.slice(2)}</div></div>`;}).join('')}
        </div>
      </div>`;})()}

    <!-- TREND -->
    <div class="ig-row ig-2">
      <div class="ic" style="align-items:stretch;text-align:left;">
        <div class="ic-title" style="text-align:left;">Weekly Units Sent — Last 8 Weeks</div>
        ${weekTrend.map(x=>bar(x.lbl,x.u,weekMaxU,'#4ade80',fmt(x.u),52)).join('')}
      </div>
      <div class="ic" style="align-items:stretch;text-align:left;">
        <div class="ic-title" style="text-align:left;">Weekly COG Value — Last 8 Weeks</div>
        ${weekTrend.map(x=>bar(x.lbl,x.v,weekMaxV,'#ffaa33',fmtGBP(x.v),52)).join('')}
      </div>
    </div>

    <!-- COMPOSITION -->
    <div class="ig-row ig-2">
      <div class="ic" style="align-items:stretch;text-align:left;">
        <div class="ic-title" style="text-align:left;">Volume Composition (units)</div>
        ${[['Stock',stockUnits,'#5599ff'],['PLUB',lavUnits,'#cc99ff']].map(([l,u,c])=>bar(l,u,totalUnits||1,c,`${fmt(u)} · ${Math.round(u/(totalUnits||1)*100)}%`,70)).join('')}
      </div>
      <div class="ic" style="align-items:stretch;text-align:left;">
        <div class="ic-title" style="text-align:left;">Stock Type Breakdown (units)</div>
        ${[['Standard',stdUnits,'#5599ff'],['DG',dgUnits,'#ff5555'],['Oversize',osUnits,'#ffaa33']].map(([l,u,c])=>bar(l,u,stockUnits||1,c,`${fmt(u)} · ${Math.round(u/(stockUnits||1)*100)}%`,70)).join('')}
      </div>
    </div>

    <!-- SUPPLIER ANALYSIS -->
    <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:6px;border-bottom:2px solid var(--border);margin-top:6px;">
      <div style="font-size:10px;font-weight:800;color:var(--accent);text-transform:uppercase;letter-spacing:.1em;">Supplier Analysis</div>
      <button onclick="openAllSuppliersModal()" style="padding:6px 16px;background:var(--btn-amber-bg);border:1px solid var(--btn-amber-border);color:var(--btn-amber-text);border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;letter-spacing:.04em;">View All Suppliers ↗</button>
    </div>
    <div class="ig-row ig-3" style="margin-top:8px;">
      ${supEntries.slice(0,3).map(([s,v])=>{const avgCog=v.units?(v.value/v.units).toFixed(2):'—';const avgDays=v.days.length?Math.round(v.days.reduce((a,b)=>a+b,0)/v.days.length):'—';return`<div class="ic" style="cursor:pointer;border-top:3px solid var(--accent);" onclick="openSupplierModal('${s.replace(/'/g,"\\'")}')"><div class="ic-title">${s}</div><div class="ic-val" style="color:#4ade80;font-size:22px;">${fmt(v.units)}</div><div class="ic-sub">units · ${fmtGBP2(v.value)}</div><div style="display:flex;gap:8px;margin-top:6px;justify-content:center;flex-wrap:wrap;"><span style="font-size:11px;color:var(--text3);">£${avgCog}/u</span>${avgDays!=='—'?`<span style="font-size:11px;color:var(--text3);">${avgDays}d transit</span>`:''}${v.issues>0?`<span style="font-size:11px;color:#ff5555;">${v.issues} issues</span>`:''}</div></div>`;}).join('')}
    </div>
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:8px;overflow:hidden;">
      <table style="min-width:unset;width:100%;"><thead style="position:static;"><tr>
        <th class="th-left">Supplier</th><th>Units</th><th>COG Value</th><th>Avg COG/U</th><th>Avg Transit</th><th>Issues</th><th>Issue Value</th><th>Issue Rate</th>
      </tr></thead><tbody>
      ${(()=>{const active=supEntries.filter(([,v])=>v.units>0||v.issues>0).slice(0,5);return active.length?active.map(([s,v])=>{const avgCog=v.units?(v.value/v.units).toFixed(2):'—';const avgDays=v.days.length?Math.round(v.days.reduce((a,b)=>a+b,0)/v.days.length):'—';const ir=v.units?(v.issues/v.units*100).toFixed(1)+'%':'—';return`<tr onclick="openSupplierModal('${s.replace(/'/g,"\\'")}')" style="cursor:pointer;" onmouseover="this.style.background='rgba(245,158,11,.05)'" onmouseout="this.style.background=''"><td class="td-left" style="font-weight:600;">${s} <span style="font-size:11px;color:var(--accent);opacity:.7;">↗</span></td><td style="font-family:var(--mono);font-weight:700;color:#4ade80;">${fmt(v.units)}</td><td style="font-family:var(--mono);font-weight:700;color:#ffaa33;">${fmtGBP(v.value)}</td><td style="font-family:var(--mono);">£${avgCog}</td><td style="font-family:var(--mono);color:${avgDays>10?'#ffaa33':avgDays!=='—'?'#4ade80':'var(--text3)'};">${avgDays!=='—'?avgDays+'d':'—'}</td><td style="font-family:var(--mono);color:${v.issues>0?'#ff5555':'#4ade80'};">${fmt(v.issues)}</td><td style="font-family:var(--mono);color:${v.issueVal>0?'#ff5555':'var(--text3)'};">${v.issueVal>0?fmtGBP(v.issueVal):'—'}</td><td style="font-family:var(--mono);color:${parseFloat(ir)>5?'#ff5555':parseFloat(ir)>0?'#ffaa33':'#4ade80'};">${ir}</td></tr>`;}).join('')+(supEntries.filter(([,v])=>v.units>0||v.issues>0).length>5?`<tr><td colspan="8" style="text-align:center;padding:10px;"><button onclick="openAllSuppliersModal()" style="padding:5px 14px;background:var(--btn-amber-bg);border:1px solid var(--btn-amber-border);color:var(--btn-amber-text);border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;">View all ${supEntries.filter(([,v])=>v.units>0||v.issues>0).length} suppliers ↗</button></td></tr>`:''):`<tr><td colspan="8"><div style="padding:16px;color:var(--text3);text-align:center;">No sent data for this period</div></td></tr>`;})()}
      </tbody></table>
    </div>

    <!-- ACCOUNT ANALYSIS (new) -->
    ${sectionHead('Account Analysis')}
    <div class="ig-row ig-2">
      <div class="ic" style="align-items:stretch;text-align:left;"><div class="ic-title" style="text-align:left;">Units Sent by Account</div>
        ${acctEntries.length?acctEntries.map(([a,v])=>bar(a,v.units,acctMaxU,'#60a5fa',`${fmt(v.units)} · ${fmtGBP(v.value)}`,90)).join(''):`<div style="color:var(--text3);font-size:11px;padding:8px;text-align:center;">No account data</div>`}
      </div>
      <div style="background:var(--bg2);border:1px solid var(--border);border-radius:8px;overflow:hidden;">
        <table style="min-width:unset;width:100%;"><thead style="position:static;"><tr><th class="th-left">Account</th><th>Units</th><th>COG Value</th><th>Shipments</th><th>Issues</th></tr></thead><tbody>
        ${acctEntries.length?acctEntries.map(([a,v])=>`<tr onclick="openAccountModal('${a.replace(/'/g,"\\'")}')" style="cursor:pointer;" onmouseover="this.style.background='rgba(96,165,250,.06)'" onmouseout="this.style.background=''"><td class="td-left" style="font-weight:600;">${a} <span style="font-size:11px;color:var(--accent);opacity:.7;">↗</span></td><td style="font-family:var(--mono);font-weight:700;color:#4ade80;">${fmt(v.units)}</td><td style="font-family:var(--mono);color:#ffaa33;">${fmtGBP(v.value)}</td><td style="font-family:var(--mono);color:var(--text2);">${v.ships.size}</td><td style="font-family:var(--mono);color:${v.issues>0?'#ff5555':'var(--text3)'};">${v.issues||'—'}</td></tr>`).join(''):`<tr><td colspan="5"><div style="padding:16px;color:var(--text3);text-align:center;">No account data</div></td></tr>`}
        </tbody></table>
      </div>
    </div>

    <!-- CLAIMS & ISSUES (from claims array) -->
    ${sectionHead('Claims & Issues')}
    <div class="ig-row ig-4">
      ${kpi('Missing',fmt(missingUnits),`${fmtGBP2(missingVal)} · ${missingC.length} claim${missingC.length!==1?'s':''}`,missingUnits>0?'#ff5555':'#4ade80',missingUnits>0?'#ff5555':'')}
      ${kpi('Damaged',fmt(damagedUnits),`${fmtGBP2(damagedVal)} · ${damagedC.length} claim${damagedC.length!==1?'s':''}`,damagedUnits>0?'#ff5555':'#4ade80',damagedUnits>0?'#ff5555':'')}
      ${kpi('Open £ At Risk',fmtGBP2(totalAtRisk),`${openClaims.length} open claim${openClaims.length!==1?'s':''}`,totalAtRisk>0?'#ff5555':'#4ade80',totalAtRisk>0?'#ff5555':'')}
      ${kpi('Recovered',fmtGBP2(recovered),stillOwed>0?`${fmtGBP2(stillOwed)} still owed`:`${resolvedClaims.length} resolved`,'#4ade80','#4ade80')}
    </div>
    ${claims.length?`<div style="background:var(--bg2);border:1px solid var(--border);border-radius:8px;overflow:hidden;">
      <div style="padding:10px 14px;font-size:10px;font-weight:800;color:var(--accent);border-bottom:1px solid var(--border);">All Actions &amp; Claims (${claims.length})</div>
      <table style="min-width:unset;width:100%;"><thead style="position:static;"><tr>
        <th>Raised</th><th class="th-left">Supplier</th><th class="th-left">Account</th><th class="th-left">SKU</th><th>Type</th><th>Units</th><th>Value</th><th>Status</th><th>Days Open</th>
      </tr></thead><tbody>
      ${[...claims].sort((a,b)=>(b.raisedAt||'').localeCompare(a.raisedAt||'')).map(c=>{const daysOpen=c.raisedAt?Math.floor((new Date()-new Date(c.raisedAt))/864e5):0;const st=cStatus(c);const isOpen=st!=='Resolved';const statusCol=st==='Issue'?'#ff5555':st==='Open'?'#f97316':st==='Chasing'?'#fbbf24':'#4ade80';return`<tr><td style="font-size:10px;">${(c.raisedAt||c.date||'—').toString().slice(0,10)}</td><td class="td-left" style="font-weight:600;">${c.sup||'—'}</td><td class="td-left" style="font-size:10px;color:var(--text2);">${c.acct||'—'}</td><td class="td-left" style="font-size:10px;font-family:var(--mono);">${(c.sku||'').substring(0,22)}</td><td style="font-size:10px;color:#ff9999;">${c.issT||'—'}</td><td style="font-family:var(--mono);color:#ff5555;">${c.dif||0}</td><td style="font-family:var(--mono);color:#ffaa33;">${fmtGBP(c.claimValue||0)}</td><td style="font-size:10px;font-weight:700;color:${statusCol};">${st}</td><td style="font-family:var(--mono);color:${isOpen&&daysOpen>14?'#ff5555':isOpen?'#ffaa33':'var(--text3)'};">${isOpen?daysOpen+'d':'—'}</td></tr>`;}).join('')}
      </tbody></table>
    </div>`:`<div style="color:var(--text3);font-size:11px;padding:8px 0;">No claims or actions raised yet</div>`}

    <!-- LAVARION DEEP DIVE -->
    ${sectionHead('PLUB Deep-Dive')}
    <div class="ig-row ig-4">
      ${kpi('PLUB Units ('+rlabel+')',fmt(lavUnits),fmtGBP2(lavValue),'#cc99ff','#cc99ff')}
      ${kpi('PLUB Shipments',fmt(lavShipIds.size),'FBA IDs','#cc99ff')}
      ${kpi('Active ASINs',fmt(lavAsins.length),'products on file','#cc99ff')}
      ${kpi('All-Time PLUB',fmt(lavShipments.reduce((a,s)=>a+(s.units||0),0)),fmtGBP2(lavShipments.reduce((a,s)=>a+((s.cost||0)*(s.units||0)),0)),'#4ade80','#4ade80')}
    </div>
    <div class="ig-row ig-2">
      <div class="ic" style="align-items:stretch;text-align:left;"><div class="ic-title" style="text-align:left;">PLUB Shipments (last 10)</div>
        ${lavShipments.length?`<table style="width:100%;min-width:unset;border:none;"><thead style="position:static;"><tr><th style="font-size:11px;padding:3px 6px;background:none;border:none;color:var(--text3);text-align:left;">Date</th><th class="th-left" style="font-size:11px;padding:3px 6px;background:none;border:none;color:var(--text3);">Product</th><th style="font-size:11px;padding:3px 6px;background:none;border:none;color:var(--text3);">Units</th><th style="font-size:11px;padding:3px 6px;background:none;border:none;color:var(--text3);">Total</th></tr></thead><tbody>${[...lavShipments].sort((a,b)=>(b.date||'').localeCompare(a.date||'')).slice(0,10).map(s=>`<tr><td style="font-size:10px;font-family:var(--mono);color:var(--text3);padding:3px 6px;border-color:var(--border);">${s.date||'—'}</td><td class="td-left" style="font-size:10px;padding:3px 6px;border-color:var(--border);max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${s.prod}">${s.prod}</td><td style="font-family:var(--mono);font-weight:700;color:#4ade80;padding:3px 6px;border-color:var(--border);">${s.units}</td><td style="font-family:var(--mono);font-weight:700;color:#ffaa33;padding:3px 6px;border-color:var(--border);">${fmtGBP2((s.cost||0)*(s.units||0))}</td></tr>`).join('')}</tbody></table>`:`<div style="color:var(--text3);font-size:11px;padding:8px 0;text-align:center;">No PLUB shipments yet</div>`}
      </div>
      <div class="ic" style="align-items:stretch;text-align:left;"><div class="ic-title" style="text-align:left;">Top PLUB ASINs (all-time units)</div>
        ${(()=>{const g={};lavShipments.forEach(s=>{const k=s.asin||s.sku||s.prod||'?';if(!g[k])g[k]={u:0,v:0,prod:s.prod||k};g[k].u+=s.units||0;g[k].v+=(s.cost||0)*(s.units||0);});const e=Object.values(g).sort((a,b)=>b.u-a.u).slice(0,8);const mx=Math.max(...e.map(x=>x.u),1);return e.length?e.map(x=>bar((x.prod||'').slice(0,16),x.u,mx,'#cc99ff',`${fmt(x.u)} · ${fmtGBP(x.v)}`,100)).join(''):`<div style="color:var(--text3);font-size:11px;padding:8px;text-align:center;">No data</div>`;})()}
      </div>
    </div>

    <!-- MONTHLY HISTORY (permanent) -->
    ${sectionHead('Monthly History (all-in) — tap a month to view it')}
    ${(()=>{
      const chron=[...monthEntries].reverse(); // oldest → newest
      if(!chron.length)return'';
      const mxU=Math.max(...chron.map(([,v])=>v.units),1);
      return `<div style="background:var(--bg2);border:1px solid var(--border);border-radius:8px;padding:14px 16px;margin-bottom:10px;">
        <div style="font-size:10px;font-weight:800;color:var(--text3);text-transform:uppercase;letter-spacing:.08em;margin-bottom:12px;">Units Sent by Month — tap a bar</div>
        <div style="display:flex;align-items:flex-end;gap:6px;height:130px;">
          ${chron.map(([k,v])=>{const[y,m]=k.split('-');const h=Math.max(4,Math.round((v.units/mxU)*100));const active=insightRange==='m:'+k;return `<div onclick="insightRange='m:${k}';renderInsights();" title="${_MON[+m]} ${y}: ${fmt(v.units)} units · prep ${fmtGBP2(v.prep)}" style="flex:1;display:flex;flex-direction:column;align-items:center;gap:5px;cursor:pointer;min-width:0;">
            <div style="font-size:9px;font-family:var(--mono);color:${active?'#4ade80':'var(--text3)'};font-weight:700;white-space:nowrap;">${fmt(v.units)}</div>
            <div style="width:76%;height:${h}px;background:${active?'#4ade80':'rgba(85,255,85,.35)'};border-radius:3px 3px 0 0;transition:height .2s;"></div>
            <div style="font-size:9px;color:${active?'#4ade80':'var(--text3)'};font-weight:${active?'800':'400'};white-space:nowrap;">${_MON[+m]} '${y.slice(2)}</div>
          </div>`;}).join('')}
        </div>
      </div>`;
    })()}
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:8px;overflow:hidden;">
      <table style="min-width:unset;width:100%;"><thead style="position:static;"><tr><th class="th-left">Month</th><th>Units Sent</th><th>COG Value</th><th>Prep Cost</th><th>COG : Prep</th></tr></thead><tbody>
      ${monthEntries.length?monthEntries.map(([k,v])=>{const[y,m]=k.split('-');const lbl=_MON[+m]+' '+y;const ratio=v.prep>0?(v.value/v.prep).toFixed(1)+'×':'—';const active=insightRange==='m:'+k;return`<tr onclick="insightRange='m:${k}';renderInsights();" style="cursor:pointer;${active?'background:rgba(85,255,85,.06);':''}" onmouseover="this.style.background='rgba(245,158,11,.05)'" onmouseout="this.style.background='${active?'rgba(85,255,85,.06)':''}'"><td class="td-left" style="font-weight:600;">${lbl} <span style="font-size:11px;color:var(--accent);opacity:.7;">↗</span></td><td style="font-family:var(--mono);font-weight:700;color:#4ade80;">${fmt(v.units)}</td><td style="font-family:var(--mono);color:#ffaa33;">${fmtGBP(v.value)}</td><td style="font-family:var(--mono);color:#cc99ff;">${fmtGBP2(v.prep)}</td><td style="font-family:var(--mono);color:var(--text2);">${ratio}</td></tr>`;}).join(''):`<tr><td colspan="5"><div style="padding:16px;color:var(--text3);text-align:center;">No history yet</div></td></tr>`}
      </tbody></table>
    </div>

  </div>`;
}

// ── INSIGHTS ENGINE ───────────────────────────────────────────────────────────
function buildMonthMap(filterFn){
  const map={};
  const addRow=(key,label,r)=>{
    if(!map[key])map[key]={label,rows:[],lavRows:[],shipIds:new Set()};
    map[key].rows.push(r);
    if(r.shipId)map[key].shipIds.add(r.shipId);
  };
  const addLav=(key,label,s)=>{
    if(!map[key])map[key]={label,rows:[],lavRows:[],shipIds:new Set()};
    map[key].lavRows.push(s);
    if(s.shipId)map[key].shipIds.add(s.shipId);
  };
  /* Part Sent rows shipped real units too — they count in the month they went */
  rows.filter(r=>r.sentDate&&(r.sent==='Yes'||(parseInt(r.ship)||0)>0)&&(!filterFn||filterFn(r.sentDate))).forEach(r=>{
    const[y,m]=r.sentDate.split('-');
    const key=y+'-'+m;
    addRow(key,new Date(+y,+m-1,1).toLocaleString('en-GB',{month:'long',year:'numeric'}),r);
  });
  lavShipments.filter(s=>s.date&&(!filterFn||filterFn(s.date))).forEach(s=>{
    const[y,m]=s.date.split('-');
    const key=y+'-'+m;
    addLav(key,new Date(+y,+m-1,1).toLocaleString('en-GB',{month:'long',year:'numeric'}),s);
  });
  return map;
}

function calcInsMetrics(sentRowsArr,lavArr,boxMap,range,PE){
  /* b628: given a range ({s,e} ISO dates, or a 'YYYY-MM' month), every figure comes from the
     prep cost engine — units in the month they went, each month at its own band. Without
     one, the old row-based sums (the charts' units and COG still use them). */
  if(range){PE=PE||prepEngine();return typeof range==='string'?PE.priceMonth(range):PE.priceRange(range.s,range.e);}
  const pc=calcImpliedPrepCost(sentRowsArr,lavArr,boxMap||{});
  const skus=new Set(sentRowsArr.map(r=>r.sku)).size;
  const asins=new Set(sentRowsArr.map(r=>r.asin).filter(Boolean)).size;
  const cog=sentRowsArr.reduce((a,r)=>a+(parseSKU(r.sku).cogs*(r.ship||0)),0);
  const lavCog=lavArr.reduce((a,s)=>a+((s.cost||0)*(s.units||0)),0);
  const ships=new Set([...sentRowsArr.map(r=>r.shipId),...lavArr.map(s=>s.shipId)].filter(Boolean)).size;
  return{...pc,skus,asins,cog:cog+lavCog,ships};
}

// Sent Mix card: 'week' or 'month' view of the stacked composition bar.
let _mixPeriod='week';
function setMixPeriod(p){_mixPeriod=p;renderDashboard();}

// Prep metrics for a date range.
function prepExpMetrics(s,e,PE){
  /* b628: the prep cost engine — every unit in the month it went, each month at its own band */
  const d=x=>x instanceof Date?`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`:String(x||'').slice(0,10);
  return (PE||prepEngine()).priceRange(d(s),d(e));
}
// ── Insights detail popups (Units / COG / Account / Prep efficiency) ──────────
const _MONA=['','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function _insMonthSeries(){
  const mm=buildMonthMap(null),_PEs=prepEngine();
  return Object.keys(mm).sort().slice(-10).map(k=>{
    const md=mm[k];const bm=Object.fromEntries(Object.entries(shipBoxes).filter(([sid])=>md.shipIds.has(sid)));
    const m=calcInsMetrics(md.rows,md.lavRows,bm);const P=_PEs.priceMonth(k);const[y,mo]=k.split('-');   /* b628: prep from the engine */
    // per-month sent mix: OA rows bucketed by shipType, all Lavarion its own bucket
    const _u=r=>(r.ship||r.shi||0);let _std=0,_dg=0,_os=0;
    md.rows.forEach(r=>{const t=(r.shipType||(typeof _shipTypeCache!=='undefined'&&_shipTypeCache[r.shipId])||'Standard');if(t==='DG')_dg+=_u(r);else if(t==='Oversize')_os+=_u(r);else _std+=_u(r);});
    const _lav=md.lavRows.reduce((a,s)=>a+(s.units||0),0);
    return{key:k,short:_MONA[+mo]+" '"+y.slice(2),units:m.totalUnits||0,cog:m.cog||0,prep:P.withVat||0,
      lav:m.lavUnits||0,stock:(m.totalUnits||0)-(m.lavUnits||0),
      skus:m.skus||0,asins:m.asins||0,ships:m.ships||0,boxes:m.totalBoxes||0,
      mixStd:_std,mixDG:_dg,mixOS:_os,mixLav:_lav,
      cogPerUnit:m.totalUnits?(m.cog/m.totalUnits):0,
      ppu:P.totalUnits?(P.withVat/P.totalUnits):0,ratio:P.withVat?(P.cog/P.withVat):0};
  });
}
function _insBars(series,key,color,fmtFn,onClickMonth){
  if(!series.length)return'<div style="color:var(--text3);padding:20px;text-align:center;">No data yet</div>';
  const mx=Math.max(...series.map(s=>s[key]),1);
  return `<div style="display:flex;align-items:flex-end;gap:5px;height:130px;">${series.map(s=>{const h=Math.max(4,Math.round((s[key]/mx)*100));return `<div ${onClickMonth?`onclick="${onClickMonth}('${s.key}')"`:''} title="${s.short}: ${fmtFn(s[key])}" style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;${onClickMonth?'cursor:pointer;':''}min-width:0;"><div style="font-size:8px;font-family:var(--mono);color:var(--text3);white-space:nowrap;">${fmtFn(s[key])}</div><div style="width:74%;height:${h}px;background:${color};border-radius:3px 3px 0 0;opacity:.82;"></div><div style="font-size:10.5px;color:var(--text3);">${s.short}</div></div>`;}).join('')}</div>`;
}
function _deltaBadge(cur,prev,goodWhenDown){
  const pct=prev>0?((cur-prev)/prev*100):(cur>0?100:0);
  const col=((goodWhenDown?pct<-0.5:pct>0.5))?'#4ade80':((goodWhenDown?pct>0.5:pct<-0.5)?'#f87171':'var(--text3)');
  const arrow=pct>0.5?'▲':pct<-0.5?'▼':'→';
  return `<span style="font-family:var(--mono);font-weight:800;color:${col};">${arrow} ${Math.abs(pct).toFixed(0)}%</span>`;
}
function _insShow(title,html){document.getElementById('insDetailTitle').textContent=title;document.getElementById('insDetailBody').innerHTML=html;om('insDetailModal');}
function _drillMonth(k){cm('insDetailModal');insightRange='m:'+k;renderInsights();}

function openUnitsExplorer(){
  const s=_insMonthSeries();const cur=s[s.length-1]||{units:0,stock:0,lav:0},prev=s[s.length-2]||{units:0};
  const tot=cur.units||1;
  _insShow('Units Sent — Trend & Breakdown',`
    <div style="font-size:11px;color:var(--text3);margin-bottom:6px;">Units sent per month — tap a bar to open that month.</div>
    ${_insBars(s,'units','#4ade80',fmt,'_drillMonth')}
    <div style="display:flex;gap:8px;margin:16px 0 14px;">
      <div style="flex:1;background:var(--bg3);border-radius:8px;padding:12px;text-align:center;"><div style="font-size:22px;font-weight:900;font-family:var(--num);font-variant-numeric:tabular-nums;color:#4ade80;">${fmt(cur.units)}</div><div style="font-size:11px;color:var(--text3);margin-top:3px;">This month · ${_deltaBadge(cur.units,prev.units,false)} vs last</div></div>
      <div style="flex:1;background:var(--bg3);border-radius:8px;padding:12px;text-align:center;"><div style="font-size:22px;font-weight:900;font-family:var(--num);font-variant-numeric:tabular-nums;color:#5599ff;">${fmt(cur.stock)}</div><div style="font-size:11px;color:var(--text3);margin-top:3px;">Stock · ${Math.round(cur.stock/tot*100)}%</div></div>
      <div style="flex:1;background:var(--bg3);border-radius:8px;padding:12px;text-align:center;"><div style="font-size:22px;font-weight:900;font-family:var(--num);font-variant-numeric:tabular-nums;color:#cc99ff;">${fmt(cur.lav)}</div><div style="font-size:11px;color:var(--text3);margin-top:3px;">PLUB · ${Math.round(cur.lav/tot*100)}%</div></div>
    </div>
    <div style="font-size:11px;color:var(--text3);">"This month" = latest calendar month so far.</div>`);
}
function openCogExplorer(){
  const s=_insMonthSeries();const cur=s[s.length-1]||{cog:0},prev=s[s.length-2]||{cog:0};
  const sup={};rows.filter(r=>r.sent==='Yes').forEach(r=>{const k=r.sup||'—';if(!sup[k])sup[k]={u:0,c:0};const u=r.ship||0;sup[k].u+=u;sup[k].c+=(parseSKU(r.sku).cogs||0)*u;});
  const se=Object.entries(sup).filter(([,v])=>v.c>0).sort((a,b)=>b[1].c-a[1].c).slice(0,10);const mx=Math.max(...se.map(([,v])=>v.c),1);
  _insShow('COG Value — Trend & By Supplier',`
    <div style="font-size:11px;color:var(--text3);margin-bottom:6px;">COG value sent per month — tap a bar to open that month.</div>
    ${_insBars(s,'cog','#ffaa33',v=>v>=1000?'£'+(v/1000).toFixed(0)+'k':'£'+Math.round(v),'_drillMonth')}
    <div style="background:var(--bg3);border-radius:8px;padding:12px;margin:16px 0 6px;text-align:center;"><div style="font-size:24px;font-weight:900;font-family:var(--num);font-variant-numeric:tabular-nums;color:#ffaa33;">${fmtGBP2(cur.cog)}</div><div style="font-size:11px;color:var(--text3);margin-top:3px;">This month · ${_deltaBadge(cur.cog,prev.cog,false)} vs last</div></div>
    <div style="font-size:10px;font-weight:800;color:var(--text3);text-transform:uppercase;letter-spacing:.08em;margin:14px 0 8px;">COG by Supplier (all-time)</div>
    ${se.length?se.map(([s2,v])=>`<div style="display:flex;align-items:center;gap:8px;padding:5px 0;"><div style="width:120px;font-size:11px;font-weight:600;color:var(--text2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${s2}</div><div style="flex:1;height:7px;background:var(--bg);border-radius:4px;overflow:hidden;"><div style="height:100%;width:${Math.round(v.c/mx*100)}%;background:#ffaa33;border-radius:4px;"></div></div><div style="width:64px;text-align:right;font-size:11px;font-family:var(--mono);font-weight:700;color:#ffaa33;">${fmtGBP(v.c)}</div></div>`).join(''):'<div style="color:var(--text3);padding:10px;text-align:center;">No supplier data</div>'}`);
}
function openAccountModal(acct){
  const a=String(acct);
  const sent=rows.filter(r=>r.sent==='Yes'&&(r.acct||'—')===a);
  const units=sent.reduce((x,r)=>x+(r.ship||0),0);
  const cog=sent.reduce((x,r)=>x+(parseSKU(r.sku).cogs||0)*(r.ship||0),0);
  const ships=new Set(sent.filter(r=>r.shipId).map(r=>r.shipId)).size;
  const issues=rows.filter(r=>(r.acct||'—')===a&&r.issueQty>0).reduce((x,r)=>x+(r.issueQty||0),0);
  const mser={};sent.forEach(r=>{const k=(r.sentDate||'').slice(0,7);if(!k)return;mser[k]=(mser[k]||0)+(r.ship||0);});
  const keys=Object.keys(mser).sort().slice(-10);
  const series=keys.map(k=>{const[y,mo]=k.split('-');return{key:k,short:_MONA[+mo]+" '"+y.slice(2),units:mser[k]};});
  _insShow('Account — '+a,`
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:16px;">
      ${[['Units',fmt(units),'#4ade80'],['COG Value',fmtGBP2(cog),'#ffaa33'],['Shipments',fmt(ships),'#5599ff'],['Issue Units',fmt(issues),issues>0?'#f87171':'#64748b']].map(([l,v,c])=>`<div style="background:var(--bg3);border-radius:8px;padding:12px;text-align:center;"><div style="font-size:20px;font-weight:900;font-family:var(--num);font-variant-numeric:tabular-nums;color:${c};line-height:1;">${v}</div><div style="font-size:9.5px;color:var(--text3);margin-top:4px;text-transform:uppercase;letter-spacing:.06em;">${l}</div></div>`).join('')}
    </div>
    <div style="font-size:10px;font-weight:800;color:var(--text3);text-transform:uppercase;letter-spacing:.08em;margin-bottom:8px;">Units sent by month — ${a}</div>
    ${_insBars(series,'units','#60a5fa',fmt,null)}`);
}

// "This Month vs Last Month" comparison popup — opened from the overview tiles.
function openInsCompare(){
  const box=document.getElementById('insCompareBody');if(!box)return;
  const now=new Date();
  const PE=prepEngine();
  const tm=prepExpMetrics(new Date(now.getFullYear(),now.getMonth(),1),now,PE);
  const dayNo=now.getDate(),_lmDays=new Date(now.getFullYear(),now.getMonth(),0).getDate();
  const lm=prepExpMetrics(new Date(now.getFullYear(),now.getMonth()-1,1),new Date(now.getFullYear(),now.getMonth()-1,Math.min(dayNo,_lmDays)),PE);   /* b703: the same days */
  // 6-month series per metric for the mini trend.
  const keys=PE.months().filter(k=>k<=todayISO().slice(0,7)&&PE.priceMonth(k).totalUnits>0).slice(-6);
  const ser={units:[],cog:[],ships:[],prep:[]};
  keys.forEach(k=>{const x=PE.priceMonth(k);ser.units.push(x.totalUnits||0);ser.cog.push(x.cog||0);ser.ships.push(x.ships||0);ser.prep.push(x.withVat||0);});
  const miniTrend=(vals,color)=>{
    if(!vals.length)return'';const max=Math.max(...vals,1);
    return `<div style="display:flex;align-items:flex-end;gap:3px;height:34px;">${vals.map((v,i)=>`<div title="${keys[i]}: ${v}" style="flex:1;height:${Math.max(3,Math.round((v/max)*34))}px;background:${i===vals.length-1?color:color+'66'};border-radius:2px 2px 0 0;"></div>`).join('')}</div>`;
  };
  const card=(label,thisV,lastV,fmtFn,color,series,costs)=>{
    const pct=lastV>0?((thisV-lastV)/lastV*100):(thisV>0?100:0);
    const up=pct>0.5,down=pct<-0.5;
    const dCol=(costs?down:up)?'#4ade80':(costs?up:down)?'#f87171':'var(--text3)';
    const arrow=up?'▲':down?'▼':'→';
    return `<div style="background:var(--bg3);border:1px solid var(--border);border-radius:8px;padding:12px 14px;">
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;">
        <div style="font-size:10px;font-weight:800;color:var(--text3);text-transform:uppercase;letter-spacing:.08em;">${label}</div>
        <div style="font-size:11px;font-weight:800;font-family:var(--mono);color:${dCol};">${arrow} ${Math.abs(pct).toFixed(0)}%</div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:8px;">
        <div><div style="font-size:10.5px;color:var(--text3);">This month (to day ${dayNo})</div><div style="font-size:20px;font-weight:900;font-family:var(--num);font-variant-numeric:tabular-nums;color:${color};line-height:1.1;">${fmtFn(thisV)}</div></div>
        <div style="text-align:right;"><div style="font-size:10.5px;color:var(--text3);">Last month (to day ${Math.min(dayNo,_lmDays)})</div><div style="font-size:14px;font-weight:700;font-family:var(--mono);color:var(--text2);line-height:1.1;">${fmtFn(lastV)}</div></div>
      </div>
      ${miniTrend(series,color)}
    </div>`;
  };
  box.innerHTML=`
    <div style="font-size:11px;color:var(--text3);margin-bottom:14px;line-height:1.4;">This month so far against the same days last month. Bars show whole months, the last ${keys.length} months.</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
      ${card('Units Sent',tm.totalUnits||0,lm.totalUnits||0,fmt,'#4ade80',ser.units)}
      ${card('COG Value',tm.cog||0,lm.cog||0,fmtGBP2,'#ffaa33',ser.cog)}
      ${card('Shipments',tm.ships||0,lm.ships||0,fmt,'#5599ff',ser.ships)}
      ${card('Prep (inc VAT)',tm.withVat||0,lm.withVat||0,fmtGBP2,'#cc99ff',ser.prep,true)}
    </div>
    <div style="margin-top:12px;text-align:center;"><button onclick="cm('insCompareModal');openPrepHistory()" style="padding:7px 14px;background:rgba(204,153,255,.12);border:1px solid rgba(204,153,255,.35);color:#cc99ff;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;">Open the full prep bill →</button></div>`;
  om('insCompareModal');
}

function saveSettingsPrepFees(){
  /* b713: a blank or minus rate saved as it was, for everyone, and moved every prep cost */
  const _pf=['tier1p','tier2p','tier3p','tier4p','boxCost','dgExtraPerBox','osCostPerUnit','plubCostPerUnit','expectedMonthlyUnits'],_max=k=>k==='expectedMonthlyUnits'?1e6:100;
  const _badPf=_pf.map(k=>document.getElementById('pf-'+k)).filter(el=>el&&(String(el.value).trim()===''||!(parseFloat(el.value)>=0)||parseFloat(el.value)>_max(el.id.slice(3))));
  document.querySelectorAll('[id^="pf-"]').forEach(el=>{el.style.borderColor='';});
  if(_badPf.length){_badPf.forEach(el=>{el.style.borderColor='var(--red)';});_badPf[0].focus();toast('Not saved. The red box needs a number, 0 or more.','er');return;}
  _pf.forEach(k=>{const el=document.getElementById('pf-'+k);if(el)prepFees[k]=parseFloat(el.value);});
  /* b713: it said saved whether or not the database took it */
  Promise.resolve(savePrepFees()).then(ok=>{
    if(ok===false){toast('Not saved — the database did not answer. Your numbers are still in the boxes, press Save again.','er');return;}
    const saved=document.getElementById('prepFeeSaved');
    if(saved){saved.style.display='inline';setTimeout(()=>saved.style.display='none',2000);}
    toast('✓ Prep fee rates saved');});
}
function resetPrepFees(){
  showConfirm('Reset prep fees?','This resets all rates to the Source 2 Store defaults.',()=>{
    prepFees={...PREP_FEE_DEFAULTS};
    savePrepFees();
    ['tier1p','tier2p','tier3p','tier4p','boxCost','dgExtraPerBox','osCostPerUnit','plubCostPerUnit','expectedMonthlyUnits'].forEach(k=>{
      const el=document.getElementById('pf-'+k);
      if(el)el.value=prepFees[k];
    });
    toast('Prep fees reset to defaults');
  });
}
function updatePrepFeePreview(){}
function openAllSuppliersModal(){
  // Reuse the supplier modal with a full table of all suppliers
  document.getElementById('supplierModalTitle').textContent='All Supplier Analysis';
  const body=document.getElementById('supplierModalBody');
  // Build supplier map from all rows
  const supMap={};
  rows.forEach(r=>{
    const s=r.sup||'Unknown';
    if(!supMap[s])supMap[s]={units:0,value:0,orders:new Set(),issues:0,issueVal:0,days:[]};
    if(r.sent==='Yes'){supMap[s].units+=r.ship||0;supMap[s].value+=parseSKU(r.sku).cogs*(r.ship||0);}
    if(r.oid)supMap[s].orders.add(r.oid);
    if(r.issueQty>0){supMap[s].issues+=r.issueQty||0;supMap[s].issueVal+=parseSKU(r.sku).cogs*(r.issueQty||0);}
    if(r.sentDate&&r.date){
      const[dd,mm]=(r.date||'').split('/');
      if(dd&&mm){const ord=orderDay(r.date,r.sentDate,0)||new Date(NaN);const snt=new Date(r.sentDate);const d=Math.round((snt-ord)/(864e5));if(d>=0&&d<200)supMap[s].days.push(d);}
    }
  });
  const entries=Object.entries(supMap).sort((a,b)=>b[1].value-a[1].value);
  body.innerHTML=`
    <div style="margin-bottom:12px;font-size:11px;color:var(--text3);">${entries.length} suppliers · Click any row for full detail</div>
    <table style="min-width:unset;width:100%;">
      <thead style="position:static;"><tr>
        <th class="th-left">Supplier</th>
        <th>Units Sent</th><th>COG Value</th><th>Avg COG/Unit</th>
        <th>Avg Transit</th><th>Issues</th><th>Issue Value</th><th>Issue Rate</th>
      </tr></thead>
      <tbody>
      ${entries.map(([s,v])=>{
        const avgCog=v.units?((v.value/v.units).toFixed(2)):'—';
        const avgDays=v.days.length?Math.round(v.days.reduce((a,b)=>a+b,0)/v.days.length):'—';
        const issueRate=v.units?(v.issues/v.units*100).toFixed(1)+'%':'—';
        return`<tr onclick="openSupplierModal('${s.replace(/'/g,"\\'")}');cm('supplierModal');setTimeout(()=>openSupplierModal('${s.replace(/'/g,"\\'")}'),50);" style="cursor:pointer;" onmouseover="this.style.background='rgba(245,158,11,.05)'" onmouseout="this.style.background=''">
          <td class="td-left" style="font-weight:600;">${s} <span style="font-size:11px;color:var(--accent);">↗</span></td>
          <td style="font-family:var(--mono);font-weight:700;color:#4ade80;">${fmt(v.units)}</td>
          <td style="font-family:var(--mono);font-weight:700;color:#ffaa33;">${fmtGBP2(v.value)}</td>
          <td style="font-family:var(--mono);">£${avgCog}</td>
          <td style="font-family:var(--mono);color:${avgDays>10?'#ffaa33':avgDays!=='—'?'#4ade80':'var(--text3)'};">${avgDays!=='—'?avgDays+'d':avgDays}</td>
          <td style="font-family:var(--mono);color:${v.issues>0?'#ff5555':'#4ade80'};">${fmt(v.issues)}</td>
          <td style="font-family:var(--mono);color:${v.issueVal>0?'#ff5555':'var(--text3)'};">${v.issueVal>0?fmtGBP2(v.issueVal):'—'}</td>
          <td style="font-family:var(--mono);color:${parseFloat(issueRate)>5?'#ff5555':parseFloat(issueRate)>0?'#ffaa33':'#4ade80'};">${issueRate}</td>
        </tr>`;
      }).join('')}
      </tbody>
    </table>`;
  om('supplierModal');
}
function openSupplierModal(sup){
  document.getElementById('supplierModalTitle').textContent=sup+' — Supplier Insight';
  const body=document.getElementById('supplierModalBody');

  // All rows from this supplier
  const supRows=rows.filter(r=>r.sup===sup);
  const sentRows=supRows.filter(r=>r.sent==='Yes'&&r.sentDate);
  const activeRows=supRows.filter(r=>r.status!=='Sent to Amazon');
  const transitRows=supRows.filter(r=>_toArrive(r)>0);
  const issueRows=supRows.filter(r=>r.issueQty>0);
  const supClaims=claims.filter(c=>c.sup===sup);

  // Units
  const totalOrdered=supRows.reduce((a,r)=>a+(r.exp||0),0);
  const totalSent=sentRows.reduce((a,r)=>a+(r.ship||0),0);
  const totalInTransit=transitRows.reduce((a,r)=>a+_toArrive(r),0);
  const totalIssueUnits=issueRows.reduce((a,r)=>a+(r.issueQty||0),0);

  // Values
  const totalOrderedVal=supRows.reduce((a,r)=>a+(parseSKU(r.sku).cogs*(r.exp||0)),0);
  const totalSentVal=sentRows.reduce((a,r)=>a+(parseSKU(r.sku).cogs*(r.ship||0)),0);
  const totalIssueVal=issueRows.reduce((a,r)=>a+(parseSKU(r.sku).cogs*(r.issueQty||0)),0);
  const totalClaimVal=supClaims.reduce((a,c)=>a+(c.claimValue||0),0);

  // Avg COG per unit
  const avgCog=totalSent?(totalSentVal/totalSent).toFixed(2):'—';

  // Avg days in transit
  const daysList=sentRows.filter(r=>r.date).map(r=>{
    const[dd,mm]=(r.date||'').split('/');
    if(!dd||!mm)return null;
    const ordered=orderDay(r.date,r.sentDate,0);if(!ordered)return null;
    const sent=new Date(r.sentDate);
    const d=Math.round((sent-ordered)/(864e5));
    return d>=0&&d<200?d:null;
  }).filter(x=>x!==null);
  const avgDays=daysList.length?Math.round(daysList.reduce((a,b)=>a+b,0)/daysList.length):'—';
  const minDays=daysList.length?Math.min(...daysList):'—';
  const maxDays=daysList.length?Math.max(...daysList):'—';

  // Unique ASINs and SKUs
  const uniqueAsins=new Set(supRows.map(r=>r.asin)).size;
  const uniqueSkus=new Set(supRows.map(r=>r.sku)).size;
  const shipIds=new Set(sentRows.filter(r=>r.shipId).map(r=>r.shipId));

  // Issue rate
  const issueRate=totalOrdered?(totalIssueUnits/totalOrdered*100).toFixed(1)+'%':'0%';

  body.innerHTML=`
    <!-- SUMMARY KPIs -->
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:16px;">
      ${[
        ['Total Ordered',fmt(totalOrdered)+' units',fmtGBP(totalOrderedVal),'#5599ff'],
        ['Total Sent',fmt(totalSent)+' units',fmtGBP(totalSentVal),'#4ade80'],
        ['In Transit',fmt(totalInTransit)+' units','currently','#ffaa33'],
        ['Avg COG/Unit','£'+avgCog,'per unit sent','#cc99ff'],
      ].map(([t,v,s,c])=>`<div style="background:var(--bg3);border:1px solid var(--border);border-radius:8px;padding:12px;text-align:center;">
        <div style="font-size:10px;font-weight:800;color:var(--text3);text-transform:uppercase;letter-spacing:.08em;margin-bottom:6px;">${t}</div>
        <div style="font-size:20px;font-weight:900;font-family:var(--num);font-variant-numeric:tabular-nums;color:${c};">${v}</div>
        <div style="font-size:10px;color:var(--text3);margin-top:3px;">${s}</div>
      </div>`).join('')}
    </div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:16px;">
      ${[
        ['Unique SKUs',fmt(uniqueSkus),'product lines','#5599ff'],
        ['Unique ASINs',fmt(uniqueAsins),'ASINs','#5599ff'],
        ['Shipments',fmt(shipIds.size),'FBA IDs','#ffaa33'],
        ['Avg Transit',avgDays!=='—'?avgDays+'d':'—',minDays!=='—'?`${minDays}d min · ${maxDays}d max`:'no data','#86efac'],
      ].map(([t,v,s,c])=>`<div style="background:var(--bg3);border:1px solid var(--border);border-radius:8px;padding:12px;text-align:center;">
        <div style="font-size:10px;font-weight:800;color:var(--text3);text-transform:uppercase;letter-spacing:.08em;margin-bottom:6px;">${t}</div>
        <div style="font-size:20px;font-weight:900;font-family:var(--num);font-variant-numeric:tabular-nums;color:${c};">${v}</div>
        <div style="font-size:10px;color:var(--text3);margin-top:3px;">${s}</div>
      </div>`).join('')}
    </div>

    <!-- ISSUES -->
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px;">
      ${[
        ['Issue Units',fmt(totalIssueUnits),fmtGBP(totalIssueVal)+' value',totalIssueUnits>0?'#ff5555':'#4ade80'],
        ['Issue Rate',issueRate,'of total ordered',parseFloat(issueRate)>5?'#ff5555':parseFloat(issueRate)>0?'#ffaa33':'#4ade80'],
        ['Open Claims',fmt(supClaims.filter(c=>c.cst!=='Resolved').length),fmtGBP(totalClaimVal)+' at risk',supClaims.filter(c=>c.cst!=='Resolved').length>0?'#ff5555':'#4ade80'],
      ].map(([t,v,s,c])=>`<div style="background:var(--bg3);border:1px solid var(--border);border-radius:8px;padding:12px;text-align:center;">
        <div style="font-size:10px;font-weight:800;color:var(--text3);text-transform:uppercase;letter-spacing:.08em;margin-bottom:6px;">${t}</div>
        <div style="font-size:20px;font-weight:900;font-family:var(--num);font-variant-numeric:tabular-nums;color:${c};">${v}</div>
        <div style="font-size:10px;color:var(--text3);margin-top:3px;">${s}</div>
      </div>`).join('')}
    </div>

    <!-- CLAIMS LIST -->
    ${supClaims.length?`
    <div style="font-size:10px;font-weight:800;color:var(--accent);text-transform:uppercase;letter-spacing:.08em;margin-bottom:8px;">Claims & Actions</div>
    <table style="min-width:unset;width:100%;margin-bottom:16px;">
      <thead style="position:static;"><tr>
        <th>Raised</th><th class="th-left">SKU</th><th>Type</th><th>Units</th><th>Value</th><th>Status</th><th>Days Open</th>
      </tr></thead>
      <tbody>${supClaims.map(c=>{
        const daysOpen=c.raisedAt?Math.floor((new Date()-new Date(c.raisedAt))/864e5):0;
        const isOpen=c.cst!=='Resolved'&&c.cst!=='Closed';
        return`<tr>
          <td style="font-size:10px;">${c.raisedAt||'—'}</td>
          <td class="td-left" style="font-size:10px;font-family:var(--mono);">${(c.sku||'').substring(0,28)}</td>
          <td style="color:#ff9999;font-size:10px;">${c.issT}</td>
          <td style="font-family:var(--mono);color:#ff5555;">${c.dif||0}</td>
          <td style="font-family:var(--mono);color:#ffaa33;">${fmtGBP(c.claimValue||0)}</td>
          <td style="font-size:10px;font-weight:700;color:${c.cst==='Open'?'#ff5555':c.cst==='In Progress'?'#ffaa33':'#4ade80'};">${c.cst}</td>
          <td style="font-family:var(--mono);color:${isOpen&&daysOpen>14?'#ff5555':'var(--text3)'};">${isOpen?daysOpen+'d':'—'}</td>
        </tr>`;
      }).join('')}</tbody>
    </table>`:''}

    <!-- ALL ROWS FROM THIS SUPPLIER -->
    <div style="font-size:10px;font-weight:800;color:var(--accent);text-transform:uppercase;letter-spacing:.08em;margin-bottom:8px;">All Stock Lines (${supRows.length})</div>
    <table style="min-width:unset;width:100%;">
      <thead style="position:static;"><tr>
        <th class="th-left">SKU</th><th class="th-left">Product</th><th>Status</th>
        <th>Ordered</th><th>Received</th><th>Shipped</th><th>COG/Unit</th><th>Total COG</th><th>Days Transit</th>
      </tr></thead>
      <tbody>
      ${[...supRows].sort((a,b)=>{
        const order=['Issue','Not Arrived','In-Transit','Delivered','In Warehouse','Sent to Amazon','Returned'];
        return order.indexOf(a.status)-order.indexOf(b.status);
      }).map(r=>{
        const cog=parseSKU(r.sku).cogs;
        const totalCog=cog*(r.ship||r.exp||0);
        const[dd,mm]=(r.date||'').split('/');
        let daysT='—';
        if(dd&&mm&&r.sentDate){
          const ord=orderDay(r.date,r.sentDate,0)||new Date(NaN);
          const snt=new Date(r.sentDate);
          {const _d=Math.round((snt-ord)/(864e5));if(!isNaN(_d))daysT=_d+'d';}
        }
        const statusCol=r.status==='Sent to Amazon'?'#4ade80':r.status==='In Warehouse'?'#cc99ff':r.status==='Delivered'?'#86efac':r.status==='Issue'?'#ff5555':r.status==='In-Transit'?'#5599ff':'var(--text3)';
        return`<tr>
          <td class="td-left"><span class="s-sku" onclick="copyVal('${r.sku}',this)" style="display:inline-flex;font-size:11px;">${r.sku}</span></td>
          <td class="td-left" style="font-size:10px;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${r.prod}">${r.prod}</td>
          <td style="font-size:11px;font-weight:700;color:${statusCol};">${r.status}</td>
          <td style="font-family:var(--mono);font-size:10px;">${r.exp||0}</td>
          <td style="font-family:var(--mono);font-size:10px;color:${r.rcvd>0?'#4ade80':'var(--text3)'};">${r.rcvd||0}</td>
          <td style="font-family:var(--mono);font-size:10px;color:${r.ship>0?'#4ade80':'var(--text3)'};">${r.ship||0}</td>
          <td style="font-family:var(--mono);font-size:10px;">${fmtGBP2(cog)}</td>
          <td style="font-family:var(--mono);font-size:10px;color:#ffaa33;">${fmtGBP2(totalCog)}</td>
          <td style="font-family:var(--mono);font-size:10px;color:var(--text3);">${daysT}</td>
        </tr>`;
      }).join('')}
      </tbody>
    </table>
  `;
  om('supplierModal');
}
