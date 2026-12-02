/* Canvas list/detail UI for a user-started McGraw course queue. */
(async () => {
  if(!await StudyCourseUI.enabled('canvas'))return;
  if(window!==window.top||(!StudyCanvasMcGrawCourse.entryUrl(location.href)&&!/^\/courses\/\d+\/assignments\/\d+\/?$/.test(location.pathname))||document.getElementById('study-canvas-mcgraw-course'))return;
  const C=StudyCanvasMcGrawCourse,send=(type,values={})=>chrome.runtime.sendMessage({type,...values});let run=null,lastCourseReport=null,busy=false,lastDetail='',stableDetail=0,lastScan='',stableScan=0,discovered=[],selected=new Set(),selectionLoaded=false,pickerKey='',catalog=null,catalogError='',inventoryData=null;const leases=new Set();
  const host=document.createElement('div');host.id='study-canvas-mcgraw-course';host.style.cssText='position:fixed;right:16px;bottom:18px;z-index:2147483600;width:315px;max-width:calc(100vw - 32px)';const root=host.attachShadow({mode:'open'});
  root.innerHTML='<style>:host{font:13px/1.45 system-ui;color:#edf1ff}[hidden]{display:none!important}section{background:#141925;border:1px solid #6d7da5;border-radius:12px;padding:12px;box-shadow:0 7px 28px #0004;max-height:60vh;overflow:auto}h2{font-size:15px;margin:0}p{overflow-wrap:anywhere}button{font:inherit;border:1px solid #627298;border-radius:7px;background:#5365ee;color:white;padding:7px 9px;margin:3px;cursor:pointer}button:disabled{opacity:.45}#stop{background:#693c4d}progress{width:100%;accent-color:#949fff}label.course-choice{display:block;margin:6px 0}#course-list{max-height:180px;overflow:auto}select{font:inherit}small{color:#b9c7e4}.heading{display:flex;align-items:center;justify-content:space-between;gap:8px}.body{max-height:48vh;overflow:auto}#intro{padding:8px;border:1px solid #b88236;border-radius:8px;color:#f2d69a}#setup>label{display:block;margin:5px 0}</style><section><div class="heading"><h2>Canvas Course Auto</h2><button id="toggle" type="button">Open</button></div><p id="status" role="status">Choose courses or scan the assignments on this page.</p><progress id="progress" max="1" value="0" hidden></progress><button id="stop" hidden>Stop course auto</button><div id="course-options" class="body" hidden><div id="setup"><aside id="intro"></aside><fieldset id="course-picker" hidden><legend>Courses to work through</legend><label class="course-choice"><input type="checkbox" id="all-courses"> Select all listed courses</label><div id="course-list"></div><p id="course-note"></p><button id="load-courses" type="button" hidden>View all courses</button></fieldset><label for="pace">Shared Auto speed</label> <select id="pace"><option value="normal">Instant Auto</option><option value="slow">Timed Auto</option><option value="human">Human pace</option></select> <select id="speed" aria-label="Human working speed" hidden><option value="faster">Faster</option><option value="typical" selected>Typical</option><option value="deliberate">Deliberate</option></select><label><input type="checkbox" id="skip-past-due" checked> Skip past-due assignments</label><label><input type="checkbox" id="only-past-due"> Only past-due assignments</label><details id="run-options"><summary>Run options</summary><label title="Applies to Canvas, McGraw, MindTap and Pearson in this Course Auto run. Completed work remains excluded."><input type="checkbox" id="started"> Include previously started work</label><fieldset><legend>Default assignment types · per-course choices below override these</legend><label><input type="checkbox" id="homework-types" checked> Homework / assignments · existing McGraw workflow</label><label><input type="checkbox" id="reading-quizzes"> Canvas reading quizzes · load notebook, then start quiz</label><small>Discussions, file uploads, written responses and unknown types are scan-only.</small></fieldset></details><div id="canvas-inventory"></div><p><button id="start">Scan and start</button> <button id="retry-saved" type="button" hidden>Retry saved issues</button></p><small>Speed is shared with the other adapters. Uses the existing Canvas → McGraw homework workflow in each selected course. Canvas reading quizzes require the separate option; exams and tests are skipped.</small></div><details id="type-report" hidden><summary>Detected assignment types</summary><div id="type-report-body"></div></details><button id="retry" hidden>Retry this assignment</button><button id="reviewed" hidden>I reviewed and saved this assignment · Continue</button><details id="issues" hidden><summary>Assignments needing review</summary><ul id="issue-list"></ul></details></div></section>';
  document.body.append(host);const el=id=>root.getElementById(id),clean=s=>String(s||'').replace(/\s+/g,' ').trim();
  StudyCourseUI.disclosure(el('toggle'),el('course-options'));
  StudyCourseUI.launchButton(el('start'),()=>launchController?.abort());
  const confirmCourseIntro=StudyCourseUI.canvasIntroduction(el('intro'));
  const inventory=StudyCourseUI.inventory(el('canvas-inventory'),()=>({}),data=>{inventoryData=data;selectionLoaded=false;pickerKey='';renderCourses();});
  const testerButton=document.createElement('button');testerButton.id='find-question-type';testerButton.textContent='Find sliders / drag questions (one-time)';testerButton.type='button';el('setup').append(testerButton);
  const attemptOption=document.createElement('label');
  const allowNewAttempt=document.createElement('input');
  allowNewAttempt.type='checkbox';
  attemptOption.append(allowNewAttempt,document.createTextNode(' Allow new Connect attempts during inspection'));
  el('setup').append(attemptOption);
  const testerNote=document.createElement('small');testerNote.textContent='Inspects existing Connect attempts, including scored/past-due work. Answers SmartBook Recharge practice to advance. Stops and tags the first slider, drag or unsupported field. When enabled, Begin may use another available attempt. Connect inspection only navigates questions.';el('setup').append(testerNote);
  function renderCourses(){
    const hub=!!C.hubUrl(location.href);el('course-picker').hidden=!hub||!!inventoryData?.catalog?.courses?.length;
    if(!hub)return;
    const key=JSON.stringify(discovered);
    if(key!==pickerKey){
      pickerKey=key;
      el('course-list').replaceChildren(...discovered.map(course=>{
        const row=document.createElement('label');row.className='course-choice';const box=document.createElement('input');box.type='checkbox';box.value=course.url;box.checked=selected.has(course.url);
        box.onchange=()=>{if(box.checked)selected.add(course.url);else selected.delete(course.url);saveSelection();renderCourses();};row.append(box,document.createTextNode(' '+course.title));return row;
      }));
    }
    const count=discovered.filter(course=>selected.has(course.url)).length;
    el('all-courses').checked=discovered.length>0&&count===discovered.length;el('all-courses').indeterminate=count>0&&count<discovered.length;
    el('all-courses').disabled=!discovered.length;
    el('course-note').textContent=(discovered.length?count+' of '+discovered.length+' courses selected.':'No current courses found yet.')+(catalogError?' '+catalogError:'');
    const disabled=startingCourse||!StudyCourseUI.selectedCanvasCourses(discovered,selected,inventoryData).length&&!inventoryData?.addedCourses?.some(c=>c.enabled);
    el('start').textContent='Start selected courses';el('start').disabled=disabled;
    el('retry-saved').disabled=disabled;
    el('load-courses').hidden=/^\/courses\/?$/.test(location.pathname);
  }
  async function saveSelection(){
    const {canvasCourseSelections={}}=await chrome.storage.local.get('canvasCourseSelections');
    await chrome.storage.local.set({canvasCourseSelections:{...canvasCourseSelections,[location.origin]:[...selected]}});
  }
  async function discover(){
    if(!C.hubUrl(location.href))return;
    if(!selectionLoaded){const {canvasCourseSelections={}}=await chrome.storage.local.get('canvasCourseSelections');selected=new Set((canvasCourseSelections[location.origin]||[]).filter(url=>C.courseUrl(url,location.href)));selectionLoaded=true;}
    if(catalog===null){
      catalog=[];
      try{
        const response=await fetch(location.origin+'/courses',{credentials:'same-origin',signal:AbortSignal.timeout(12000)});
        const url=new URL(response.url);if(!response.ok||url.origin!==location.origin||!/^\/courses\/?$/.test(url.pathname)||!response.headers.get('content-type')?.includes('text/html'))throw Error();
        const html=await response.text();if(html.length>3000000)throw Error();
        catalog=C.discoverCourses(new DOMParser().parseFromString(html,'text/html'),location.origin+'/courses',false);
      }catch{catalogError='Open All Courses if this list is incomplete.';}
    }
    discovered=C.courses([...(inventoryData?.catalog?.courses||[]),...catalog,...C.discoverCourses(document,location.href)].slice(0,500),location.href);renderCourses();
  }
  function inventoryCoursePending(courseUrl){
    const catalog=inventoryData?.catalog;
    if(catalog?.phase!=='scanning')return false;
    const course=catalog.courses.find(item=>item.url===courseUrl);
    return !course?.scannedAt&&!course?.error;
  }
  function assignmentItems(){
    return C.catalog([...document.querySelectorAll('a[href]')]
      .filter(a=>C.itemUrl(a.href,location.href)&&a.getClientRects().length)
      .map(a=>{
      const row=a.closest('.ig-row,[data-assignment-id],.assignment,tr,li')||a.parentElement;
      const due=row?.querySelector('.assignment-date-due,[data-due-at]');
      const time=due?.getAttribute('data-due-at')||due?.getAttribute('datetime')||due?.querySelector('time[datetime]')?.getAttribute('datetime')||row?.querySelector('time[datetime]')?.getAttribute('datetime');
      const dueAt=time?Date.parse(time):C.dueTime(due?.textContent||'');
      const rowText=row?.innerText||'';
      const missing=rowText.split(/\r?\n/).some(line=>/^missing$/i.test(clean(line)));
      const scored=/\b(?:submitted|graded)\b/i.test(rowText.replace(/\bnot(?: yet)? submitted\b/ig,''))||!missing&&/\b\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?\s*(?:pts|points)\b/i.test(rowText);
      const text=clean(row?.innerText||''),submission=String(row?.getAttribute('data-submission-type')||'');
      const kind=row?.querySelector('.icon-discussion,.icon-discussion-check,[data-type="Discussion"]')?'discussion':row?.querySelector('.icon-quiz,[data-type="Quiz"]')?'quiz':/online_upload|file_upload/.test(submission)?'upload':/online_text_entry/.test(submission)?'written':/\b(?:Pearson|MyLab|MindTap|Cengage)\b/i.test(text)?'external':'homework';
      return {title:clean(a.textContent),url:a.href,kind,dueAt:Number.isFinite(dueAt)?dueAt:null,scored};
    }),location.href);
  }
  const runReview=StudyCourseUI.runReview(el('progress'));
  let startingCourse=false;
  function render(){
    runReview.render(run?.phase==='done'?run:lastCourseReport||run);
    const hasSavedIssues=Object.keys(inventoryData?.issueBank||{}).length>0;
    el('retry-saved').hidden=!hasSavedIssues;
    el('retry-saved').disabled=startingCourse;
    const active=run&&run.phase!=='done';el('type-report').hidden=!run?.catalog?.length;StudyCourseUI.typeReport(el('type-report-body'),run?.catalog||[],active&&run?.assignmentTypes||{homework:el('homework-types').checked,quiz:el('reading-quizzes').checked});el('setup').hidden=!!active||!C.entryUrl(location.href);el('stop').hidden=!active;el('reviewed').hidden=!['review','attention'].includes(run?.phase);el('retry').hidden=run?.phase!=='attention';
    el('reviewed').textContent=run?.phase==='attention'?'Skip this assignment · Continue':'I reviewed and saved this assignment · Continue';el('progress').hidden=!run;
    if(startingCourse&&launchController){el('stop').hidden=false;el('stop').textContent='Cancel course launch';}
    if(!run){el('status').textContent=startError||(startingCourse?'Preparing Course Auto · Cancel remains available.':C.hubUrl(location.href)?'Choose the courses you want Course Auto to work through.':'Ready to scan the assignments on this page.');renderCourses();return;}
    el('progress').max=run.phase==='scanning'?run.courses.length:run.items.length||1;el('progress').value=run.phase==='scanning'?run.scanIndex:run.index;
    const item=run.items[run.index],course=run.courses?.[run.scanIndex];
    const labels={scanning:'Scanning '+course?.title,list:run.items[run.index]?.kind==='workflow'?'Starting the enabled publisher workflow…':'Checking the assignments list…',workflow:'Running '+item?.title,opening:'Opening '+item?.title,launching:'Waiting for the assignment provider to launch '+item?.title,training:run.trainingStatus||'Working through '+item?.title,player:'Opening the McGraw player…',starting:'Starting Auto in McGraw…',running:'Working on '+item?.title,submitting:'Submitting '+item?.title+' · waiting for native confirmation…','quiz-running':'Working on '+item?.title,'quiz-review':'Review the quiz and click Submit Quiz in Canvas to continue.',review:'Review and save or submit the current assignment in McGraw before continuing.',attention:'Course Auto needs attention. Review the current assignment.',returning:'Returning to Canvas assignments…',done:!run.items.length&&!run.scanOnly?(run.issues.length===1?run.issues[0].reason:'No eligible assignments. Open Assignments needing review for details.')+(hasSavedIssues?' Open the panel to retry saved issues.':''):'Course run finished.'};
    el('status').textContent=startError||((labels[run.phase]||run.phase)+(!run.items.length&&run.phase==='done'?'':run.phase==='scanning'?' · '+run.scanIndex+' of '+run.courses.length+' courses scanned':' · '+run.index+' of '+run.items.length+' assignments processed'+(item?.courseTitle?' · '+item.courseTitle:'')));
    if(run.scanOnly&&run.phase==='done')el('status').textContent='Read-only scan complete · '+(run.catalog?.length||0)+' assignments classified. No attempts started or answers entered.';
    if(run.tester)el('status').textContent='Question type tester · '+(run.phase==='found'?'Tagged a question for inspection. The McGraw tab is left open.':run.phase==='cleaning'?'Closing this scan’s finished tabs…':run.phase==='inspecting'?'Inspecting questions in '+item?.title:el('status').textContent);
    el('issues').hidden=!run.issues.length;el('issue-list').replaceChildren(...run.issues.map(issue=>{const li=document.createElement('li');li.textContent=issue.title+' · '+issue.reason;return li;}));renderCourses();
    if(globalThis.StudyCourseUI)el('issue-list').replaceChildren(...run.issues.map(issue=>{const li=document.createElement('li'),item=run.items.find(item=>item.title===issue.title);li.append(StudyCourseUI.titleLink({...issue,url:issue.url||item?.url}),document.createTextNode(' · '+issue.reason));return li;}));
  }
  async function refresh(){if(busy)return;busy=true;try{const state=await send('canvasCourseState',{visible:!document.hidden});run=state?.run||null;if(state?.lastReport)lastCourseReport=state.lastReport;if(state?.showFinale)StudyCourseUI.showCourseFinale();inventoryData=await inventory.refresh(true)||inventoryData;await discover();render();if(!run)return;if(['scanning','opening','launching','player','starting'].includes(run.phase)&&Date.now()-run.updated>45000){await send('canvasCourseTimeout');return;}if(C.listUrl(location.href)&&run.phase==='scanning'){
      const courseUrl=run.listUrl.replace(/\/assignments\/?$/,'');
      const types=run.coursePolicies?.[run.listUrl]?.types||run.assignmentTypes;
      if(types?.quiz&&Date.now()-run.updated<30000&&inventoryCoursePending(courseUrl)){
        el('status').textContent='Checking Canvas for missing quizzes in this course…';
        return;
      }
      const items=assignmentItems(),text=document.body.innerText;
      const courseMetadata=inventoryData?.catalog?.courses?.find(course=>course.url===courseUrl);
      const ready=items.length||courseMetadata?.items.some(item=>item.type==='quiz'&&item.missing)||document.querySelector('#assignments .ig-list,#assignment-list,.assignment-list,.ig-list')||/no assignments|no assignments in this group/i.test(text);
      if(!ready||[...document.querySelectorAll('[role="progressbar"],.loading')].some(e=>e.getClientRects().length)){lastScan='';stableScan=0;return;}
      const key=JSON.stringify(items);stableScan=key===lastScan?stableScan+1:1;lastScan=key;
      if(stableScan>=2)await send('canvasCourseScan',{items});
    }else if(['list','returning'].includes(run.phase)&&(C.listUrl(location.href)||run.items[run.index]?.kind==='added-course'&&location.origin+location.pathname===run.returnUrl||run.items[run.index]?.kind==='workflow'&&C.courseUrl(location.href,location.href)===run.items[run.index].url)){const next=await send('canvasCourseListReady');if(next?.open&&!next.navigating)location.assign(next.open);}else if(run.phase==='opening'&&C.assignmentUrl(location.href,run.listUrl)===run.items[run.index]?.url){
      if(run.includeCanvasQuizzes){const links=[...document.querySelectorAll('a[href]')].filter(a=>a.getClientRects().length&&C.quizUrl(a.href,run.listUrl));if(links.length===1){const redirected=await send('canvasCourseQuizRedirect',{url:links[0].href,title:clean(document.querySelector('h1')?.textContent)});if(redirected?.received)return;}}

      const title=clean(document.querySelector('h1')?.textContent),text=document.body.innerText,canvasStatus=C.canvasStatus(text),dueAt=C.dueTime(text),detail={title,status:canvasStatus,dueAt};
      if(!C.detailReady(detail,run.items[run.index].title,run.skipPastDue||run.onlyPastDue||Number.isFinite(run.dueStartAt))){lastDetail='';stableDetail=0;el('status').textContent='Waiting for Canvas to load the assignment score and due date…';return;}
      const key=JSON.stringify(detail);stableDetail=key===lastDetail?stableDetail+1:1;lastDetail=key;
      if(stableDetail>=2)await send('canvasCourseDetail',{title,canvasStatus,dueAt});
    }else if(run.phase==='review'&&C.assignmentUrl(location.href,run.listUrl)===run.items[run.index]?.url)await send('canvasCourseVerifyCanvas',{canvasStatus:C.canvasStatus(document.body.innerText)});}catch(error){el('status').textContent=error.message||'Course Auto lost its connection.';}finally{busy=false;}}
  el('pace').onchange=()=>{el('speed').hidden=el('pace').value!=='human';};
  chrome.storage.sync.get('pacingSettings').then(({pacingSettings={}})=>{if(['normal','slow','human'].includes(pacingSettings.pacingMode))el('pace').value=pacingSettings.pacingMode;if(['faster','typical','deliberate'].includes(pacingSettings.humanSpeed))el('speed').value=pacingSettings.humanSpeed;el('pace').onchange();}).catch(()=>{});
  let startError='',launchController=null,launchStep=null;
  function updateLaunchStep(step,radius){
    launchStep=step;
    StudyCourseUI.setLaunchStep(el('start'),step);
    for(const port of leases){
      try{port.postMessage({type:'launchStep',step,radius});}catch{/* Panel closed. */}
    }
  }
  async function startCourse(tester=false,openNewAttempt=false,scanOnly=false,retrySavedIssues=false,requestedCourses=null,sideOrigin=null){
    tester=tester===true;
    if(!scanOnly&&!await confirmCourseIntro())return {received:false,error:'Read and acknowledge the Course Auto warning first.'};
    if(startingCourse)return {received:false,error:'Course Auto is already starting.'};
    startingCourse=true;
    startError='';
    launchController=new AbortController();
    const launchSignal=launchController.signal;
    const checkLaunch=()=>{if(launchSignal.aborted)throw Error('Course Auto launch canceled.');};
    el('start').disabled=true;
    el('retry-saved').disabled=true;
    try{
      if(!tester&&!scanOnly&&!retrySavedIssues){
        const {signal}=launchController;
        if(signal.aborted||!await StudyCourseUI.launchCountdown(signal,el('start'),updateLaunchStep,sideOrigin)||signal.aborted){
          startError='Course Auto launch canceled.';
          el('status').textContent=startError;
          return {received:true,canceled:true};
        }
      }
      checkLaunch();el('stop').hidden=false;el('stop').textContent='Cancel course launch';
      const {platformMode='auto',pacingSettings={}}=await chrome.storage.sync.get(['platformMode','pacingSettings']);if(!['auto','canvas'].includes(platformMode))throw Error('Choose Automatic mode for McGraw homework, or Canvas/Automatic for quizzes and read-only scans.');
      checkLaunch();
      const options={scanOnly,retrySavedIssues,assignmentTypes:{homework:el('homework-types').checked,quiz:el('reading-quizzes').checked},includeStarted:el('started').checked,...dueSelection(),includeCanvasQuizzes:el('reading-quizzes').checked,tester,allowNewAttempt:tester&&openNewAttempt};
      if(C.hubUrl(location.href)){
        if(!tester)inventoryData=await inventory.refresh(true)||inventoryData;
        checkLaunch();
        await discover();
        checkLaunch();
        const catalog=tester?null:inventoryData;
        const picks=requestedCourses?new Set(requestedCourses):selected;
        options.courses=StudyCourseUI.selectedCanvasCourses(discovered,picks,catalog);
        if(requestedCourses)options.courses=options.courses.filter(course=>picks.has(course.url));
        options.courses=C.courses(options.courses,location.href);
        if(!options.courses.length&&!inventoryData?.addedCourses?.some(c=>c.enabled))throw Error('Enable at least one course to work through.');
        if(!catalog?.catalog?.courses?.length){selected=picks;await saveSelection();}
      }
      else if(C.listUrl(location.href)){
        const courseUrl=location.origin+location.pathname.replace(/\/assignments\/?$/,'');
        inventoryData=await inventory.refresh(true)||inventoryData;
        checkLaunch();
        const types=inventoryData?.policies?.[courseUrl]?.types||options.assignmentTypes;
        if(types.quiz){
          const deadline=Date.now()+15000;
          while(inventoryCoursePending(courseUrl)&&Date.now()<deadline){
            el('status').textContent='Checking Canvas for missing quizzes in this course…';
            await new Promise(resolve=>setTimeout(resolve,500));
            checkLaunch();
            inventoryData=await inventory.refresh(true)||inventoryData;
          }
        }
        options.items=assignmentItems();
      }
      else throw Error('Open the Canvas dashboard, Courses page or assignments list first.');
      if(!tester&&!scanOnly)await chrome.storage.sync.set({pacingSettings:{...pacingSettings,pacingMode:el('pace').value,humanSpeed:el('speed').value}});
      const quizzes=options.includeCanvasQuizzes||Object.values(inventoryData?.policies||{}).some(policy=>policy.enabled!==false&&policy.types?.quiz);
      if(!tester&&!scanOnly&&quizzes&&!retrySavedIssues&&globalThis.StudyReadings){el('status').textContent='Checking the saved reading list before scanning…';await StudyReadings.refreshCatalog(chrome);}
      checkLaunch();
      const result=await send('canvasCourseStart',options);if(!result?.received)throw Error(result?.error||'Could not start Course Auto.');
      if(launchSignal.aborted){await send('canvasCourseStop');throw Error('Course Auto launch canceled.');}
      run=result.run;render();if(!retrySavedIssues)await refresh();return {received:true};
    }catch(error){startError=error.message;el('status').textContent=startError;return {received:false,error:startError};}finally{launchController=null;startingCourse=false;el('stop').textContent='Stop course auto';el('stop').hidden=!run||run.phase==='done';el('start').disabled=false;el('retry-saved').disabled=false;renderCourses();}
  }
  el('all-courses').onchange=()=>{for(const course of discovered){if(el('all-courses').checked)selected.add(course.url);else selected.delete(course.url);}pickerKey='';saveSelection();renderCourses();};
  el('load-courses').onclick=()=>{
    const links=[...document.querySelectorAll('a[href]')].filter(a=>{try{const u=new URL(a.href);return u.origin===location.origin&&/^\/courses\/?$/.test(u.pathname);}catch{return false;}});
    location.assign(links[0]?.href||location.origin+'/courses');
  };
  StudyCourseUI.typeSelection(el('homework-types'),el('reading-quizzes'),()=>render());
  const dueSelection=StudyCourseUI.dateSelection(el('skip-past-due'),el('only-past-due'));
  el('start').onclick=()=>startCourse();
  el('retry-saved').onclick=()=>startCourse(false,false,false,true);
  const showTester=async()=>{const data=await chrome.storage.sync.get('featureSettings');const hidden=!StudyConfig.featureEnabled(data,'testingTools');testerButton.hidden=hidden;allowNewAttempt.closest('label').hidden=hidden;};showTester();chrome.storage.onChanged.addListener((changes,area)=>{if(area==='sync'&&changes.featureSettings)showTester();});
  testerButton.onclick=()=>startCourse(true,allowNewAttempt.checked);
  el('stop').onclick=async()=>{if(launchController){launchController.abort();startError='Course Auto launch canceled.';el('status').textContent=startError;}const result=await send('canvasCourseStop');if(result?.received)await refresh();else if(!startingCourse)el('status').textContent=result?.error||'Could not stop Course Auto.';};
  el('retry').onclick=async()=>{const result=await send('canvasCourseRetry');if(result?.reload)location.reload();else el('status').textContent=result?.error||'Could not retry.';};
  el('reviewed').onclick=async()=>{const result=await send('canvasCourseReviewed');if(!result?.received)el('status').textContent=result?.error||'Could not continue.';};
  chrome.runtime.onConnect.addListener(port=>{if(port.name!=='study-canvas-course-lease'||port.sender?.id!==chrome.runtime.id||port.sender?.url&&!port.sender.url.startsWith(chrome.runtime.getURL('sidepanel/')))return;leases.add(port);host.style.display='none';if(launchStep!==null)port.postMessage({type:'launchStep',step:launchStep});port.onDisconnect.addListener(()=>{leases.delete(port);if(!leases.size)host.style.display='';});});
  chrome.runtime.onMessage.addListener((message,sender,reply)=>{
    if(message.type==='studyStop'&&sender.id===chrome.runtime.id){launchController?.abort();startError='Stopped. Press Go to start Course Auto.';if(run)run.phase='done';render();reply({received:true});return;}
    if(message.type==='canvasCoursePreventVerify'&&sender.id===chrome.runtime.id){
      const frame=document.querySelector('iframe[title="Tool content"]'),title=clean(document.querySelector('h1')?.textContent);
      let valid=false;try{const src=new URL(frame?.src||'',location.href);valid=src.origin===location.origin&&/^\/courses\/\d+\/assignments\/\d+\/tool_launch\/?$/.test(src.pathname)&&frame.getClientRects().length>0;}catch{}
      reply(valid&&title?{received:true,title}:{received:false});return;
    }
    if(message.type==='canvasCoursePanelProbe'&&sender.id===chrome.runtime.id){reply({received:true,status:el('status').textContent,launchPending:!!launchController,hub:!!C.hubUrl(location.href),courses:discovered,selected:[...selected]});return;}
    if(message.type!=='canvasCoursePanelControl'||sender.id!==chrome.runtime.id||sender.tab||sender.url&&!sender.url.startsWith(chrome.runtime.getURL('sidepanel/'))&&!sender.url.startsWith(chrome.runtime.getURL('background/')))return;
    if(message.action==='cancelLaunch'){
      if(!launchController){reply({received:false,error:'The countdown already ended. Use Stop Course Auto to stop an active run.'});return;}
      launchController.abort();
      reply({received:true});return;
    }
    if(message.action==='start'&&message.options?.tester===true&&C.entryUrl(location.href)&&(!run||run.phase==='done')){
      if(C.hubUrl(location.href)){const urls=message.options.courses;if(!Array.isArray(urls)||urls.some(url=>!discovered.some(c=>c.url===url))){reply({received:false,error:'Choose courses first.'});return;}selected=new Set(urls);pickerKey='';}
      startCourse(true,message.options.allowNewAttempt===true).then(reply,error=>reply({received:false,error:error.message}));return true;
    }
    if(message.action==='courses'&&C.hubUrl(location.href)&&(!run||run.phase==='done')){el('load-courses').click();reply({received:true});return;}
    if(message.action==='start'&&C.entryUrl(location.href)&&(!run||run.phase==='done')){const o=message.options||{};if(!['normal','slow','human'].includes(o.pace)||!['faster','typical','deliberate'].includes(o.speed)||typeof o.started!=='boolean'||typeof o.skipPastDue!=='boolean'||o.onlyPastDue!==undefined&&typeof o.onlyPastDue!=='boolean'){reply({received:false,error:'Invalid course options.'});return;}const hub=C.hubUrl(location.href);if(hub&&(!Array.isArray(o.courses)||o.courses.some(url=>typeof url!=='string'||C.courseUrl(url,location.href)!==url))){reply({received:false,error:'Refresh the course list and choose courses again.'});return;}el('pace').value=o.pace;el('speed').value=o.speed;el('started').checked=o.started;el('only-past-due').checked=o.onlyPastDue===true;el('skip-past-due').checked=o.onlyPastDue!==true&&o.skipPastDue;dueSelection.set(o);el('reading-quizzes').checked=o.assignmentTypes?.quiz===true||o.includeCanvasQuizzes===true;el('homework-types').checked=o.assignmentTypes?.homework!==false;const start=startCourse(false,false,false,o.retrySavedIssues===true,hub?o.courses:null,o.launchOrigin);if(o.retrySavedIssues===true){start.then(reply,error=>reply({received:false,error:error.message}));return true;}reply({received:true});return;}else if(message.action==='retry'&&run?.phase==='attention'){el('retry').click();reply({received:true});}else if(message.action==='stop'){el('stop').click();reply({received:true});}else if(message.action==='reviewed'&&['review','attention'].includes(run?.phase)){el('reviewed').click();reply({received:true});}else reply({received:false,error:'Course action is unavailable.'});
  });
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.canvasCourseSelections){selected=new Set(changes.canvasCourseSelections.newValue?.[location.origin]||[]);selectionLoaded=true;pickerKey='';renderCourses();}});
  setInterval(refresh,1800);refresh();
})();
