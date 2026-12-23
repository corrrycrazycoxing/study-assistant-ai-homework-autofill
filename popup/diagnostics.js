'use strict';
const $=id=>document.getElementById(id), D=StudyDiagnostics;
const READ_LIMIT=800000;
let generation=0, prepared=false, draft=null, canvasOrigins=[];

function invalidate(){
  generation++;
  prepared=false;
  $('review').hidden=true;
  $('preview').value='';
  $('reviewed').checked=false;
  $('download').disabled=true;
}
function acknowledged(){
  $('download').disabled=!prepared||!$('reviewed').checked;
}
async function refresh(){
  invalidate();
  const request=generation, preferred=$('source').value||String(draft?.tab??'');
  try{
    const {canvasOrigins:configured=[]}=await chrome.storage.sync.get('canvasOrigins');
    const tabs=(await chrome.tabs.query({})).filter(tab=>D.platform(tab.url,configured));
    if(request!==generation)return;
    canvasOrigins=configured;
    $('source').replaceChildren();
    const placeholder=document.createElement('option');
    placeholder.value='';
    placeholder.textContent='Choose a supported tab';
    $('source').append(placeholder);
    for(const tab of tabs){
      const option=document.createElement('option');
      option.value=String(tab.id);
      option.textContent=(tab.title||D.platform(tab.url,canvasOrigins)).slice(0,140);
      $('source').append(option);
    }
    $('source').value=tabs.some(tab=>String(tab.id)===preferred)?preferred:'';
    $('status').textContent=tabs.length?'Choose the affected tab, then prepare a report.':'No supported tabs are open. Open the affected page and refresh the list.';
  }catch{
    if(request===generation)$('status').textContent='Could not list tabs. Reload the extension and reopen this report.';
  }
}

async function inspectTab(tabId,states,includeContent){
  const inject=target=>chrome.scripting.executeScript({target, files:['shared/diagnostics.js']});
  const read=target=>chrome.scripting.executeScript({
    target,
    func:options=>globalThis.StudyDiagnostics.capture(options),
    args:[{includeContent,canvasOrigins}]
  });
  let loaded, partial=false;
  try{
    loaded=await inject({tabId,allFrames:true});
  }catch{
    // Some publishers embed third-party content without site access. Retry
    // only the top frame and the known assignment documents in this tab.
    partial=true;
    const known=[...new Set(states.map(state=>state.documentId).filter(id=>typeof id==='string'))].slice(0,11);
    const targets=[{tabId,frameIds:[0]},...known.map(id=>({tabId,documentIds:[id]}))];
    const settled=await Promise.allSettled(targets.map(inject));
    loaded=settled.flatMap(result=>result.status==='fulfilled'?result.value:[]);
  }
  const documents=[...new Set(loaded.map(frame=>frame.documentId).filter(id=>typeof id==='string'))].slice(0,12);
  const results=await Promise.allSettled(documents.map(id=>read({tabId,documentIds:[id]})));
  const frames=results.flatMap(result=>result.status==='fulfilled'?result.value:[]).filter(frame=>frame.result);
  return {frames,incomplete:partial||loaded.length>12||results.some(result=>result.status==='rejected')};
}

async function prepare(){
  invalidate();
  const request=generation, tabId=Number($('source').value), includeContent=$('content').checked;
  if(!$('source').value||!Number.isInteger(tabId)){
    $('status').textContent='Choose an assignment tab first.';
    return;
  }
  $('prepare').disabled=true;
  try{
    const tab=await chrome.tabs.get(tabId), platform=D.platform(tab.url,canvasOrigins);
    if(!platform)throw Error('The selected tab no longer shows a supported site.');
    if(request!==generation)return;
    $('status').textContent='Reading the selected tab’s visible question controls…';
    const [{pageStates={} },sync]=await Promise.all([
      chrome.storage.session.get('pageStates'),
      chrome.storage.sync.get(['platformSettings','pacingSettings','aiModel'])
    ]);
    const recent=Object.values(pageStates).filter(page=>page.tab===tabId&&Date.now()-page.updated<12000);
    const {frames,incomplete}=await inspectTab(tabId,recent,includeContent);
    if((await chrome.tabs.get(tabId)).url!==tab.url)throw Error('The tab navigated during capture. Pause Auto and prepare again.');
    if(request!==generation)return;
    const documents=new Set(frames.map(frame=>frame.documentId).filter(Boolean));
    const pages=recent.slice(0,12).map(page=>D.state(page,includeContent&&documents.has(page.documentId)));
    const report={
      schema:'study-assistant-diagnostic',
      schemaVersion:1,
      extension:{version:chrome.runtime.getManifest().version,build:globalThis.StudyBuild?.id||'unknown'},
      browser:{chromeMajor:Number(navigator.userAgent.match(/(?:Chrome|Chromium)\/(\d+)/)?.[1])||null},
      platform,
      includesQuestionContent:includeContent,
      settings:D.settings(sync,recent.find(page=>documents.has(page.documentId))?.platform||platform),
      recentStages:draft?.tab===tabId?draft.events:[],
      states:pages,
      frames:frames.map((frame,index)=>({frame:index+1,...frame.result})),
      limitations:['Automatic redaction cannot identify every private detail. Review the export before sharing.']
    };
    if(incomplete)report.limitations.push('Some frames were inaccessible, changed during capture or exceeded the frame limit.');
    if(!report.frames.some(frame=>frame.rootFound))report.limitations.push('No recognized question region was captured. Open the affected question and check extension site access if you need its structure.');
    const json=JSON.stringify(report,null,2);
    if(json.length>READ_LIMIT)throw Error('Report exceeded the size limit. Turn off question content or open a single question.');
    $('preview').value=json;
    $('review').hidden=false;
    prepared=true;
    $('status').textContent='Report ready. Review the preview before downloading.';
    acknowledged();
  }catch(error){
    if(request===generation)$('status').textContent='Could not prepare report. '+D.redact(error.message,400);
  }finally{
    $('prepare').disabled=false;
  }
}

$('source').onchange=invalidate;
$('content').onchange=invalidate;
$('refresh').onclick=refresh;
$('prepare').onclick=prepare;
$('reviewed').onchange=acknowledged;
$('preview').oninput=()=>{$('reviewed').checked=false;acknowledged();};
$('download').onclick=()=>{
  if(!prepared||!$('reviewed').checked)return;
  try{
    const content=$('preview').value, report=JSON.parse(content);
    if(content.length>READ_LIMIT||report?.schema!=='study-assistant-diagnostic'||report.schemaVersion!==1)throw Error();
    const url=URL.createObjectURL(new Blob([content],{type:'application/json'}));
    const anchor=document.createElement('a');
    anchor.href=url;
    anchor.download='study-assistant-diagnostic.json';
    anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    $('status').textContent='Report downloaded. You can attach it to your issue.';
  }catch{
    $('status').textContent='Keep the preview as valid diagnostic JSON within the size limit.';
  }
};
(async()=>{
  const key=location.hash.slice(1);
  if(/^studyDiagnosticDraft:[\da-f-]{36}$/.test(key)){
    try{
      const {[key]:value}=await chrome.storage.session.get(key);
      await chrome.storage.session.remove(key);
      if(value&&Date.now()-value.created<300000)draft=value;
    }catch{}
  }
  await refresh();
})();
