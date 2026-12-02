const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const state={},preferences={platformSettings:{pearson:{showExplanation:false},mindtap:{preferNotebook:true}}},navigations=[],messages=[];
let navigationError=false;
const scope={URL,Date,Error,structuredClone,chrome:{storage:{session:{get:async key=>({[key]:state[key]}),set:async data=>Object.assign(state,structuredClone(data)),remove:async key=>delete state[key]},sync:{get:async()=>structuredClone(preferences),set:async data=>Object.assign(preferences,structuredClone(data))}},tabs:{sendMessage:async(...args)=>messages.push(args),update:async(...args)=>{if(navigationError)throw Error('Tab unavailable');navigations.push(args);}}}};
vm.createContext(scope);vm.runInContext(fs.readFileSync('shared/mindtap-course.js','utf8')+fs.readFileSync('background/mindtap-course.js','utf8'),scope);
const item={id:'1301',title:'Homework',status:'Due soon',gradeable:true,category:'apply',visible:true,assessment:true,unscored:true,requiresStartVerification:true};
const host={url:'https://ng.cengage.com/static/nb/ui/evo/index.html?deploymentId=123',tab:{id:7},frameId:0};
const overview={url:'https://aplia.apps.ng.cengage.com/af/servlet/quiz?quiz_action=showContents&ctx=course-a',tab:{id:7,url:host.url+'&id=1301'},frameId:4};
const call=(type,sender=host,extra={})=>scope.mindtapCourseMessage({type,...extra},sender);
const retry=(sender=host,extra={})=>call('mindtapCourseAllowProgress',sender,{includeInProgress:true,activityId:item.id,index:0,...extra});
async function blocked(){await call('mindtapCourseStart',host,{assignments:[item],includeInProgress:false});await call('mindtapCourseReady',overview,{overviewReadable:true,untouched:false});}
async function uiRetry({received=true,reject=false}={}){
 const controls=Object.fromEntries(['allow-progress','include-in-progress','veil','reason'].map(id=>[id,{}]));controls.veil.hidden=false;
 const calls=[];const context={busy:false,state:{phase:'review',canAllowProgress:true,activityId:item.id,index:0},mount:()=>({getElementById:id=>controls[id]}),paceSettings:{},send:async(type,data)=>{calls.push({type,...data});if(reject)throw Error('Connection failed');return {received,error:'Not accepted'};},render:()=>{},status:()=>{}};
 const code=fs.readFileSync('content-scripts/mindtap-course.js','utf8');vm.createContext(context);vm.runInContext(code.slice(code.indexOf('  async function allowProgress(){'),code.indexOf('  function setExpanded(')),context);await context.allowProgress();return {context,controls,calls};
}
(async()=>{
 await blocked();assert.equal((await call('mindtapCourseState')).canAllowProgress,true);assert.equal(messages.at(-1)[1].canAllowProgress,true);
 for(const sender of [{...host,frameId:4},{...host,tab:{id:8}},overview])assert.equal((await retry(sender)).received,false);
 for(const values of [{includeInProgress:false},{activityId:'9999'},{index:1}])assert.equal((await retry(host,values)).received,false);
 assert.equal(navigations.length,0);assert.equal(state.mindtapCourse.index,0);
 state.mindtapCourse.skipped.push({id:'9999',reason:'Unrelated issue'});
 assert.equal((await retry()).received,true);assert.equal(state.mindtapCourse.index,0);assert.equal(state.mindtapCourse.phase,'opening');assert.equal(state.mindtapCourse.includeInProgress,true);assert.equal(state.mindtapCourse.done.length,0);assert.equal(state.mindtapCourse.skipped.length,1);
 assert.equal(preferences.platformSettings.mindtap.includeInProgress,true);assert.equal(preferences.platformSettings.mindtap.preferNotebook,true);assert.equal(preferences.platformSettings.pearson.showExplanation,false);
 assert.equal(new URL(navigations[0][1].url).searchParams.get('id'),item.id);assert.equal(navigations[0][0],7);assert.equal((await retry()).received,false,'duplicate retry rejected');
 assert.equal((await call('mindtapCourseReady',overview,{overviewReadable:true,untouched:false})).start,true,'matching overview can resume after explicit retry');
 await call('mindtapCourseFinished',overview);assert.equal((await call('mindtapCourseState')).canAllowProgress,false);assert.equal((await retry()).received,false,'completed review cannot restart');
 await blocked();state.mindtapCourse.skipped[0].reason='MindTap showed Due soon, but its overview did not confirm every attempt was unstarted. Enable in-progress work explicitly or review this assignment manually.';assert.equal((await call('mindtapCourseState')).canAllowProgress,true,'old paused runs gain the new action');
 navigationError=true;await assert.rejects(retry(),/Tab unavailable/);assert.equal(state.mindtapCourse.phase,'review');assert.equal((await call('mindtapCourseState')).canAllowProgress,true);navigationError=false;
 state.mindtapCourse.time=Date.now()-5*60*60*1000;assert.equal((await retry()).received,false,'expired run cannot retry');
 const good=await uiRetry();assert.equal(good.controls.veil.hidden,true);assert.equal(good.controls['include-in-progress'].checked,true);assert.equal(good.calls[0].activityId,item.id);assert.equal(good.context.state.index,0);
 for(const options of [{received:false},{reject:true}]){const bad=await uiRetry(options);assert.equal(bad.controls.veil.hidden,false);assert.equal(bad.controls['allow-progress'].disabled,false);assert(bad.controls.reason.textContent);}
 const config={};vm.createContext(config);vm.runInContext(fs.readFileSync('shared/config.js','utf8'),config);assert.equal(config.StudyConfig.defaults.mindtap.includeInProgress,false);
 const viewCode=fs.readFileSync('content-scripts/mindtap-course.js','utf8');
 const viewControls=Object.fromEntries(['allow-progress','veil','title','summary','reason','next','finish'].map(id=>[id,{}]));const viewContext={state:{canAllowProgress:true,reason:'Saved attempt'},mount:()=>({getElementById:id=>viewControls[id]})};vm.createContext(viewContext);vm.runInContext(viewCode.slice(viewCode.indexOf('  function showProgressReview(){'),viewCode.indexOf('  function setExpanded(')),viewContext);viewContext.showProgressReview();assert.equal(viewControls.veil.hidden,false);assert.equal(viewControls['allow-progress'].hidden,false);viewContext.state.canAllowProgress=false;viewContext.showProgressReview();assert.equal(viewControls['allow-progress'].hidden,true);
 const panel=fs.readFileSync('background/panel.js','utf8');const panelContext={Date,Error,config:async()=>structuredClone(preferences),chrome:scope.chrome};state.pageStates={a:{tab:7,pageId:'current',platform:'mindtap',updated:Date.now()}};vm.createContext(panelContext);vm.runInContext(panel.slice(panel.indexOf('async function panelPreference('),panel.indexOf('async function openService(')),panelContext);
 await panelContext.panelPreference({key:'includeInProgress',value:false,tab:7,pageId:'current'});assert.equal(preferences.platformSettings.mindtap.includeInProgress,false);
 state.pageStates.a.platform='canvas';await assert.rejects(panelContext.panelPreference({key:'includeInProgress',value:true,tab:7,pageId:'current'}),/MindTap course option/);
 const settings=fs.readFileSync('popup/settings.js','utf8');assert(settings.includes("'includeInProgress'"));assert(settings.includes("$('mindtap-in-progress-feature').hidden=editing!=='mindtap'"));
 assert(fs.readFileSync('sidepanel/panel.html','utf8').includes('id="mindtap-in-progress"'));
 assert(fs.readFileSync('popup/settings.html','utf8').includes('id="includeInProgress"'));
 console.log('PASS MindTap saved in-progress preference, owned same-assignment retry, legacy review, failure recovery and panel controls');
})().catch(error=>{console.error(error);process.exitCode=1;});
