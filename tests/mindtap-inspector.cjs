const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const clone=value=>value===undefined?undefined:structuredClone(value);
const session={},local={},created=[],sent=[],tabs=new Map();
const area=data=>({get:async keys=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(key=>[key,clone(data[key])])),set:async values=>Object.assign(data,clone(values)),remove:async keys=>{for(const key of Array.isArray(keys)?keys:[keys])delete data[key];}});
const origin='https://ng.cengage.com/static/nb/ui/evo/index.html?deploymentId=123&id=12345&eISBN=9780357723005&snapshotId=123',base='https://aplia.apps.ng.cengage.com/af/servlet/quiz?ctx=course&quiz_action=',overview=base+'showContents&quiz_psetGuid=PSET123456789',guid='Q123456789',guid2='Q987654321';
tabs.set(7,{id:7,url:origin,title:'Chapter practice'});
const c={URL,Date,crypto:require('node:crypto').webcrypto,StudyBuild:{id:'test'},StudySecurity:{redact:s=>s.replace(/person@example.com/g,'[email]')},chrome:{runtime:{id:'ext',getURL:path=>'chrome-extension://ext/'+path},storage:{session:area(session),local:area(local)},tabs:{get:async id=>tabs.get(id),create:async values=>{const tab={id:20,...values};tabs.set(20,tab);created.push(tab);return tab;},update:async()=>{},sendMessage:async(id,m)=>{sent.push(m);return m.type==='mindtapInspectPrepare'?{received:true,context:'course',frame:4,overview,assignment:'Practice'}:{received:true};}}}};
vm.createContext(c);vm.runInContext(fs.readFileSync('background/mindtap-inspector.js','utf8'),c);
const page={id:'ext',url:'chrome-extension://ext/popup/mindtap-inspector.html?tab=7'},player=(url,tab=7)=>({id:'ext',url,frameId:4,tab:{id:tab}}),call=(m,s=page)=>c.mindtapInspectorMessage(m,s);
const items=[guid,guid2].map((id,i)=>({id,title:'Question '+(i+1),href:base+'takeQuiz&quiz_probGuid='+id+'&ck=TEMP_SESSION'}));
(async()=>{
 assert.equal((await call({type:'mindtapInspectVisit',items},player(overview))).active,false,'a periodic observation alone never starts scanning');
 await assert.rejects(call({type:'mindtapInspectStart',tab:7}),/Acknowledge/);
 await call({type:'mindtapInspectStart',tab:7,acknowledged:true});assert.equal(await c.mindtapInspectorBusy(7),true);
 assert.equal((await call({type:'mindtapInspectVisit',items},player(overview,8))).active,false,'foreign tabs cannot drive the scan');
 let r=await call({type:'mindtapInspectVisit',items},player(overview));assert.match(r.navigate,/quiz_probGuid=Q123/);assert.equal((await call({type:'mindtapInspectAuthorize',revision:r.revision},player(overview))).received,true);
 const receipt={guid,question:'Question for person@example.com',step:'STEP 1 of 2',parts:[{label:'Graph part',prompt:'Move the curve',types:['Canvas / hotspot'],issues:['Canvas / hotspot integration needed']}],limitations:['Later steps require grading']};
 r=await call({type:'mindtapInspectVisit',receipt},player(items[0].href));assert.match(r.navigate,/Q987654321/);let report=local.mindtapInspectionReports[0];assert.equal(report.questions[0].parts[0].part,1);assert.match(report.questions[0].question,/\[email\]/);assert(!JSON.stringify(report).includes('TEMP_SESSION'),'durable receipts contain no ck/session links');
 // Simulate background worker reload: persisted partial receipts and session queue survive.
 vm.runInContext(fs.readFileSync('background/mindtap-inspector.js','utf8').replace('let mindtapInspectorQueue=Promise.resolve();','mindtapInspectorQueue=Promise.resolve();'),c);
 await call({type:'mindtapInspectVisit',receipt:{...receipt,guid:guid2}},player(items[1].href));assert.equal(session.mindtapInspection,undefined);report=local.mindtapInspectionReports[0];assert.equal(report.questions.length,2);assert.match(report.status,/finished/);
 await call({type:'mindtapInspectReopen',report:report.id,guid});assert(created[0].url.includes('id=12345'));r=await call({type:'mindtapInspectVisit',items},player(overview,20));assert.equal(r.reopen,true);assert.equal(session.mindtapInspectionReturn,undefined);assert(r.navigate.includes('TEMP_SESSION'),'reopening resolves a fresh native link rather than saving an expiring one');
 await call({type:'mindtapInspectStart',tab:7,acknowledged:true});r=await call({type:'mindtapInspectVisit',items},player(overview));await call({type:'mindtapInspectStop'});assert.equal((await call({type:'mindtapInspectAuthorize',revision:r.revision},player(overview))).navigate,undefined,'Stop invalidates an already prepared navigation');assert.match(local.mindtapInspectionReports[0].status,/Stopped/);
 await call({type:'mindtapInspectStart',tab:7,acknowledged:true});await assert.rejects(call({type:'mindtapInspectVisit',items:[{...items[0],href:'https://evil.example/'}]},player(overview)),/native question link/);await call({type:'mindtapInspectStop'});
 console.log('PASS MindTap finder: explicit start, ownership, durable partial receipts, grouped part metadata, redaction, fresh return routes, Stop and foreign URL rejection');
})().catch(error=>{console.error(error);process.exitCode=1;});
