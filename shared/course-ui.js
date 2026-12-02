/* Shared course queue chrome; filters, reports and navigation stay platform-owned. */
(() => {
  const css=':host{font:13px/1.45 system-ui;color:#edf1ff}*{box-sizing:border-box}[hidden]{display:none!important}.card{background:#141925;border:1px solid #6d7da5;border-radius:12px;box-shadow:0 7px 28px #0004}.card button{font:inherit;border:1px solid #627298;border-radius:7px;background:#5365ee;color:white;padding:7px 9px;cursor:pointer}.card button.secondary{background:#303c58}.card button:disabled{opacity:.45}.card progress{width:100%;height:8px;accent-color:#949fff}.card button:focus-visible{outline:2px solid #bdc8ff;outline-offset:3px}.study-course-heading{display:flex;align-items:center;justify-content:space-between;gap:8px}.study-course-heading h2{font-size:15px;margin:0}.study-course-body{max-height:50vh;overflow:auto}.study-course-summary{padding:0 12px 9px;font-size:12px;color:#b9c7e4}.study-course-summary p{margin:7px 0}.study-course-summary progress{display:block}';
  function decorate(root){
    if(root.getElementById('study-course-style'))return;
    const style=document.createElement('style');style.id='study-course-style';style.textContent=css;root.append(style);
    const card=root.querySelector('.card');if(!card)return;
    // The direct MyLab list has no shell disclosure. Give it the same compact
    // entry point as embedded MyLab and MindTap, without moving the report modal.
    if(!card.querySelector('.bar,.heading')){
      const heading=document.createElement('div');heading.className='study-course-heading';
      const title=card.querySelector('h2');if(title){title.textContent='Pearson Course Mode';heading.append(title);}
      const toggle=document.createElement('button');toggle.type='button';toggle.className='secondary';toggle.textContent='Open';toggle.setAttribute('aria-expanded','false');
      const body=document.createElement('div');body.className='study-course-body';body.hidden=true;body.id='study-course-options';toggle.setAttribute('aria-controls',body.id);
      for(const child of [...card.childNodes])body.append(child);heading.append(toggle);card.append(heading,body);
      toggle.onclick=()=>{body.hidden=!body.hidden;toggle.textContent=body.hidden?'Open':'Close';toggle.setAttribute('aria-expanded',String(!body.hidden));};
    }
    if(root.getElementById('course-progress'))return;
    const summary=document.createElement('div');summary.className='study-course-summary';summary.innerHTML='<p role="status"></p><progress aria-label="Course assignments processed" hidden max="1" value="0"></progress>';
    const heading=card.querySelector('.bar,.heading,.study-course-heading');heading.after(summary);
    const label=summary.querySelector('p'),bar=summary.querySelector('progress');
    function update(){
      const source=root.getElementById('state')||root.getElementById('status'),text=source?.textContent||'Ready to scan assignments';if(label.textContent!==text)label.textContent=text;
      const progress=root.getElementById('course-queue-bar'),box=root.getElementById('course-queue-progress'),show=!!progress&&!box?.hidden;
      bar.hidden=!show;if(show){if(bar.max!==progress.max)bar.max=progress.max;if(bar.value!==progress.value)bar.value=progress.value;}
    }
    const observer=new MutationObserver(update);const status=root.getElementById('state')||root.getElementById('status');if(status)observer.observe(status,{childList:true,subtree:true,characterData:true});
    const progress=root.getElementById('course-queue-progress');if(progress)observer.observe(progress,{subtree:true,attributes:true,attributeFilter:['hidden','value','max'],childList:true,characterData:true});update();
  }
  function disclosure(toggle, body) {
    const render = () => {
      toggle.textContent = body.hidden ? 'Open' : 'Collapse';
      toggle.setAttribute('aria-expanded', String(!body.hidden));
    };
    toggle.setAttribute('aria-controls', body.id);
    toggle.onclick = () => { body.hidden = !body.hidden; render(); };
    render();
  }

  const launchStyle=`
    .study-course-launch-frame {
      position:relative;isolation:isolate;display:inline-flex;vertical-align:middle;
      max-width:100%;margin:3px;border-radius:9px;
      box-shadow:0 3px 10px #08080ba6;
    }
    .study-course-launch-frame button.study-course-launch {
      position:relative;z-index:1;box-sizing:border-box;display:grid;place-items:center;
      min-width:min(148px,100%);max-width:100%;min-height:52px;
      margin:0;padding:10px 24px;border:1px solid #c49b45;border-radius:inherit;
      background:transparent;color:#fff2bb;text-shadow:0 1px 4px #080808,0 1px 2px #080808;
      font-weight:750;text-align:center;line-height:1.2;cursor:pointer;
    }
    .study-course-iris {
      position:absolute;inset:0;overflow:hidden;border-radius:inherit;pointer-events:none;
      background:radial-gradient(ellipse at 50% 46%,#e64137 0%,#ae1821 44%,#560c18 86%);
      box-shadow:inset 0 2px 2px #ffac7d88,inset 0 -3px 4px #29050d;
    }
    .study-course-iris-blade {
      position:absolute;inset:0;clip-path:var(--shape);transform-origin:50% 50%;
      background:
        linear-gradient(var(--light),#0000 26%,#111317a8 86%),
        linear-gradient(90deg,transparent 13%,#27292c 13.5% 86.5%,transparent 87%),
        repeating-linear-gradient(130deg,#e5b343 0 6px,#171819 6.5px 13px);
    }
    .study-course-iris-blade::after {
      content:'';position:absolute;inset:0;
      background:linear-gradient(var(--light),#e8d6a926,transparent 51%,#0305064f);
    }
    .study-course-launch-frame:is(:has(.study-course-launch:is(:hover,:focus-visible):enabled),.touch-open,.counting) {
      --open-hatch:1;
    }
    .study-course-iris-blade {transform:translate(calc(var(--dx) * var(--open-hatch,0)),calc(var(--dy) * var(--open-hatch,0))) rotate(calc(9deg * var(--open-hatch,0)))}
    .study-course-launch-frame:is(:has(.study-course-launch:is(:hover,:focus-visible):enabled),.touch-open,.counting) .study-course-launch {
      border-color:#ff8676;color:transparent;text-shadow:none;
      box-shadow:0 0 12px #eb352944,inset 0 0 0 3px #36091255;
    }
    .study-course-launch-frame:is(:has(.study-course-launch:is(:hover,:focus-visible):enabled),.touch-open) .study-course-launch::before {
      content:'Go';position:absolute;color:#fff2e9;font-weight:850;letter-spacing:.15em;text-transform:uppercase;
    }
    .study-course-launch-frame.counting .study-course-launch::before {content:none}
    .study-course-launch-frame button.study-launch-cancel {
      position:absolute;inset:0;z-index:2;margin:0;border:0;border-radius:inherit;background:transparent;color:#fff3e6;
      display:flex;align-items:center;justify-content:center;gap:8px;padding:0 12px;
      font:700 18px/1 system-ui;cursor:pointer;
    }
    .study-course-launch-frame button.study-launch-cancel[hidden] {display:none}
    .study-launch-cancel small {font:500 11px/1 system-ui;text-decoration:underline}
    .study-course-launch-frame button:focus-visible {outline:2px solid #ffe9a0;outline-offset:2px}
    .study-course-launch-frame:has(.study-course-launch:disabled):not(.counting) {opacity:.5}
    .study-course-launch-frame.counting button.study-course-launch {opacity:1}
    @media (prefers-reduced-motion:no-preference) {
      .study-course-iris-blade {transition:transform .38s cubic-bezier(.28,.63,.23,1)}
    }`;

  function createLaunchIris(){
    const iris=document.createElement('span');
    iris.className='study-course-iris';
    iris.setAttribute('aria-hidden','true');
    // Each leaf runs from the central seam to two points on the rectangular frame.
    const leaves=[
      ['0 0,35% 0','-48%','-62%',130],['35% 0,100% 0','15%','-92%',160],
      ['100% 0,100% 100%','78%','-13%',235],['100% 100%,65% 100%','48%','62%',310],
      ['65% 100%,0 100%','-15%','92%',340],['0 100%,0 0','-78%','13%',55]
    ];
    for(const [edge,dx,dy,angle] of leaves){
      const blade=document.createElement('span');
      blade.className='study-course-iris-blade';
      blade.style.setProperty('--shape','polygon(50% 50%,'+edge+')');
      blade.style.setProperty('--dx',dx);
      blade.style.setProperty('--dy',dy);
      blade.style.setProperty('--light',angle+'deg');
      iris.append(blade);
    }
    return iris;
  }

  function launchButton(button,onCancel){
    const root=button.getRootNode();
    const style=document.createElement('style');
    style.textContent=launchStyle;
    (root.head||root).append(style);
    const frame=document.createElement('span');
    frame.className='study-course-launch-frame';
    button.before(frame);
    const cancel=document.createElement('button');
    cancel.type='button';
    cancel.className='study-launch-cancel';
    cancel.hidden=true;
    cancel.setAttribute('aria-label','Cancel Course Auto launch');
    cancel.innerHTML='<span role="status"></span><small>Cancel</small>';
    cancel.onclick=onCancel;
    frame.append(button,createLaunchIris(),cancel);
    button.classList.add('study-course-launch');
    button.setAttribute('aria-label','Go — start Course Auto');
    // Touch has no hover. The first tap opens the hatch and the second presses Go.
    button.addEventListener('click',event=>{
      if(event.pointerType==='touch'&&!frame.classList.contains('touch-open')){
        event.preventDefault();
        event.stopImmediatePropagation();
        frame.classList.add('touch-open');
      }
    },true);
    button.addEventListener('blur',()=>frame.classList.remove('touch-open'));
  }

  function setLaunchStep(button,step){
    const frame=button.parentElement;
    const cancel=frame.querySelector('.study-launch-cancel');
    const active=step!==null;
    frame.classList.toggle('counting',active);
    cancel.hidden=!active;
    if(active){
      cancel.querySelector('[role=status]').textContent=step===0?'Launch':String(step);
      if(step===3&&cancel.getClientRects().length)cancel.focus({preventScroll:true});
    }
  }

  function launchOrigin(button){
    const iris=button.parentElement.querySelector('.study-course-iris').getBoundingClientRect();
    return {x:iris.left+iris.width/2,y:iris.top+iris.height/2};
  }

  function waveRadius({x,y}){
    return Math.hypot(Math.max(Math.abs(x),Math.abs(innerWidth-x)),Math.max(Math.abs(y),Math.abs(innerHeight-y)));
  }

  function rocketSprite(){
    const body=document.createElement('canvas');
    body.width=26;body.height=44;
    const ink=body.getContext('2d');
    // Build the beveled hull in horizontal pixel rows, then add its bands and stencil.
    const widths=[2,3,4,5,6,7,8,9,9,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,9,9,8,8,7,6,6];
    function rect(color,x,y,w,h){ink.fillStyle=color;ink.fillRect(x,y,w,h);}
    widths.forEach((w,y)=>{
      const x=13-w;
      rect('#202323',x,y,2*w,1);
      const steel=y<6||y===13||y===14||y===31||y===32||y>=36;
      rect(steel?'#62706e':'#66714b',x+1,y,2*w-3,1);
      rect(steel?'#aab2a4':'#a0a87b',x+2,y,Math.max(1,Math.floor(w*.44)),1);
      rect(steel?'#414c4c':'#424e36',13+Math.floor(w*.4),y,Math.max(1,Math.floor(w*.5)),1);
    });
    rect('#b6a66a',7,18,12,10);rect('#b6a66a',8,17,10,12);
    ink.fillStyle='#252b26';
    for(const start of [60,180,300]){
      const radians=Math.PI/180;
      ink.beginPath();ink.arc(13,23,5,start*radians,(start+60)*radians);
      ink.arc(13,23,2,(start+60)*radians,start*radians,true);ink.fill();
    }
    rect('#252b26',12,22,2,2);
    for(let y=29;y<41;y++){
      const spread=Math.min(6,Math.floor((y-29)/1.5));
      for(const x of [6-spread,19]){
        rect('#202323',x,y,spread+1,1);
        if(spread>1)rect('#495558',x+1,y,spread-1,1);
      }
    }
    // A short graphite collar sits between the fins, with a recessed copper lip.
    rect('#292c30',7,38,12,3);
    rect('#5d6361',8,38,10,1);
    rect('#36393c',6,40,14,3);
    rect('#767772',7,40,2,2);
    rect('#202327',5,42,16,2);
    rect('#9b5545',7,43,12,1);
    return body;
  }

  function cloudSprites(){
    // Cache shaded billows. A soft blue underside gives the white cloud volume on light pages.
    return [0,1,2].map(variant=>{
      const tile=document.createElement('canvas');
      tile.width=64;tile.height=52;
      const brush=tile.getContext('2d');
      // Shade the whole silhouette first so overlapping lobes read as one cloud bank.
      function billow(x,y,r){
        brush.beginPath();brush.arc(x,y,r,0,Math.PI*2);brush.fill();
      }
      brush.fillStyle='#fff';
      billow(31,32,18);billow(16,30-variant*2,14);billow(47,28+variant,14);
      billow(36+variant,22,17);billow(24-variant,18+variant,14);
      brush.globalCompositeOperation='source-atop';
      const shade=brush.createLinearGradient(21,7,37,50);
      shade.addColorStop(0,'#fffdf3');shade.addColorStop(.38,'#f3f3ec');
      shade.addColorStop(.68,'#d2dae0');shade.addColorStop(1,'#a5b7c5');
      brush.fillStyle=shade;brush.fillRect(0,0,64,52);
      const fold=brush.createRadialGradient(40,30,3,40,30,19);
      fold.addColorStop(0,'rgba(255,253,246,.65)');fold.addColorStop(1,'rgba(255,253,246,0)');
      brush.fillStyle=fold;brush.fillRect(20,10,42,41);
      return tile;
    });
  }

  function launchRocket(root,origin,clock){
    if(origin.x<0||origin.x>innerWidth||origin.y<0||origin.y>innerHeight)return;
    const canvas=document.createElement('canvas');
    // Paint in low resolution so the shading, exhaust and smoke have the same pixel edges.
    const pixel=Math.max(2,Math.ceil(innerWidth/1100));
    canvas.width=Math.ceil(innerWidth/pixel);
    canvas.height=Math.ceil(innerHeight/pixel);
    canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated';
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    ctx.scale(1/pixel,1/pixel);
    ctx.imageSmoothingEnabled=false;
    root.append(canvas);

    const body=rocketSprite(),smokeTiles=cloudSprites();
    const scale=Math.min(4.5,Math.max(3,innerHeight/160));
    const height=body.height*scale,width=body.width*scale;
    const direction=origin.x>innerWidth/2?-1:1;
    const drift=Math.min(innerWidth*.17,155)*direction;
    const flightMs=3000;
    // Coordinates follow the nozzle. The last frame clears the top with the exhaust attached.
    function nozzle(ms){
      const releaseMs=700,initialRise=8;
      const t=Math.min(1,ms/flightMs);
      const distance=origin.y+height+80;
      let rise;
      if(ms<=releaseMs){
        rise=initialRise*(ms/releaseMs)**2;
      }else{
        const progress=Math.min(1,(ms-releaseMs)/(flightMs-releaseMs));
        // Match the speed at release so the acceleration reads as one continuous lift.
        const carry=2*initialRise/releaseMs*(flightMs-releaseMs);
        rise=initialRise+carry*progress+(distance-initialRise-carry)*progress**2.4;
      }
      return {x:origin.x+drift*t**4,y:origin.y-rise};
    }
    const clouds=[];
    for(let i=0;i<42;i++){
      const side=i%2?1:-1;
      clouds.push({at:i*25,ground:true,tile:i%3,dx:side*(85+((i*41)%175)),dy:18-((i*23)%52),
        size:68+(i*17)%58,life:1650+i%6*125});
    }
    // Emit in smaller time steps near the exit, where the sprite covers more pixels per frame.
    for(let at=210,i=0;at<=flightMs;at+=Math.max(18,52-i*.5),i++){
      clouds.push({at,ground:false,tile:i%3,dx:Math.sin(i*2.4)*(14+i*.25),dy:28+(i*19)%35,
        size:58+(i*13)%42,life:760+(i*47)%340});
    }
    // Move ripples downstream through each flame layer while keeping the root anchored.
    function drawFlame(ms){
      const phase=ms/115;
      const burn=(8+19*Math.min(1,ms/700))*(1+.075*Math.sin(phase)+.04*Math.sin(phase*1.7));
      ctx.save();
      ctx.scale(scale,scale);
      for(const [color,half,length] of [['#812934',6.1,1],['#bc4030',4.7,.8],['#ed792e',3.2,.59],['#ffa74f',1.7,.32]]){
        ctx.fillStyle=color;
        ctx.beginPath();
        for(const side of [1,-1]){
          for(let i=0;i<=12;i++){
            const u=(side===1?i:12-i)/12;
            const bend=u*(2.3*Math.sin(phase-u*6)+1.2*Math.sin(phase*1.7-u*10));
            const edge=half*(1-u**1.4)*(1+.22*Math.sin(phase*1.36-u*13+side)*u);
            const x=bend+side*edge,y=-1+burn*length*u;
            if(i===0&&side===1)ctx.moveTo(x,y);else ctx.lineTo(x,y);
          }
        }
        ctx.closePath();ctx.fill();
      }
      // Flecks peel away from the tip and fade into the white smoke.
      for(let i=0;i<4;i++){
        const age=(ms/460+i*.27)%1;
        ctx.fillStyle='rgba(168,63,43,'+(.75*(1-age))+')';
        const x=Math.sin(phase*.4+i*2.3)*(2+age*4);
        ctx.fillRect(x,burn*(.78+age*.63),1.1,1.6+1.8*(1-age));
      }
      ctx.restore();
    }
    let frame;
    function draw(){
      const ms=Number(clock.currentTime)||0;
      ctx.clearRect(0,0,canvas.width*pixel,canvas.height*pixel);
      for(const puff of clouds){
        const age=(ms-puff.at)/puff.life;
        if(age<0||age>=1)continue;
        const source=puff.ground?origin:nozzle(puff.at);
        const size=puff.size*(.45+age*1.6);
        const x=source.x+puff.dx*age;
        const y=source.y+(puff.ground?8:scale*15)+puff.dy*age;
        ctx.globalAlpha=Math.min(1,age*12)*(1-age*age)*.91;
        ctx.drawImage(smokeTiles[puff.tile],x-size/2,y-size*.43,size,size*.85);
      }
      if(ms<flightMs){
        const {x,y}=nozzle(ms),t=ms/flightMs;
        ctx.save();ctx.translate(x,y);ctx.rotate(direction*.23*t*t);
        ctx.globalAlpha=Math.min(1,ms/190);
        drawFlame(ms);
        ctx.drawImage(body,-width/2,-height,width,height);
        ctx.restore();
      }
      ctx.globalAlpha=1;
      frame=requestAnimationFrame(draw);
    }
    draw();
    const stop=()=>cancelAnimationFrame(frame);
    clock.finished.then(stop,stop);
  }

  function effectLayer(){
    const layer=document.createElement('div');
    layer.popover='manual';
    layer.setAttribute('aria-hidden','true');
    layer.style.cssText='all:initial;position:fixed;inset:0;width:auto;height:auto;max-width:none;max-height:none;margin:0;padding:0;border:0;background:transparent;overflow:clip;pointer-events:none;z-index:2147483647';
    layer.attachShadow({mode:'open'});
    return layer;
  }

  // Original inked cels. Each group has its own origin so the crown can unfurl
  // above the stretching column while the ground surge stays planted.
  function paintImpact(ctx){
    const ink='#30151c', soot='#665154', ash='#aa8e79', coal='#702331';
    const red='#ce3028', scarlet='#f44b27', orange='#ff8c1f', gold='#ffd04a', light='#fff0a0';
    function cel(color,outline,d){return {color,outline,path:new Path2D(d)};}
    const column=[
      cel(coal,3,'M-57 0 Q-28 -17 -24 -40 Q-13 -60 -21 -78 Q-30 -95 -18 -112 Q-9 -124 -18 -142 Q-33 -159 -48 -177 L47 -181 Q34 -159 22 -147 Q14 -134 23 -116 Q28 -101 18 -89 Q10 -76 20 -56 Q14 -39 29 -23 Q42 -8 64 0 Z'),
      cel(red,0,'M-40 0 Q-13 -26 -17 -47 Q-5 -69 -14 -87 Q-22 -101 -10 -119 Q-4 -133 -15 -150 L-27 -172 L27 -174 Q12 -152 8 -138 Q5 -125 14 -111 Q18 -98 8 -84 Q1 -72 11 -51 Q9 -20 39 0 Z'),
      cel(orange,0,'M-16 -6 Q5 -26 -3 -45 Q-13 -61 -2 -78 Q6 -90 -3 -104 Q-13 -121 2 -135 Q-5 -116 6 -106 Q17 -91 6 -75 Q-1 -62 7 -47 Q17 -26 3 -12 Z')
    ];
    const crown=[
      cel(soot,4,'M-141 7 C-157 2 -157 -18 -146 -26 Q-153 -46 -133 -54 Q-131 -77 -107 -74 Q-95 -94 -74 -85 Q-59 -105 -34 -91 Q-10 -112 12 -96 Q39 -107 55 -88 Q81 -94 94 -74 Q118 -78 127 -57 Q148 -56 146 -36 Q166 -24 152 -8 Q156 9 137 15 Q131 34 107 28 Q89 46 71 34 Q54 48 35 37 Q18 53 -1 40 Q-24 52 -42 39 Q-66 52 -84 35 Q-109 44 -119 26 Q-139 29 -141 7 Z'),
      cel(ash,0,'M-143 -27 Q-145 -46 -126 -48 Q-125 -72 -106 -68 Q-92 -89 -72 -78 Q-55 -98 -34 -85 Q-11 -105 10 -90 Q37 -100 51 -83 Q76 -90 90 -70 Q107 -74 120 -57 Q98 -64 86 -50 Q68 -65 42 -54 Q28 -71 8 -60 Q-11 -74 -35 -56 Q-53 -69 -77 -46 Q-102 -56 -117 -33 Q-130 -38 -143 -27 Z'),
      cel(coal,3,'M-130 7 Q-140 -13 -122 -26 Q-125 -47 -100 -51 Q-87 -71 -64 -61 Q-45 -84 -21 -68 Q3 -89 24 -72 Q49 -80 65 -61 Q88 -70 102 -48 Q126 -50 130 -27 Q151 -13 135 3 Q134 23 109 18 Q88 40 67 23 Q41 42 26 26 Q4 44 -16 27 Q-40 44 -59 28 Q-88 39 -99 19 Q-119 25 -130 7 Z'),
      cel(red,0,'M-126 1 Q-139 -21 -111 -33 Q-99 -60 -68 -48 Q-36 -75 -8 -58 Q23 -77 55 -49 Q88 -62 105 -34 Q128 -34 136 -13 Q142 2 123 9 Q112 22 97 12 Q76 33 62 17 Q40 32 24 17 Q-2 35 -19 17 Q-42 36 -61 18 Q-79 31 -100 11 Q-116 17 -126 1 Z'),
      cel(orange,3,'M-125 -9 Q-132 -27 -113 -34 Q-113 -53 -94 -55 Q-83 -74 -62 -64 Q-47 -87 -22 -74 Q-1 -93 18 -78 Q45 -88 58 -66 Q82 -74 94 -54 Q112 -54 117 -35 Q138 -27 129 -11 Q122 0 110 -4 Q107 13 88 7 Q74 19 57 7 Q37 24 19 10 Q-4 23 -18 9 Q-37 24 -56 9 Q-79 21 -87 6 Q-113 14 -114 -3 Q-119 0 -125 -9 Z'),
      cel(gold,0,'M-109 -28 Q-114 -48 -93 -48 Q-79 -69 -62 -57 Q-50 -78 -23 -67 Q-5 -86 15 -71 Q40 -80 52 -61 Q78 -68 87 -48 Q109 -48 110 -29 Q95 -40 83 -29 Q66 -46 49 -34 Q32 -53 10 -41 Q-11 -54 -26 -39 Q-48 -51 -66 -36 Q-93 -47 -109 -28 Z'),
      cel(red,0,'M-102 -9 Q-87 5 -74 -9 Q-80 13 -96 6 Z M-49 -10 Q-34 2 -17 -12 Q-24 11 -42 6 Z M34 -6 Q49 5 64 -10 Q59 12 42 10 Z M83 -18 Q98 -6 109 -20 Q106 0 90 -4 Z'),
      cel('#a54220',0,'M-117 -20 Q-106 -35 -94 -26 Q-107 -30 -111 -17 Q-115 -7 -102 -4 Q-123 -3 -117 -20 Z M-72 -31 Q-68 -47 -49 -43 Q-64 -42 -65 -29 Q-64 -17 -50 -17 Q-74 -12 -72 -31 Z M-24 -45 Q-21 -62 -6 -60 Q-18 -55 -18 -43 Q-16 -34 -6 -34 Q-25 -30 -24 -45 Z M16 -32 Q27 -17 40 -33 Q36 -15 23 -19 Q16 -20 16 -32 Z M54 -42 Q61 -56 77 -48 Q65 -51 59 -40 Q56 -29 67 -25 Q49 -26 54 -42 Z M92 -29 Q107 -32 113 -18 Q105 -26 96 -23 Z'),
      cel(gold,0,'M-85 -24 Q-80 -34 -72 -33 Q-80 -25 -78 -19 Q-74 -12 -66 -13 Q-82 -6 -85 -24 Z M-39 -32 Q-36 -45 -27 -44 Q-34 -38 -32 -31 Q-29 -23 -20 -24 Q-34 -16 -39 -32 Z M3 -46 Q11 -56 22 -48 Q10 -49 8 -39 Z M73 -24 Q81 -34 90 -27 Q81 -27 80 -19 Q80 -14 86 -12 Q75 -10 73 -24 Z'),
      cel(light,0,'M-77 -47 Q-66 -62 -54 -54 Q-66 -56 -72 -44 Z M-34 -55 Q-22 -74 -7 -65 Q-22 -65 -28 -52 Z M21 -61 Q37 -72 46 -56 Q33 -63 22 -54 Z')
    ];
    const collar=[
      cel(ash,2.5,'M-54 -3 Q-67 -7 -49 -11 Q-40 -18 -21 -15 Q-42 -13 -43 -6 Q-33 2 -8 2 Q22 4 40 -3 Q52 -9 34 -13 Q54 -13 59 -6 Q71 1 52 5 Q46 12 25 9 Q8 16 -8 10 Q-32 13 -40 6 Q-57 7 -54 -3 Z')
    ];
    const ground=[
      cel(coal,3,'M-176 2 Q-178 -9 -160 -12 Q-155 -24 -140 -18 Q-134 -34 -114 -26 Q-101 -44 -81 -33 Q-62 -51 -42 -36 Q-18 -53 1 -37 Q25 -48 40 -35 Q60 -48 77 -33 Q96 -40 108 -26 Q130 -33 138 -18 Q160 -24 164 -9 Q180 -8 180 2 Q166 17 143 10 Q117 21 95 13 Q62 25 37 15 Q9 28 -20 17 Q-53 24 -74 14 Q-112 21 -130 11 Q-160 17 -176 2 Z'),
      cel(scarlet,0,'M-171 1 Q-165 -11 -151 -9 Q-139 -25 -126 -15 Q-114 -33 -94 -24 Q-72 -42 -54 -27 Q-35 -45 -12 -30 Q9 -45 27 -28 Q49 -41 67 -26 Q93 -35 102 -19 Q126 -27 135 -12 Q151 -15 166 -1 Q148 9 132 1 Q111 14 91 4 Q60 15 40 5 Q13 17 -11 7 Q-39 16 -62 5 Q-89 15 -112 4 Q-145 12 -171 1 Z'),
      cel(gold,0,'M-159 -8 Q-148 -20 -135 -16 Q-126 -32 -109 -24 Q-95 -40 -81 -30 Q-102 -31 -107 -15 Q-122 -20 -131 -9 Q-145 -14 -159 -8 Z M66 -29 Q88 -39 103 -24 Q123 -30 133 -15 Q146 -19 156 -10 Q140 -13 131 -6 Q118 -19 100 -13 Q86 -29 66 -29 Z')
    ];
    const burst=new Path2D('M0 -115 L10 -60 L38 -96 L31 -51 L81 -80 L54 -38 L115 -47 L69 -21 L119 -5 L54 -1 L34 17 L0 11 L-38 19 L-56 4 L-126 -1 L-70 -18 L-113 -47 L-61 -37 L-81 -80 L-34 -51 L-43 -98 L-14 -63 Z');
    function paint(group){
      for(const {path,color,outline} of group){
        ctx.fillStyle=color;ctx.fill(path);
        if(outline){ctx.lineWidth=outline;ctx.strokeStyle=ink;ctx.stroke(path);}
      }
    }
    return function draw(age){
      ctx.lineJoin='round';
      const growth=1-Math.exp(-3*Math.max(0,age-.12));
      const lift=164*growth+7*age;
      const radius=30+210*(1-Math.exp(-3*age));
      const halo=ctx.createRadialGradient(0,-lift*.55,0,0,-lift*.55,radius);
      halo.addColorStop(0,'rgba(255,91,18,.65)');halo.addColorStop(.6,'rgba(221,28,29,.36)');halo.addColorStop(1,'rgba(172,0,16,0)');
      ctx.fillStyle=halo;ctx.fillRect(-radius,-lift*.55-radius,2*radius,2*radius);
      if(age<1){
        ctx.save();ctx.globalAlpha=1-age;ctx.strokeStyle=scarlet;ctx.lineWidth=8*(1-age)+1;
        ctx.beginPath();ctx.ellipse(0,1,8+age*325,3+age*57,0,0,Math.PI*2);ctx.stroke();ctx.restore();
      }
      if(growth>0){
        ctx.save();ctx.scale(.2+.8*growth,lift/175);paint(column);ctx.restore();
        ctx.save();ctx.translate(0,-lift*.45);ctx.scale(growth,growth*.9);paint(collar);ctx.restore();
        ctx.save();ctx.translate(0,-lift);ctx.scale((.15+.85*growth)*(1+.016*Math.sin(age*6)),.10+.9*growth);paint(crown);ctx.restore();
        ctx.save();ctx.scale(.12+.88*growth,.15+.85*growth);paint(ground);ctx.restore();
      }
      if(age<.76){
        // The first beat is a saturated red impact with a hot, sharp-edged center.
        const size=.12+1.32*(1-Math.exp(-7*age));
        ctx.save();ctx.scale(size,size);ctx.globalAlpha=Math.min(1,(.76-age)/.36);
        ctx.fillStyle=red;ctx.fill(burst);ctx.lineWidth=3;ctx.strokeStyle=ink;ctx.stroke(burst);
        ctx.scale(.77,.74);ctx.fillStyle=orange;ctx.fill(burst);
        ctx.scale(.68,.70);ctx.fillStyle=light;ctx.fill(burst);ctx.restore();
      }
      for(let i=0;i<17;i++){
        const t=age-.07*(i%4);
        if(t<=0||t>=1.45)continue;
        const angle=(.11+.78*i/16)*Math.PI;
        const x=Math.cos(angle)*t*(125+29*(i%5)),y=-Math.sin(angle)*t*(230+22*(i%4))+115*t*t;
        ctx.save();ctx.translate(x,y);ctx.rotate(angle*-1+.8*t);
        ctx.fillStyle=i%3===0?gold:scarlet;ctx.globalAlpha=Math.min(1,(1.45-t)*3);
        ctx.fillRect(-4,-1,8*(1.45-t),3);ctx.restore();
      }
    };
  }

  function showCourseFinale(){
    if(document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const layer=effectLayer();
    const canvas=document.createElement('canvas');
    const w=innerWidth,h=innerHeight;
    const pixel=Math.max(2,Math.ceil(w/1100));
    canvas.width=Math.ceil(w/pixel);canvas.height=Math.ceil(h/pixel);
    canvas.style.cssText='width:100%;height:100%;image-rendering:pixelated';
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    ctx.scale(1/pixel,1/pixel);ctx.imageSmoothingEnabled=false;
    layer.shadowRoot.append(canvas);
    const rocket=rocketSprite(),drawImpact=paintImpact(ctx);
    const unit=Math.min(1.65,w/570,h/420);
    const target={x:w*.44,y:h*.76};
    const start={x:w*.80,y:-130*unit};
    const angle=Math.atan2(start.x-target.x,target.y-start.y)+Math.PI;
    const startTime=performance.now();
    let frame;
    function clear(){
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange',hide);
      window.removeEventListener('pagehide',clear);
      layer.remove();
    }
    function hide(){if(document.hidden)clear();}
    function render(now){
      const ms=now-startTime;
      if(ms>4050){clear();return;}
      ctx.clearRect(0,0,w,h);ctx.save();ctx.translate(target.x,target.y);ctx.scale(unit,unit);
      if(ms<1150){
        // A striped landing pad floats over the page and receives no pointer events.
        ctx.fillStyle='#1c2025';ctx.fillRect(-38,-5,76,10);
        ctx.fillStyle='#edb746';for(let i=-34;i<34;i+=14)ctx.fillRect(i,-3,8,4);
        ctx.strokeStyle='#ff7854';ctx.lineWidth=2;ctx.beginPath();
        ctx.ellipse(0,-6,30+4*Math.sin(ms/140),8,0,0,Math.PI*2);ctx.stroke();
        const t=Math.min(1,ms/1150)**1.5;
        ctx.translate((start.x-target.x)*(1-t)/unit,(start.y-target.y)*(1-t)/unit-5);
        ctx.rotate(angle);
        ctx.fillStyle='#9b3533';ctx.beginPath();ctx.moveTo(-12,89);ctx.lineTo(12,89);
        ctx.lineTo(Math.sin(ms/72)*6,126+8*Math.sin(ms/48));ctx.fill();
        ctx.fillStyle='#f28b40';ctx.fillRect(-6,87,12,18);
        ctx.drawImage(rocket,-27,0,54,92);
      }else{
        const age=(ms-1150)/1000;
        canvas.style.opacity=String(Math.min(1,(2.9-age)/.65));
        drawImpact(age);
      }
      ctx.restore();frame=requestAnimationFrame(render);
    }
    document.body.append(layer);layer.showPopover();
    document.addEventListener('visibilitychange',hide);
    window.addEventListener('pagehide',clear,{once:true});
    render(startTime);
  }

  function showLaunchWave(origin,radius){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return null;
    const layer=effectLayer(),root=layer.shadowRoot;
    const ring=document.createElement('div');
    // The outer lip is opaque oxblood. The broad, translucent wake keeps page detail visible.
    ring.style.cssText=`position:absolute;border-radius:50%;pointer-events:none;
      background:radial-gradient(closest-side,
        rgb(117 0 16 / .19) 0%,rgb(143 3 22 / .27) 48%,
        rgb(167 5 28 / .42) 68%,rgb(187 10 29 / .58) 78%,
        rgb(134 0 19 / .58) 83%,rgb(223 24 44 / .78) 89%,
        rgb(211 29 42 / .92) 92%,#a5081e 95%,#840518 98.8%,
        rgb(113 3 23 / .55) 99.5%,transparent 100%)`;
    Object.assign(ring.style,{width:2*radius+'px',height:2*radius+'px',left:origin.x-radius+'px',top:origin.y-radius+'px'});
    root.append(ring);
    document.body.append(layer);
    layer.showPopover();
    // Keep the front at full strength until even its inner edge passes the farthest corner.
    // Start in physical pixels so a large monitor still gets a button-sized ignition.
    const animation=ring.animate([
      {transform:'scale('+6/radius+')',opacity:1,easing:'ease-in-out'},
      {transform:'scale('+27/radius+')',opacity:1,offset:492/3800,easing:'cubic-bezier(.36,.06,.29,1)'},
      {transform:'scale(1.13)',opacity:1,offset:1733/3800,easing:'ease-out'},
      {transform:'scale(1.21)',opacity:0,offset:2140/3800},
      {transform:'scale(1.21)',opacity:0}
    ],{duration:3800,fill:'forwards'});
    launchRocket(root,origin,animation);
    const remove=()=>layer.remove();
    animation.finished.then(remove,remove);
    return animation;
  }

  function launchCountdown(signal,button,onStep,sideOrigin){
    if(signal.aborted||document.hidden)return Promise.resolve(false);
    return new Promise(resolve=>{
      let timer,wave;
      const cancel=()=>finish(false);
      const visibility=()=>{if(document.hidden)cancel();};
      const escape=event=>{if(event.key==='Escape'){event.preventDefault();cancel();}};
      function finish(ready){
        clearTimeout(timer);
        signal.removeEventListener('abort',cancel);
        document.removeEventListener('keydown',escape,true);
        document.removeEventListener('visibilitychange',visibility);
        window.removeEventListener('pagehide',cancel);
        wave?.cancel();
        onStep(null);
        resolve(ready);
      }
      signal.addEventListener('abort',cancel,{once:true});
      document.addEventListener('visibilitychange',visibility);
      document.addEventListener('keydown',escape,true);
      window.addEventListener('pagehide',cancel);
      const ignition=performance.now()+3000;
      function tick(){
        const remaining=ignition-performance.now();
        if(remaining<=0){
          const origin=sideOrigin?{x:sideOrigin.left?-sideOrigin.offset:innerWidth+sideOrigin.offset,y:innerHeight*sideOrigin.y}:launchOrigin(button);
          const radius=Math.max(waveRadius(origin),sideOrigin?.radius||0)+2;
          onStep(0,radius);
          wave=showLaunchWave(origin,radius);
          if(wave)wave.finished.then(()=>finish(true),()=>{});
          else timer=setTimeout(()=>finish(true),600);
        }else{
          const seconds=Math.ceil(remaining/1000);
          onStep(seconds);
          timer=setTimeout(tick,remaining-(seconds-1)*1000);
        }
      }
      tick();
    });
  }

  function canvasIntroduction(container) {
    const key = 'studyCanvasCourseIntro';
    const version = 4;
    let acknowledged = false;
    container.innerHTML = '<details open><summary>Course Auto warning and walkthrough</summary><p><strong>Review required.</strong> Course Auto can open eligible McGraw homework and enter AI-suggested answers. The Canvas course inventory scans active courses in the background without navigating your tab, starting attempts or entering answers. Use each course’s enable and type switches before starting a run. Choose homework, Canvas quizzes, or both; discussions and unsupported types stay excluded. If you include Canvas reading quizzes, it loads the matched notebook before starting the quiz timer. Source failures are saved and skipped on later runs. Use Retry saved issues to recheck saved failures for the selected courses and filters. You can also clear one saved issue in the inventory. Canvas Course Auto uses the Canvas setting Auto-submit completed Canvas quizzes, which is off by default. With it off, review the quiz and click Submit Quiz in Canvas. With it on, Auto checks the whole question list and visible answers and submits completed Classic quizzes. Course Auto waits for Canvas’s submission results before cleanup and the next assignment. Incomplete or unsupported quizzes stop for review. Use Pause After Fill to review entries before continuing, or Stop to take over. It can make mistakes or skip work. Other assignments keep their documented manual final submission.</p><ol><li>Choose courses, or open a course’s Assignments list.</li><li>Choose a speed and Work due period: Today, This week, Next 7 days, Between dates, or All dates. Date-limited runs exclude work without a confirmed due date. Started-work and assignment-type choices are under Run options. Upcoming work is a read-only inventory view; its Show filter does not change the run period.</li><li>Start the run. Use Stop at any time and check the review report for skipped work.</li></ol><button type="button" class="secondary">I understand</button><p role="status" hidden></p></details>';
    const details = container.querySelector('details');
    const button = container.querySelector('button');
    const status = container.querySelector('[role="status"]');
    function update(value) {
      const complete = value === version;
      if (acknowledged !== complete) details.open = !complete;
      acknowledged = complete;
      button.hidden = complete;
    }
    const ready = chrome.storage.local.get(key).then(data => update(data[key])).catch(() => {});
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[key]) update(changes[key].newValue);
    });
    button.onclick = async () => {
      await ready;
      button.disabled = true;
      try {
        await chrome.storage.local.set({[key]: version});
        update(version);
        status.hidden = true;
      } catch {
        status.hidden = false;
        status.textContent = 'Could not save your acknowledgement. Try again.';
      } finally {
        button.disabled = false;
      }
    };
    return async () => {
      await ready;
      if (acknowledged) return true;
      details.open = true;
      button.focus();
      return false;
    };
  }
  function typeSelection(homework,quiz,onChange=()=>{}){
    let revision=0;
    const get=()=>({homework:homework.checked,quiz:quiz.checked});
    function apply(value){if(!value)return;const types=StudyCanvasMcGrawCourse.workTypes(value);homework.checked=types.homework;quiz.checked=types.quiz;onChange();}
    for(const input of [homework,quiz])input.addEventListener('change',()=>{revision++;chrome.storage.local.set({canvasCourseTypeSelection:get()}).catch(()=>{});onChange();});
    chrome.storage.local.get('canvasCourseTypeSelection').then(data=>{if(!revision)apply(data.canvasCourseTypeSelection);}).catch(()=>{});
    chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.canvasCourseTypeSelection){revision++;apply(changes.canvasCourseTypeSelection.newValue);}});
    return get;
  }
  function dateSelection(skip,only,onChange=()=>{}){
    let revision=0,controls=null;
    if(globalThis.StudyCourseDates&&skip.closest){
      const label=skip.closest('label'),second=only.closest('label');
      if(label&&second){
        const box=document.createElement('div');box.innerHTML='<label style="display:block;margin:7px 0">Work due <select data-work-period aria-label="Course Auto work due" style="font:inherit;background:#303c58;color:#edf1ff;border:1px solid #627298;border-radius:6px;padding:6px"><option value="upcoming">Exclude past due</option><option value="all">All dates</option><option value="today">Today</option><option value="week">This week (Mon–Sun)</option><option value="next7">Next 7 days</option><option value="past">Past due only</option><option value="custom">Between dates…</option></select></label><div data-work-range hidden style="display:flex;gap:8px;flex-wrap:wrap"><label>From <input style="font:inherit;background:#303c58;color:#edf1ff;border:1px solid #627298;border-radius:6px;padding:5px;color-scheme:dark" type="date" data-work-from aria-label="Course Auto due from"></label><label>Through <input style="font:inherit;background:#303c58;color:#edf1ff;border:1px solid #627298;border-radius:6px;padding:5px;color-scheme:dark" type="date" data-work-to aria-label="Course Auto due through"></label></div><small data-work-hint style="display:block;color:#b9c7e4;margin:5px 0"></small>';
        label.before(box);label.hidden=true;second.hidden=true;
        controls={period:box.querySelector('[data-work-period]'),from:box.querySelector('[data-work-from]'),to:box.querySelector('[data-work-to]'),range:box.querySelector('[data-work-range]'),hint:box.querySelector('[data-work-hint]')};
      }
    }
    const get=()=>controls?{duePeriod:controls.period.value,...(controls.period.value==='custom'?{dueFrom:controls.from.value,dueTo:controls.to.value}:{}),skipPastDue:controls.period.value==='upcoming',onlyPastDue:controls.period.value==='past'}:StudyCanvasMcGrawCourse.datePolicy({skipPastDue:skip.checked,onlyPastDue:only.checked});
    const describe=()=>{if(!controls)return;controls.range.hidden=controls.period.value!=='custom';controls.hint.textContent=['today','week','next7','custom'].includes(controls.period.value)?'Course Auto only opens work with a confirmed due date in this period. Unknown dates are excluded.':'Applies to Canvas, Pearson and MindTap in this run.';};
    const apply=value=>{if(!value)return;const name=value.duePeriod||(value.onlyPastDue?'past':value.skipPastDue?'upcoming':'all');
      if(controls){if(!StudyCourseDates.presets.includes(name))return;controls.period.value=name;controls.from.value=value.dueFrom||'';controls.to.value=value.dueTo||'';skip.checked=name==='upcoming';only.checked=name==='past';describe();}
      else{const p=StudyCanvasMcGrawCourse.datePolicy(value);skip.checked=p.skipPastDue;only.checked=p.onlyPastDue;}onChange();};
    const save=()=>{revision++;if(controls){skip.checked=controls.period.value==='upcoming';only.checked=controls.period.value==='past';describe();}chrome.storage.local.set({canvasCourseDueSelection:get()}).catch(()=>{});onChange();};
    if(controls){controls.period.value=only.checked?'past':skip.checked?'upcoming':'all';describe();for(const input of [controls.period,controls.from,controls.to])input.addEventListener('change',save);}
    for(const input of [skip,only])input.addEventListener('change',()=>{if(input.checked)(input===skip?only:skip).checked=false;if(controls)controls.period.value=only.checked?'past':skip.checked?'upcoming':'all';save();});
    chrome.storage.local.get('canvasCourseDueSelection').then(data=>{if(!revision)apply(data.canvasCourseDueSelection);}).catch(()=>{});
    chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.canvasCourseDueSelection){revision++;apply(changes.canvasCourseDueSelection.newValue);}});
    get.set=apply;return get;
  }
  function typeReport(container,items,selection){
    const key=JSON.stringify([items,selection]);if(container.__studyTypes===key)return;container.__studyTypes=key;
    const counts={};for(const item of items)counts[item.type]=(counts[item.type]||0)+1;
    const note=document.createElement('p');note.textContent=Object.entries(counts).map(([type,count])=>(StudyCanvasMcGrawCourse.typeNames[type]||'Unknown')+': '+count).join(' · ')||'No assignment types detected yet.';
    const list=document.createElement('ul');
    for(const item of items){const row=document.createElement('li'),supported=['quiz','homework'].includes(item.type);row.append(titleLink(item),document.createTextNode(' · '+(StudyCanvasMcGrawCourse.typeNames[item.type]||'Unknown')+' · '+(supported?(selection?.[item.type]?'selected type':'excluded type'):'unsupported; excluded')));list.append(row);}
    container.replaceChildren(note,list);
  }
  function courseEnabled(course,data,selected){
    return data.policies?.[course.url]?.enabled ?? selected.has(course.url);
  }
  function selectedCanvasCourses(choices,picks,data){
    const inventoryCourses=data?.catalog?.courses;
    if(!inventoryCourses?.length)return choices.filter(course=>picks.has(course.url));
    const selected=new Set(data.selected);
    return inventoryCourses.filter(course=>courseEnabled(course,data,selected));
  }
  function inventory(container,source=()=>({}),onChange=()=>{}){
    container.innerHTML='<div data-inventory-upcoming></div><details><summary>Courses &amp; scan settings</summary><p data-inventory-status role="status">Loading saved inventory…</p><button type="button" data-inventory-scan>Scan all courses · read-only</button><button type="button" data-inventory-stop hidden>Stop scan</button><p>Background scan maps course home pages, assignments, modules, announcements, files, course pages and linked syllabus documents. Added courses and confirmed workflows open in temporary tabs for read-only assignment checks, then close. Enable courses and types below; Start Course Auto is a separate action. Discussions and unsupported types are never answered.</p><label><input type="checkbox" data-inventory-ai> Proactively suggest experimental workflows with the chatbot</label><details data-inventory-issues hidden><summary>Saved source issues</summary><ul data-inventory-issue-list></ul></details><div data-inventory-courses></div><div data-added-courses></div></details>';
    const el=name=>container.querySelector('[data-inventory-'+name+']');let busy=false,last='',lastIssues='',latest=null;
    const send=(type,extra={})=>chrome.runtime.sendMessage({type,...source(),...extra});
    const agenda=globalThis.StudyCourseAgenda?.mount(el('upcoming'));
    el('upcoming')?.addEventListener('study-agenda-refresh',()=>el('scan').click());
    const added=globalThis.StudyAddedCourseLinks?.mount(container.querySelector('[data-added-courses]'),source,()=>{last='';refresh().then(()=>onChange(latest));});
    function render(data){
      agenda?.render(data);
      added?.render(data.addedCourses||[]);
      el('ai').checked=data.discoveryAI!==false;
      latest=data;const catalog=data.catalog,scanning=catalog?.phase==='scanning';
      el('status').textContent=!catalog?'No inventory saved. Scan your active Canvas courses.':scanning?(catalog.addedScanning?'Checking publisher courses · '+catalog.addedProcessed+' of '+catalog.addedTotal:'Scanning in background · '+catalog.processed+' of '+catalog.total+' Canvas courses'):catalog.error||'Inventory updated '+new Date(catalog.finishedAt||catalog.startedAt).toLocaleString()+' · '+catalog.courses.length+' Canvas courses'+(catalog.addedReport?.length?' · '+catalog.addedReport.length+' publisher checks':'');
      el('scan').disabled=scanning;el('stop').hidden=!scanning;
      const saved=Object.values(data.issueBank||{}).sort((a,b)=>b.savedAt-a.savedAt);
      const issueKey=JSON.stringify(saved);
      if(issueKey!==lastIssues){
        lastIssues=issueKey;el('issues').hidden=!saved.length;
        el('issue-list').replaceChildren(...saved.map(issue=>{
          const row=document.createElement('li');
          row.append(titleLink(issue),document.createTextNode(' · '+issue.reason));
          if(issue.readingUrl)row.append(document.createTextNode(' · '),titleLink({title:'Reading source',url:issue.readingUrl}));
          if(issue.notebookUrl)row.append(document.createTextNode(' · '),titleLink({title:'Notebook',url:issue.notebookUrl}));
          const retry=document.createElement('button');retry.type='button';retry.className='secondary';retry.textContent='Clear issue & allow retry';
          retry.onclick=async()=>{
            retry.disabled=true;
            try{
              const result=await send('canvasCatalogIssueClear',{origin:data.origin,url:issue.url});
              if(!result?.received)throw Error(result?.error||'Could not clear this saved issue.');
              render(result);onChange(result);
            }catch(error){el('status').textContent=error.message;retry.disabled=false;}
          };
          row.append(document.createTextNode(' '),retry);
          return row;
        }));
      }
      const key=JSON.stringify([catalog?.courses,data.policies,data.selected,data.defaults,data.workflowSelections,data.experimentalRun]);if(key===last)return;last=key;const opened=new Set([...el('courses').querySelectorAll('details[data-course-url]')].filter(node=>node.open).map(node=>node.dataset.courseUrl));
      const selected=new Set(data.selected);
      el('courses').replaceChildren(...(catalog?.courses||[]).map(course=>{
        const policy=data.policies[course.url],types=policy?.types||data.defaults,enabled=courseEnabled(course,data,selected),counts={};for(const item of course.items)counts[item.type]=(counts[item.type]||0)+1;
        const details=document.createElement('details'),heading=document.createElement('summary');details.dataset.courseUrl=course.url;details.open=opened.has(course.url);heading.textContent=course.title+' · '+(enabled?'enabled':'disabled')+' · '+course.items.length+' assignments'+(course.error?' · scan needs attention':'');details.append(heading);
        const enableLabel=document.createElement('label'),enable=document.createElement('input');enable.type='checkbox';enable.checked=enabled;enableLabel.style.display='block';enableLabel.append(enable,document.createTextNode(' Enable this course for Course Auto'));details.append(enableLabel);
        const controls={};for(const type of ['quiz','homework']){const row=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.checked=types[type]===true;input.disabled=!(counts[type]>0);row.style.display='block';row.append(input,document.createTextNode(' '+StudyCanvasMcGrawCourse.typeNames[type]+' ('+(counts[type]||0)+')'));details.append(row);controls[type]=input;}
        const experimental=document.createElement('section'),experimentalTitle=document.createElement('h4');
        experimentalTitle.textContent=course.discovery?.suggestion?.routes?.some(route=>route.confirmation?.confirmedAt)?'Confirmed course workflow':'Suggested personalized experimental workflow';
        experimental.append(experimentalTitle);
        const discovery=course.discovery;
        if(!discovery){
          const note=document.createElement('p');note.textContent='Scan this course to suggest a workflow.';experimental.append(note);
        }else{
          if(discovery.suggestion?.waiting){const note=document.createElement('p');note.textContent='The chatbot is combining the existing workflows for this course…';experimental.append(note);}
          if(discovery.suggestion?.error){const note=document.createElement('p');note.textContent=discovery.suggestion.error;experimental.append(note);}
          const suggestions=discovery.suggestion?.routes||[];
          if(!suggestions.length&&!discovery.suggestion?.waiting){const note=document.createElement('p');note.textContent='Ask the chatbot to combine course navigation, module items and publisher links into a suggested workflow.';experimental.append(note);}
          for(const [routeIndex,route] of suggestions.entries()){
            const note=document.createElement('p');note.textContent=route.confirmation?.confirmedAt?route.platform+' · Confirmed working · last checked '+new Date(route.confirmation.lastChecked).toLocaleString():route.platform+' · '+route.confidence+' confidence';experimental.append(note);
            const steps=document.createElement('ol');
            if(route.workflow?.length){
              for(const action of route.workflow){const row=document.createElement('li'),link=route.links.find(link=>link.id===action.linkId);row.append(document.createTextNode(action.label+' · '),titleLink(link));steps.append(row);}
            }else{for(const step of route.steps){const row=document.createElement('li');row.textContent=step;steps.append(row);}}
            const fingerprint=route.fingerprint||globalThis.StudySecurity?.hash({platform:route.platform,links:route.links,workflow:route.workflow});
            const enabled=data.workflowSelections?.[course.url]?.fingerprint===fingerprint;
            const toggleLabel=document.createElement('label'),toggle=document.createElement('input');toggle.type='checkbox';toggle.checked=enabled;
            const readiness=route.execution||{ready:false,reason:'Refresh the inventory to check this workflow.'};
            toggle.disabled=!fingerprint||!readiness.ready;
            if(toggle.disabled){const note=document.createElement('p');note.textContent=readiness.reason||'This workflow needs a supported launch destination.';experimental.append(note);}
            else{const note=document.createElement('p');note.textContent=readiness.destinationKind+' · Ready to run';experimental.append(note);}
            const warning=document.createElement('p');warning.textContent='Run follows these links and starts supported publisher assignments with your shared Auto speed. Review the publisher’s work and final submission controls. Stop workflow cancels navigation and the publisher run.';experimental.append(warning);
            toggleLabel.append(toggle,document.createTextNode(' Enable this workflow · include in Start Course Auto'));experimental.append(toggleLabel);
            toggle.onchange=async()=>{toggle.disabled=true;try{const result=await send('canvasWorkflowSelect',{courseId:course.id,routeIndex,fingerprint,enabled:toggle.checked});if(!result?.received)throw Error(result?.error||'Could not save this workflow.');last='';await refresh();}catch(error){el('status').textContent=error.message;toggle.disabled=false;}};
            const runWorkflow=document.createElement('button');runWorkflow.type='button';runWorkflow.textContent='Run workflow';runWorkflow.disabled=!enabled;
            runWorkflow.onclick=async()=>{runWorkflow.disabled=true;try{const result=await send('canvasWorkflowStart',{courseId:course.id,routeIndex,fingerprint});if(!result?.received)throw Error(result?.error||'Could not start the workflow.');await refresh();}catch(error){el('status').textContent=error.message;runWorkflow.disabled=false;}};
            const check=document.createElement('button');check.type='button';check.textContent='Check assignments';check.disabled=!enabled;
            check.onclick=async()=>{check.disabled=true;try{const result=await send('canvasWorkflowStart',{courseId:course.id,routeIndex,fingerprint,checkOnly:true});if(!result?.received)throw Error(result?.error||'Could not check assignments.');await refresh();}catch(error){el('status').textContent=error.message;check.disabled=false;}};
            experimental.append(check);
            if(route.confirmation){
              const record=route.confirmation,summary=document.createElement('p');summary.textContent=record.eligibleAssignments+' eligible assignments · '+record.totalAssignments+' checked';experimental.append(summary);
              if(record.lastError){const error=document.createElement('p');error.textContent='Latest run needs attention · '+record.lastError;experimental.append(error);}
              const report=document.createElement('details'),heading=document.createElement('summary');heading.textContent='Last assignment check';report.append(heading);
              const list=document.createElement('ul');for(const assignment of record.assignments||[]){const row=document.createElement('li');row.textContent=assignment.title+' · '+assignment.status+' · '+(assignment.eligible?'eligible':'excluded by current filters');list.append(row);}report.append(list);experimental.append(report);
            }
            experimental.append(runWorkflow);
            if(data.experimentalRun?.courseUrl===course.url){
              const run=data.experimentalRun,note=document.createElement('p');note.textContent=run.error||run.summary||(run.phase==='native'?'Running in '+run.platform+' Course Mode':run.phase+' · navigation step '+(run.index+1)+' of '+run.steps.length);experimental.append(note);
              if(!['done','stopped','attention'].includes(run.phase)){const stop=document.createElement('button');stop.type='button';stop.textContent='Stop workflow';stop.onclick=async()=>{await send('canvasWorkflowStop');last='';await refresh();};experimental.append(stop);}
            }
            experimental.append(steps);
            if(route.workflow?.length&&route.steps.length){const reason=document.createElement('p');reason.textContent=route.steps.join(' → ');experimental.append(reason);}
          }
          const ask=document.createElement('button');ask.type='button';ask.textContent='Suggest experimental workflow';ask.disabled=!discovery.links.length||discovery.suggestion?.waiting&&Date.now()-discovery.suggestion.createdAt<180000;
          ask.onclick=async()=>{ask.disabled=true;try{const r=await send('canvasCatalogSuggest',{origin:data.origin,courseId:course.id});if(!r?.received)throw Error(r?.error||'Could not ask the chatbot.');render({...data,...r});}catch(error){el('status').textContent=error.message;ask.disabled=false;}};
          experimental.append(ask);
        }
        details.append(experimental);
        const excluded=document.createElement('p');excluded.textContent=Object.entries(counts).filter(([type])=>!['quiz','homework'].includes(type)).map(([type,n])=>(StudyCanvasMcGrawCourse.typeNames[type]||'Unknown')+': '+n+' (excluded)').join(' · ');details.append(excluded);
        if(course.error){const warning=document.createElement('p');warning.textContent=course.error;details.append(warning);}
        const report=document.createElement('div');typeReport(report,course.items,types);details.append(report);

        if(course.discovery){
          const d=course.discovery,disclosure=document.createElement('details'),summary=document.createElement('summary');
          summary.textContent='Course navigation · '+d.links.length+' links · '+d.documents.length+' pages read'+(d.needsDocsPermission?' · Google Docs access needed':'');disclosure.append(summary);
          if(d.coverage){const coverage=document.createElement('p');coverage.textContent='Home '+d.coverage.home+' · '+(d.coverage.modules||0)+' modules · '+(d.coverage.pages||0)+' indexed course pages · '+(d.coverage.announcements||0)+' announcements · '+(d.coverage.files||0)+' indexed files';disclosure.append(coverage);}
          for(const route of d.routes){const row=document.createElement('p');row.append(document.createTextNode(route.platform+' · '),titleLink(route),document.createTextNode(' · found via '+route.source+' · '+route.steps.join(' → ')));disclosure.append(row);}
          if(d.needsDocsPermission){
            const allow=document.createElement('button');allow.type='button';allow.textContent='Allow Google Docs syllabus access';
            allow.onclick=async()=>{allow.disabled=true;try{const result=await send('canvasCatalogDocsAccess');if(!result?.received)throw Error(result?.error||'Could not enable Google Docs.');render(result);}catch(error){el('status').textContent=error.message;allow.disabled=false;}};
            disclosure.append(allow);
          }
          for(const warning of d.warnings){const note=document.createElement('p');note.textContent=warning;disclosure.append(note);}
          const links=document.createElement('ul');for(const link of d.links){const row=document.createElement('li');row.append(titleLink(link),document.createTextNode(' · '+link.source));links.append(row);}disclosure.append(links);details.append(disclosure);
        }
        const save=async()=>{const inputs=[enable,...Object.values(controls)];inputs.forEach(input=>input.disabled=true);try{const result=await send('canvasCatalogPolicy',{origin:data.origin,courseId:course.id,enabled:enable.checked,assignmentTypes:{homework:controls.homework.checked,quiz:controls.quiz.checked}});if(!result?.received)throw Error(result?.error||'Could not save course selection.');render(result);onChange(result);}catch(error){last='';el('status').textContent=error.message;await refresh();}};
        enable.onchange=save;for(const input of Object.values(controls))input.onchange=save;return details;
      }));
    }
    async function refresh(auto=false){if(busy)return latest;busy=true;try{const result=await send('canvasCatalogGet',{refreshIfStale:false});if(!result?.received)throw Error(result?.error||'Canvas inventory is unavailable.');render(result);return result;}catch(error){el('status').textContent=error.message;}finally{busy=false;}}
    el('ai').onchange=async()=>{const result=await send('canvasCatalogAI',{enabled:el('ai').checked});if(result?.received)render(result);else el('status').textContent=result?.error||'Could not save AI discovery setting.';};
    el('scan').onclick=async()=>{const result=await send('canvasCatalogScan');if(result?.received)render(result);else el('status').textContent=result?.error||'Could not start scan.';};
    el('stop').onclick=async()=>{const result=await send('canvasCatalogStop');if(result?.received)render(result);};
    return {refresh};
  }
  async function enabled(platform){const data=await chrome.storage.sync.get(['platformMode','featureSettings']);return StudyConfig.courseAllowed(platform,data);}
  function titleLink(item,onOpen){
    let href='';try{const url=new URL(item.url);if(url.protocol==='https:'&&!url.username&&!url.password)href=url.href;}catch{}
    const node=document.createElement(href||onOpen?'a':'span');node.textContent=item.title||'Assignment needing review';
    if(href||onOpen){node.href=href||'#';node.style.cssText='color:#aebfff;text-decoration:underline;cursor:pointer';if(onOpen)node.addEventListener('click',event=>{event.preventDefault();onOpen();});else{node.target='_blank';node.rel='noopener noreferrer';}}
    return node;
  }
  let reviewSequence=0;
  function runReview(anchor){
    const container=document.createElement('div'),button=document.createElement('button'),body=document.createElement('div');
    container.dataset.runReview='true';button.type='button';button.className='secondary';button.textContent='Review last run';button.setAttribute('aria-expanded','false');body.id='study-course-run-review-'+(++reviewSequence);button.setAttribute('aria-controls',body.id);body.hidden=true;body.setAttribute('role','region');body.setAttribute('aria-label','Last course run');body.style.cssText='max-height:260px;overflow:auto;overflow-wrap:anywhere';container.append(button,body);anchor.after(container);container.hidden=true;let signature='';
    button.addEventListener('click',()=>{body.hidden=!body.hidden;button.setAttribute('aria-expanded',String(!body.hidden));});
    return {render(run){
      container.hidden=!run||!['done','attention','returning'].includes(run.phase)&&!run.publisherReports?.length;
      if(container.hidden)return;
      const next=JSON.stringify([run.phase,run.index,run.total||run.items?.length,run.issues,run.publisherReports]);if(next===signature)return;signature=next;body.replaceChildren();
      const intro=document.createElement('p');intro.textContent='Last run · '+(run.index||0)+' of '+(run.total??run.items?.length??0)+' course steps processed. Processing does not confirm every answer or submission.';body.append(intro);
      const add=(title,values)=>{if(!values?.length)return;const h=document.createElement('strong'),list=document.createElement('ul');h.textContent=title;for(const row of values){const li=document.createElement('li');li.textContent=[row.title,row.label,/unserializable|scripting\.executeScript/i.test(row.reason||'')?'Chatbot recovery failed before an answer could be requested. Retry after updating the extension.':row.reason].filter(Boolean).join(' · ');list.append(li);}body.append(h,list);};
      for(const report of run.publisherReports||[]){
        const h=document.createElement('h3'),summary=document.createElement('p');h.textContent=report.title||report.platform;
        summary.textContent=(report.confirmedAnswers===null?'Confirmed-answer count was not recorded for this older run.':(report.confirmedAnswers||0)+' answers confirmed by the publisher.')+' '+(report.questions?.length||0)+' questions skipped; '+(report.assignments?.length||0)+' assignments skipped. '+(report.phase==='attention'?'Stopped for review.':'');body.append(h,summary);
        add('Stopped here',report.attention);add('Questions needing review',report.questions);add('Assignments not answered',report.assignments);add('Media to review',report.media);
      }
      add('Canvas checks and other issues',run.issues);
      if(!run.publisherReports?.length&&!run.issues?.length){const p=document.createElement('p');p.textContent='No issues were recorded. Check the native assignment scores and submission status.';body.append(p);}
    }};
  }
  function linkReport(root){
    for(const row of root.querySelectorAll('li,.skipped-item')){
      const button=row.querySelector('button'),first=row.firstChild;if(!button||!first||first.nodeName==='A')continue;
      const text=first.textContent||'',title=text.split(' · ')[0];if(!title)continue;
      const link=titleLink({title},()=>button.click());first.replaceWith(link,document.createTextNode(text.slice(title.length)));
    }
  }
  globalThis.StudyCourseUI={decorate,disclosure,launchButton,launchCountdown,setLaunchStep,launchOrigin,waveRadius,showLaunchWave,showCourseFinale,canvasIntroduction,typeSelection,dateSelection,typeReport,inventory,selectedCanvasCourses,enabled,titleLink,linkReport,runReview};
})();
