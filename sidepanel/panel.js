'use strict';
const $=id=>document.getElementById(id);let selected=null,snapshot=null,polling=false,busy=false,lastTarget=null;
const send=m=>chrome.runtime.sendMessage(m);
const installedVersion=chrome.runtime.getManifest().version;
const releaseApi='https://api.github.com/repos/corrrycrazycoxing/study-assistant-ai-homework-autofill/releases/latest';
const releaseStatus=$('version-status');
$('installed-version').textContent=installedVersion;
$('build-status').textContent='Build '+(globalThis.StudyBuild?.id||'unknown');
function versionParts(value){return /^\d+\.\d+\.\d+$/.test(value)?value.split('.').map(Number):null;}
function newerVersion(latest,current){const a=versionParts(latest),b=versionParts(current);return !!a&&!!b&&a.some((part,index)=>part>b[index]&&a.slice(0,index).every((prior,i)=>prior===b[i]));}
async function checkReleaseVersion(force=false){
 try{
  const {releaseVersionCache:cached}=await chrome.storage.local.get('releaseVersionCache');
  let latest=cached?.version;
  if(force||!versionParts(latest)||Date.now()-cached.checkedAt>6*60*60*1000){
   const response=await fetch(releaseApi,{headers:{Accept:'application/vnd.github+json'}});
   if(!response.ok)throw Error('release lookup failed');
   const data=await response.json();latest=String(data.tag_name||'').replace(/^v/,'');
   if(!versionParts(latest))throw Error('invalid release version');
   await chrome.storage.local.set({releaseVersionCache:{version:latest,checkedAt:Date.now()}});
  }
  const available=newerVersion(latest,installedVersion);
  releaseStatus.textContent=available?`Installed ${installedVersion} · Update ${latest} available`:`Installed ${installedVersion} · Release version current`;
  releaseStatus.parentElement.classList.toggle('update',available);
  $('github-update-help').hidden=!available;
  $('github-update-message').textContent=available?'The release is not installed automatically. Run the updater or install the ZIP, then reload Study Assistant in Chrome. Refresh your assignment and AI tabs afterward.':'';
 }catch{releaseStatus.textContent=`Installed ${installedVersion} · Could not check releases`;$('github-update-help').hidden=true;}
}
let actionError='';function error(text){actionError=text||'';$('error').textContent=actionError?'Action needs attention: '+actionError:'';$('error').hidden=!actionError;if(snapshot)renderAttention(snapshot);}
let coursePickerKey='',coursePicks=new Set(),inventoryCourseData=null;
function selectedCanvasCourses(course){
 return StudyCourseUI.selectedCanvasCourses(course.courses||[],coursePicks,inventoryCourseData);
}
function renderCoursePicker(course){
 $('canvas-course-picker').hidden=!course.hub||!!inventoryCourseData?.catalog?.courses?.length;if(!course.hub)return;
 const choices=course.courses||[],key=JSON.stringify([course.tab,choices,course.selected||[]]);
 if(key!==coursePickerKey){coursePickerKey=key;coursePicks=new Set(course.selected||[]);
  $('canvas-course-list').replaceChildren(...choices.map(c=>{const row=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.value=c.url;box.checked=coursePicks.has(c.url);box.onchange=()=>{if(box.checked)coursePicks.add(c.url);else coursePicks.delete(c.url);renderCoursePicker(course);};row.append(box,document.createTextNode(' '+c.title));return row;}));
 }
 const count=choices.filter(c=>coursePicks.has(c.url)).length;
 $('canvas-course-all').checked=choices.length>0&&count===choices.length;$('canvas-course-all').indeterminate=count>0&&count<choices.length;$('canvas-course-all').disabled=!choices.length;
 $('canvas-course-note').textContent=count+' of '+choices.length+' courses selected. Past enrollments are excluded.';
 $('canvas-course-start').textContent='Start selected courses';$('canvas-course-start').disabled=busy||course.unavailable===true||course.launchPending===true||!selectedCanvasCourses(course).length&&!inventoryCourseData?.addedCourses?.some(c=>c.enabled);
 renderSavedIssueRetry(course);
}
let courseLease=null,courseLeaseTab=null;
let currentLaunchStep=null,panelWave=null;
function updatePanelLaunch(step,radius){
 currentLaunchStep=step;
 const button=$('canvas-course-start');
 StudyCourseUI.setLaunchStep(button,step);
 if(step===0&&radius)panelWave=StudyCourseUI.showLaunchWave(StudyCourseUI.launchOrigin(button),radius);
 if(step===null){panelWave?.cancel();panelWave=null;}
}
function connectCourseLease(course){
 const tab=course?.tab??null;
 if(tab===courseLeaseTab&&courseLease)return;
 courseLease?.disconnect();courseLease=null;courseLeaseTab=null;
 if(currentLaunchStep!==null)updatePanelLaunch(null);
 if(tab===null)return;
 try{
  const port=chrome.tabs.connect(tab,{name:'study-canvas-course-lease',frameId:0});
  courseLease=port;courseLeaseTab=tab;
  port.onMessage.addListener(message=>{if(port===courseLease&&message.type==='launchStep')updatePanelLaunch(message.step,message.radius);});
  port.onDisconnect.addListener(()=>{
   void chrome.runtime.lastError;
   if(courseLease===port){courseLease=null;courseLeaseTab=null;if(currentLaunchStep!==null)updatePanelLaunch(null);}
  });
 }catch{}
}
const courseRunReview=StudyCourseUI.runReview($('canvas-course-progress'));
let previewText=null,panelWindow=null,lease=null,leaseTarget=null,seenSettingsIntent=null,savedScroll=0,helpReturn='assistant',draftState=null,events=[],eventTarget=null,eventSignature=null;
function connectLease(page){
 const target=page?JSON.stringify([page.tab,page.frame,page.documentId,page.pageId]):null;if(target===leaseTarget&&lease)return;
 if(lease){lease.disconnect();lease=null;}leaseTarget=null;if(!page||!chrome.tabs?.connect)return;
 try{const port=chrome.tabs.connect(page.tab,{name:'study-sidepanel-lease',...(page.documentId?{documentId:page.documentId}:{frameId:page.frame||0})});lease=port;leaseTarget=target;port.onDisconnect.addListener(()=>{void chrome.runtime.lastError;if(lease===port){lease=null;leaseTarget=null;}});}catch{}
}
function settingsView(open,platform=snapshot?.page?.platform){
 $('help-view').hidden=true;
 if(open){if(!$('assistant-view').hidden)savedScroll=window.scrollY;const frame=$('settings-frame'),src=(frame.dataset.fixtureSrc||'../popup/settings.html')+'?embedded=1&platform='+(platform||'mcgraw');if(frame.getAttribute('src')!==src)frame.setAttribute('src',src);}
 $('assistant-view').hidden=open;$('settings-view').hidden=!open;window.scrollTo(0,open?0:savedScroll);
}
function featureGuide(fromSettings=false){helpReturn=fromSettings?'settings':'assistant';if(!fromSettings)savedScroll=window.scrollY;$('assistant-view').hidden=true;$('settings-view').hidden=true;$('help-view').hidden=false;$('back-from-help').textContent=fromSettings?'← Back to settings':'← Back to assistant';window.scrollTo(0,0);}
window.addEventListener('message',event=>{if(event.origin===location.origin&&event.source===$('settings-frame').contentWindow&&event.data?.type==='studyOpenFeatureGuide')featureGuide(true);});
window.addEventListener('pagehide',()=>{courseLease?.disconnect();lease?.disconnect();lease=null;leaseTarget=null;});
function node(tag,text,className){const el=document.createElement(tag);if(text!=null)el.textContent=text;if(className)el.className=className;return el;}
function renderPreview(raw){
 if(raw===previewText)return;previewText=raw;const data=StudyPreview.parse(raw),container=$('preview');container.replaceChildren();
 $('raw-preview').textContent=raw||'No response yet.';
 if(data.kind==='journal'){
  const table=node('table',null,'journal-table');table.append(node('caption','Journal entry answers'));const head=node('thead'),heading=node('tr');
  for(const label of ['Account','Debit','Credit']){const th=node('th',label);th.scope='col';heading.append(th);}head.append(heading);table.append(head);const body=node('tbody');
  for(const row of data.rows){const tr=node('tr');for(const text of [row.account,row.debit||'—',row.credit||'—'])tr.append(node('td',text));body.append(tr);}table.append(body);container.append(table);
 }else if(data.kind==='table'){
  const table=node('table',null,'journal-table');table.append(node('caption','Answers by question part'));const head=node('tr');for(const label of data.columns){const th=node('th',label);th.scope='col';head.append(th);}table.append(head);for(const values of data.rows){const row=node('tr');for(const value of values)row.append(node('td',value));table.append(row);}container.append(table);
 }else if(data.kind==='answers'){
  if(data.graphFallback){const warning=node('div',null,'graph-fallback');warning.append(node('strong','Graph not fully plotted'),node('p',data.graphFallback.message||'Review the values below and manually place any points that are missing. The assignment was not graded or submitted.'));container.append(warning);}
  for(const item of data.items){const block=node('div',null,'answer-item');block.append(node('strong',item.label));if(item.graphSeries){for(const series of item.graphSeries){const color=/^#[0-9a-f]{6}$/i.test(series.color||'')?series.color:'#8a96b2',group=node('div',null,'graph-answer-series');group.style.borderLeftColor=color;const name=node('strong',series.label);name.style.color=color;group.append(name,node('span',series.yAxisLabel?`x = year · y = ${series.yAxisLabel}`:'Coordinates shown as (x, y)','graph-axis-label'));const points=node('div',null,'graph-points');for(const point of series.points)points.append(node('span',`(${point.x}, ${point.y}${series.unitSuffix||''})`,'graph-point'));group.append(points);block.append(group);}}else if(item.values.length>1){const list=node('ul');for(const value of item.values)list.append(node('li',value));block.append(list);}else block.append(node('p',item.values[0]||'No answer provided.'));container.append(block);}
  if(!data.items.length)container.append(node('p','No answer provided.','empty'));
 }else container.append(node('p',data.text,data.kind==='empty'?'empty':'answer-text'));
 if(data.explanation){const block=node('div',null,'explanation');block.append(node('h3','Explanation'),node('p',data.explanation));container.append(block);}
 $('sources').hidden=!data.sources;$('source-text').textContent=data.sources||'';
}
function nerdMode(){const enabled=$('nerd-mode').checked;$('preview').hidden=enabled;$('raw-preview').hidden=!enabled;}
function renderActivity(s){
 const course=s.page?.course;
 $('course-progress-view').hidden=!course;
 if(course){$('course-progress-label').textContent=course.label;$('course-progress-bar').max=course.total;$('course-progress-bar').value=course.done;}
 const stop=document.querySelector('[data-action="stop"]');if(stop)stop.textContent=course?'Stop Course Auto':'Stop run';
 const current=StudyReview.activity(s),target=s.page?JSON.stringify([s.page.tab,s.page.pageId]):null;
 if(target!==eventTarget){events=[];eventSignature=null;eventTarget=target;}
 for(const [index,el] of [...$('activity').querySelectorAll('li')].entries()){el.classList.toggle('active',index===current.stage);if(index===current.stage)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');}
 $('activity-progress').value=current.stage===null?0:current.stage+1;
 $('activity-progress').setAttribute('aria-valuetext',current.stage===null?current.label:'Stage '+(current.stage+1)+' of 5: '+current.label);
 $('activity-step').textContent=current.stage===null?'Not started':'Stage '+(current.stage+1)+' of 5';
 $('activity-label').textContent=current.label;
 const signature=JSON.stringify([current.stage,s.page?.status,s.phase,s.run?.phase]);
 if(s.page&&signature!==eventSignature){eventSignature=signature;events.unshift({stage:current.stage,time:new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'}),text:current.label});events=events.slice(0,8);$('activity-events').replaceChildren(...events.map(e=>{const li=node('li');li.append(node('time',e.time),node('span',e.text));return li;}));$('activity-count').textContent=String(events.length);}
}
function renderAttention(s){
 const advice=StudyReview.recovery(s,actionError);$('attention').hidden=!advice;
 if(!advice)return;
 $('attention-title').textContent=advice.title;$('attention-message').textContent=advice.message;$('attention-details').textContent=[actionError,s.page?.status].filter(Boolean).join('\n');
 const buttons=[];
 for(const kind of advice.actions){
  if(kind==='ask'&&(!s.page?.controls?.ask||s.run||s.phase))continue;
  const labels={refresh:'Refresh connection',ai:'Open chatbot',notebook:'Open NotebookLM',manual:'Go to assignment',ask:'Ask AI again'},b=node('button',labels[kind],'secondary');b.disabled=busy||!!draftState;
  b.onclick=()=>kind==='refresh'?refresh():kind==='ai'||kind==='notebook'?action('studyOpenService',{service:kind==='notebook'?'notebook':s.preferences.aiModel||'gemini'}):kind==='manual'?action('studyFocusAssignment'):action('studyPanelCommand',{action:'ask'});buttons.push(b);
 }
 $('attention-actions').replaceChildren(...buttons);
 if(advice.kind==='connection'&&s.canvasCourse){$('attention').hidden=true;return;}
 if(advice.kind!=='connection'||s.page)$('status').textContent='Needs attention — follow the steps below.';
}
function closeEditor(){draftState=null;$('answer-editor').hidden=true;$('edit-fields').replaceChildren();$('edit-error').hidden=true;if(snapshot)render(snapshot);}
async function openEditor(){
 if(busy||draftState||!selected||StudyOnboarding.required()||StudyTour.active())return;busy=true;error('');const target={...selected};
 try{const r=await send({type:'studyPanelDraft',...target,operation:'read'});if(!r?.received)throw Error(r?.error||'Prepared answer is not editable.');if(target.pageId!==selected?.pageId||target.tab!==selected?.tab)throw Error('Assignment changed. Open the editor again.');
  const model=StudyReview.draft(r.draft);draftState={target,model};$('edit-fields').replaceChildren();
  for(const [i,f] of model.fields.entries()){
   const wrap=node('div',null,'edit-field'),label=node('label',f.label||'Answer '+(i+1));const id='edit-value-'+i;
   if(f.type==='multiple'){
    const group=node('fieldset');group.append(node('legend',f.label||'Answer '+(i+1)));
    for(const [j,option] of f.options.entries()){const row=node('label'),input=node('input');input.type='checkbox';input.dataset.field=f.key;input.value=option;input.checked=f.value.includes(option);input.id=id+'-'+j;row.append(input,node('span',option));group.append(row);}wrap.append(group);
   }else {const input=f.type==='single'?node('select'):node('textarea');input.id=id;input.dataset.field=f.key;label.htmlFor=id;
    if(f.type==='single')for(const option of f.options){const el=node('option',option);el.value=option;input.append(el);}else {input.rows=2;input.maxLength=4000;}
    input.value=String(f.value);wrap.append(label,input);
   }
   const current=Array.isArray(f.current)?f.current.join('; '):typeof f.current==='string'?f.current:'';if(current)wrap.append(node('p','On assignment: '+current,'existing-value'));
   $('edit-fields').append(wrap);
  }
  $('answer-editor').hidden=false;$('edit-error').hidden=true;$('nerd-mode').checked=false;nerdMode();$('edit-fields').querySelector('input,textarea,select')?.focus();
 }catch(e){error(e.message);}finally{busy=false;if(snapshot)render(snapshot);}
}
$('edit-answer').onclick=openEditor;$('cancel-edit').onclick=closeEditor;
$('edit-form').onsubmit=async e=>{
 e.preventDefault();if(!draftState||busy)return;const {model,target}=draftState;
 const values=Object.fromEntries(model.fields.map(f=>[f.key,f.type==='multiple'?[...$('edit-fields').querySelectorAll('input[data-field]')].filter(input=>input.dataset.field===f.key&&input.checked).map(input=>input.value):[...$('edit-fields').querySelectorAll('textarea,select')].find(input=>input.dataset.field===f.key).value]));
 busy=true;$('save-edit').disabled=true;$('cancel-edit').disabled=true;
 try{const r=await send({type:'studyPanelDraft',...target,operation:'save',token:model.token,values});if(!r?.received)throw Error(r?.error||'Edited answer could not be saved.');draftState=null;$('answer-editor').hidden=true;$('edit-fields').replaceChildren();previewText=null;}
 catch(error){$('edit-error').textContent=error.message;$('edit-error').hidden=false;}
 finally{busy=false;$('save-edit').disabled=false;$('cancel-edit').disabled=false;await refresh();}
};
function renderSavedIssueRetry(course){
 const button=$('canvas-course-retry-saved');
 button.hidden=!Object.keys(inventoryCourseData?.issueBank||{}).length;
 button.disabled=busy||course.unavailable===true||course.launchPending===true||(course.hub&&!selectedCanvasCourses(course).length&&!inventoryCourseData?.addedCourses?.some(c=>c.enabled));
}
function render(s){
 const finder=$('mindtap-type-finder');if(finder)finder.hidden=s.page?.platform!=='mindtap';
 if(draftState&&(!s.page||s.page.pageId!==draftState.target.pageId||s.page.tab!==draftState.target.tab||!s.page.controls?.edit||s.phase||s.run)){draftState=null;$('answer-editor').hidden=true;$('edit-fields').replaceChildren();error('The prepared answer is no longer editable. Reopen it after asking AI.');}
 snapshot=s;StudyOnboarding.update(s);const course=s.canvasCourse;courseRunReview.render(course?.lastReport||course);connectCourseLease(course);$('canvas-course').hidden=!course;if(course){canvasInventory.refresh(true).then(data=>{if(data&&snapshot?.canvasCourse?.tab===course.tab){inventoryCourseData=data;renderCoursePicker(snapshot.canvasCourse);renderSavedIssueRetry(snapshot.canvasCourse);}});renderSavedIssueRetry(course);const active=!['idle','done'].includes(course.phase);$('canvas-course-type-report').hidden=!course.catalog?.length;StudyCourseUI.typeReport($('canvas-course-type-report-body'),course.catalog||[],active&&course.assignmentTypes||{homework:$('canvas-course-homework-types').checked,quiz:$('canvas-course-reading-quizzes').checked});$('canvas-course-setup').hidden=active||!course.canStart;$('canvas-course-start').disabled=busy||course.unavailable===true||course.launchPending===true;$('canvas-course-start').textContent='Scan and start';$('canvas-course-stop').hidden=!active&&!course.launchPending;$('canvas-course-stop').textContent=course.launchPending?'Cancel launch':'Stop Course Auto';$('canvas-course-continue').hidden=!['review','attention'].includes(course.phase);$('canvas-course-retry').hidden=course.phase!=='attention';$('canvas-course-continue').textContent=course.phase==='attention'?'Skip this assignment · Continue':'I reviewed and saved · Continue';$('canvas-course-status').textContent=course.launchPending?'Course Auto launch pending.':course.phase==='idle'?(course.unavailable?'Reload this Canvas page to connect Course Auto.':course.status||'Ready to scan this assignments list.'):course.phase==='done'?(course.scanOnly?'Read-only scan complete · '+(course.catalog?.length||0)+' assignments classified. No attempts started.':(course.status||'Course run finished.')):course.phase==='attention'?'Needs attention: '+(course.issues.at(-1)?.reason||'Review the assignment.'):course.phase==='review'?'Review and save the assignment before continuing.':course.phase==='scanning'?'Scanning '+course.courseTitle+' · '+course.scanIndex+' of '+course.courseTotal+' courses':course.phase==='opening'?'Checking Canvas score and due date…':course.phase==='launching'?'Waiting for the assignment provider to launch…':course.phase==='quiz-preparing'?'Loading the matched reading notebook before quiz start…':course.phase==='quiz-launching'?'Starting the prepared Canvas quiz…':course.phase==='quiz-running'?'Quiz Auto is active.':course.phase==='quiz-review'?'Review the quiz and click Submit Quiz in Canvas to continue.':course.phase==='training'?(course.trainingStatus||'Working through the training…'):course.phase==='returning'?'Returning to assignments…':'Working on '+course.title;$('canvas-course-progress').max=course.phase==='scanning'?course.courseTotal:course.total||1;$('canvas-course-progress').value=course.phase==='scanning'?course.scanIndex:course.index;$('canvas-course-summary').textContent=course.phase==='scanning'?course.scanIndex+' of '+course.courseTotal+' courses scanned':course.index+' of '+course.total+' assignments processed'+(course.courseTitle?' · '+course.courseTitle:'');$('canvas-course-issues').hidden=!course.issues.length;$('canvas-course-issue-list').replaceChildren(...course.issues.map(issue=>node('li',issue.title+' · '+issue.reason)));renderCoursePicker(course);}
const page=s.page;connectLease(page);selected=page?{tab:page.tab,pageId:page.pageId}:null;
 const options=s.pages.map(p=>({value:JSON.stringify({tab:p.tab,pageId:p.pageId}),text:StudyConfig.names[p.platform]+' · '+p.title+(p.frame?' · Embedded player':'')}));
 const select=$('assignment'),value=selected?JSON.stringify(selected):'';
 if(JSON.stringify(options)!==select.dataset.options){select.replaceChildren(...(options.length?options.map(o=>Object.assign(document.createElement('option'),{value:o.value,textContent:o.text})):[Object.assign(document.createElement('option'),{value:'',textContent:'Waiting for an assignment…'})]));select.dataset.options=JSON.stringify(options);}
 select.value=value;select.disabled=!options.length||busy||!!draftState;
 if(course?.status?.startsWith('Question type tester'))$('canvas-course-status').textContent=course.status;
 if(course&&globalThis.StudyCourseUI)$('canvas-course-issue-list').replaceChildren(...course.issues.map(issue=>{const li=document.createElement('li');li.append(StudyCourseUI.titleLink(issue),document.createTextNode(' · '+issue.reason));return li;}));
 $('platform').textContent=page?StudyConfig.names[page.platform]:course?'Canvas Course Auto':'No assignment connected';
 $('count').textContent=(s.run&&page&&s.run.tab===page.tab?s.run.count:s.checkpoint?.count||0)+' confirmed';
 const phases={reloading:'Tab reloading…',vision:'Reading the picture',grounding:'Checking NotebookLM readings',formatting:'Formatting the source answer',answer:'Waiting for AI'};
 $('phase').textContent=s.phase?phases[s.phase]||s.phase:page?.timer?'Review countdown':s.run&&page&&s.run.tab===page.tab?'Auto in progress':page?'Assignment connected':course?'Canvas Course Auto':'Open a supported assignment';
 $('build-status').textContent='Build '+(globalThis.StudyBuild?.id||'unknown')+(page?' · Page '+(page.buildId||'unknown')+(page.frame?' · Embedded player':''):'');
 $('status').textContent=page?.status||(course?'Course progress and controls are shown above.':'Reload a supported assignment after loading this version. Its page controls remain available when this panel is closed.');
 const update=s.updateAvailable;
 $('update-banner').hidden=!update;
 $('update-message').textContent=update?`Version ${update.version} is ready.`:'';
 if(update){releaseStatus.textContent=`Installed ${installedVersion} · Chrome update ${update.version} ready`;releaseStatus.parentElement.classList.add('update');}
 for(const b of document.querySelectorAll('[data-action]')){const a=b.dataset.action;b.disabled=busy||!!draftState||!page||(!a.startsWith('timer')&&a!=='recover'&&!page.controls?.[a]);if(a==='resume'||a==='stop')b.hidden=!page?.controls?.[a];}
 $('conflict').hidden=!page?.controls?.replaceStart;
 $('timer').hidden=!page?.timer;if(page?.timer){$('timer-label').textContent=page.timer.label;$('timer-note').textContent=page.timer.note;$('timer-progress').value=page.timer.progress;document.querySelector('[data-action="timerPause"]').textContent=page.timer.pauseLabel;}
 $('recovery').hidden=!s.checkpoint||!page?.recoverable;
 if(s.checkpoint){$('recovery-count').textContent=s.checkpoint.count+' confirmed';$('recovery-status').textContent=s.checkpoint.done+' saved markers · '+new Date(s.checkpoint.updated).toLocaleString();document.querySelector('[data-action="recover"]').disabled=busy||!!draftState||!!s.phase||!!s.run;$('forget').disabled=busy||!!draftState||!!s.run;}
 for(const service of s.connections.services){const el=document.querySelector('[data-service="'+service.model+'"]');el.textContent=service.status;el.title=service.status;document.querySelector('[data-dot="'+service.model+'"]').classList.toggle('ready',service.ready);}
 const book=s.connections.notebook;$('notebook-status').textContent=book.status+(book.sources?' · '+book.sources+' sources':'');$('notebook-dot').classList.toggle('ready',book.ready);
 const p=s.preferences;$('preferences').textContent=page?((StudyConfig.pacingNames[p.pacingMode]||StudyConfig.pacingNames.normal)+' · '+(p.preferNotebook?'Notebook readings':'Chatbot answers')):'';
 document.querySelector('[data-action="start"]').textContent=p.pacingMode==='review'?'Guide me':'Start Auto';
 document.querySelector('[data-action="fill"]').disabled=p.pacingMode==='review'||!page?.controls?.fill||busy||!!draftState;
 $('watch-automation').checked=p.watchAutomation===true;$('watch-automation').disabled=busy;
 $('watch-hint').textContent=p.watchAutomation?'Switches tabs at each step':'Stays on your tab';
 $('pause-after-fill').checked=!!p.pauseBeforeSubmit;$('pause-after-fill').disabled=busy||!page||p.pacingMode==='review';
 $('mindtap-skip-question-option').hidden=page?.platform!=='mindtap';$('mindtap-skip-question').checked=p.skipQuestionErrors===true;$('mindtap-skip-question').disabled=busy;
 $('mindtap-in-progress-option').hidden=page?.platform!=='mindtap';
 $('mindtap-in-progress').checked=p.includeInProgress===true;$('mindtap-in-progress').disabled=busy;
 $('quiz-submission-option').hidden=!page?.quizSubmission;
 $('quiz-submission').checked=page?.quizSubmission?.enabled===true;
 $('quiz-submission').disabled=busy;
 $('continuation-hint').textContent=p.pacingMode==='review'?'You enter answers yourself':p.pauseBeforeSubmit?'Review, then resume':p.pacingMode==='human'?'AI-estimated working time':'Automatic continuation';
 renderPreview(page?.preview||'');nerdMode();renderActivity(s);renderAttention(s);
 $('edit-answer').hidden=!page?.controls?.edit;$('edit-answer').disabled=busy||!!draftState||!!s.phase||!!s.run;
 $('edit-hint').textContent=draftState?'Editing · run controls are paused here':page?.controls?.edit?'Save edits before filling':page?.preview?'Ask AI to edit a supported prepared answer.':'';
 if(s.settingsIntent&&s.settingsIntent.id!==seenSettingsIntent){seenSettingsIntent=s.settingsIntent.id;settingsView(true,s.settingsIntent.platform);send({type:'studyConsumeSettingsIntent',windowId:panelWindow,id:seenSettingsIntent}).catch(()=>{});}
 lastTarget=selected;
}
async function refresh(){if(polling||busy)return;polling=true;try{const s=await send({type:'studyPanelSnapshot',windowId:panelWindow,...selected});if(!s?.received)throw Error(s?.error||'Panel connection failed. Reload the extension.');render(s);}catch(e){error(e.message);StudyOnboarding.connectionError(e.message);}finally{polling=false;}}
async function action(type,extra={}){if(busy||(draftState||StudyOnboarding.required()||StudyTour.active())&&!['studyStopAll'].includes(type))return;busy=true;error('');if(snapshot)render(snapshot);try{const r=await send({type,...selected,...extra});if(!r?.received)throw Error(r?.error||'Action was not accepted.');}catch(e){error(e.message);}finally{busy=false;await refresh();}}
for(const b of document.querySelectorAll('[data-action]'))b.onclick=()=>action('studyPanelCommand',{action:b.dataset.action});
$('assignment').onchange=()=>{selected=$('assignment').value?JSON.parse($('assignment').value):null;refresh();};
StudyCourseUI.disclosure($('canvas-course-toggle'),$('canvas-course-options'));
const confirmCourseIntro=StudyCourseUI.canvasIntroduction($('canvas-course-intro'));
StudyCourseUI.typeSelection($('canvas-course-homework-types'),$('canvas-course-reading-quizzes'));
const courseDateSelection=StudyCourseUI.dateSelection($('canvas-course-overdue'),$('canvas-course-only-overdue'));
const canvasInventory=StudyCourseUI.inventory($('canvas-course-inventory'),()=>({tab:snapshot?.canvasCourse?.tab}),data=>{
 inventoryCourseData=data;coursePickerKey='';
 if(snapshot?.canvasCourse){renderCoursePicker(snapshot.canvasCourse);renderSavedIssueRetry(snapshot.canvasCourse);}
});
function cancelPanelLaunch(){
 if(currentLaunchStep!==null)return action('studyCanvasCourseControl',{tab:courseLeaseTab,action:'cancelLaunch'});
}
StudyCourseUI.launchButton($('canvas-course-start'),cancelPanelLaunch);
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&currentLaunchStep!==null){event.preventDefault();cancelPanelLaunch();}
});
async function startCanvasCourse(retrySavedIssues){
 if(!await confirmCourseIntro()||busy||draftState||StudyOnboarding.required()||StudyTour.active())return;
 const course=snapshot?.canvasCourse;
 let launchOrigin;
 if(!retrySavedIssues){
  const left=(await chrome.sidePanel.getLayout?.().catch(()=>null))?.side==='left';
  const {x,y}=StudyCourseUI.launchOrigin($('canvas-course-start'));
  launchOrigin={left,offset:left?innerWidth-x:x,y:y/innerHeight,radius:StudyCourseUI.waveRadius({x,y})};
 }
 await action('studyCanvasCourseControl',{tab:course?.tab,action:'start',options:{retrySavedIssues,launchOrigin,pace:$('canvas-course-pace').value,speed:$('canvas-course-speed').value,started:$('canvas-course-started').checked,...courseDateSelection(),assignmentTypes:{homework:$('canvas-course-homework-types').checked,quiz:$('canvas-course-reading-quizzes').checked},includeCanvasQuizzes:$('canvas-course-reading-quizzes').checked,courses:course?.hub?selectedCanvasCourses(course).map(item=>item.url):[]}});
}
$('canvas-course-start').onclick=()=>startCanvasCourse(false);
$('canvas-course-retry-saved').onclick=()=>startCanvasCourse(true);
$('canvas-course-stop').onclick=()=>action('studyCanvasCourseControl',{tab:snapshot?.canvasCourse?.tab,action:snapshot?.canvasCourse?.launchPending?'cancelLaunch':'stop'});$('canvas-course-retry').onclick=()=>action('studyCanvasCourseControl',{tab:snapshot?.canvasCourse?.tab,action:'retry'});$('canvas-course-continue').onclick=()=>action('studyCanvasCourseControl',{tab:snapshot?.canvasCourse?.tab,action:'reviewed'});
$('help').onclick=()=>featureGuide();$('back-from-help').onclick=()=>{if(helpReturn==='settings'){ $('help-view').hidden=true;$('settings-view').hidden=false;window.scrollTo(0,0);}else settingsView(false);};$('settings').onclick=()=>settingsView(true);$('back-to-assistant').onclick=()=>{settingsView(false);refresh();};$('refresh').onclick=()=>{refresh();checkReleaseVersion(true);};$('stop-all').onclick=()=>action('studyStopAll');$('forget').onclick=()=>action('studyForgetCheckpoint');
function openUpdaterGuide(){featureGuide();$('help-frame').contentWindow.location.hash='updating';}
$('updater-help').onclick=openUpdaterGuide;$('update-instructions').onclick=openUpdaterGuide;
$('open-extensions').onclick=()=>chrome.tabs.create({url:'chrome://extensions/'}).catch(error=>{releaseStatus.textContent=`Could not open Chrome extensions: ${error.message}`;});
for(const link of document.querySelectorAll('[data-open-service]'))link.onclick=e=>{e.preventDefault();const service=link.dataset.openService,connection=service==='notebook'?snapshot?.connections?.notebook:snapshot?.connections?.services?.find(item=>item.model===service);const reload=/^Reload this (?:tab|notebook)$/.test(connection?.status||'');action(reload?'studyReloadService':'studyOpenService',{service});};
$('mindtap-skip-question').onchange=()=>action('studyPanelPreference',{key:'skipQuestionErrors',value:$('mindtap-skip-question').checked});
$('mindtap-question-issues').onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL('popup/mindtap-issues.html')});
$('mindtap-in-progress').onchange=()=>action('studyPanelPreference',{key:'includeInProgress',value:$('mindtap-in-progress').checked});
$('pause-after-fill').onchange=async()=>{const value=$('pause-after-fill').checked,target=selected;await action('studyPanelPreference',{key:'pauseBeforeSubmit',value});if(!value&&target?.pageId===selected?.pageId&&snapshot?.preferences.pauseBeforeSubmit===false&&snapshot?.page.controls?.resume)await action('studyPanelCommand',{action:'resume'});};
$('quiz-submission').onchange=()=>action('studyPanelCommand',{action:'quizSubmission',quizSubmission:{runId:snapshot?.page?.quizSubmission?.runId,enabled:$('quiz-submission').checked}});
$('watch-automation').onchange=()=>action('studyPanelPreference',{key:'watchAutomation',value:$('watch-automation').checked});
$('nerd-mode').onchange=()=>{nerdMode();chrome.storage.local.set({panelNerdMode:$('nerd-mode').checked}).catch(()=>{});};
chrome.storage.local.get('panelNerdMode').then(data=>{$('nerd-mode').checked=data.panelNerdMode===true;nerdMode();}).catch(()=>{});
(async()=>{try{panelWindow=(await chrome.windows?.getCurrent())?.id??null;}catch{}await refresh();await checkReleaseVersion();})();setInterval(refresh,2000);

StudyTour.bind({openSettings:()=>settingsView(true),closeSettings:()=>settingsView(false),openHelp:()=>featureGuide(),closeHelp:()=>{if(!$('help-view').hidden){$('help-view').hidden=true;if(helpReturn==='settings')$('settings-view').hidden=false;else{$('assistant-view').hidden=false;window.scrollTo(0,savedScroll);}}},canStart:()=>!StudyOnboarding.required()&&!busy&&!draftState&&!snapshot?.run&&!snapshot?.phase});
$('start-walkthrough').onclick=()=>{if(!StudyTour.start())error('Stop the current run and finish any answer edit before opening the walkthrough.');};

$('canvas-course-all').onchange=()=>{const course=snapshot?.canvasCourse;if(!course)return;coursePicks=new Set($('canvas-course-all').checked?(course.courses||[]).map(c=>c.url):[]);for(const box of $('canvas-course-list').querySelectorAll('input'))box.checked=coursePicks.has(box.value);renderCoursePicker(course);};
const testerAttemptOption=document.createElement('label');
const testerAllowNewAttempt=document.createElement('input');
testerAllowNewAttempt.type='checkbox';
testerAttemptOption.append(testerAllowNewAttempt,document.createTextNode(' Allow new Connect attempts during inspection'));
$('canvas-course-setup').append(testerAttemptOption);
const typeTesterButton=document.createElement('button');typeTesterButton.textContent='Find sliders / drag questions (one-time)';typeTesterButton.className='secondary';typeTesterButton.onclick=()=>action('studyCanvasCourseControl',{tab:snapshot?.canvasCourse?.tab,action:'start',options:{tester:true,allowNewAttempt:testerAllowNewAttempt.checked,courses:[...coursePicks]}});$('canvas-course-setup').append(typeTesterButton);
$('canvas-course-load').onclick=()=>action('studyCanvasCourseControl',{tab:snapshot?.canvasCourse?.tab,action:'courses'});

async function showTestingTools(){const data=await chrome.storage.sync.get('featureSettings');const hidden=!StudyConfig.featureEnabled(data,'testingTools');typeTesterButton.hidden=hidden;testerAttemptOption.hidden=hidden;}showTestingTools();chrome.storage.onChanged.addListener((changes,area)=>{if(area==='sync'&&changes.featureSettings)showTestingTools();});

$('mindtap-type-finder').onclick=async()=>{try{const result=await chrome.runtime.sendMessage({type:'mindtapInspectOpen',tab:snapshot?.page?.tab});if(!result?.received)throw Error(result?.error||'Could not open the finder.');}catch(e){error(e.message);}};

$('diagnostics').onclick=()=>StudyDiagnostics.open({tab:selected?.tab??snapshot?.canvasCourse?.tab,events}).catch(()=>error('Could not open the diagnostic report. Reload the extension and retry.'));
