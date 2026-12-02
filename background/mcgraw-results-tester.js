/* Separate diagnostic owner; Canvas remains the SmartBook Recharge launch path. */
function resultsReviewUrl(value){try{const u=new URL(value);return u.origin==='https://ezto.mheducation.com'&&u.pathname==='/ext/map/index.html';}catch{return false;}}
async function resultsTesterClose(run){
  for(const id of [...new Set([run.workerTab,run.playerTab].filter(Number.isInteger))]){
    if(id===run.tab)continue;
    const tab=await chrome.tabs.get(id).catch(()=>null);if(!tab)continue;
    if(StudyMcGrawResults.listUrl(tab.url)||resultsReviewUrl(tab.url))await chrome.tabs.remove(id).catch(()=>{});
  }
}
async function mcgrawResultsTester(message,sender){
  const R=StudyMcGrawResults;
  if(!StudyConfig.featureEnabled(await config(),'testingTools')&&!/Stop$/.test(message.type))return {received:false,error:'Testing tools are disabled in settings.'};
  if(sender.id!==chrome.runtime.id||sender.frameId!==0||!sender.tab)return null;
  const data=await chrome.storage.session.get(['mcgrawResultsTester','canvasMcGrawCourse','pending']);let run=data.mcgrawResultsTester;
  const save=async()=>{await chrome.storage.session.set({mcgrawResultsTester:run});};
  const active=r=>r&&!['done','found'].includes(r.phase)&&Date.now()-r.updated<14400000;
  const owner=run&&sender.tab.id===run.tab&&R.listUrl(sender.url)===run.url;
  if(message.type==='mcgrawResultsStart'){
    const url=R.listUrl(sender.url),settings=await config();
    if(!url||!StudyConfig.allowed('mcgraw',settings))throw Error('Open the McGraw Results list with McGraw enabled.');
    if(active(run)||active(data.canvasMcGrawCourse)||await activeRun()||data.pending&&Date.now()-data.pending.time<600000)throw Error('Stop the current automation before starting the Results tester.');
    const items=R.items(message.items);if(!items.length)throw Error('No submitted Connect attempt controls were found. SmartBook uses the Canvas tester.');
    run={buildId:globalThis.StudyBuild?.id,url,tab:sender.tab.id,windowId:sender.tab.windowId,phase:'list',index:0,items,issues:[],updated:Date.now(),workerTab:null,playerTab:null};await save();return {received:true,run};
  }
  if(!run)return null;
  const worker=sender.tab.id===run.workerTab&&R.listUrl(sender.url)===run.url;
  const review=run.clicked===true&&resultsReviewUrl(sender.url)&&(sender.tab.id===run.workerTab||sender.tab.id===run.playerTab||sender.tab.openerTabId===run.workerTab&&sender.tab.windowId===run.windowId);
  if(!owner&&!worker&&!review)return null;
  if(Date.now()-run.updated>14400000||globalThis.StudyBuild?.id&&run.buildId!==StudyBuild.id){run.phase='done';await save();return {received:true,inspect:false,run};}
  if(message.type==='mcgrawResultsStop'){
    if(!owner)return {received:false};run.phase='done';run.updated=Date.now();await save();return {received:true,run};
  }
  if(message.type==='mcgrawResultsState'){
    if(worker)return {received:true,worker:true,launch:run.phase==='launching'&&!run.clicked,item:run.items[run.index],run};
    if(!owner)return {received:false};
    if(['launching','inspecting'].includes(run.phase)&&Date.now()-run.updated>(run.phase==='launching'?45000:90000)){
      run.issues.push({...run.items[run.index],url:run.url,reason:'Review launch or question inspection timed out.'});run.phase='returning';await save();
    }
    if(run.phase==='returning'){
      run.phase='cleaning';await save();await resultsTesterClose(run);run.index++;run.workerTab=null;run.playerTab=null;run.clicked=false;run.phase=run.index>=run.items.length?'done':'list';run.updated=Date.now();await save();
    }
    if(run.phase==='list'){
      run.phase='launching';run.updated=Date.now();run.clicked=false;await save();
      try{const tab=await chrome.tabs.create({url:run.url,windowId:run.windowId,openerTabId:run.tab,active:true});run.workerTab=tab.id;await save();}
      catch(error){run.phase='done';run.issues.push({...run.items[run.index],url:run.url,reason:'Could not open the review tab: '+error.message});await save();}
    }
    return {received:true,run};
  }
  if(message.type==='mcgrawResultsLaunch'){
    if(!worker||run.phase!=='launching'||run.clicked||message.title!==run.items[run.index].title||message.attempt!==run.items[run.index].attempt)return {received:false};
    run.clicked=true;run.updated=Date.now();await save();return {received:true,launch:true};
  }
  if(message.type==='mcgrawResultsIssue'){
    if(!worker||run.phase!=='launching')return {received:false};run.issues.push({...run.items[run.index],url:run.url,reason:String(message.reason||'Attempt link could not be opened.').slice(0,500)});run.phase='returning';await save();return {received:true};
  }
  if(message.type==='canvasCourseInspect'){
    if(!review||!['launching','inspecting'].includes(run.phase)||run.playerTab&&run.playerTab!==sender.tab.id)return {received:true,inspect:false};
    run.playerTab=sender.tab.id;if(message.ready)run.phase='inspecting';run.updated=Date.now();await save();return {received:true,inspect:true,title:run.items[run.index].title};
  }
  if(message.type==='canvasCourseInspectResult'){
    if(!review||sender.tab.id!==run.playerTab||!['launching','inspecting'].includes(run.phase))return {received:false};
    const u=new URL(sender.url);run.issues.push({...run.items[run.index],url:run.url,playerUrl:u.origin+u.pathname+u.hash,question:String(message.question||'').slice(0,180),reason:String(message.reason||'Inspection ended.').slice(0,500)});
    run.phase=message.found===true?'found':'returning';run.updated=Date.now();await save();await chrome.tabs.update(run.tab,{active:message.found!==true}).catch(()=>{});return {received:true,found:message.found===true};
  }
  return null;
}
async function mcgrawResultsTabClosed(id){
  const {mcgrawResultsTester:run}=await chrome.storage.session.get('mcgrawResultsTester');if(!run||['done','found','cleaning','returning'].includes(run.phase))return;
  if(id===run.tab)run.phase='done';
  else if(id===run.playerTab||id===run.workerTab){run.issues.push({...run.items[run.index],url:run.url,reason:'The review tab exited before inspection finished.'});run.phase='returning';}
  else return;
  run.updated=Date.now();await chrome.storage.session.set({mcgrawResultsTester:run});
}
