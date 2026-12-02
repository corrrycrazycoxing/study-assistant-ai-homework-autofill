'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('content-scripts/mindtap.js','utf8'),context={visible:el=>!el.hidden,clean:v=>String(v??'').replace(/\s+/g,' ').trim()};
vm.createContext(context);vm.runInContext(fs.readFileSync('shared/security.js','utf8'),context);
vm.runInContext(source.slice(source.indexOf('  function promptText('),source.indexOf('  function stepControl(')),context);
const text=value=>({nodeType:3,textContent:value});
const element=(tag,children=[],extra={})=>({nodeType:1,tagName:tag,childNodes:children,matches:selector=>selector.split(',').includes(tag.toLowerCase()),...extra});
const cell=(value,extra={})=>element('TD',[text(value)],{colSpan:1,rowSpan:1,...extra});
const table=element('TABLE',[],{rows:[{cells:[cell('Year',{rowSpan:3}),cell('Milk',{colSpan:2}),cell('Honey',{colSpan:2})]},...[[2023,1,200,2,100],[2024,1,400,2,200],[2025,2,400,4,200]].map(values=>({cells:values.map(v=>cell(String(v)))}))]});
const input=element('INPUT'),answerCell=cell('');answerCell.childNodes=[input];table.rows.push({cells:[cell('Answer'),answerCell]});
const sourceRoot=element('DIV',[table,element('DIV',[text('REVIEW SECRET')],{hidden:true}),text(' account 1234567890123456 person@example.com')]);
const prompt=context.StudySecurity.redact(context.promptText(sourceRoot,new Map([[input,'[f0]']])));
for(const n of ['2023','2024','2025','200','400'])assert(prompt.includes('"text":"'+n+'"'),'numeric cells survive redaction independently: '+n);
assert(prompt.includes('"columns":2')&&prompt.includes('"rows":3'),'merged header structure is represented');
assert(prompt.includes('[f0]')&&!prompt.includes('REVIEW SECRET'),'blank tokens survive while hidden/explanation content does not');
assert(!prompt.includes('1234567890123456')&&!prompt.includes('person@example.com'),'actual long identifiers and email remain redacted');
assert(context.StudySecurity.redact('2023 1 200 2 100 2024 1 400 2 200 2025 2 400 4 200').includes('[number]'),'fixture reproduces the original flattened numeric-data loss');
vm.runInContext(fs.readFileSync('shared/config.js','utf8'),context);
const labelNode=value=>({textContent:value,cloneNode(){return {textContent:value,querySelectorAll:()=>[]};},querySelector:()=>null});
const headers=['Year','Nominal GDP','Real GDP','GDP Deflator'].map(labelNode);
const answerTable={tHead:{rows:[{cells:headers}]}};
const fields=[];
for(const year of ['2023','2024','2025']){
 const rowLabel=labelNode(year),cells=[rowLabel,...Array.from({length:3},()=>({querySelector:()=>({})}))],row={children:cells};
 for(let index=1;index<4;index++){
  const target=cells[index];target.closest=selector=>selector==='tr'?row:selector==='table'?answerTable:null;
  fields.push({key:'f'+fields.length,kind:'number',label:year,el:{parentElement:null,closest:selector=>selector==='td,th'?target:null}});
 }
}
context.StudyConfig.assignLabels(fields,{querySelector:()=>null,contains:()=>false});
assert.equal(fields[0].label,'2023 · Nominal GDP');assert.equal(fields[2].label,'2023 · GDP Deflator');
assert.equal(new Set(fields.map(f=>f.label)).size,9,'the actual label assignment path distinguishes all nine cells');
console.log('PASS MindTap table cell context, merged headers, private-data redaction and production column labels');
