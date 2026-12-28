/* BDL PrepHub — js/prep.js — the Prep Sheet: table, the one rule, activity bar, add row, auto-clear.
   Cut from the single app.js on 2026-09-10 (b560). Classic script: shared global scope, load order matters. */
// ── PREP TABLE ────────────────────────────────────────────────────────────────
let _prepShown=[];   // exactly the rows on screen — see getFilteredRows
function renderPrepRows(data){
  /* Remember precisely what was drawn. "Select all" used to re-derive the list
     with its own filter, which left out the archived check the renderer does —
     so ticking the box on a sheet showing 33 rows selected 743, every archived
     row included, and offered to archive them. A destructive action must
     operate on what is on the screen, not on a second opinion about it. */
  _prepShown=Array.isArray(data)?data.slice():[];
  // Never destroy a cell the user is actively editing. If focus is inside the
  // prep table, defer the rebuild until they blur. This is the universal guard
  // against a background save/echo/re-render wiping a half-typed value.
  const ae=document.activeElement;
  if(ae&&ae.closest&&ae.closest('#prepBody')&&(ae.tagName==='INPUT'||ae.tagName==='SELECT'||ae.tagName==='TEXTAREA')){
    _pendingPrepRender=true;
    if(!ae._deferBound){
      ae._deferBound=true;
      ae.addEventListener('blur',()=>{if(_pendingPrepRender){_pendingPrepRender=false;renderPrep();}},{once:true});
    }
    return;
  }
  _pendingPrepRender=false;                 // this redraw is the one that was waiting
  // Clear stale DOM refs
  _prevFocusTr=null;_prevFocusTd=null;
  // The DOM is about to be rewritten with an arbitrary row set — the search
  // fast-path can no longer assume it holds the plain base set.
  _prepDomSig=null;
  const b=document.getElementById('prepBody');
  if(!data.length){b.innerHTML=`<tr><td colspan="18">${prepEmptyState()}</td></tr>`;return;}
  const todayStr=todayISO();
  b.innerHTML=data.map((r,_rowIx)=>{
    const diff=_effExp(r)-(r.rcvd||0);
    /* Said in whatever unit the person is holding. On a 2-pack, "3 short" means
       six bottles missing off the pallet, and the tooltip says so. */
    const _pk=packOf(r);
    const _inItems=n=>_pk>1?` (${Math.abs(n)*_pk} item${Math.abs(n)*_pk!==1?'s':''})`:'';
    const diffEl=r.rcvd>0
      ? (diff>0&&!_diffChase(r)?`<span class="nt nt-amb" title="${diff} of the ${r.exp} still to come${_inItems(diff)} — normal waiting; it turns red when it needs chasing">${diff} to come</span>`
        :diff===0?`<span class="nt nt-ok" style="font-family:Arial,sans-serif;" title="All ${r.exp} accounted for${_pk>1?` — ${itemsOf(r.exp,r)} items`:''}">✓</span>`
        : diff>0?`<span class="nt nt-bad" title="${diff} short of the ${r.exp} expected${_inItems(diff)}">-${diff}</span>`
        : `<span class="nt nt-ok" title="${Math.abs(diff)} more than expected${_inItems(diff)}">+${Math.abs(diff)}</span>`)
      : `<span class="nt-wait" title="Nothing booked in yet — this is not a discrepancy">none in</span>`;
    const isSent=r.status==='Sent to Amazon';
    const canComp=isSent&&diff===0;
    // Age calculation: prefer createdAt, fall back to row date field (DD/MM)
    // Age from purchase date — 20-day clock starts from when item was ordered
    let rowAgeDate=null;
    if(r.date){
      const[dd,mm]=r.date.split('/');
      if(dd&&mm)rowAgeDate=orderDay(r.date);
    }
    const daysSinceCreate=rowAgeDate&&!isNaN(rowAgeDate)?Math.floor((new Date()-rowAgeDate)/(1000*60*60*24)):0;
    const isOld=daysSinceCreate>=20;
    // If expected delivery date is set and hasn't passed yet — never flag red
    const expectedDeliveryDate=r.expectedDelivery?new Date(r.expectedDelivery):null;
    const expectedPassed=!expectedDeliveryDate||new Date()>expectedDeliveryDate;
    const safeStatuses=['Delivered','In Warehouse','Sent to Amazon','Part Sent'];
    const isSubSave=r.subSave==='Yes';
    /* Jack, 4 Sep (UK staff): "Subscribe & Save only gets 35 days before it
       turns red." It was exempt for ever, so 21 late S&S rows (£2,350) belonged
       to nobody. Same clock as every other row, just a longer one. */
    const _lateAfter=isSubSave?TM.ssLateDays:TM.lateDays;
    const isStuck=daysSinceCreate>_lateAfter&&r.status==='In-Transit'&&expectedPassed;
    // Auto-flag late rows if not already actioned — set directly, debounced save
    /* A row with a resolution has been dealt with — re-flagging it "Late"
       on the next repaint is how closed work kept reappearing as open. */
    if(isStuck&&!r.transitAction&&!Object.keys(r.resolution||{}).some(k=>k!=='sheetCancel')&&(typeof _owedUnits!=='function'||_owedUnits(r)>0)){
      r.transitAction='Late — Needs Chasing';
      r._dirty=true;
      debounce('autoflag_'+r.id,()=>saveRow(r),2000);
    }
    // Once a row has arrived/shipped, the transit follow-up tag is moot — clear it
    // so it stops showing "Late" and drops out of the chase queue.
    if(['Sent to Amazon','Part Sent','Delivered','In Warehouse','Returned'].includes(r.status)&&r.transitAction){
      r.transitAction='';
      r._dirty=true;
      debounce('clearta_'+r.id,()=>saveRow(r),2000);
    }
    const isSubSaveInTransit=isSubSave&&r.status==='In-Transit';
    const hasIssue=r.issueType&&r.issueType!=='—'&&r.issueType!=='';
    const statusClass=
      hasIssue?'st-issue':
      r.status==='Sent to Amazon'?'row-sent':
      r.status==='Part Sent'?'st-partsent':
      r.status==='In Warehouse'?'st-warehouse':
      r.status==='Delivered'?'st-delivered':
      r.status==='Issue'?'st-issue':
      r.status==='Returned'?'st-returned':
      r.status==='Not Arrived'?'st-notarrived':'';
    /* Jack, 4 Sep: "it didn't turn a colour" — a question with the admin team
       greys the whole row, like a row that is with Jack: someone else has it. */
    const _qOpen=!hasIssue&&!!_ukQuery(r);
    const _amzDel=_isAmzDel(r);   /* the flag colours the row whatever else is on it */
    /* Jack, 8 Sep: "thought we had a row turn another colour on issues — is
       that not happening any more?" It only ever fired when the STATUS itself
       was 'Issue'. A gated claim on an In-Warehouse row is still an issue, so
       the row says so — and the status colour no longer buries it. */
    const rowCls=[
      _amzDel?'row-amzdel':
      isStuck?'row-stuck':
      hasIssue?'row-issue':
      _qOpen?'row-query':
      isSubSaveInTransit?'row-subsave':
      statusClass,
      r.pri==='Yes'?'row-pri':'',
      r.archived?'row-archived':''
    ].filter(Boolean).join(' ');
    const rcvdColor=r.rcvd>0&&r.rcvd>=_effExp(r)?'var(--green)':r.rcvd>0?'var(--amber)':'';
    // Build tooltip explaining why this row is coloured
    const rowTooltip=
      _amzDel?`&#9679; Amazon say delivered — ${esc(r.resolution.amzDelivered.by||'Jack')} checked the account ${_qryWhen(r.resolution.amzDelivered.at)}. Check the shelves. Found it: book it in and send it on the next shipment, the flag clears itself. Not on the shelves: press Not here and it goes to Jack.`:
      isStuck?`⏱ Late — ${daysSinceCreate} days in transit (threshold: ${_lateAfter} days)`:
      _qOpen?`❓ Question with the admin team — ${_ukQuery(r).by||'warehouse'} asked ${_qryWhen(_ukQuery(r).at)}: is more on the way? The answer comes back in the VA Note.`:
      isSubSaveInTransit?'🔄 Subscribe & Save — expected delivery window applies':
      hasIssue?`⚑ Issue: ${r.issueType}${r.issueQty?' ('+r.issueQty+' units)':''}`:
      r.status==='Sent to Amazon'?'✓ Sent to Amazon':
      /* Jack, 7 Sep: "not true as only 1 arrived so not rest in warehouse is it" —
         the hover said every Part Sent row had units sitting here. Say the real
         split: what went, what is still here to send, what has not arrived. */
      r.status==='Part Sent'?(()=>{const _snt=segmentsSentTotal(r),_left=remainingToShip(r),_owe=_owedUnits(r);
        return '↗ Part Sent — '+_snt+' of '+(parseInt(r.exp)||0)+' sent'+(_left>0?' · '+_left+' here still to send':'')+(_owe>0?' · '+_owe+' still to arrive':'');})():
      r.status==='In Warehouse'?'📦 In Warehouse — ready to prep':
      r.status==='Delivered'?'✅ Delivered':
      r.pri==='Yes'?'⭐ Priority row':'';
    const _recov=(typeof _recoveryClaim==='function')&&!!_recoveryClaim(r);
    const rowBorder=
      _recov?'border-left:4px solid #c084fc!important;':
      _amzDel?'border-left:4px solid #22d3ee!important;':
      isStuck?'border-left:4px solid #ef4444!important;':
      _qOpen?'border-left:4px solid #94a3b8!important;':
      isSubSaveInTransit?'border-left:4px solid #5599ff!important;':
      hasIssue?'border-left:4px solid #f87171!important;':
      r.status==='In Warehouse'?'border-left:4px solid #fbbf24!important;':
      r.status==='Part Sent'?'border-left:4px solid #fb923c!important;':
      r.status==='Delivered'?'border-left:4px solid #34d399!important;':
      '';
    return `<tr class="${rowCls}" id="row-${r.id}" data-id="${r.id}" style="${r.archived?'opacity:.55;':''}${rowBorder}">
      <td style="text-align:center;font-size:11px;color:var(--text3);font-family:var(--mono);user-select:none;line-height:1.3;position:relative;" ${rowTooltip?`data-tip="${rowTooltip.replace(/"/g,'&quot;')}"`:''}
        onmouseenter="showRowTip(event,this)" onmouseleave="hideRowTip()">
        <div style="font-size:10px;color:var(--text3);">${_rowIx+1}</div>
        ${r.sheetRow
          ? `<div style="font-size:12px;font-weight:800;color:var(--accent);" title="Line ${r.sheetRow} on the Purchase Sheet">${r.sheetRow}</div>`
          : ''}
      </td>
      <td style="text-align:center;"><input type="checkbox" class="bulk-check" data-rk="${r.uuid||r.id}" ${_selectedIds.has(r.uuid||r.id)?'checked':''} onchange="if(this.checked)_selectedIds.add('${r.uuid||r.id}');else _selectedIds.delete('${r.uuid||r.id}');updateBulkUI();"></td>
      <td class="nxTd">${nextCell(r)}</td>

      <td class="sasCell">${r.issueType&&r.issueType!=='—'?`<span data-issue="1" class="sasFlag" title="Issue: ${r.issueType}${r.issueQty?' — '+r.issueQty+' unit'+(r.issueQty===1?'':'s'):''}">⚑</span>`:''}<a class="sas-btn" href="${r.sas}" target="_blank">SAS</a></td>
      <td class="td-left">
        <div class="stack-date" style="gap:1px;">
          <div class="s-date"${r.dateFromSku?' title="No date on the Purchase Sheet — this is the order date in the SKU"':''}>${dayMon(r.date)}${r.dateFromSku?'<span style="font-size:9.5px;font-weight:700;color:var(--text3);margin-left:4px;">SKU</span>':''}<span class="s-sup">${r.sup||''}</span></div>
          <div class="s-oid" onclick="copyVal('${_ocJs(String(r.oid||'').replace(/^#/,''))}',this)">${String(r.oid||'').replace(/^#/,'')||`<span style="color:var(--text3);font-style:italic;font-size:11px;">no order id</span>`}</div>
          ${r.acct?`<div class="s-acct">${esc(r.acct)}</div>`:''}
          ${r.resolution&&r.resolution.sheetCancel&&r.resolution.sheetCancel.review&&_cxOpen(r)?`<div class="s-cx" title="${esc('The sheet says: '+r.resolution.sheetCancel.raw+'. '+r.resolution.sheetCancel.review)}">Cancelled on the sheet? Check</div>`:''}
          ${r.expectedDelivery?`<div style="font-size:11px;color:${new Date()>new Date(r.expectedDelivery)?'#ff5555':'#ffaa33'};margin-top:1px;">📅 ${new Date(r.expectedDelivery).toLocaleDateString('en-GB',{day:'2-digit',month:'short'})}</div>`:''}
        </div>
      </td>
      <td class="td-left">
        <div class="stack">
          <div class="s-title" onclick="copyVal('${_ocJs(r.prod)}',this)"
            data-tip="${esc(r.prod)}" onmouseenter="showRowTip(event,this)" onmouseleave="hideRowTip()"
            style="max-width:none;">${cpIco()}<span class="s-titleTxt">${shortTitle(r.prod)}</span></div>
          <div class="s-idline"><div class="s-asin" onclick="copyVal('${r.asin}',this)">${cpIco()}${r.asin}</div>${r.sas?`<a class="sas-btn" href="${r.sas}" target="_blank" title="Open in SellerAmp">SAS</a>`:''}</div>
          <div class="s-sku" onclick="copyVal('${_ocJs(r.sku)}',this)">${cpIco()}${esc(r.sku)}</div>
          ${r.notes||r.vaNote?`<div class="bkNotes">${r.notes?`<div title="${esc(r.notes)}"><b>Packing:</b> ${esc(_noteLast(r.notes))}</div>`:''}${r.vaNote?`<div title="${esc(r.vaNote)}"><b>VA note:</b> ${esc(_noteLast(r.vaNote))}</div>`:''}</div>`:''}
        </div>
      </td>
      <td class="dgbun">${(()=>{
        const c=[];
        if(r.dg==='Yes')c.push('<span class="pchip dg" title="Dangerous goods">&#9888; DG</span>');
        if(r.bun==='Yes'){
          const q=parseInt(r.bqty);
          c.push(q>1
            ? `<span class="pchip" title="Bundled — ${q} items make one saleable unit">&#10064;&#65038; ${q} in 1</span>`
            : `<span class="pchip" title="Marked as a bundle but no quantity set on the Purchase Sheet">&#10064;&#65038; bundle</span>`);
        }
        return c.join(' ')||'<span class="pnone">&mdash;</span>';
      })()}</td>
      <td>${_cxParts(r).cx?`<div class="expLive" title="${fmt(r.exp||0)} ordered${_cxLabel(r,' · ')} — the number below is the order as written; this is what is still expected">${fmt(_effExp(r))}<small>${_cxLabel(r,' · ').replace(/^ · /,'')}</small></div>`:''}<input class="ci ci-num${_cxParts(r).cx?' expRaw':''}" type="number" value="${r.exp}" onchange="ufExpTyped('${r.uuid||r.id}',${r.id},this)" tabindex="-1">${(r.bun==='Yes'&&(parseInt(r.bqty)||0)>1)?`<div class="expPack" title="Bundle of ${r.bqty} — ${r.exp||0} saleable unit${(r.exp||0)!==1?'s':''}, ${(r.exp||0)*(parseInt(r.bqty)||1)} individual items to handle"><b>${(r.exp||0)*(parseInt(r.bqty)||1)}</b> items<br>&times;${r.bqty} per bundle</div>`:''}</td>
      <td><select class="ci-sel" onchange="handleStatusChange('${r.uuid||r.id}',this);" tabindex="-1">
        ${/* "Delivered" retired 23 Oct 2026 (5 uses in 60 days, last 28 Aug); an old row that still has it keeps it */
          ['In-Transit',...(r.status==='Delivered'?['Delivered']:[]),'In Warehouse','Part Sent','Sent to Amazon','Issue','Not Arrived','Returned'].map(s=>`<option${r.status===s?' selected':''}>${s}</option>`).join('')}
      </select>${r.status==='Part Sent'&&remainingToShip(r)<=0?`<button class="nxB quiet" onclick="sendExtra('${r.uuid||r.id}')" title="Nothing is left to send by the count, but you can still put 1 or more on a shipment">Send extra</button>`:''}</td>
      <td>${(()=>{
        /* Existing rows that already carry the impossible state — shipped more
           than was ever booked in. NOT rewritten silently: history is his, so
           the row says so out loud and he decides. New ones cannot be created
           (see the invariant in addSegment). */
        const _out=parseInt(r.ship)||0,_in=parseInt(r.rcvd)||0;
        /* Jack, 4 Sep: "sent and in looks wrong in qty received." The figures
           are right — 4 units went onto a shipment and none were ever booked
           in — but "4 sent, 0 in" sat in the QTY RECEIVED column repeating the
           0 underneath it, so it read like a miscount rather than a warning. */
        /* Jack, 4 Sep: this shouted over the very number the column exists to
           show. The received figure leads; the mismatch is one quiet line under
           it, in the same shape as every other sub-line on this table. */
        return (_out>_in)?`<div class="qtyFlag" title="${_out} unit${_out===1?'':'s'} were put on a shipment but ${_in===0?'none were':'only '+_in+' were'} ever booked in as received. Either the count-in was missed, or they never actually went. Fix the received figure, or undo the shipment on the Shipments page."><span class="qtyFlagDot">&#9888;</span>${_out} already sent out</div>`:'';})()}${isBundle(r)
        /* A bundle row is counted in ITEMS, because that is what comes out of
           the box. It was being typed straight into a box compared against the
           ASIN figure — 92 bottles against 49 units — which is where Becki's
           phantom "+43 extra" came from. */
        ? `<input class="ci ci-num" type="number" min="0" value="${itemsOf(r.rcvd,r)}" id="rcvIt-${r.id}"
             title="Count the individual items out of the box — ${packOf(r)} of them make one Amazon unit"
             onchange="setRcvdItems('${r.uuid||r.id}',${r.id},this.value)"
             style="${rcvdColor?'color:'+rcvdColor:''}" tabindex="-1">
           <div class="expPack" id="rcvSub-${r.id}" title="Individual items counted in, and the Amazon units they make up">${
             r.rcvd?`<b>${r.rcvd}</b> unit${r.rcvd!==1?'s':''}`:`items<br>&times;${packOf(r)} per bundle`}</div>`
        : `<input class="ci ci-num" type="text" inputmode="numeric" value="${r.rcvd}" onchange="ufRcvdTyped('${r.uuid||r.id}',${r.id},${r.exp||0},this)" title="Type the total booked in — or +2 to add two more to what is already here" style="${rcvdColor?'color:'+rcvdColor:''}" tabindex="-1">`
      }</td>
      <td id="diff-${r.id}">${diffEl}</td>
      <td style="text-align:center;">
        ${(()=>{const _rk=r.uuid||r.id;
          const _cl=claims.filter(c=>(c.prepRowId===_rk||c.prepRowId===r.id||c.prepRowId===r.uuid)&&c.cst!=='Resolved'&&c.cst!=='Closed');
          const _seen=[];
          if(_cl.length)_cl.forEach(c=>{const t=(c.issT||'Issue');const q=parseInt(c.dif)||parseInt(c.exp)||0;const k=t+'|'+q;if(_seen.some(x=>x.k===k))return;_seen.push({k,t,q,id:c.id});});
          else if(hasIssue)_seen.push({k:'row',t:r.issueType||'Issue',q:parseInt(r.issueQty)||0,id:null});
          if(!_seen.length)return '';
          return _seen.map(x=>`<div class="issTag" onclick="openIssueModal('${r.uuid||r.id}')" title="Open the issue — ${esc(x.t)}${x.q?' · '+x.q+' unit'+(x.q===1?'':'s'):''}. Click to change or close it.">&#9873; ${esc(x.t)}${x.q?` &middot; ${x.q}`:''}</div>`).join('');})()}
        <button onclick="openIssueModal('${r.uuid||r.id}')" id="ib-${r.id}"
          class="pIssB"
          title="Raise an issue against this row">+ issue</button>
        ${(()=>{const _tg=(typeof _rowStateTag==='function'&&!_ocAsked(r))?_rowStateTag(r):null;   /* b657: an order check's own chip says With Jack */   /* Jack, 15 Sep: "where are all of these?" — the row says whose it is */
          return _tg?`<div class="ownTag" style="color:${_tg.col};border-color:${_tg.col}55;" title="${esc(_tg.tip||'')}">${esc(_tg.t)}</div>`:'';})()}
        ${(()=>{const _q=_ukQuery(r);const _rs=r.resolution||{};
          if(_isAmzDel(r)&&r.resolution.amzDelivered.kind==='leftover'){const _lf=_leftUnits(r);
            return `<div class="qryTag amz" title="${fmt(_lf)} booked in but never sent. Found them? Send them on the next shipment — it clears itself. Not here? Press the button: the count is corrected and it goes back${_amazonRow(r)?' to Jack to raise with Amazon':' to Sarah'}.">Becki — check the shelves: ${fmt(_lf)} booked in, never sent</div>
            <div style="display:flex;gap:4px;justify-content:center;margin-top:4px;"><button class="qryAsk qryNot" onclick="amzNotHere('${r.uuid||r.id}')" title="Checked the shelves, back stock and anywhere else — they are not here. The booked-in count is corrected.">Not here</button><button class="qryAsk" onclick="wentOutUnder('${r.uuid||r.id}')" title="They went out on another SKU's shipment — record it; Sarah confirms it in Seller Central">Another SKU&hellip;</button></div>`;}
          if(_ocAsked(r))return `<div class="qryTag jk" title="${esc((r.resolution.ordChk||{}).by||'Becki')} couldn’t find it on the shelves — Jack is checking every order of this product on the accounts for a cancellation. Nothing to do until he answers; if it turns up, book it in as normal and it clears.">With Jack &middot; checking every order</div>
            <div style="display:flex;gap:4px;justify-content:center;margin-top:4px;"><button class="qryAsk" onclick="ocUndo('${_ocJs(_asinKey(r.asin))}')" title="Pressed by mistake — it comes back here with Not here, and off Jack’s list">Undo</button></div>`;
          if(_isAmzDel(r)&&r.resolution.amzDelivered.how==='order-check'){const _nd=parseInt(r.resolution.amzDelivered.need)||_owedUnits(r);   /* b667 */
            return `<div class="qryTag amz" title="Jack checked every order of this product on the accounts — every other order adds up, so these are worth looking for. Found them? Book them in — it clears itself. Not here? Press the button: it goes straight to Jack to claim, with his check as the evidence."><b>Look for ${fmt(_nd)}.</b> Jack checked every order${_ockWhen(r)}: Amazon delivered them all</div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;justify-content:center;margin-top:4px;"><button class="qryAsk qryNot" onclick="amzNotHere('${r.uuid||r.id}')" title="Checked the shelves, back stock and anywhere else — not here. It goes straight to Jack to claim.">Not here</button></div>`;}
          if(_isAmzDel(r))return `<div class="qryTag amz" title="Amazon say this was delivered. Found it on the shelves? Book it in and send it on the next shipment — the flag clears itself, nothing to press. Not here? Press the button and it goes to Jack to raise with Amazon.">Becki — Amazon say delivered, check the shelves</div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;justify-content:center;margin-top:4px;"><button class="qryAsk qryNot" onclick="amzNotHere('${r.uuid||r.id}')" title="Checked the shelves, back stock and anywhere else — it is not here. It goes straight to Jack to raise with Amazon.">Not here</button>${_ocCan(r)?`<button class="qryAsk qryOc" onclick="ocAsk('${r.uuid||r.id}')" title="Not on the shelves — before it is claimed, Jack checks every order of this product on the accounts for a cancellation. Every order of it you are looking for goes with it.">Ask Jack to check all orders</button>`:''}</div>`;
          if(typeof _partShipStale==='function'&&_partShipStale(r)){const _lf=(typeof remainingToShip==='function')?remainingToShip(r):0;
            return `<div class="qryTag" title="${fmt(parseInt(r.ship)||0)} went out${r.sentDate?' by '+_dmy(r.sentDate):''}; ${fmt(_lf)} never followed. Sarah is working out what happened; if it needs a shelf check it comes to Becki. Still on the shelf? Send them. Went out under another SKU? Press the button.">${fmt(_lf)} here, not sent yet${/Jack/.test(((typeof _rowStateTag==='function'&&_rowStateTag(r))||{}).t||'')?'':' &mdash; with Sarah'}</div>
            <div style="display:flex;gap:4px;justify-content:center;margin-top:4px;"><button class="nxU" onclick="wentOutUnder('${r.uuid||r.id}')" title="They went out on another SKU's shipment — record it; Sarah confirms it in Seller Central">Sent under another SKU?</button></div>`;}
          if(_q)return `<div class="qryTag" onclick="openQuery('${r.uuid||r.id}')" title="${esc(_q.ask||'')}${_q.note?' — “'+esc(_q.note)+'”':''} — asked by ${esc(_q.by||'')} ${_qryWhen(_q.at)} · with ${_rs.state==='asked'?'Jack':'the admin team'}. The answer comes back in the VA Note.">&#10148; Admin team</div>`;
          const _aq=_rs.query;
          if(_aq&&_aq.answer==='more-coming'&&r.expectedDelivery&&String(r.expectedDelivery).slice(0,10)>=todayISO())return `<div class="qryTag ok" title="${esc(_aq.answeredBy||'')} answered ${_qryWhen(_aq.answeredAt)}: more is still coming${_aq.reply?' — “'+esc(_aq.reply)+'”':''}. See the VA Note.">&#10003; Due ${new Date(r.expectedDelivery).toLocaleDateString('en-GB',{day:'2-digit',month:'short'})}</div>`;
          if(_qryOwed(r)>0&&!['Delivered','In Warehouse','Returned'].includes(r.status)&&!/missing|not arrived/i.test(String(r.issueType||'')))return `<button class="qryAsk" onclick="openQuery('${r.uuid||r.id}')" title="Not an issue — a question for Sarah: is more of this still on the way?">? ask</button>${(typeof jkCancBtn==='function')?jkCancBtn(r):''}`;
          return '';})()}${_ockSaid(r)?'':asinChkTile(r,'sheet')}
      </td>
      <td><input class="ci ci-num" type="number" value="${r.ship}" onchange="ufShipTyped('${r.uuid||r.id}',this)" tabindex="-1">${(parseInt(r.ship)||0)>0&&(parseInt(r.ship)||0)<(parseInt(r.rcvd)||0)?`<div class="expPack" title="${fmt(remainingToShip(r))} of these are still here to send">of ${fmt(r.rcvd)}</div>`:''}</td>
      <td style="padding:4px;">
        ${(()=>{
          const segs=normaliseSegments(r);
          const unitWord=n=>n===1?'unit':'units';
          // A subtle "undo this batch" control — reads as a deliberate action, not
          // an error. Muted by default, turns red only on hover.
          const undoBtn=(s)=>`<button onclick="undoSegment('${r.uuid||r.id}','${s.shipId}','${s.date||''}',${s.units||0})" title="Undo this batch — return ${s.units} ${unitWord(s.units)} to send" style="flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;background:transparent;border:none;color:var(--text3);border-radius:4px;font-size:11px;font-weight:700;cursor:pointer;line-height:1;" onmouseover="this.style.background='var(--btn-red-bg)';this.style.color='var(--btn-red-text)';" onmouseout="this.style.background='transparent';this.style.color='var(--text3)';">↺</button>`;
          const unitBadge=(n)=>`<span style="flex-shrink:0;font-family:var(--mono);font-size:9px;font-weight:800;color:var(--accent);background:rgba(245,158,11,.1);border:1px solid rgba(245,158,11,.28);border-radius:8px;padding:0 4px;line-height:1.5;white-space:nowrap;" title="${n} ${unitWord(n)} on this shipment">&times;${n}</span>`;
          if(segs.length>1){
            // Split across shipments: stack each FBA ID as its own chip. The unit
            // badge matters here — it shows how the units divide across shipments.
            return `<div style="display:flex;flex-direction:column;gap:4px;">${
              segs.map(s=>`<div style="display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:0 3px;background:var(--bg3);border:1px solid var(--border2);border-radius:6px;padding:2px 3px;">
                <span style="font-family:var(--mono);font-size:10px;font-weight:800;color:var(--text);white-space:nowrap;line-height:1.3;flex:1 0 100%;text-align:center;">${s.shipId}</span>
                ${unitBadge(s.units)}
                ${undoBtn(s)}
              </div>`).join('')
            }</div>`;
          }
          if(segs.length===1){
            // One batch: a clean chip with an editable ID and a subtle undo. No unit
            // count here — it's identical to the Shipped Qty column, so it's just noise.
            const s=segs[0];
            return `<div style="display:flex;align-items:center;gap:2px;background:var(--bg3);border:1px solid var(--border2);border-radius:6px;padding:3px 2px 3px 5px;">
              <span style="font-family:var(--mono);font-size:10px;font-weight:700;color:${r.shipId?'var(--text)':'var(--text3)'};white-space:nowrap;line-height:1.4;cursor:text;flex:1;min-width:0;"
                onclick="editShipIdInline('${r.uuid||r.id}',this)" title="Click to edit shipment ID">${r.shipId||'—'}</span>
              ${undoBtn(s)}
            </div>`;
          }
          // No shipment yet: an editable, dashed "add ID" chip.
          return `<div style="font-family:var(--mono);font-size:10px;font-weight:700;word-break:break-all;white-space:normal;line-height:1.4;cursor:text;min-height:18px;color:var(--text3);border:1px dashed var(--border2);border-radius:6px;padding:2px 8px;"
            onclick="editShipIdInline('${r.uuid||r.id}',this)"
            title="Click to add shipment ID">${r.shipId||'—'}</div>`;
        })()}
        <input type="hidden" id="shipid-${r.id}" value="${r.shipId||''}">
        ${(()=>{const h=(typeof acNearly==='function')?acNearly(r):null;
          return h?`<div class="acHold" title="This row stays on the prep sheet until this is sorted">${esc(h)}</div>`:'';})()}
      </td>
      <td class="td-left"><div class="noteCell${r.notes?'':' empty'}" tabindex="0"
        title="Packing instructions — click to edit" onclick="editNote(this,'${r.uuid||r.id}','notes')"
        onkeydown="if(event.key==='Enter'){event.preventDefault();editNote(this,'${r.uuid||r.id}','notes');}"
        >${r.notes?esc(r.notes):'<span class="noteAdd">+ note</span>'}</div></td>
      <td class="td-left"><div class="noteCell va${r.vaNote?'':' empty'}" tabindex="0"
        title="${r.vaNoteBy?esc(r.vaNoteBy)+(r.vaNoteAt?' · '+new Date(r.vaNoteAt).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'')+' — click to edit':"Sarah's progress note — click to edit"}" onclick="editNote(this,'${r.uuid||r.id}','vaNote')"
        onkeydown="if(event.key==='Enter'){event.preventDefault();editNote(this,'${r.uuid||r.id}','vaNote');}"
        data-note-va="${r.uuid||r.id}"
        >${r.vaNote?esc(r.vaNote):'<span class="noteAdd">+ note</span>'}</div></td>
      <td style="text-align:center;min-width:160px;">
        <select class="ci" onchange="uf('${r.uuid||r.id}','transitAction',this.value);" style="font-size:10px;padding:2px 6px;background:${{'Urgent — Chase Now':'rgba(239,68,68,.2)','Late — Needs Chasing':'rgba(239,68,68,.15)','Delayed':'rgba(251,146,60,.15)','Chasing Supplier':'rgba(251,146,60,.12)','Awaiting Update':'rgba(251,146,60,.1)','On Its Way':'rgba(34,197,94,.08)'}[r.transitAction]||'var(--bg3)'};color:${{'Urgent — Chase Now':'#f87171','Late — Needs Chasing':'#f87171','Delayed':'#fb923c','Chasing Supplier':'#fb923c','Awaiting Update':'#fbbf24','On Its Way':'var(--green)'}[r.transitAction]||'var(--text2)'};border:1px solid ${{'Urgent — Chase Now':'rgba(239,68,68,.4)','Late — Needs Chasing':'rgba(239,68,68,.3)','Delayed':'rgba(251,146,60,.35)','Chasing Supplier':'rgba(251,146,60,.3)','Awaiting Update':'rgba(251,191,36,.3)','On Its Way':'rgba(34,197,94,.3)'}[r.transitAction]||'var(--border2)'};border-radius:3px;width:100%;cursor:pointer;font-weight:${r.transitAction?'600':'400'};" tabindex="-1">
          <option value="" ${!r.transitAction?'selected':''}>—</option>
          <option value="On Its Way" ${r.transitAction==='On Its Way'?'selected':''}>On Its Way</option>
          <option value="Delayed" ${r.transitAction==='Delayed'?'selected':''}>Delayed</option>
          <option value="Awaiting Update" ${r.transitAction==='Awaiting Update'?'selected':''}>Awaiting Update</option>
          <option value="Chasing Supplier" ${r.transitAction==='Chasing Supplier'?'selected':''}>Chasing Supplier</option>
          <option value="Late — Needs Chasing" ${r.transitAction==='Late — Needs Chasing'?'selected':''}>Late — Needs Chasing</option>
          <option value="Urgent — Chase Now" ${r.transitAction==='Urgent — Chase Now'?'selected':''}>Urgent — Chase Now</option>
        </select>
      </td>
      <td><div class="row-acts" style="opacity:1;">
        <button class="ra" title="Edit row" onclick="openEdit('${r.uuid||r.id}')" style="background:var(--btn-orange-bg);border:1px solid var(--btn-orange-border);color:var(--btn-orange-text);border-radius:3px;font-size:10px;font-weight:700;width:auto;padding:0 6px;cursor:pointer;">Edit</button>
        ${isSent?`<button class="ra" title="Undo Send — revert to In Warehouse" onclick="undoSentToAmazon('${r.uuid||r.id}')" style="background:var(--btn-red-bg);border:1px solid var(--btn-red-border);color:var(--btn-red-text);border-radius:3px;font-size:11px;font-weight:700;width:auto;padding:0 5px;cursor:pointer;">↺ Undo</button>`:''}
        ${hasIssue?`<button class="ra" title="Move to Actions — removes from prep sheet" onclick="moveToActions('${r.uuid||r.id}')" style="background:rgba(248,113,113,.2);border:1px solid #f87171;color:#f87171;border-radius:3px;font-size:11px;font-weight:700;width:auto;padding:0 5px;cursor:pointer;">→ Actions</button>`:''}
        ${canComp?`<button class="ra g" title="Complete" onclick="openComp('${r.uuid||r.id}')">✓</button>`:''}
      </div></td>
      <td style="text-align:center;">${
        r.archived
          ?`<button onclick="(async()=>{const r=rows.find(x=>x.uuid==='${r.uuid||''}'||String(x.id)==='${r.id}');if(r){await unarchiveRow(r);renderPrep();renderShipments&&renderShipments();renderDashboard&&renderDashboard();toast('Row unarchived');}})()" title="Unarchive — bring back to the active prep sheet" style="padding:2px 6px;background:var(--btn-blue-bg);border:1px solid var(--btn-blue-border);color:var(--btn-blue-text);border-radius:3px;font-size:9px;font-weight:700;cursor:pointer;white-space:nowrap;">↺ Unarchive</button>`
          :(isSent?`<input type="checkbox" onchange="if(this.checked){archiveRowUI('${r.uuid||r.id}');}" title="Archive (hide from sheet, keep on Shipments page)">`:'<span style="color:var(--text3);">—</span>')
      }</td>
    </tr>`;
  }).join('');

  updateBundleCols(data);
  try{acPaintChip();paintAcctFilter();}catch(e){}
  // Apply issue badges for any rows with issueType already set
  // Re-render issue badges based on claims
  data.forEach(r=>{
    const rowIssues=claims.filter(cl=>(cl.prepRowId===(r.uuid||r.id)||cl.prepRowId===r.id||cl.prepRowId===r.uuid)&&cl.cst!=='Resolved'&&cl.cst!=='Closed');
    if(rowIssues.length>0)updateIssueFlag(r.id,true,rowIssues);
    else updateIssueFlag(r.id,false,[]);
  });
}

function deferClearNav(){}

/* ── THE ONE RULE: nothing can have shipped that was never received ──────────
   Jack, 17 Aug: "how can we received 0 but sent 2 out? — major bug". An audit
   of every quantity write found SIXTEEN ways to reach that state, in two
   families: shipping units that were never booked in, and — far more of them —
   zeroing the received count on a row that had ALREADY shipped. The old guard
   in uf() only ever looked at the first family, warned once per row per
   session, and then wrote the value anyway.

   `_sentOut` is the truth about what has left the building: the segments are
   authoritative, r.ship is the legacy mirror, so take whichever is larger. */
/* Jack, 6 Sep: "thought we fixed this" — a row showing 4 SHIPPED and 0
   RECEIVED. Units on a shipment were, by definition, here; typing the ship
   figure has raised the received count since 4 Sep, but rows that were
   already wrong stayed wrong. Every load and every sync now brings received
   up to what has gone out, and says so in the audit log. */
/* the 12 FBA15MSC66QL rows (and anything like them) put right on load — logged, once per row */
function healShipFromSegments(why){
  let n=0;
  (rows||[]).forEach(r=>{if(!r)return;
    const segs=Array.isArray(r.shipSegments)?r.shipSegments.filter(s=>s&&s.shipId&&(parseInt(s.units)||0)>0):[];if(!segs.length)return;
    const t=segs.reduce((a,s)=>a+(parseInt(s.units)||0),0),was=parseInt(r.ship)||0;if(t===was)return;
    r.ship=t;r._dirty=true;n++;debounce('healship_'+(r.uuid||r.id),()=>saveRow(r),1500);
    try{logAudit('Shipped corrected to match its shipments',`${r.sku||r.asin||''} — was ${was}, now ${t} (${segs.map(s=>s.shipId).join(', ')}) (${why||'auto'})`);}catch(e){}
  });
  if(n)console.log('[heal] shipped set from shipments on '+n+' row(s) — '+(why||''));
  return n;
}
function healSentBelowReceived(why){
  let n=0;
  try{n+=healShipFromSegments(why);}catch(e){}
  (rows||[]).forEach(r=>{
    if(!r||r.archived)return;
    const out=_sentOut(r),inn=parseInt(r.rcvd)||0;
    if(out>inn){
      r.rcvd=out;r._dirty=true;n++;
      debounce('healrcvd_'+(r.uuid||r.id),()=>saveRow(r),1500);
      try{logAudit('Received corrected to match what shipped',`${r.sku||r.asin||''} — was ${inn}, now ${out} (${why||'auto'})`);}catch(e){}
    }
    /* Jack, 6 Sep: a row still owed units is Part Sent, whatever went out */
    if(r.status==='Sent to Amazon'&&_owedUnits(r)>0){
      r.status='Part Sent';r.sent='No';r._dirty=true;n++;
      debounce('healst_'+(r.uuid||r.id),()=>saveRow(r),1500);
      try{logAudit('Status corrected to Part Sent',`${r.sku||r.asin||''} — ${_owedUnits(r)} still owed (${why||'auto'})`);}catch(e){}
    }
  });
  if(n)console.log('[heal] received raised to match shipped on '+n+' row(s) — '+(why||''));
  return n;
}
/* units the supplier still owes on a row */
/* Amazon say delivered, warehouse not sure — Becki's to check. Clears itself
   when received catches up, or when she answers Not here. */
function _amzFoundBySave(r){
  const a=r&&!r.archived&&r.resolution&&r.resolution.amzDelivered;
  if(!a||a.done||(a.kind==='leftover'?_leftUnits(r)>0:_owedUnits(r)>0))return false;
  const _d=new Date(),_dd=_ddUK(_d);
  a.done={by:_who(),at:_d.toISOString(),how:'found'};
  if(_ocAsked(r))_ocRestore(r,'Found on the shelves — the order check is no longer needed',_d.toISOString());   /* b656 */
  r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+`${_who()} ${_dd}: ${a.kind==='leftover'?'found them — sent':'found it — all booked in'}`;
  r.vaNoteBy=_who();r.vaNoteAt=_d.toISOString();
  try{logAudit('Amazon-says-delivered cleared — all booked in',`${r.sku||r.asin||''} — ${fmt(parseInt(r.rcvd)||0)} of ${fmt(parseInt(r.exp)||0)} in`);}catch(e){}
  return true;
}
/* 22 Oct 2026, Jack: "if Sarah eventually needs to send something to Becki, it should
   then appear with Becki for the physical check." Units booked in but never sent are
   the same shelf job — but nothing is owed on them, so the old rule (owed > 0) hid
   them from Becki and the send went nowhere. A leftover check is kind:'leftover' and
   clears when the units are SENT, not when they are booked in. */
function _leftUnits(r){return (_owedUnits(r)>0)?0:((typeof remainingToShip==='function')?remainingToShip(r):Math.max(0,(parseInt(r.rcvd)||0)-(parseInt(r.ship)||0)));}
function _isAmzDel(r){const a=r&&r.resolution&&r.resolution.amzDelivered;if(!a||a.done)return false;return a.kind==='leftover'?_leftUnits(r)>0:_owedUnits(r)>0;}
function _amzDelRows(){return rows.filter(r=>!r.archived&&_isAmzDel(r));}
/* ── Jack, 28 Oct: "a mini tile saying Jack confirmed all orders of the ASIN arrived in the past 60 days" ──
   He checks every order of a product on the accounts; one press stamps the product with the orders he
   looked at. The tick shows on each of those orders, for everyone; an order placed after his check is not
   covered, and the tick says how many are newer. app_settings 'asin_checks', keyed by ASIN. */
let ASIN_CHECKS={};
const _asinKey=a=>String(a||'').trim().toUpperCase();
function _asinOrders60(asin){
  const A=_asinKey(asin);if(!A)return [];
  const since=ukAddDays(todayISO(),-60),by={};
  rows.forEach(x=>{if(_asinKey(x.asin)!==A)return;
    const od=(typeof _sfOrderISO==='function')?_sfOrderISO(x):'';if(!od||od<since)return;
    const oid=String(x.oid||'').trim(),k=oid||('row:'+(x.uuid||x.id));
    const o=by[k]=by[k]||{oid,key:k,acct:x.acct||'',sup:x.sup||'',od,units:0};
    o.units+=Math.max(0,(parseInt(x.exp)||0)-(parseInt(x.cancelledQty)||0));if(od<o.od)o.od=od;});
  return Object.values(by).sort((a,b)=>a.od<b.od?-1:a.od>b.od?1:0);
}
function asinCheckFor(r){
  const A=_asinKey(r&&r.asin),c=A&&ASIN_CHECKS[A];if(!c||!c.at)return null;
  const done=new Set((c.orders||[]).map(o=>o.key||o.oid).filter(Boolean));
  const mine=String(r.oid||'').trim()||('row:'+(r.uuid||r.id));
  return{c,covered:done.has(mine),n:(c.orders||[]).length,
    newer:_asinOrders60(A).filter(o=>!done.has(o.key||o.oid)).length};
}
/* b710: the blue "Look for N" box and the green tick said the same thing twice. The box now carries the date
   (Jack can still click it to take the tick off) and any newer order his check does not cover. */
/* b710: notes are added to at the bottom, so the clamp was showing the oldest line and cutting off the newest */
function _noteLast(t){const L=String(t||'').split(/\n+/).map(x=>x.trim()).filter(Boolean);return L.length<2?(L[0]||''):L[L.length-1]+' (+'+(L.length-1)+' older)';}
function _ockSaid(r){return typeof _isAmzDel==='function'&&_isAmzDel(r)&&r.resolution.amzDelivered.how==='order-check'&&r.resolution.amzDelivered.kind!=='leftover'&&!_ocAsked(r)&&!!(asinCheckFor(r)||{}).covered;}
function _ockWhen(r){
  if(!_ockSaid(r))return '';
  const k=asinCheckFor(r),jack=typeof _isJack==='function'&&_isJack(),day=new Date(k.c.at).toLocaleDateString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short'});
  return ` on <span${jack?` class="ockDay" onclick="asinChkUndoAsk('${esc(String(r.uuid||r.id))}')" title="Click to take the tick off"`:''}>${day}</span>${k.newer?` (${fmt(k.newer)} newer not checked)`:''}`;
}
function asinChkTile(r,where){
  if(!r||!r.asin)return '';
  const k=asinCheckFor(r),jack=typeof _isJack==='function'&&_isJack(),id=esc(String(r.uuid||r.id));
  if(k&&k.covered){
    const day=new Date(k.c.at).toLocaleDateString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short'});
    const tip=`${k.c.by||'Jack'} checked every order of this product on the accounts, ${day} — all delivered:\n`
      +(k.c.orders||[]).map(o=>`${o.oid} · ${o.acct||''} · ${o.units}`).join('\n')+(jack?'\n\nClick to take the tick off.':'');
    return `<div class="asinChk${where==='sheet'?' sm':''}"${jack?` onclick="asinChkUndoAsk('${id}')"`:''} title="${esc(tip)}">&#10003; Jack checked all ${fmt(k.n)} order${k.n===1?'':'s'} of this ASIN &middot; ${day} &middot; all delivered${k.newer?` <span class="asinChkNew">&middot; ${fmt(k.newer)} newer not checked</span>`:''}</div>`;
  }
  if(!jack)return '';
  if(!((typeof _owedUnits==='function'&&_owedUnits(r)>0)||(typeof _leftUnits==='function'&&_leftUnits(r)>0)))return '';
  if(where==='sheet'&&(!(typeof _isAmzDel==='function'&&_isAmzDel(r))||_ocAsked(r)))return '';   /* b656: while he checks every order, his card's All delivered does this */
  {const od=typeof _sfOrderISO==='function'?_sfOrderISO(r):'';if(!od||od<ukAddDays(todayISO(),-60))return '';}   /* the tick covers the last 60 days */
  return `<button class="asinChkBtn" onclick="asinChkConfirm('${id}')" title="You have checked every order of this product from the last 60 days on the accounts and they all arrived — stamp it so Sarah and Becki can see.">&#10003; All orders of this ASIN checked</button>`;
}
function asinChkConfirm(rid){
  const r=_rowById(rid);if(!r||!r.asin)return;
  if(!(typeof _isJack==='function'&&_isJack())){toast('Only Jack can stamp this','er');return;}
  const A=_asinKey(r.asin),orders=_asinOrders60(A);
  if(!orders.length){toast('No orders of this ASIN in the last 60 days','er');return;}
  const list=orders.map(o=>`${esc(o.oid||'(no order number)')} · ${esc(o.acct||o.sup||'')} · ${fmt(o.units)} unit${o.units===1?'':'s'} · ${o.od.slice(8)}/${o.od.slice(5,7)}`).join('<br>');
  showConfirm('Every order of this ASIN arrived?',
    `<b>${esc(String(r.prod||r.asin).slice(0,70))}</b> · ${esc(A)}<br><br>You have checked each of these on the accounts and they were all delivered:<br>${list}<br><br>Sarah, Becki and you see a green tick on each one. An order placed after today is not covered.`,
    async()=>{
      const prev=ASIN_CHECKS[A]||null;
      const stamp={at:new Date().toISOString(),by:_who(),orders:orders.map(o=>({oid:o.oid,key:o.key,acct:o.acct,units:o.units,od:o.od}))};
      if(!(await _saveAsinChecks(A,stamp)))return;
      try{logAudit('Jack checked every order of an ASIN',`${A} — ${orders.length} order${orders.length===1?'':'s'}, all delivered`);}catch(e){}
      _asinChkRepaint();
      toastUndo(`✓ ${orders.length} order${orders.length===1?'':'s'} of this ASIN marked as checked`,()=>{_saveAsinChecks(A,prev).then(_asinChkRepaint);});
    },{ok:'Yes — all arrived',icon:'✓'});
}
function asinChkUndoAsk(rid){
  const r=_rowById(rid);if(!r||!(typeof _isJack==='function'&&_isJack()))return;
  const A=_asinKey(r.asin);if(!ASIN_CHECKS[A])return;
  showConfirm('Take the tick off?',`<b>${esc(A)}</b> — the green tick comes off every order of this product.`,async()=>{
    const prev=ASIN_CHECKS[A];
    if(!(await _saveAsinChecks(A,null)))return;
    try{logAudit('ASIN tick taken off',A);}catch(e){}
    _asinChkRepaint();
    toastUndo('Tick taken off',()=>{_saveAsinChecks(A,prev).then(_asinChkRepaint);});
  },{ok:'Take it off',icon:'✓'});
}
/* read-merge-write: two laptops ticking different products must not wipe each other */
async function _saveAsinChecks(A,val){
  let remote={};
  try{const q=await sb.from('app_settings').select('value').eq('key','asin_checks').maybeSingle();
    if(q&&q.error)throw q.error;remote=JSON.parse((q.data&&q.data.value)||'{}')||{};}
  catch(e){toast('Couldn’t read the ticks — nothing changed','er');return false;}
  if(!remote||typeof remote!=='object'||Array.isArray(remote))remote={};
  if(val)remote[A]=val;else delete remote[A];
  const ok=await _putSetting('asin_checks',remote);
  if(ok)ASIN_CHECKS=remote;
  return ok;
}
function _asinChkRepaint(){try{renderPrep();}catch(e){}try{renderAdmin();}catch(e){}try{renderJack();}catch(e){}}
/* ── b656 (Jack, 6 Nov: "a button for UK staff to escalate to Jack to check all orders in the last 60 days to see if
   any of them have been cancelled — then in Jack's admin give me account, marketplace, order ID and a has it arrived
   sort of triage"). Not on the shelves: one press puts EVERY stuck order of the product with Jack — state 'asked',
   what 'asin-orders', so Sarah's grey row, the With Jack tag and his list follow the usual owner rules. His card lists
   every order of the product from the last 60 days plus the stuck ones however old; he answers each Amazon one and the
   card adds it up — delivered against booked in — and sends each stuck order where its answer says.
   b662 (Jack: "audit it"): rewritten after an independent audit — see edit670.py for the list. */
function _ocAsked(r){return !!(r&&!r.archived&&r.resolution&&r.resolution.state==='asked'&&r.resolution.what==='asin-orders');}
function _ocCan(r){return !!r&&!!_asinKey(r.asin)&&_isAmzDel(r)&&r.resolution.amzDelivered.kind!=='leftover'&&typeof _amazonRow==='function'&&_amazonRow(r)&&!_ocAsked(r)
  &&!(typeof _parkedOnDate==='function'&&_parkedOnDate(r));}   /* b662: needs an ASIN, and not parked on a promised date */
/* an onclick argument inside a double-quoted attribute: JS-escaped, then HTML-escaped */
function _ocJs(s){return esc(String(s==null?'':s).replace(/\\/g,'\\\\').replace(/'/g,"\\'"));}
const _OC_MKT={'amazon uk':'co.uk','amazon germany':'de','amazon france':'fr','amazon spain':'es','amazon italy':'it'};
function _ocOrderUrl(oid,sup){
  const d=_OC_MKT[String(sup||'').trim().toLowerCase()],o=String(oid||'').trim();
  return d&&/^\d{3}-\d{7}-\d{7}$/.test(o)?`https://www.amazon.${d}/gp/your-account/order-details?orderID=${o}`:'';
}
function _ocStuck(A){
  A=_asinKey(A);if(!A)return [];
  return rows.filter(x=>_ocAsked(x)&&_asinKey(x.asin)===A).sort((a,b)=>String(_sfOrderISO(a)).localeCompare(String(_sfOrderISO(b)))||String(a.uuid||a.id).localeCompare(String(b.uuid||b.id)));
}
/* every order of the product: the last 60 days, plus the stuck ones however old (a strict 60 days would leave off the
   very order Becki is asking about) — grouped by order number; Amazon orders first, by account and marketplace */
function _ocOrders(A,stuck){
  if(!A)return [];
  /* b668: 60 days back from today — or from 14 days before the oldest stuck order, whichever goes further back, so an
     old stuck order brings the orders placed alongside it (HIGH5 Caffeine, 3 Sep: its Biz 01 order the same day) */
  const s60=ukAddDays(todayISO(),-60),_o0=stuck.map(s=>_sfOrderISO(s)).filter(Boolean).sort()[0]||'',_b=_o0?ukAddDays(_o0,-14):'';
  const since=_b&&_b<s60?_b:s60,S=new Set(stuck.map(x=>String(x.uuid||x.id))),by={},n=x=>parseInt(x)||0;
  rows.forEach(x=>{if(_asinKey(x.asin)!==A)return;
    const mine=S.has(String(x.uuid||x.id)),od=_sfOrderISO(x);if(!mine&&(!od||od<since))return;
    const want=Math.max(0,n(x.exp)-n(x.cancelledQty)),bk=n(x.rcvd);if(!mine&&!want&&!bk)return;   /* cancelled on the sheet already */
    const oid=String(x.oid||'').trim(),k=oid||('row:'+(x.uuid||x.id));
    const o=by[k]=by[k]||{key:k,oid,acct:String(x.acct||'').trim(),sup:String(x.sup||'').trim(),od:od||'',want:0,booked:0,cxSheet:0,rows:[],stuck:[],old:false,amz:false};
    if(typeof _amazonRow==='function'&&_amazonRow(x))o.amz=true;   /* b662: only an Amazon order is his to check on the accounts */
    o.want+=want;o.booked+=bk;o.cxSheet+=n(x.cancelledQty);o.rows.push(x);if(mine)o.stuck.push(x);if(od&&od<s60)o.old=true;if(od&&(!o.od||od<o.od))o.od=od;});
  /* b667 (Jack: "yes" to likely twins first): an Amazon order placed the same day at the same price as a stuck one is
     the likeliest place its units were booked — its account goes to the top, and it leads its account */
  const _cg=x=>{try{return Math.round(((typeof parseSKU==='function'?parseSKU(x.sku).cogs:0)||0)*100);}catch(e){return 0;}};
  /* "same price" allows the purchase sheet's 1p nudges (Bosch 29.78 / 29.79 / 29.80 on one day) — within 5p; a twin on
     the stuck order's own account goes first (the TCL: its twin was the other Biz 03 order) */
  const _st=stuck.map(s=>({od:_sfOrderISO(s),c:_cg(s),acct:String(s.acct||'').trim(),sup:String(s.sup||'').trim()}));
  const O=Object.values(by);
  O.forEach(o=>{const m=(o.amz&&!o.stuck.length&&o.rows.length)?_st.filter(s=>s.od&&s.od===o.od&&s.c&&Math.abs(s.c-_cg(o.rows[0]))<=5):[];
    o.twin=m.length>0;o.twinMine=m.some(s=>s.acct===o.acct&&s.sup===o.sup);});
  const gT={};O.forEach(o=>{const g=o.acct+'|'+o.sup;if(o.twin)gT[g]=Math.max(gT[g]||0,o.twinMine?2:1);});
  return O.sort((a,b)=>(a.amz===b.amz?0:a.amz?-1:1)||((gT[b.acct+'|'+b.sup]||0)-(gT[a.acct+'|'+a.sup]||0))||a.acct.localeCompare(b.acct)||a.sup.localeCompare(b.sup)
    ||((b.twin?1:0)-(a.twin?1:0))||(a.od<b.od?-1:a.od>b.od?1:0));
}
/* b667: who started the check — 'jack' (his "delivered", or he brought it over from Becki: nobody has searched yet)
   or Becki (her "Ask Jack to check all orders": she has already looked) */
function _ocOrigin(r){return (((r&&r.resolution)||{}).ordChk||{}).origin==='jack'?'jack':'becki';}
/* a SKU named as where the units went, by Jack's order check — the close-off accepts it as the proof */
function _ocProofSku(r,sku){const q=(r&&r.resolution)||{},b=q.bookedAs,d=(q.ordChk||{}).done,k=String(sku||'').trim().toLowerCase();if(!k)return false;
  return [].concat((b&&b.srcs)||[],(d&&d.srcs)||[]).some(s=>String(s.sku||'').trim().toLowerCase()===k);}
/* his answers ride on EVERY stuck row (live on every laptop, kept on the rows afterwards) plus this laptop's own copy,
   so a late echo of an earlier save can't take back a newer answer; a cleared answer is kept as {a:null} so it stays
   cleared. The newest answer for an order wins. */
const _ocCache={};
function _ocCacheKey(A,stuck){return A+'|'+(stuck.map(s=>(((s.resolution||{}).ordChk)||{}).at||'').sort()[0]||'');}
function _ocAnsAll(A,stuck){
  const m={},take=(k,v)=>{if(v&&(!m[k]||String(v.at||'')>String(m[k].at||'')))m[k]=v;};
  /* b668: his answers from the last check of this product he SENT — remembered, so nothing is asked twice; anything
     he answers now is newer and wins */
  stuck.forEach(x=>{const q=x.resolution||{},H=[].concat(q.ordChkHist||[]).filter(h=>h&&h.done&&Array.isArray(h.done.answers));
    const last=H.sort((a,b)=>String(a.done.at).localeCompare(String(b.done.at))).pop();
    if(last)last.done.answers.forEach(a=>{if(['d','c','p','n'].includes(a.a))take(a.key,{a:a.a,k:a.k||undefined,eta:a.eta||undefined,by:last.done.by||'Jack',at:last.done.at,prev:true});});});
  stuck.forEach(x=>{Object.entries((((x.resolution||{}).ordChk)||{}).ans||{}).forEach(([k,v])=>take(k,v));});
  Object.entries(_ocCache[_ocCacheKey(A,stuck)]||{}).forEach(([k,v])=>take(k,v));
  return m;
}
function _ocAnswers(A,stuck){const m=_ocAnsAll(A,stuck),o={};Object.entries(m).forEach(([k,v])=>{if(v.a)o[k]=v;});return o;}
/* the sum: what Amazon delivered (his answers; a supplier order at the warehouse's word) against what was booked in.
   A stuck line is covered first by its own order's other lines booked beyond theirs (a split order, rule R4), then by
   orders with more booked in than Amazon delivered (an order Amazon cancelled) — never by units an earlier order check
   already gave another line that Sarah hasn't moved yet. Each covering unit has one named source. What no booking
   covers is really missing. */
function _ocPlan(A){
  A=_asinKey(A);const stuck=_ocStuck(A);if(!stuck.length)return null;
  const orders=_ocOrders(A,stuck),ans=_ocAnswers(A,stuck),n=x=>parseInt(x)||0,SS=new Set(stuck),held={};
  rows.forEach(x=>{if(x.archived||SS.has(x)||_asinKey(x.asin)!==A)return;const d=(((x.resolution||{}).ordChk)||{}).done;
    if(!d||!Array.isArray(d.srcs)||!d.srcs.length)return;
    let left=Math.min(_owedUnits(x),d.srcs.reduce((t,s)=>t+n(s.n),0));
    d.srcs.forEach(s=>{const u=Math.min(left,n(s.n));if(u>0){held[s.key]=(held[s.key]||0)+u;left-=u;}});});
  let D=0,B=0,answered=0,heldN=0;const rws=[];
  orders.forEach(o=>{const a=o.amz?(ans[o.key]||null):null;o.ans=a;if(a)answered++;
    /* b680: "not delivered yet" on one of the missing orders itself — only its missing units are still coming (what was
       booked in came); on a twin the whole order is still coming, as before */
    o.cx=!a?0:a.a==='c'?o.want:a.a==='n'?(o.stuck.length?Math.min(o.want,o.stuck.reduce((t,s)=>t+_owedUnits(s),0)):o.want):a.a==='p'?Math.min(o.want,Math.max(0,n(a.k))):0;
    o.notYet=!!(a&&a.a==='n');o.eta=o.notYet?String(a.eta||'').slice(0,10):'';   /* b667: Amazon say it's still coming */
    o.del=o.amz?o.want-o.cx:Math.min(o.want,o.booked);D+=o.del;B+=o.booked;
    let left=o.cx,Ss=0;const mine=[];
    o.stuck.forEach(s=>{const ow=_owedUnits(s),c=Math.min(left,ow);left-=c;   /* a cancellation covers the missing units first */
      const x={r:s,o,owed:ow,cx:o.notYet?0:c,coming:o.notYet?c:0,short:ow-c,srcs:[],moved:0,miss:0};Ss+=x.short;mine.push(x);rws.push(x);});   /* b680: coming ≠ cancelled */
    const spare=Math.max(0,o.booked-o.del+Ss);let inner=Math.min(Ss,spare);   /* booked here beyond this order's own lines */
    mine.forEach(x=>{const u=Math.min(x.short-x.moved,inner);if(u>0){x.srcs.push({o,n:u,inner:true});x.moved+=u;inner-=u;}});
    const rest=Math.max(0,spare-Math.min(Ss,spare));o.held=Math.min(held[o.key]||0,rest);heldN+=o.held;o.over=rest-o.held;});
  const pool=orders.filter(o=>o.over>0);
  rws.forEach(x=>{let need=x.short-x.moved;
    for(const o of pool){if(need<=0)break;const u=Math.min(need,o.over);if(u>0){x.srcs.push({o,n:u,inner:false});x.moved+=u;o.over-=u;need-=u;}}
    x.miss=x.short-x.moved;x.route=!x.owed?'none':!x.short?(x.coming?'park':'cancelled'):x.miss>0?'missing':(x.coming||x.srcs.some(s=>!s.inner&&s.o.notYet))?'park':'sarah';});
  const S=rws.reduce((t,x)=>t+x.short,0),moved=rws.reduce((t,x)=>t+x.moved,0),extra=pool.reduce((t,o)=>t+o.over,0);
  const amzN=orders.filter(o=>o.amz).length,all=amzN>0&&answered===amzN;
  /* b667: squared once nothing is really missing — the orders not ticked yet can't change that. Something really missing
     still needs every order. A "not delivered yet" needs Amazon's date. */
  /* b674 (AQUARIAN): an Amazon order he ticked Delivered with units still not booked in, that isn't one of the stuck
     ones — it can join the check (ocJoin); Send waits for it. Squared only when nothing is left over either. */
  const lone=orders.filter(o=>o.amz&&!o.stuck.length&&o.ans&&o.ans.a==='d'&&o.rows.some(y=>!y.archived&&_owedUnits(y)>0&&!_ocAsked(y)&&!_pcHold(y)));   /* b683: waiting on its delivery isn't outside the check */
  const etaMissing=orders.some(o=>o.notYet&&!o.eta),squared=!all&&S-moved===0&&extra===0&&!lone.length;
  return{A,stuck,orders,amzN,answered,all,ready:(all||squared)&&!etaMissing&&!lone.length,squared,etaMissing,lone,allDel:all&&orders.every(o=>!o.amz||o.ans.a==='d'),D,B,S,moved,M:S-moved,extra,held:heldN,
    sur:orders.filter(o=>o.over>0||rws.some(x=>x.srcs.some(s=>s.o===o&&!s.inner))),rows:rws};
}
/* b674 (Jack, 10 Nov — AQUARIAN: "if it's not matching I need to check them all"): the orders he ticked Delivered with
   units not booked in join the check, so units booked over under another order can cover them too. His answers so
   far ride onto the new rows, so nothing he ticked is lost. */
async function ocJoin(A,auto){
  A=_asinKey(A);const P=_ocPlan(A);if(!P||!(P.lone||[]).length)return;
  if(!(typeof _isJack==='function'&&_isJack())){toast('Only Jack adds these','er');return;}
  const now=new Date().toISOString(),who=_who(),from=String((P.stuck[0]||{}).uuid||(P.stuck[0]||{}).id||'');
  const ans=Object.assign({},_ocAnsAll(A,P.stuck));
  let n=0,bad=false;
  for(const o of P.lone)for(const x of o.rows.filter(y=>!y.archived&&_owedUnits(y)>0&&!_ocAsked(y)&&!_pcHold(y))){
    _ocIntoJack(x,who,now,from,true,_ocSortAt(P.stuck));
    x.resolution.ordChk=Object.assign({},x.resolution.ordChk,{ans:Object.assign({},ans,x.resolution.ordChk.ans||{}),joined:true});
    try{await _mustSave(x);n++;}catch(e){bad=true;break;}
  }
  try{logAudit('Order check — orders added',`${A} — ${n} order line${n===1?'':'s'} ticked delivered with nothing booked in`);}catch(e){}
  toast(bad?`Stopped after ${n} — a save didn’t go through. Press it again.`:auto?`Nothing of that order is booked in either — it’s on this check now`:`Added to the check — the card adds it up again`,bad?'er':'ok');
  renderJack();try{renderAdmin();renderPrep();}catch(e){}
}
/* b674 (Jack, 10 Nov: "go to Sarah first to do her changes and then send to Becki"): his order check found units really
   missing — Sarah ticks off any move job, then sends it to Becki's shelf check for exactly that many */
async function ocSarahToBecki(rid){
  const r=_rowById(rid);if(!r||!r.resolution||!r.resolution.ocBecki||r.resolution.amzDelivered)return;
  const q=r.resolution,b=q.ocBecki,d=((q.ordChk||{}).done)||{},jobs=d.jobs||[];
  if(jobs.some(id=>(typeof VA_ACTIONS!=='undefined'?VA_ACTIONS:[]).some(a=>a.id===id&&!a.done))){toast('Tick off the move job first — then send it to Becki','er');return;}
  const now=new Date().toISOString(),dd=_ddUK(new Date()),who=_who();
  const keep=JSON.parse(JSON.stringify(q)),keepN={n:r.vaNote,b:r.vaNoteBy,a:r.vaNoteAt};
  const ch=q.chase?Object.assign({},q.chase):{path:'never-arrived',step:'',due:'',log:[]};
  ch.log=(ch.log||[]).concat([{at:now,by:who,what:`Sent to Becki — check the shelves for ${fmt(b.need)} (Jack’s order check)`}]);
  r.resolution=Object.assign({},q,{chase:ch,ocBecki:Object.assign({},b,{sentAt:now,sentBy:who}),
    amzDelivered:{by:q.rejectedBy||'Jack',at:now,sentBy:who,how:'order-check',need:b.need,ocAt:d.at||''}});
  r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+`${who} ${dd}: Jack checked every order — ${fmt(b.need)} really missing. Becki: check the shelves for ${fmt(b.need)}`;
  r.vaNoteBy=who;r.vaNoteAt=now;r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn’t save — nothing was recorded','er');return;}
  try{logAudit('Sent to the warehouse to check',`${r.sku||r.asin||''} — ${b.need} really missing (Jack’s order check)`);}catch(e){}
  toast(`Sent to Becki — she checks the shelves for ${fmt(b.need)}`,'ok');
  renderAdmin();try{renderPrep();renderJack();}catch(e){}
}
/* a copy of an order check for the row's history — without the big undo snapshot */
function _ocSlim(oc){const c=JSON.parse(JSON.stringify(oc||{}));if(c.done)delete c.done.undo;return c;}
async function ocAsk(rid){
  const r=_rowById(rid);if(!_ocCan(r)){toast('This one can’t go for an order check','er');return;}
  const A=_asinKey(r.asin),now=new Date().toISOString(),dd=_ddUK(new Date()),who=_who();
  const list=_amzDelRows().filter(x=>_asinKey(x.asin)===A&&_ocCan(x));
  for(const x of list){
    const q=x.resolution||{},prev={state:q.state,kind:q.kind,what:q.what,ask:q.ask,note:q.note,by:q.by,at:q.at};
    const ch=q.chase?Object.assign({},q.chase):{path:'never-arrived',step:'',due:'',log:[]};
    ch.log=(ch.log||[]).concat([{at:now,by:who,what:'Not on the shelves — asked Jack to check every order of this product for a cancellation'}]);
    x.resolution=Object.assign({},q,{state:'asked',kind:'check',what:'asin-orders',
      ask:`${who} can’t find it on the shelves — check every order of this product for a cancellation`,note:'',by:who,at:now,chase:ch,
      ordChk:{by:who,at:now,from:String(rid),prev,ans:{}},
      ordChkHist:q.ordChk?(q.ordChkHist||[]).concat([_ocSlim(q.ordChk)]):q.ordChkHist});   /* b662: an earlier check stays on the row */
    x.vaNote=((x.vaNote||'').trim()?(x.vaNote.trim()+'\n'):'')+`${who} ${dd}: not on the shelves — Jack is checking every order of this product`;
    x.vaNoteBy=who;x.vaNoteAt=now;x._dirty=true;
    try{await _mustSave(x);}catch(e){toast('Didn’t save — check the connection','er');renderPrep();return;}
  }
  try{logAudit('Order check — to Jack',`${A} — ${list.length} order${list.length===1?'':'s'} not on the shelves`);}catch(e){}
  toast(`With Jack — he checks every order of this product${list.length>1?` (all ${list.length} of yours with it)`:''}`,'ok');
  renderPrep();try{renderAdmin();renderJack();}catch(e){}
}
/* b667 (Jack, 7 Nov: "would it not be easier to get it sent all over to me to start with … before it goes to Becki"):
   Jack's own check — nobody has searched yet (origin 'jack'). His "delivered" answer, when it is on the row, is his tick
   on the row's own order. */
function _ocIntoJack(x,who,now,from,yes,sortAt){
  const q=x.resolution||{},prev={state:q.state,kind:q.kind,what:q.what,ask:q.ask,note:q.note,by:q.by,at:q.at};
  const ch=q.chase?Object.assign({},q.chase):{path:'never-arrived',step:'',due:'',log:[]};
  ch.log=(ch.log||[]).concat([{at:now,by:who,what:'Amazon say delivered — Jack checks every order of this product before anyone searches the shelves'}]);
  const key=String(x.oid||'').trim()||('row:'+(x.uuid||x.id)),ans={};if(yes)ans[key]={a:'d',by:who,at:now};
  x.resolution=Object.assign({},q,{state:'asked',kind:'check',what:'asin-orders',
    ask:'Amazon say delivered, nothing booked in — check every order of this product before anyone searches the shelves',note:'',by:who,at:now,chase:ch,
    ordChk:{by:who,at:now,from:String(from),prev,ans,origin:'jack',sortAt:sortAt||undefined},   /* b678: where the card sits — where the row was */
    ordChkHist:q.ordChk?(q.ordChkHist||[]).concat([_ocSlim(q.ordChk)]):q.ordChkHist});
  x.vaNote=((x.vaNote||'').trim()?(x.vaNote.trim()+'\n'):'')+`${who} ${_ddUK(new Date(now))}: Jack is checking every order of this product before the shelf check`;
  x.vaNoteBy=who;x.vaNoteAt=now;x._dirty=true;
}
/* b678 (Jack, 13 Nov — the Celebrations: "isn't 1 and 2 the same?"): the other orders of this product still waiting on
   him as a single "has Amazon delivered it?" — they go onto the same card, unanswered; his tick on the card answers them */
function _ocJackPending(A,except){
  return rows.filter(x=>x&&x!==except&&!x.archived&&_asinKey(x.asin)===A&&!_ocAsked(x)&&x.resolution&&x.resolution.state==='asked'
    &&!['asin-orders','amz-missing','amz-claim'].includes(x.resolution.what)&&!x.resolution.ocClaim
    &&typeof _amazonRow==='function'&&_amazonRow(x)&&_owedUnits(x)>0
    &&!(typeof _parkedOnDate==='function'&&_parkedOnDate(x))&&!(typeof _ukQuery==='function'&&_ukQuery(x))
    &&!(typeof _dupLineOf==='function'&&_dupLineOf(x)));}
/* b680 (Jack, 14 Nov: "refix it so when I push … it's fixed"): the orders outside a check that can join it without a
   press — every one of their short rows is on nobody's list, or waiting on Jack as a single check. Never a row Sarah or
   Becki is working on (an earlier check's move job, say). */
function _ocJoinable(P){
  if(!P||!(P.lone||[]).length)return false;
  return P.lone.every(o=>o.rows.filter(y=>!y.archived&&_owedUnits(y)>0&&!_ocAsked(y)&&!_pcHold(y)).every(y=>{const q=y.resolution;
    if(!q||!q.state)return true;
    return _ocJackPending(_asinKey(y.asin),null).includes(y);}));
}
/* the card's place in his list: where the row it started from was */
function _ocSortAt(st){return (st||[]).map(s=>(((s&&s.resolution)||{}).ordChk||{}).sortAt).filter(Boolean).sort()[0]||null;}
/* his green "delivered" on an Amazon order with units still owed: record it as always, then the card */
async function ocStartFromJack(rid){
  const r=_rowById(rid);if(!r)return;
  const can=typeof _amazonRow==='function'&&_amazonRow(r)&&!!_asinKey(r.asin)&&_owedUnits(r)>0&&!_ocAsked(r);
  /* b678 (Jack, 13 Nov: "look how unsmooth this is"): the card opens where the row was — same place in the list, same
     spot on the screen — and the page draws once, not twice */
  const sortAt=(r.resolution||{}).at||null;
  /* b680: what Undo puts back — the row exactly as it was before he pressed (his "delivered" answer is part of the press) */
  const undoTo={res:JSON.parse(JSON.stringify(r.resolution||{})),delivered:r.delivered===undefined?null:r.delivered};
  let top0=null;try{const el=document.querySelector(`#jackWrap tr[data-jk="${_jkSel(rid)}"]`);if(el)top0=el.getBoundingClientRect().top;}catch(e){}
  if(typeof _jkHoldOn==='function')_jkHoldOn();
  let ok;try{ok=await jackAnswered(rid,'Arrived — YES, the account shows it delivered.');}finally{if(typeof _jkHoldOff==='function')_jkHoldOff();}
  if(ok===false||!can){try{renderJack();}catch(e){}return ok;}
  const now=new Date().toISOString(),who=_who(),A=_asinKey(r.asin);
  r.resolution=Object.assign({},r.resolution,{amzDelivered:{by:who,at:now,sentBy:who,how:'jack-yes'}});
  const list=[r].concat(_amzDelRows().filter(x=>x!==r&&_asinKey(x.asin)===A&&_ocCan(x)));
  _ocJackPending(A,r).forEach(x=>{if(!list.includes(x))list.push(x);});
  for(const x of list){
    const yes=x===r||(typeof _ansMeans==='function'&&_ansMeans(x.resolution||{}).arrivedYes)||x.delivered==='Yes';
    _ocIntoJack(x,who,now,rid,yes,sortAt);
    if(x===r)x.resolution.ordChk.undoTo=undoTo;   /* b680 */
    try{await _mustSave(x);}catch(e){toast('Didn’t save — check the connection','er');try{renderJack();}catch(_){}return false;}
  }
  try{logAudit('Order check — Jack’s',`${A} — ${list.length} order${list.length===1?'':'s'}: Amazon say delivered, nothing booked in`);}catch(e){}
  toast(list.length>1?`Delivered — the card is right here, with the other ${list.length-1===1?'order':fmt(list.length-1)+' orders'} of this product waiting on you. Tick each one.`
    :'Delivered — the card is right here. Tick each order of this product.','ok');
  if(typeof _jkAnchorSet==='function')_jkAnchorSet('oc:'+A,top0,true);
  renderJack();try{renderAdmin();renderPrep();}catch(e){}
  return true;
}
/* b683 (Jack, 16 Nov — the Lindt: "23 still on the way — the others were all delivered"): a row parked by "Some still
   coming, the rest delivered…" (jackPartComing, js/admin-queue.js). Nobody searches for the rest while it waits, so
   what is booked in on it meanwhile can only be the delivery: the count is plain — booked in since the press. */
function _pcHold(r){const q=r&&r.resolution,h=q&&q.partComing;
  /* b683 review: only the park that press made — a later answer that re-parks the row has its own answeredAt */
  return (h&&!r.archived&&!h.done&&!h.slipped&&q.state==='approved'&&q.what==='in-transit'&&h.at&&h.at===q.answeredAt)?h:null;}
function _pcGot(r,h){return Math.max(0,(parseInt(r&&r.rcvd)||0)-(parseInt(h&&h.r0)||0));}
/* b683 review: a save that didn't go through — _mustSave has already put the row back to what the database holds
   (on a clash between two laptops that is the OTHER laptop's newer copy); anything else thrown goes back to it too */
async function _pcSavedCopy(r,e){if(!(e&&e.message==='save-failed')){try{await _saveIdle(r);}catch(_){}try{_rowBackToSaved(r);}catch(_){}}}
function _pcWhy(r){const h=_pcHold(r);if(!h)return '';const left=Math.max(0,(parseInt(h.n)||0)-_pcGot(r,h));
  return ` · ${fmt(left)} still coming; once ${left===1?'it is':'they are'} booked in, the other ${fmt(parseInt(h.rest)||0)} go to Jack to check every order`;}
const _pcBusy=new Set();
/* run for every row as the lists are drawn (_adminItems) and after a booking-in (uf). true = the row is changing
   hands right now, so the drawing leaves it out */
function _pcTick(r){
  const h=_pcHold(r);if(!h)return false;
  const id=String(r.uuid||r.id);if(_pcBusy.has(id))return true;
  const n=parseInt(h.n)||0,got=_pcGot(r,h);
  if(got>=n){_pcBusy.add(id);
    setTimeout(()=>{_pcLand(r).catch(e=>console.warn('[b683] part landed',e)).finally(()=>_pcBusy.delete(id));},0);return true;}
  if(typeof _parkedOnDate==='function'&&!_parkedOnDate(r)){
    /* Amazon's date passed and not all of it came: Sarah's chase — and she knows the rest were delivered */
    const now=new Date().toISOString(),rest=parseInt(h.rest)||0,e=String(h.eta||''),nice=e.length>=10?e.slice(8,10)+'/'+e.slice(5,7):e;
    const ch=Object.assign({},r.resolution.chase||{path:'never-arrived',step:'due-date',due:'',log:[]});
    ch.step='due-date';ch.due=r.expectedDelivery||h.eta||'';
    ch.log=(ch.log||[]).concat([{at:now,by:'PrepHub',what:`Amazon said ${n} more were coming by ${nice} — ${got?fmt(got)+' booked in since':'none booked in yet'}. Chase the ${fmt(n-got)}. The other ${fmt(rest)} were delivered (${h.by||'Jack'} checked the account): once the rest are in, send it to Jack to check every order`}]);
    r.resolution=Object.assign({},r.resolution,{state:'working',slippedAt:now,chase:ch,partComing:Object.assign({},h,{slipped:{at:now,got}})});
    r._dirty=true;debounce('pcslip_'+id,()=>saveRow(r),2000);
  }
  return false;
}
function _pcSoon(r){if(!_pcHold(r))return;const id=String(r.uuid||r.id);
  setTimeout(()=>{try{const x=_rowById(id);if(x)_pcTick(x);}catch(e){}},2500);}
/* the part coming is in: the rest go to Jack as "check every order" — the state his green "All N were delivered —
   check every order" press makes, his own order already ticked delivered. Undo on that card gives him a plain "has
   Amazon delivered the rest?" on his list — never back to waiting. */
async function _pcLand(r0){
  const r=_rowById(String(r0.uuid||r0.id));if(!r)return;   /* b683 review: the row as it is now — gone = leave it */
  const h=_pcHold(r);if(!h)return;
  const n=parseInt(h.n)||0,got=_pcGot(r,h);if(got<n)return;
  const now=new Date().toISOString(),id=String(r.uuid||r.id),owe=_owedUnits(r),who=h.by||'Jack';
  const keepD=r.delivered;
  const ch=Object.assign({},r.resolution.chase||{path:'never-arrived',step:'',due:'',log:[]});
  const done=Object.assign({},h,{done:{at:now,got,rest:owe}});
  if(owe<=0){
    /* nothing missing: the date STAYS (b683 review) — if the count is corrected down later, it is a plain park on
       Amazon's date again and comes back to Sarah if it slips, never "closed" with units owed */
    ch.log=(ch.log||[]).concat([{at:now,by:'PrepHub',what:`The ${n} Amazon said were still coming are booked in — nothing missing`}]);
    r.resolution=Object.assign({},r.resolution,{partComing:done,chase:ch});r._dirty=true;
    try{await _mustSave(r);}catch(e){await _pcSavedCopy(r,e);}
    return;
  }
  /* Amazon's date has done its job — off the row, or his list (which hides anything parked on a date) never shows the card */
  r.expectedDelivery=h.ed0||'';
  ch.log=(ch.log||[]).concat([{at:now,by:'PrepHub',what:`The ${n} Amazon said were still coming are booked in — the other ${owe} go to ${who} to check every order (the account showed them delivered)`}]);
  const undoRes=Object.assign({},r.resolution,{state:'asked',kind:'check',what:'jack-check',
    ask:`The ${n} still coming are in — has Amazon delivered the other ${owe}?`,note:'',by:'PrepHub',at:now,partComing:done,chase:ch});
  r.resolution=Object.assign({},r.resolution,{partComing:done,chase:ch,amzDelivered:{by:who,at:now,sentBy:'PrepHub',how:'jack-yes'}});
  _ocIntoJack(r,who,now,id,true,now);
  r.resolution.ordChk.undoTo={res:JSON.parse(JSON.stringify(undoRes)),delivered:keepD===undefined?null:keepD};
  r.resolution.ordChk.fromPart={n,got,at:now};
  r.delivered='Yes';
  try{await _mustSave(r);}catch(e){await _pcSavedCopy(r,e);return;}
  /* the rest of the product joins, exactly as his green press does (b678) */
  const A=_asinKey(r.asin),list=_amzDelRows().filter(x=>x!==r&&_asinKey(x.asin)===A&&_ocCan(x));
  _ocJackPending(A,r).forEach(x=>{if(!list.includes(x))list.push(x);});
  for(const x of list){
    const yes=(typeof _ansMeans==='function'&&_ansMeans(x.resolution||{}).arrivedYes)||x.delivered==='Yes';
    _ocIntoJack(x,who,now,id,yes,now);
    try{await _mustSave(x);}catch(e){await _pcSavedCopy(x,e);break;}
  }
  try{logAudit('Order check — part still coming landed',`${r.sku||A} — ${got} booked in of the ${n} Amazon said were coming; the other ${owe} to ${who}’s order check`);}catch(e){}
  try{renderJack();renderAdmin();renderPrep();}catch(e){}
}
/* every row waiting on Becki's shelf check that can have an order check */
function _ocPullable(){
  /* b668: also his "delivered" answers still with Sarah for "Send to Becki" (given before b667 went live) */
  const wait=rows.filter(r=>{if(!r||r.archived)return false;const q=r.resolution||{};
    if(q.state!=='rejected'||q.what!=='jack-check'||q.amzDelivered||q.restGone||q.dupOf||q.bookedAs||q.jackNote||q.ocBecki)return false;
    if(!(typeof _ansMeans==='function'&&_ansMeans(q).arrivedYes))return false;
    if(!(typeof _amazonRow==='function'&&_amazonRow(r))||!_asinKey(r.asin)||!(_owedUnits(r)>0)||_ocAsked(r))return false;
    if(typeof _parkedOnDate==='function'&&_parkedOnDate(r))return false;
    return !(typeof _leftUnits==='function'&&(parseInt(r.rcvd)||0)>=(parseInt(r.exp)||0));});
  const done=x=>{const q=x.resolution||{};return (q.amzDelivered||{}).how==='order-check'||!!((q.ordChk||{}).done);};
  return [...new Set(_amzDelRows().filter(x=>_ocCan(x)&&!done(x)).concat(wait.filter(x=>!done(x))))];}
let _ocPullArm=0;
async function ocBringBack(btn){
  if(!(typeof _isJack==='function'&&_isJack())){toast('Only Jack brings these over','er');return;}
  const list=_ocPullable();if(!list.length){toast('Nothing waiting on Becki’s shelf check','ok');return;}
  /* press twice — one press never moves a whole list by accident */
  if(Date.now()-_ocPullArm>6000){_ocPullArm=Date.now();if(btn)btn.textContent=`Press again to bring all ${list.length} over`;return;}
  _ocPullArm=0;if(btn){btn.disabled=true;btn.textContent='Bringing them over…';}
  const now=new Date().toISOString(),who=_who();let n=0;
  for(const x of list){
    const yes=(typeof _ansMeans==='function'&&_ansMeans(x.resolution||{}).arrivedYes)||x.delivered==='Yes';
    _ocIntoJack(x,who,now,'becki-queue',yes);
    try{await _mustSave(x);n++;}catch(e){toast(`Stopped after ${n} — a save didn’t go through. Press it again.`,'er');break;}
  }
  try{logAudit('Order checks — brought over from Becki',`${n} of ${list.length}`);}catch(e){}
  if(n===list.length)toast(`${n} brought over — one card per product, at the top of your list`,'ok');
  renderJack();try{renderAdmin();renderPrep();}catch(e){}
}
/* back exactly where it was before the ask — the ask stays in the row's history */
function _ocRestore(x,why,now){
  const q=x.resolution||{},oc=q.ordChk||{},p=oc.prev||{};
  /* b680: a card he started from his own list goes back onto his list exactly as it was — not on to Sarah or Becki */
  if(oc.undoTo&&oc.undoTo.res){
    const keep=Object.assign({},oc,{undoneBy:_who(),undoneAt:now,why});delete keep.prev;delete keep.undoTo;
    const back=Object.assign({},oc.undoTo.res);back.ordChkUndone=(q.ordChkUndone||[]).concat([keep]);
    if(q.ordChkHist)back.ordChkHist=q.ordChkHist;
    const ch=back.chase||q.chase;if(ch)back.chase=Object.assign({},ch,{log:(ch.log||[]).concat([{at:now,by:_who(),what:why}])});
    x.resolution=back;if(oc.undoTo.delivered===null)delete x.delivered;else x.delivered=oc.undoTo.delivered;return;}
  const res=Object.assign({},q);
  ['state','kind','what','ask','note','by','at'].forEach(k=>{if(p[k]===undefined)delete res[k];else res[k]=p[k];});
  delete res.ordChk;
  const keep=Object.assign({},oc,{undoneBy:_who(),undoneAt:now,why});delete keep.prev;
  res.ordChkUndone=(q.ordChkUndone||[]).concat([keep]);
  if(res.chase)res.chase=Object.assign({},res.chase,{log:(res.chase.log||[]).concat([{at:now,by:_who(),what:why}])});
  x.resolution=res;
}
let _ocUndoArm={A:'',t:0};
async function ocUndo(A,btn){
  A=_asinKey(A);const list=_ocStuck(A);if(!list.length)return;
  /* b680: the card and its ticks go — one press arms it, the second does it */
  if(btn&&!(_ocUndoArm.A===A&&Date.now()-_ocUndoArm.t<6000)){_ocUndoArm={A,t:Date.now()};btn.textContent='Press again to undo the card';return;}
  _ocUndoArm={A:'',t:0};
  const now=new Date().toISOString(),dd=_ddUK(new Date()),mine=_ocOrigin(list[0])==='jack';
  const why=mine?'Order check undone — back on Jack’s list as it was':'Order check pulled back — back on the shelf check';
  let bad=false;
  for(const x of list){
    _ocRestore(x,why,now);
    x.vaNote=((x.vaNote||'').trim()?(x.vaNote.trim()+'\n'):'')+`${_who()} ${dd}: ${mine?'order check undone — back with Jack as it was':'order check pulled back — back on the shelf check'}`;
    x.vaNoteBy=_who();x.vaNoteAt=now;x._dirty=true;
    try{await _mustSave(x);}catch(e){toast('Didn’t save — check the connection','er');bad=true;break;}
  }
  try{logAudit('Order check pulled back',A);}catch(e){}
  if(!bad)toast(mine?'Undone — back on your list as it was':'Back on the shelf check — Not here is back on the row','ok');
  renderPrep();try{renderAdmin();renderJack();}catch(e){}
}
/* b661 (Jack: "ok" to an undo): his Send stays undoable for 48 working hours — his approvals' window — while nobody
   has acted on what it sent (b662: a row filed since counts as acted on, so nothing is ever half-undone) */
function _ocSendUntouched(x){
  const q=x.resolution||{},d=(q.ordChk||{}).done;if(x.archived||!d||!d.undo)return false;
  if(d.route==='missing'&&d.toBecki){   /* b674: with Sarah and not sent on yet — or with Becki who hasn't looked */
    if(q.ocBecki)return q.ocBecki.at===d.at&&!q.amzDelivered&&q.state==='rejected'
      &&!(d.jobs||[]).some(id=>(typeof VA_ACTIONS!=='undefined'?VA_ACTIONS:[]).some(a=>a.id===id&&a.done));   /* once Sarah has acted, never undone under her */
    return !!(q.amzDelivered&&!q.amzDelivered.done&&q.amzDelivered.how==='order-check'&&q.amzDelivered.at===d.at);}   /* b667 sends: Becki hasn't looked yet */
  if(d.route==='park')return q.state==='approved'&&q.what==='in-transit'&&q.answeredAt===d.at;   /* b667: still parked on his date */
  if(q.amzDelivered&&!q.amzDelivered.done)return false;   /* Sarah sent it to Becki again */
  return d.route==='missing'?(q.state==='asked'&&q.what==='amz-missing'):(q.state==='rejected'&&/^jack/i.test(String(q.rejectedBy||'')));
}
function _ocSends(){
  const by={};
  rows.forEach(x=>{const d=(((x.resolution||{}).ordChk)||{}).done;if(!d||!d.undo||!d.at)return;
    if(!(_workMsSince(d.at)<TM.undoHours*3600e3))return;
    const k=_asinKey(x.asin)+'|'+d.at;(by[k]=by[k]||{A:_asinKey(x.asin),at:d.at,n:d.n,prod:x.prod||x.sku||'',rows:[]}).rows.push(x);});
  return Object.values(by).map(g=>Object.assign(g,{ok:g.rows.every(_ocSendUntouched),
    tl:g.rows.reduce((t,x)=>{const d=x.resolution.ordChk.done,r=d.route==='missing'&&d.toBecki?'becki':d.route;t[r]=(t[r]||0)+1;return t;},{})})).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
}
async function ocUndoSend(A,at){
  A=_asinKey(A);const g=_ocSends().find(s=>s.A===A&&s.at===at);if(!g)return;
  if(!g.ok){toast('Part of it has already been acted on — answer those rows instead','er');return;}
  const now=new Date().toISOString(),dd=_ddUK(new Date()),who=_who();let jobs=[],tick=false,tickPrev=null;
  for(const x of g.rows){const cur=x.resolution,d=cur.ordChk.done;jobs=jobs.concat(d.jobs||[]);if(d.tickPrev!==undefined){tick=true;tickPrev=d.tickPrev;}
    const res=JSON.parse(JSON.stringify(d.undo)),keep=JSON.parse(JSON.stringify(d));delete keep.undo;
    /* b662: nothing the Send wrote is thrown away — his answer, the routes and every case-log line stay on the row */
    res.ordChkUndoneSends=(res.ordChkUndoneSends||[]).concat([Object.assign(keep,{undoneAt:now,undoneBy:who,answer:cur.rejectNote||cur.ask||''})]);
    const log=((cur.chase&&cur.chase.log)||[]).concat([{at:now,by:who,what:'Order check answer undone — back with Jack to answer again'}]);
    res.chase=Object.assign({},res.chase||{path:'never-arrived',step:'',due:'',log:[]},{log});
    x.resolution=res;
    if(d.route==='park'&&d.eta&&String(x.expectedDelivery||'').slice(0,10)===d.eta)x.expectedDelivery=d.prevEd||'';   /* b667 */
    x.vaNote=((x.vaNote||'').trim()?(x.vaNote.trim()+'\n'):'')+`${who} ${dd}: order check answer undone — Jack is checking every order again`;
    x.vaNoteBy=who;x.vaNoteAt=now;x._dirty=true;
    try{await _mustSave(x);}catch(e){toast('Didn’t save — check the connection','er');return;}
  }
  if(jobs.length&&typeof VA_ACTIONS!=='undefined'){
    VA_ACTIONS.forEach(a=>{if(jobs.includes(a.id)&&!a.done){a.done=true;a.doneBy=who;a.doneAt=now;a.edited=now;a.why='Jack undid his order check';}});
    try{await saveVaActions();}catch(e){}}
  if(tick&&ASIN_CHECKS[A]&&ASIN_CHECKS[A].at===at){try{await _saveAsinChecks(A,tickPrev||null);}catch(e){}}
  try{logAudit('Order check answer undone',`${A} — back with Jack`);}catch(e){}
  toast('Undone — the card is back on your list with your answers on it','ok');
  renderJack();try{renderAdmin();renderPrep();}catch(e){}
}
/* one save at a time, in order — two quick answers must not land the wrong way round; every stuck row gets the lot */
let _ocQ=Promise.resolve();
function _ocSetAns(A,fn){
  A=_asinKey(A);const st=_ocStuck(A);if(!st.length)return Promise.resolve(false);
  if(!(typeof _isJack==='function'&&_isJack())){toast('Only Jack answers these','er');return Promise.resolve(false);}
  const ans=Object.assign({},_ocAnsAll(A,st)),orders=_ocOrders(A,st),ck=_ocCacheKey(A,st);
  fn(ans,orders,new Date().toISOString());
  _ocCache[ck]=Object.assign({},ans);
  st.forEach(x=>{x.resolution=Object.assign({},x.resolution,{ordChk:Object.assign({},x.resolution.ordChk||{},{ans:Object.assign({},ans)})});x._dirty=true;});
  const save=()=>Promise.all(st.map(x=>_mustSave(x))).then(()=>true,()=>{toast('Didn’t save — check the connection','er');return false;});
  /* b678 (Jack, 13 Nov: "it should do it automatically tho shouldn't it"): an order he ticks Delivered with nothing
     booked in joins the check by itself — no "Add it to this check" box */
  _ocQ=_ocQ.then(save,save).then(async ok=>{try{const PL=ok&&_ocPlan(A);
    /* only orders nobody is working on — one already routed by an earlier check (with Sarah to move, say) keeps its box */
    if(_ocJoinable(PL))await ocJoin(A,true);   /* b680: waiting on Jack counts too */}catch(e){}return ok;});
  /* b678: a tick redraws its own card only — the rest of the page doesn't move */
  if(typeof _ocRepaint==='function')_ocRepaint(A);else renderJack();
  return _ocQ;
}
function ocAns(A,key,a,k){
  return _ocSetAns(A,(ans,orders,now)=>{const o=orders.find(x=>x.key===key);if(!o||!o.amz)return;
    let kk=a==='p'?Math.max(0,parseInt(k)||0):0;
    if(a==='p'&&kk>=o.want){a='c';kk=0;}else if(a==='p'&&kk<=0){ans[key]={a:null,by:_who(),at:now};return;}
    ans[key]=a==='p'?{a,k:kk,by:_who(),at:now}:a==='n'?{a,eta:((ans[key]||{}).eta)||'',by:_who(),at:now}:{a,by:_who(),at:now};});
}
/* b667: Amazon's date for an order not delivered yet */
function ocEta(A,key,v){
  const d=String(v||'').slice(0,10);if(d&&typeof saneDate==='function'&&!saneDate(d))return Promise.resolve(false);
  return _ocSetAns(A,(ans,orders,now)=>{const a=ans[key];if(!a||a.a!=='n')return;ans[key]=Object.assign({},a,{eta:d,at:now});});
}
function ocAllDel(A){
  return _ocSetAns(A,(ans,orders,now)=>{orders.forEach(o=>{if(o.amz&&!(ans[o.key]&&ans[o.key].a))ans[o.key]={a:'d',by:_who(),at:now};});});
}
const _ocBusy=new Set();
async function ocSend(A,money){
  A=_asinKey(A);if(_ocBusy.has(A))return;   /* b662: a second press while it sends does nothing */
  const P0=_ocPlan(A);if(!P0)return;
  if(!P0.ready){toast(P0.etaMissing?'Put Amazon’s date on the order that isn’t delivered yet':'Answer every order first','er');return;}
  _ocBusy.add(A);try{if(typeof _ocRepaint==='function')_ocRepaint(A);else renderJack();}catch(e){}
  let failed=false;const tally={cancelled:0,sarah:0,missing:0,becki:0,park:0};
  try{if(typeof _jkHoldOn==='function')_jkHoldOn();   /* b678 */
    try{await _ocQ;}catch(e){}
    const P=_ocPlan(A);if(!P||!P.ready)return;
    const now=new Date().toISOString(),dd=_ddUK(new Date()),who=_who(),n=P.orders.length,nA=P.amzN,SS=new Set(P.stuck);
    const L=o=>`${o.oid||'(no order number)'} (${[o.acct,o.sup].filter(Boolean).join(', ')})`;
    const skus=o=>{const s=[...new Set(o.rows.filter(y=>(parseInt(y.rcvd)||0)>0&&!SS.has(y)).map(y=>y.sku).filter(Boolean))];return s.length?` under ${s.join(', ')}`:'';};
    const why=o=>!o.amz?'a supplier order with more booked in than ordered':o.cx>=o.want?'which Amazon cancelled':o.cx>0?`which Amazon part-cancelled (${fmt(o.cx)})`:'which has more booked in than was ordered';
    const srcTxt=x=>x.srcs.map(s=>s.inner?`${fmt(s.n)} booked under the other line of this same order${skus(s.o)}`:`${fmt(s.n)} booked against order ${L(s.o)}${skus(s.o)}, ${why(s.o)}`).join('; ');
    const answers=P.orders.map(o=>({key:o.key,oid:o.oid,acct:o.acct,sup:o.sup,od:o.od,want:o.want,booked:o.booked,a:o.ans?o.ans.a:(o.amz?'not-needed':'supplier'),k:(o.ans&&o.ans.k)||0,eta:(o.ans&&o.ans.eta)||''}));
    const head=P.squared
      ?`Jack checked ${fmt(P.answered)} of the ${fmt(nA)} Amazon orders of this product on the accounts — that squared it, the rest weren’t needed — delivered ${fmt(P.D)}, ${fmt(P.B)} booked in.`
      :`Jack checked all ${fmt(nA)} Amazon order${nA===1?'':'s'} of this product on the accounts${n>nA?` (${fmt(n-nA)} supplier order${n-nA===1?'':'s'} counted as booked in)`:''} — delivered ${fmt(P.D)}, ${fmt(P.B)} booked in.`;
    /* b667: the SKU each source's units were booked under — what the wrong-SKU close fills in */
    const sku1=o=>{const s=o.rows.filter(y=>(parseInt(y.rcvd)||0)>0&&!SS.has(y)).map(y=>y.sku).filter(Boolean);return s[0]||'';};
    const extraTxt=P.extra>0?` Also: ${fmt(P.extra)} more booked in than delivered on ${P.orders.filter(o=>o.over>0).map(L).join(', ')} — the Purchase Sheet is wrong there.`:'';
    const tickPrev=P.allDel?(ASIN_CHECKS[A]||null):undefined;
    for(const x of P.rows){const r=x.r,id=r.uuid||r.id;
      const undo=JSON.parse(JSON.stringify(r.resolution||{}));
      /* b684: a failed save leaves the row as the DATABASE holds it — on a clash between two laptops that is the other
         laptop's newer copy, so this press's copy from before it was pressed must never go back on top (it would ride
         out with the next save). _mustSave has already done it; a false from jackAnswered is put back here. */
      const back=e=>_pcSavedCopy(r,e);
      const srcs=x.srcs.map(s=>({key:s.o.key,oid:s.o.oid,sku:sku1(s.o),n:s.n,inner:!!s.inner,notYet:!!s.o.notYet,eta:s.o.eta||''}));
      const toBecki=x.route==='missing'&&_ocOrigin(r)==='jack';   /* b667: nobody has searched yet */
      const _eta=x.route!=='park'?'':x.coming?String(x.o.eta||''):(x.srcs.filter(s=>!s.inner&&s.o.notYet).map(s=>s.o.eta).filter(Boolean).sort().pop()||'');
      r.resolution=Object.assign({},r.resolution,{
        amzDelivered:Object.assign({},r.resolution.amzDelivered,{done:{by:who,at:now,how:'orders-checked'}}),
        ordChk:Object.assign({},r.resolution.ordChk,{done:{by:who,at:now,n,nA,D:P.D,B:P.B,route:x.route,cx:x.cx,moved:x.moved,miss:x.miss,srcs,answers,undo,jobs:[],tickPrev,
          toBecki,owed0:x.owed,squared:!!P.squared,eta:_eta,prevEd:x.route==='park'?(r.expectedDelivery||''):undefined}})});
      if(x.route==='missing'){
        const ch=r.resolution.chase?Object.assign({},r.resolution.chase):{path:'never-arrived',step:'',due:'',log:[]};
        ch.log=(ch.log||[]).concat([{at:now,by:who,what:toBecki?`Checked every order of this product — delivered ${P.D}, ${P.B} booked in: ${x.miss} really missing. To Sarah${x.moved?' to move what was booked under another order':''}, then to Becki to check the shelves for ${x.miss}.`
          :`Checked every order of this product — delivered ${P.D}, ${P.B} booked in: ${x.miss} really missing. Raise it with Amazon.`}]);
        if(toBecki){
          /* b674 (Jack, 10 Nov: "go to Sarah first to do her changes and then send to Becki"): with Sarah, his finding and
             the number; she ticks off any move, then Send to Becki (ocSarahToBecki) puts it on the shelf check for exactly
             this many. Off Becki's list until then. */
          const res=Object.assign({},r.resolution);
          if(res.amzDelivered)res.amzDeliveredPrev=(res.amzDeliveredPrev||[]).concat([res.amzDelivered]);
          delete res.amzDelivered;delete res.bookedAs;delete res.restGone;delete res.dupOf;delete res.jackNote;
          Object.assign(res,{state:'rejected',kind:'check',what:'jack-check',ask:res.ask||'',rejectedBy:who,at:now,meant:'delivered',chase:ch,
            rejectNote:`${head} ${fmt(x.miss)} really missing — not booked in under any order.${x.moved?` First: ${srcTxt(x)} — the job to move ${x.moved===1?'it':'them'} across is on that order.`:''}${x.cx?` ${fmt(x.cx)} ${x.cx===1?'was':'were'} cancelled by Amazon.`:''} Then send it to Becki to check the shelves for ${fmt(x.miss)}.${extraTxt}`,
            ocBecki:{at:now,by:who,need:x.miss,moved:x.moved}});
          r.resolution=res;r.delivered='Yes';
          r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+`${who} ${dd}: checked every order — ${fmt(x.miss)} really missing. Sarah: ${x.moved?'do the move first, then ':''}send it to Becki to check the shelves for ${fmt(x.miss)}`;
        }else
        r.resolution=Object.assign({},r.resolution,{state:'asked',kind:'check',what:'amz-missing',
          ask:`${head} ${fmt(x.miss)} really missing — not in the warehouse.${x.moved?` ${srcTxt(x)} — Sarah has the job to move ${x.moved===1?'it':'them'} across.`:''}${x.cx?` ${fmt(x.cx)} ${x.cx===1?'was':'were'} cancelled by Amazon — ${x.cx===1?'it closes':'they close'} with the claim.`:''} Raise ${fmt(x.miss)} with Amazon.`,
          note:'',by:who,at:now,chase:ch,ocClaim:{at:now,miss:x.miss,moved:x.moved,cx:x.cx,owed0:x.owed}});
        if(!toBecki)r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+`${who} ${dd}: checked every order — delivered, not in the warehouse. Jack raises it with Amazon`;
        r.vaNoteBy=who;r.vaNoteAt=now;r._dirty=true;
        try{await _mustSave(r);}catch(e){await back(e);failed=true;break;}
        /* the move, on the row it was booked against — one job per source, and only those jobs are this Send's */
        if(x.srcs.length&&typeof addVaActions==='function'){const made=[];
          for(const s of x.srcs){const sr=s.o.rows.filter(y=>!SS.has(y)).sort((a,b)=>(parseInt(b.rcvd)||0)-(parseInt(a.rcvd)||0))[0]||s.o.rows[0];if(!sr)continue;
            const task=`Move ${fmt(s.n)} booked-in unit${s.n===1?'':'s'} across to ${r.sku||'the stuck line'} (order ${r.oid||''}): ${s.inner?`booked under the other line of the same order${skus(s.o)}`:`booked against order ${L(s.o)}${skus(s.o)}, ${why(s.o)}`}.${!s.inner&&s.o.amz&&s.o.cx>=s.o.want?` Note ${s.o.oid||'it'} as cancelled on the Purchase Sheet.`:''}`;
            try{await addVaActions(sr,[task],`Jack’s order check ${dd}: ${fmt(x.miss)} of order ${r.oid||''} really missing — ${toBecki?`Becki is checking the shelves for ${x.miss===1?'it':'them'}`:`Jack is raising ${x.miss===1?'it':'them'} with Amazon`}.`);}catch(e){}
            VA_ACTIONS.filter(a=>!a.done&&a.rid===(sr.uuid||sr.id)&&a.task===task).forEach(a=>{if(!made.includes(a.id))made.push(a.id);});}
          if(made.length){r.resolution.ordChk.done.jobs=made;r._dirty=true;try{await _mustSave(r);}catch(e){}}}
        tally[toBecki?'becki':'missing']++;continue;
      }
      /* b668: the sheet quantity was fixed and nothing is owed — Sarah closes it, no claim, no shelf check */
      if(x.route==='none'){
        r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+`${who} ${dd}: checked every order — the sheet quantity was wrong and is fixed; nothing missing`;
        r.vaNoteBy=who;r.vaNoteAt=now;
        const okN=await jackAnswered(id,`${head} Nothing is missing on this one: the sheet quantity was wrong and has been corrected. Close it.${extraTxt}`,{meant:'qty-fixed'});
        if(okN===false){await back(null);failed=true;break;}
        tally.none=(tally.none||0)+1;continue;
      }
      /* b667: the twin isn't delivered yet — this one's units came under it, so this order waits for the twin's parcel */
      if(x.route==='park'){
        const ns=x.srcs.filter(s=>!s.inner&&s.o.notYet),own=!!x.coming&&!ns.length,X=own?(r.oid||'this order'):ns.map(s=>s.o.oid||'the other order').join(', '),eta=_eta;
        const ch=r.resolution.chase?Object.assign({},r.resolution.chase):{path:'never-arrived',step:'',due:'',log:[]};
        ch.log=(ch.log||[]).concat([{at:now,by:who,what:own?`Checked every order — Amazon say ${X} is still coming, due ${eta} — parked until then; book it in when it lands`
          :`Checked every order — the one that came was booked in as ${X}. Amazon say ${X} will arrive ${eta} — parked until then; book the next one in here`}]);
        ch.step='due-date';ch.due=eta;
        r.resolution=Object.assign({},r.resolution,{state:'approved',kind:'ops',what:'in-transit',answeredBy:who,answeredAt:now,
          rejectNote:own?`Amazon say this order is still coming — due ${eta}. Parked until then; book it in when it lands.`
            :`Amazon say ${X} will arrive ${eta}. The one that came was booked in as ${X} — book the next one in here.`,chase:ch});
        r.sentToJack=null;r.expectedDelivery=eta;r.chaseSnoozeUntil='';if(r.transitAction==='Late — Needs Chasing')r.transitAction='';
        r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+(own?`${who} ${dd}: Amazon say it is still coming (due ${eta}) — parked; book it in when it lands`
          :`${who} ${dd}: the one that came was booked in as ${X}; ${X} is still coming (Amazon: ${eta}) — book the next one in here`);
        r.vaNoteBy=who;r.vaNoteAt=now;r._dirty=true;
        try{await _mustSave(r);}catch(e){await back(e);failed=true;break;}
        tally.park++;continue;
      }
      const _ba=x.route==='sarah'&&!x.cx&&srcs.length&&srcs.every(s=>s.sku);   /* b667: one tick for Sarah — booked in as X */
      r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+`${who} ${dd}: checked every order — ${x.route==='cancelled'?'this one was cancelled':'it was booked against another order'}. No need to check the shelves`;
      r.vaNoteBy=who;r.vaNoteAt=now;
      const ok=x.route==='cancelled'
        ?await jackAnswered(id,`${head} This order was cancelled — ${_moneySaid(money)}. Note the sheet and close it.${extraTxt}`,
          {meant:'cancelled',restGone:{why:'cancelled',ordered:parseInt(r.rcvd)||0,owed:x.cx,money:money||undefined,at:now}})
        :_ba?await jackAnswered(id,`${head} Nothing is missing on this one: ${srcTxt(x)} — ${x.moved===1?'that unit is':'those are'} this order’s. Close it with one tick: booked in as ${srcs.map(s=>s.oid||s.sku).join(', ')}.${extraTxt}`,
          {meant:'booked-as',bookedAs:{at:now,by:who,srcs}})
        :await jackAnswered(id,`${head} Nothing is missing on this one: ${srcTxt(x)} — ${x.moved===1?'that unit is':'those are'} this order’s. Record ${x.moved===1?'it':'them'} as this order’s (sent under that SKU if already gone) and note any cancelled order on the Purchase Sheet.${x.cx?` ${fmt(x.cx)} of this order ${x.cx===1?'was':'were'} cancelled too.`:''}${extraTxt}`,
          {fromNote:true,meant:'note'});
      if(ok===false){await back(null);failed=true;break;}
      tally[x.route]++;
    }
    /* every Amazon order delivered: his green tick, exactly as the one-press button gives it */
    if(!failed&&P.allDel){const stamp={at:now,by:who,orders:P.orders.filter(o=>o.amz).map(o=>({oid:o.oid,key:o.key,acct:o.acct,units:o.want,od:o.od}))};
      try{await _saveAsinChecks(A,stamp);}catch(e){}}
    try{logAudit('Order check answered',`${A} — ${nA} Amazon order${nA===1?'':'s'}: delivered ${P.D}, booked in ${P.B} · `+
      [tally.cancelled?tally.cancelled+' cancelled':'',tally.sarah?tally.sarah+' booked against another order':'',tally.missing?tally.missing+' to raise with Amazon':'',tally.becki?tally.becki+' to Becki’s shelves':'',tally.park?tally.park+' parked on Amazon’s date':''].filter(Boolean).join(', ')+(failed?' — stopped: a save failed':''));}catch(e){}
  }finally{_ocBusy.delete(A);if(typeof _jkHoldOff==='function')_jkHoldOff();}
  if(failed)toast('Stopped — a save didn’t go through, so the rest are still on the card. Check the connection and press Send again.','er');
  else toast(['✓ Checked',tally.cancelled?`${tally.cancelled} cancelled → Sarah`:'',tally.sarah?`${tally.sarah} booked against another order → Sarah`:'',tally.missing?`${tally.missing} to raise with Amazon → your list`:'',tally.becki?`${tally.becki} really missing → Becki checks the shelves`:'',tally.park?`${tally.park} waiting for Amazon’s date`:''].filter(Boolean).join(' · '),'ok');
  renderJack();try{renderAdmin();renderPrep();}catch(e){}
}
/* ── Jack, 28 Oct — the C920: one Amazon order of 2 was typed onto the Purchase Sheet twice (VAS_02 + VAS1_02).
   The copy never arrives, so it walked the whole late chain — Sarah, Jack's account check, Becki's shelves —
   and nearly became a refund claim for units that never existed. The pattern: another line with the SAME
   order number and the SAME product arrived in full, and nothing of this one has. It is only a suspicion — an
   order of 4 whose second parcel is lost looks exactly the same — so only the account settles it, and the
   question goes to Jack as "2 or 4?". His "it was 4" (notDup) puts the suspicion away for good. */
function _dupLineOf(r){
  if(!r||r.archived||!r.asin||(r.resolution&&r.resolution.notDup))return null;
  /* a placeholder ("N/A", "-", "Amazon UK") is not an order number — it would match unrelated lines */
  const oid=String(r.oid||'').trim().toUpperCase();if(!/\d{5,}/.test(oid))return null;
  if((parseInt(r.rcvd)||0)>0||!(_owedUnits(r)>0))return null;
  const A=_asinKey(r.asin),me=String(r.uuid||r.id),n=x=>parseInt(x)||0,want=x=>Math.max(0,n(x.exp)-n(x.cancelledQty));
  /* a line cancelled to nothing is not part of the question */
  const sib=rows.filter(x=>String(x.uuid||x.id)!==me&&_asinKey(x.asin)===A&&String(x.oid||'').trim().toUpperCase()===oid&&want(x)>0);
  if(!sib.length)return null;
  /* the tester, 29 Oct: an order typed THREE times (3/0, 3/0, 3/3) was never flagged — the other empty copy read
     as "a split order still short". Only a line that has PART arrived means a split order still landing. */
  const full=sib.filter(x=>n(x.rcvd)>=want(x)),empty=sib.filter(x=>n(x.rcvd)===0);
  if(!full.length||full.length+empty.length<sib.length)return null;
  /* SellerFuse shows these units going out — then they existed */
  try{const v=typeof sfLateFor==='function'?sfLateFor(r):null;if(v&&(v.state==='shipped'||v.state==='other'))return null;}catch(e){}
  const got=full.reduce((t,x)=>t+n(x.rcvd),0),mine=want(r),others=empty.reduce((t,x)=>t+want(x),0);
  return{sibs:full,got,mine,total:got+mine+others,sku:full[0].sku,copies:empty.length};
}
let _amzFilterActive=false;
function toggleAmzFilter(){_amzFilterActive=!_amzFilterActive;renderPrep();}
function renderAmzBanner(){
  const el=document.getElementById('amzDelBanner');if(!el)return;
  const _Rall=_amzDelRows(),_R=_Rall.filter(r=>!_ocAsked(r)),nJ=_Rall.length-_R.length,n=_R.length,nL=_R.filter(r=>r.resolution.amzDelivered.kind==='leftover').length,nA=n-nL;
  if(!n){if(_amzFilterActive){_amzFilterActive=false;}el.innerHTML='';return;}
  el.innerHTML=`<div class="nbBanner" style="border-color:rgba(245,158,11,.5);">
    <div class="nbTop">
      <span class="nbDot" style="color:var(--accent);">&#9679;</span>
      <b>${[nA?`${nA} order${nA===1?'':'s'} Amazon say ${nA===1?'was':'were'} delivered but ${nA===1?'is':'are'}n\u2019t fully booked in`:'',
           nL?`${nL} row${nL===1?'':'s'} booked in but never sent`:''].filter(Boolean).join(' · ')}</b>${nJ?`<span class="nbSub" style="color:var(--accent);">${fmt(nJ)} more with Jack &mdash; he is checking every order</span>`:''}
      <span class="nbSub">Check the shelves. Not there? Press the red <b style="color:#f87171;">Not here</b> on its row</span>
      <button class="nbGo" style="background:rgba(245,158,11,.16);border-color:rgba(245,158,11,.5);color:var(--accent);" onclick="toggleAmzFilter()">${_amzFilterActive?'Show everything':'Show just those'}</button>
    </div></div>`;
}
/* Jack, 9 Sep: "we don't need a Found it button. If Becki finds the stock she
   just sends it out on the next shipment — once everything balances the issue
   resolves anyway." So finding it is not a thing to press: book it in as
   normal and the flag clears itself. Only Not here needs an answer. */
/* Jack, 8 Sep: "Sarah flags it → goes to me → I check whether Amazon says it
   has arrived." One press, no popup — the question is always the same one. */
/* b630: the change itself — shared with "Send these N to Jack" (amzAskJackAll). Returns the stamp it wrote. */
function _amzAskApply(r,note){
  const now=new Date().toISOString();
  /* from the close-off (Jack, 29 Oct): what she wanted to close it as and what she found ride with the question */
  note=String(note||'').trim();
  const riding=(typeof _caseOf==='function')?_caseOf(r):null;
  if(riding)riding.log=(riding.log||[]).concat([{at:now,by:_who(),what:'Sent to Jack — has Amazon delivered it?'+(note?' — '+note.slice(0,200):'')}]);
  r.resolution=Object.assign({},r.resolution||{},{state:'asked',kind:'check',what:'jack-check',
    ask:'Has Amazon delivered it?',note,by:_who(),at:now,chase:riding||undefined});
  r._dirty=true;
  return now;
}
async function amzAskJack(rid,note){
  const r=_rowById(rid);if(!r)return;
  _amzAskApply(r,note);
  try{await _mustSave(r);}catch(e){toast('Didn\u2019t save — nothing was recorded','er');return;}
  /* what SellerFuse found rides in the record too — his card shows it live (sfJackHtml) */
  let _sf='';try{_sf=typeof sfJackText==='function'?sfJackText(r):'';}catch(e){}
  logAudit('Sent to Jack — Amazon delivery check',`${r.sku||r.asin||''}${_sf?' — '+_sf:''}`);
  toast('Sent to Jack — he checks the Amazon account and answers','ok');
  renderAdmin();try{renderJack();renderPrep();}catch(e){}
}
/* Jack, 8 Sep: "send to Becki to check if we have it — button there." His
   answer is a finding; SHE starts the shelf check. */
/* Jack, 8 Sep: "if Amazon says it hasn't arrived that needs to stay with me —
   Sarah can't deal with Amazon refunds anyway. She should still be able to see
   the status, but she doesn't have an action." So it never goes back to her
   list: it stays his, and her row shows his status line, read-only. */
async function amzClaimMine(rid){
  const r=_rowById(rid);if(!r)return;
  const now=new Date().toISOString(),owe=_owedUnits(r);
  const d=new Date(),dd=_ddUK(d);
  const ch=(r.resolution&&r.resolution.chase)||{path:'never-arrived',step:'',due:'',log:[]};
  ch.log=(ch.log||[]).concat([{at:now,by:_who(),what:'Amazon say it was never delivered — following it up with Amazon for a refund'}]);
  r.delivered='No';
  r.resolution=Object.assign({},r.resolution||{},{state:'asked',kind:'check',what:'amz-claim',
    ask:`${_who()} confirmed it hasn\u2019t arrived — following up with Amazon for a refund${owe?` (${owe} unit${owe===1?'':'s'})`:''}`,
    note:'',by:_who(),at:now,chase:ch});
  r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+`${_who()} ${dd}: Amazon say it was never delivered — not coming, I am claiming it with Amazon`;
  r.vaNoteBy=_who();r.vaNoteAt=now;
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn\u2019t save — nothing was recorded','er');return;}
  logAudit('Amazon never delivered — with Jack',`${r.sku||r.asin||''} — ${owe} unit(s)`);
  toast('Yours until it is sorted — Sarah can see the status but has nothing to do','ok');
  renderJack();try{renderAdmin();renderPrep();}catch(e){}
}
async function amzToBecki(rid){
  const r=_rowById(rid);if(!r)return;
  const now=new Date().toISOString(),d=new Date(),dd=_ddUK(d);
  const who=(r.resolution&&r.resolution.rejectedBy)||'Jack';
  const lf=_leftUnits(r);   /* everything booked in, some never sent — the shelf check is for those */
  r.resolution=Object.assign({},r.resolution||{},{amzDelivered:lf>0?{by:_who(),at:now,sentBy:_who(),kind:'leftover',left:lf}:{by:who,at:now,sentBy:_who()}});
  r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+(lf>0
    ?`${_who()} ${dd}: ${fmt(lf)} booked in but never sent — please check the shelves`
    :`${_who()} ${dd}: ${who} says Amazon show this delivered — please check the shelves`);
  r.vaNoteBy=_who();r.vaNoteAt=now;
  const ch=(r.resolution.chase)||null;
  if(ch)ch.log=(ch.log||[]).concat([{at:now,by:_who(),what:lf>0?`Sent to Becki — ${fmt(lf)} booked in but never sent, check the shelves`:'Sent to Becki — Amazon say delivered, check the shelves'}]);
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn\u2019t save — nothing was recorded','er');return;}
  logAudit('Sent to the warehouse to check',`${r.sku||r.asin||''} — Amazon say delivered`);
  toast('Sent to Becki — it is flagged on the Prep Sheet for her to check the shelves','ok');
  renderAdmin();try{renderPrep();}catch(e){}
}
/* Jack, 9 Sep: "this was a mistake on the SKU — why has it gone back to
   Becki?" Sarah had pressed Send to Becki where the answer was Yes, wrong SKU —
   and the grey row had no way back, so Becki's only moves were Found it (books
   in units that never arrived) or Not here (a refund claim on Jack). Undo puts
   the row back exactly where it was: Jack's answer still on it, her two
   buttons back. The send stays in the history. */
async function amzUndoBecki(rid){
  const r=_rowById(rid);if(!r||!r.resolution||!r.resolution.amzDelivered)return;
  const now=new Date().toISOString(),d=new Date(),dd=_ddUK(d);
  const was=r.resolution.amzDelivered;
  const res=Object.assign({},r.resolution);delete res.amzDelivered;
  res.amzDeliveredUndone=(res.amzDeliveredUndone||[]).concat([Object.assign({},was,{undoneBy:_who(),undoneAt:now})]);
  r.resolution=res;
  r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+`${_who()} ${dd}: sent to Becki by mistake — back with Sarah, no need to check the shelves`;
  r.vaNoteBy=_who();r.vaNoteAt=now;
  const ch=r.resolution.chase||null;
  if(ch)ch.log=(ch.log||[]).concat([{at:now,by:_who(),what:'Pulled back from Becki — sent by mistake'}]);
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn\u2019t save — nothing was recorded','er');return;}
  logAudit('Pulled back from the warehouse',`${r.sku||r.asin||''} — Send to Becki undone`);
  toast('Back with Sarah — the flag is off the Prep Sheet, her buttons are back','ok');
  renderAdmin();try{renderPrep();}catch(e){}
}
/* An Amazon order that is genuinely missing is his to raise — she never claims
   against Amazon herself. */
/* Jack, 9 Sep, on the Tefal: "needs to go back to me as that was wrong SKU and
   wrong amount on the purchase sheet." Becki was checking shelves for 2 units
   that were never ordered. Undo hands the row back to Sarah; this takes it
   straight to him, because he is the one who knows the sheet is wrong and he
   has the answer buttons for it. Becki's flag clears either way. */
async function amzBackToJack(rid){
  const r=_rowById(rid);if(!r||!r.resolution||!r.resolution.amzDelivered)return;
  const now=new Date().toISOString(),d=new Date(),dd=_ddUK(d);
  const was=r.resolution.amzDelivered;
  const res=Object.assign({},r.resolution);delete res.amzDelivered;
  res.amzDeliveredUndone=(res.amzDeliveredUndone||[]).concat([Object.assign({},was,{undoneBy:_who(),undoneAt:now,why:'pulled back to Jack'})]);
  const ch=res.chase||{path:'never-arrived',step:'',due:'',log:[]};
  ch.log=(ch.log||[]).concat([{at:now,by:_who(),what:'Pulled back off the warehouse — Jack is answering it'}]);
  r.resolution=Object.assign({},res,{state:'asked',kind:'check',what:'jack-check',
    ask:'Pulled back off the warehouse — Jack to answer',note:'',by:_who(),at:now,chase:ch});
  r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+`${_who()} ${dd}: taken off the warehouse check — Jack is answering this one`;
  r.vaNoteBy=_who();r.vaNoteAt=now;
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn\u2019t save — nothing was recorded','er');return;}
  logAudit('Pulled back from the warehouse to Jack',`${r.sku||r.asin||''} — by ${_who()}`);
  toast('On Jack\u2019s Admin — off Becki\u2019s shelves list','ok');
  renderAdmin();try{renderJack();renderPrep();}catch(e){}
}
async function amzRaiseToJack(rid){
  const r=_rowById(rid);if(!r)return;
  const now=new Date().toISOString();
  const owe=_owedUnits(r);
  const ch=(r.resolution&&r.resolution.chase)||{path:'never-arrived',step:'',due:'',log:[]};
  ch.log=(ch.log||[]).concat([{at:now,by:_who(),what:'Amazon say delivered and it is not here — to Jack to raise with Amazon'}]);
  r.resolution=Object.assign({},r.resolution||{},{state:'asked',kind:'check',what:'amz-missing',
    ask:`Amazon say delivered — ${owe} unit${owe===1?'':'s'} not in the warehouse. Raise it with Amazon.`,
    note:'',by:_who(),at:now,chase:ch});
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn\u2019t save — nothing was recorded','er');return;}
  logAudit('Amazon missing — to Jack',`${r.sku||r.asin||''} — ${owe} units`);
  toast('Sent to Jack — he raises it with Amazon','ok');
  renderAdmin();try{renderJack();renderPrep();}catch(e){}
}
async function amzNotHere(rid){
  const r=_rowById(rid);if(!r||!r.resolution||!r.resolution.amzDelivered)return;
  const now=new Date().toISOString(),d=new Date(),dd=_ddUK(d);
  /* a leftover that is not on the shelf was never really here — booked in drops to
     what actually went, and the row becomes an ordinary shortage: on an Amazon order
     Jack raises it, on a supplier order it is Sarah's (22 Oct 2026) */
  if(r.resolution.amzDelivered.kind==='leftover'){
    const lf=_leftUnits(r),was=parseInt(r.rcvd)||0;
    r.resolution.amzDelivered.done={by:_who(),at:now,how:'not-here'};
    if(lf>0){r.rcvd=Math.max(0,was-lf);r.rcvdFix={from:was,to:r.rcvd,by:_who(),at:now,why:'not on the shelf'};}
    try{_statusFollowsStock(r);}catch(e){}
    r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+`${_who()} ${dd}: checked the shelves — the ${fmt(lf)} are not here (booked in corrected ${was} → ${r.rcvd})`;
    r.vaNoteBy=_who();r.vaNoteAt=now;
    const ch=r.resolution.chase||{path:'never-arrived',step:'',due:'',log:[]};
    const amz=(typeof _amazonRow==='function')&&_amazonRow(r);
    ch.log=(ch.log||[]).concat([{at:now,by:_who(),what:`Checked the shelves — the ${fmt(lf)} are not here. Booked in corrected ${was} → ${r.rcvd}`+(amz?' — to Jack to raise with Amazon':' — back to Sarah')}]);
    r.resolution=amz
      ?Object.assign({},r.resolution,{state:'asked',kind:'check',what:'amz-missing',
         ask:`Becki checked the shelves — the ${fmt(lf)} are not here. Booked in corrected ${was} → ${r.rcvd}. Raise it with Amazon.`,note:'',by:_who(),at:now,chase:ch})
      :Object.assign({},r.resolution,{chase:ch});
    r._dirty=true;
    try{await _mustSave(r);}catch(e){toast('Didn\u2019t save — nothing was recorded','er');return;}
    logAudit('Not on the shelf — count corrected',`${r.sku||r.asin||''} — booked in ${was} → ${r.rcvd}, ${amz?'to Jack':'back to Sarah'}`);
    toast(amz?`Count corrected to ${r.rcvd} — to Jack to raise with Amazon`:`Count corrected to ${r.rcvd} — back to Sarah`,'ok');
    renderPrep();try{renderAdmin();renderJack();}catch(e){}
    return;
  }
  r.resolution.amzDelivered.done={by:_who(),at:now,how:'not-here'};
  r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+`${_who()} ${dd}: checked the shelves — not here`;
  r.vaNoteBy=_who();r.vaNoteAt=now;
  /* Jack, 8 Sep: "if it's Amazon it needs to come back to me to raise a refund /
     speak to Amazon." Straight to his page, not Sarah's. */
  const ch=r.resolution.chase||{path:'never-arrived',step:'',due:'',log:[]};
  ch.log=(ch.log||[]).concat([{at:now,by:_who(),what:'Checked the shelves — not here. Amazon say delivered — to Jack to raise it'}]);
  r.resolution=Object.assign({},r.resolution,{state:'asked',kind:'check',what:'amz-missing',
    ask:'Amazon say delivered — Becki checked the shelves, not here. Raise it with Amazon.',note:'',by:_who(),at:now,chase:ch});
  /* b667: after Jack's own order check — the claim is what it found really missing, and the card carries the evidence */
  {const _d=((r.resolution.ordChk||{}).done)||null;
    if(_d&&r.resolution.amzDelivered&&r.resolution.amzDelivered.how==='order-check'){
      r.resolution.ocClaim={at:now,miss:_d.miss,moved:_d.moved,cx:_d.cx,owed0:_d.owed0!=null?_d.owed0:_owedUnits(r)};
      r.resolution.ask=`Jack checked every order of this product (${_ddUK(new Date(_d.at))}) — delivered ${_d.D}, ${_d.B} booked in; Becki checked the shelves — not here. Raise ${fmt(_d.miss)} with Amazon.`;}}
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn\u2019t save — nothing was recorded','er');return;}
  logAudit('Amazon says delivered — not in warehouse',`${r.sku||r.asin||''} — to Jack`);
  toast('Sent to Jack — Amazon say delivered, you say not here. He raises it with Amazon.','ok');
  renderPrep();try{renderAdmin();renderJack();}catch(e){}
}
/* b667: the evidence on his claim card, and the message he copies into Amazon's claim */
function _ocClaimFacts(r){
  const q=(r&&r.resolution)||{},d=(q.ordChk||{}).done,ad=q.amzDelivered||{},L=[];if(!d)return '';
  L.push(`<b>Every order of it checked</b> ${esc(_ddUK(new Date(d.at)))}: ${fmt(d.n)} order${d.n===1?'':'s'}, Amazon delivered ${fmt(d.D)}, ${fmt(d.B)} booked in — every other order adds up.`);
  try{const v=typeof sfLateFor==='function'?sfLateFor(r):null;if(v&&v.state==='clear')L.push('<b>SellerFuse:</b> not on any shipment, nothing extra under its other SKUs.');}catch(e){}
  if(ad.done&&ad.done.how==='not-here')L.push(`<b>Becki checked the shelves</b> ${esc(_ddUK(new Date(ad.done.at)))}: not here.`);
  return `<div class="ocFacts">${L.map(x=>`<div>${x}</div>`).join('')}</div>`;
}
function _ocClaimMsg(r){
  const q=(r&&r.resolution)||{},d=(q.ordChk||{}).done||{},n=(typeof _amzClaimUnits==='function'?_amzClaimUnits(r):0)||_owedUnits(r);
  if(q.what==='amz-claim')return `Order ${r.oid||''}: ${n} x ${String(r.prod||'').slice(0,90)}${r.asin?` (ASIN ${r.asin})`:''} ${n===1?'was':'were'} never delivered. Please refund the ${n} unit${n===1?'':'s'}.`;   /* b668 */
  return `Order ${r.oid||''}: ${n} x ${String(r.prod||'').slice(0,90)}${r.asin?` (ASIN ${r.asin})`:''} ${n===1?'shows':'show'} as delivered, but ${n===1?'it never':'they never'} arrived. `
    +(((q.amzDelivered||{}).done||{}).how==='timed-out'?(d.n?'We have checked every other delivery of this item from the same weeks and they all arrived in full. ':'')   /* b707: Becki never answered */
      :d.n?`We have checked every other delivery of this item from the same weeks and they all arrived in full, and we have searched our warehouse. `:'We have searched our warehouse. ')
    +`Please refund the ${n} missing unit${n===1?'':'s'}.`;
}
function ocCopyClaim(rid,el){const r=_rowById(rid);if(!r)return;try{copyVal(_ocClaimMsg(r),el);}catch(e){}}
/* Jack, 9 Sep: "yes ask please." Pressing Sorted used to write the units off
   and close the row whatever had actually happened to the money — a refund
   Amazon promised and never paid vanished with it. Three answers, and only one
   of them is the end of it. */
function amzMoneyBox(rid,btn){
  const td=btn&&btn.closest('td');if(!td)return;
  const r=_rowById(rid);if(!r)return;
  const owe=_amzClaimUnits(r),val=(parseSKU(r.sku).cogs||0)*owe;   /* b661 */
  td.innerHTML=`<div class="jkAnsBox" data-jk-edit="1">
    <div class="jkAnsT">${fmt(owe)} unit${owe===1?'':'s'} &middot; ${fmtGBP2(val)} &mdash; has the money come back?</div>
    <button class="csAct good" onclick="amzMissingDone('${rid}','in')" title="The refund or reimbursement has landed. The row closes everywhere and nothing stays on your money list.">Yes &mdash; the money is back</button>
    <button class="csAct go" onclick="amzMissingDone('${rid}','raised')" title="Raised with Amazon but the money has not landed yet. The row closes for everyone else and stays on your money list until you say it has landed.">Raised &mdash; still waiting on the money</button>
    <button class="csAct warn" onclick="amzMissingDone('${rid}','refused')" title="No money coming — written off. It stays visible as a loss rather than disappearing.">No money coming &mdash; write it off</button>
    <button class="csAct plain" onclick="renderJack()">Back</button></div>`;
}
/* b661: an order check that found part of a row booked against an order Amazon cancelled — only the rest is claimed;
   the booked part is Sarah's move (a job on her list) */
function _amzClaimParts(r){
  const o=_owedUnits(r),q=(r&&r.resolution)||{},c=q.ocClaim;
  /* b662: only while the order check's figure is still the question — a later Not here starts afresh */
  if(!(q.what==='amz-missing'&&c&&c.at&&c.at===q.at))return{claim:o,pending:0,cx:0,owe:o};
  const n=x=>Math.max(0,parseInt(x)||0),movedDone=Math.max(0,n(c.owed0)-o),pending=Math.max(0,n(c.moved)-movedDone);
  const claim=Math.min(o,n(c.miss)),cx=Math.min(n(c.cx),Math.max(0,o-claim-pending));
  return{claim,pending,cx,owe:o};
}
function _amzClaimUnits(r){return _amzClaimParts(r).claim;}
async function amzMissingDone(rid,money){
  const r=_rowById(rid);if(!r||!r.resolution)return;
  const now=new Date().toISOString();
  const _snB=_snapTake(r,_SNAP_COUNT.concat(_SNAP_LABEL)),_snP=_snapPrevRes(r);   /* b713: so Undo puts the units back too */
  const _cp=_amzClaimParts(r),owe=_cp.claim,_cpx=_cp.cx;   /* b661/b662: the claim, plus what Amazon cancelled */
  const ch=r.resolution.chase||{path:'never-arrived',step:'',due:'',log:[]};
  ch.log=(ch.log||[]).concat([{at:now,by:_who(),what:`Sorted with Amazon — refund or reimbursement raised${owe?` · ${owe} unit${owe===1?'':'s'} written off`:''}`}]);
  if(_cpx)ch.log=ch.log.concat([{at:now,by:_who(),what:`${_cpx} cancelled by Amazon (Jack’s order check) — closed with it`}]);
  money=money||'in';
  ch.log=(ch.log||[]).concat([{at:now,by:_who(),what:money==='in'?'Refund received':money==='refused'?'No refund coming — written off':'Refund raised with Amazon — waiting on the money'}]);
  r.resolution=Object.assign({},r.resolution,{state:'approved',kind:'ops',
    what:money==='refused'?'no-refund':'refund-done',approvedBy:_who(),approvedAt:now,
    refundRaised:{by:_who(),at:now},refundUnits:owe,
    moneyIn:money==='in'?{by:_who(),at:now}:undefined,
    moneyOff:money==='refused'?{by:_who(),at:now,why:'Amazon would not refund'}:undefined,
    chase:ch});
  /* Jack, 8 Sep: a processed refund is closed and done. The units are not
     coming, so they stop being owed — otherwise the row resurfaces forever. */
  if(owe+_cpx>0)r.cancelledQty=(parseInt(r.cancelledQty)||0)+owe+_cpx;
  try{_statusFollowsStock(r);if(/^Late/.test(String(r.transitAction||'')))r.transitAction='';}catch(e){}
  r.resolution.closeSnap={v:1,at:now,by:_who(),before:_snB,after:_snapTake(r,_SNAP_COUNT),prev:_snP};
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn\u2019t save — nothing was recorded','er');return;}
  logAudit('Amazon missing sorted',`${r.sku||r.asin||''} — ${money==='in'?'money received':money==='refused'?'written off, no refund':'refund raised, waiting on the money'} — ${_who()}`);
  toast(money==='in'?'Done — money received, closed everywhere':money==='refused'?'Written off — no money coming':'Closed for everyone else — it stays on your money list until the money lands','ok');
  renderJack();try{renderAdmin();renderPrep();}catch(e){}
}
/* 23 Oct 2026 (Jack: "amber until it needs chasing, then red"): a part delivery is normal
   waiting until Sarah's chase starts — 2 working days after it was counted in, or the late clock */
function _diffChase(r){return !!((typeof _partOverdue==='function'&&_partOverdue(r))||(typeof _prepRowLate==='function'&&_prepRowLate(r)));}
function _owedUnits(r){return Math.max(0,(parseInt(r&&r.exp)||0)-(parseInt(r&&r.rcvd)||0)-(parseInt(r&&r.cancelledQty)||0));}
/* Jack, 10 Sep: "if no more are coming as they have been refunded, why is it
   still down as in transit?" The order quantity stays as the record (it is
   what the Purchase Sheet says); what the row SHOWS is what is still expected
   after every decision — 10 ordered with 2 refunded expects 8. */
function _effExp(r){return Math.max(0,(parseInt(r&&r.exp)||0)-(parseInt(r&&r.cancelledQty)||0));}
/* Status follows the stock the moment nothing is owed. Everything shipped —
   Sent to Amazon. Units on the shelf still to send — In Warehouse. A row
   nothing ever landed on is a phantom and files. Never touches a row that
   still owes units, and never moves a row backwards. */
function _statusFollowsStock(r){
  if(!r||_owedUnits(r)>0)return '';
  const got=parseInt(r.rcvd)||0,ship=parseInt(r.ship)||0;
  const left=(typeof remainingToShip==='function')?remainingToShip(r):0;
  if(got===0&&ship===0){if(!r.archived){r.archived=true;return 'archived — nothing ever landed on this row';}return '';}
  if(ship>0&&left===0&&r.status!=='Sent to Amazon'){r.status='Sent to Amazon';r.sent='Yes';if(!r.sentDate)r.sentDate=((r.shipSegments||[]).slice(-1)[0]||{}).date||new Date().toISOString().slice(0,10);return 'everything shipped — Sent to Amazon';}
  if(got>0&&left>0&&['In-Transit','Issue',''].includes(r.status||'')){r.status='In Warehouse';return `${fmt(left)} on the shelf to send — In Warehouse`;}
  return '';
}
/* Jack, 9 Sep: "whose sheet is Samsung on?" Nobody's. Closing a row never
   touched its units or status, so a wrong-SKU close left 2 units "still out"
   on an In-Transit row that every list then ignored because it was approved.
   Six rows sat like that, £2,400 of phantom in-transit stock. A close that
   says nothing more is coming now SETTLES the row:
     arrived and correct  → traces nothing: anything still out goes to Becki's
                            shelf check (9 Sep, below) — never booked in
     wrong SKU            → the outstanding units are accounted for on the
                            other SKU's row (recorded as wentAsQty, counted
                            like cancelled so nothing is owed); a row that
                            never received or shipped anything is a phantom
                            and archives
     cancelled            → outstanding units cancelled
   Then, with nothing owed: the stale 'Late' label clears, and a row that has
   shipped everything it holds becomes Sent to Amazon. Returns what it did. */
function _settleClosedUnits(r,what){
  if(!r)return{changed:false,note:''};
  if(r.resolution&&r.resolution.amzDelivered&&!r.resolution.amzDelivered.done)return{changed:false,note:''};
  const before={rcvd:parseInt(r.rcvd)||0,cx:parseInt(r.cancelledQty)||0,status:r.status,archived:!!r.archived,ta:r.transitAction||''};
  const exp=parseInt(r.exp)||0;let got=before.rcvd,cx=before.cx;
  let owed=Math.max(0,exp-got-cx),notes=[];
  /* Jack, 9 Sep: "if Sarah says NO, it hasn't gone out on the wrong SKU, then
     the unit is still missing/unaccounted for — therefore it needs to go to
     Becki to physically check the warehouse." Wrong SKU is the only close that
     TRACES the units. 'Arrived and correct' with units still out traces
     nothing: the order came, the count does not match, so they are unaccounted
     for and that is a shelf question, not a paperwork one. Never booked in on
     the strength of the outcome alone. */
  if(what==='arrived-ok'&&owed>0){return{changed:false,toBecki:true,note:`${fmt(owed)} unaccounted for — the order arrived but the count does not match, so it goes to Becki to check the shelves`};}
  else if((what==='wrong-sku'||what==='cancel-wrong-sku')&&owed>0){
    r.cancelledQty=cx+owed;
    if(r.resolution)r.resolution.wentAsQty=(parseInt(r.resolution.wentAsQty)||0)+owed;
    notes.push(`${fmt(owed)} accounted for on the other SKU${r.resolution&&r.resolution.wentAs?' ('+r.resolution.wentAs+')':''}`);owed=0;}
  else if((what==='cancelled'||what==='duplicate')&&owed>0){r.cancelledQty=cx+owed;notes.push(`${fmt(owed)} cancelled`);owed=0;}
  /* Jack, 21 Sep: "can we just raise an issue and Sarah closes it off that
     way?" Yes — but the close only ever settled units that never ARRIVED. On
     the Cadbury all 70 arrived and 47 never SHIPPED: they went out under
     another SKU, so they are not on this row's shelf to send either. Recorded
     inside the resolution (no new column) and subtracted by sendableQty. */
  let away=0;
  if(what==='wrong-sku'||what==='cancel-wrong-sku'){
    const left=(typeof remainingToShip==='function')?remainingToShip(r):0;
    if(left>0&&r.resolution){
      away=left;
      r.resolution.elsewhereShipped=(parseInt(r.resolution.elsewhereShipped)||0)+left;
      notes.push(`${fmt(left)} went out under ${(r.resolution.wentAs||'the other SKU')} — off this row's shelf`);
    }
  }
  if(owed===0){
    if(/^Late/.test(String(r.transitAction||'')))r.transitAction='';
    const _m=_statusFollowsStock(r);if(_m)notes.push(_m);
  }
  const changed=away>0||before.rcvd!==(parseInt(r.rcvd)||0)||before.cx!==(parseInt(r.cancelledQty)||0)||before.status!==r.status||before.archived!==!!r.archived||before.ta!==(r.transitAction||'');
  /* what the close did to the numbers, on the row itself — so a month from now
     the row still says why 10 units stopped being owed, without the audit log */
  if(changed&&r.resolution&&notes.length)r.resolution.settled={what,note:notes.join(' · '),by:(typeof _who==='function'?_who():''),at:new Date().toISOString()};
  return{changed,note:notes.join(' · '),before};
}
/* cancelledQty is the "not coming on this row" bucket. It now holds two very
   different things: units genuinely cancelled, and units Sarah traced to
   another SKU. Every place that prints it says which. */
function _cxParts(r){
  const cx=parseInt(r&&r.cancelledQty)||0;
  const wa=Math.min(cx,parseInt(r&&r.resolution&&r.resolution.wentAsQty)||0);
  return{cx,wentAs:wa,cancelled:Math.max(0,cx-wa),sku:(r&&r.resolution&&r.resolution.wentAs)||''};
}
function _cxLabel(r,sep){
  const p=_cxParts(r);if(!p.cx)return '';
  const out=[];
  if(p.cancelled)out.push(`${fmt(p.cancelled)} cancelled`);
  if(p.wentAs)out.push(`${fmt(p.wentAs)} went out as ${p.sku||'another SKU'}`);
  return (sep||' · ')+out.join(sep||' · ');
}
/* the same hand-over Sarah's "No — send to Becki" makes, from a close that
   turned out to leave units unaccounted for */
async function _sendToBeckiShelves(r,why){
  if(!r)return false;
  const now=new Date().toISOString(),d=new Date(),dd=_ddUK(d);
  const who=(r.resolution&&(r.resolution.approvedBy||r.resolution.by))||'Sarah';
  r.resolution=Object.assign({},r.resolution||{},{amzDelivered:{by:who,at:now,sentBy:_who()}});
  r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+`${_who()} ${dd}: ${why||'unaccounted for'} — please check the shelves`;
  r.vaNoteBy=_who();r.vaNoteAt=now;
  const ch=(r.resolution.chase)||null;
  if(ch)ch.log=(ch.log||[]).concat([{at:now,by:_who(),what:'Sent to Becki — '+(why||'unaccounted for')}]);
  r._dirty=true;
  return true;
}
/* Jack, 11 Sep: "if Becki realises she sent it under the wrong SKU, she can put
   that in and send it back to Sarah — she doesn't need to validate Seller
   Central herself." The units are recorded as shipped on the other SKU's
   shipment, the row closes by the stock rule, and Sarah gets one job: confirm
   it in Seller Central. */
function wentOutUnder(rid){
  const r=_rowById(rid);if(!r)return;
  const left=(typeof remainingToShip==='function')?remainingToShip(r):Math.max(0,(parseInt(r.rcvd)||0)-(parseInt(r.ship)||0));
  if(left<=0){toast('Everything on this row has already shipped','er');return;}
  askText(`${fmt(left)} went out under another SKU?`,
    `Which SKU ${left===1?'did it':'did they'} go out under? Next it asks which shipment ${left===1?'it':'they'} rode on — then the ${fmt(left)} ${left===1?'unit is':'units are'} accounted for, this row closes, and Sarah gets the job of confirming it in Seller Central.`,
    'e.g. the old SKU','Next',sku=>{
      sku=String(sku||'').trim();if(!sku)return;
      /* Jack, 23 Oct: "went out under X" only if X really sent more than its own
         orders — or someone overrides it with a reason (js/sfcheck.js sfSkuSpare) */
      const _go=()=>{
      /* Jack, 21 Sep, Cadbury: the old SKU's only shipment went out on 14 Aug —
         two weeks BEFORE these units arrived. Guessing it would have put 47
         units on a shipment that had already gone. Suggest it only when the
         dates allow it, and always let the shipment be typed. */
      const landed=String(r.rcvdAt||'').slice(0,10)||String(r.date||'').split('/').reverse().join('-');
      const cands=[];
      rows.filter(x=>x!==r&&x.sku===sku).forEach(o=>(o.shipSegments||[]).forEach(s=>{if(s.shipId)cands.push({id:s.shipId,date:String(s.date||'')});}));
      cands.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
      const ok=cands.filter(c=>!landed||!c.date||c.date>=landed);
      const guess=ok.length?ok[0]:null;
      const listed=cands.slice(0,4).map(c=>`${c.id}${c.date?' ('+_dmy(c.date)+')':''}`).join(', ');
      askText('Which shipment did they go out on?',
        (cands.length?`Shipments recorded under ${sku}: ${listed}.`:`No shipment is recorded under ${sku}.`)
        +(guess?'' : cands.length?` None of them went out after these units landed${landed?' ('+_dmy(landed)+')':''} — type the shipment ID they actually rode on.`:' Type the shipment ID they went out on.'),
        'FBA…','Record it',id=>{
          const _cs=_cleanShipId(id);id=_cs.id;
          if(!id){toast('Type the shipment ID','er');return;}
          if(!_cs.ok){toast('That isn\u2019t an FBA shipment ID — it looks like FBA15 and 7 letters/numbers','er');return;}
          /* b670: a shipment that left before the order was placed can't have carried it */
          const _early=typeof sfShipBeforeOrder==='function'?sfShipBeforeOrder(r,id):null;
          if(_early){toast(`${id} went out on ${_dmy(_early.ship)} — before this order was placed (${_dmy(_early.order)}). It can\u2019t have carried these.`,'er');return;}
          _wentOutGo(r,sku,id,left);
        },guess?guess.id:'',guess?'Checked: that shipment went out after these units landed. Change it if they rode a different one.':'Type the shipment ID — it is recorded against this row so the numbers add up.');
      };
      const _sp=(typeof sfSkuSpare==='function')?sfSkuSpare(sku,r):null;
      if(_sp!==null&&_sp<left){
        /* b670: only Jack records it anyway */
        if(typeof canOverrideStock==='function'&&!canOverrideStock()){
          askJackAsk(r.uuid||r.id,'free',`Said these went out under ${sku}, but ${sku} only sent what its own orders had — nothing extra went out under it, so these can’t have gone out as it.`);return;}
        askText('That SKU has no spare units',
          `${sku} only sent what its own orders had${_sp?` (${fmt(_sp)} spare, ${fmt(left)} needed)`:''}. Pick another SKU, or give a reason to record it anyway — the reason goes in the history.`,
          'why it is still right…','Record anyway',why=>{
            why=String(why||'').trim();if(!why){toast('Give a reason, or pick another SKU','er');return;}
            r._wentWhy=why;_go();});
        return;
      }
      _go();
    });
}
async function _wentOutGo(r,sku,shipId,units){
  if(!r||!shipId||!(units>0))return;
  const dd=_ddUK();
  try{addSegment(r,shipId,units,r.shipType||'Standard');}catch(e){toast('Could not record the shipment: '+(e&&e.message||e),'er');return;}
  const _why=r._wentWhy?` — overridden: ${r._wentWhy}`:'';delete r._wentWhy;
  r.notes=((r.notes||'').trim()?(r.notes.trim()+'\n'):'')+`${_who()} ${dd}: ${fmt(units)} went out under ${sku} on ${shipId}${_why}`;
  r._dirty=true;
  try{await _mustSave(r);}catch(e){toast('Didn\u2019t save — nothing was recorded','er');return;}
  try{await addVaActions(r,['Confirm in Seller Central'],`${_who()} says ${fmt(units)} × ${r.prod||r.sku||''} went out under ${sku} on ${shipId} — confirm it in Seller Central, then it is accounted for`);}catch(e){}
  try{logAudit('Went out under another SKU',`${r.sku||''} — ${fmt(units)} unit${units===1?'':'s'} on ${shipId} as ${sku} — ${_who()}`);}catch(e){}
  toast(`${fmt(units)} recorded as shipped on ${shipId} as ${sku} — Sarah gets the Seller Central check`,'ok');
  try{renderPrep();renderAdmin();renderJack();}catch(e){}
}
/* which approved-and-closed rows are still owed units — the limbo list */
function _limboRows(){
  const settle=['arrived-ok','wrong-sku','cancel-wrong-sku','cancelled','duplicate'];
  /* a row already handed to Becki is being dealt with — it is not limbo */
  return rows.filter(r=>!r.archived&&r.resolution&&!(r.resolution.amzDelivered&&!r.resolution.amzDelivered.done)
    &&r.resolution.state==='approved'&&settle.includes(r.resolution.what)
    &&['In-Transit','Part Sent','In Warehouse','Delivered','Issue',''].includes(r.status||'')&&_owedUnits(r)>0);
}
function _sentOut(r){
  let segs=0;
  try{segs=segmentsSentTotal(r);}catch(e){}
  return Math.max(parseInt(r&&r.ship)||0,segs||0);
}
/* Refuse to drop the received count below what is already on a shipment. The
   shipment record lives ONLY on this row, so the honest route out is to undo
   the send — not to quietly rewrite the count under it. Returns true if the
   write was blocked. */
function _blockRcvdBelowSent(r,want){
  const out=_sentOut(r);
  if((parseInt(want)||0)>=out||out<=0)return false;
  const ids=(r.allShipIds&&r.allShipIds.length?r.allShipIds:[r.shipId]).filter(Boolean).join(', ');
  toast(`${out} already went on ${ids||'a shipment'}, so received cannot be less than ${out}. More arrived? Type the new total, or +2 to add 2. Sent the wrong amount? Undo the send (↺) first.`,'er');
  return true;
}
/* Jack, 5 Sep: "8 arrive today, 2 tomorrow — she types +2, it becomes 10."
   A leading + or − adds to what is already booked in; a plain number still
   replaces it, exactly as before. */
/* b712: more than was ordered is asked, never refused (extras do turn up). Only when the count is going UP past it */
function _askOver(r,n,yes){
  const due=_dueUnits(r),was=parseInt(r.rcvd)||0;
  if(n<=was||n<=due||due<=0)return false;
  showConfirm(`Did ${n} really arrive?`,`Only ${due} ${due===1?'was':'were'} due on ${r.sku||r.asin||'this order'}. The count is still ${was}.`,yes,{icon:'⚠',ok:`Yes, ${n} arrived`,cancel:'No, go back'});
  return true;
}
function ufRcvdTyped(id,rid,exp,el,sure){
  const raw=String(el.value||'').trim();
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));if(!r)return;
  const was=parseInt(r.rcvd)||0,hadAdd=r._rcvdAdd,hadTo=r._rcvdTo;
  if(/^[+\-\u2212]?\d{8,}$/.test(raw)){el.value=was;toast('That was a barcode, not a count. The count is still '+was+'.','er');return;}   /* b710 */
  /* b712: "8+2" was saved as 8, and letters or an emptied box as 0 */
  if(!/^[+\-−]?\d+$/.test(raw)){el.value=was;toast(raw===''?`The count is still ${was}. Type 0 if none arrived.`:`"${raw.slice(0,20)}" is not a count. Type the total, or +2 to add 2. The count is still ${was}.`,'er');return;}
  const add=/^[+\-−]/.test(raw),to=Math.max(0,(add?was:0)+parseInt(raw.replace('−','-'),10));
  if(!sure&&_askOver(r,to,()=>{el.value=raw;ufRcvdTyped(id,rid,exp,el,true);})){el.value=was;return;}
  let v;
  if(/^[+\-−]\d+$/.test(raw)){v=Math.max(0,was+parseInt(raw.replace('−','-'),10));
    r._rcvdAdd=was===((r._base&&parseInt(r._base.qty_received))||0)?v-was:(r._rcvdAdd!=null?r._rcvdAdd+(v-was):null);r._rcvdTo=v;
    try{logAudit('Received added to',`${r.sku||r.asin||''} — ${was} ${raw.replace('−','-')} = ${v} (typed on the sheet)`);}catch(e){}}
  else{v=Math.max(0,parseInt(raw,10)||0);
    r._rcvdAdd=null;
    /* 23 Oct 2026: a typed number was the one booking-in route with no record */
    if(v!==was)try{logAudit('Received typed',`${r.sku||r.asin||''} — ${was} → ${v} (typed on the sheet)`);}catch(e){}}
  el.value=v;
  uf(id,'rcvd',v);if((parseInt(r.rcvd)||0)!==v){r._rcvdAdd=hadAdd;r._rcvdTo=hadTo;}   /* refused: forget it */
  updateDiffCell(rid,v,exp);debounce('stats',renderStats);
}
/* b713: Expected took a blank as 0 (the row dropped off In Transit), and −7 and 2.7 as they were */
function ufExpTyped(id,rid,el){
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));if(!r)return;
  const raw=String(el.value||'').trim(),was=parseInt(r.exp)||0;
  if(!/^\d{1,6}$/.test(raw)||!(+raw>0)){el.value=was;toast(`Expected is still ${was}. Type a whole number, 1 or more.`,'er');return;}
  uf(id,'exp',+raw);updateDiffCell(rid,parseInt(r.rcvd)||0,+raw);debounce('stats',renderStats);
}
/* b713: emptying or changing Shipped Qty took units off a real shipment with no question. Units on a shipment come off
   with ↺, which asks first and puts everything else right with it. */
function ufShipTyped(id,el){
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));if(!r)return;
  const raw=String(el.value||'').trim(),was=parseInt(r.ship)||0,out=_sentOut(r),put=()=>{el.value=was;};
  if(raw!==''&&!/^\d{1,6}$/.test(raw)){put();toast(`Shipped is still ${was}. Type a whole number.`,'er');return;}
  const v=+raw||0;if(v===was)return;
  if(out>0&&v===0){put();undoSentToAmazon(id);return;}
  if(normaliseSegments(r).length>1){put();toast('This row is on more than one shipment. Use ↺ next to the one that is wrong.','er');return;}
  const go=()=>{const x=rows.find(y=>y.uuid===String(id)||String(y.id)===String(id));if(!x)return;uf(id,'ship',v);renderPrep();debounce('stats',renderStats);};
  if(out>0){put();showConfirm(`Change ${out} to ${v} on ${r.shipId||'this shipment'}?`,`${r.sku||r.asin||''} will say ${v} went out. The Shipments page changes with it.`,go,{icon:'✎',ok:`Yes, ${v} went`,cancel:'No, go back'});return;}
  go();
}
function uf(id,field,val){
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));
  if(!r)return;
  /* Received cannot go below what has gone out. This is the direction the old
     guard never checked, and it is how most of the bad rows were made — the
     bundle items box flooring to 0, a cleared cell, a corrected count. */
  if(field==='rcvd'&&_blockRcvdBelowSent(r,val)){try{renderPrep();}catch(e){}return;}
  /* The other direction: typing a shipped figure larger than what was booked
     in. Rather than warn once and write it anyway, the received count is
     brought up to match — putting units on a shipment IS saying they were
     here — and the correction is named in the Audit Log. */
  if(field==='ship'&&(val||0)>(parseInt(r.rcvd)||0)){
    const was=parseInt(r.rcvd)||0;
    r.rcvd=val||0;
    toast(`Only ${was} booked in — Qty Received raised to ${val} so the numbers add up`,'er');
    try{logAudit('Received corrected to match what shipped',
      `${r.sku||r.asin||''} — was ${was}, now ${val} (typed on the sheet)`);}catch(e){}
  }
  /* the 48-hour part-arrival clock reads this: when did the count last move */
  if(field==='rcvd'&&(parseInt(val)||0)!==(parseInt(r.rcvd)||0))r.rcvdAt=new Date().toISOString();
  if(field==='rcvd')_segUpClear(r);   /* b713: a person has counted it now */
  if(field==='rcvd'&&typeof _pcSoon==='function')_pcSoon(r);   /* b683: the part still coming may be in now */
  /* booking anything in moves an In-Transit row to In Warehouse — the same as the count-in popup */
  if(field==='rcvd'&&(parseInt(val)||0)>0&&['In-Transit','Not Arrived','Delivered'].includes(r.status||'')){
    r.status='In Warehouse';try{const _sel=document.querySelector('#row-'+r.id+' select.stSel, #row-'+r.id+' td select');if(_sel)_sel.value='In Warehouse';}catch(e){}}
  /* b713: a count corrected to 0 stayed In Warehouse, so a late order dropped off the late list and nobody chased it */
  if(field==='rcvd'&&(parseInt(val)||0)===0&&(parseInt(r.rcvd)||0)>0&&r.status==='In Warehouse'&&_sentOut(r)===0&&_dueUnits(r)>0){
    r.status='In-Transit';try{const _sel=document.querySelector('#row-'+r.id+' td select');if(_sel)_sel.value='In-Transit';}catch(e){}}
  if(field==='rcvd'&&r.resolution&&r.resolution.amzDelivered&&!r.resolution.amzDelivered.done&&r.resolution.amzDelivered.kind!=='leftover'){
    const _owe=Math.max(0,(parseInt(r.exp)||0)-(parseInt(val)||0)-(parseInt(r.cancelledQty)||0));
    if(_owe===0){r.resolution.amzDelivered.done={by:_who(),at:new Date().toISOString(),how:'found'};
      const _d=new Date(),_dd=_ddUK(_d);
      r.vaNote=((r.vaNote||'').trim()?(r.vaNote.trim()+'\n'):'')+`${_who()} ${_dd}: found it — all booked in`;
      r.vaNoteBy=_who();r.vaNoteAt=new Date().toISOString();
      toast('All booked in — the Amazon-says-delivered flag is cleared','ok');}
  }
  /* who wrote the VA note and when — survives a refresh once the SQL adds the columns */
  if(field==='vaNote'&&String(val||'').trim()!==String(r.vaNote||'').trim()){
    r.vaNoteBy=String(val||'').trim()?_who():'';r.vaNoteAt=String(val||'').trim()?new Date().toISOString():'';}
  r[field]=val;
  // Keep shipment segments coherent for SIMPLE rows (one shipment). For rows
  // split across multiple shipments we leave segments as the source of truth —
  // edit the split via the green tick / undo instead of these inline cells.
  if(field==='ship'||field==='shipId'){
    const segs=normaliseSegments(r);
    if(segs.length<=1){
      if(field==='ship'){
        if((val||0)>0){const _existSeg=(r.shipSegments||[]).find(s=>s.shipId===(r.shipId||''));r.shipSegments=[{shipId:r.shipId||'',units:val,date:_existSeg?.date||_segDateFor(r,r.shipId||''),type:r.shipType||'Standard'}];}
        else{r.shipSegments=[];}
      }else if(field==='shipId'){
        if(segs.length===1){segs[0].shipId=val;r.shipSegments=segs;}
        else if((r.ship||0)>0){const _existSeg2=(r.shipSegments||[]).find(s=>s.shipId===val)||r.shipSegments?.[0];r.shipSegments=[{shipId:val,units:r.ship,date:_existSeg2?.date||_segDateFor(r,val),type:r.shipType||'Standard'}];}
        r.allShipIds=val?[val]:[];
      }
    }
  }
  r._dirty=true;
  r._srch=null;
  debounce('save_'+id,()=>{_ufSave(r);},300);
}
/* b713: a cell that did not save kept showing the new number, so it looked saved and vanished on the next refresh. It goes
   back to what is really saved and says so. A note is left as typed: it is the only copy. */
async function _ufSave(r){
  const typed={notes:r.notes,vaNote:r.vaNote},ok=await saveRow(r);
  if(ok!==false)return true;
  try{await _saveIdle(r);}catch(e){}
  const cur=r.uuid?rows.find(x=>x.uuid===r.uuid)||r:r;
  if(!_rowBackToSaved(cur))return false;
  const kept=['notes','vaNote'].filter(k=>String(typed[k]||'')!==String(cur[k]||''));kept.forEach(k=>{cur[k]=typed[k];});
  renderPrep();try{renderStats();}catch(e){}
  toast(`Not saved: ${cur.sku||cur.asin||'this row'} is back to ${parseInt(cur.rcvd)||0} received, ${parseInt(cur.ship)||0} shipped. ${kept.length?'Your note is still there but not saved. ':''}Try again when the badge says Synced.`,'er');
  return false;
}

/* Search filters on every keystroke, instantly. The row data is all in memory,
   so matching "bos" → "Bosch" is a trivial array filter — spreadsheet-fast.
   Crucially it does NOT flush dirty-row saves (that network work is what used
   to block the repaint per keystroke). Edits still save via their own debounce. */
/* The prep table render is heavy (rebuilds all rows' HTML). Running it inline on
   each keystroke blocks the browser from painting the typed character. So we
   defer the filter: the keystroke returns immediately (input paints), then the
   filter runs after a short idle. Rapid typing collapses to a single render. */
let _prepSearchT=null;
/* THE DURABLE FIX — searching no longer rebuilds the table's HTML at all.
   The table is rendered ONCE with the full base set (status/late/issue/archive
   filters applied, but NOT the search query). Each keystroke then just toggles
   `display:none` on existing <tr> elements — no innerHTML, no Date parsing,
   no 185-line template per row. That's sub-millisecond for hundreds of rows,
   so typing paints instantly and results follow in the same breath.
   A full rebuild only happens when the underlying base set changes (status
   filter, sort, archive toggle, data edits) — renderPrepRows invalidates
   `_prepDomSig` whenever it rewrites the DOM, and the next keystroke rebuilds
   the base set exactly once before returning to the cheap toggle path. */
/* ── PREP SHEET SEARCH: ONE RULE (14 Oct 2026) ─────────────────────────────
   Becki types barcodes the way they are printed under the lines — "0 619659
   204853" — and the moment she typed the space after the 0 the whole sheet
   went blank. Or she types just the last 4 digits. So: spaces and dashes inside
   a number do not count, a leading 0 does not count (the box says 0192876749692,
   Keepa gave us 192876749692), and the last 4 digits still find it. Three
   copies of the search text used to be built in three places, each with
   different fields, and whichever ran first was the one kept. */
function _prepSrchText(r){
  if(r._srch&&r._srchEan===(r.ean||''))return r._srch;          // a new EAN rebuilds it
  const ean=String(r.ean||'').replace(/\D/g,'');
  r._srch=(r.sku+'|'+r.asin+'|'+ean+'|'+r.prod+'|'+r.oid+'|'+r.sup+'|'+(r.acct||'')+'|'+r.date+'|'
    +(r.notes||'')+'|'+(r.vaNote||'')+'|'+(r.transitAction||'')).toLowerCase();
  r._srchEan=r.ean||'';
  return r._srch;
}
/* b710: the words in any order ("ssd sandisk"), and the account in the same box ("eu3 sonicare").
   Everything the old search found is still found: that check runs first. */
const _ACQ=/(^|\s)(eu|biz)\s*0?(\d+)(?=\s|$)/i;
function _prepMatch(r,q){
  if(_prepMatch1(r,q))return true;
  const words=s=>{
    if(!s||_prepMatch1(r,s))return true;
    const w=s.split(/\s+/).filter(Boolean);if(w.length<2)return false;
    const t=[r.prod,r.sku,r.asin,r.sup,r.acct,r.oid].join(' ').toLowerCase();
    return w.every(x=>t.includes(x));};
  const m=_ACQ.exec(q);
  if(m){const a=/^(eu|biz)\s*0?(\d+)/i.exec(String(r.acct||'').trim());
    return !!a&&a[1].toLowerCase()===m[2].toLowerCase()&&+a[2]===+m[3]&&words(q.replace(_ACQ,' ').replace(/\s+/g,' ').trim());}
  return words(q);
}
/* b711: a whole barcode, typed or scanned, with or without its leading 0 */
function _eanHit(r,q){const d=/^[\d\s-]+$/.test(q)?q.replace(/\D/g,'').replace(/^0+/,''):'';
  return d.length>=7&&String((r&&r.ean)||'').replace(/\D/g,'').replace(/^0+/,'')===d;}
function _prepMatch1(r,q){
  const t=_prepSrchText(r);
  if(t.includes(q))return true;
  if(/^[\d\s-]+$/.test(q)){                                    // a number, perhaps typed with spaces
    const d=q.replace(/\D/g,'');
    if(d.length>=4&&t.includes(d))return true;
    const z=d.replace(/^0+/,'');
    if(z!==d&&z.length>=4&&String(r.ean||'').replace(/\D/g,'').includes(z))return true;
  }
  return false;
}
function onPrepSearch(){
  clearTimeout(_prepSearchT);
  // Tiny coalescing delay: the keystroke handler itself does nothing heavy,
  // so the character always paints on the very next frame.
  _prepSearchT=setTimeout(()=>{requestAnimationFrame(applyPrepSearch);},40);
}
let _prepDomSig=null; // signature of the un-searched base set currently in the DOM
function _prepBaseSig(){
  const st=(document.getElementById('prepStF')||{}).value||'';
  const ac=(document.getElementById('prepAcctF')||{}).value||'';
  return st+'|'+ac+'|'+(_issuesFilterActive?1:0)+'|'+(_lateFilterActive?1:0)+'|'+(_readyFilterActive?1:0)+'|'+(_amzFilterActive?1:0)+'|'+(_ssFilterActive?1:0)+'|'+(_showArchived?1:0);
}
// Base set = every filter EXCEPT the search query (mirrors filterPrep's logic)
function _prepBaseRows(){
  const st=(document.getElementById('prepStF')||{}).value||'';
  const _acctF=(document.getElementById('prepAcctF')||{}).value||'';
  /* Jack, 3 Sep: "happy for it to archive but I don't want it to show on the
     Prep Sheet." Cleared-out history is not archived STOCK — it is noise from
     before the app existed, and it would have swamped Show Archived. It never
     appears on this page in either mode; it lives in History Lookup and the
     audit log, and Undo still works from the toast. */
  const base=(_showArchived?rows.filter(r=>r.archived):rows.filter(r=>!r.archived)).filter(r=>!_offPrepSheet(r));
  if(!st&&!_acctF&&!_issuesFilterActive&&!_lateFilterActive&&!_readyFilterActive&&!_amzFilterActive&&!_ssFilterActive)return base;
  return base.filter(r=>{
    const rid=r.uuid||String(r.id);
    if(_acctF&&String(r.acct||'').trim()!==_acctF)return false;
    if(_readyFilterActive&&acHold(r)!==null)return false;
    if(_issuesFilterActive){
      const hasIssue=claims.some(cl=>(cl.prepRowId===rid||cl.prepRowId===r.id)&&cl.cst!=='Resolved');
      if(!hasIssue)return false;
    }
    if(_amzFilterActive&&!_isAmzDel(r))return false;
    if(_ssFilterActive&&r.subSave!=='Yes')return false;
    if(_lateFilterActive&&!_prepRowLate(r))return false;   /* one rule, shared with the dashboard */
    if(st){
      const hasIssueFlag=claims.some(cl=>(cl.prepRowId===rid||cl.prepRowId===r.id)&&cl.cst!=='Resolved'&&cl.cst!=='Closed');
      if(!_stMatches(r,st)&&!(st==='Issue'&&hasIssueFlag))return false;
    }
    return true;
  });
}
function applyPrepSearch(){
  const inp=document.getElementById('prepSrch');if(!inp)return;
  const q=inp.value.trim().toLowerCase();
  const sig=_prepBaseSig();
  if(_prepDomSig!==sig){
    // DOM doesn't currently hold the plain base set — rebuild it ONCE (without
    // the query), preserving scroll, then fall through to the cheap toggle.
    const wrap=document.querySelector('#page-prep .tbl-wrap');
    const scrollTop=wrap?wrap.scrollTop:0;
    renderPrepRows(_prepBaseRows());   // sets _prepDomSig=null internally
    {const _ae=document.activeElement;                              // rebuild was deferred (cell mid-edit)
     if(_ae&&_ae.closest&&_ae.closest('#prepBody')&&/^(INPUT|SELECT|TEXTAREA)$/.test(_ae.tagName))return;}
    _prepDomSig=sig;
    if(wrap)wrap.scrollTop=scrollTop;
  }
  const b=document.getElementById('prepBody');if(!b)return;
  const map=new Map(rows.map(r=>[String(r.id),r]));
  let shown=0;
  b.querySelectorAll('tr[data-id]').forEach(tr=>{
    const r=map.get(tr.dataset.id);
    let show=true;
    if(q){
      if(!r)show=false;
      else{
        show=_prepMatch(r,q);
      }
    }
    tr.style.display=show?'':'none';
    if(show){shown++;const numDiv=tr.querySelector('td div');if(numDiv)numDiv.textContent=shown;}
  });
  // "No rows found" message when the query matches nothing (all rows hidden)
  let nm=document.getElementById('prepNoMatchRow');
  if(shown===0){
    if(!nm){
      nm=document.createElement('tr');
      nm.id='prepNoMatchRow';
      b.appendChild(nm);
    }
    nm.innerHTML=`<td colspan="18">${prepEmptyState()}</td>`;
    nm.style.display='';
  }else if(nm){nm.style.display='none';}
  if(_prevFocusTr)_prevFocusTr.classList.remove('row-focus');if(_prevFocusTd)_prevFocusTd.classList.remove('cell-focused');
  _prevFocusTr=null;_prevFocusTd=null;focusRow=-1;focusCol=-1;   /* b713: row 3 of the last search is not row 3 of this one */
  if(_selectedIds.size)updateBulkUI();
}
function updatePrepSearchUI(){}
/* the account list is whatever is actually on the sheet — never a hard-coded
   list that quietly goes stale when a new buying account appears */
function paintAcctFilter(){
  const sel=document.getElementById('prepAcctF');if(!sel)return;
  const seen={};
  const inView=r=>!_offPrepSheet(r)&&((typeof _showArchived!=='undefined'&&_showArchived)?r.archived:!r.archived);
  rows.filter(inView).forEach(r=>{const a=String(r.acct||'').trim();if(a)seen[a]=(seen[a]||0)+1;});
  const names=Object.keys(seen).sort();
  const cur=sel.value;
  const want=''+names.map(n=>n+':'+seen[n]).join('|');
  if(sel.dataset.built===want)return;            // nothing new — leave it alone
  sel.dataset.built=want;
  sel.innerHTML='<option value="">All accounts</option>'
    +names.map(n=>`<option value="${esc(n)}">${esc(n)} (${seen[n]})</option>`).join('');
  if(names.indexOf(cur)>=0)sel.value=cur;        // keep the chosen one selected
}

/* An empty sheet with no explanation reads as deleted data. 24 Aug: the
   Ready-to-clear chip was left on with nothing eligible, every row was hidden,
   the sheet said only "No rows found" — and it was reported as "the auto-clear
   has wiped the prep sheet". The rows were fine; 13 of them then never got
   marked sent because nobody could see them, and a 96-unit shipment reached
   Amazon with 52 units in the hub. The empty state now names every filter that
   is hiding rows and clears the lot with one click. */
function prepEmptyState(){
  const active=[];
  if(typeof _readyFilterActive!=='undefined'&&_readyFilterActive)active.push('the <b>Ready to clear</b> filter');
  const _ac=(document.getElementById('prepAcctF')||{}).value||'';
  if(_ac)active.push(`the account filter (<b>${esc(_ac)}</b>)`);
  if(_issuesFilterActive)active.push('the <b>Issues</b> filter');
  if(_lateFilterActive)active.push('the <b>Late</b> filter');
  if(_ssFilterActive)active.push('the <b>S&amp;S</b> filter');
  const st=(document.getElementById('prepStF')||{}).value||'';
  if(st)active.push(`the status filter (<b>${esc(st)}</b>)`);
  const q=((document.getElementById('prepSrch')||{}).value||'').trim();
  if(q)active.push(`your search (<b>&ldquo;${esc(q)}&rdquo;</b>)`);
  const hidden=(_showArchived?rows.filter(r=>r.archived):rows.filter(r=>!r.archived)).filter(r=>!_offPrepSheet(r)).length;
  if(!active.length||!hidden)
    return `<div class="empty"><div class="empty-ico">📦</div><div class="empty-t">No rows found</div></div>`;
  return `<div class="empty"><div class="empty-ico">📦</div>
    <div class="empty-t">Nothing matches — but ${fmt(hidden)} row${hidden===1?' is':'s are'} still here</div>
    <div style="font-size:12.5px;color:var(--text2);margin-top:6px;line-height:1.6;">
      ${active.join(' and ')} ${active.length===1?'is':'are'} hiding ${hidden===1?'it':'them'}. Nothing has been cleared or deleted.</div>
    <button onclick="prepShowEverything()" style="margin-top:12px;padding:7px 16px;background:var(--accent);border:none;color:#1a1a18;border-radius:6px;font-size:12.5px;font-weight:800;cursor:pointer;">Show everything</button>
  </div>`;
}
function prepShowEverything(){
  if(typeof _readyFilterActive!=='undefined'&&_readyFilterActive)toggleReadyFilter();
  if(_issuesFilterActive)toggleIssuesFilter();
  if(_lateFilterActive)toggleLateFilter();
  if(_ssFilterActive)toggleSubSaveFilter();
  _amzFilterActive=false;   /* b713 */
  const st=document.getElementById('prepStF');if(st)st.value='';
  const ac=document.getElementById('prepAcctF');if(ac)ac.value='';
  const q=document.getElementById('prepSrch');if(q)q.value='';
  filterPrep();
}
function filterPrep(skipFlush){
  if(!skipFlush)flushPending();
  // Reset late filter when a status filter is applied — they conflict
  const _stVal=(document.getElementById('prepStF')||{}).value||'';
  if(_stVal&&_lateFilterActive){_lateFilterActive=false;const lb=document.getElementById('showLateBtn');if(lb){lb.textContent='⏱ Late';lb.style.background='rgba(251,146,60,.15)';lb.style.borderColor='rgba(251,146,60,.4)';}}  
  const wrap=document.querySelector('#page-prep .tbl-wrap');
  const scrollTop=wrap?wrap.scrollTop:0;
  const q=document.getElementById('prepSrch').value.trim().toLowerCase();
  const st=document.getElementById('prepStF').value;
  const _acctF=(document.getElementById('prepAcctF')||{}).value||'';
  // _showArchived ON = show ONLY archived rows; OFF = show only active rows.
  // Rows cleared as "sorted outside the app" are excluded from BOTH modes.
  const baseRows=(_showArchived?rows.filter(r=>r.archived):rows.filter(r=>!r.archived)).filter(r=>!_offPrepSheet(r));
  if(!q&&!st&&!_acctF&&!_issuesFilterActive&&!_lateFilterActive&&!_readyFilterActive&&!_amzFilterActive&&!_ssFilterActive){renderPrepRows(baseRows);}
  else{
    const filtered=baseRows.filter(r=>{
      const rid=r.uuid||String(r.id);
      if(_acctF&&String(r.acct||'').trim()!==_acctF)return false;
      if(_readyFilterActive&&acHold(r)!==null)return false;
      if(_amzFilterActive&&!_isAmzDel(r))return false;
    if(_ssFilterActive&&r.subSave!=='Yes')return false;
      if(_ssFilterActive&&r.subSave!=='Yes')return false;
      if(_issuesFilterActive){
        const hasIssue=claims.some(cl=>(cl.prepRowId===rid||cl.prepRowId===r.id)&&cl.cst!=='Resolved');
        if(!hasIssue)return false;
      }
      if(_lateFilterActive&&!_prepRowLate(r))return false;   /* one rule, shared with the dashboard */
      if(_lateFilterActive&&!_prepRowLate(r))return false;   /* one rule, shared with the dashboard */
      if(st){
        const hasIssueFlag=claims.some(cl=>(cl.prepRowId===rid||cl.prepRowId===r.id)&&cl.cst!=='Resolved'&&cl.cst!=='Closed');
        const matchesStatus=_stMatches(r,st);
        const matchesIssueFilter=st==='Issue'&&hasIssueFlag;
        if(!matchesStatus&&!matchesIssueFilter)return false;
      }
      if(q){
        if(!_prepMatch(r,q))return false;
      }
      return true;
    });
    renderPrepRows(filtered);
  }
  if(wrap)wrap.scrollTop=scrollTop;
}

/* ── PREP ACTIVITY BAR — factual "added to the system" counts + still-in-transit ──
   Answers "how much have we logged, and when." Straight counts off each row's
   created date (createdISO, a reliable YYYY-MM-DD). No arrival guessing, no
   "overdue" judgement. Underneath: a plain count of how much is still In-Transit. */
function _prepStartOfWeek(now){ // Monday as week start
  const d=new Date(now); const day=(d.getDay()+6)%7; d.setHours(0,0,0,0); d.setDate(d.getDate()-day); return d;
}
function renderActivityWidget(){
  const el=document.getElementById('dashActivity'); if(!el)return;
  const active=rows.filter(r=>!r.archived);
  const now=new Date();
  const todayStr=todayISO();
  const y=new Date(now); y.setDate(y.getDate()-1);
  const yStr=`${y.getFullYear()}-${String(y.getMonth()+1).padStart(2,'0')}-${String(y.getDate()).padStart(2,'0')}`;
  const weekStart=_prepStartOfWeek(now);
  const monStart=new Date(now.getFullYear(),now.getMonth(),1);
  const units=r=>parseInt(r.exp)||0;
  const cog=r=>parseSKU(r.sku).cogs*(units(r));
  const inRange=(iso,from)=>{ if(!iso)return false; const d=new Date(iso+'T00:00:00'); return d>=from; };
  // INVARIANT (per card): inTransit + arrived === added (units & £).
  const stillTransit=r=>r.status==='In-Transit'||r.status==='Not Arrived';
  const B=()=>({u:0,cogv:0,lines:0,asins:new Set(),itU:0,itV:0,arrU:0,arrV:0});
  const bT=B(),bY=B(),bW=B(),bM=B();
  const tally=(b,r)=>{const u=units(r),v=cog(r);b.u+=u;b.cogv+=v;b.lines++;if(r.asin)b.asins.add(r.asin);
    if(stillTransit(r)){b.itU+=u;b.itV+=v;}else{b.arrU+=u;b.arrV+=v;}};
  active.forEach(r=>{const iso=r.createdISO||'';
    if(iso===todayStr)tally(bT,r);
    if(iso===yStr)tally(bY,r);
    if(inRange(iso,weekStart))tally(bW,r);
    if(inRange(iso,monStart))tally(bM,r);
  });
  const anyDated=active.some(r=>r.createdISO);
  if(!anyDated){el.innerHTML='';return;}
  const cell=(lab,b)=>`<div class="pa-cell" title="${lab} — added ${b.u} units · ${b.lines} SKU lines · ${b.asins.size} ASINs · ${fmtGBP2(b.cogv)} COG&#10;In transit: ${b.itU} units · ${fmtGBP2(b.itV)}&#10;Arrived: ${b.arrU} units · ${fmtGBP2(b.arrV)}">
     <div class="pa-lab">${lab}</div>
     <div class="pa-u">${b.u}<span class="pa-un">units</span></div>
     <div class="pa-meta">${b.lines} lines · ${b.asins.size} ASINs · ${fmtGBP2(b.cogv)}</div>
     <div class="pa-split">${b.u?`<span class="pa-it">${b.itU} in transit</span> · <span class="pa-arr">${b.arrU} arrived</span>`:'<span class="pa-none">nothing added</span>'}</div>
   </div>`;
  el.innerHTML=`<div class="pa-bar">
     <div class="pa-title">Added to prep portal</div>
     <div class="pa-cells">
       ${cell('Today',bT)}${cell('Yesterday',bY)}${cell('This week',bW)}${cell('This month',bM)}
     </div>
   </div>`;
}
/* ── RENDER GATING ─────────────────────────────────────────────────────────────
   The battery complaint, at its root. Every realtime event rebuilt the prep
   table AND the dashboard — ~77k DOM nodes and most of a second of layout — on
   every open machine, whether the tab was visible or not and whether the page
   being rebuilt was even on screen. Three people working meant every laptop
   doing near-continuous layout for screens nobody was looking at.
   Nothing is removed: a skipped paint sets a dirty flag, and the flag is
   flushed the moment the page or tab is actually looked at (goPage below, and
   the visibilitychange listener). Same screens, same data — just no painting
   of invisible things. */
let _dirtyR={prep:false,dash:false,admin:false,jack:false};
let _ssRanWhileHidden=false;
function _pageActive(id){const p=document.getElementById(id);return !!(p&&p.classList.contains('active'));}
/* One repaint per burst of realtime traffic instead of one per event. 250ms is
   invisible to a human and collapses a multi-row save into a single rebuild. */
let _rtRepaintT=null;
/* A repaint that lands between a finger going down and coming up destroys the
   button mid-click — no click event is ever generated, the dead-button class
   that killed the week arrows. Rather than converting every one of the prep
   sheet's handlers, the flush itself now waits for any press in progress to
   finish (plus a beat for the click to be delivered) before swapping the DOM
   out from under it. Protects every control in the app at once. */
let _ptrHeld=false,_rtOwed=false,_rtWaitT=null;
document.addEventListener('pointerdown',()=>{_ptrHeld=true;},true);
const _ptrFree=()=>{_ptrHeld=false;
  if(_rtOwed){_rtOwed=false;setTimeout(_rtFlush,80);}};
document.addEventListener('pointerup',_ptrFree,true);
document.addEventListener('pointercancel',_ptrFree,true);
/* A pointerup can be lost — released outside the window, a drag that ends
   off-screen — and a stuck flag would hold every repaint until the next click.
   Losing focus counts as letting go. */
window.addEventListener('blur',_ptrFree);
/* NOTHING repaints while a popup is open. Deferring the flush to just after the
   press turned "repaint during your click" into "repaint 80ms after it" — which
   is exactly when a popup has finished opening, so the rebuild wiped it and the
   button looked like it needed pressing twice. A rebuild underneath an open
   dialog was never right anyway: it is what closed a half-filled close-off form
   when somebody else happened to save a row. */
function _modalOpen(){
  /* getClientRects(), NOT getComputedStyle. A computed `display` is the
     element's OWN value and knows nothing about a hidden ancestor, so every
     .mod box sitting inside a closed .overlay still reports display:block —
     which read as "a popup is open" permanently and stopped the app repainting
     at all. Client rects are real on-screen geometry: a closed dialog has none.
     Only the overlay containers are checked; the inner boxes are theirs. */
  const els=document.querySelectorAll('.overlay');
  for(const el of els){if(el.getClientRects().length)return true;}
  return false;
}
function _rtFlush(){
  if(_ptrHeld||_modalOpen()){
    /* keep the debt and look again shortly — it flushes the moment the dialog
       is closed, without needing every close path to remember to tell us */
    _rtOwed=true;
    clearTimeout(_rtWaitT);_rtWaitT=setTimeout(_rtFlush,500);
    return;
  }
  clearTimeout(_rtWaitT);_rtOwed=false;
  /* If the user is actively editing a cell in the prep table, rebuilding it
     now would destroy their input mid-type. Defer the prep re-render until
     they click away; dashboard and badges still update. */
  const ae=document.activeElement;
  /* 14 Oct 2026: '#page-prep' counted the SEARCH BOX as a cell being edited.
     A refresh arriving while Becki's cursor sat in the search left this flag
     up, and the search then filtered nothing until she clicked out of it —
     "the EAN search sometimes doesn't work". Only a table cell waits. */
  const editingPrep=ae&&ae.closest&&(ae.closest('#prepBody')||ae.closest('#page-admin'))&&(ae.tagName==='INPUT'||ae.tagName==='SELECT'||ae.tagName==='TEXTAREA');
  if(editingPrep){
    _pendingPrepRender=true;
    ae.addEventListener('blur',()=>{if(_pendingPrepRender){_pendingPrepRender=false;renderPrep();}},{once:true});
  }else renderPrep();
  renderDashboard();updateCB();
  if(_pageActive('page-admin'))renderAdmin();
  /* Jack's queue and its sidebar badge are live too: Sarah pressing Send to
     Jack should light up his screen without him touching anything. renderJack
     gates itself when unseen; the badge is cheap and always worth updating. */
  renderJackAuto();
  try{paintJackBadge();}catch(e){}
}
function rtRepaint(){
  clearTimeout(_rtRepaintT);
  _rtRepaintT=setTimeout(_rtFlush,250);
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)return;
  /* the tab is being looked at again — pay the debts, once */
  if(_dirtyR.prep&&_pageActive('page-prep'))renderPrep();
  if(_dirtyR.dash&&_pageActive('page-dashboard'))renderDashboard();
  if(_dirtyR.admin&&_pageActive('page-admin'))renderAdmin();
  if(_dirtyR.jack&&_pageActive('page-jack'))renderJack();
  if(_ssRanWhileHidden){_ssRanWhileHidden=false;
    try{if(_ssConfig.enabled&&!_ssBusy)runSheetSync(false);}catch(e){}}
});
function renderPrep(){
  try{healSentBelowReceived('prep sheet');}catch(e){}
  /* invisible → not painted, only owed */
  if(document.hidden||!_pageActive('page-prep')){_dirtyR.prep=true;return;}
  /* restored bulk ticks (they survive a hard refresh now) need their counter
     bar woken too, not just the checkboxes */
  try{bkViewPaint();cntTodayPaint();}catch(e){}   /* b710 */
  if(_selectedIds.size)setTimeout(()=>{try{updateBulkUI();}catch(e){}},0);
  _dirtyR.prep=false;
  sortRows();
  renderStats();
  updateArchivedBtn();
  // Preserve scroll position
  const wrap=document.querySelector('#page-prep .tbl-wrap');
  const scrollTop=wrap?wrap.scrollTop:0;
  // Re-apply active filter instead of showing all rows
  const q=((document.getElementById('prepSrch')||{}).value||'').trim().toLowerCase();
  const st=(document.getElementById('prepStF')||{}).value||'';
  const _acctF=(document.getElementById('prepAcctF')||{}).value||'';
  // Archived rows are hidden from the active prep sheet (but kept in `rows` so
  // the shipments page and stats still see them). _showArchived flips to an
  // archived-ONLY view rather than mixing archived in with active rows.
  const baseRows=(_showArchived?rows.filter(r=>r.archived):rows.filter(r=>!r.archived)).filter(r=>!_offPrepSheet(r));
  if(q||st||_acctF||_issuesFilterActive||_lateFilterActive||_readyFilterActive||_amzFilterActive||_ssFilterActive){
    const filtered=baseRows.filter(r=>{
      const rid=r.uuid||String(r.id);
      if(_acctF&&String(r.acct||'').trim()!==_acctF)return false;
      if(_readyFilterActive&&acHold(r)!==null)return false;
      if(_amzFilterActive&&!_isAmzDel(r))return false;
    if(_ssFilterActive&&r.subSave!=='Yes')return false;
      if(_ssFilterActive&&r.subSave!=='Yes')return false;
      if(_issuesFilterActive){
        const hasIssue=claims.some(cl=>(cl.prepRowId===rid||cl.prepRowId===r.id)&&cl.cst!=='Resolved');
        if(!hasIssue)return false;
      }
      if(_lateFilterActive&&!_prepRowLate(r))return false;   /* one rule, shared with the dashboard */
      if(_lateFilterActive&&!_prepRowLate(r))return false;   /* one rule, shared with the dashboard */
      if(st){
        const hasIssueFlag=claims.some(cl=>(cl.prepRowId===rid||cl.prepRowId===r.id)&&cl.cst!=='Resolved'&&cl.cst!=='Closed');
        const matchesStatus=_stMatches(r,st);
        const matchesIssueFilter=st==='Issue'&&hasIssueFlag;
        if(!matchesStatus&&!matchesIssueFilter)return false;
      }
      if(q){
        if(!_prepMatch(r,q))return false;
      }
      return true;
    });
    renderPrepRows(filtered);
  }else{
    renderPrepRows(baseRows);
  }
  // Restore scroll position
  if(wrap)wrap.scrollTop=scrollTop;
}

// ── ADD ROW ───────────────────────────────────────────────────────────────────
function autoSAS(){
  const a=document.getElementById('f-asin').value.trim();
  if(a)document.getElementById('f-sas').value=`https://sas.selleramp.com/sas/lookup?SasLookup%5Bsearch_term%5D=${a}`;
}
function tbq(){document.getElementById('bqG').style.display=document.getElementById('f-bun').value==='Yes'?'block':'none';}
function openAdd(){
  editId=null;document.getElementById('addTitle').textContent='Add New Row';
  clearForm();document.getElementById('f-date').value=todayISO();
  const db=document.getElementById('deleteEditBtn');if(db)db.style.display='none';
  om('addModal');
}
/* 14 Oct 2026: a value the dropdown did not list showed as BLANK, and saving
   wrote the blank back — every Part Sent row lost its status the moment
   anyone opened it in Edit Row to fix a barcode. Keep whatever the row has. */
function _selKeep(id,v){
  const el=document.getElementById(id);if(!el)return;
  v=v==null?'':String(v);
  if(v&&![...el.options].some(o=>o.value===v)){
    const o=document.createElement('option');o.value=v;o.textContent=v;o.dataset.extra='1';el.appendChild(o);}
  el.value=v;
}
/* the sheet only carries dd/mm: this year, or last year if that is still to come */
function _ddmmToISO(ddmm){
  const[dd,mm]=String(ddmm||'').split('/');if(!dd||!mm)return '';
  const t=todayISO();let y=+t.slice(0,4);
  let iso=`${y}-${mm.padStart(2,'0')}-${dd.padStart(2,'0')}`;
  if(iso>t)iso=`${y-1}-${mm.padStart(2,'0')}-${dd.padStart(2,'0')}`;
  return iso;
}
function openEdit(id){
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));if(!r)return;
  editId=id;document.getElementById('addTitle').textContent='Edit Row';
  const db=document.getElementById('deleteEditBtn');if(db)db.style.display='';
  // "Remove & exclude from sync" only for rows with NO shipment and NOT marked sent
  // — so it can never nuke a real, shipment-backed send.
  const exb=document.getElementById('excludeSyncBtn');
  if(exb){const hasShip=r.shipId||(r.allShipIds||[]).length||(r.shipSegments||[]).length;const isSent=r.sent==='Yes'||r.status==='Sent to Amazon';exb.style.display=(!hasShip&&!isSent)?'':'none';}
  clearForm();
  // populate date
  if(r.date)document.getElementById('f-date').value=_ddmmToISO(r.date);
  document.getElementById('f-oid').value=r.oid||'';
  document.getElementById('f-sup').value=r.sup||'';
  const acctEl=document.getElementById('f-acct');if(acctEl)acctEl.value=r.acct||'';
  document.getElementById('f-prod').value=r.prod||'';
  document.getElementById('f-asin').value=r.asin||'';
  document.getElementById('f-ean').value=r.ean||'';
  _selKeep('f-dg',r.dg||'');
  document.getElementById('f-sku').value=r.sku||'';
  const vatEl=document.getElementById('f-vat');if(vatEl)vatEl.value=r.vat||'';
  const vatDisp=document.getElementById('f-vat-display');
  if(vatDisp)vatDisp.textContent=({'0':'0% VAT','5':'5% VAT','20':'20% VAT'})[r.vat]||'— not set (fills from purchase sheet column H)';
  document.getElementById('f-sas').value=r.sas||'';
  document.getElementById('f-exp').value=r.exp||'';
  document.getElementById('f-aqty').value=r.aqty||'';
  _selKeep('f-bun',r.bun||'No');
  document.getElementById('f-bqty').value=r.bqty||'';
  _selKeep('f-subSave',r.subSave||'No');
  _selKeep('f-status',r.status||'In-Transit');
  document.getElementById('f-rcvd').value=r.rcvd||'';
  _selKeep('f-issueType',r.issueType||'');
  document.getElementById('f-issueQty').value=r.issueQty||'';
  document.getElementById('f-ship').value=r.ship||'';
  document.getElementById('f-shipId').value=r.shipId||'';
  _selKeep('f-sent',r.sent||'No');
  _selKeep('f-reimb',r.reimb||'No');
  _selKeep('f-pri',r.pri||'No');
  document.getElementById('f-notes').value=r.notes||'';
  const vaN=document.getElementById('f-vaNotes');if(vaN)vaN.value=r.vaNote||'';
  /* Jack, 7 Sep: "who is writing these?" — Sarah, through this form: the stop
     on the Packing Notes cell never covered the edit form, so twelve order
     references landed in the warehouse column on 4 Sep. Same rule here. */
  {const pn=document.getElementById('f-notes');
   if(pn){const sar=/^sarah/i.test(String(window.currentUserName||'').trim());
     pn.readOnly=sar;pn.style.opacity=sar?'.55':'';
     pn.title=sar?'Packing Notes are Becki\u2019s \u2014 what to do with the box. What you found out goes in VA Notes below.':'';}}
  const exD=document.getElementById('f-expectedDelivery');if(exD)exD.value=r.expectedDelivery||'';
  const srEl=document.getElementById('f-sheetRow');if(srEl)srEl.value=r.sheetRow||'';
  tbq();
  _editSnap={id:String(id),sent:_sentOut(r),v:{}};
  Object.values(_EDIT_F).forEach(f=>{const el=document.getElementById(f);if(el)_editSnap.v[f]=el.value;});
  om('addModal');
}
/* b700: what the form showed when it opened. Another laptop can stamp or book in the row while it is open; the form used to
   write its old figures back over that and wipe the shipment. Only what was changed in the form is saved now. */
let _editSnap=null;
const _EDIT_F={date:'f-date',oid:'f-oid',sup:'f-sup',acct:'f-acct',prod:'f-prod',asin:'f-asin',ean:'f-ean',dg:'f-dg',sku:'f-sku',vat:'f-vat',
  exp:'f-exp',aqty:'f-aqty',bun:'f-bun',bqty:'f-bqty',subSave:'f-subSave',status:'f-status',rcvd:'f-rcvd',issueType:'f-issueType',issueQty:'f-issueQty',
  ship:'f-ship',shipId:'f-shipId',sent:'f-sent',reimb:'f-reimb',pri:'f-pri',notes:'f-notes',vaNote:'f-vaNotes',expectedDelivery:'f-expectedDelivery',
  sheetRow:'f-sheetRow'};
function clearForm(){
  document.querySelectorAll('#addModal option[data-extra]').forEach(o=>o.remove());
  /* f-ean was never cleared: Add New Row after editing a row saved the last
     product's barcode onto the new one — and the auto-fetch then skipped it */
  ['f-ean','f-oid','f-prod','f-asin','f-sku','f-sas','f-exp','f-aqty','f-bqty','f-rcvd','f-ship','f-shipId','f-issueQty','f-notes','f-vaNotes','f-expectedDelivery','f-sheetRow'].forEach(i=>{const el=document.getElementById(i);if(el)el.value='';});
  document.getElementById('f-sup').value='';
  ['f-bun','f-sent','f-reimb','f-pri','f-subSave'].forEach(i=>{const el=document.getElementById(i);if(el)el.value='No';});
  document.getElementById('f-status').value='In-Transit';
  document.getElementById('f-issueType').value='';
  document.getElementById('f-dg').value='';
  const vatC=document.getElementById('f-vat');if(vatC)vatC.value='';
  const vatD=document.getElementById('f-vat-display');if(vatD)vatD.textContent='— not set (fills from purchase sheet column H)';
  tbq();
}
async function moveToActions(id){
  const r=rows.find(x=>x.uuid===String(id)||String(x.id)===String(id));
  if(!r)return;
  const rowIssues=claims.filter(c=>c.prepRowId===id&&c.cst!=='Resolved');
  if(!rowIssues.length){
    toast('No open issues on this row to move','er');
    return;
  }
  showConfirm('Move to Actions?',
    `This will move "${r.sku}" to the Actions page and remove it from the active prep sheet. The VA will handle the issue there.`,
    async()=>{
      // Save each issue to Supabase first
      let allSaved=true;
      for(const cl of rowIssues){
        if(!cl.uuid){
          const res=await sb.from('actions').insert(claimToDb(cl)).select().single();
          if(res.error){
            console.error('Failed to save issue:',res.error);
            allSaved=false;
            toast('Failed to save issue to Actions: '+res.error.message,'er');
            break;
          }
          if(res.data){cl.uuid=res.data.id;cl.id=res.data.id;}
        }
      }
      if(!allSaved){
        toast('Could not move to Actions — check connection','er');
        return;
      }
      // Only archive the row after the issue is confirmed saved to Actions.
      // Soft-archive (not delete) so any shipment history on the row is kept.
      /* 13 Oct 2026: stamped as a deliberate close, or the next Sync put it
         straight back on the Prep Sheet (_syncKeepClosed) */
      r.resolution=Object.assign({},r.resolution||{},{state:'approved',kind:'ops',what:'moved-to-actions',approvedBy:_who(),approvedAt:new Date().toISOString()});
      await archiveRow(r);
      renderPrep();
      renderClaims();
      renderShipments&&renderShipments();
      toast('✓ Moved to Actions');
      logAudit('Moved to Actions',r.sku);
    }
  );
}

function selectAllSent(){
  // Check all rows that are Sent to Amazon
  document.querySelectorAll('.row-cb').forEach(cb=>{
    const id=cb.dataset.id;
    const r=rows.find(x=>String(x.id)===String(id)||x.uuid===String(id));
    cb.checked=!!(r&&r.status==='Sent to Amazon');
  });
  updateBulkBar();
}

/* PostgREST filters travel in the URL, so a few hundred ids blow past the
   length limit and come back as a flat 400. Chunk every bulk id update. */
async function _chunkedUpdate(table,patch,ids,size){
  size=size||60;
  for(let i=0;i<ids.length;i+=size){
    const slice=ids.slice(i,i+size);
    const r=await sb.from(table).update(patch).in('id',slice);
    if(r.error)return r;
  }
  return{error:null};
}

/* ── AUTO-CLEAR FINISHED ROWS ──────────────────────────────────────────────
   A row that went to Amazon days ago, fully reconciled, with nothing
   outstanding, is just noise on the prep sheet. It gets archived — the same
   archive the bulk button has always used, so it stays on Shipments, in the
   audit log, and under "Show Archived". Nothing is deleted.

   Nothing is decided quietly. A row is held back for exactly one reason at a
   time, that reason is shown on the row, the sheet has a filter for what is
   going tonight, and every sweep leaves an undo and an audit entry.        */

const AC_DEF={on:true,hours:48,at:'20:00',lastRun:''};
let AC=Object.assign({},AC_DEF);
let _acLastBatch=[];            // for Undo
let _readyFilterActive=false;

/* Everything here is wall-clock UK, whatever the browser's own timezone is —
   a VA working abroad must not shift when a row clears. */
function ukWall(d){
  try{
    const f=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',
      month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
    const p={};f.formatToParts(d||new Date()).forEach(x=>{if(x.type!=='literal')p[x.type]=x.value;});
    const hh=p.hour==='24'?'00':p.hour;
    return new Date(`${p.year}-${p.month}-${p.day}T${hh}:${p.minute}:00`);
  }catch(e){return d||new Date();}
}
const ukToday=()=>{const w=ukWall();return `${w.getFullYear()}-${String(w.getMonth()+1).padStart(2,'0')}-${String(w.getDate()).padStart(2,'0')}`;};

/* sent_date is the day it went; sent_at carries the time. Rows sent before
   sent_at existed have no time, so they are treated as late in the day — a
   row clears an hour late rather than a day early. */
function sentMoment(r){
  const day=String(r.sentDate||'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return null;
  const m=String(r.sentAt||'').match(/(\d{1,2}):(\d{2})/);
  const hh=m?String(m[1]).padStart(2,'0'):'23',mm=m?m[2]:'59';
  return new Date(`${day}T${hh}:${mm}:00`);
}
/* Weekends do not count. Bank holidays do — Jack, 20 Aug, asked directly. */
function workHoursSince(from,now){
  if(!from)return 0;
  const to=now||ukWall();
  let n=0,guard=0,cur=new Date(from.getTime());
  while(cur<to&&guard<24*400){
    const w=cur.getDay();
    if(w>=1&&w<=5)n++;
    cur=new Date(cur.getTime()+3600000);guard++;
  }
  return n;
}
const acOpenClaims=r=>{
  const rid=r.uuid||String(r.id);
  return (typeof claims!=='undefined'?claims:[])
    .some(cl=>(cl.prepRowId===rid||cl.prepRowId===r.id||cl.prepRowId===r.uuid)
              &&cl.cst!=='Resolved'&&cl.cst!=='Closed');
};

/* Null means this row can go. Anything else is the reason it cannot, written
   for the person reading the sheet, not for the log. */
/* Jack, 23 Oct: "why are these still on the prep sheet?" Four finished rows could
   never clear. Units that went out under another SKU (resolution.elsewhereShipped)
   and damaged/eBay units held back are accounted for, so they count alongside the
   ones stamped on this row. And an issue flag whose claims are all Resolved/Closed
   is history, not an open issue. */
function _acAccounted(r){
  const res=r.resolution||{};
  const away=Math.max(0,parseInt(res.elsewhereShipped)||0);
  const held=/damag|incorrect|wrong|ebay/i.test(String(r.issueType||''))?Math.max(0,parseInt(r.issueQty)||0):0;
  return{away,held,shp:parseInt(r.ship)||0};
}
function _acFlagDone(r){
  const rid=r.uuid||String(r.id);
  const cl=(typeof claims!=='undefined'?claims:[]).filter(c=>c&&(c.prepRowId===rid||c.prepRowId===r.id));
  return cl.length>0&&cl.every(c=>c.cst==='Resolved'||c.cst==='Closed');
}
/* b713 (Jack, 28 Dec: "what are these and what do they do — can we improve them, think about what is easy to do").
   A plane and a tick, 18px, no words, both always there. Now one button that says the next step and how many:
   nothing in yet = "All 4 in" · some in = "+3 in", and "Send 1" for what is here · all in = "Send 4". Same two actions
   underneath (doAllArrived, doAllShipped), so every question and Undo they already ask still happens. */
function nextCell(r){
  if(r.archived)return '';
  const id=_ocJs(r.uuid||r.id),due=_dueUnits(r),got=parseInt(r.rcvd)||0,out=segmentsSentTotal(r);
  const owe=Math.max(0,due-got),left=got>0?remainingToShip(r):0,b=[];
  if(owe>0&&r.status!=='Sent to Amazon')b.push(`<button class="nxB in" onclick="doAllArrived('${id}')" title="${got?`The other ${fmt(owe)} have turned up: books them in`:`Everything turned up: books all ${fmt(due)} in`}. Only some of them? Type the number under Qty Received. You can undo it.">${got?`+${fmt(owe)} in`:`All ${fmt(owe)} in`}</button>`);
  if(left>0)b.push(`<button class="nxB go" onclick="${out>0?'sendMore':'doAllShipped'}('${id}')" title="Put the ${fmt(left)} that are here on a shipment. It asks for the shipment ID.">Send ${fmt(left)}</button>`);
  if(owe===0&&got>0&&!out&&r.status==='In Warehouse')b.push(`<button class="nxU" onclick="doAllArrived('${id}')" title="Booked in by mistake? Puts it back to 0 received. It asks first.">undo in</button>`);
  return b.join('')||`<span class="nxD" title="Nothing left to do on this row">${out>0?'Sent':'&mdash;'}</span>`;
}
function acHold(r){
  if(!r||r.archived)return 'already archived';
  const A=_acAccounted(r),rcv0=parseInt(r.rcvd)||0;
  /* everything that arrived went out under another SKU — nothing is stamped here */
  const allAway=A.away>0&&rcv0>0&&A.shp+A.away+A.held>=rcv0&&_owedUnits(r)===0;
  if(r.status!=='Sent to Amazon'&&!allAway)return r.status==='Part Sent'?'part sent':'not sent to Amazon yet';
  if(r.sent!=='Yes'&&!allAway)return 'not marked as sent';
  /* S&S used to be a permanent exclusion here. That was me reading "anything
     that is part sent or has S&S can't be sent" too literally — that list was
     about what makes a row UNFINISHED, and Subscribe & Save says nothing about
     whether a row that has already gone to Amazon and reconciled is done.
     S&S matters for arrival (it is exempt from overdue chasing, because those
     deliveries come on a schedule) — not for clearing. A finished row is a
     finished row, so it now clears on exactly the same rules as every other. */
  if(r.issueType&&r.issueType!=='—'&&!_acFlagDone(r))return `has an issue: ${r.issueType}`;
  if(acOpenClaims(r))return 'has an open claim';
  if(r.resolution&&['proposed','asked'].includes(r.resolution.state))return 'waiting on Jack';
  if(typeof _ukQuery==='function'&&_ukQuery(r))return 'question open — is more on the way?';
  if(r.reimb==='Yes')return 'reimbursement being chased';
  const hasShip=String(r.shipId||'').trim()||((r.allShipIds||[]).length>0);
  if(!hasShip&&!allAway)return 'waiting on shipment ID';
  const exp=_effExp(r),rcv=parseInt(r.rcvd)||0,shp=A.shp+A.away+A.held;
  if(!exp||!shp)return 'quantities not filled in';
  if(exp!==rcv||rcv!==shp)return `numbers do not match — ${exp} expected, ${rcv} received, ${A.shp} shipped`
    +(A.away?`, ${A.away} under another SKU`:'')+(A.held?`, ${A.held} held back`:'');
  /* b713 (Jack, 28 Dec: "has that gone?"): 3 Philips heads marked sent were on no Amazon shipment, and the row was
     about to clear itself that night. Nothing leaves the sheet while Amazon's copy of the shipment is short of it. */
  const _na=typeof notOnAmazon==='function'?notOnAmazon(r):0;
  if(_na)return `${_na} not on Amazon’s shipment. Check the shelf`;
  /* a row closed off with everything gone elsewhere has no send of its own — it
     finished when it was settled */
  const m=sentMoment(r)||((allAway&&r.resolution&&r.resolution.settled&&r.resolution.settled.at)?new Date(r.resolution.settled.at):null);
  if(!m)return 'no sent date recorded';
  const need=parseInt(AC.hours)||48;
  const done=workHoursSince(m);
  if(done<need){
    const left=need-done;
    return `${left} working hour${left===1?'':'s'} to go`;
  }
  return null;
}
const acReady=()=>rows.filter(r=>!r.archived&&acHold(r)===null);
/* only worth showing a reason on rows that are otherwise finished — every
   In-Transit row saying "not sent to Amazon yet" would be noise */
function acNearly(r){
  if(!r||r.archived||r.status!=='Sent to Amazon')return null;
  const h=acHold(r);
  return h==='already archived'?null:h;
}

/* ── settings, shared so one machine cannot disagree with another ── */
async function acLoad(){
  try{
    const r=await sb.from('app_settings').select('value').eq('key','auto_clear').maybeSingle();
    if(r&&r.data&&r.data.value){
      const v=JSON.parse(r.data.value);
      if(v&&typeof v==='object')AC=Object.assign({},AC_DEF,v);
    }
  }catch(e){console.warn('[autoclear] load',e);}
}
async function acSave(){
  try{
    await sb.from('app_settings').upsert({key:'auto_clear',value:JSON.stringify(AC)},{onConflict:'key'});
  }catch(e){console.warn('[autoclear] save',e);}
}
function acSet(k,v){
  AC[k]=v;acSave();
  try{acPaintCard();acPaintChip();}catch(e){}
  try{renderPrep&&renderPrep();}catch(e){}
}

/* ── the sweep ── */
/* Once a day, at 8pm UK — or the first moment after 8pm that somebody has the
   app open, because at 8pm on a Sunday nobody does. lastRun is stored with the
   setting, not per browser, so three open tabs still means one sweep. */
function acDue(){
  if(!AC.on)return false;
  if(AC.lastRun===ukToday())return false;
  const w=ukWall();
  const[hh,mm]=String(AC.at||'20:00').split(':').map(Number);
  /* `hh||20` would read midnight as eight in the evening — zero is falsy */
  const H=Number.isFinite(hh)?hh:20,M=Number.isFinite(mm)?mm:0;
  return (w.getHours()*60+w.getMinutes())>=(H*60+M);
}
async function acSweep(manual){
  if(!manual&&!acDue())return;
  /* a laptop open for days holds an old copy — Jack switching it off, or
     another laptop having swept already, must count (13 Oct 2026) */
  if(!manual){try{await acLoad();}catch(e){}if(!acDue())return;}
  const today=ukToday();
  /* claim the day BEFORE doing the work, so two tabs cannot both sweep */
  if(!manual){
    AC.lastRun=today;
    await acSave();
  }
  /* a row someone is in the middle of is left where it is and picked up
     tomorrow — rows vanishing under the cursor is how people stop trusting it */
  const busy=new Set();
  try{
    const ae=document.activeElement;
    const tr=ae&&ae.closest?ae.closest('tr[id^="row-"]'):null;
    if(tr)busy.add(tr.id.replace('row-',''));
    (typeof getSelectedRows==='function'?getSelectedRows():[]).forEach(id=>busy.add(String(id)));
  }catch(e){}
  try{await shipPastLoad();}catch(e){}
  const go=acReady().filter(r=>!busy.has(String(r.id))&&!busy.has(String(r.uuid)));
  if(!go.length){if(manual)toast('Nothing is ready to clear yet');return;}
  const ids=[];
  go.forEach(r=>{r.archived=true;if(r.uuid)ids.push(r.uuid);});
  _acLastBatch=go.map(r=>r.uuid||String(r.id));
  try{renderPrep();}catch(e){}
  if(ids.length){
    const res=await _chunkedUpdate('prep_rows',{archived:true},ids);
    if(res&&res.error){
      go.forEach(r=>{r.archived=false;});_acLastBatch=[];
      try{renderPrep();}catch(e){}
      toast('Auto-clear failed: '+res.error.message,'er');return;
    }
  }
  logAudit('Rows auto-cleared',
    `${go.length} finished row${go.length===1?'':'s'} archived after ${AC.hours} working hours — `
    +go.slice(0,8).map(r=>r.sku||r.asin||r.id).join(', ')+(go.length>8?` +${go.length-8} more`:''));
  acBar(go.length);
}
/* what happened, and the way back */
function acBar(n){
  const host=document.getElementById('acBar');if(!host)return;
  host.innerHTML=`<span style="font-size:13px;font-weight:800;color:var(--text);">${n} finished row${n===1?'':'s'} cleared</span>
    <span style="font-size:12.5px;color:var(--text2);">archived after ${AC.hours} working hours — still on Shipments and under Show Archived</span>
    <button onclick="toggleArchivedView()" style="padding:3px 9px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:5px;font-size:11.5px;font-weight:700;cursor:pointer;">Show me</button>
    <button onclick="acUndo()" style="padding:3px 9px;background:var(--btn-red-bg);border:1px solid var(--btn-red-border);color:var(--btn-red-text);border-radius:5px;font-size:11.5px;font-weight:700;cursor:pointer;">Undo</button>
    <button onclick="document.getElementById('acBar').style.display='none'" title="Dismiss" style="background:none;border:none;color:var(--text3);cursor:pointer;font-size:14px;margin-left:auto;">&#10005;</button>`;
  host.style.display='flex';
}
async function acUndo(){
  if(!_acLastBatch.length){toast('Nothing to undo','er');return;}
  const back=rows.filter(r=>_acLastBatch.includes(r.uuid||String(r.id)));
  back.forEach(r=>{r.archived=false;});
  const ids=back.map(r=>r.uuid).filter(Boolean);
  if(ids.length){
    const res=await _chunkedUpdate('prep_rows',{archived:false},ids);
    if(res&&res.error){toast('Undo failed: '+res.error.message,'er');return;}
  }
  logAudit('Auto-clear undone',`${back.length} row${back.length===1?'':'s'} put back on the prep sheet`);
  _acLastBatch=[];
  const host=document.getElementById('acBar');if(host)host.style.display='none';
  renderPrep();
  toast(`✓ ${back.length} row${back.length===1?'':'s'} back on the sheet`);
}

/* the filter chip — so "why is that still there" has an answer on screen */
function toggleReadyFilter(){
  _readyFilterActive=!_readyFilterActive;
  if(_readyFilterActive){
    if(_issuesFilterActive)toggleIssuesFilter();
    if(_lateFilterActive)toggleLateFilter();
  if(_ssFilterActive)toggleSubSaveFilter();
    _readyFilterActive=true;
  }
  acPaintChip();
  renderPrep();
}
function acPaintChip(){
  const b=document.getElementById('showReadyBtn');if(!b)return;
  const n=acReady().length;
  b.textContent=_readyFilterActive?`Ready to clear ${n} ✓`:`Ready to clear ${n}`;
  b.style.display=(n||_readyFilterActive)?'':'none';   /* b713: a button that says 0 is only in the way */
  b.style.background=_readyFilterActive?'rgba(74,222,128,.32)':'rgba(74,222,128,.13)';
  b.style.borderColor=_readyFilterActive?'#4ade80':'rgba(74,222,128,.4)';
  b.title=AC.on
    ?`These go automatically at ${AC.at} UK, once they have had ${AC.hours} working hours`
    :'Auto-clear is switched off in Settings — nothing goes on its own';
}

/* checked when the app opens, then hourly; the once-a-day guard does the rest */
/* The off switch. If this misbehaves at seven on a Monday morning somebody
   needs to stop it without waiting for a new build. */
function acPaintCard(){
  const c=document.getElementById('acCard');if(!c)return;
  const n=(typeof rows!=='undefined')?acReady().length:0;
  c.innerHTML=`
    <div style="font-size:12px;font-weight:800;color:var(--text2);margin-bottom:4px;">Clear finished rows off the prep sheet</div>
    <div style="font-size:11.5px;color:var(--text3);line-height:1.55;margin-bottom:12px;">
      A row is archived once it has gone to Amazon, the numbers all agree, it has a shipment ID and
      nothing is outstanding on it. Weekends do not count toward the wait. S&amp;S rows never clear, and
      neither does anything with an issue. Archived is not deleted — the rows stay on Shipments and
      under Show Archived.</div>
    <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text);cursor:pointer;margin-bottom:12px;">
      <input type="checkbox" ${AC.on?'checked':''} onchange="acSet('on',this.checked)" style="cursor:pointer;">
      <b>Clear them automatically</b></label>
    <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:end;">
      <div><div style="font-size:11px;color:var(--text3);margin-bottom:3px;">Wait this many working hours</div>
        <input class="fi-in" type="number" min="1" max="500" value="${AC.hours}" style="width:90px;font-size:12px;"
          onchange="acSet('hours',Math.max(1,parseInt(this.value)||48))"></div>
      <div><div style="font-size:11px;color:var(--text3);margin-bottom:3px;">Run at (UK time)</div>
        <input class="fi-in" type="time" value="${AC.at}" style="width:110px;font-size:12px;"
          onchange="acSet('at',this.value||'20:00')"></div>
      <button onclick="acSweep(true)" style="padding:6px 12px;background:var(--bg3);border:1px solid var(--border2);color:var(--text);border-radius:5px;font-size:12px;font-weight:700;cursor:pointer;">Run it now</button>
    </div>
    <div style="font-size:11px;color:var(--text3);margin-top:11px;">
      ${n} row${n===1?'':'s'} ready right now${AC.lastRun?` · last run ${esc(AC.lastRun)}`:' · has not run yet'}.
      It runs once a day, at the first moment after ${esc(AC.at)} that somebody has the app open.</div>`;
}
function acStart(){
  acLoad().then(()=>{
    try{acPaintChip();acPaintCard();}catch(e){}
    setTimeout(()=>{acSweep().catch(e=>console.warn('[autoclear]',e));},20000);
    setInterval(()=>{acSweep().catch(e=>console.warn('[autoclear]',e));},3600000);
  });
}

/* Clear a batch of rows that were sorted before the app existed. Archives them
   — off Sarah's Admin (it skips archived rows) and off the active Prep Sheet —
   with a real resolution attached so the history says what happened. Nothing is
   deleted, the rows stay under Show Archived, and Undo puts them straight back. */
const _isJack=()=>/^jack/i.test(String(window.currentUserName||'').trim());
/* rows cleared as "sorted outside the app" — off the Prep Sheet for good */
/* Rows the Prep Sheet should never show: cleared pre-app history, and gated
   stock Jack has taken onto his own plate (nobody else can act on it, so it
   only crowds the list). */
const _isClearedOld=r=>!!(r&&r.archived&&r.resolution&&r.resolution.what==='cleared-old');
/* Jack, 4 Sep: "why is this still on the Prep Sheet if I took it off both?"
   Because `r.jackGated` was invented in memory and there is NO `jack_gated`
   COLUMN on prep_rows — saveRow dropped it without a word, so the next load
   brought the row straight back. Same silent-failure class as the job bug.
   Nothing new is stored now: the CLAIM already records the truth (gated, owned
   by Jack, still open), so the Prep Sheet asks it. That survives any reload,
   resync or another machine, and undoing on Jack's page puts the row back on
   its own. Rebuilt once per render — not per row — so 1,300 rows stay cheap. */
let _gatedOffCache={ids:null,at:0};
function _gatedOffRowIds(){
  const now=Date.now();
  if(_gatedOffCache.ids&&now-_gatedOffCache.at<800)return _gatedOffCache.ids;
  const set=new Set();
  try{
    (typeof claims!=='undefined'?claims:[]).forEach(c=>{
      if(!c||c.archived)return;
      if((c.issT||'')!=='Gated')return;
      if((c.owner||'')!=='Jack'||c.sentToJack)return;   // hers, or waiting on him for her
      if(c.cst==='Resolved'||c.cst==='Closed')return;
      if(c.prepRowId)set.add(String(c.prepRowId));
    });
  }catch(e){}
  _gatedOffCache={ids:set,at:now};
  return set;
}
const _offPrepSheet=r=>{
  if(_isClearedOld(r))return true;
  if(!r)return false;
  const ids=_gatedOffRowIds();
  return ids.has(String(r.uuid||''))||ids.has(String(r.id||''));
};
/* Same job as the bulk button, for one row, from Sarah's Admin where he is
   actually looking at them. TEMPORARY — goes when the clear-out is done. */
/* Jack, 3 Sep: "no clear on this either" — the button only existed on transit
   rows, but plenty of his old ones are claims and Lavarion check-ins. Each
   closes through its own subsystem, so Clear does the right thing per type
   rather than one blunt archive. */
/* `D` belongs to the Lavarion closure and is NOT reachable from admin scope —
   reading it here threw. Kept in the same app_settings store as ROW_SEEN. */
let LAV_CLEARED={};
const lavCleared=()=>LAV_CLEARED;
async function clearOldClaim(id){
  if(!_isJack()){toast('Jack only','er');return;}
  const c=claims.find(x=>String(x.id)===String(id));if(!c)return;
  showConfirm('Clear this off the list?',
    `${c.prod||c.sku||'This claim'}\n\nClosed as sorted outside the app and archived. It leaves Sarah's Admin and the Claims list.\n\nNothing is deleted — the whole record is kept, and Undo puts it back.`,
    async()=>{
      const was={cst:c.cst,archived:c.archived,resolvedAt:c.resolvedAt};
      if(!c.log)c.log=[];
      c.log.push({t:getNowUK(),msg:'Cleared — sorted outside the app ('+_who()+')'});
      c.cst='Resolved';c.resolvedAt=todayISO();c.archived=true;
      try{await saveClaim(c);}catch(e){console.warn('[clearOld claim]',e);}
      try{renderAdmin();renderClaims();}catch(e){}
      try{logAudit('Old claim cleared',`${c.sku||c.sup||''} — sorted outside the app`);}catch(e){}
      toastUndo('Claim cleared',async()=>{
        c.cst=was.cst;c.archived=was.archived;c.resolvedAt=was.resolvedAt;
        try{await saveClaim(c);}catch(e){}
        try{renderAdmin();renderClaims();}catch(e){}
        toast('Put back','ok');});
    });
}
async function clearOldLav(key){
  if(!_isJack()){toast('Jack only','er');return;}
  /* a Lavarion shortage is recalculated from the check-ins every time, so
     "quiet" cannot be stored on it — the cleared keys are remembered instead */
  showConfirm('Clear this off the list?',
    `This supplier shortage is marked as sorted outside the app and leaves your page and Sarah's.\n\nThe check-in figures behind it are untouched — nothing is deleted, and Undo puts it back.`,
    async()=>{
      LAV_CLEARED[String(key)]={at:new Date().toISOString(),by:_who()};
      try{await _putSetting('lav_cleared',LAV_CLEARED);}catch(e){}
      try{renderAdmin();renderJack&&renderJack();}catch(e){}
      try{logAudit('Old supplier shortage cleared',String(key));}catch(e){}
      toastUndo('Shortage cleared',async()=>{
        delete LAV_CLEARED[String(key)];
        try{await _putSetting('lav_cleared',LAV_CLEARED);}catch(e){}
        try{renderAdmin();renderJack&&renderJack();}catch(e){}
        toast('Put back','ok');});
    });
}
async function clearOldRow(rid){
  if(!_isJack()){toast('Jack only','er');return;}
  const r=rows.find(x=>String(x.uuid)===String(rid)||String(x.id)===String(rid));
  if(!r){toast('Row not found','er');return;}
  showConfirm('Clear this off both sheets?',
    `${r.prod||r.sku||'This row'}\n\nMarked "Sorted outside the app" and archived. It leaves this page and the Prep Sheet, and a sync will not bring it back.\n\nNothing is deleted — it stays under Show Archived, and Undo puts it back.`,
    async()=>{
      const stamp=new Date().toISOString();
      const was={archived:r.archived,resolution:r.resolution,transitAction:r.transitAction};
      r.resolution={state:'approved',kind:'ops',what:'cleared-old',
        note:'Cleared from Admin — dealt with before PrepHub tracked it',
        by:_who(),at:stamp,approvedAt:stamp,filed:true};
      r.archived=true;r.transitAction='';
      try{renderAdmin();}catch(e){}try{renderPrep();}catch(e){}
      try{await saveRow(r);}catch(e){console.warn('[clearOld]',e);}
      try{logAudit('Old row cleared',`${r.sku||r.prod||''} — sorted outside the app`);}catch(e){}
      toastUndo(`${r.prod||r.sku||'Row'} cleared`,async()=>{
        r.archived=was.archived;r.resolution=was.resolution;r.transitAction=was.transitAction;
        try{renderAdmin();}catch(e){}try{renderPrep();}catch(e){}
        try{await saveRow(r);}catch(e){}
        toast('Put back','ok');
      });
    });
}
async function doBulkClearOld(){
  if(!/^jack/i.test(String(window.currentUserName||'').trim())){toast('Jack only','er');return;}
  const selIds=getSelectedRows();
  if(!selIds.length){toast('Tick the rows you want cleared first','er');return;}
  const selRows=selIds.map(id=>rows.find(x=>String(x.id)===String(id)||x.uuid===String(id))).filter(Boolean);
  if(!selRows.length){toast('No rows found','er');return;}
  const already=selRows.filter(r=>r.archived).length;
  const todo=selRows.filter(r=>!r.archived);
  if(!todo.length){toast('Those are already archived','er');return;}
  showConfirm('Clear these off both sheets?',
    `${todo.length} row${todo.length===1?'':'s'} will be marked "Sorted outside the app" and archived.${already?' ('+already+' already archived, skipped.)':''}\n\n`
    +'They come off Sarah\u2019s Admin and off the active Prep Sheet, and a sheet sync will not bring them back.\n\n'
    +'Nothing is deleted \u2014 they stay under Show Archived with their full history, and Undo puts them back.',
    async()=>{
      const btn=document.querySelector('[onclick="doBulkClearOld()"]');
      if(btn){btn.disabled=true;btn.textContent='Clearing…';}
      setSyncStatus('syncing');
      const stamp=new Date().toISOString();
      const ids=[];
      /* b665: what each row held before — Undo used to set resolution=null, wiping a live claim's chase log */
      const _was=new Map(todo.map(r=>[r,JSON.stringify({archived:!!r.archived,resolution:r.resolution==null?null:r.resolution,transitAction:r.transitAction||''})]));
      todo.forEach(r=>{
        r.resolution={state:'approved',kind:'ops',what:'cleared-old',
          note:'Cleared in bulk — this was dealt with before PrepHub tracked it',
          by:_who(),at:stamp,approvedAt:stamp,filed:true};
        r.archived=true;
        r.transitAction='';
        if(r.uuid)ids.push(r.uuid);
      });
      clearBulkSelect();
      renderPrep();try{renderAdmin();}catch(e){}try{renderDashboard();}catch(e){}
      const _ok=[];for(const r of todo){if(await _saveOk(r))_ok.push(r);}
      if(btn){btn.disabled=false;btn.textContent='Clear as sorted';}
      renderPrep();try{renderAdmin();}catch(e){}try{renderDashboard();}catch(e){}
      if(!_ok.length){toast('Didn\u2019t save — nothing was cleared. Check the connection and try again.','er');return;}
      try{logAudit('Old rows cleared',`${_ok.length} row${_ok.length===1?'':'s'} archived as sorted outside the app`);}catch(e){}
      setSyncStatus('synced');
      const _miss=todo.length-_ok.length;
      toastUndo(`${_ok.length} row${_ok.length===1?'':'s'} cleared${_miss?` — ${_miss} didn’t save, press again for those`:' — under Show Archived if you need them'}`,async()=>{
        let back=0;
        for(const r of _ok){const w=JSON.parse(_was.get(r));r.archived=w.archived;r.resolution=w.resolution;r.transitAction=w.transitAction;r._dirty=true;
          if(await _saveOk(r))back++;}
        renderPrep();try{renderAdmin();}catch(e){}
        toast(back===_ok.length?'Put back':`${back} put back — ${_ok.length-back} didn’t save, try Undo again from the row`,back===_ok.length?'ok':'er');
      });
    });
}
async function doBulkArchive(){
  const selIds=getSelectedRows(); // returns array of IDs
  if(!selIds.length){toast('No rows selected','er');return;}
  // Resolve IDs to actual row objects
  const selRows=selIds.map(id=>rows.find(x=>String(x.id)===String(id)||x.uuid===String(id))).filter(Boolean);
  const sentRows=selRows.filter(r=>r.status==='Sent to Amazon');
  const notSent=selRows.length-sentRows.length;
  if(!sentRows.length){toast('None of the selected rows are Sent to Amazon','er');return;}
  const msg=`Archive ${sentRows.length} Sent to Amazon row${sentRows.length!==1?'s':''}?${notSent>0?' ('+notSent+' non-sent rows skipped)':''}\n\nThis clears them off the prep sheet for good. They stay permanently on the Shipments page under their Shipment ID. (If you ever attached one by mistake, "Show Archived" can restore it — but you shouldn't normally need to.)`;
  showConfirm('Archive rows?',msg,async()=>{
    // Block UI during save so closing/refreshing mid-save can't corrupt data
    const archiveBtn=document.querySelector('[onclick="doBulkArchive()"]');
    if(archiveBtn){archiveBtn.disabled=true;archiveBtn.textContent='Archiving…';}
    setSyncStatus('syncing');
    // Mark archived + correct status locally first for instant UI update
    const ids=[];
    const _was=new Map(sentRows.map(r=>[r,r.status]));
    sentRows.forEach(r=>{
      r.archived=true;
      r.status='Sent to Amazon'; // ensure status is correct before saving
      if(r.uuid)ids.push(r.uuid);
    });
    clearBulkSelect();
    renderPrep();renderShipments&&renderShipments();renderDashboard&&renderDashboard();
    // Persist in a single batched update — archived AND status together
    if(ids.length){
      let res=await _chunkedUpdate('prep_rows',{archived:true,status:'Sent to Amazon'},ids);
      if(res.error&&_missingColInErr(res.error)==='archived'){
        _missingCols.add('archived');
        if(!_missingColWarned){_missingColWarned=true;toast('Add the "archived" column — see Settings → Database','er');}
        res={error:null};
      }
      if(res.error){
        setSyncStatus('error');
        sentRows.forEach(r=>{r.archived=false;r.status=_was.get(r);});renderPrep();try{renderShipments();renderDashboard();}catch(e){}   /* b713 */
        toast('Not archived, the rows are back: '+res.error.message,'er');
        if(archiveBtn){archiveBtn.disabled=false;archiveBtn.textContent='🗑 Archive Sent';}
        return;
      }
    }
    if(archiveBtn){archiveBtn.disabled=false;archiveBtn.textContent='🗑 Archive Sent';}
    setSyncStatus('synced');
    logAudit('Bulk archive',sentRows.length+' rows');
    toastUndo(`${sentRows.length} row${sentRows.length!==1?'s':''} archived`,async()=>{
      setSyncStatus('syncing');
      sentRows.forEach(r=>{r.archived=false;});
      renderPrep();renderShipments&&renderShipments();renderDashboard&&renderDashboard();
      const undoIds=sentRows.filter(r=>r.uuid).map(r=>r.uuid);
      if(undoIds.length&&!_missingCols.has('archived')){
        const res=await _chunkedUpdate('prep_rows',{archived:false},undoIds);
        if(res.error){setSyncStatus('error');toast('Undo save failed','er');return;}
      }
      setSyncStatus('synced');
      toast(`Archive undone — ${sentRows.length} row${sentRows.length!==1?'s':''} back`);
    });
  });
}

// Permanently remove a junk/demo row AND tombstone it so the sheet sync never
// re-adds it. Only callable for rows with no shipment and not marked sent (the
// button is hidden otherwise). Never touches the Shipments page.
function removeAndExcludeRow(){
  if(!editId){toast('No row selected','er');return;}
  const r=rows.find(x=>String(x.id)===String(editId)||x.uuid===String(editId));
  if(!r){toast('Row not found','er');return;}
  const hasShip=r.shipId||(r.allShipIds||[]).length||(r.shipSegments||[]).length;
  if(hasShip||r.sent==='Yes'||r.status==='Sent to Amazon'){toast('This row has a shipment or is marked sent — can’t exclude it here','er');return;}
  showConfirm('Remove & exclude from sync?',
    `Permanently remove "${r.sku}" and stop it syncing back from the sheet. The record is gone for good (you can re-allow it later in Settings → Excluded from Sync). This does not affect the Shipments page.`,
    async()=>{
      const syncId=r.sheetSyncId||((r.sku||'')+'|'+((r.oid||'').trim()||'nooid'));
      if(!_syncExcluded.some(x=>_exId(x)===syncId)){_syncExcluded.push({syncId,sku:r.sku||'',asin:r.asin||'',prod:r.prod||'',oid:(r.oid||'').trim()});await saveSyncExcluded();}
      let _dOk=true;try{_dOk=(await deleteRow(r))!==false;}catch(e){_dOk=false;}
      if(!_dOk){toast('Not removed. Check the connection and try again.','er');return;}
      rows=rows.filter(x=>x!==r);
      editId=null;
      cm('addModal');
      renderPrep();
      if(typeof renderShipments==='function')renderShipments();
      if(typeof renderDashboard==='function')renderDashboard();
      toast('Row removed & excluded from sync');
      logAudit('Row removed & excluded from sync',`${r.sku} (${syncId})`);
    }
  );
}

function deleteEditRow(){
  if(!editId){toast('No row selected','er');return;}
  const r=rows.find(x=>String(x.id)===String(editId)||x.uuid===String(editId));
  if(!r){toast('Row not found','er');return;}
  showConfirm('Delete this row?',
    `Permanently delete "${r.sku}" from the prep sheet. This cannot be undone.`,
    async()=>{
      if((await deleteRow(r))===false){toast('Not deleted. Check the connection and try again.','er');return;}   /* b713: it said "Row deleted" either way */
      rows=rows.filter(x=>!((r.uuid&&x.uuid===r.uuid)||String(x.id)===String(editId)||x.uuid===String(editId)));
      editId=null;
      cm('addModal');
      renderPrep();
      toast('Row deleted');
      logAudit('Row deleted',r.sku);
    }
  );
}

function saveRowForm(sure){
  const dv=document.getElementById('f-date').value;
  let df='';if(dv){const p=dv.split('-');df=`${p[2].padStart(2,'0')}/${p[1].padStart(2,'0')}`;}
  const sentVal=document.getElementById('f-sent').value;
  const existing=editId?rows.find(x=>String(x.id)===String(editId)||x.uuid===String(editId)):null;
  const r={
    /* Client-minted uuid on NEW rows: the insert carries it, so the realtime
       echo dedupes by uuid even while the insert response is still in flight.
       _minted routes saveRow straight to insert (no pointless 0-match update). */
    uuid:existing?.uuid||(window.crypto&&crypto.randomUUID?crypto.randomUUID():undefined),
    _minted:!existing&&!!(window.crypto&&crypto.randomUUID),
    id:existing?existing.id:++nid,date:df,
    oid:document.getElementById('f-oid').value,
    sup:document.getElementById('f-sup').value,
    acct:(document.getElementById('f-acct')||{}).value||'',
    prod:document.getElementById('f-prod').value,
    asin:document.getElementById('f-asin').value,
    ean:((document.getElementById('f-ean')||{}).value||'').replace(/[\s-]/g,''),   /* "0 619659 204853" → 0619659204853 */
    dg:document.getElementById('f-dg').value,
    sku:document.getElementById('f-sku').value,
    vat:(document.getElementById('f-vat')||{}).value||'',
    sas:document.getElementById('f-sas').value||`https://sas.selleramp.com/sas/lookup?SasLookup%5Bsearch_term%5D=${document.getElementById('f-asin').value}`,
    exp:parseInt(document.getElementById('f-exp').value)||0,
    aqty:parseInt(document.getElementById('f-aqty').value)||0,
    bun:document.getElementById('f-bun').value,
    /* a number box cannot show the sheet's "N/A", so a blank box keeps what was there */
    bqty:(v=>(v===''&&existing&&!/^\d+$/.test(String(existing.bqty==null?'':existing.bqty)))?existing.bqty:v)(document.getElementById('f-bqty').value),
    subSave:(document.getElementById('f-subSave')||{}).value||'No',
    status:document.getElementById('f-status').value,
    rcvd:parseInt(document.getElementById('f-rcvd').value)||0,
    issueType:document.getElementById('f-issueType').value,
    issueQty:parseInt(document.getElementById('f-issueQty').value)||0,
    ship:parseInt(document.getElementById('f-ship').value)||0,
    sent:sentVal,
    /* 14 Oct 2026: a Part Sent row has a send date while "Sent to Amazon?" still
       says No — and every save of this form wiped that date. It is only cleared
       when someone actually changes Sent from Yes to No. */
    sentDate:sentVal==='Yes'?(existing?.sentDate||todayISO()):((existing&&existing.sent==='Yes')?'':(existing?.sentDate||'')),
    reimb:document.getElementById('f-reimb').value,
    pri:document.getElementById('f-pri').value,
    notes:document.getElementById('f-notes').value,
    vaNote:(document.getElementById('f-vaNotes')||{}).value||'',
    expectedDelivery:(document.getElementById('f-expectedDelivery')||{}).value||'',
    sheetRow:(document.getElementById('f-sheetRow')||{}).value||'',
    shipId:document.getElementById('f-shipId').value,
    createdAt:existing?.createdAt||getNowUK(),
    createdISO:existing?.createdISO||todayISO(),
    importedFrom:existing?.importedFrom||'',
    shipType:existing?.shipType||'',
    // Carry the shipment-split data across the edit so it isn't wiped.
    shipSegments:existing?.shipSegments?existing.shipSegments.slice():[],
    allShipIds:existing?.allShipIds?existing.allShipIds.slice():[],
  };
  if(!r.sku||!r.sup){toast('SKU and Supplier required','er');return;}
  if(existing&&_editSnap&&_editSnap.id===String(editId)){
    const moved=_sentOut(existing)!==_editSnap.sent;   /* sent (or taken back) on another laptop since this opened */
    const live=['status','rcvd','ship','shipId','sent'];
    Object.entries(_EDIT_F).forEach(([k,f])=>{const el=document.getElementById(f);
      if(!el||existing[k]===undefined)return;
      if(el.value===_editSnap.v[f]||(moved&&live.includes(k)))r[k]=existing[k];});
    r.sentDate=r.sent==='Yes'?(existing.sentDate||todayISO()):(existing.sent==='Yes'?'':(existing.sentDate||''));
    if(moved)toast('Someone changed what was sent on this row while it was open. Their shipment is kept, and your other edits are saved.');
  }
  /* b712: the same question as the sheet. Cancel leaves the form open as it was */
  if(sure!==true&&_askOver({rcvd:existing?existing.rcvd:0,exp:r.exp,cancelledQty:existing?existing.cancelledQty:0,sku:r.sku},parseInt(r.rcvd)||0,()=>saveRowForm(true)))return;
  // Reconcile segments with any manual ship/shipId changes made in the form.
  (function reconcileSegs(){
    const segs=normaliseSegments(r);
    if(segs.length<=1){
      // Simple row: rebuild a single segment from the (possibly edited) fields.
      if((r.ship||0)>0&&r.shipId){
        r.shipSegments=[{shipId:r.shipId,units:r.ship,date:_segDateFor(r,r.shipId),type:r.shipType||'Standard'}];
        r.allShipIds=[r.shipId];
      }else{
        r.shipSegments=[];r.allShipIds=r.shipId?[r.shipId]:[];
      }
    }else{
      // Split row: keep the split as-is, but if the form's total ship differs,
      // trust the segments (source of truth) and snap ship back to their sum.
      r.ship=segs.reduce((a,s)=>a+(s.units||0),0);
      r.shipSegments=segs;
      r.allShipIds=[...new Set(segs.map(s=>s.shipId))];
      if(!segs.some(s=>s.shipId===r.shipId))r.shipId=segs[segs.length-1].shipId;
    }
  })();
  const wasEdit=!!editId;
  /* This form rebuilds the row from its own fields, so anything NOT on the
     form was being wiped by a save — the whole case file and its log, the
     triage answers, the cancelled quantity, the sheet link, even the archive
     flag (which quietly resurrected finished rows onto the live sheet).
     Correcting a supplier's spelling must not delete a fortnight of chasing. */
  if(existing)['resolution','qtyFix','cancelledQty','delivered','wrongSku','archived',
    'sheetSyncId','sheetRow','importedFrom','expectedDelivery','chaseSnoozeUntil',
    'transitAction','notesBy','notesAt','vaNote','vaNoteBy','vaNoteAt','allShipIds','shipSegments','sentAt',
    /* 14 Oct 2026: not on the form, so a save re-stamped "received at" as NOW —
       restarting the part-arrived clock on every edit */
    'rcvdAt']
    .forEach(k=>{if(!(k in r)&&existing[k]!==undefined)r[k]=existing[k];});
  if(existing&&String(r.vaNote||'').trim()!==String(existing.vaNote||'').trim()){
    r.vaNoteBy=String(r.vaNote||'').trim()?_who():'';r.vaNoteAt=String(r.vaNote||'').trim()?new Date().toISOString():'';}
  /* The form rebuilds received and shipped as two independent boxes with no
     relationship between them, so clearing one while the other held units
     saved the impossible state — and reconcileSegs then rebuilt the segments
     from the surviving figure, making it look deliberate. */
  if(existing&&_sentOut(existing)>0&&(parseInt(r.rcvd)||0)<_sentOut(existing)){
    _blockRcvdBelowSent(existing,r.rcvd);
    return;
  }
  if((parseInt(r.ship)||0)>(parseInt(r.rcvd)||0)){
    const _wasR=parseInt(r.rcvd)||0;
    r.rcvd=parseInt(r.ship)||0;
    try{logAudit('Received corrected to match what shipped',
      `${r.sku||''} — was ${_wasR}, now ${r.rcvd} (row edit)`);}catch(e){}
  }
  /* the rebuilt row keeps the old one's "what the database holds", so the save
     sends only the fields that changed — not the whole row from this form */
  if(existing&&existing._base&&typeof _setBase==='function')_setBase(r,existing._base);
  if(editId){const i=rows.findIndex(x=>(r.uuid&&x.uuid===r.uuid)||String(x.id)===String(editId)||x.uuid===String(editId));if(i>=0)rows[i]=r;else{toast('Row not found','er');return;}}
  else rows.push(r);
  editId=null;
  _editSnap=null;
  r._dirty=true;
  (wasEdit?_saveOk(r):saveRow(r)).then(ok=>{if(ok===false)renderPrep();else toast(wasEdit?'Row updated ✓':'Row added ✓');});
  if(!wasEdit)ensureRowEan(r);   // new row → auto-fetch its EAN (cached per ASIN)
  cm('addModal');renderPrep();
}

/* ── b710: BOOKING IN VIEW ── just what is needed to open a box and count it. Shipment ID, notes, transit and edit are
   one press away; a note on a line still shows, under the product. Remembered on this laptop. */
function bkViewPaint(){
  const on=lsGet('prep_bkview')==='1',p=document.getElementById('page-prep'),b=document.getElementById('bkViewBtn');
  if(p)p.classList.toggle('bkView',on);
  if(b){b.textContent=on?'Full sheet':'Booking in';b.classList.toggle('on',on);
    b.title=on?'Show every column again':'Only the columns you need to open a box and count it';}
}
function bkViewToggle(){lsSet('prep_bkview',lsGet('prep_bkview')==='1'?'0':'1');bkViewPaint();}
/* counted in today, still here, on no shipment: one press ticks them for the shipment. A press, not by itself, so
   nothing is ever ticked that nobody asked for — ticks live on until they are used. */
function _cntToday(){return rows.filter(r=>r&&!r.archived&&!_offPrepSheet(r)&&_inToday(r)>0&&remainingToShip(r)>0);}
function cntTodayPaint(){
  const b=document.getElementById('cntTodayBtn');if(!b)return;
  const n=_cntToday().filter(r=>!_selectedIds.has(r.uuid||r.id)).length;
  b.style.display=n?'':'none';b.textContent=`Tick counted today · ${n}`;
}
function cntTodayTick(){
  const L=_cntToday();if(!L.length){cntTodayPaint();return;}
  const ids=new Set(L.map(r=>r.uuid||r.id)),before=[..._selectedIds].filter(x=>!ids.has(x)).length;
  prepShowEverything();
  const st=document.getElementById('prepStF');if(st)st.value='__inToday';   /* so what is ticked is what is on screen */
  ids.forEach(x=>_selectedIds.add(x));filterPrep();updateBulkUI();
  const u=L.reduce((a,r)=>a+remainingToShip(r),0);
  toast(`${L.length} line${L.length===1?'':'s'} ticked, ${fmt(u)} unit${u===1?'':'s'}`+(before?`. ${before} you ticked earlier ${before===1?'is':'are'} still ticked too`:''));
}
