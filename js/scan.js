/* Scans (a scanner types fast and ends with Enter). A scan finds, it never books in.
   b710: a new scan replaces the last one; a scan while a count box is open goes to the search.
   b711: codes with capitals count as scans (a scanner presses Shift for each one, which used to
         reset the buffer); case barcodes and product QR codes find the single item; a web-link QR is
         refused; a scan that finds nothing says why; works from other pages; no count box on any
         page takes a barcode. */
function _gtinOk(d){let s=0;for(let i=0;i<d.length-1;i++)s+=+d[d.length-2-i]*(i%2?1:3);return (10-s%10)%10===+d[d.length-1];}
function _gtin13(g){                                        /* 14 digits (a case) → the barcode on one item */
  if(g[0]==='0')return g.slice(1);
  const b=g.slice(1,13);let s=0;for(let i=0;i<12;i++)s+=+b[i]*(i%2?3:1);return b+(10-s%10)%10;}
function scanRead(raw){
  let c=String(raw||'').trim().replace(/^\][A-Za-z][0-9]/,'');let m;
  if(/^https?:/i.test(c)){
    if((m=/\/01\/(\d{14})(?!\d)/.exec(c))&&_gtinOk(m[1]))return {code:_gtin13(m[1])};
    if((m=/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?![A-Z0-9])/i.exec(c)))return {code:m[1].toUpperCase()};
    return {stop:'That QR code is a web link, not a product code. Scan the striped barcode instead.'};}
  if((m=/^(?:\(01\)|01)(\d{14})/.exec(c))&&c.length>=16&&_gtinOk(m[1]))return {code:_gtin13(m[1])};
  if(/^\d{14}$/.test(c)&&_gtinOk(c))return {code:_gtin13(c),box:c[0]!=='0'};
  return {code:c};
}
/* what to say after a scan on the Prep Sheet; '' = a line is showing, nothing to say */
function scanSays(code){
  const q=String(code).toLowerCase(),hit=rows.filter(r=>_prepMatch1(r,q));
  const open=hit.filter(r=>!r.archived&&!_offPrepSheet(r));
  if(open.length){
    const base=new Set(_prepBaseRows());
    return open.some(r=>base.has(r))?'':'It is on the sheet, but a filter is hiding it. Press Show everything.';}
  if(hit.some(r=>!r.archived))return 'This order is on hold with Jack, so it is not on this page. Look in Find any order.';
  if(hit.length){
    const l=hit.slice().sort((a,b)=>String(b.createdISO||'').localeCompare(String(a.createdISO||'')))[0];
    return 'No open order for this one. Last one: '+[l.date,l.acct].filter(Boolean).join(', ')+'. Look in Find any order.';}
  if(/^X0[0-9A-Z]{8}$/i.test(code))return 'That is an Amazon label. PrepHub does not hold those codes, so scan the maker’s barcode.';
  return 'Nothing on the sheet has this code. Search by name instead, or check the order.';
}
(function(){
  const FAST=60,MIN=8;let buf='',t0=0,last=0,home=null,was='',lastCode='',lastAt=0;
  const OWN={shipments:'shipSrch',lookup:'lkQ'};              /* pages with a search of their own */
  const box=()=>document.getElementById('prepSrch');
  const page=()=>{const p=document.querySelector('.page.active');return p?p.id.replace('page-',''):'';};
  const reset=()=>{buf='';home=null;was='';};
  const isNum=el=>!!el&&(el.type==='number'||/^(numeric|decimal)$/.test(el.inputMode||'')||el.classList.contains('ci-num'));
  document.addEventListener('keydown',e=>{
    if(e.key==='Shift'||e.key==='CapsLock')return;            /* held for a capital, part of the scan */
    if(e.metaKey||e.ctrlKey||e.altKey)return;
    const pop=document.querySelector('.overlay.open'),pg=page(),prep=pg==='prep';
    const a=document.activeElement,inp=a&&/^(INPUT|TEXTAREA)$/.test(a.tagName)?a:null,now=e.timeStamp;
    if(e.key==='Enter'){
      const code=buf,ms=code.length>1?(last-t0)/(code.length-1):999;
      if(code.length>=MIN&&ms<FAST&&now-last<FAST*2&&/\d/.test(code)){
        if(home&&!home.isConnected&&inp)home=inp;               /* the box was redrawn while the scan typed into it */
        const num=isNum(home);
        if(pop||(!prep&&home&&!(OWN[pg]&&home.id===OWN[pg]))){   /* a pop-up, or a box on another page: a count keeps its number, anything else works as it does now */
          if(num){e.preventDefault();e.stopImmediatePropagation();home.value=was;home.dispatchEvent(new Event('input',{bubbles:true}));try{home.select();}catch(_){}
            toast('That was a barcode, not a count. Finish this first, then scan.','er');}
          reset();return;}
        if(!prep&&!OWN[pg]&&pg!=='dashboard'){reset();return;}   /* PLUB, Admin and the rest: nothing to find it with */
        e.preventDefault();e.stopImmediatePropagation();
        if(home&&home!==box()&&prep){home.value=was;if(num&&was!==home.defaultValue)home.dispatchEvent(new Event('change',{bubbles:true}));home.blur();}   /* a number typed before the scan is still saved */
        reset();
        const got=scanRead(code);
        if(got.stop){if(home===null&&inp&&(inp===box()||inp.id===OWN[pg])){inp.value='';inp.dispatchEvent(new Event('input',{bubbles:true}));}toast(got.stop,'er');return;}
        const again=got.code===lastCode&&now-lastAt<800;lastCode=got.code;lastAt=now;
        if(pg==='dashboard')navToPage('prep');
        const b=OWN[pg]?document.getElementById(OWN[pg]):box();b.value=got.code;b.focus();b.select();if(again)return;b.dispatchEvent(new Event('input',{bubbles:true}));
        if(OWN[pg])return;
        const say=scanSays(got.code);
        if(say)toast(say,'er');else if(got.box)toast('That was the barcode on a case. Showing the single item, so count the units inside.');
        return;
      }
      if(inp===box()&&prep)inp.select();
      reset();return;
    }
    if(e.key.length!==1){reset();return;}
    if(!buf||now-last>FAST*2){buf='';t0=now;home=inp;was=inp?inp.value:'';}
    buf+=e.key;last=now;
    if(prep&&!pop&&!inp&&/^[0-9]$/.test(e.key)&&buf.length===1){const b=box();b.value='';}   /* a new number starts clean */
  },true);
})();
