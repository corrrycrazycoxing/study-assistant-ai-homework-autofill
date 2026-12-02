'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('content-scripts/mindtap-course.js','utf8'),code=source.slice(source.indexOf('  async function prepareOutline(){'),source.indexOf('  function outlineHint()'));
function fixture({stuck=false,activeAfter=Infinity,expandAll=false}={}){
 let ticks=0,allClicks=0,activityClicks=0,scanCalls=0;const clicks=[],scheduled=[],folders=[];
 const activity={id:'activity-heading-10',title:'Orientation',visible:true,click:()=>activityClicks++};
 const items=[activity];
 const folder=(id,parent,delay=1)=>{
  let expanded=false,requested=false;
  const node={id:'topic-heading-'+id,disabled:false,getClientRects:()=>!parent||parent.expanded?[{}]:[],closest:()=>null,getAttribute:n=>n==='aria-expanded'?String(expanded):null,click:()=>{clicks.push(node.id);requested=true;scheduled.push({at:ticks+delay,run:()=>{if(stuck&&id==='1-20')return;expanded=true;if(id==='3-30')items.push({id:'activity-heading-30',title:'Learn It Practice',visible:true});}});},get expanded(){return expanded;},get requested(){return requested;}};
  folders.push(node);return node;
 };
 const module=folder('1-10',null,3),chapter=folder('2-10',module,3);folder('3-10',chapter,3);
 const second=folder('1-20',null,2);folder('2-20',second,2);
 // A descendant mounts after the first activities are already visible.
 scheduled.push({at:8,run:()=>{const third=folder('1-30',null,1),child=folder('2-30',third,1);folder('3-30',child,1);}});
 const hidden={...module,id:'topic-heading-1-99',getClientRects:()=>[],click:()=>{throw Error('hidden duplicate');}};
 const foreign={...module,id:'activity-heading-999',click:()=>{throw Error('activity launcher clicked');}};
 const expand={textContent:'Expand All Folders',getAttribute:()=>null,getClientRects:()=>[{}],closest:()=>null,click:()=>allClicks++};
 const statuses=[];
 const context={document:{},clean:v=>String(v||'').trim(),status:v=>statuses.push(v),wait:async()=>{ticks++;for(const pending of scheduled.filter(e=>e.at<=ticks))pending.run();for(let i=scheduled.length-1;i>=0;i--)if(scheduled[i].at<=ticks)scheduled.splice(i,1);},StudyMindTapCourse:{hasActiveAssignment:()=>ticks>=activeAfter,outlineTab:()=>null,scan:()=>{scanCalls++;return items;},queryAll:selector=>selector.startsWith('[role="button"][id^="topic-heading-"')?[hidden,foreign,...folders.filter(f=>!f.expanded)]:expandAll?[expand]:[]}};
 vm.createContext(context);vm.runInContext(code,context);
 return {context,clicks,statuses,items,state:()=>({ticks,allClicks,activityClicks,scanCalls})};
}
(async()=>{
 let f=fixture();await f.context.prepareOutline();assert.equal(f.clicks.length,8,'all three hierarchy levels across modules are opened');assert.equal(new Set(f.clicks).size,8,'each native topic id is clicked once');assert.equal(f.items.length,2,'late nested activity appears before inventory completes');assert.equal(f.state().activityClicks,0,'inventory never launches an activity');assert(f.statuses.some(s=>/Expanding course folders/.test(s)));
 f=fixture({expandAll:true});await f.context.prepareOutline();assert.equal(f.state().allClicks,1,'global Expand All is requested once, even if its label never updates');assert.equal(f.clicks.length,8,'nested fallback works even with a stale global button');
 f=fixture({stuck:true});await assert.rejects(f.context.prepareOutline(),/folder did not expand/);assert.equal(f.clicks.filter(id=>id==='topic-heading-1-20').length,1,'unresponsive/remounted folders are not repeatedly toggled');
 f=fixture({activeAfter:3});await assert.rejects(f.context.prepareOutline(),/Close the active/);assert(!f.clicks.includes('topic-heading-2-10'),'opening an assignment during discovery aborts expansion');
 const sharedScope={};vm.createContext(sharedScope);vm.runInContext(fs.readFileSync('shared/mindtap-course.js','utf8'),sharedScope);
 const candidate={id:'123',title:'Chapter 10 Problems & Applications',status:'Not started',gradeable:false,practice:true,category:'study',assessment:true,visible:true};
 assert(sharedScope.StudyMindTapCourse.eligible(candidate,['study']));
 for(const title of ['ConceptClip: Efficiency','ConceptClips: Stocks and Bonds','Video Problem Walk-Through: Opportunity Cost','Audio: GDP','Podcast: Opportunity Cost'])assert(!sharedScope.StudyMindTapCourse.eligible({...candidate,title,category:'learn'},['learn']),title+' cannot start an unsupported media assignment even when marked Assessment/PRACTICE');
 const summaryScope={StudyMindTapCourse:sharedScope.StudyMindTapCourse};vm.createContext(summaryScope);vm.runInContext(source.slice(source.indexOf('  function emptyScanSummary('),source.indexOf('  function renderSkipped(')),summaryScope);
 assert.match(summaryScope.emptyScanSummary([candidate],['learn'],true),/1 supported practice assignment.*Study It/);
 assert(!/Select Study It/.test(summaryScope.emptyScanSummary([candidate],['study'],true)),'already-selected Study It does not receive irrelevant instructions');
 console.log('PASS MindTap nested outline discovery, delayed descendants, global Collapse-All fallback, bounded single clicks, hidden/foreign exclusion and active-assignment interruption');
})().catch(e=>{console.error(e);process.exitCode=1;});
