(() => {
  'use strict';
  let responses=0,grounded=0,submits=0,changes=0,failures=[],stress=false;const notebookLinks=new Set();
  const results=document.getElementById('test-results');
  const cleanupTest=document.createElement('button');cleanupTest.textContent='Create notebook → answer 5 questions → delete disposable notebook';results.before(cleanupTest);
  cleanupTest.onclick=async()=>{
    if(responses||changes||stress){results.textContent='Reload the page before setting up a fresh cleanup test.';return;}
    cleanupTest.disabled=true;
    try{
      const {notebookCleanupPreferences={}}=await chrome.storage.local.get('notebookCleanupPreferences');
      await chrome.storage.local.set({notebookCleanupPreferences:{...notebookCleanupPreferences,afterUse:true}});
      const reply=await chrome.runtime.sendMessage({type:'studyArmCanvasMock'});if(!reply?.received)throw Error(reply?.error||'Could not arm test.');
      if(!globalThis.StudyCanvasMock)throw Error('Canvas test controls are still loading. Try setup again.');
      results.textContent='Creating a new notebook and importing the reading. Follow preparation progress in Canvas Assistant…';
      const prepared=await StudyCanvasMock.prepareFresh();
      document.documentElement.dataset.studyDeleteDisposable='true';
      results.textContent='NEW NOTEBOOK READY. Starting five-question Auto; its new disposable notebook will be permanently deleted after answers are entered.';
      const link=document.createElement('a');link.href=prepared.url;link.textContent='Open the new disposable source notebook';link.target='_blank';link.rel='noopener';results.append(document.createElement('br'),link);
      await StudyCanvasMock.startPrepared();
    }catch(error){results.textContent='NOTEBOOK SETUP FAILED: '+error.message;}
    finally{cleanupTest.disabled=false;}
  };
  chrome.runtime.onMessage.addListener(message=>{
    if(message.type==='canvasAnswer'){
      responses++;if(message.grounded)grounded++;
      if(message.notebookUrl)notebookLinks.add(message.notebookUrl);
    }
    if(message.type==='canvasError'){failures.push(message.error||'Canvas request failed');results.textContent='LIVE TEST FAILED: '+failures.at(-1);}
  });
  document.getElementById('submit_quiz_form').onsubmit=event=>{event.preventDefault();submits++;};
  document.getElementById('questions').addEventListener('change',()=>{changes++;});
  document.getElementById('arm-test').onclick=async()=>{
    const reply=await chrome.runtime.sendMessage({type:'studyArmCanvasMock'});
    results.textContent=reply?.received?'Armed. Open Canvas Assistant and click Start Auto. Questions must be answered from the syllabus reading in NotebookLM.':reply?.error||'Could not arm test.';
  };
  document.getElementById('preflight-test').onclick=async()=>{
    const state=await chrome.runtime.sendMessage({type:'canvasReadingPreflight',title:document.getElementById('quiz_title').textContent});
    if(!state?.received){results.textContent='PREFLIGHT FAILED: '+(state?.error||'No extension reply');return;}
    results.textContent='REAL EXTENSION PREFLIGHT (no quiz attempt started)\n'+
      'NotebookLM preference: '+(state.preferNotebook?'on':'off')+'\n'+
      'Ready notebook: '+(state.notebookUrl||'none')+'\nSelected sources: '+state.sourceCount+'\n'+
      'Automatic finder: '+(state.automatic?'on':'off')+'\n'+
      'Catalog match: '+(state.matched||state.matchError)+'\n'+
      (state.notebookUrl?'READY FOR MOCK ANSWER TEST — a catalog mismatch will not veto this notebook.':'NOT VERIFIED — prepare/select sources before relying on a timed quiz.');
  };
  document.getElementById('latina-sample').onclick=()=>{
    document.getElementById('quiz_title').textContent='Latina Reproductive Justice';
    const prompts=[
      'According to the reading, reproductive justice connects reproductive choices with what?',
      'What does the reading identify as a barrier to bodily autonomy for Latinx communities?',
      'Which barriers does the reading discuss? Select all that apply.',
      'What does the Jane Doe case illustrate in the reading?'
    ];
    const choices=[
      ['Only individual consumer preferences','Broader social equity and safe conditions for parenting','Only the availability of private hospitals'],
      ['Intersecting social and economic inequalities','Equal access to affordable healthcare for everyone','The absence of any immigration-related barriers'],
      ['Poverty','Immigration status','The conservation of energy'],
      ['That every person has equal healthcare access','Government obstruction of an unaccompanied minor seeking an abortion','That reproductive justice excludes young people']
    ];
    for(let i=0;i<4;i++){
      const root=document.getElementById('question_'+(i+1));root.querySelector('.question_text').textContent=prompts[i];
      root.querySelectorAll('label').forEach((label,j)=>{const input=label.querySelector('input');input.checked=false;label.replaceChildren(input,document.createTextNode(choices[i][j]));});
    }
    results.textContent='Mock questions now use the Latina Reproductive Justice reading. These do not start or change a Canvas quiz. Arm and check the real source connection before Start Auto.';
  };
  document.getElementById('unmatched-title').onclick=()=>{document.getElementById('quiz_title').textContent='Manual notebook source test (not a syllabus title)';results.textContent='Title deliberately unmatched. Keep the notebook corresponding to the currently displayed mock questions selected.';};
  document.getElementById('stress-test').onclick=()=>{
    if(responses||changes){results.textContent='Reload the page before starting a new test.';return;}
    stress=true;document.getElementById('quiz_title').textContent='Understanding Anti-Semitism';
    const container=document.getElementById('questions');
    for(let i=7;i<=30;i++){
      const source=(i-7)%4+1,clone=document.getElementById('question_'+source).cloneNode(true);
      clone.id='question_'+i;clone.querySelector('h3').textContent='Question '+i;
      clone.querySelectorAll('input').forEach((input)=>{input.name='q'+i;input.checked=false;});
      clone.querySelector('.question_text').append(document.createTextNode(' Use the assigned Understanding Antisemitism reading and distinguish its historical explanation from unsupported alternatives.'));
      container.append(clone);
    }
    results.textContent='Multi-batch quiz ready: 28 unanswered source questions and one preserved answer. Arm the test and start Auto.';
  };
  document.getElementById('verify-test').onclick=()=>{
    const checks=[
      ['NotebookLM responses received',stress?responses>=2:responses>=1],
      ['Every response came through NotebookLM grounding',responses>0&&grounded===responses],
      ['Exactly one source notebook was used',notebookLinks.size===1],
      ['Question 1 filled correctly',document.querySelectorAll('input[name="q1"]')[1].checked],
      ['Question 2 filled correctly',document.querySelectorAll('input[name="q2"]')[0].checked],
      ['Question 3 checkbox answers filled correctly',[...document.querySelectorAll('input[name="q3"]')].map(e=>e.checked).join(',')==='true,true,false'],
      ['Question 4 filled correctly',document.querySelectorAll('input[name="q4"]')[1].checked],
      ['Question 5 filled correctly',document.querySelectorAll('input[name="q5"]')[0].checked],
      ['Existing student answer preserved',document.querySelector('#question_6 input').value==='My own response stays here'],
      ['Normal background save events fired',changes>=5],
      ['All additional source questions match the answer key',!stress||Array.from({length:24},(_,n)=>{const id=n+7,kind=n%4,values=[...document.querySelectorAll('input[name="q'+id+'"]')].map(e=>e.checked).join(',');return values===(kind===0?'false,true,false':kind===1?'true,false,false':kind===2?'true,true,false':'false,true,false');}).every(Boolean)],
      ['Final Submit was never clicked',submits===0]
      ,['No backend errors',failures.length===0]
    ];
    results.textContent=checks.map(([label,ok])=>(ok?'PASS':'FAIL')+': '+label).join('\n')+'\n'+(checks.every(([,ok])=>ok)?'ALL CHECKS PASSED':'TEST INCOMPLETE');
    for(const url of notebookLinks){const link=document.createElement('a');link.href=url;link.textContent='Open the source notebook';link.target='_blank';link.rel='noopener';results.append(document.createTextNode('\n'),link);}
  };
})();
