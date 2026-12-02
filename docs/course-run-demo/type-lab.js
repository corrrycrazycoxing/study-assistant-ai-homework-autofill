(() => {
 const root=document.getElementById('lab'),output=document.getElementById('results'),S=CourseDemoInteractions;
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 function check(ok,text){if(!ok)throw Error(text);output.textContent+='\nPASS '+text;}
 async function test(kind){output.textContent='Running '+kind;try{await cases[kind]();output.textContent+='\nALL CHECKS PASSED';}catch(error){output.textContent+='\nFAIL '+error.message;}}
 const cases={
 async matching(){
  root.innerHTML='<div class="matching-component"><h2>Match the category to its definition</h2><div class="bank"><div class="draggableItem card" draggable="true" data-item-key="paid"><p>Paid-in capital</p></div><div class="draggableItem card" draggable="true" data-item-key="retained"><p>Retained earnings</p></div></div><div class="responses-container">'+['Earned capital','Contributed capital'].map(label=>'<div class="match-row"><div class="match-prompt"><span class="content">'+label+'</span></div><div class="match-single-response-wrapper"><div class="droppableContainer" data-drop-target-for-element="true"></div></div></div>').join('')+'</div></div>';
  let active;root.addEventListener('dragstart',event=>{active=event.target.closest('[data-item-key]');});
  for(const zone of root.querySelectorAll('[data-drop-target-for-element]')){zone.ondragover=event=>event.preventDefault();zone.ondrop=event=>{event.preventDefault();if(!active)return;const replacement=active.cloneNode(true);active.remove();zone.replaceChildren(replacement);active=null;};}
  const retained=await S.applyMatchingAnswer(root,['Earned capital -> Retained earnings','Contributed capital -> Paid-in capital'],()=>root.isConnected);
  check(retained,'Production drag-and-drop routine verified both rows');check(root.querySelector('.bank').children.length===0,'Cards moved from the choice bank into the response rows');
 },
 async ordering(){
  const choices=['Combine totals','Operating activities','Investing activities','Financing activities'];
  root.innerHTML='<h2>Arrange cash-flow sections</h2><div class="sortable-component"><ol class="responses-container">'+choices.map((text,i)=>'<li class="choice-item" id="choices:'+i+'" tabindex="0"><span class="content">'+text+'</span></li>').join('')+'</ol></div>';
  let picked=null;const list=root.querySelector('ol');list.onkeydown=event=>{const item=event.target.closest('.choice-item');if(!item)return;event.preventDefault();if(event.key===' '){picked=picked?null:item;item.classList.toggle('droppableContainer--keyboard-target',!!picked);}else if(event.key==='Escape'){picked=null;item.classList.remove('droppableContainer--keyboard-target');}else if(picked&&event.key==='ArrowUp'&&item.previousElementSibling)item.previousElementSibling.before(item);else if(picked&&event.key==='ArrowDown'&&item.nextElementSibling)item.nextElementSibling.after(item);};
  const expected=['Operating activities','Investing activities','Financing activities','Combine totals'];
  check(await S.applyOrderingAnswer(root,expected,()=>root.isConnected),'Production keyboard pickup, arrow moves and drop succeeded');
  check(JSON.stringify([...list.children].map(n=>n.textContent))===JSON.stringify(expected),'Final rendered order matches the complete answer plan');
 },
 async cartesian(){
  root.innerHTML='<h2>Money supply and money demand</h2><p>Use the orange line (square symbol) for MS1, blue connected points (circle symbol) for Money Demand, and purple line (diamond symbol) for MS2.</p><div id="graph"></div><p id="graph-status">Preparing tools…</p>';
  root.querySelector('#graph').innerHTML=CourseDemoGraphSVG;const svg=root.querySelector('svg'),A=StudyMindTapGraph,prompt=root.querySelector('p').textContent,chart=A.inspectTools(svg,prompt);
  check(chart&&chart.series.length===3,'Real SVG recognizer found two line tools and one connected-point tool');
  const NS='http://www.w3.org/2000/svg',lines=[],points=[],draw=(tag,attrs)=>{const el=document.createElementNS(NS,tag);for(const [key,value]of Object.entries(attrs))el.setAttribute(key,String(value));svg.append(el);return el;};
  const at=event=>{const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;const v=p.matrixTransform(svg.getScreenCTM().inverse());return {x:v.x,y:v.y};};
  const center=n=>{const b=n.getBBox();return {x:b.x+b.width/2,y:b.y+b.height/2};},near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<12;
  let active=null;const redraw=line=>line.path.setAttribute('d','M'+line.ends.map(n=>{const c=center(n);return c.x+','+c.y;}).join('L'));
  svg.addEventListener('mousedown',event=>{const p=at(event);active=null;for(const line of lines){const end=line.ends.find(n=>near(p,center(n)));if(end){active={type:'endpoint',line,end};return;}}const series=chart.series.find(s=>near(p,center(s.marker)));if(series)active={type:'palette',series};});
  svg.addEventListener('mousemove',event=>{if(active?.type==='endpoint'){const p=at(event);active.end.setAttribute('x',p.x-4);active.end.setAttribute('y',p.y-4);redraw(active.line);}});
  svg.addEventListener('mouseup',event=>{if(!active)return;const p=at(event);if(active.type==='palette'){
   const s=active.series;if(s.kind==='connected-points'){points.push(draw('circle',{cx:p.x,cy:p.y,r:5,fill:s.color}));}
   else{const line={path:draw('path',{d:'',stroke:s.color,fill:'none','stroke-width':2}),ends:[-25,25].map(dx=>draw('rect',{x:p.x+dx-4,y:p.y-4,width:8,height:8,fill:'#ffffff',stroke:s.color}))};lines.push(line);redraw(line);}
  }else{active.end.setAttribute('x',p.x-4);active.end.setAttribute('y',p.y-4);redraw(active.line);}active=null;});
  const plan=[{label:'MS1',points:[{x:4,y:0},{x:4,y:1.25}]},{label:'Money Demand',points:[{x:2,y:1},{x:2.5,y:.75},{x:4,y:.5},{x:8,y:.25}]},{label:'MS2',points:[{x:2.5,y:0},{x:2.5,y:1.25}]}];
  const outcome=await A.applyTools(chart,plan,()=>svg.isConnected,text=>root.querySelector('#graph-status').textContent=text);
  await pause(250);check(outcome.completed===3&&A.toolRetained(A.inspectTools(svg,prompt),plan),'Production mouse gestures placed and retained both lines and all four ordered points');
  check(points.length===4&&lines.length===2,'The synthetic graph renderer retained the actual geometry');
 }
 };
 for(const id of ['matching','ordering','cartesian'])document.getElementById(id).onclick=()=>test(id);
})();
