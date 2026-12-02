const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const origin='https://canvas.csuchico.edu';
async function fixture({foreignNext=false,hold=false,docsPermission=true,docsLogin=false}={}){
 const local={},session={},requests=[],sent=[],updates=[],prompts=[];let release;
 const area=data=>({get:async()=>structuredClone(data),set:async value=>Object.assign(data,structuredClone(value))});
 const ctx={URL,Date,request:async(message)=>{prompts.push(message);session.pending=message;return {received:true};},AbortController,AbortSignal,crypto:require('node:crypto').webcrypto,config:async()=>({platformMode:'canvas',featureSettings:{platforms:{mcgraw:false}}}),panelSender:()=>true,chrome:{runtime:{id:'ext',getURL:file=>'chrome-extension://ext/'+file},permissions:{contains:async permission=>permission.origins[0]==='https://docs.google.com/*'?docsPermission:true,request:async()=>docsPermission},storage:{local:area(local),session:area(session)},tabs:{query:async()=>[],get:async()=>({url:origin+'/dashboard'}),sendMessage:async(...args)=>sent.push(args),update:async(...args)=>updates.push(args),create:()=>{throw Error('metadata scans must not open tabs');}}},fetch:async(url,options)=>{
   if(url.startsWith('chrome-extension://ext/'))return {ok:true,text:async()=>fs.readFileSync(new URL(url).pathname.slice(1),'utf8')};
   requests.push({url,...options});assert.equal(options.method,'GET');assert.equal(options.credentials,'include');if(new URL(url).hostname==='docs.google.com'){
     assert.equal(options.redirect,'follow');
     const published=new URL(url).pathname.includes('/d/e/');
     assert(published||url.endsWith('/export?format=html'),'Docs editor URLs use HTML export');
     return {ok:true,url:docsLogin?'https://accounts.google.com/ServiceLogin':url,status:200,headers:{get:()=> 'text/html'},text:async()=>published?'<p>PUBLISHED APPENDIX CONTENT</p>':'<p>GOOGLE SYLLABUS CONTENT: Open the weekly Econ modules for MindTap.</p><a href="https://www.google.com/url?q=https%3A%2F%2Fng.cengage.com%2Fstatic%2Fnb%2Fui%2Fevo%2Findex.html%3Fsyllabus-doc%3D1&amp;sa=D">Launch MindTap from syllabus</a><a href="https://docs.google.com/document/d/e/published-syllabus/pub">Course appendix</a>'};
   }
   assert.equal(options.redirect,'error');
   if(/^\/courses\/[12]$/.test(new URL(url).pathname))return {ok:true,url,status:200,headers:{get:()=> 'text/html'},text:async()=>new URL(url).pathname.endsWith('/1')?'<main><h1>Econ home</h1><a href="/courses/1/pages/course-syllabus">Start here</a><a href="https://docs.google.com/document/d/home-only/edit">Course guide</a></main>':'<main>Reading home</main>'};
   if(hold)await new Promise((resolve,reject)=>{release=resolve;options.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true});});
   const u=new URL(url);let data=[],link='';
   if(u.pathname==='/api/v1/courses'&&!u.searchParams.has('page')){data=[{id:1,name:'Accounting',workflow_state:'available'}];link='<'+(foreignNext?'https://evil.test/steal':origin+'/api/v1/courses?page=2')+'>; rel="next"';}
   else if(u.pathname==='/api/v1/courses'){data=[{id:2,name:'Reading',workflow_state:'available'}];}
   else if(u.pathname==='/api/v1/courses/1/assignments')data=[
    {id:10,name:'Week 1 introduction',submission_types:['discussion_topic'],description:'PRIVATE QUESTION MUST NOT BE SAVED <a href="/courses/1/pages/assignment-guide">More information</a>'},
    {id:11,name:'Reading',quiz_id:9,submission_types:['online_quiz']},
    {id:12,name:'Upload worksheet',submission_types:['online_upload']},
    {id:13,name:'Framework Video',submission_types:['external_tool'],external_tool_tag_attributes:{url:'https://connect.router.integration.prod.mheducation.com/app/'}},
    {id:14,name:'Essay',submission_types:['online_text_entry']},
    {id:15,name:'Unknown',submission_types:['future_widget']},
    {id:16,name:'Unpublished',published:false,submission_types:['online_quiz']}
   ];
   else if(u.pathname==='/api/v1/courses/2/assignments'){
     assert.deepEqual(u.searchParams.getAll('include[]'),['submission']);
     const due_at=new Date(Date.now()-86400000).toISOString();
     data=[
       {id:21,name:'Art as Activism',quiz_id:51,submission_types:['online_quiz'],due_at,submission:{missing:true,workflow_state:'graded',score:0,body:'PRIVATE SUBMISSION MUST NOT BE SAVED'}},
       {id:22,name:'Imagining Otherwise',quiz_id:52,submission_types:['online_quiz'],due_at,submission:{missing:true,workflow_state:'unsubmitted'}},
       {id:23,name:'Completed reading',quiz_id:53,submission_types:['online_quiz'],due_at,submission:{missing:true,workflow_state:'graded',submitted_at:due_at}},
       {id:24,name:'Writing Assignment',submission_types:['online_text_entry'],due_at,submission:{missing:true,workflow_state:'unsubmitted'}},
       {id:25,name:'Locked reading',quiz_id:55,submission_types:['online_quiz'],due_at,locked_for_user:true,submission:{missing:true,workflow_state:'unsubmitted'}}
     ];
   }
   else if(u.pathname==='/api/v1/courses/1')data={syllabus_body:'<p>Use Modules, then Open MindTap.</p><a href="/courses/1/modules">Modules</a><a href="/courses/1/pages/course-syllabus">Full syllabus</a><a href="/courses/1/files/90/download">PDF syllabus</a>',default_view:'feed'};
   else if(u.pathname==='/api/v1/courses/1/front_page')data={title:'Home instructions',html_url:origin+'/courses/1/pages/front',body:'<a href="/courses/1/pages/weekly-setup">Weekly setup</a>'};
   else if(u.pathname==='/api/v1/courses/1/pages/assignment-guide')data={title:'Assignment guide',body:'ASSIGNMENT GUIDE CONTENT'};
   else if(u.pathname==='/api/v1/courses/1/pages/module-guide')data={title:'Module guide',body:'MODULE GUIDE CONTENT'};
   else if(u.pathname==='/api/v1/courses/1/files')data=[{id:900,display_name:'Course resources.pdf'},{id:901,display_name:'Unavailable',locked_for_user:true}];
   else if(u.pathname==='/api/v1/courses/1/pages/weekly-setup')data={title:'Weekly setup',body:'<p>WEEKLY SETUP CONTENT</p><a href="/courses/1/pages/deeper-guide">Next guide</a>'};
   else if(u.pathname==='/api/v1/courses/1/pages/deeper-guide')data={title:'Deeper guide',body:'<p>DEEPER GUIDE CONTENT</p><a href="/courses/1/pages/weekly-setup">Back to setup</a>'};
   else if(u.pathname==='/api/v1/courses/1/discussion_topics')data=[{id:100,title:'Course update',is_announcement:true,html_url:origin+'/courses/1/discussion_topics/100',message:'<a href="/courses/1/pages/announcement-guide">Read course update</a>'}];
   else if(u.pathname==='/api/v1/courses/1/pages/announcement-guide')data={title:'Course update guide',body:'ANNOUNCEMENT GUIDE CONTENT'};
   else if(u.pathname==='/api/v1/courses/1/modules')data=[{id:80,name:'Econ launch'}];
   else if(u.pathname==='/api/v1/courses/1/modules/80/items')data=[{id:81,title:'Open MindTap',html_url:origin+'/courses/1/modules/items/81',external_url:'https://ng.cengage.com/static/nb/ui/evo/index.html'},{id:82,title:'Getting started',html_url:origin+'/courses/1/modules/items/82',page_url:'module-guide'}];
   else if(u.pathname==='/api/v1/courses/1/pages')data=[{url:'getting-started',title:'Getting started',html_url:origin+'/courses/1/pages/getting-started'}];
   else if(u.pathname==='/api/v1/courses/1/pages/course-syllabus')data={title:'Full Econ syllabus',body:'<p>SYLLABUS CONTENT: Find MindTap through the weekly module.</p><a href="https://docs.google.com/document/u/0/d/syllabus-test/edit?usp=sharing">Google Docs syllabus</a><a href="/courses/1/modules/items/81">Open publisher</a><iframe src="https://ng.cengage.com/static/nb/ui/evo/index.html?syllabus=1"></iframe>'};
   else if(u.pathname==='/api/v1/courses/1/pages/getting-started')data={body:'<script>bad()</script><p>Use the module launch.</p><iframe src="https://ng.cengage.com/static/nb/ui/evo/index.html?embedded=1"></iframe><a href="https://evil.test/?token=private">Bad secret link</a>'};
   else if(u.pathname==='/api/v1/courses/2/tabs')data=[{label:'Modules',html_url:origin+'/courses/2/modules'}];
   return {ok:true,url,status:200,headers:{get:name=>name==='link'?link:name==='content-type'?'application/json':''},text:async()=>JSON.stringify(data)};
 }};
 vm.createContext(ctx);for(const file of ['shared/security.js','shared/readings.js','shared/config.js','shared/canvas-mcgraw-course.js','background/canvas-catalog.js','background/canvas-mcgraw-course.js'])vm.runInContext(fs.readFileSync(file,'utf8'),ctx);
 const sender={id:'ext',tab:{id:1},frameId:0,url:origin+'/dashboard'},api=ctx.StudyCanvasCatalog;
 const send=(type,extra={})=>api.handle({type,...extra},sender);
 const finish=async()=>{for(let i=0;i<100;i++){await new Promise(setImmediate);if(local.canvasCatalogs?.[origin]?.phase!=='scanning')return;}throw Error('scan did not finish');};
 return {ctx,local,session,prompts,requests,sent,updates,sender,send,finish,release:()=>release?.()};
}
(async()=>{
 const combined=await fixture(),publisherChecks=[];
 combined.ctx.StudyCanvasWorkflows={snapshot:async()=>null,checkRoutes:async()=>[{id:'econ',title:'Econ confirmed route',kind:'workflow'}]};
 combined.ctx.StudyAddedCourses={list:async()=>[{id:'math'}],scan:async(site,owner,options)=>{publisherChecks.push({site,owner,routes:options.routes});assert.equal(combined.local.canvasCatalogs[origin].phase,'scanning');await options.check();await options.progress({},2,2);return [{id:'math',status:'checked'},{id:'econ',status:'checked'}];}};
 await combined.send('canvasCatalogScan');await combined.finish();assert.equal(publisherChecks.length,1);assert.equal(publisherChecks[0].owner.tab.id,1);assert.equal(publisherChecks[0].routes[0].id,'econ');assert.equal(combined.local.canvasCatalogs[origin].addedProcessed,2);assert.equal(combined.local.canvasCatalogs[origin].addedReport.length,2);assert.equal(combined.local.canvasCatalogs[origin].phase,'ready');
 const f=await fixture();await f.send('canvasCatalogScan');await f.finish();const data=await f.send('canvasCatalogGet');
 assert.equal(data.catalog.phase,'ready');assert.equal(data.catalog.courses.length,2);assert.equal(data.catalog.processed,2);assert.equal(f.requests.filter(r=>/\/assignments$|^\/api\/v1\/courses$/.test(new URL(r.url).pathname)).length,4);
 assert(f.requests.every(r=>new URL(r.url).hostname==='docs.google.com'||new URL(r.url).origin===origin));
 assert.equal(f.sent.length,0);assert.equal(f.updates.length,0,'background scanning never navigates the active tab');
 const accounting=data.catalog.courses[0];assert.deepEqual(Array.from(accounting.items,item=>item.type),['discussion','quiz','upload','homework','written','unknown']);
 assert(!JSON.stringify(f.local).includes('PRIVATE QUESTION'));assert.equal(accounting.items[1].url,origin+'/courses/1/quizzes/9');
 const d=accounting.discovery;
 assert.equal(d.coverage.home,'read');
 assert(d.documents.some(doc=>doc.text.includes('ASSIGNMENT GUIDE CONTENT')));
 assert(d.documents.some(doc=>doc.text.includes('MODULE GUIDE CONTENT')));
 assert(d.links.some(link=>link.kind==='file'&&link.url.endsWith('/files/900')));
 assert(!d.links.some(link=>link.url.endsWith('/files/901')));
 assert(d.documents.some(doc=>doc.title==='Course home'&&doc.text.includes('Econ home')),'the rendered home is always inspected');
 assert(d.documents.some(doc=>doc.url==='https://docs.google.com/document/d/home-only/edit'),'a Google Doc with a generic label on Home is read');
 assert(d.documents.some(doc=>doc.text.includes('DEEPER GUIDE CONTENT')),'generic links from an unlisted front page are followed through multiple pages');
 assert(d.documents.some(doc=>doc.text.includes('ANNOUNCEMENT GUIDE CONTENT')),'links from announcements are traversed');
 assert.equal(f.requests.filter(r=>new URL(r.url).pathname==='/api/v1/courses/1/pages/weekly-setup').length,1,'cycles are read once');

 assert(d.documents.some(doc=>doc.title==='Syllabus'&&doc.text.includes('Modules')));
 assert(f.requests.some(r=>new URL(r.url).pathname==='/api/v1/courses/1/pages/course-syllabus'),'the discovered syllabus URL is followed through the Canvas page API even when absent from the page index');
 assert(d.documents.some(doc=>doc.title==='Full Econ syllabus'&&doc.text.includes('SYLLABUS CONTENT')),'the linked syllabus contents are extracted');
 assert(d.documents.some(doc=>doc.url==='https://docs.google.com/document/d/syllabus-test/edit'&&doc.text.includes('GOOGLE SYLLABUS CONTENT')),'a syllabus Google Doc is exported and read from a linked Canvas page');
 assert(d.documents.some(doc=>doc.text.includes('PUBLISHED APPENDIX CONTENT')),'published Google Docs linked inside the syllabus are followed');
 assert(d.links.some(link=>link.url==='https://ng.cengage.com/static/nb/ui/evo/index.html?syllabus-doc=1'&&link.source==='https://docs.google.com/document/d/syllabus-test/edit'),'Google-wrapped outgoing links are unwrapped and retain their syllabus source');

 assert(d.links.some(link=>link.title==='Open publisher'&&link.source===origin+'/courses/1/pages/course-syllabus'),'publisher links retain the syllabus as their source');
 assert(d.links.some(link=>link.kind==='iframe'&&link.url.endsWith('?syllabus=1')),'embedded syllabus destinations are indexed');
 assert(d.warnings.some(warning=>warning.includes('contents unavailable')&&warning.includes('PDF syllabus')),'a PDF is reported as unread instead of claiming successful extraction');

 assert(d.routes.some(route=>route.platform==='mindtap'&&route.url.endsWith('/modules/items/81')),'module wrapper is a MindTap entry');
 assert(!JSON.stringify(d).includes('bad()'));assert(!d.links.some(link=>link.url.includes('token=')));
 assert(f.requests.some(r=>r.url.includes('/modules/80/items'))&&f.requests.some(r=>r.url.includes('/pages/getting-started')));
 assert.equal(f.prompts.length,1,'a course with a detected publisher entry is proactively sent to the chatbot');
 assert(f.prompts[0].prompt.includes('function titleLink(')&&f.prompts[0].prompt.includes("mindtapCourseStart"),'chatbot receives real packaged implementation excerpts');
 assert(f.prompts[0].prompt.includes('follow_embedded_link'),'existing operations are supplied for composition');
 assert(d.links.some(link=>link.kind==='iframe'),'embedded destinations retain their element kind');
 const pending=f.session.pending;assert.equal(pending.navigation.courseId,'1');
 const modules=f.local.canvasCatalogs[origin].courses[0].discovery.links.find(link=>link.url.endsWith('/modules'));
 await f.ctx.StudyCanvasCatalog.suggestionResult(pending,{response:JSON.stringify({requestId:pending.id,answer:{routes:[{platform:'unknown',linkIds:[modules.id],workflow:[{operation:'open_modules',linkId:modules.id}],steps:['Open Modules'],confidence:'low'}]}})});
 assert.equal(f.local.canvasCatalogs[origin].courses[0].discovery.suggestion.routes[0].links[0].url,origin+'/courses/1/modules');
 assert.equal(f.local.canvasCatalogs[origin].courses[0].discovery.suggestion.routes[0].workflow[0].operation,'open_modules');
 await f.ctx.StudyCanvasCatalog.suggestionResult(pending,{response:JSON.stringify({requestId:pending.id,answer:{routes:[{platform:'unknown',linkIds:[modules.id],workflow:[{operation:'run_code',linkId:modules.id}],steps:[],confidence:'high'}]}})});
 assert.match(f.local.canvasCatalogs[origin].courses[0].discovery.suggestion.error,/unavailable workflow/);
 await f.ctx.StudyCanvasCatalog.suggestionResult(pending,{response:JSON.stringify({requestId:pending.id,answer:{routes:[{platform:'unknown',linkIds:[modules.id],workflow:[{operation:'follow_embedded_link',linkId:modules.id}],steps:[],confidence:'high'}]}})});
 assert.match(f.local.canvasCatalogs[origin].courses[0].discovery.suggestion.error,/embedded link/);
 await f.ctx.StudyCanvasCatalog.suggestionResult(pending,{response:JSON.stringify({requestId:pending.id,answer:{routes:[{platform:'unknown',linkIds:['invented'],steps:[],confidence:'high'}]}})});
 assert.match(f.local.canvasCatalogs[origin].courses[0].discovery.suggestion.error,/outside/);
 delete f.session.pending;
 await f.send('canvasCatalogAI',{enabled:false});assert.equal(f.local.canvasDiscoveryAI,false);
 const count=f.requests.length;await f.send('canvasCatalogGet',{refreshIfStale:true});assert.equal(f.requests.length,count,'fresh inventory is reused');
 await f.send('canvasCatalogPolicy',{courseId:1,enabled:true,assignmentTypes:{homework:false,quiz:true}});
 assert.equal(f.local.canvasCoursePolicies[origin][origin+'/courses/1'].types.quiz,true);assert.deepEqual(f.local.canvasCourseSelections[origin],[origin+'/courses/1']);
 await assert.rejects(f.send('canvasCatalogPolicy',{origin:'https://evil.test',courseId:1,enabled:true,assignmentTypes:{homework:true,quiz:true}}),/site changed/);
 await assert.rejects(f.send('canvasCatalogPolicy',{courseId:1,enabled:true,assignmentTypes:{discussion:true}}),/Invalid assignment/);
 await assert.rejects(f.ctx.StudyCanvasCatalog.handle({type:'canvasCatalogScan'},{...f.sender,id:'foreign'}),/Open Canvas/);
 // A quiz-only inventory policy works with McGraw disabled and overrides defaults.
 const C=f.ctx.StudyCanvasMcGrawCourse,course={title:'Accounting',url:origin+'/courses/1'};
 const runSend=(type,extra={},page=origin+'/dashboard')=>f.ctx.canvasMcGrawCourse({type,...extra},{...f.sender,url:page});
 await runSend('canvasCourseStart',{courses:[course],assignmentTypes:{homework:true,quiz:false}});
 assert.equal(f.session.canvasMcGrawCourse.includeCanvasQuizzes,true);assert.equal(f.session.canvasMcGrawCourse.courses.length,1);
 await runSend('canvasCourseScan',{items:[{title:'Week 1 introduction',url:origin+'/courses/1/assignments/10'},{title:'Reading',url:origin+'/courses/1/quizzes/9'},{title:'Framework Video',url:origin+'/courses/1/assignments/13'},{title:'New unknown quiz',url:origin+'/courses/1/quizzes/999'}]},origin+'/courses/1/assignments');
 assert.equal(f.session.canvasMcGrawCourse.items.length,1,'known discussion, homework and newly unknown rows cannot enter a quiz-only queue');
 assert.equal(f.session.canvasMcGrawCourse.items[0].kind,'quiz');
 await runSend('canvasCourseListReady',{},origin+'/courses/1/assignments');
 await f.send('canvasCatalogPolicy',{courseId:1,enabled:false,assignmentTypes:{homework:false,quiz:true}});
 assert.equal(f.session.canvasMcGrawCourse.phase,'attention');assert(f.sent.some(args=>args[1].type==='studyStop'),'disabling a current selection stops it');
 const blockedQuiz=origin+'/courses/1/quizzes/9';
 f.local.canvasCourseIssueBank={[origin]:{[blockedQuiz]:{title:'Reading',url:blockedQuiz,reason:'No reading matches',savedAt:1}},'https://other.example':{keep:{title:'Other site'}}};
 await assert.rejects(f.send('canvasCatalogIssueClear',{url:blockedQuiz,origin:'https://evil.test'}),/site changed/);
 await assert.rejects(f.ctx.StudyCanvasCatalog.handle({type:'canvasCatalogIssueClear',url:blockedQuiz},{...f.sender,id:'foreign'}),/Open Canvas/);
 assert((await f.send('canvasCatalogGet')).issueBank[blockedQuiz]);
 const cleared=await f.send('canvasCatalogIssueClear',{url:blockedQuiz});
 assert.equal(cleared.issueBank[blockedQuiz],undefined);
 assert(f.local.canvasCourseIssueBank['https://other.example'].keep);
 await assert.rejects(f.send('canvasCatalogIssueClear',{url:blockedQuiz}),/no longer/);
 // The sanitizer is deliberately conservative with ambiguous metadata.
 assert.equal(C.catalog([{title:'Quiz upload',url:origin+'/courses/1/assignments/12',kind:'upload'}],origin+'/courses/1/assignments')[0].type,'upload');
 // The background inventory can finish after Course Auto starts scanning.
 const reading=data.catalog.courses[1],readingList=reading.url+'/assignments';
 const [art,imagining,completed,writing,locked]=reading.items;
 assert(art.missing&&!art.scored,'an automatic missing zero does not establish submission');
 assert(completed.scored&&!completed.missing,'a recorded submission beats a stale missing flag');
 assert(!locked.missing);assert(!JSON.stringify(f.local).includes('PRIVATE SUBMISSION'));
 f.session.canvasMcGrawCourse.phase='done';
 f.local.canvasCatalogs[origin].courses[1]={...reading,items:[],scannedAt:null};
 await runSend('canvasCourseStart',{courses:[reading],onlyPastDue:true,assignmentTypes:{homework:false,quiz:true}});
 f.local.canvasCatalogs[origin].courses[1]=reading;
 const listRows=[{title:art.title,url:art.assignmentUrl,scored:true,dueAt:Date.now()+3600000},{title:writing.title,url:writing.assignmentUrl},{title:completed.title,url:completed.assignmentUrl}];
 await runSend('canvasCourseScan',{items:listRows},readingList);
 assert.deepEqual(Array.from(f.session.canvasMcGrawCourse.items,item=>item.url),[art.url,imagining.url],
   'live metadata supplies due dates, distinguishing missing zeros, unrendered quizzes, writing and completed work');
 f.session.canvasMcGrawCourse.phase='done';
 f.local.canvasCourseIssueBank[origin]={[imagining.assignmentUrl]:{title:imagining.title,url:imagining.assignmentUrl,reason:'Source unavailable'}};
 const resumed=await runSend('canvasCourseStart',{items:listRows,onlyPastDue:true,retrySavedIssues:true,assignmentTypes:{homework:false,quiz:true}},readingList);
 assert.deepEqual(Array.from(resumed.run.items,item=>item.url),[imagining.url],'single-course retry connects the saved assignment alias to the missing quiz');
 assert.equal(C.emptyQueueReason(reading.items,readingList,{homework:true,quiz:false},{},null),'Canvas quizzes are off for this course. Enable Canvas quiz in the course inventory.');
 const denied=await fixture({docsPermission:false});await denied.send('canvasCatalogScan');await denied.finish();
 assert(denied.local.canvasCatalogs[origin].courses[0].discovery.needsDocsPermission);
 assert(!denied.requests.some(r=>new URL(r.url).hostname==='docs.google.com'),'Docs are not requested without host permission');
 await assert.rejects(denied.send('canvasCatalogDocsAccess'),/was not allowed/);
 const login=await fixture({docsLogin:true});await login.send('canvasCatalogScan');await login.finish();
 const loginDiscovery=login.local.canvasCatalogs[origin].courses[0].discovery;
 assert(!loginDiscovery.documents.some(doc=>doc.url.includes('docs.google.com')),'login redirects are not indexed as syllabus text');
 assert(loginDiscovery.warnings.some(w=>w.includes('Google Docs could not return')));
 const bad=await fixture({foreignNext:true});await bad.send('canvasCatalogScan');await bad.finish();assert.equal(bad.local.canvasCatalogs[origin].phase,'error');assert(!bad.requests.some(r=>r.url.includes('evil.test')));
 const passive=await fixture();await passive.send('canvasCatalogGet',{refreshIfStale:true});assert.equal(passive.requests.length,0,'opening/polling an empty inventory cannot start a scan');assert.equal(passive.local.canvasCatalogs,undefined);
 const stopped=await fixture({hold:true});await stopped.send('canvasCatalogScan');await new Promise(setImmediate);await stopped.send('canvasCatalogStop');await stopped.finish();assert.equal(stopped.local.canvasCatalogs[origin].phase,'cancelled');assert.equal(stopped.updates.length,0);
 console.log('PASS background Canvas metadata pagination, GET-only scans, no tab navigation, cached per-course types, policy filtering, unknown/discussion protection, cancellation and origin guards');
})().catch(error=>{console.error(error);process.exitCode=1;});
