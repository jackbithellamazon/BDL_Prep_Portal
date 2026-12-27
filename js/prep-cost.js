/* ═══ PREP COST — the one window (b704, 22 Dec 2026) ═══════════════════════════════════════════════════════════════════
   Jack: "a better and more improved popup and better UI/UX design around the prep cost — it's important and needs to be
   good to use, look at and read". Three popups (month by month, Prep Fee Explorer, Prep Efficiency) said the same figures
   three ways. This is the only one now; the Dashboard card and the Insights panel are drawn from the same pieces.
   Every figure comes from the prep cost engine in returns.js — nothing here prices anything itself.
   Money is inc. VAT unless the label says otherwise. */
const PC_SEGS=[['baseCost','Stock','#c2840c'],['lavCost','PLUB','#9a6cf0'],['osCost','Oversize','#e0661f'],['bundleCost','Other bundles','#159a70'],['boxCostTotal','Boxes','#3b7be0']];
const PC_COL=Object.fromEntries(PC_SEGS.map(s=>[s[0],s[2]]));
let _pc={key:null,tab:'bill',meas:'cost',sort:'new',D:null};
const _pcVr=()=>+prepFees.vatRate||1.2;
const _pc0=v=>'£'+Math.round(v||0).toLocaleString('en-GB');
const _pcMonth=k=>new Date(+k.slice(0,4),+k.slice(5,7)-1,1).toLocaleString('en-GB',{month:'long'});
const _pcShort=k=>_peMon(k)+" '"+k.slice(2,4);
function _pcmDmy(iso){const d=new Date(String(iso).slice(0,10)+'T00:00:00');return isNaN(d)?String(iso):d.toLocaleDateString('en-GB',{day:'2-digit',month:'short'});}
/* the running month carried on at the same rate to the end of the month (b648) */
function _pcmPace(key){
  const t=todayISO();if(t.slice(0,7)!==key)return null;
  const day=Math.max(1,+t.slice(8,10)),dim=new Date(+key.slice(0,4),+key.slice(5,7),0).getDate();
  return{day,dim,k:dim/day};
}
/* every month with something sent, oldest first */
function pcMonths(PE){
  PE=PE||prepEngine();
  return PE.months().filter(k=>PE.linesMonth(k).some(l=>l.kind!=='return')).map(k=>{
    const M=PE.priceMonth(k),P=_pcmPace(k);
    return{key:k,M,P,bill:M.withVat||0,pace:(M.withVat||0)*(P?P.k:1),unit:M.totalUnits?M.withVat/M.totalUnits:0,stock:M.withVat?M.cog/M.withVat:0};
  });
}
/* ▲ 23% — red when the bill went up, green when it came down */
function pcChip(cur,prev,upIsGood,note){
  if(!(prev>0))return '';
  const p=(cur-prev)/prev*100,r=Math.round(Math.abs(p)),flat=r<1,up=p>0;
  return `<span class="pcChip ${flat?'':(up===!!upIsGood?'good':'bad')}">${flat?'same':(up?'▲ ':'▼ ')+r+'%'}${note?' '+note:''}</span>`;
}
/* THE BILL, line by line — one place, used by the window, the Dashboard card and Insights. ex = before VAT. */
function pcLines(M){
  const L=[],f=prepFees,many=(M.months||[]).filter(m=>m.tieredUnits>0).length>1;
  (M.months||[]).filter(m=>m.tieredUnits>0).forEach(m=>L.push({c:PC_COL.baseCost,n:'Stock'+(many?' · '+_peMon(m.ym):''),
    s:(m.dgUnits?`${fmt(m.stdUnits)} standard + ${fmt(m.dgUnits)} DG`:'standard')+(m.basis==='estimate'?' · rate is an estimate':''),q:m.tieredUnits,r:m.rate,ex:m.baseCost}));
  if(M.lavUnits)L.push({c:PC_COL.lavCost,n:'PLUB',s:'flat rate, every unit',q:M.lavUnits,r:_pePlub(f),ex:M.lavCost});
  if(M.bundleUnits)L.push({c:PC_COL.bundleCost,n:'Other bundles',s:'Prep Sheet lines marked Bundle, flat rate',q:M.bundleUnits,r:_pePlub(f),ex:M.bundleCost});
  if(M.osUnits)L.push({c:PC_COL.osCost,n:'Oversize',s:'flat rate',q:M.osUnits,r:+f.osCostPerUnit||0,ex:M.osCost});
  if(M.stdBoxes)L.push({c:PC_COL.boxCostTotal,n:'Boxes',s:'',q:M.stdBoxes,r:+f.boxCost||0,ex:M.stdBoxCost,box:1});
  if(M.dgBoxes)L.push({c:PC_COL.boxCostTotal,n:'DG boxes',s:'',q:M.dgBoxes,r:+f.dgExtraPerBox||0,ex:M.dgExtra,box:1});
  return L;
}
function pcBill(M){
  const vr=_pcVr(),L=pcLines(M);
  return `<div class="pcBill"><div class="pcBr pcBh"><span>What</span><span>How many</span><span>Each</span><span class="pcEx">Before VAT</span><span>Inc. VAT</span></div>
    ${L.map(l=>`<div class="pcBr"><span class="pcBn"><i style="background:${l.c}"></i><span><b>${l.n}</b>${l.s?`<small>${esc(l.s)}</small>`:''}</span></span>
      <span>${fmt(l.q)}</span><span>${_peP(l.r)}<small>${_peInc(l.r)} inc. VAT</small></span><span class="pcEx">${fmtGBP2(l.ex)}</span><span class="pcBv">${fmtGBP2(l.ex*vr)}</span></div>`).join('')}
    <div class="pcBr pcBt"><span>Total<small>VAT is ${fmtGBP2((M.withVat||0)-(M.subtotal||0))} of it</small></span><span></span><span></span><span class="pcEx">${fmtGBP2(M.subtotal||0)}</span><span class="pcBv">${fmtGBP2(M.withVat||0)}</span></div></div>`;
}
/* 45p → 54p, £1.50 → £1.80 */
function _peInc(r){const v=(+r||0)*_pcVr();return v<1?(Math.round(v*1000)/10)+'p':'£'+v.toFixed(2);}
/* one thin bar split by what made the bill */
function pcSplit(M){
  const seg=PC_SEGS.map(([k,l,c])=>({l,c,v:+M[k]||0})).filter(s=>s.v>0),t=seg.reduce((a,s)=>a+s.v,0)||1;
  return `<div class="pcSplit">${seg.map(s=>`<i style="flex:${(s.v/t).toFixed(4)} 1 0;background:${s.c}" title="${s.l} ${fmtGBP2(s.v*_pcVr())} · ${Math.round(s.v/t*100)}%"></i>`).join('')}</div>`;
}
function pcBands(){const f=prepFees;return[[1,f.tier1Units,f.tier1p],[f.tier1Units+1,f.tier2Units,f.tier2p],[f.tier2Units+1,f.tier3Units,f.tier3p],[f.tier3Units+1,Infinity,f.tier4p]];}
/* how far the running month is from a cheaper rate: {n more units, rate, days left} — null when it is on the cheapest, or the month is over */
function pcNext(M){
  const I=M.info;if(!I||!I.running)return null;
  const B=pcBands(),i=B.findIndex(b=>I.used<=b[1]);if(i<0||!B[i+1])return null;
  const P=_pcmPace(I.ym);
  return{n:Math.max(1,Math.ceil(B[i+1][0]-I.units)),rate:B[i+1][2],now:B[i][2],from:B[i+1][0],left:P?P.dim-P.day:0};
}
function pcWhy(M){
  const I=M.info;if(!I||!(M.tieredUnits>0||I.running))return '';
  const n=_peN,p=_peP(I.rate);
  if(!I.running)return `${n(I.units)} stock units went out, so every one was ${p}.`;
  if(I.avgSrc==='setting'&&I.basis==='estimate')return `An estimate for now. ${p} comes from your usual month in Settings (${n(I.avg)} units). If this month ends below ${n(I.avgFloor)} it is repriced.`;
  const mons=I.avgMonths.map(m=>_peMon(m.ym)+' '+n(m.units)).join(', ');
  if(I.basis==='estimate')return `An estimate for now. ${p} comes from your last ${I.avgMonths.length} months, which average ${n(I.avg)} (${mons}). ${n(I.units)} have gone so far; if the month ends below ${n(I.avgFloor)} it is repriced.`;
  if(I.ownRate<I.avgRate)return `${n(I.units)} stock units have gone this month, which earns ${p} on its own.`;
  return `${n(I.units)} have gone this month${mons?`, and your last ${I.avgMonths.length} months average ${n(I.avg)} (${mons})`:''}. Both are in the same band.`;
}

/* ── the window ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
function openPrepHistory(key,tab,meas){
  let el=document.getElementById('prepHistModal');
  if(!el){el=document.createElement('div');el.id='prepHistModal';el.className='overlay';el.style.zIndex='130';document.body.appendChild(el);
    el.addEventListener('click',e=>{if(e.target===el)pcClose();});}
  _pc.D=pcMonths();
  const ks=_pc.D.map(d=>d.key);
  _pc.key=ks.includes(key)?key:ks[ks.length-1]||null;_pc.tab=tab||'bill';_pc.meas=meas||'cost';_pc.sort='new';
  el.innerHTML=`<div class="modal pcMod" role="dialog" aria-modal="true" aria-label="Prep cost">
    <div class="pcHd"><div class="pcHt"><b>Prep cost</b><span>What prepping your stock costs, worked out from what you sent.</span></div>
      <div class="pcNav" id="pcNav"></div>
      <button type="button" class="pcX" onclick="pcClose()" title="Close (Esc)" aria-label="Close">&#10005;</button></div>
    <div class="pcBody" id="prepHistBody"></div></div>`;
  el.style.display='flex';
  document.removeEventListener('keydown',_pcKeys);document.addEventListener('keydown',_pcKeys);
  try{pcRender();}catch(e){console.warn('prep cost',e);document.getElementById('prepHistBody').innerHTML='<div class="pcNone">Could not build this: '+esc(String(e).slice(0,120))+'</div>';}
}
function pcClose(){const el=document.getElementById('prepHistModal');if(el)el.style.display='none';document.removeEventListener('keydown',_pcKeys);}
function _pcKeys(e){
  const el=document.getElementById('prepHistModal');if(!el||el.style.display==='none')return;
  if(e.key==='Escape'){pcClose();e.stopPropagation();return;}
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key==='ArrowLeft'){pcStep(-1);e.preventDefault();}else if(e.key==='ArrowRight'){pcStep(1);e.preventDefault();}
}
function pcStep(d){const ks=_pc.D.map(x=>x.key),i=ks.indexOf(_pc.key)+d;if(ks[i])pcPick(ks[i]);}
/* choosing a month, a measure or a tab keeps the page where it is */
function pcPick(k,tab){_pc.key=k;if(tab)_pc.tab=tab;pcRender();}
function pcTab(t){_pc.tab=t;pcRender();}
function pcMeas(m){_pc.meas=m;pcRender();}
function pcSort(s){_pc.sort=s;pcRender();}
/* a shipment opens on the Shipments page — this window closes first */
function pcmShip(sid){pcClose();try{openShipment(sid);}catch(e){}}

function pcRender(){
  const box=document.getElementById('prepHistBody');if(!box)return;
  const D=_pc.D||[],i=D.findIndex(d=>d.key===_pc.key),d=D[i];
  const nav=document.getElementById('pcNav');
  if(!d){nav.innerHTML='';box.innerHTML='<div class="pcNone">Nothing has been sent yet, so there is no prep cost to show.</div>';return;}
  const y=box.scrollTop;
  nav.innerHTML=`<button type="button" onclick="pcStep(-1)" ${i>0?'':'disabled'} title="The month before (left arrow key)" aria-label="The month before">&#8249;</button><b>${_pcMonth(d.key)} ${d.key.slice(0,4)}</b>
    <button type="button" onclick="pcStep(1)" ${i<D.length-1?'':'disabled'} title="The month after (right arrow key)" aria-label="The month after">&#8250;</button>`;
  const T=[['bill','The bill'],['ships',`Shipments <em>${fmt(d.M.ships||0)}</em>`],['all',`All months <em>${D.length}</em>`]];
  box.innerHTML=`<div class="pcTop">${_pcHero(d,D[i-1])}${_pcChart(D)}</div>
    <div class="pcTabs" role="tablist">${T.map(([k,l])=>`<button type="button" role="tab" aria-selected="${_pc.tab===k}" class="${_pc.tab===k?'on':''}" data-t="${k}" onclick="pcTab('${k}')">${l}</button>`).join('')}</div>
    <div class="pcPane">${_pc.tab==='ships'?_pcShips(d):_pc.tab==='all'?_pcAll(D):_pcBillPane(d,D[i-1])}</div>`;
  box.scrollTop=y;
}
function _pcHero(d,p){
  const M=d.M,P=d.P,mon=_pcMonth(d.key),vs=p?'on '+_pcMonth(p.key):'';
  const st=(l,v,s)=>`<div class="pcSt"><span>${l}</span><b>${v}</b><small>${s||'&nbsp;'}</small></div>`;
  return `<section class="pcHero">
    <div class="pcHl">${P?`${mon} so far`:`${mon} ${d.key.slice(0,4)}`}<span>${P?`day ${P.day} of ${P.dim}`:'finished'}</span></div>
    <div class="pcBig">${fmtGBP2(d.bill)}</div>
    <div class="pcSm">inc. VAT · ${fmtGBP2(M.subtotal)} before VAT</div>
    <div class="pcPc">${P?`<span>On pace for <b>~${_pc0(d.pace)}</b> by the ${P.dim}${P.dim===31?'st':'th'}</span>`:''}${p?pcChip(d.pace,p.bill,false,vs):'<span>The first month tracked</span>'}</div>
    <div class="pcSts">
      ${st('Units sent',fmt(M.totalUnits),`${fmt(M.ships)} shipment${M.ships===1?'':'s'}`)}
      ${st('Per unit','£'+d.unit.toFixed(2),p?`£${p.unit.toFixed(2)} in ${_peMon(p.key)}`:'inc. VAT')}
      ${st('Boxes',M.totalBoxes?fmt(M.totalBoxes):'none',M.totalBoxes?(M.totalUnits/M.totalBoxes).toFixed(1)+' units a box':'no counts typed')}
      ${st('Stock per £1 of prep',d.stock?'£'+d.stock.toFixed(2):'—',`${fmtGBP2(M.cog)} sent`)}
    </div></section>`;
}
const _pcTips={};
function pcTip(el,k){const pl=el.closest('.pcPlot'),t=pl&&pl.querySelector('.pcTip');if(!t||!_pcTips[k])return;
  t.innerHTML=_pcTips[k];t.style.display='block';
  const A=pl.getBoundingClientRect(),B=el.getBoundingClientRect(),Z=pl.currentCSSZoom||1,w=t.offsetWidth*Z;let x=B.right-A.left+6;if(x+w>A.width)x=B.left-A.left-w-6;t.style.left=Math.max(0,x)/Z+'px';}
function pcTipHide(){document.querySelectorAll('.pcTip').forEach(t=>t.style.display='none');}
const PC_MEAS={cost:['Cost','What prep cost each month, inc. VAT',v=>_pc0(v)],unit:['Per unit','Prep cost per unit sent, inc. VAT. Lower is better',v=>'£'+v.toFixed(2)],
  stock:['Stock per £1','Stock value sent for every £1 of prep. Higher is better',v=>'£'+v.toFixed(v<10?1:0)]};
function _pcChart(D){
  const m=_pc.meas,[,say,f]=PC_MEAS[m],vr=_pcVr(),H=138;
  const val=d=>m==='cost'?d.bill:m==='unit'?d.unit:d.stock,top=d=>m==='cost'?d.pace:val(d);
  const fin=D.filter(d=>!d.P),sum=(a,g)=>a.reduce((t,x)=>t+g(x),0);
  const avg=!fin.length?0:m==='cost'?sum(fin,d=>d.bill)/fin.length:m==='unit'?sum(fin,d=>d.bill)/(sum(fin,d=>d.M.totalUnits)||1):sum(fin,d=>d.M.cog)/(sum(fin,d=>d.bill)||1);
  const max=Math.max(...D.map(top),avg,0.0001),used=PC_SEGS.filter(([k])=>D.some(d=>(+d.M[k]||0)>0));
  const bars=D.map(d=>{
    const v=val(d),h=v/max*H,ph=top(d)/max*H,seg=used.map(([k,l,c])=>({l,c,v:(+d.M[k]||0)*vr})).filter(s=>s.v>0);
    _pcTips[d.key]=`<b>${_pcMonth(d.key)} ${d.key.slice(0,4)}${d.P?' so far':''}</b>${seg.map(s=>`<div><i style="background:${s.c}"></i>${s.l}<em>${fmtGBP2(s.v)}</em></div>`).join('')}
      <div class="t">Total<em>${fmtGBP2(d.bill)}</em></div>${d.P?`<div>On pace for<em>~${_pc0(d.pace)}</em></div>`:''}<div>Per unit<em>£${d.unit.toFixed(2)}</em></div>`;
    const body=m==='cost'?seg.map(s=>{const px=(h-2*(seg.length-1))*s.v/(d.bill||1);return `<i data-v="${s.v.toFixed(2)}" style="flex:${s.v.toFixed(4)} 1 0;background:${s.c}">${px>=16&&s.l.length<10?`<b>${s.l}</b>`:''}</i>`;}).join(''):'<i class="one" style="flex:1"></i>';
    return `<button type="button" class="pcB${d.key===_pc.key?' on':''}" data-k="${d.key}" onclick="pcPick('${d.key}')" onmouseenter="pcTip(this,'${d.key}')" onmouseleave="pcTipHide()" onfocus="pcTip(this,'${d.key}')" onblur="pcTipHide()" aria-label="${_pcMonth(d.key)} ${fmtGBP2(d.bill)}">
      <span class="pcBar" style="height:${H+20}px"><span class="pcV" style="bottom:${(ph-h>=20||ph<=h+1?h:ph)+4}px">${f(v)}</span>${ph>h+1?`<span class="pcGh" style="height:${ph}px"></span>${ph-h>=20?`<span class="pcV pcVg" style="bottom:${ph+4}px">~${f(top(d))}</span>`:''}`:''}<span class="pcStk" style="height:${Math.max(2,h)}px">${body}</span></span>
      <span class="pcL">${_pcShort(d.key)}</span></button>`;}).join('');
  return `<section class="pcCh"><div class="pcChH"><span>${say}</span><div class="pcSeg">${Object.entries(PC_MEAS).map(([k,x])=>`<button type="button" class="${k===m?'on':''}" aria-pressed="${k===m}" data-m="${k}" onclick="pcMeas('${k}')">${x[0]}</button>`).join('')}</div></div>
    <div class="pcPlot">${avg?`<span class="pcAv" style="bottom:${24+avg/max*H}px"></span>`:''}${bars}<div class="pcTip"></div></div>
    <div class="pcLg">${m==='cost'?used.map(([k,l,c])=>`<span><i style="background:${c}"></i>${l}</span>`).join(''):''}${m==='cost'&&D.some(d=>d.P)?'<span><i class="g"></i>On pace</span>':''}${avg?`<span><i class="a"></i>Average ${f(avg)}${fin.length<D.length?' (finished months)':''}</span>`:''}</div></section>`;
}
function _pcBillPane(d,p){return `<div class="pcTwo"><section class="pcCard"><h4>How ${_pcMonth(d.key)}’s bill adds up</h4>${pcBill(d.M)}${d.M.ships&&!d.M.totalBoxes?'<p class="pcWarn">No box counts were typed for these shipments, so the box charge is missing.</p>':''}</section>
    <div class="pcCol">${_pcBand(d)}${_pcVs(d,p)}</div></div>`;}
function _pcBand(d){
  const M=d.M,I=M.info,B=pcBands();if(!I)return '';
  const at=B.findIndex(b=>I.used<=b[1]),nx=pcNext(M);
  return `<section class="pcCard"><h4>The stock rate <span>${_peP(I.rate)} a unit${I.basis==='estimate'?' · estimate':''}</span></h4>
    <div class="pcBand">${B.map((b,i)=>`<div class="${i===at?'on':''}"><b>${_peP(b[2])}</b><span>${b[1]===Infinity?_peN(b[0])+'+':_peN(b[0])+'–'+_peN(b[1])}</span></div>`).join('')}</div>
    ${nx?`<div class="pcNx"><b>${fmt(nx.n)} more</b> stock units this month and every one costs <b>${_peP(nx.rate)}</b>, not ${_peP(nx.now)}.${nx.left?` That is ${fmt(Math.ceil(nx.n/nx.left))} a day for the ${nx.left} day${nx.left===1?'':'s'} left.`:''}
      <div class="pcTrk"><i style="width:${Math.min(100,I.units/nx.from*100).toFixed(1)}%"></i></div><small>${fmt(I.units)} of ${fmt(nx.from)}</small></div>`:''}
    <p>${pcWhy(M)} Only standard and DG stock counts here. PLUB and bundles are always ${_peP(_pePlub(prepFees))}.</p></section>`;
}
/* what changed against the month before, piece by piece — the running month on pace */
function _pcVs(d,p){
  if(!p)return '';
  const vr=_pcVr(),k=d.P?d.P.k:1,R=PC_SEGS.map(([f,l,c])=>({l,c,a:(+p.M[f]||0)*vr,b:(+d.M[f]||0)*vr*k})).filter(r=>r.a>0||r.b>0);
  const diff=d.pace-p.bill,big=R.slice().sort((x,y)=>(y.b-y.a)*Math.sign(diff)-(x.b-x.a)*Math.sign(diff))[0],mv=v=>Math.round(Math.abs(v))<1?'same':(v>0?'+':'−')+_pc0(Math.abs(v)),A=d.P?'~':'';
  return `<section class="pcCard"><h4>Against ${_pcMonth(p.key)} ${pcChip(d.pace,p.bill,false)}</h4>
    <p class="pcSay">${Math.abs(diff)<1?'About the same bill.':`${A}${_pc0(Math.abs(diff))} ${diff>0?'more':'less'}${d.P?' if it carries on like this':''}${big?`, mostly ${big.l==='Other bundles'?'bundles':big.l==='PLUB'?'PLUB':big.l.toLowerCase()}`:''}.`}</p>
    <div class="pcVs"><div class="h"><span></span><span>${_peMon(p.key)}</span><span>${_peMon(d.key)}${d.P?' on pace':''}</span><span>Change</span></div>
    ${R.map(r=>`<div><span><i style="background:${r.c}"></i>${r.l}</span><span>${_pc0(r.a)}</span><span>${A}${_pc0(r.b)}</span><span>${mv(r.b-r.a)}</span></div>`).join('')}
    <div class="t"><span>The bill</span><span>${_pc0(p.bill)}</span><span>${A}${_pc0(d.pace)}</span><span>${mv(diff)}</span></div></div></section>`;
}
/* the shipments in one month, from the engine's lines, each with its own share of the bill (b628/b648) */
function _pcmShipments(PE,key){
  const S={};
  PE.linesMonth(key).forEach(l=>{if(!l.shipId||l.kind==='return')return;
    const x=S[l.shipId]||(S[l.shipId]={id:l.shipId,date:l.day||'',type:_shipTypeCache[l.shipId]||l.type||'Standard',units:0,lav:0,boxes:(typeof shipBoxes!=='undefined'&&shipBoxes[l.shipId])||0});
    if(l.kind==='lav')x.lav+=l.units||0;else x.units+=l.units||0;});
  return Object.values(S).map(x=>{const n=x.units+x.lav,prep=PE.priceShip(x.id).withVat||0;return Object.assign(x,{n,prep,per:n?prep/n:0});});
}
function _pcShips(d){
  const L=_pcmShipments(prepEngine(),d.key),by={new:(a,b)=>String(b.date).localeCompare(String(a.date))||b.prep-a.prep,cost:(a,b)=>b.prep-a.prep,per:(a,b)=>b.per-a.per}[_pc.sort];
  if(!L.length)return '<div class="pcNone">No shipment numbers were recorded for this month.</div>';
  L.sort(by);const none=L.filter(x=>!x.boxes).length;
  return `<div class="pcBar2"><span>Press a shipment to open it.${none?` <b class="pcRed">${fmt(none)} with no box count</b>, so no box charge.`:''}</span>
    <div class="pcSeg">${[['new','Newest'],['cost','Dearest'],['per','Dearest per unit']].map(([k,l])=>`<button type="button" class="${_pc.sort===k?'on':''}" aria-pressed="${_pc.sort===k}" data-s="${k}" onclick="pcSort('${k}')">${l}</button>`).join('')}</div></div>
    <div class="pcTb pcTs"><div class="h"><span>Shipment</span><span>Sent</span><span>Type</span><span>Stock</span><span>PLUB</span><span>Boxes</span><span>Per unit</span><span>Prep inc. VAT</span></div>
    ${L.map(x=>`<button type="button" class="pcShip" data-id="${esc(x.id)}" onclick="pcmShip('${esc(x.id)}')"><span>${esc(x.id)}</span><span>${x.date?_pcmDmy(x.date):'—'}</span><span class="${x.type==='DG'?'pcDg':x.type==='Oversize'?'pcOs':''}">${esc(x.type)}</span>
      <span>${x.units?fmt(x.units):'—'}</span><span>${x.lav?fmt(x.lav):'—'}</span><span class="${x.boxes?'':'pcRed'}">${x.boxes?fmt(x.boxes):'none'}</span><span>£${x.per.toFixed(2)}</span><span class="pcSp">${fmtGBP2(x.prep)}</span></button>`).join('')}</div>`;
}
function _pcAll(D){
  const R=D.map((d,i)=>[d,D[i-1]]).reverse(),sum=g=>D.reduce((t,d)=>t+g(d),0),b=sum(d=>d.bill),u=sum(d=>d.M.totalUnits);
  return `<div class="pcTb pcTa"><div class="h"><span>Month</span><span>Prep inc. VAT</span><span>Against the month before</span><span>Units</span><span>Per unit</span><span>Stock rate</span><span>Shipments</span><span>Boxes</span></div>
    ${R.map(([d,p])=>`<button type="button" class="pcRow${d.key===_pc.key?' on':''}" data-k="${d.key}" onclick="pcPick('${d.key}','bill')"><span>${_pcMonth(d.key)} ${d.key.slice(0,4)}${d.P?'<small>so far</small>':''}</span><span class="pcSp">${fmtGBP2(d.bill)}${d.P?`<small>~${_pc0(d.pace)} on pace</small>`:''}</span><span>${p?pcChip(d.pace,p.bill,false):'—'}</span>
      <span>${fmt(d.M.totalUnits)}</span><span>£${d.unit.toFixed(2)}</span><span>${d.M.tieredUnits>0?_peP(d.M.unitRate):'—'}${d.M.basis==='estimate'?'<small>estimate</small>':''}</span><span>${fmt(d.M.ships)}</span><span class="${d.M.totalBoxes?'':'pcRed'}">${d.M.totalBoxes?fmt(d.M.totalBoxes):'none'}</span></button>`).join('')}
    <div class="t"><span>All ${D.length} months</span><span>${fmtGBP2(b)}</span><span></span><span>${fmt(u)}</span><span>£${(u?b/u:0).toFixed(2)}</span><span></span><span>${fmt(sum(d=>d.M.ships))}</span><span>${fmt(sum(d=>d.M.totalBoxes))}</span></div></div>`;
}

/* ── the Dashboard card ─────────────────────────────────────────────────────────────────────────────────────────────── */
function pcDashCard(PE,today,days){
  const k=PE.todayYM,D=pcMonths(PE),i=D.findIndex(d=>d.key===k),d=D[i],mon=_pcMonth(k),head=`<button type="button" class="pcDh" onclick="openPrepHistory()" title="Open the full bill, the shipments and every month"><span>Prep cost · ${mon}</span><em>Full bill &#9656;</em></button>`;
  if(!d)return `<div class="pcDash">${head}<div class="pcBig">£0.00</div><div class="pcSm">Nothing sent yet this month</div></div>`;
  const p=D[i-1],M=d.M,nx=pcNext(M),vr=_pcVr();
  return `<div class="pcDash">${head}
    <div class="pcBig">${fmtGBP2(d.bill)}</div><div class="pcSm">inc. VAT · ${fmtGBP2(M.subtotal)} before VAT${M.basis==='estimate'?' · <b class="pcEst" title="'+esc(pcWhy(M))+'">estimate</b>':''}</div>
    <div class="pcPc"><span>On pace for <b>~${_pc0(d.pace)}</b></span>${p?pcChip(d.pace,p.bill,false,'on '+_peMon(p.key)):''}</div>
    ${pcSplit(M)}
    <div class="pcDl">${pcLines(M).map(l=>`<div title="${_peP(l.r)} + VAT = ${_peInc(l.r)} each"><span><i style="background:${l.c}"></i>${l.n}</span><span>${fmt(l.q)} × ${_peInc(l.r)}</span><b>${fmtGBP2(l.ex*vr)}</b></div>`).join('')}
      <div class="t"><span>Per unit</span><span>${fmt(M.totalUnits)} units</span><b>£${d.unit.toFixed(2)}</b></div>
      ${today&&today.totalUnits>0?`<div><span>Today</span><span>${fmt(today.totalUnits)} units</span><b>${fmtGBP2(today.withVat)}</b></div>`:''}
      ${days?`<div title="The month so far ÷ the ${fmt(days)} days something went out"><span>Per prep day</span><span>${fmt(days)} day${days===1?'':'s'}</span><b>${fmtGBP2(d.bill/days)}</b></div>`:''}</div>
    ${nx?`<div class="pcNx">Stock is ${_peP(M.info.rate)} + VAT. <b>${fmt(nx.n)} more</b> this month makes every one <b>${_peP(nx.rate)}</b>.<div class="pcTrk"><i style="width:${Math.min(100,M.info.units/nx.from*100).toFixed(1)}%"></i></div></div>`:''}</div>`;
}
/* ── the Insights panel, for whatever dates the page is on ──────────────────────────────────────────────────────────── */
function pcInsights(PE,M,rs,re,label){
  const days=[...new Set(PE.lines.filter(l=>l.day>=rs&&l.day<=re&&l.kind!=='return').map(l=>l.day))].sort().reverse(),k=(M.months||[]).length===1?M.months[0].ym:'';
  const st=(l,v)=>`<div class="pcSt"><span>${l}</span><b>${v}</b></div>`;
  const rows=days.slice(0,8).map(x=>[x,PE.priceRange(x,x)]),mx=Math.max(...rows.map(r=>r[1].withVat),1);
  return `<div class="pcIns"><div class="pcIh"><b>Prep cost · ${esc(label)}</b><button type="button" class="pcGo" onclick="openPrepHistory('${k}')">Full bill and every month &#9656;</button></div>
    ${!(M.totalUnits>0)?'<div class="pcNone">Nothing was sent in these dates.</div>':`
    <div class="pcSts">${st('Inc. VAT',fmtGBP2(M.withVat))}${st('Per unit','£'+(M.withVat/M.totalUnits).toFixed(2))}${st('Per shipment',M.ships?fmtGBP2(M.withVat/M.ships):'—')}${st('Per prep day',days.length?fmtGBP2(M.withVat/days.length):'—')}${st('Stock per £1 of prep',M.withVat?'£'+(M.cog/M.withVat).toFixed(2):'—')}</div>
    <div class="pcTwo"><section class="pcCard"><h4>How it adds up</h4>${pcBill(M)}</section>
    <section class="pcCard"><h4>By day <span>newest ${rows.length}${days.length>rows.length?` of ${fmt(days.length)}`:''}</span></h4><div class="pcDy">${rows.map(([x,m])=>`<div title="${fmt(m.totalUnits)} units"><span>${_pcmDmy(x)}</span><i><u style="width:${(m.withVat/mx*100).toFixed(1)}%"></u></i><b>${fmtGBP2(m.withVat)}</b></div>`).join('')}</div></section></div>`}</div>`;
}
