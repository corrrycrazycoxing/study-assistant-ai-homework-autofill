// Course-mode state contains activity status and bounded, answer-free skipped-question receipts.
let mindtapCourseQueue=Promise.resolve();
function mindtapCourseMessage(message,sender){
  const task=mindtapCourseQueue.catch(()=>{}).then(()=>handleMindtapCourseMessage(message,sender));
  mindtapCourseQueue=task;return task;
}
async function handleMindtapCourseMessage(message,sender){
  if(!sender.tab)return {received:false};
  let url;try{url=new URL(sender.url||'');}catch{return {received:false};}
  const host=url.origin==='https://ng.cengage.com'&&url.pathname==='/static/nb/ui/evo/index.html';
  const player=url.origin==='https://aplia.apps.ng.cengage.com'&&url.pathname==='/af/servlet/quiz';
  const assignmentAction=url.searchParams.get('quiz_action');
  const assignmentOverview=player&&assignmentAction==='showContents';
  const assignmentQuestion=player&&assignmentAction==='takeQuiz';
  const read=async()=>((await chrome.storage.session.get('mindtapCourse')).mindtapCourse||null);
  const save=run=>chrome.storage.session.set({mindtapCourse:run});
  const reportedIssues=run=>[...run.skipped,...(run.questionIssues||[]).map(issue=>({id:issue.activityId,title:issue.assignment+' · '+issue.title,reason:issue.reason,url:issue.url,guid:issue.guid}))];
  if(message.type==='mindtapCourseIssues'){
    if(!host&&!player)return {received:false};
    await chrome.tabs.create({url:chrome.runtime.getURL('popup/mindtap-issues.html')});return {received:true};
  }
  const progressReason=reason=>typeof reason==='string'&&(reason.startsWith('MindTap showed Due soon, but its overview did not confirm every attempt was unstarted.')||reason.startsWith('MindTap could not confirm this assignment was untouched.'));
  const canAllowProgress=run=>run.phase==='review'&&!run.includeInProgress&&run.assignments[run.index]?.requiresStartVerification===true&&run.skipped.some(item=>item.id===run.assignments[run.index]?.id&&progressReason(item.reason));
  if(message.type==='mindtapCourseStart'){
    const {mindtapAssignmentRun}=await chrome.storage.session.get('mindtapAssignmentRun');
    if(mindtapAssignmentRun?.tab===sender.tab.id&&mindtapAssignmentRun.phase!=='review')throw Error('An assignment question run is already active in this tab.');
    const categories=Array.isArray(message.selectedCategories)?message.selectedCategories:['apply'];
    const includeInProgress=message.includeInProgress===true;
    if(!host||sender.frameId!==0||categories.length>4||categories.some(key=>!StudyMindTapCourse.categoryKeys.includes(key))||!Array.isArray(message.assignments)||!message.assignments.length||message.assignments.length>200||message.assignments.some(a=>!StudyMindTapCourse.eligible(a,categories,{includeInProgress})))throw Error('Choose supported activity sections and assessments explicitly marked Not started, or explicitly allow in-progress work.');
    const {canvasExperimentalRun:workflow}=await chrome.storage.session.get('canvasExperimentalRun');
    const duePolicy=workflow?.tab===sender.tab.id&&workflow.platform==='mindtap'&&['starting','native'].includes(workflow.phase)?workflow.duePolicy:null;
    if(duePolicy&&globalThis.StudyCourseDates&&message.assignments.some(item=>!StudyCourseDates.allowed(item.dueAt,duePolicy)))throw Error('Assignments must be inside the selected due-date period.');
    const run={tab:sender.tab.id,courseUrl:url.href,assignments:message.assignments,selectedCategories:categories,includeInProgress,index:0,phase:'opening',done:[],skipped:[],skipReviewPause:message.skipReviewPause===true,time:Date.now()};
    await save(run);await chrome.tabs.sendMessage(run.tab,{type:'mindtapCourseOpen',item:run.assignments[0],index:0,total:run.assignments.length},{frameId:0}).catch(()=>{});
    return {received:true,phase:run.phase,title:run.assignments[0].title,total:run.assignments.length};
  }
  if(message.type==='mindtapAssignmentStart'){
    if(!assignmentOverview||sender.frameId===0||!Array.isArray(message.items)||!message.items.length||message.items.length>100)throw Error('Open an Aplia assignment question list before starting Run All Questions.');
    const context=url.searchParams.get('ctx');
    const items=message.items.map(item=>{
      if(!item||typeof item.title!=='string'||!item.title.trim()||item.title.length>300||typeof item.href!=='string'||item.href.length>2000)throw Error('The assignment question list could not be read safely.');
      let target;try{target=new URL(item.href,url.origin);}catch{throw Error('A question link in this assignment is invalid.');}
      if(target.origin!==url.origin||target.pathname!=='/af/servlet/quiz'||target.searchParams.get('quiz_action')!=='takeQuiz'||!/^Q[A-Za-z0-9_-]{8,100}$/.test(target.searchParams.get('quiz_probGuid')||'')||!context||target.searchParams.get('ctx')!==context)throw Error('A question link does not belong to this MindTap assignment.');
      return {id:target.searchParams.get('quiz_probGuid'),title:item.title.trim(),href:target.pathname+target.search};
    });
    const {autoRun,mindtapCourse,mindtapAssignmentRun}=await chrome.storage.session.get(['autoRun','mindtapCourse','mindtapAssignmentRun']);
    if(autoRun?.tab===sender.tab.id||mindtapCourse?.tab===sender.tab.id&&['opening','running','review','submitting'].includes(mindtapCourse.phase)||mindtapAssignmentRun?.tab===sender.tab.id&&mindtapAssignmentRun.phase!=='review')throw Error('Stop the current MindTap automation before starting Run All Questions.');
    const run={tab:sender.tab.id,frame:sender.frameId,origin:url.origin,context,items,index:0,phase:'opening',done:[],time:Date.now()};
    await chrome.storage.session.set({mindtapAssignmentRun:run});
    return {received:true,phase:run.phase,item:items[0],index:0,total:items.length};
  }
  if(message.type==='mindtapAssignmentState'){
    const {mindtapAssignmentRun:run}=await chrome.storage.session.get('mindtapAssignmentRun');
    if(!player||run?.tab!==sender.tab.id||url.searchParams.get('ctx')!==run.context)return {received:true,running:false};
    if(Date.now()-run.time>4*60*60*1000){await chrome.storage.session.remove('mindtapAssignmentRun');return {received:true,running:false};}
    return {received:true,running:true,phase:run.phase,index:run.index,total:run.items.length,item:run.items[run.index]||null,done:run.done.length};
  }
  if(message.type==='mindtapAssignmentReady'){
    const {mindtapAssignmentRun:run}=await chrome.storage.session.get('mindtapAssignmentRun');
    if(!assignmentQuestion||run?.tab!==sender.tab.id||url.searchParams.get('ctx')!==run.context||url.searchParams.get('quiz_probGuid')!==run.items[run.index]?.id||run.phase!=='opening')return {received:false};
    run.phase='running';run.time=Date.now();await chrome.storage.session.set({mindtapAssignmentRun:run});
    return {received:true,start:true,index:run.index,total:run.items.length,title:run.items[run.index].title};
  }
  if(message.type==='mindtapAssignmentFinished'){
    const {mindtapAssignmentRun:run}=await chrome.storage.session.get('mindtapAssignmentRun');
    if(!assignmentOverview||run?.tab!==sender.tab.id||url.searchParams.get('ctx')!==run.context||run.phase!=='running')return {received:false};
    run.done.push(run.items[run.index]);run.index++;run.time=Date.now();
    if(run.index>=run.items.length)run.phase='review';else run.phase='opening';
    await chrome.storage.session.set({mindtapAssignmentRun:run});
    return {received:true,phase:run.phase,done:run.phase==='review',index:run.index,total:run.items.length,item:run.items[run.index]||null,completed:run.done.length};
  }
  if(message.type==='mindtapAssignmentStop'){
    const {mindtapAssignmentRun:run}=await chrome.storage.session.get('mindtapAssignmentRun');
    if(!player||run?.tab!==sender.tab.id)return {received:false};
    await chrome.storage.session.remove('mindtapAssignmentRun');return {received:true};
  }
  const run=await read();
  if(message.type==='mindtapCourseState'){
    if(!host||sender.frameId!==0||run?.tab!==sender.tab.id)return {received:true,phase:'idle',eligible:0};
    if(Date.now()-run.time>4*60*60*1000){await chrome.storage.session.remove('mindtapCourse');return {received:true,phase:'idle',eligible:0};}
    return {received:true,phase:run.phase,index:run.index,total:run.assignments.length,title:run.assignments[run.index]?.title||'',done:run.done.length,submitted:run.submitted?.length||0,skipped:run.skipped.length,skippedQuestions:run.questionIssues?.length||0,skippedItems:reportedIssues(run),reason:run.skipped.findLast(item=>item.id===run.assignments[run.index]?.id)?.reason||'',skipReviewPause:run.skipReviewPause,activityId:run.assignments[run.index]?.id,canAllowProgress:canAllowProgress(run)};
  }
  if(message.type==='mindtapCourseStop'){
    if((!host||sender.frameId!==0)&&!player)return {received:false};
    const state=await chrome.storage.session.get(['autoRun','pending','mindtapAssignmentRun']);
    const keys=[];if(run?.tab===sender.tab.id)keys.push('mindtapCourse');
    if(state.mindtapAssignmentRun?.tab===sender.tab.id)keys.push('mindtapAssignmentRun');
    if(state.autoRun?.platform==='mindtap'&&state.autoRun.tab===sender.tab.id)keys.push('autoRun');
    if(state.pending?.platform==='mindtap'&&state.pending.tab===sender.tab.id){if(typeof cancel==='function')await cancel(state.pending);else keys.push('pending');}
    if(keys.length)await chrome.storage.session.remove(keys);
    await chrome.tabs.sendMessage(sender.tab.id,{type:'studyStop'}).catch(()=>{});
    return {received:true};
  }
  if(!run||sender.tab.id!==run.tab||Date.now()-run.time>4*60*60*1000)return {received:false};
  if(message.type==='mindtapCourseAllowProgress'){
    const item=run.assignments[run.index];
    if(!host||sender.frameId!==0||!canAllowProgress(run)||message.includeInProgress!==true||message.activityId!==item.id||message.index!==run.index)return {received:false,error:'This assignment is no longer waiting for in-progress permission. Refresh the course panel.'};
    const target=new URL(run.courseUrl);
    if(target.origin!==url.origin||target.pathname!==url.pathname||target.searchParams.get('deploymentId')!==url.searchParams.get('deploymentId')||!/^\d{1,16}$/.test(item.id))return {received:false};
    target.searchParams.set('id',item.id);
    const previous=structuredClone(run),retryAt=Date.now();
    const {platformSettings={}}=await chrome.storage.sync.get('platformSettings');
    await chrome.storage.sync.set({platformSettings:{...platformSettings,mindtap:{...platformSettings.mindtap,includeInProgress:true}}});
    // Do not revive a run stopped while its preference was saving.
    const current=await read();if(current?.phase!=='review'||current.index!==run.index||current.tab!==run.tab||current.time!==run.time)return {received:false};
    run.includeInProgress=true;run.phase='opening';run.time=retryAt;
    run.skipped=run.skipped.filter(entry=>entry.id!==item.id||!progressReason(entry.reason));
    delete run.startVerified;delete run.verifiedContext;delete run.verifiedFrame;
    await save(run);
    try{await chrome.tabs.update(run.tab,{url:target.href});}
    catch(error){const latest=await read();if(latest?.time===retryAt&&latest.phase==='opening')await save(previous);throw error;}
    return {received:true,phase:'opening',activityId:item.id,index:run.index};
  }
  // Submission is scoped to the current native activity and the frame that ran it.
  // Never let an old overview submit after the queue has advanced.
  const currentItem=run.assignments[run.index];
  const ownsPlayer=()=>{
    if(!player||sender.frameId!==run.verifiedFrame||url.searchParams.get('ctx')!==run.verifiedContext)return false;
    let outer;try{outer=new URL(sender.tab.url);}catch{return false;}
    const course=new URL(run.courseUrl);
    return outer.origin===course.origin&&outer.pathname===course.pathname&&outer.searchParams.get('deploymentId')===course.searchParams.get('deploymentId')&&outer.searchParams.get('id')===currentItem?.id;
  };
  if(message.type==='mindtapCourseQuestionSkipped'){
    const guid=url.searchParams.get('quiz_probGuid');
    if(!assignmentQuestion||!ownsPlayer()||!['running','review'].includes(run.phase)||run.submission||run.autoSubmitAttempted||!/^Q[A-Za-z0-9_-]{8,100}$/.test(guid||''))return {received:false};
    const prefs=await chrome.storage.sync.get('platformSettings');
    if(message.manual!==true&&prefs.platformSettings?.mindtap?.skipQuestionErrors!==true)return {received:false,error:'Automatic question skipping is off.'};
    let overview;try{overview=new URL(message.overview,url.origin);}catch{return {received:false};}
    if(overview.origin!==url.origin||overview.pathname!==url.pathname||overview.searchParams.get('ctx')!==run.verifiedContext||overview.searchParams.get('quiz_action')!=='showContents')return {received:false};
    const receipt=message.receipt;
    if(receipt?.guid!==guid||typeof message.reason!=='string'||!message.reason.trim()||!Array.isArray(receipt.parts)||receipt.parts.length>30||JSON.stringify(receipt).length>30000)return {received:false};
    run.questionIssues ||= [];
    if(run.questionIssues.some(issue=>issue.activityId===currentItem.id&&issue.guid===guid))return {received:false,error:'This question was already skipped in this run. Review it manually.'};
    const outer=new URL(run.courseUrl);outer.searchParams.set('id',currentItem.id);
    // Store a durable, bounded, answer-free receipt with a safe activity route.
    for(const key of [...outer.searchParams.keys()])if(!['deploymentId','eISBN','id','snapshotId'].includes(key))outer.searchParams.delete(key);
    const cleanText=(value,max)=>String(value||'').replace(/[\u0000-\u001f]/g,' ').slice(0,max);
    const issue={activityId:currentItem.id,assignment:currentItem.title,guid,title:cleanText(message.title,300)||'Question',reason:cleanText(message.reason,500),question:cleanText(receipt.question,2000),step:cleanText(receipt.step,100),parts:receipt.parts.map(part=>({label:cleanText(part?.label,100),prompt:cleanText(part?.prompt,600),types:(Array.isArray(part?.types)?part.types:[]).slice(0,10).map(t=>cleanText(t,100))})),url:outer.href,time:Date.now()};
    const stored=await chrome.storage.local.get('mindtapQuestionIssues');
    await chrome.storage.local.set({mindtapQuestionIssues:[...(Array.isArray(stored.mindtapQuestionIssues)?stored.mindtapQuestionIssues:[]),issue].slice(-200)});
    run.questionIssues=[...run.questionIssues,issue].slice(-200);run.phase='running';run.skipTransition={guid,context:run.verifiedContext,frame:sender.frameId,time:Date.now()};run.time=Date.now();await save(run);
    return {received:true,overview:overview.href};
  }
  if(message.type==='mindtapCourseQuestionLaunch'){
    const permission=run.initialOverview;
    if(!assignmentOverview||run.phase!=='running'||!ownsPlayer()||!permission||!sender.documentId||permission.documentId!==sender.documentId||Date.now()-permission.time>90000)return {received:false};
    let target;try{target=new URL(message.href,url.origin);}catch{return {received:false};}
    const guid=target.searchParams.get('quiz_probGuid');
    if(target.origin!==url.origin||target.pathname!==url.pathname||target.searchParams.get('quiz_action')!=='takeQuiz'||target.searchParams.get('ctx')!==run.verifiedContext||!/^Q[A-Za-z0-9_-]{8,100}$/.test(guid||''))return {received:false};
    run.questionLaunch={guid,time:Date.now(),frame:sender.frameId,context:run.verifiedContext};delete run.initialOverview;await save(run);return {received:true};
  }
  const submissionEnabled=async()=>{
    const data=await chrome.storage.sync.get('platformSettings');
    return data.platformSettings?.mindtap?.autoSubmitAssignments===true;
  };
  const submissionState=()=>({received:true,phase:run.phase,title:currentItem?.title||'',index:run.index,total:run.assignments.length,token:run.submission?.token,clicked:run.submission?.clicked===true,confirmedClick:run.submission?.confirmedClick===true,attempted:run.autoSubmitAttempted===true});
  if(message.type==='mindtapCourseReviewState'){
    if(!ownsPlayer()||!['review','submitting'].includes(run.phase))return {received:false};
    return submissionState();
  }
  if(message.type==='mindtapCourseSubmitClaim'){
    if(!assignmentOverview||!ownsPlayer()||run.phase!=='review'||run.autoSubmitAttempted||!run.done.some(item=>item.id===currentItem.id)||run.skipped.some(item=>item.id===currentItem.id)||!Number.isSafeInteger(message.questions)||message.questions<1||message.questions>100||message.completed!==message.questions||!await submissionEnabled())return {received:false};
    const latest=await read();if(latest?.time!==run.time||latest.phase!==run.phase||latest.index!==run.index)return {received:false};
    run.submission={token:globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random(),documentId:sender.documentId,clicked:false};
    run.autoSubmitAttempted=true;run.phase='submitting';run.time=Date.now();await save(run);return submissionState();
  }
  if(message.type==='mindtapCourseSubmitClick'||message.type==='mindtapCourseSubmitConfirm'||message.type==='mindtapCourseSubmitCancel'||message.type==='mindtapCourseSubmitted'){
    if(!ownsPlayer()||run.phase!=='submitting'||message.token!==run.submission?.token)return {received:false};
    if(message.type==='mindtapCourseSubmitClick'){
      if(!assignmentOverview||run.submission.clicked||run.submission.documentId!==sender.documentId||!await submissionEnabled())return {received:false};
      const latest=await read();if(latest?.submission?.token!==message.token||latest.phase!=='submitting')return {received:false};
      run.submission.clicked=true;run.time=Date.now();await save(run);return {received:true};
    }
    if(message.type==='mindtapCourseSubmitConfirm'){
      if(!assignmentOverview||!run.submission.clicked||run.submission.confirmedClick||run.submission.documentId!==sender.documentId||!await submissionEnabled())return {received:false};
      const latest=await read();if(latest?.submission?.token!==message.token||latest.phase!=='submitting')return {received:false};
      run.submission.confirmedClick=true;run.time=Date.now();await save(run);return {received:true};
    }
    if(message.type==='mindtapCourseSubmitCancel'){
      run.phase='review';if(!run.submission.clicked){delete run.autoSubmitAttempted;delete run.submission;}run.time=Date.now();await save(run);return {received:true};
    }
    if(!run.submission.confirmedClick||message.confirmed!==true)return {received:false};
    run.submitted=[...new Set([...(run.submitted||[]),currentItem.id])];
    return nextAssignment();
  }
  async function nextAssignment(){
    run.index++;run.time=Date.now();delete run.startVerified;delete run.verifiedContext;delete run.verifiedFrame;delete run.submission;delete run.autoSubmitAttempted;delete run.skipTransition;delete run.initialOverview;delete run.questionLaunch;
    if(run.index>=run.assignments.length){run.phase='done';await save(run);await chrome.tabs.sendMessage(run.tab,{type:'mindtapCourseReview',index:run.index,total:run.assignments.length,completed:run.done.length,submitted:run.submitted?.length||0,skipped:run.skipped.length,skippedItems:reportedIssues(run),done:true},{frameId:0}).catch(()=>{});return {received:true,phase:'done'};}
    run.phase='opening';await save(run);
    await chrome.tabs.sendMessage(run.tab,{type:'mindtapCourseOpen',item:run.assignments[run.index],index:run.index,total:run.assignments.length},{frameId:0}).catch(()=>{});
    return {received:true,phase:'opening',title:run.assignments[run.index].title,index:run.index,total:run.assignments.length};
  }
  if(message.type==='mindtapCourseReady'){
    if(!player||run.phase!=='opening'&&run.phase!=='running')return {received:false};
    // An already running course is context, not permission to start again on
    // every page mount. Only a fresh native transition may reconnect Auto.
    const opening=run.phase==='opening';
    const transition=run.skipTransition;
    const skippedQuestion=assignmentOverview&&transition&&transition.context===url.searchParams.get('ctx')&&transition.frame===sender.frameId&&Date.now()-transition.time<=90000&&sender.documentId?transition.guid:null;
    if(opening&&Date.now()-run.time>90000)return {received:false,error:'Course launch expired. Use Start Course Auto to start again.'};
    const item=run.assignments[run.index];
    if(item?.requiresStartVerification||sender.tab.url){
      let outer;try{outer=new URL(sender.tab.url);}catch{}
      const course=new URL(run.courseUrl);
      const matchingActivity=outer?.origin===course.origin&&outer.pathname===course.pathname&&outer.searchParams.get('deploymentId')===course.searchParams.get('deploymentId')&&outer.searchParams.get('id')===item.id;
      if(!matchingActivity||!url.searchParams.get('ctx'))return {received:false,error:'Open the matching assignment overview so Course Mode can verify its attempts before answering.'};
    }
    if(item?.requiresStartVerification&&!run.startVerified){
      if(!assignmentOverview||message.overviewReadable!==true)return {received:false,error:'Open the matching assignment overview so Course Mode can verify its attempts before answering.'};
      if(message.untouched!==true&&!run.includeInProgress){
        const reason='MindTap could not confirm this assignment was untouched. Allow in-progress work and retry, or review this assignment manually.';
        run.skipped.push({id:item.id,title:item.title,category:item.category,reason});run.phase='review';await save(run);
        await chrome.tabs.sendMessage(run.tab,{type:'mindtapCourseReview',title:item.title,index:run.index,total:run.assignments.length,completed:run.done.length,skipped:run.skipped.length,reason,activityId:item.id,canAllowProgress:true},{frameId:0}).catch(()=>{});
        return {received:true,start:false,error:reason};
      }
      run.startVerified=true;run.verifiedContext=url.searchParams.get('ctx');run.verifiedFrame=sender.frameId;
    }
    if(item?.requiresStartVerification&&(sender.frameId!==run.verifiedFrame||url.searchParams.get('ctx')!==run.verifiedContext))return {received:false};
    run.verifiedFrame=sender.frameId;run.verifiedContext=url.searchParams.get('ctx');
    const launch=run.questionLaunch;
    const launched=assignmentQuestion&&launch&&launch.guid===url.searchParams.get('quiz_probGuid')&&launch.frame===sender.frameId&&launch.context===run.verifiedContext&&Date.now()-launch.time<=90000;
    if(launched)delete run.questionLaunch;
    if((opening||skippedQuestion)&&assignmentOverview&&sender.documentId)run.initialOverview={documentId:sender.documentId,time:Date.now()};
    if(skippedQuestion)delete run.skipTransition;
    run.phase='running';run.time=Date.now();await save(run);
    return {received:true,start:opening||!!launched||!!skippedQuestion,continuation:!opening&&!launched&&!skippedQuestion,skippedQuestion,skipReviewPause:run.skipReviewPause,title:item?.title||'',index:run.index,total:run.assignments.length};
  }
  if(message.type==='mindtapCourseFinished'||message.type==='mindtapCourseBlocked'){
    if(!player||run.phase!=='running'||run.verifiedFrame!==sender.frameId||run.verifiedContext!==url.searchParams.get('ctx'))return {received:false};
    const unresolved=(run.questionIssues||[]).filter(issue=>issue.activityId===currentItem.id);
    if(message.type==='mindtapCourseFinished'&&unresolved.length){
      if(!run.skipped.some(item=>item.id===currentItem.id))run.skipped.push({...currentItem,reason:unresolved.length+' question(s) skipped for review. Assignment was not submitted.'});
      const prefs=await chrome.storage.sync.get('platformSettings');
      if(prefs.platformSettings?.mindtap?.skipQuestionErrors===true)return nextAssignment();
    }
    else if(message.type==='mindtapCourseFinished')run.done.push(run.assignments[run.index]);
    else {
      const reason=typeof message.reason==='string'?message.reason.slice(0,300):'Needs manual review';
      run.skipped.push({id:run.assignments[run.index]?.id||'',title:run.assignments[run.index]?.title||'Assignment',category:run.assignments[run.index]?.category||'',reason});
    }
    run.phase='review';run.time=Date.now();await save(run);
    await chrome.tabs.sendMessage(run.tab,{type:'mindtapCourseReview',blocked:message.type==='mindtapCourseBlocked',title:run.assignments[run.index]?.title||'',index:run.index,total:run.assignments.length,completed:run.done.length,skipped:run.skipped.length,reason:message.reason||''},{frameId:0}).catch(()=>{});
    return {received:true,phase:'review'};
  }
  if(message.type==='mindtapCourseContinue'){
    if((!host||sender.frameId!==0)&&!ownsPlayer()||run.phase!=='review')return {received:false};
    return nextAssignment();
  }
  return {received:false};
}
