// Launcher and conservative queue scan for the MindTap course outline.
(async () => {
  if(window.top!==window||location.origin!=='https://ng.cengage.com'||location.pathname!=='/static/nb/ui/evo/index.html'||document.getElementById('study-mindtap-course'))return;
  if(globalThis.StudyCourseUI&&!await StudyCourseUI.enabled('mindtap'))return;
  const clean=value=>String(value||'').replace(/\s+/g,' ').trim();
  const send=(type,more={})=>chrome.runtime.sendMessage({type,...more});
  let host,ui,busy=false,state=null,expanded=false,visibilityTimer=0;
  let assignmentPresentation=null;
  let courseRetired=false;
  const courseReloadNotice='Extension updated or reloaded. Refresh this MindTap tab to reconnect Course Auto. Your current page has been left unchanged.';
  function courseContextAlive(){try{return !!chrome.runtime.id;}catch{return false;}}
  function retireCourseUI(){
    if(courseRetired)return;courseRetired=true;
    const showNotice=!!state||!!assignmentPresentation;
    assignmentPresentation=null;
    if(!host)return;
    host.hidden=!showNotice;const card=ui?.querySelector('.card');if(card)card.hidden=!showNotice;
    const status=ui?.getElementById('state');if(status)status.textContent=courseReloadNotice;
    for(const id of ['course-progress','setup','go','stop','continue','body','veil']){const node=ui?.getElementById(id);if(node){node.hidden=true;if(node.tagName==='BUTTON')node.disabled=true;}}
    const toggle=ui?.getElementById('toggle');if(toggle){
      toggle.hidden=false;toggle.disabled=false;toggle.textContent='Collapse';toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-controls','state');
      toggle.onclick=()=>{if(!status)return;status.hidden=!status.hidden;toggle.textContent=status.hidden?'Open':'Collapse';toggle.setAttribute('aria-expanded',String(!status.hidden));};
    }
    paceControls.hideControls?.();
  }
  const paceSettings={...StudyConfig.defaults.mindtap};
  const paceControls=StudyPacing.create(()=>paceSettings,null,'mindtap');
  const noticeKey='study-mindtap-course-notice-'+(new URLSearchParams(location.search).get('deploymentId')||'course');
  const observedRoots=new WeakSet();
  const visibilityObserver=new MutationObserver(()=>{
    observeOutlineRoots(document.documentElement);
    clearTimeout(visibilityTimer);
    visibilityTimer=setTimeout(syncVisibility,60);
  });
  function observeOutlineRoots(root){
    if(!root||observedRoots.has(root))return;
    observedRoots.add(root);visibilityObserver.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-selected','aria-hidden','hidden']});
    for(const element of root.querySelectorAll?.('*')||[])if(element.shadowRoot)observeOutlineRoots(element.shadowRoot);
  }
  if(document.documentElement)observeOutlineRoots(document.documentElement);
  function mount(){
    if(host?.isConnected)return ui;
    host=document.createElement('div');host.id='study-mindtap-course';host.hidden=true;host.style.cssText='position:fixed;right:18px;bottom:20px;z-index:2147483600;width:310px;max-width:calc(100vw - 36px)';
    ui=host.attachShadow({mode:'open'});
    ui.innerHTML='<style>:host{font:13px/1.45 system-ui;color:#e8edff}.card{background:#10151f;border:1px solid #6b7bac;border-radius:12px;box-shadow:0 8px 30px #0005;padding:12px}.card[hidden]{display:none}.heading{display:flex;align-items:center;justify-content:space-between;gap:8px}.heading h2{font-size:16px;margin:0}.heading button{margin:0}p{margin:6px 0 10px;color:#b9c7e4}.notice{margin:10px 0;padding:10px;border:1px solid #b88236;border-radius:9px;background:#2a261f;color:#f2d69a}.notice[hidden]{display:none}.notice strong{display:block;margin-bottom:4px;color:#ffd98b}.notice p{margin:0;color:#e7d8b7}button{font:inherit;background:#5264ff;color:white;border:0;border-radius:7px;padding:8px 11px;cursor:pointer;margin:5px 6px 0 0}button.secondary{background:#30394d}button:disabled{opacity:.45}small{display:block;color:#9faeca;margin-top:8px}.section-options{display:grid;gap:5px;margin:8px 0}.section-options label{display:block}.skipped-list{display:grid;gap:8px;margin:12px 0}.skipped-item{border:1px solid #47536f;border-radius:9px;padding:10px}.veil{position:fixed;inset:0;background:#050811d9;z-index:2147483647;display:grid;place-items:center;padding:20px}.veil[hidden]{display:none}.dialog{width:min(640px,100%);max-height:85vh;overflow:auto;background:#171f33;border:2px solid #8496ff;border-radius:18px;padding:24px;box-shadow:0 20px 70px #0009}.dialog h2{font-size:24px}</style><section class="card"><div class="heading"><h2>MindTap Course Mode</h2><button id="toggle" class="secondary" aria-expanded="false">Open</button></div><p id="state" role="status">Checking the course outline…</p><progress id="course-progress" aria-label="Course assignments processed" max="1" value="0" hidden></progress><button id="stop" class="secondary" hidden>Stop course run</button><div id="body" hidden><div id="setup"><aside id="notice" class="notice" role="note" aria-label="Course mode warning"><strong>Review required</strong><p>Course Mode opens activities MindTap marks Not started by default. You can opt in to in-progress work, which may contain saved answers. It may miss activities or stop when a question needs attention. Check each assignment’s results and completion status in MindTap. Final submission is manual unless you enable Auto-submit completed course assignments in Controls.</p><button id="ack-notice" class="secondary">Got it</button></aside><fieldset class="section-options"><legend>Activity sections</legend><label><input type="checkbox" data-category="apply" checked> Apply It · grade-counting work</label><label><input type="checkbox" data-category="study"> Study It · practice assessments</label><label><input type="checkbox" data-category="learn"> Learn It · practice assessments</label><label><input type="checkbox" data-category="other"> Other sections · grade-counting or practice assessments</label></fieldset><label><input type="checkbox" id="include-in-progress"> Allow in-progress assignments (may contain saved work)</label><label><input id="skip-pause" type="checkbox"> Skip per-question review pauses</label><div><button id="go">Go through selected assignments</button></div><small>Visible assessments marked Not started are opened by default. Unscored Due soon activities are inspected first; Auto starts only when their overview confirms untouched attempts. Select Allow in-progress assignments to include work that may already contain answers. Existing answers are preserved. Apply It includes only work that counts toward your grade. Other sections can include explicit practice assessments when selected. Reading/media, quiz, test and exam activities stay excluded. Review and submit each assignment yourself before continuing, or enable optional auto-submit in Controls.</small></div><button id="continue" hidden>Continue after review</button></div></section><div class="veil" id="veil" hidden><section class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="title"><h2 id="title">Assignment needs review</h2><p id="summary"></p><p id="reason"></p><div class="skipped-list" id="skipped-items"></div><button id="close" class="secondary">Close</button><button id="allow-progress" hidden>Allow in-progress work and retry</button><button id="next">Continue to next assignment</button><button id="finish" class="secondary" hidden>Finish</button></section></div>';
    document.body.append(host);
    ui.getElementById('toggle').onclick=()=>setExpanded(!expanded);
    const acknowledgeNotice=()=>{ui.getElementById('notice').hidden=true;try{sessionStorage.setItem(noticeKey,'1');}catch{}};
    try{ui.getElementById('notice').hidden=sessionStorage.getItem(noticeKey)==='1';}catch{}
    ui.getElementById('ack-notice').onclick=acknowledgeNotice;
    ui.querySelectorAll('input').forEach(input=>input.addEventListener('change',acknowledgeNotice));
    ui.getElementById('go').onclick=start;
    ui.getElementById('include-in-progress').checked=paceSettings.includeInProgress===true;
    ui.getElementById('include-in-progress').onchange=async event=>{try{await saveProgressPreference(event.target.checked);}catch(error){event.target.checked=paceSettings.includeInProgress===true;status('Could not save in-progress preference: '+error.message);}};
    ui.getElementById('allow-progress').onclick=allowProgress;
    ui.getElementById('stop').onclick=async()=>{await send('mindtapCourseStop');state=null;render('Stopped.');};
    ui.getElementById('continue').onclick=async()=>{const r=await send('mindtapCourseContinue');if(!r?.received)render(r?.error||'Could not continue.');else await refresh();};
    ui.getElementById('next').onclick=async()=>{ui.getElementById('veil').hidden=true;const r=await send('mindtapCourseContinue');if(!r?.received){render(r?.error||'Could not continue.');return;}await refresh();};
    ui.getElementById('finish').onclick=async()=>{ui.getElementById('veil').hidden=true;await send('mindtapCourseStop');state=null;render('Course run finished. Review the listed skipped work manually.');};
    ui.getElementById('close').onclick=()=>ui.getElementById('veil').hidden=true;
    ui.getElementById('skipped-items').addEventListener('click',event=>{const button=event.target.closest('button[data-reopen]');if(!button)return;const target=StudyMindTapCourse.queryAll('button[id^="activity-heading-"],[role="button"][id^="activity-heading-"]').find(item=>item.id==='activity-heading-'+button.dataset.reopen&&item.getClientRects().length&&!item.disabled);if(!target){status('That skipped activity is not visible in the outline. Expand its section and try again.');return;}ui.getElementById('veil').hidden=true;target.click();});
    globalThis.StudyCourseUI?.decorate(ui);
    setExpanded(false);
    return ui;
  }
  async function saveProgressPreference(value){
    const {platformSettings={}}=await chrome.storage.sync.get('platformSettings');
    await chrome.storage.sync.set({platformSettings:{...platformSettings,mindtap:{...platformSettings.mindtap,includeInProgress:value===true}}});
    paceSettings.includeInProgress=value===true;
  }
  async function allowProgress(){
    if(busy||!state?.canAllowProgress)return;
    busy=true;const root=mount(),button=root.getElementById('allow-progress');button.disabled=true;
    try{
      const result=await send('mindtapCourseAllowProgress',{includeInProgress:true,activityId:state.activityId,index:state.index});
      if(!result?.received)throw Error(result?.error||'Could not retry this assignment.');
      paceSettings.includeInProgress=true;root.getElementById('include-in-progress').checked=true;
      root.getElementById('veil').hidden=true;state={...state,phase:'opening',canAllowProgress:false};render('Reopening this assignment with in-progress work allowed…');
    }catch(error){root.getElementById('reason').textContent=error.message;status(error.message);}
    finally{busy=false;button.disabled=false;}
  }
  function showProgressReview(){
    const root=mount();root.getElementById('allow-progress').hidden=!state?.canAllowProgress;
    if(!state?.canAllowProgress)return;
    root.getElementById('veil').hidden=false;root.getElementById('title').textContent='Allow in-progress work?';
    root.getElementById('summary').textContent='This assignment may contain saved work. Allow it and retry this same assignment, or continue to the next one. This choice is also saved in MindTap settings.';
    root.getElementById('reason').textContent=state.reason||'';
    root.getElementById('next').hidden=false;root.getElementById('finish').hidden=true;
  }
  function setExpanded(value){
    expanded=!!value;const root=mount();root.getElementById('body').hidden=!expanded;const toggle=root.getElementById('toggle');toggle.textContent=expanded?'Close':'Open';toggle.setAttribute('aria-expanded',String(expanded));
    syncVisibility();
  }
  function syncVisibility(){
    if(!courseContextAlive()){retireCourseUI();return;}
    if(courseRetired)return;
    if(StudyMindTapCourse.hasActiveAssignment(document))paceControls.attachControls(document.body);else paceControls.hideControls();
    if(!host)return;const outline=StudyMindTapCourse.hasOutline(document),active=['opening','running','review','submitting','done'].includes(state?.phase);host.hidden=!outline&&!active;host.style.left='';host.style.right='18px';const card=ui?.querySelector('.card');if(card)card.hidden=(!outline&&!active)||(typeof assignmentPresentation!=='undefined'&&assignmentPresentation?.until>Date.now()&&active&&assignmentPresentation.total===state.total&&assignmentPresentation.done===state.index&&StudyMindTapCourse.hasActiveAssignment(document));
  }
  const status=text=>{mount().getElementById('state').textContent=courseRetired?courseReloadNotice:text;};
  function render(text){
    if(courseRetired)return;
    const root=mount();if(text)status(text);
    const running=state&&['opening','running','review','submitting'].includes(state.phase);
    root.getElementById('setup').hidden=!!state;
    const progress=root.getElementById('course-progress');progress.hidden=!state;progress.max=state?.total||1;progress.value=state?.index||0;
    root.getElementById('go').hidden=!!running;root.getElementById('stop').hidden=!running;root.getElementById('continue').hidden=state?.phase!=='review';
    if(state?.phase==='done'){root.getElementById('go').hidden=true;root.getElementById('stop').hidden=true;}
    syncVisibility();
  }
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function emptyScanSummary(items,categories,includeInProgress){
    const counts={status:0,section:0,gradeable:0,visible:0,assessment:0};
    for(const item of items){
      if(/^not started$/i.test(item.status||'')||item.requiresStartVerification===true&&item.unscored===true||(includeInProgress&&/^(?:due soon and )?in progress$/i.test(item.status||'')))counts.status++;
      if(categories.includes(item.category))counts.section++;
      if(item.gradeable===true)counts.gradeable++;
      if(item.visible!==false)counts.visible++;
      if(item.assessment!==false)counts.assessment++;
    }
    const progress=items.filter(item=>item.gradeable&&item.assessment&&!item.excluded&&/in progress/i.test(item.status||'')).length;
    const practice=items.filter(item=>StudyMindTapCourse.eligible(item,['study'],{includeInProgress})).length;
    const hint=(progress&&!includeInProgress?' Enable Allow in-progress assignments to include '+progress+' started graded assignment(s).':'')+(practice&&!categories.includes('study')?' '+practice+' supported practice assignment(s) are in Study It. Select Study It to include Problems & Applications; Learn It videos and tutorials are excluded.':'');
    return `Found ${items.length} activities, but none passed the filters.${hint} Scanner checks: ${counts.status} have an eligible status, ${counts.section} are in selected sections, ${counts.gradeable} count toward a grade, ${counts.visible} are visible, and ${counts.assessment} are recognized as assessments. No activity was opened.`;
  }
  function renderSkipped(items=[]){const list=mount().getElementById('skipped-items');list.replaceChildren();for(const item of items){const card=document.createElement('div');card.className='skipped-item';const label=document.createElement('strong');label.textContent=item.title||'Assignment needing attention';const reason=document.createElement('p');reason.textContent=item.reason||'Needs manual review.';card.append(label,reason);if(/^\d{1,16}$/.test(String(item.id||''))){const button=document.createElement('button');button.className='secondary';button.dataset.reopen=String(item.id);button.textContent='Open this assignment';card.append(button);}list.append(card);}list.hidden=!items.length;globalThis.StudyCourseUI?.linkReport(list);}
  async function prepareOutline(){
    const visible=element=>element.getClientRects().length>0&&!element.disabled&&!element.closest('[hidden],[aria-hidden="true"]');
    let requestedTab=null,switched=false,requestedExpand=false,lastInventory='',settled=0,folderWaits=0;
    const expandedFolders=new Set();
    // Outline expansion is hierarchical: Collapse All can be visible while
    // modules/chapters/sections remain closed. Open only native topic headings,
    // never activity launch buttons, and wait for newly mounted descendants.
    for(let attempt=0;attempt<450;attempt++){
      if(StudyMindTapCourse.hasActiveAssignment(document))throw Error('Close the active MindTap assignment before scanning the course outline.');
      const tab=StudyMindTapCourse.outlineTab(document);
      if(tab&&tab.getAttribute('aria-selected')!=='true'){
        if(tab!==requestedTab){status('Switching to MindTap Outline View…');requestedTab=tab;tab.click();}
        await wait(100);continue;
      }
      if(tab)switched=true;
      const expand=StudyMindTapCourse.queryAll('button,[role="button"]',document).find(button=>visible(button)&&/^Expand All(?: Folders)?$/i.test(clean(button.getAttribute?.('aria-label')||button.innerText||button.textContent)));
      if(expand&&!requestedExpand){requestedExpand=true;expand.click();settled=0;await wait(100);continue;}
      const folders=StudyMindTapCourse.queryAll('[role="button"][id^="topic-heading-"][aria-expanded="false"]',document).filter(folder=>visible(folder)&&/^topic-heading-\d+-\d+$/.test(folder.id||'')&&folder.getAttribute('aria-expanded')==='false');
      const folder=folders.find(item=>!expandedFolders.has(item.id));
      if(folder){
        if(expandedFolders.size>=250)throw Error('MindTap has too many nested folders for one scan. Expand the remaining sections and retry.');
        expandedFolders.add(folder.id);folderWaits=0;settled=0;
        status('Expanding course folders · '+expandedFolders.size+' opened…');folder.click();await wait(100);continue;
      }
      if(folders.length){
        if(++folderWaits>20)throw Error('A MindTap course folder did not expand. Open that folder manually, then retry Course Mode.');
        await wait(100);continue;
      }
      const visibleItems=StudyMindTapCourse.scan(document).filter(item=>item.visible);
      const inventory=visibleItems.map(item=>item.id+':'+item.title).join('|');
      settled=inventory&&inventory===lastInventory?settled+1:0;lastInventory=inventory;
      if(settled>=5)return;
      await wait(100);
    }
    if(requestedTab&&!switched)throw Error('MindTap did not switch to Outline View. Select the list icon beside the calendar, then try Course Mode again.');
    throw Error('MindTap’s outline has no visible activity rows. Expand the course folders, then try Course Mode again.');
  }
  function outlineHint(){return StudyMindTapCourse.hasOutline(document)?'Course outline detected. Choose the activity sections you want to scan.':'This is an assignment view, not the MindTap course outline. Return to the course activity list to scan assignments.';}
  async function start(experimentalRunId,checkOnly=false,includeStarted,duePolicy){
    await preferenceReady;
    if(typeof includeStarted==='boolean')mount().getElementById('include-in-progress').checked=includeStarted;
    if(busy)return;busy=true;const button=mount().getElementById('go');button.disabled=true;
    ui.getElementById('notice').hidden=true;try{sessionStorage.setItem(noticeKey,'1');}catch{}
    try{
      await prepareOutline();
      const all=StudyMindTapCourse.scan(document);
      if(!StudyMindTapCourse.hasOutline(document)){render('This is an assignment view, not the MindTap course outline. Return to the course activity list to scan assignments.');return;}
      const selectedCategories=[...mount().querySelectorAll('[data-category]:checked')].map(input=>input.dataset.category),includeInProgress=mount().getElementById('include-in-progress').checked,items=all.filter(item=>StudyMindTapCourse.eligible(item,selectedCategories,{includeInProgress})&&(!duePolicy||StudyCourseDates.allowed(item.dueAt,duePolicy))).map(({id,title,status,gradeable,practice,category,visible,excluded,assessment,unscored,requiresStartVerification,dueAt,dueText})=>({id,title,status,gradeable,practice,category,visible,excluded,assessment,unscored,requiresStartVerification,dueAt,dueText}));
      const report={checked:true,totalAssignments:all.filter(item=>item.assessment).length,assignments:all.filter(item=>item.assessment).map(item=>({id:item.id,title:item.title,status:item.status,dueAt:item.dueAt,dueText:item.dueText,completed:/^(?:completed|submitted|finished)$/i.test(item.status),eligible:StudyMindTapCourse.eligible(item,selectedCategories,{includeInProgress})&&(!duePolicy||StudyCourseDates.allowed(item.dueAt,duePolicy))}))};
      if(checkOnly||!items.length){render(items.length?'Assignment check complete · '+items.length+' eligible assignments.':duePolicy?.dueStartAt?'No eligible assignments have a confirmed due date in the selected work period.':emptyScanSummary(all,selectedCategories,includeInProgress));return {...report,started:false};}
      if(typeof experimentalRunId==='string'){const allowed=await send('canvasWorkflowAuthorize',{platform:'mindtap',runId:experimentalRunId});if(!allowed?.received)throw Error('The experimental workflow was stopped.');}
      state=await send('mindtapCourseStart',{assignments:items,selectedCategories,includeInProgress,skipReviewPause:mount().getElementById('skip-pause').checked});
      if(!state?.received)throw Error(state?.error||'Could not start MindTap Course Mode.');
      setExpanded(true);await refresh();return {...report,started:true};
    }catch(error){render(error.message);return {checked:false,started:false,error:error.message};}finally{busy=false;button.disabled=false;}
  }
  async function openItem(message){
    const authorized=await send('mindtapCourseState');
    if(!authorized?.received||authorized.phase!=='opening'||authorized.index!==message.index||String(authorized.activityId)!==String(message.item?.id))return;
    setExpanded(StudyMindTapCourse.hasOutline(document));const item=message.item;if(!item||!/^[0-9]{1,16}$/.test(String(item.id||''))){status('MindTap did not provide an activity ID. Stopped for review.');return;}
    if(StudyMindTapCourse.hasActiveAssignment(document)){
      const target=new URL(location.href);target.searchParams.set('id',item.id);location.assign(target.href);return;
    }
    try{await prepareOutline();}catch(error){status(error.message);return;}
    const fresh=await send('mindtapCourseState');if(!fresh?.received||fresh.phase!=='opening'||fresh.index!==message.index||String(fresh.activityId)!==String(item.id))return;
    const button=StudyMindTapCourse.queryAll('button[id^="activity-heading-"],[role="button"][id^="activity-heading-"]').find(candidate=>candidate.id==='activity-heading-'+item.id&&candidate.getClientRects().length&&!candidate.disabled);
    if(!button||!button.getClientRects().length||button.disabled){status('Could not find '+item.title+' in the expanded outline. Stop and review the course page.');return;}
    status('Opening '+(message.index+1)+' of '+message.total+': '+item.title);
    button.click();
  }
  async function refresh(){
    const result=await send('mindtapCourseState');if(result?.received){state=result.phase==='idle'?null:result;}
    if(state?.phase==='done'){
      setExpanded(true);status('Course run finished. '+(state.submitted||0)+' submitted; '+Math.max(0,state.done-(state.submitted||0))+' ready for review; '+state.skipped+' need attention.');
      const modal=mount().getElementById('veil');modal.hidden=false;ui.getElementById('summary').textContent='MindTap confirmed '+(state.submitted||0)+' submission(s). '+Math.max(0,state.done-(state.submitted||0))+' assignment(s) reached their overview for manual review; '+state.skipped+' were left for attention.';ui.getElementById('reason').textContent='Review any work that was not confirmed submitted in MindTap.';ui.getElementById('next').hidden=true;ui.getElementById('finish').hidden=false;
      renderSkipped(state.skippedItems||[]);
    }else if(!state){render(outlineHint());}else{if(['opening','running','review','submitting'].includes(state.phase))setExpanded(true);render(state.reason||(state.phase==='review'?'Assignment needs review':state.phase==='opening'?'Opening assignment':'Course Mode active')+' · '+Math.min(state.index+1,state.total)+' of '+state.total+' · '+(state.title||''));showProgressReview();}
  }
  chrome.runtime.onMessage.addListener((message,sender,reply)=>{
    if(sender.id!==chrome.runtime.id)return;
    if(message?.type==='studyStop'){state=null;assignmentPresentation=null;mount().getElementById('veil').hidden=true;render('Stopped. Use Start Course Auto to begin a new run.');reply({received:true});return;}
    if(message?.type==='studyPresentationState'){
      assignmentPresentation=message.course&&message.active?{...message.course,until:Date.now()+6500}:null;syncVisibility();reply({received:true});return;
    }
    if(message?.type==='canvasExperimentalStopNative'&&sender.id===chrome.runtime.id&&message.platform==='mindtap'){
      send('mindtapCourseStop').then(()=>reply({received:true}));return true;
    }
    if(message?.type==='canvasExperimentalStartNative'&&sender.id===chrome.runtime.id&&message.platform==='mindtap'){
      (async()=>{
        const allowed=await send('canvasWorkflowAuthorize',{platform:'mindtap',runId:message.runId});
        if(!allowed?.received)throw Error('The experimental workflow is no longer active.');
        const report=await start(message.runId,message.checkOnly===true,allowed.includeStarted,allowed.duePolicy);
        if(report?.checked)return report;
        const native=await send('mindtapCourseState');
        return {started:native?.received&&['opening','running','review','submitting'].includes(native.phase),error:ui?.getElementById('state')?.textContent};
      })().then(reply,error=>reply({started:false,error:error.message}));return true;
    }
    if(message?.type==='mindtapCourseOpen'){assignmentPresentation=null;mount().getElementById('veil').hidden=true;state={...state,...message,phase:'opening'};render('Opening assignment '+(message.index+1)+' of '+message.total+' · '+(message.item?.title||''));openItem(message);reply({received:true});return;}
    if(message?.type==='mindtapCourseReview'){
      state={...state,canAllowProgress:false,...message,phase:message.done?'done':'review'};setExpanded(true);render(message.done?'Course run finished.':'Assignment ready for review.');
      const modal=mount().getElementById('veil');modal.hidden=!message.done&&!message.blocked&&!message.canAllowProgress;ui.getElementById('summary').textContent=message.done?'Finished the selected queue. '+(message.submitted||0)+' submission(s) confirmed; '+Math.max(0,message.completed-(message.submitted||0))+' ready for review; '+message.skipped+' need attention.':'The question flow reached the assignment overview. Review the work and use MindTap’s own submit control yourself before continuing.';
      if(message.blocked)ui.getElementById('summary').textContent='Auto stopped on the current question. This assignment may still have unanswered work.';
      ui.getElementById('reason').textContent=message.reason||'Skipped work, if any, remains incomplete and needs your review.';renderSkipped(message.skippedItems||[]);ui.getElementById('next').hidden=!!message.done;ui.getElementById('finish').hidden=!message.done;ui.getElementById('title').textContent='Assignment needs review';showProgressReview();reply({received:true});return;
    }
  });
  const preferenceReady=chrome.storage.sync.get('platformSettings').then(data=>{
    paceSettings.includeInProgress=StudyConfig.preferences(data,'mindtap').includeInProgress===true;
    if(ui)ui.getElementById('include-in-progress').checked=paceSettings.includeInProgress;
  });
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='session'&&changes.mindtapCourse){refresh().catch(error=>status(error.message));return;}
    if(area!=='sync'||!changes.platformSettings)return;
    paceSettings.includeInProgress=StudyConfig.preferences({platformSettings:changes.platformSettings.newValue||{}},'mindtap').includeInProgress===true;
    if(ui)ui.getElementById('include-in-progress').checked=paceSettings.includeInProgress;
  });
  setInterval(syncVisibility,3000);
  (async()=>{await preferenceReady;await refresh();syncVisibility();})().catch(()=>{});
})();
