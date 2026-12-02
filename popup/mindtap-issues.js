'use strict';
let receipts=[];
const text=(tag,value)=>{const node=document.createElement(tag);node.textContent=String(value||'');return node;};
function safeActivity(value){try{const u=new URL(value);if(u.origin!=='https://ng.cengage.com'||u.pathname!=='/static/nb/ui/evo/index.html'||!/^\d{1,16}$/.test(u.searchParams.get('id')||''))return null;for(const key of [...u.searchParams.keys()])if(!['deploymentId','eISBN','id','snapshotId'].includes(key))u.searchParams.delete(key);return u.href;}catch{return null;}}
async function render(){
 const data=await chrome.storage.local.get('mindtapQuestionIssues');receipts=Array.isArray(data.mindtapQuestionIssues)?data.mindtapQuestionIssues.slice(-200):[];
 document.getElementById('status').textContent=receipts.length?receipts.length+' saved question issue(s).':'No saved question issues yet.';
 const cards=receipts.slice().reverse().map(issue=>{const card=document.createElement('article');card.append(text('h2',issue.assignment+' · '+issue.title),text('p',issue.reason));
 const when=text('p',new Date(issue.time).toLocaleString()+' · '+issue.guid+(issue.step?' · '+issue.step:''));when.className='muted';card.append(when);
 const url=safeActivity(issue.url);if(url){const link=text('a','Open assignment ↗');link.href=url;link.target='_blank';link.rel='noopener';card.append(link);}
 const details=document.createElement('details');details.append(text('summary','Question and part receipt'),text('p',issue.question));for(const part of issue.parts||[])details.append(text('h3',part.label),text('p',part.prompt),text('p',(part.types||[]).join(' · ')));card.append(details);return card;});
 document.getElementById('issues').replaceChildren(...cards);
}
document.getElementById('export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(receipts,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='mindtap-question-issues.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.mindtapQuestionIssues)render();});render().catch(error=>document.getElementById('status').textContent='Could not load saved issues: '+error.message);
