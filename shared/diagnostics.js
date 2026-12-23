/* Opt-in local support reports. No network, raw page HTML, or stored secrets. */
(() => {
  'use strict';
  const redact=(value,limit=2000)=>String(value??'').slice(0,20000)
    .replace(/https?:\/\/[^\s<>"']+/gi,'[link]')
    .replace(/\b(?:set-cookie|cookie|authorization)\s*:[^\r\n]+/gi,'[credential]')
    .replace(/\bBearer\s+[^\s,;"']+/gi,'[credential]')
    .replace(/(?:["']?(?:password|passwd|secret|token|authorization|cookie|api[_ -]?key)["']?\s*[:=]\s*)(?:"[^"\n]*"|'[^'\n]*'|[^\s,;}]+)/gi,'[credential]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g,'[credential]')
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g,'[email]')
    .replace(/\b[A-Za-z0-9_-]{28,}\b/g,'[identifier]')
    .replace(/(?<!\w)\+?\d{1,3}[ .-]?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}(?!\w)/g,'[phone]')
    .replace(/\b\d{7,}\b/g,'[identifier]')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').slice(0,limit);
  function platform(value, canvasOrigins=[]){
    try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password)return null;
      if(['learning.mheducation.com','ezto.mheducation.com','newconnect.mheducation.com','connect.router.integration.prod.mheducation.com'].includes(u.hostname))return 'mcgraw';
      if(['tdx.acs.pearson.com','mylab.pearson.com','mylabmastering.pearson.com'].includes(u.hostname))return 'pearson';
      if(['ng.cengage.com','aplia.apps.ng.cengage.com'].includes(u.hostname))return 'mindtap';
      if(u.hostname.endsWith('.instructure.com')||u.hostname==='canvas.csuchico.edu'||canvasOrigins.includes(u.origin))return 'canvas';
    }catch{}return null;
  }
  const eventPatterns=[
    ['unsupported-control', /unsupported|not supported/i],
    ['viewport', /covered|viewport|scroll/i],
    ['placement-not-retained', /retain|revert|placement/i],
    ['connection', /reload|disconnect|context invalid/i],
    ['loading-or-timeout', /timeout|timed out|loading/i],
    ['answer-feedback', /wrong|incorrect|score/i],
    ['stopped', /stopp|cancel/i],
    ['checking-or-advancing', /saving|checking|advanc/i],
    ['waiting-for-ai', /waiting|chatbot|\bAI\b/i],
    ['review', /filled|entered|review/i]
  ];
  const codes=new Set(eventPatterns.map(([code])=>code));
  function code(value){return eventPatterns.find(([,pattern])=>pattern.test(String(value||'')))?.[0]||'other';}
  const settingKeys=['pauseBeforeSubmit','showExplanation','preferNotebook','randomConfidence','doubleCreditMode','replaceExisting','smoothScroll','includePictures','includeInProgress','skipQuestionErrors','autoSubmitAssignments','autoSubmitQuiz'];
  function settings(data,platform){
    const source=data.platformSettings?.[platform]||{},result={};
    for(const key of settingKeys){
      if(typeof source[key]==='boolean')result[key]=source[key];
    }
    if(['chatgpt','gemini','deepseek'].includes(data.aiModel))result.aiModel=data.aiModel;
    const pace=data.pacingSettings||{};
    if(['normal','slow','human','review'].includes(pace.pacingMode))result.pacingMode=pace.pacingMode;
    if(['faster','typical','deliberate'].includes(pace.humanSpeed))result.humanSpeed=pace.humanSpeed;
    return result;
  }
  function state(page,includeContent=false){
    const result={
      platform:['canvas','mcgraw','pearson','mindtap'].includes(page?.platform)?page.platform:'unknown',
      issue:code(page?.status),controls:{}
    };
    for(const key of ['start','ask','fill','resume','skip','stop','edit']){
      if(typeof page?.controls?.[key]==='boolean')result.controls[key]=page.controls[key];
    }
    const stages=Array.isArray(page?.diagnosticStages)?page.diagnosticStages:[];
    result.stages=stages.slice(-12).map(item=>({event:codes.has(item.event)?item.event:'other'}));
    if(includeContent){
      result.status=redact(page?.status);
      result.preparedAnswerPreview=redact(page?.preview,8000);
    }
    return result;
  }
  function history(items){
    return (Array.isArray(items)?items:[]).slice(0,12).map((item,index)=>({
      order:index+1,
      stage:Number.isInteger(item.stage)&&item.stage>=0&&item.stage<=4?item.stage:null,
      event:code(item.text)
    }));
  }
  async function open({tab,events=[]}={}){
    const key='studyDiagnosticDraft:'+crypto.randomUUID();
    await chrome.storage.session.set({[key]:{tab:Number.isInteger(tab)?tab:null,events:history(events),created:Date.now()}});
    try{return await chrome.tabs.create({url:chrome.runtime.getURL('popup/diagnostics.html')+'#'+key});}
    catch(error){await chrome.storage.session.remove(key);throw error;}
  }
  function capture({includeContent=false,canvasOrigins=[]}={}){
    const api=globalThis.StudyDiagnostics,p=api.platform(location.href,canvasOrigins);
    if(!p)return null;
    const selectors={
      mindtap:'#quiz-cip.q4-problem,.q4-problem',
      pearson:'.contentPanel',
      canvas:'#submit_quiz_form #questions .question,.lrn_question,.lrn_widget',
      mcgraw:'.probe-container,.question-wrap,.question,.question-container,.questionContainer,[data-testid="question-container"],#question-container,#tabpanel-requirement,table.jSheet'
    };
    const visible=node=>{
      const style=getComputedStyle(node);
      return !node.hidden&&node.getAttribute('aria-hidden')!=='true'&&
        style.visibility==='visible'&&Number(style.opacity)!==0&&
        (style.display==='contents'||node.getClientRects().length>0);
    };
    const blocked=node=>{
      if(!visible(node))return true;
      if(node.matches('input[type="password"],input[type="hidden"],input[autocomplete="username"],input[autocomplete*="password"],input[type="email"]'))return true;
      const fieldIdentity=[node.getAttribute('name'),node.id,node.getAttribute('autocomplete')].join(' ');
      return /password|passwd|token|secret|username|email|authorization|cookie/i.test(fieldIdentity);
    };
    const roots=[...document.querySelectorAll(selectors[p])].filter(visible).filter((node,_,all)=>!all.some(other=>other!==node&&other.contains(node))).slice(0,5);
    let count=0,truncated=false,budget=42000;
    const roles=new Set(['checkbox','radio','radiogroup','slider','combobox','listbox','option','textbox','spinbutton','button','grid','gridcell','row','columnheader','rowheader','group','img','presentation']);
    const allowed=new Set('div span p section article label fieldset legend input textarea select option button canvas table thead tbody tr th td ul ol li h1 h2 h3 h4 strong em b i br svg g path line polyline polygon circle ellipse rect text tspan math mrow mi mn mo mfrac msup msub mtext'.split(' '));
    const walk=(node,depth=0)=>{
      if(++count>1200||depth>18||budget<=0){truncated=true;return null;}
      if(node.nodeType===3){
        const text=includeContent?api.redact(node.textContent,600).trim():'';
        budget-=text.length;
        return text||null;
      }
      if(node.nodeType!==1||blocked(node))return null;
      const tag=node.tagName.toLowerCase();
      if(!allowed.has(tag))return null;
      const result={tag},attrs={};
      for(const key of ['type','role','inputmode']){const value=node.getAttribute(key);if(key==='role'?roles.has(value):value&&/^(?:button|checkbox|radio|number|text|range|submit|reset|tel|search|url|file|date|time|numeric|decimal|none)$/.test(value))attrs[key]=value;}
      if(node.namespaceURI==='http://www.w3.org/2000/svg')for(const key of ['width','height','x','y','x1','x2','y1','y2','cx','cy','r','rx','ry','stroke-width','fill-opacity','min','max','step','aria-valuemin','aria-valuemax','viewBox','points','d']){const value=node.getAttribute(key);if(value&&value.length<=12000&&/^[\d\s.,+eEMmLlHhVvCcSsQqTtAaZz()rotateanslfc-]+$/.test(value))attrs[key]=value;}
      if(['input','canvas'].includes(tag))for(const key of ['min','max','step','width','height']){
        const value=node.getAttribute(key);
        if(value&&/^-?\d{1,6}(?:\.\d{1,6})?$/.test(value))attrs[key]=value;
      }
      const transform=node.getAttribute('transform');if(node.namespaceURI==='http://www.w3.org/2000/svg'&&transform&&transform.length<2000&&/^(?:(?:matrix|translate|scale|rotate|skewX|skewY)\([\d\s.,+eE-]+\)\s*)+$/.test(transform))attrs.transform=transform;
      for(const key of ['fill','stroke']){const value=node.getAttribute(key);if(value&&/^(?:#[\da-f]{3,8}|none|transparent|white|black|gray|red|blue|green|orange|rgb\([\d.,%\s]+\))$/i.test(value))attrs[key]=value;}
      const classes=[...node.classList].filter(c=>/^(?:q4-[a-z-]{1,40}|question|answer|graph|draggable|droppable|probe-container|question-wrap|contentPanel|lrn_question|lrn_widget|jSheet|eqEditor|xlFillinItem|mcAnswerContent)$/.test(c)).slice(0,8);if(classes.length)attrs.class=classes.join(' ');
      if(node.disabled===true)attrs.disabled=true;
      if(node.getAttribute('contenteditable')==='true')attrs.contenteditable=true;
      if(includeContent)for(const key of ['aria-label','title']){const value=node.getAttribute(key);if(value)attrs[key]=api.redact(value,300);}
      if(Object.keys(attrs).length)result.attrs=attrs;
      budget-=32+JSON.stringify(attrs).length;
      if(!['input','textarea'].includes(tag)&&!attrs.contenteditable){
        const children=[];
        for(const child of node.childNodes){
          if(count>=1200||budget<=0){truncated=true;break;}
          const value=walk(child,depth+1);
          if(value)children.push(value);
        }
        if(children.length)result.children=children;
      }
      return result;
    };
    const trees=roots.map(root=>walk(root)).filter(Boolean),controlTypes={},graphs=[];
    function summarize(node,graph=null){
      if(!node||typeof node!=='object')return;
      if(node.tag==='svg'){
        graph={graph:graphs.length+1,shapes:{}};graphs.push(graph);
      }else if(graph){
        graph.shapes[node.tag]=(graph.shapes[node.tag]||0)+1;
      }
      const type=node.attrs?.contenteditable?'contenteditable':(roles.has(node.attrs?.role)?node.attrs.role:null)||
        (node.tag==='input'?(node.attrs?.type||'text'):['select','textarea','button','canvas'].includes(node.tag)?node.tag:null);
      if(type)controlTypes[type]=(controlTypes[type]||0)+1;
      for(const child of node.children||[])summarize(child,graph);
    }
    trees.forEach(tree=>summarize(tree));

    return {platform:p,rootFound:trees.length>0,questionStructure:trees,controlTypes,graphs,nodeCount:Math.min(count,1200),truncated,limitations:['Only visible, recognized question regions in this document are included.','Input values, raw HTML, page URLs, images and executable content are excluded.','Closed shadow roots and inaccessible frames are not captured.']};
  }
  globalThis.StudyDiagnostics={redact,platform,code,settings,state,history,open,capture};
})();
