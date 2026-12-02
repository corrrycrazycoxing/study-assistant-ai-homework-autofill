/* A session-owned queue; Canvas and McGraw pages must prove their role before actions. */
async function canvasTesterCloseTabs(run){
  if(!run.tester||!Array.isArray(run.launchTabs)||run.phase==='found')return;
  const C=StudyCanvasMcGrawCourse,title=run.items[run.index]?.title;
  const tabs=await chrome.tabs.query({});
  for(const tab of tabs){
    if(tab.id===run.tab||run.launchTabs.includes(tab.id)||tab.windowId!==run.windowId)continue;
    let url;try{url=new URL(tab.url);}catch{continue;}
    const cover=url.origin==='https://connect.router.integration.prod.mheducation.com'&&url.pathname==='/app/';
    const player=url.origin==='https://ezto.mheducation.com'&&url.pathname==='/ext/map/index.html';
    const smartbook=url.origin==='https://learning.mheducation.com'&&url.pathname.startsWith('/static/awd/');
    if(!cover&&!player&&!smartbook)continue;
    const label=String(tab.title||'').replace(/^McGraw Hill\s*\|\s*/i,'').replace(/\s*\|\s*$/,'').replace(/^Question\s+\d+\s*-\s*/i,'').replace(/\s*-\s*Connect$/i,'');
    if(!C.titleMatches(label,title))continue;
    try{await chrome.tabs.remove(tab.id);}catch{}
  }
}
// Close only new, bound provider tabs after the assignment has returned.
async function canvasCourseCloseTabs(run){
  if(run.phase!=='cleaning'||run.tester||!Array.isArray(run.launchTabs))return;
  for(const id of new Set([run.coverTab,run.playerTab])){
    if(!Number.isInteger(id)||id===run.tab||run.launchTabs.includes(id))continue;
    let tab;try{tab=await chrome.tabs.get(id);}catch{continue;}if(!tab)continue;
    let url;try{url=new URL(tab.url);}catch{continue;}
    const provider=url.origin==='https://connect.router.integration.prod.mheducation.com'&&url.pathname==='/app/'||url.origin==='https://ezto.mheducation.com'&&url.pathname==='/ext/map/index.html'||url.origin==='https://learning.mheducation.com'&&url.pathname.startsWith('/static/awd/');
    if(!provider)continue;
    try{await chrome.tabs.remove(id);}catch{}
  }
}
var canvasCourseStopEpochs=typeof canvasCourseStopEpochs==='undefined'?new Map():canvasCourseStopEpochs;
async function canvasMcGrawCourse(message,sender){
  const C=StudyCanvasMcGrawCourse;let u=new URL(sender.url||'https://invalid.invalid');
  if(!sender.tab||sender.id!==chrome.runtime.id)throw Error('Invalid course source.');
  const stopAction=['canvasCourseStop','canvasCoursePlayerStop'].includes(message.type);
  const epochKey=sender.tab.id;
  if(stopAction)canvasCourseStopEpochs.set(epochKey,(canvasCourseStopEpochs.get(epochKey)||0)+1);
  const requestEpoch=canvasCourseStopEpochs.get(epochKey)||0;
  const data=await chrome.storage.session.get('canvasMcGrawCourse');let run=data.canvasMcGrawCourse;
  const features=await config();
  const needsMcGraw=message.type==='canvasCourseStart'?false:!!run&&!run.scanOnly&&(run.coursePolicies?Object.values(run.coursePolicies).some(policy=>policy.types?.homework):run.assignmentTypes?.homework!==false);
  if(!StudyConfig.courseAllowed('canvas',features)||needsMcGraw&&!StudyConfig.allowed('mcgraw',features)){
    if(run&&run.phase!=='done'){
      run.phase='done';run.updated=Date.now();await chrome.storage.session.set({canvasMcGrawCourse:run});
      if(run.playerTab)await chrome.tabs.sendMessage(run.playerTab,{type:'studyStop'},{frameId:0}).catch(()=>{});
    }
    if(message.type==='canvasCourseStart')throw Error('Canvas Course Auto or McGraw is disabled in Settings → Platform options.');
    return {received:true,run:null,launch:false,start:false,disabled:true};
  }
  if(message.tester===true&&!StudyConfig.featureEnabled(features,'testingTools'))throw Error('Testing tools are disabled in settings.');
  if(run)for(const issue of run.issues){if(!issue.url){const matches=run.items.filter(item=>item.title===issue.title);if(matches.length===1)issue.url=matches[0].url;}}
  const save=async()=>{
    if(!stopAction&&(canvasCourseStopEpochs.get(epochKey)||0)!==requestEpoch)throw Error('Course Auto was stopped; the pending action was canceled.');
    const latest=(await chrome.storage.session.get('canvasMcGrawCourse')).canvasMcGrawCourse;
    if(!stopAction&&(canvasCourseStopEpochs.get(epochKey)||0)!==requestEpoch)throw Error('Course Auto was stopped; the pending action was canceled.');
    if(message.type!=='canvasCourseStart'&&!stopAction&&latest?.phase==='done'&&run.phase!=='done')throw Error('Course Auto was stopped; start a new run explicitly.');
    if(message.type==='canvasCourseStart'&&sender.documentId){run.ownerDocument=sender.documentId;run.ownerPage=u.origin+u.pathname;}
    run.updated=Date.now();await chrome.storage.session.set({canvasMcGrawCourse:run});if(run.phase==='done'&&globalThis.StudyCanvasWorkflows?.rememberReport)await StudyCanvasWorkflows.rememberReport(run);
  };
  const queueDestination=()=>run.phase==='done'?run.returnUrl:run.phase==='list'&&run.items[run.index]?.kind==='added-course'?run.returnUrl:run.phase==='list'&&run.items[run.index]?.kind==='workflow'?run.items[run.index].url:run.listUrl;
  const prepareScan=()=>{
    // Publisher-only courses often redirect /assignments to Home. Their enabled
    // route and saved Canvas metadata do not depend on that page rendering.
    while(run.scanIndex<run.courses.length){
      const course=run.courses[run.scanIndex],workflow=run.workflows?.[course.url];
      if(!workflow)break;
      const policy=run.coursePolicies[course.listUrl],catalog=C.catalog(policy.metadata||[],course.listUrl);
      run.catalog.push(...catalog.map(item=>({...item,courseTitle:course.title})));
      const items=C.assignments(catalog,course.listUrl,policy.types).filter(item=>!item.scored&&C.dateAllowed(item.dueAt,run)&&(!run.retryIssueBank||C.savedIssue(item,run.retryIssueBank,course.listUrl)));
      run.items.push(...[workflow,...items].map(item=>({...item,listUrl:course.listUrl,courseTitle:course.title})));
      run.scanIndex++;
    }
    if(run.scanIndex>=run.courses.length&&!run.addedQueued){run.items.push(...(run.addedItems||[]));run.addedQueued=true;}
    if(run.scanIndex<run.courses.length){run.phase='scanning';run.listUrl=run.courses[run.scanIndex].listUrl;}
    else if(run.items.length){run.phase='list';run.listUrl=run.items[0].listUrl;}
    else run.phase='done';
  };
  const scanNext=async()=>{
    run.scanIndex++;prepareScan();
    await save();const open=queueDestination();
    await chrome.tabs.update(run.tab,{url:open,active:true});return {received:true,run,open};
  };
  const list=C.listUrl(u.href),isOwner=run?.tab===sender.tab.id&&sender.frameId===0&&u.origin===run.origin;
  if(message.type==='canvasCourseStart'){
    const tester=message.tester===true&&message.scanOnly!==true;
    const duePolicy=C.datePolicy(message);
    const scanOnly=!tester&&message.scanOnly===true,assignmentTypes=C.workTypes(message.assignmentTypes,message.includeCanvasQuizzes);
    const {canvasCoursePolicies={},canvasCatalogs={}}=await (chrome.storage.local?.get(['canvasCoursePolicies','canvasCatalogs'])||{}),policies=tester?{}:canvasCoursePolicies[u.origin]||{};
    const workflowFor=async course=>message.tester!==true&&!scanOnly&&globalThis.StudyCanvasWorkflows?await StudyCanvasWorkflows.courseItem(course):null;
    const typesFor=course=>policies[course]?.types?C.workTypes(policies[course].types):assignmentTypes;
    const metadataFor=course=>canvasCatalogs[u.origin]?.courses?.find(item=>
      item.url===course&&(item.scannedAt||item.items?.length)
    )?.items;
    let includeCanvasQuizzes=!tester&&assignmentTypes.quiz;
    const {mcgrawResultsTester:resultsTester}=await chrome.storage.session.get('mcgrawResultsTester');if(resultsTester&&!['done','found'].includes(resultsTester.phase)&&Date.now()-resultsTester.updated<14400000)throw Error('Stop the McGraw Results tester before starting Course Auto.');
    if(tester){const stored=await chrome.storage.session.get(['autoRun','pending']),autoRun=typeof activeRun==='function'?await activeRun():stored.autoRun;if(autoRun||stored.pending&&Date.now()-stored.pending.time<240000)throw Error('Stop the active answer run with Stop all before inspecting assignments.');}
    const retrySavedIssues=message.retrySavedIssues===true&&!tester&&!scanOnly;
    const {canvasCourseIssueBank={}}=retrySavedIssues?await chrome.storage.local.get('canvasCourseIssueBank'):{};
    const retryIssueBank=retrySavedIssues?canvasCourseIssueBank[u.origin]||{}:null;
    const settings=await config();
    const addedItems=message.tester!==true&&!scanOnly&&!retrySavedIssues&&globalThis.StudyAddedCourses?await StudyAddedCourses.items(u.origin,u.origin+u.pathname):[];
    if(sender.frameId!==0||!C.entryUrl(u.href)||typeof StudyConfig.detect==='function'&&StudyConfig.detect(u.href,settings.canvasOrigins||[])!=='canvas'||!StudyConfig.allowed('canvas',settings))throw Error('Enable Canvas and McGraw in Automatic mode.');
    if(run&&run.phase!=='done'&&Date.now()-run.updated<14400000)throw Error('A Canvas Course Auto run is already active. Stop it first.');
    if(globalThis.StudyCanvasWorkflows){
      const running=await chrome.storage.session.get(['canvasExperimentalRun','mindtapCourse','pearsonCourse']);
      if([running.canvasExperimentalRun,running.mindtapCourse,running.pearsonCourse].some(active=>active&&!['done','stopped','idle','attention'].includes(active.phase)))throw Error('Stop the active publisher workflow before starting Course Auto.');
    }
    if(retryIssueBank&&!Object.keys(retryIssueBank).length)throw Error('There are no saved issues to retry. Use Scan and start to scan normally.');
    if(message.courses!==undefined){
      if(!C.hubUrl(u.href))throw Error('Select courses on the Canvas dashboard or Courses page.');
      const candidates=C.courses(message.courses,u.href),workflows={};
      for(const course of candidates){const item=await workflowFor(course.url);if(item)workflows[course.url]=item;}
      const courses=candidates.filter(course=>scanOnly||policies[course.url]?.enabled!==false&&(typesFor(course.url).homework||typesFor(course.url).quiz||workflows[course.url]));if(!courses.length&&!addedItems.length)throw Error('Check at least one course to work through.');
      includeCanvasQuizzes=false;
      if(!scanOnly){for(const course of courses){const types=typesFor(course.url);if(types.homework&&!StudyConfig.allowed('mcgraw',settings))throw Error('McGraw homework is enabled for '+course.title+' but McGraw is disabled in settings.');if(types.quiz)includeCanvasQuizzes=true;}}
      if(!scanOnly&&includeCanvasQuizzes&&!StudyConfig.featureEnabled(features,'canvasQuizLauncher'))throw Error('Enable the Canvas quiz overview panel before running selected course quizzes.');
      const coursePolicies=Object.fromEntries(courses.map(course=>[course.listUrl,{types:typesFor(course.url),metadata:metadataFor(course.url)}]));
      run={coursePolicies,workflows,addedItems,addedQueued:false,buildId:globalThis.StudyBuild?.id||null,tab:sender.tab.id,origin:u.origin,returnUrl:u.origin+u.pathname,courses,scanIndex:0,listUrl:courses[0]?.listUrl||u.origin+u.pathname,items:[],index:0,phase:'scanning',includeStarted:message.includeStarted===true,includeCanvasQuizzes,assignmentTypes,scanOnly,catalog:[],...duePolicy,retryIssueBank,issues:[],updated:Date.now(),coverTab:null,playerTab:null,attempts:null};
      if(tester){run.tester=true;run.allowNewAttempt=message.allowNewAttempt===true;run.includeStarted=true;run.skipPastDue=false;run.onlyPastDue=false;run.findings=[];}
      prepareScan();await save();await chrome.tabs.update(run.tab,{url:queueDestination(),active:true});return {received:true,run};
    }
    if(!list)throw Error('Open the Canvas assignments list or select courses first.');
    const currentCourse=list.origin+'/courses/'+list.pathname.split('/')[2];
    if(!scanOnly&&policies[currentCourse]?.enabled===false)throw Error('This course is disabled in the Canvas inventory. Enable it before starting Course Auto.');
    const workflow=await workflowFor(currentCourse);
    const selectedTypes=tester?assignmentTypes:typesFor(currentCourse);if(!scanOnly&&!selectedTypes.homework&&!selectedTypes.quiz&&!workflow&&!addedItems.length)throw Error('Select at least one assignment type to run.');if(!scanOnly&&selectedTypes.homework&&!StudyConfig.allowed('mcgraw',settings))throw Error('McGraw is disabled in settings.');
    includeCanvasQuizzes=!tester&&selectedTypes.quiz;if(!scanOnly&&includeCanvasQuizzes&&!StudyConfig.featureEnabled(features,'canvasQuizLauncher'))throw Error('Enable the Canvas quiz overview panel before running this course’s quizzes.');
    const catalog=C.catalog(C.applyMetadata(message.items,list.href,metadataFor(currentCourse)),list.href),items=scanOnly?[]:C.assignments(catalog,list.href,tester?false:selectedTypes).filter(item=>tester||!item.scored&&C.dateAllowed(item.dueAt,duePolicy)&&(!retryIssueBank||C.savedIssue(item,retryIssueBank,list.href)));
    if(workflow)items.push({...workflow,listUrl:list.href,courseTitle:workflow.title});
    items.push(...addedItems);
    if(!scanOnly&&!items.length){
      const summary=retryIssueBank?'No assignments with saved issues match these filters.':'No eligible assignments match these filters.';
      throw Error(summary+' '+C.emptyQueueReason(catalog,list.href,selectedTypes,duePolicy,retryIssueBank));
    }
    run={returnUrl:list.href,buildId:globalThis.StudyBuild?.id||null,tab:sender.tab.id,origin:list.origin,listUrl:list.origin+list.pathname,items,index:0,phase:scanOnly?'done':'list',includeStarted:message.includeStarted===true,includeCanvasQuizzes,assignmentTypes:selectedTypes,scanOnly,catalog,...duePolicy,retryIssueBank,issues:[],updated:Date.now(),coverTab:null,playerTab:null,attempts:null};if(tester){run.tester=true;run.allowNewAttempt=message.allowNewAttempt===true;run.includeStarted=true;run.skipPastDue=false;run.onlyPastDue=false;run.findings=[];}await save();return {received:true,run};
  }
  if(message.type==='canvasCourseState'&&(!run||!isOwner||Date.now()-run.updated>14400000)&&sender.frameId===0&&C.entryUrl(u.href))return {received:true,run:null,lastReport:await globalThis.StudyCanvasWorkflows?.lastReport?.(u.origin)||null};
  if(!run||Date.now()-run.updated>14400000)return {received:false};
  if(run.phase!=='done'&&globalThis.StudyBuild?.id&&run.buildId!==StudyBuild.id){
    const scanning=run.phase==='scanning';run.phase=scanning?'done':'attention';run.updated=Date.now();
    const reason=scanning?'Extension build changed during the course scan. Start a new course run.':'Extension build changed; review the current assignment before continuing.';
    if(!run.issues.some(item=>item.reason===reason))run.issues.push({title:run.items[run.index]?.title||run.courses?.[run.scanIndex]?.title||'',reason});run.buildId=StudyBuild.id;await save();
  }
  if(typeof canvasCourseQuiz==='function'){const quizResult=await canvasCourseQuiz(message,sender,run,save);if(quizResult)return quizResult;}
  if(message.type==='canvasCourseState'){
    if(!isOwner)return {received:false};
    if(sender.documentId&&run.ownerDocument!==sender.documentId&&run.phase!=='done'){
      const page=u.origin+u.pathname;
      if(run.ownerDocument&&run.ownerDocument!==sender.documentId&&run.ownerPage===page&&!['review','attention','quiz-review'].includes(run.phase)){
        run.phase='attention';run.issues.push({title:run.items[run.index]?.title||'',url:page,reason:'Canvas refreshed the same page. Course Auto paused to prevent an unexpected restart. Use Retry this assignment or start a new run.'});
      }
      run.ownerDocument=sender.documentId;run.ownerPage=page;await save();
    }
    if(run.phase==='done'&&globalThis.StudyCanvasWorkflows?.attachReport&&await StudyCanvasWorkflows.attachReport(run))await save();
    if(typeof canvasCourseQuizLocation==='function'&&await canvasCourseQuizLocation(run,sender))await save();
    const destination=(run.returnUrl||run.listUrl||'').replace(/\/$/,'');
    if(message.visible===true&&run.phase==='done'&&run.finalePending&&destination===(u.origin+u.pathname).replace(/\/$/,'')){
      delete run.finalePending;
      await save();
      return {received:true,run,showFinale:true};
    }
    return {received:true,run};
  }
  if(message.type==='canvasCourseScan'){
    if(!isOwner||run.phase!=='scanning'||!list||list.origin+list.pathname.replace(/\/$/,'')!==run.listUrl)return {received:false};
    const course=run.courses[run.scanIndex];
    const coursePolicy=run.coursePolicies?.[run.listUrl];
    const {canvasCatalogs={}}=await (chrome.storage.local?.get('canvasCatalogs')||{});
    const current=canvasCatalogs[run.origin]?.courses?.find(item=>item.url===course.url&&item.scannedAt);
    const metadata=run.tester?undefined:current?.items||coursePolicy?.metadata;
    const catalog=C.catalog(C.applyMetadata(message.items,run.listUrl,metadata),run.listUrl);run.catalog ||= [];run.catalog.push(...catalog.map(item=>({...item,courseTitle:course.title})));
    const items=run.scanOnly?[]:C.assignments(catalog,run.listUrl,run.tester?false:coursePolicy?.types||run.assignmentTypes||C.workTypes(undefined,run.includeCanvasQuizzes)).filter(item=>run.tester||!item.scored&&C.dateAllowed(item.dueAt,run)&&(!run.retryIssueBank||C.savedIssue(item,run.retryIssueBank,run.listUrl)));
    if(run.workflows?.[course.url])items.push(run.workflows[course.url]);
    if(!run.scanOnly&&!items.length){
      const types=coursePolicy?.types||run.assignmentTypes||C.workTypes(undefined,run.includeCanvasQuizzes);
      run.issues.push({title:course.title,url:course.url,reason:C.emptyQueueReason(catalog,run.listUrl,types,run,run.retryIssueBank)});
    }
    run.items.push(...items.map(item=>({...item,listUrl:course.listUrl,courseTitle:course.title})));
    return scanNext();
  }
  if(message.type==='canvasCourseSmartbookFinished'){
    if(sender.frameId!==0||sender.tab.id!==run.playerTab||u.origin!=='https://learning.mheducation.com'||!u.pathname.startsWith('/static/awd/')||!run.smartbook||!run.smartbookReady||run.tester||!['starting','running'].includes(run.phase)||message.confirmed!==true)return {received:false};
    run.smartbookCompletion={index:run.index,playerTab:run.playerTab,confirmedAt:Date.now()};run.phase='returning';await save();
    await chrome.tabs.update(run.tab,{url:run.listUrl,active:true});return {received:true,verified:true};
  }
  if(message.type==='canvasCourseMapSubmission'){
    const owned=sender.frameId===0&&sender.tab.id===run.playerTab&&u.origin==='https://ezto.mheducation.com'&&u.pathname==='/ext/map/index.html'&&!run.smartbook&&!run.tester;
    if(!owned)return {received:false};
    if(message.action==='resume'){
      if(run.phase!=='review'||message.lastQuestion!==true||run.mapSubmission?.index===run.index)return {received:false};
      await beginCanvasMapSubmission(run);return {received:true};
    }
    const submission=run.mapSubmission;
    // A reload can destroy the waiting content script after native submission.
    // Recover only the same assignment's recorded final intent and native receipt route.
    if(message.action==='receipt'){
      if(!['submitting','attention'].includes(run.phase)||!submission||submission.index!==run.index||submission.playerTab!==sender.tab.id||submission.stage!=='confirm'||!submission.total||message.confirmed!==true||u.hash!=='#/activity/activity-completed'||Date.now()-submission.time>14400000)return {received:false};
      submission.confirmedAt=Date.now();run.phase='returning';await save();await chrome.tabs.update(run.tab,{url:run.listUrl,active:true});return {received:true,verified:true};
    }
    if(run.phase!=='submitting'||!submission||submission.id!==message.submissionId||submission.index!==run.index||submission.playerTab!==sender.tab.id||Date.now()-submission.time>120000)return {received:false};
    if(message.action==='repair'){
      const repairs=run.mapRepairs?.index===run.index?run.mapRepairs.questions:[];
      if(submission.stage||!Number.isSafeInteger(message.question)||message.question<1||!Number.isSafeInteger(message.total)||message.total<=message.question||message.total>1000||repairs.includes(message.question)||repairs.length>=10)return {received:true,authorized:false};
      run.mapRepairs={index:run.index,questions:[...repairs,message.question]};submission.stage='repair';submission.question=message.question;await save();return {received:true,authorized:true};
    }
    if(message.action==='repairReady'){
      if(submission.stage!=='repair'||message.question!==submission.question)return {received:false};
      run.phase='player';await save();return {received:true};
    }
    if(message.action==='authorize'){
      const valid=Number.isSafeInteger(message.total)&&message.total>0&&message.total===message.answered&&(!submission.total||submission.total===message.total)&&
        (message.stage==='open'&&!submission.stage||message.stage==='confirm'&&submission.stage==='open');
      if(!valid)return {received:true,authorized:false};
      submission.total=message.total;submission.stage=message.stage;await save();return {received:true,authorized:true};
    }
    if(message.action==='failed'){
      run.phase='attention';submission.error=String(message.reason||'Submission needs review.').slice(0,400);run.issues.push({title:run.items[run.index].title,url:run.items[run.index].url,reason:submission.error});await save();return {received:true};
    }
    if(message.action==='confirmed'&&message.confirmed===true&&submission.stage==='confirm'&&submission.total>0){submission.confirmedAt=Date.now();run.phase='returning';await save();await chrome.tabs.update(run.tab,{url:run.listUrl,active:true});return {received:true,verified:true};}
    return {received:false};
  }
  if(message.type==='canvasCoursePlayerStop'){
    if(sender.tab.id!==run.playerTab||sender.frameId!==0||!['starting','running','attention','review','submitting'].includes(run.phase))throw Error('This player does not own the course run.');
    run.phase='done';run.issues.push({title:run.items[run.index]?.title||'',reason:'Stopped by user.'});await save();if(run.mapSubmission)await chrome.tabs.sendMessage(run.playerTab,{type:'studyStop'},{frameId:0}).catch(()=>{});return {received:true};
  }
  if(message.type==='canvasCourseStop'){
    if(!isOwner)throw Error('Open the course page to stop the queue.');
    const player=run.playerTab;run.phase='done';run.issues.push({title:run.items[run.index]?.title||'',reason:'Stopped by user.'});await save();
    if(run.phase==='done'&&run.quizBase)await chrome.tabs.sendMessage(run.tab,{type:'studyStop'},{frameId:0}).catch(()=>{});
    if(player)await chrome.tabs.sendMessage(player,{type:'studyStop'},{frameId:0}).catch(()=>{});
    if(run.preventFrame!==undefined)await chrome.tabs.sendMessage(run.tab,{type:'preventZoneExternalStop'},{frameId:run.preventFrame}).catch(()=>{});
    if(chrome.storage.session.remove)await chrome.storage.session.remove('preventZoneRun');
    else await chrome.storage.session.set({preventZoneRun:null});
    return {received:true};
  }
  if(message.type==='canvasCourseListReady'){
    const workflow=run.items[run.index];
    const workflowHome=workflow?.kind==='workflow'&&C.courseUrl(u.href,u.href)===workflow.url||workflow?.kind==='added-course'&&u.origin+u.pathname===run.returnUrl;
    if(!isOwner||!workflowHome&&(!list||list.origin+list.pathname.replace(/\/$/,'')!==run.listUrl.replace(/\/$/,'')))return {received:false};
    if(run.phase==='returning'){
      if(run.tester){
        const prior={...run,items:[...run.items]};run.phase='cleaning';await save();
        await canvasTesterCloseTabs(prior);
        const current=(await chrome.storage.session.get('canvasMcGrawCourse')).canvasMcGrawCourse;
        if(!current||current.phase!=='cleaning'||current.index!==run.index||current.tab!==run.tab)return {received:false};
        run=current;run.index++;run.coverTab=null;run.playerTab=null;run.attempts=null;run.phase=run.index>=run.items.length?'done':'list';
        if(run.courses&&run.phase==='list')run.listUrl=run.items[run.index].listUrl;
        await save();
        if((run.courses||workflowHome&&run.phase==='list')&&(run.phase==='done'||workflowHome||(u.origin+u.pathname).replace(/\/$/,'')!==run.listUrl)){const open=queueDestination();await chrome.tabs.update(run.tab,{url:open,active:true});return {received:true,run,navigating:true};}
        return {received:true,run};
      }
      if(run.coverTab||run.playerTab){
        run.phase='cleaning';await save();await canvasCourseCloseTabs(run);
        const latest=(await chrome.storage.session.get('canvasMcGrawCourse')).canvasMcGrawCourse;
        if(latest?.phase!=='cleaning'||latest.tab!==run.tab||latest.index!==run.index)return {received:false};
        run=latest;
      }
      run.index++;run.coverTab=null;run.playerTab=null;run.attempts=null;run.phase=run.index>=run.items.length?'done':'list';
      if(run.phase==='done')run.finalePending=true;
      if(run.courses&&run.phase==='list')run.listUrl=run.items[run.index].listUrl;
      await save();
      if((run.courses||workflowHome&&run.phase==='list')&&(run.phase==='done'||workflowHome||(u.origin+u.pathname).replace(/\/$/,'')!==run.listUrl)){const open=queueDestination();await chrome.tabs.update(run.tab,{url:open,active:true});return {received:true,run,open,navigating:true};}
    }
    if(run.scanOnly||run.phase!=='list')return {received:true,run};
    const workflowItem=run.items[run.index];
    if(['workflow','added-course'].includes(workflowItem?.kind)){
      run.phase='workflow';run.workflowFingerprint=workflowItem.fingerprint;run.workflowToken=crypto.randomUUID();await save();
      try{if(workflowItem.kind==='added-course')await StudyCanvasWorkflows.startAddedItem(workflowItem,sender,{tab:run.tab,index:run.index,token:run.workflowToken,includeStarted:run.includeStarted===true,duePolicy:C.datePolicy(run)});else await StudyCanvasWorkflows.startCourseItem(workflowItem,sender);}
      catch(error){
        const latest=(await chrome.storage.session.get('canvasMcGrawCourse')).canvasMcGrawCourse;
        if(latest?.phase==='workflow'&&latest.index===run.index){run=latest;run.phase='returning';run.issues.push({title:workflowItem.title,url:workflowItem.url,reason:error.message});await save();}
      }
      return {received:true,run};
    }
    const currentItemForIssue=run.items[run.index];
    const {canvasCourseIssueBank:bank={}}=await (chrome.storage.local?.get('canvasCourseIssueBank')||{});
    const savedIssue=run.tester||run.retryIssueBank?null:C.savedIssue(currentItemForIssue,bank[run.origin],currentItemForIssue.listUrl||run.listUrl);
    if(savedIssue){
      run.issues.push({...savedIssue,title:currentItemForIssue.title,reason:'Skipped saved issue. '+savedIssue.reason});
      run.phase='returning';await save();return {received:true,run};
    }
    const currentItem=run.items[run.index],courseUrl=(currentItem.listUrl||run.listUrl).replace(/\/assignments\/?$/,''),{canvasCoursePolicies:livePolicies={}}=await (chrome.storage.local?.get('canvasCoursePolicies')||{}),livePolicy=livePolicies[run.origin]?.[courseUrl];
    if(livePolicy&&(livePolicy.enabled===false||livePolicy.types?.[currentItem.kind==='quiz'?'quiz':'homework']===false)){
      run.phase='returning';run.issues.push({title:currentItem.title,url:currentItem.url,reason:'Skipped: course or assignment type is disabled in the Canvas inventory.'});await save();return {received:true,run};
    }
    delete run.quizBase;delete run.quizNotebook;delete run.quizLaunched;delete run.quizDocument;
    run.phase='opening';run.windowId=sender.tab.windowId;run.launchTabs=(await chrome.tabs.query({})).map(tab=>tab.id);await save();return {received:true,run,open:run.items[run.index].url};
  }
  if(message.type==='canvasCourseDetail'){
    if(!isOwner||run.phase!=='opening'||C.assignmentUrl(u.href,run.listUrl)!==run.items[run.index].url)return {received:false};
    const dueAt=Number.isFinite(message.dueAt)?message.dueAt:null;
    if(!C.detailReady({title:message.title,status:message.canvasStatus,dueAt},run.items[run.index].title,run.skipPastDue||run.onlyPastDue||Number.isFinite(run.dueStartAt)))return {received:true,waiting:true,run};
    run.canvasStatus=message.canvasStatus;
    if(!run.tester&&(run.canvasStatus==='submitted'||run.canvasStatus==='started'&&!run.includeStarted||!C.dateAllowed(dueAt,run))){run.phase='returning';run.issues.push({title:run.items[run.index].title,url:run.items[run.index].url,reason:run.canvasStatus==='submitted'?'Skipped: already submitted or scored.':run.canvasStatus==='started'&&!run.includeStarted?'Skipped: Canvas marks this assignment In Progress and Include started assignments is off.':Number.isFinite(run.dueStartAt)?'Skipped: due date is outside the selected work period.':run.onlyPastDue?'Skipped: not past due.':'Skipped: past due.'});await save();await chrome.tabs.update(run.tab,{url:run.listUrl,active:true});return {received:true,skipped:true,run};}
    if(run.items[run.index].kind==='quiz'){run.phase='attention';run.issues.push({title:run.items[run.index].title,url:run.items[run.index].url,reason:'No supported native Canvas quiz link was found on this assignment.'});await save();return {received:true,run};}
    run.phase='launching';await save();return {received:true,run};
  }
  if(message.type==='canvasCourseVerifyCanvas'){
    if(!isOwner||run.phase!=='review'||C.assignmentUrl(u.href,run.listUrl)!==run.items[run.index].url)return {received:false};
    if(['unfinished','started'].includes(run.canvasStatus)&&message.canvasStatus==='submitted'){run.phase='returning';await save();await chrome.tabs.update(run.tab,{url:run.listUrl,active:true});return {received:true,verified:true};}
    return {received:true,verified:false};
  }
  if(message.type==='canvasCourseLaunch'){
    if(sender.tab.id!==run.tab||u.origin!=='https://connect.router.integration.prod.mheducation.com'||!u.pathname.startsWith('/v1/lms/')||run.phase!=='launching')return {received:false};
    const tabs=await chrome.tabs.query({});const existing=tabs.filter(tab=>tab.id!==run.tab&&tab.windowId===run.windowId&&typeof tab.url==='string'&&tab.url.startsWith('https://connect.router.integration.prod.mheducation.com/app/')&&C.titleMatches(String(tab.title||'').replace(/^McGraw Hill\s*\|\s*/i,'').replace(/\s*\|\s*$/,''),run.items[run.index]?.title));
    if(!run.coverTab&&existing.length===1){
      // LTI can reuse its named cover window. Reconnect the current content script
      // before letting that cover's Begin/Resume guards decide whether to start.
      run.coverTab=existing[0].id;await save();
      await chrome.tabs.reload(run.coverTab);
      await chrome.tabs.update(run.coverTab,{active:true});
      return {received:true,launch:false};
    }
    return {received:true,launch:run.phase==='launching'&&!run.coverTab&&existing.length===0};
  }
  if(['canvasCourseSmartbookWelcome','canvasCourseSmartbookReady'].includes(message.type)){
    if(sender.frameId!==0||u.origin!=='https://learning.mheducation.com'||!u.pathname.startsWith('/static/awd/')||run.phase!=='player'||!run.smartbook||sender.tab.id!==run.coverTab&&sender.tab.openerTabId!==run.coverTab)return {received:false};
    const rechargeWelcome=message.rechargeWelcome===true;
    if(rechargeWelcome?(!run.tester||!run.recharge||run.playerTab&&run.playerTab!==sender.tab.id):!C.titleMatches(message.title,run.items[run.index]?.title))return {received:false};
    if(run.tester&&!run.recharge)return {received:false};
    if(message.action==='recharge'&&!run.recharge)return {received:false};
    if(message.type==='canvasCourseSmartbookWelcome'&&message.action==='continue'&&!run.includeStarted){
      run.issues.push({title:run.items[run.index].title,url:run.items[run.index].url,reason:'Skipped: SmartBook offers Continue Questions and Include started assignments is off.'});
      run.phase='returning';await save();await chrome.tabs.update(run.tab,{url:run.listUrl,active:true});return {received:true,start:false,skip:true};
    }
    run.playerTab=sender.tab.id;if(message.type==='canvasCourseSmartbookReady')run.smartbookReady=true;await save();return {received:true,start:true};
  }
  if(message.type==='canvasCoursePlayerGate'){
    if(sender.frameId!==0||u.origin!=='https://ezto.mheducation.com'||u.pathname!=='/ext/map/index.html'||run.phase!=='player'||sender.tab.id!==run.coverTab&&sender.tab.openerTabId!==run.coverTab||!C.titleMatches(message.title,run.items[run.index]?.title))return {received:false};
    if(!Number.isSafeInteger(message.answered)||message.answered<0||!Number.isSafeInteger(message.total)||message.total<=0||message.answered>message.total)return {received:false};
    if(message.answered>0&&!run.includeStarted){run.phase='returning';run.issues.push({title:run.items[run.index].title,url:run.items[run.index].url,reason:'Skipped: this assignment contains answered questions and Include started assignments is off.'});await save();await chrome.tabs.update(run.tab,{url:run.listUrl,active:true});return {received:true,start:false,skip:true};}
    run.playerTab=sender.tab.id;await save();return {received:true,start:true};
  }
  if(message.type==='canvasCourseCover'){
    if(sender.frameId===0&&u.origin==='https://connect.router.integration.prod.mheducation.com'&&u.pathname==='/v1/ltiv1p3/jwt/heclrReturn'){
      const tab=await chrome.tabs.get(sender.tab.id).catch(()=>null);if(!tab)return {received:false};const current=new URL(tab.url);
      if(current.origin!==u.origin||current.pathname!=='/app/')return {received:false};u=current;
    }
    if(sender.frameId!==0||u.origin!=='https://connect.router.integration.prod.mheducation.com'||u.pathname!=='/app/'||!C.titleMatches(message.title,run.items[run.index]?.title))return {received:false};
    // LTI can reopen a submitted cover after its player has closed. A recorded
    // final intent and a newly increased native attempt count prove completion.
    const intent=run.mapSubmission;
    if(!run.tester&&!run.smartbook&&['submitting','attention'].includes(run.phase)&&intent?.stage==='confirm'&&intent.index===run.index&&intent.playerTab===run.playerTab&&Date.now()-intent.time<14400000&&Number.isSafeInteger(run.attempts)&&C.attempts(message.attempts)>run.attempts&&sender.tab.windowId===run.windowId&&Array.isArray(run.launchTabs)&&!run.launchTabs.includes(sender.tab.id)){
      const previous=await chrome.tabs.get(run.playerTab).catch(()=>null);
      if(!previous||previous.url==='https://connect.mheducation.com/connect/ltiwrapper/ltiaCloseWindow.htm'){
        run.coverTab=sender.tab.id;intent.confirmedAt=Date.now();run.phase='returning';await save();await chrome.tabs.update(run.tab,{url:run.listUrl,active:true});return {received:true,verified:true};
      }
    }
    // McGraw's LTI opens a tab with noopener: Chrome omits openerTabId.
    // Only a new tab in the recorded course window may use that fallback.
    const newLaunch=run.phase==='launching'&&sender.tab.openerTabId===undefined&&Number.isInteger(run.windowId)&&sender.tab.windowId===run.windowId&&Array.isArray(run.launchTabs)&&!run.launchTabs.includes(sender.tab.id);
    if(sender.tab.id!==run.coverTab&&sender.tab.openerTabId!==run.tab&&sender.tab.id!==run.tab&&!newLaunch)return {received:false};
    if(run.tester){
      if(run.phase!=='launching')return {received:false};
      run.coverTab=sender.tab.id;
      const smartbook=/\bsmartbook\b/i.test(run.items[run.index].title);
      const recharge=smartbook&&run.canvasStatus==='submitted'&&/^(?:begin|recharge|resume|continue(?: assignment)?)$/i.test(String(message.action||'').trim());
      const action=String(message.action||'').trim();
      const remaining=[...String(message.attempts||'').matchAll(/\b(\d+)\s+attempt(?:\s*\(s\)|s)?\s+remaining\b/gi)];
      const newAttempt=run.allowNewAttempt===true&&!smartbook&&run.canvasStatus==='submitted'&&
        /^begin$/i.test(action)&&C.attempts(message.attempts)>0&&remaining.length===1&&Number(remaining[0][1])>0;
      if(!newAttempt&&!recharge&&!/^(?:resume|continue(?: assignment)?|view results|review(?: assignment)?)$/i.test(String(message.action||'').trim())){
        run.issues.push({title:run.items[run.index].title,url:run.items[run.index].url,reason:'Tester skipped: no accessible review or eligible new attempt was available.'});run.phase='returning';await save();await chrome.tabs.update(run.tab,{url:run.listUrl,active:true});return {received:true,skip:true};
      }
      run.recharge=recharge;run.smartbook=smartbook;run.smartbookReady=false;run.practiceCount=0;run.practiceKeys=[];
      run.phase='player';await save();await chrome.tabs.update(sender.tab.id,{active:true});return {received:true,start:true,tester:true};
    }
    if(['player','starting','running'].includes(run.phase)&&sender.tab.id===run.coverTab&&run.playerTab===run.coverTab){run.phase='review';await save();}
    if(['review','submitting'].includes(run.phase)&&sender.tab.id===run.coverTab){const now=C.attempts(message.attempts);if(run.attempts!==null&&now!==null&&now>run.attempts){run.phase='returning';await save();await chrome.tabs.update(run.tab,{url:run.listUrl,active:true});return {received:true,verified:true};}return {received:true,run};}
    if(run.phase!=='launching')return {received:false};
    run.coverTab=sender.tab.id;run.attempts=C.attempts(message.attempts);run.smartbook=message.smartbook===true&&/\bsmartbook 2\.0\b/i.test(message.attempts)&&/\bsmartbook\b/i.test(run.items[run.index].title);run.smartbookReady=false;
    if((run.attempts===null&&!run.smartbook)||!C.begin(message.action,run.includeStarted)||run.attempts>0){
      run.issues.push({title:run.items[run.index].title,url:run.items[run.index].url,reason:run.attempts>0?'Skipped: this assignment already has completed attempts.':!run.includeStarted&&/^(?:resume|continue)(?: assignment)?$/i.test(String(message.action||'').trim())?'Skipped: Include started assignments is off.':'Skipped: start status could not be confirmed; manual review needed.'});run.phase='returning';await save();await chrome.tabs.update(run.tab,{url:run.listUrl,active:true});return {received:true,skip:true};
    }
    run.phase='player';await save();if(sender.tab.windowId!==undefined){await chrome.tabs.update(sender.tab.id,{active:true}).catch(()=>{});await chrome.windows.update(sender.tab.windowId,{focused:true}).catch(()=>{});}return {received:true,start:true,run};
  }
  if(message.type==='canvasCourseRechargeReady'){
    if(!run.tester||!run.recharge||run.phase!=='player'||sender.frameId!==0||u.origin!=='https://learning.mheducation.com'||!u.pathname.startsWith('/static/awd/')||message.recharge!==true||sender.tab.id!==run.coverTab&&sender.tab.openerTabId!==run.coverTab)return {received:false};
    run.playerTab=sender.tab.id;run.smartbookReady=true;await save();return {received:true};
  }
  if(message.type==='canvasCourseRechargeStep'){
    if(!run.tester)return {received:true};
    if(!run.recharge||sender.frameId!==0||sender.tab.id!==run.playerTab||u.origin!=='https://learning.mheducation.com'||!u.pathname.startsWith('/static/awd/')||!['starting','running'].includes(run.phase))return {received:true,tester:true,proceed:false};
    if(typeof message.key!=='string'||!/^[a-f0-9]{8,64}$/.test(message.key))return {received:false};
    if(!run.practiceKeys.includes(message.key)){run.practiceKeys.push(message.key);run.practiceCount++;}
    if(message.unsupported||run.practiceCount>200){const issue={title:run.items[run.index].title,url:run.items[run.index].url,question:'Recharge question '+run.practiceCount,reason:message.unsupported?'Found SmartBook field: '+String(message.unsupported).slice(0,150):'Recharge reached the 200-question scan limit.'};run.issues.push(issue);run.findings.push(issue);run.phase='found';await save();return {received:true,tester:true,proceed:false,found:true};}
    await save();return {received:true,tester:true,proceed:true};
  }
  if(message.type==='canvasCourseInspect'){
    if(!run.tester||sender.frameId!==0||u.origin!=='https://ezto.mheducation.com'||u.pathname!=='/ext/map/index.html'||!['player','inspecting'].includes(run.phase)||sender.tab.id!==run.coverTab&&sender.tab.openerTabId!==run.coverTab||run.playerTab&&run.playerTab!==sender.tab.id)return {received:false};
    run.playerTab=sender.tab.id;if(message.ready===true)run.phase='inspecting';await save();return {received:true,inspect:true,title:run.items[run.index].title};
  }
  if(message.type==='canvasCourseInspectResult'){
    if(!run.tester||!['player','inspecting'].includes(run.phase)||sender.frameId!==0||sender.tab.id!==run.playerTab||u.origin!=='https://ezto.mheducation.com'||u.pathname!=='/ext/map/index.html')return {received:false};
    const reason=String(message.reason||'No slider or drag control found.').slice(0,500),finding={title:run.items[run.index].title,url:run.items[run.index].url,question:String(message.question||'').slice(0,180),playerUrl:u.origin+u.pathname+u.hash,reason};
    run.issues.push(finding);
    if(message.found===true){run.findings.push(finding);run.phase='found';await save();return {received:true,found:true};}
    run.phase='returning';await save();await chrome.tabs.update(run.tab,{url:run.listUrl,active:true});return {received:true};
  }
  if(message.type==='canvasCourseRetry'){
    if(!isOwner||run.phase!=='attention'||C.assignmentUrl(u.href,run.listUrl)!==run.items[run.index].url&&StudyCanvasQuiz.base(u.href)!==(run.items[run.index].quizUrl||C.quizUrl(run.items[run.index].url,run.listUrl)))throw Error('Open the current assignment to retry its launch.');
    run.phase='opening';run.coverTab=null;run.playerTab=null;run.windowId=sender.tab.windowId;run.launchTabs=(await chrome.tabs.query({})).map(tab=>tab.id);await save();return {received:true,reload:true};
  }
  if(message.type==='canvasCourseTimeout'){
    if(!isOwner||!['scanning','opening','launching','player','starting'].includes(run.phase)||Date.now()-run.updated<45000)return {received:false};
    if(run.phase==='scanning'){const course=run.courses[run.scanIndex];run.issues.push({title:course.title,url:course.url,reason:'Assignments list did not become ready; course skipped for review.'});return scanNext();}
    run.phase=run.tester?'returning':'attention';run.issues.push({title:run.items[run.index]?.title||'',reason:'The McGraw launch or player did not become ready.'});await save();if(run.tester)await chrome.tabs.update(run.tab,{url:run.listUrl,active:true});return {received:true};
  }
  if(message.type==='canvasCourseReviewed'){
    if(!isOwner||!['review','attention'].includes(run.phase))throw Error('Review and save the current assignment before continuing.');
    run.issues.push({title:run.items[run.index].title,reason:'User reviewed the assignment; completion was not independently verified.'});run.phase='returning';await save();await chrome.tabs.update(run.tab,{url:run.listUrl,active:true});return {received:true};
  }
  return {received:false};
}
async function canvasMcGrawObserve(page,sender){
  const features=await config();if(!StudyConfig.courseAllowed('canvas',features)||!StudyConfig.allowed('mcgraw',features))return;
  const {canvasMcGrawCourse:run}=await chrome.storage.session.get('canvasMcGrawCourse');if(!run||run.tester&&!run.recharge||(globalThis.StudyBuild?.id&&run.buildId!==StudyBuild.id)||!['player','starting','running'].includes(run.phase)||Date.now()-run.updated>14400000)return;
  if(page.platform!=='mcgraw'||sender.frameId!==0||sender.tab.id!==run.coverTab&&sender.tab.openerTabId!==run.coverTab)return;
  if(run.playerTab&&run.playerTab!==sender.tab.id)return;
  if(run.phase==='player'&&run.smartbook&&!run.smartbookReady)return;
  if(run.phase==='player'&&page.controls.start){run.playerTab=sender.tab.id;run.phase='starting';run.updated=Date.now();await chrome.storage.session.set({canvasMcGrawCourse:run});
    const result=await chrome.tabs.sendMessage(sender.tab.id,{type:'studyPageCommand',pageId:page.pageId,action:'start'},sender.documentId?{documentId:sender.documentId}:{frameId:sender.frameId}).catch(()=>null);
    if(!result?.received){run.phase='attention';run.issues.push({title:run.items[run.index].title,reason:'Could not start McGraw Auto.'});await chrome.storage.session.set({canvasMcGrawCourse:run});}return;}
  if(run.phase==='starting'&&page.controls.stop){run.phase='running';run.updated=Date.now();await chrome.storage.session.set({canvasMcGrawCourse:run});return;}
  if(run.phase==='running'&&!page.controls.stop&&!run.tester&&!run.smartbook&&StudyCanvasMcGrawCourse.completed(page.status)&&new URL(sender.url).origin==='https://ezto.mheducation.com'&&new URL(sender.url).pathname==='/ext/map/index.html'&&(run.mapSubmission?.index!==run.index||run.mapSubmission?.stage==='repair')){await beginCanvasMapSubmission(run);return;}
  if(run.phase==='running'&&!page.controls.stop){if(run.tester){run.phase='found';const issue={title:run.items[run.index].title,url:run.items[run.index].url,reason:page.status||'Recharge stopped; inspect this question.'};run.issues.push(issue);run.findings.push(issue);}else{run.phase=StudyCanvasMcGrawCourse.completed(page.status)?'review':'attention';if(run.phase==='attention')run.issues.push({title:run.items[run.index].title,reason:page.status||'McGraw Auto stopped.'});}run.updated=Date.now();await chrome.storage.session.set({canvasMcGrawCourse:run});}
}

async function beginCanvasMapSubmission(run){
  run.mapSubmission={id:crypto.randomUUID(),index:run.index,playerTab:run.playerTab,time:Date.now()};run.phase='submitting';run.updated=Date.now();
  await chrome.storage.session.set({canvasMcGrawCourse:run});
  chrome.tabs.sendMessage(run.playerTab,{type:'canvasMapCourseFinish',submissionId:run.mapSubmission.id},{frameId:0}).catch(async error=>{
    const current=(await chrome.storage.session.get('canvasMcGrawCourse')).canvasMcGrawCourse;
    if(current?.phase!=='submitting'||current.mapSubmission?.id!==run.mapSubmission.id)return;
    current.phase='attention';current.mapSubmission.error=error.message;current.issues.push({title:current.items[current.index].title,reason:'Could not attach submission controls. Refresh the Connect player.'});await chrome.storage.session.set({canvasMcGrawCourse:current});
  });
}
