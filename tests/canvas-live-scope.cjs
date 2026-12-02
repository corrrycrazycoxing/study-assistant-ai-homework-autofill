const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('background/background.js','utf8');
const start=source.indexOf('function canvasMockSender('),end=source.indexOf('function scope(',start);
assert(start>=0&&end>start);
const url='chrome-extension://extension/docs/canvas-readings-live.html',sessions={};
const context={URL,Date,config:async()=>({}),StudyConfig:{detect:()=>null,allowed:()=>true},chrome:{runtime:{id:'extension',getURL:path=>'chrome-extension://extension/'+path},storage:{session:{get:async()=>({canvasMockSessions:sessions})}}}};
vm.createContext(context);vm.runInContext(source.slice(start,end),context);
(async()=>{
 const sender={id:'extension',tab:{id:7},frameId:0,documentId:'mock-document',url};
 assert.equal(await context.sourcePlatform(sender),null,'the bundled page is disabled until armed');
 sessions[7]={documentId:'mock-document',time:Date.now()};
 assert.equal(await context.sourcePlatform(sender),'canvas');
 for(const extra of [{id:'foreign'},{frameId:1},{documentId:'replacement-document'},{tab:{id:8}},{url:url+'?test=1'},{url:'https://example.org/docs/canvas-readings-live.html'},{url:'chrome-extension://extension/docs/canvas-demo.html'}])assert.equal(await context.sourcePlatform({...sender,...extra}),null);
 sessions[7].time=Date.now()-1800001;assert.equal(await context.sourcePlatform(sender),null,'arming expires');
 assert.match(source,/message.type==='studyQuickStart'[\s\S]{0,300}await sourcePlatform\(sender\)/,'compact Start uses the same validated page scope');
 console.log('PASS bundled Canvas live-test scope: explicit arm, document/tab identity, origin/path and expiry');
})().catch(error=>{console.error(error);process.exitCode=1;});
