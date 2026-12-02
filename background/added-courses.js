/* Saved URLs and public course metadata only. Never persist login fields. */
(() => {
  const key='canvasAddedCourses';let writes=Promise.resolve();
  const serial=fn=>{const task=writes.then(fn);writes=task.catch(()=>{});return task;};
  async function list(origin){return ((await chrome.storage.local.get(key))[key]?.[origin]||[]).map(record=>({...record}));}
  async function edit(origin,fn){return serial(async()=>{const data=(await chrome.storage.local.get(key))[key]||{},courses=data[origin]||[];await fn(courses);data[origin]=courses;await chrome.storage.local.set({[key]:data});return courses;});}
  async function items(origin,returnUrl){return (await list(origin)).filter(c=>c.enabled).map(c=>{const safe=StudyAddedCourseLinks.normalize(c.url);return {kind:'added-course',id:c.id,url:safe.url,title:c.title,platform:safe.platform,listUrl:returnUrl,fingerprint:StudySecurity.hash({id:c.id,url:safe.url,platform:safe.platform})};});}
  async function record(run,result,error){
    let report;
    await edit(run.origin,courses=>{const course=courses.find(c=>c.id===run.addedId);if(!course)return;
      if(error){course.status=error;return;}
      const assignments=(result.assignments||[]).slice(0,500).map(a=>({id:String(a.id||'').slice(0,100),title:String(a.title||'Assignment').slice(0,300),status:String(a.status||'Listed').slice(0,150),eligible:a.eligible===true,dueAt:globalThis.StudyCourseDates?.parse(a.dueAt)||null,dueText:String(a.dueText||'').slice(0,120),completed:a.completed===true}));
      report={lastChecked:Date.now(),totalAssignments:result.totalAssignments??assignments.length,eligibleAssignments:assignments.filter(a=>a.eligible).length,assignments};Object.assign(course,report,{status:'Confirmed · '+report.eligibleAssignments+' eligible assignments'});
    });return report||{lastChecked:Date.now(),eligibleAssignments:0,totalAssignments:0};
  }
  async function scan(origin,sender,options={}){
    const courses=[...(await list(origin)).map(course=>({...course,kind:'added-course'})),...(options.routes||[])],report=[];
    for(const course of courses){
      await options.check?.();let run;
      try{
        const tab=await chrome.tabs.get(sender.tab?.id||sender.tabId);
        const owner={id:chrome.runtime.id,frameId:0,tab,url:tab.url};
        const item={...course,fingerprint:course.fingerprint||StudySecurity.hash({id:course.id,url:course.url,platform:course.platform})};
        if(course.kind==='added-course')await edit(origin,rows=>{const found=rows.find(c=>c.id===course.id);if(found)found.status='Checking assignments…';});
        ({run}=course.kind==='added-course'?await StudyCanvasWorkflows.startAddedItem(item,owner,null,true):await StudyCanvasWorkflows.startCheck(item,owner));
        while(true){
          await options.check?.();const current=await StudyCanvasWorkflows.snapshot(origin);
          if(current?.id!==run.id)throw Error('Publisher check changed.');
          if(['done','attention','stopped'].includes(current.phase)){if(current.error)throw Error(current.error);break;}
          await new Promise(resolve=>setTimeout(resolve,500));
        }
        report.push({id:course.id,title:course.title,status:'checked'});
      }catch(error){
        if(course.kind==='added-course')await record({origin,addedId:course.id},null,error.message);
        report.push({id:course.id,title:course.title,status:error.message});await options.check?.();
      }finally{if(run)await StudyCanvasWorkflows.closeCheck(run.id,origin);}
      await options.progress?.(course,report.length,courses.length);
    }
    return report;
  }
  async function login(course,username,password){
    if(password&&!course.loginUrl)throw Error('ADD_LOGIN_LINK · Open the course and sign in on the publisher website.');
    const tab=await chrome.tabs.create({url:course.loginUrl||course.url,active:true});
    if(!password)return;
    if(!await chrome.permissions.contains({origins:['https://login.pearson.com/*']}))throw Error('ADD_LOGIN_PERMISSION · Pearson sign-in access is required.');
    const end=Date.now()+30000;let filled=false;
    try{
      while(Date.now()<end){
        const current=await chrome.tabs.get(tab.id);if(current.status!=='complete'){await new Promise(resolve=>setTimeout(resolve,300));continue;}const url=new URL(current.url);
        if(url.origin!=='https://login.pearson.com'||url.pathname!=='/v1/piapi/iesui/signin')throw Error('ADD_LOGIN_DESTINATION · Sign-in moved to another page. Complete it there.');
        const results=await chrome.scripting.executeScript({target:{tabId:tab.id},func:async(name,secret,destination)=>{
          if(location.origin!=='https://login.pearson.com'||location.pathname!=='/v1/piapi/iesui/signin'||new URL(location.href).searchParams.get('login_success_url')!==destination)return false;
          const user=document.querySelector('#username'),pass=document.querySelector('#password'),submit=document.querySelector('#submitBttn');
          const shown=e=>e&&e.getClientRects().length&&!e.disabled;
          if(!shown(user)||!shown(pass)||pass.type!=='password'||!shown(submit))return false;
          const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
          const original=location.href;
          for(const [el,value] of [[user,name],[pass,secret]]){
            set.call(el,'');el.focus();
            for(const character of value){if(!el.isConnected||location.href!==original)return false;set.call(el,el.value+character);el.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(resolve=>setTimeout(resolve,20));}
            el.dispatchEvent(new Event('change',{bubbles:true}));
          }
          // The user completes Pearson's native Sign in and any verification.
          submit.focus();return true;
        },args:[username,password,new URL(course.loginUrl).searchParams.get('login_success_url')]});
        if(results?.[0]?.result){filled=true;break;}await new Promise(resolve=>setTimeout(resolve,300));
      }
      if(!filled)throw Error('ADD_LOGIN_NOT_READY · Complete sign-in directly on Pearson.');
    }finally{username='';password='';}
  }
  async function handle(message,sender){
    const origin=await StudyCanvasCatalog.originFor(message,sender);let courses=await list(origin);
    if(message.type==='canvasAddedPermission'){const granted=await chrome.permissions.contains({origins:['https://login.pearson.com/*']})||await chrome.permissions.request({origins:['https://login.pearson.com/*']});if(!granted)throw Error('ADD_LOGIN_PERMISSION · Pearson sign-in access was not granted.');return {received:true};}
    if(message.type==='canvasAddedGet')return {received:true,courses};
    if(message.type==='canvasAddedSave'){
      const parsed=StudyAddedCourseLinks.normalize(message.website),title=String(message.title||'').trim()||((parsed.platform==='pearson'?'Pearson':'MindTap')+(parsed.courseId?' · Course '+parsed.courseId:''));
      if(!StudyConfig.courseAllowed(parsed.platform,await config()))throw Error('ADD_ADAPTER_DISABLED · Enable '+parsed.platform+' Course Mode in Settings.');
      if(title.length>180)throw Error('ADD_NAME_TOO_LONG · Use a shorter course name.');
      let username=message.username||'',password=message.password||'';
      if(typeof username!=='string'||typeof password!=='string'||username.length>320||password.length>1000||Boolean(username)!==Boolean(password))throw Error('ADD_LOGIN_FIELDS · Enter both username and password, or leave both empty.');
      if(password&&(parsed.platform!=='pearson'||!parsed.loginUrl))throw Error('ADD_LOGIN_LINK · Credentials can only be inserted into the supplied Pearson sign-in link.');
      let course;courses=await edit(origin,rows=>{course=rows.find(c=>c.url===parsed.url);if(!course){if(rows.length>=30)throw Error('ADD_LIMIT · Remove a course before adding more.');course={id:crypto.randomUUID(),title,url:parsed.url,platform:parsed.platform,loginUrl:parsed.loginUrl,enabled:true,status:'Adapter available · Check assignments to verify this course'};rows.push(course);}else if(parsed.loginUrl)course.loginUrl=parsed.loginUrl;});
      const hadLogin=!!password;try{if(password)await login(course,username,password);}finally{username='';password='';message.username='';message.password='';}
      return {received:true,courses,message:hadLogin?'Credentials inserted. Complete sign-in on Pearson, then Check assignments.':'Course added. Use Sign in if needed, then Check assignments.'};
    }
    const active=(await chrome.storage.session.get('canvasExperimentalRun')).canvasExperimentalRun;
    if(message.type==='canvasAddedRemove'&&active?.addedId===message.id&&!['done','stopped','attention'].includes(active.phase))throw Error('ADD_COURSE_RUNNING · Stop this course before removing it.');
    const course=courses.find(c=>c.id===message.id);if(!course)throw Error('ADD_NOT_FOUND · Refresh the added course list.');
    if(message.type==='canvasAddedToggle'){
      if(typeof message.enabled!=='boolean')throw Error('Invalid course selection.');courses=await edit(origin,rows=>{rows.find(c=>c.id===course.id).enabled=message.enabled;});
    }else if(message.type==='canvasAddedRemove')courses=await edit(origin,rows=>{rows.splice(rows.findIndex(c=>c.id===course.id),1);});
    else if(message.type==='canvasAddedOpenLogin'){await login(course);return {received:true,courses,message:'Sign in on the publisher page, then Check assignments here.'};}
    else if(message.type==='canvasAddedCheck'){
      const tab=await chrome.tabs.get(sender.tab?.id||message.tab),item=(await items(origin,tab.url)).find(i=>i.id===course.id)||{...course,kind:'added-course',fingerprint:StudySecurity.hash({id:course.id,url:course.url,platform:course.platform})};
      await StudyCanvasWorkflows.startAddedItem(item,{id:chrome.runtime.id,frameId:0,tab,url:tab.url},null,true);courses=await edit(origin,rows=>{rows.find(c=>c.id===course.id).status='Checking assignments…';});
    }else throw Error('Unknown added course action.');
    return {received:true,courses};
  }
  globalThis.StudyAddedCourses={list,items,record,scan,handles:type=>typeof type==='string'&&type.startsWith('canvasAdded'),handle};
})();
