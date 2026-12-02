(() => {
  const el=id=>document.getElementById(id),tab=Number(new URL(location.href).searchParams.get('tab'));
  const send=(type,more={})=>chrome.runtime.sendMessage({type,...more});
  let reports=[],active=null,selected='',loading=false;
  const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const stamp=value=>new Date(value).toLocaleString();
  function openButton(report,question){const button=node('button','Open question');button.onclick=async()=>{button.disabled=true;try{const result=await send('mindtapInspectReopen',{report:report.id,guid:question.guid});if(!result?.received)throw Error(result?.error||'Question could not be opened.');el('status').textContent='Opening the assignment and locating '+question.title+' using fresh native links. The receipt keeps the exact part below.';}catch(error){el('status').textContent=error.message;}finally{button.disabled=false;}};return button;}
  function receipt(report,question,parts=question.parts){
    const article=node('article');article.append(node('h3',question.title+(question.step?' · '+question.step:'')),node('p','Question ID '+question.guid+' · '+stamp(question.capturedAt),'muted'),node('p',question.question,'prompt'),openButton(report,question));
    for(const part of parts){const box=node('div');box.append(node('h4',part.label+' · Part '+part.part),node('p',part.prompt,'prompt'),node('p','Reader: '+(part.types.join(', ')||'unclassified'),'muted'));for(const issue of part.issues)box.append(node('p',issue,'issue'));article.append(box);}
    for(const limit of question.limitations)article.append(node('p',limit,'issue'));return article;
  }
  function renderReport(){
    const report=reports.find(item=>item.id===selected)||reports[0];el('integrations').replaceChildren();el('receipts').replaceChildren();el('export').disabled=!report;
    if(!report){el('summary').textContent='No scans yet. Open an Aplia assignment and choose Scan current assignment.';return;}
    selected=report.id;el('reports').value=selected;
    const missing=report.questions.flatMap(q=>q.parts.filter(part=>part.issues.length).map(part=>({q,part}))),limited=report.questions.filter(q=>q.limitations.length);
    el('summary').textContent=report.assignment+' · '+report.questions.length+' / '+(report.total??'?')+' questions inspected · '+missing.length+' parts needing integration or review · '+limited.length+' questions with coverage limits · Build '+report.build;
    const groups=new Map();for(const {q,part} of missing)for(const issue of part.issues){if(!groups.has(issue))groups.set(issue,[]);groups.get(issue).push({q,part});}
    if(!groups.size)el('integrations').append(node('p',report.questions.length?'No missing integrations identified in the inspected visible parts. Check coverage limits below; this does not certify uninspected steps.':'No question receipts yet.'));
    for(const [issue,entries] of groups){const details=node('details'),summary=node('summary',issue+' · '+entries.length+' part(s)');details.append(summary);for(const {q,part} of entries)details.append(receipt(report,q,[part]));el('integrations').append(details);}
    if(limited.length){const details=node('details');details.append(node('summary','Coverage limits · '+limited.length+' question(s)'));for(const q of limited)details.append(receipt(report,q));el('integrations').append(details);}
    for(const q of report.questions)el('receipts').append(receipt(report,q));
  }
  async function refresh(){
    if(loading)return;loading=true;
    try{const result=await send('mindtapInspectStatus');if(!result?.received)throw Error(result?.error||'Could not load reports.');reports=result.reports;active=result.run;el('reports').replaceChildren(...reports.map(report=>{const option=node('option',stamp(report.startedAt)+' · '+report.assignment);option.value=report.id;return option;}));renderReport();const latest=reports.find(report=>report.id===active?.id)||reports.find(report=>report.id===selected)||reports[0];el('status').textContent=latest?.status||'Ready to scan the current MindTap assignment.';el('progress').max=active?.total||latest?.total||1;el('progress').value=active?.index||latest?.questions.length||0;el('stop').disabled=!active;el('start').disabled=!!active||!el('ack').checked||!Number.isInteger(tab)||tab<=0;}catch(error){el('status').textContent=error.message;}finally{loading=false;}
  }
  el('reports').onchange=()=>{selected=el('reports').value;renderReport();};
  el('ack').onchange=async()=>{await chrome.storage.local.set({mindtapInspectionAcknowledged:el('ack').checked});el('start').disabled=!!active||!el('ack').checked||tab<=0;};
  el('start').onclick=async()=>{el('start').disabled=true;try{const result=await send('mindtapInspectStart',{tab,acknowledged:el('ack').checked});if(!result?.received)throw Error(result?.error||'Scan could not start.');selected=result.id;await refresh();}catch(error){el('status').textContent=error.message;el('start').disabled=!el('ack').checked;}};
  el('stop').onclick=async()=>{const result=await send('mindtapInspectStop');if(!result?.received)el('status').textContent=result?.error||'Could not stop scan.';else await refresh();};
  el('refresh').onclick=refresh;
  el('export').onclick=()=>{const report=reports.find(item=>item.id===selected)||reports[0];if(!report)return;const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='mindtap-question-receipts-'+report.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  chrome.storage.local.get('mindtapInspectionAcknowledged').then(data=>{el('ack').checked=data.mindtapInspectionAcknowledged===true;el('walkthrough').open=!el('ack').checked;refresh();});
  setInterval(()=>{if(active)refresh();},2000);
})();
