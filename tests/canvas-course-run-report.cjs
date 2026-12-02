const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
(async()=>{
 const origin='https://canvas.test',session={canvasMcGrawCourse:{tab:1,phase:'workflow',index:0,workflowFingerprint:'fp',workflowToken:'token',issues:[]},canvasExperimentalRun:{id:'workflow',origin,phase:'native',platform:'pearson',tab:2,title:'Math · Pearson',courseUrl:origin+'/courses/1',fingerprint:'fp',parent:{tab:1,index:0,token:'token'},nativeStarted:true,ownedTabs:[2]},pearsonCourse:{tab:2,phase:'done',index:1,assignments:[{title:'Homework'}],confirmedCounts:{hw:0},skippedQuestions:[{title:'Homework',label:'Question 1',reason:'AI tab needs attention'}],skippedAssignments:[{title:'Lesson',reason:'Already started'}]}},removed=[],events={};
 const ctx={URL,Date,chrome:{storage:{session:{get:async()=>structuredClone(session),set:async v=>Object.assign(session,structuredClone(v))},onChanged:{addListener:fn=>events.storage=fn}},tabs:{onCreated:{addListener(){}},onUpdated:{addListener(){}},onRemoved:{addListener(){}},get:async id=>({id,url:id===1?origin+'/courses/1/modules': 'https://mylab.pearson.com/Student/DoAssignments.aspx'}),update:async()=>{},remove:async id=>removed.push(id),sendMessage:async()=>({received:true})}}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('background/canvas-workflows.js','utf8'),ctx);
 events.storage({pearsonCourse:{oldValue:{tab:2,phase:'running'},newValue:session.pearsonCourse}},'session');for(let i=0;i<12;i++)await new Promise(setImmediate);
 await ctx.StudyCanvasWorkflows.snapshot(origin);
 assert.equal(session.canvasMcGrawCourse.phase,'returning');const report=session.canvasMcGrawCourse.publisherReports[0];
 assert.equal(report.confirmedAnswers,0);assert.equal(report.questions[0].label,'Question 1');assert.equal(report.assignments[0].reason,'Already started');assert(removed.includes(2),'metadata survives closing the owned publisher tab');
 const legacy={...session.canvasMcGrawCourse,phase:'done'};delete session.canvasExperimentalRun.report;delete session.pearsonCourse.confirmedCounts;
 assert.equal(await ctx.StudyCanvasWorkflows.attachReport(legacy),true);assert.equal(legacy.publisherReports[0].confirmedAnswers,null,'older runs must not invent a confirmed answer count');
 assert.equal(await ctx.StudyCanvasWorkflows.attachReport({...legacy,workflowToken:'foreign'}),false);
 // A service failure ends the native run without walking every question.
 session.canvasMcGrawCourse.phase='workflow';session.canvasExperimentalRun.phase='native';session.pearsonCourse.phase='attention';session.pearsonCourse.attention={title:'Homework',reason:'AI tab needs attention'};
 events.storage({pearsonCourse:{oldValue:{tab:2,phase:'running'},newValue:session.pearsonCourse}},'session');for(let i=0;i<12;i++)await new Promise(setImmediate);
 await ctx.StudyCanvasWorkflows.snapshot(origin);assert.equal(session.canvasExperimentalRun.phase,'attention');assert.equal(session.canvasMcGrawCourse.publisherReports[0].attention[0].reason,'AI tab needs attention');assert.match(session.canvasMcGrawCourse.issues.at(-1).reason,/AI tab/);
 const local={};ctx.chrome.storage.local={get:async()=>structuredClone(local),set:async data=>Object.assign(local,structuredClone(data))};
 session.canvasMcGrawCourse.origin=origin;session.canvasMcGrawCourse.items=[{title:'Math'}];session.canvasMcGrawCourse.index=1;
 await ctx.StudyCanvasWorkflows.rememberReport(session.canvasMcGrawCourse);delete session.canvasMcGrawCourse;delete session.canvasExperimentalRun;delete session.pearsonCourse;
 assert.equal((await ctx.StudyCanvasWorkflows.lastReport(origin)).publisherReports[0].questions[0].label,'Question 1','summary survives complete session loss');
 delete local.canvasCourseLastReports;
 local.canvasAddedCourses={[origin]:[{platform:'pearson',title:'Math',url:'https://mylabmastering.pearson.com/?courseId=14318944'}]};
 local.pearsonCourseReports={'https://mylab.pearson.com/courses/14318944/assignments|':{id:'old',time:1,questions:[{title:'Homework',label:'Question 1',reason:'AI connection failed'}],assignments:[],media:[]},'https://mylab.pearson.com/courses/999/assignments|':{id:'foreign',questions:[],assignments:[],media:[]}};
 const recovered=await ctx.StudyCanvasWorkflows.lastReport(origin);assert.equal(recovered.publisherReports.length,1);assert.equal(recovered.publisherReports[0].title,'Math');assert.equal(recovered.publisherReports[0].confirmedAnswers,null);assert.equal(await ctx.StudyCanvasWorkflows.lastReport('https://other-canvas.test'),null,'another Canvas origin cannot inherit unrelated publisher reports');
 // Exercise the actual Canvas handler after a reload with no session run.
 ctx.config=async()=>({});ctx.chrome.runtime={id:'ext'};
 for(const file of ['shared/config.js','shared/canvas-mcgraw-course.js','background/canvas-mcgraw-course.js'])vm.runInContext(fs.readFileSync(file,'utf8'),ctx);
 const state=await ctx.canvasMcGrawCourse({type:'canvasCourseState'},{id:'ext',frameId:0,tab:{id:9},url:origin+'/'});
 assert.equal(state.received,true);assert.equal(state.run,null);assert.equal(state.lastReport.publisherReports[0].questions[0].label,'Question 1');
 class E{constructor(){this.children=[];this.attrs={};this.dataset={};this.style={};this.hidden=false;this.events={};this._text='';}set textContent(s){this._text=s;this.children=[];}get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}append(...els){this.children.push(...els);}after(e){this.next=e;}setAttribute(k,v){this.attrs[k]=v;}addEventListener(k,v){this.events[k]=v;}replaceChildren(){this.children=[];this._text='';}}
 const ui={document:{createElement:()=>new E()}};vm.createContext(ui);vm.runInContext(fs.readFileSync('shared/course-ui.js','utf8'),ui);const anchor=new E(),review=ui.StudyCourseUI.runReview(anchor);
 review.render({phase:'done',index:1,total:1,publisherReports:[report],issues:[]});const [button,body]=anchor.next.children;
 assert.equal(anchor.next.hidden,false);assert.equal(button.textContent,'Review last run');assert(body.hidden);assert.equal(button.attrs['aria-controls'],body.id);button.events.click();assert.equal(body.hidden,false);assert.match(body.textContent,/0 answers confirmed/);assert.match(body.textContent,/Question 1/);assert.match(body.textContent,/AI tab needs attention/);
 review.render({phase:'done',index:1,total:1,publisherReports:[report],issues:[]});assert.equal(body.hidden,false,'polling preserves the open review');
 review.render({phase:'done',index:0,total:0,issues:[]});assert.match(body.textContent,/No issues were recorded/,'a clean or empty run still has a report');
 console.log('PASS publisher reports survive tab cleanup, old-run backfill, ownership, connection attention and collapsible Canvas last-run review');
})().catch(e=>{console.error(e);process.exitCode=1;});
