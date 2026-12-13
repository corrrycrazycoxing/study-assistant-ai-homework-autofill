// Conservative adapter for MindTap Aplia's Cartesian point graphs.
(() => {
  'use strict';
  const clean=value=>String(value??'').replace(/\s+/g,' ').trim();
  const number=value=>{const n=Number(String(value).replace(/,/g,''));return Number.isFinite(n)?n:null;};
  function alignTickLabels(svg,texts,project=(_node,p)=>p){
    // Raphael rounds some text anchors by one pixel. Anchor numeric labels
    // to their actual short axis tick strokes, rather than relaxing linearity.
    const marks=[],n='[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?';
    for(const node of svg.querySelectorAll('path')){
      if(!toolVisible(node))continue;
      const raw=node.getAttribute('d')||'',pairs=[...raw.matchAll(new RegExp('M('+n+')[,\\s]+('+n+')L('+n+')[,\\s]+('+n+')','g'))];
      if(!pairs.length||pairs.map(m=>m[0]).join('').replace(/\s/g,'')!==raw.replace(/\s/g,''))continue;
      for(const m of pairs){const a=project(node,{x:+m[1],y:+m[2]}),b=project(node,{x:+m[3],y:+m[4]});if(!a||!b)continue;const length=Math.hypot(b.x-a.x,b.y-a.y);if(length>=3&&length<=12)marks.push({x:(a.x+b.x)/2,y:(a.y+b.y)/2,vertical:Math.abs(a.x-b.x)<.01,horizontal:Math.abs(a.y-b.y)<.01});}
    }
    return texts.map(t=>{
      if(!/^[+-]?(?:\d[\d,]*(?:\.\d*)?|\.\d+)%?$/.test(t.text))return t;
      const xs=[...new Set(marks.filter(m=>m.vertical&&Math.abs(m.x-t.x)<=1.1&&t.y-m.y>=5&&t.y-m.y<=30).map(m=>m.x))],ys=[...new Set(marks.filter(m=>m.horizontal&&Math.abs(m.y-t.y)<=1.1&&m.x-t.x>=5&&m.x-t.x<=80).map(m=>m.y))];
      return {...t,x:xs.length===1?xs[0]:t.x,y:ys.length===1?ys[0]:t.y};
    });
  }
  // Some reference diagrams have no numeric axes (for example a bowed PPF).
  // Their authored accessible image description is usable for word choices,
  // but cannot authorize plotting, interpolation or numeric answers.
  function readDescription(graphic,{allowQualitative=false}={}){
    try{
      if(!allowQualitative||!StudyMedia.drawn(graphic))return null;
      const container=graphic.closest('.q4-graph-container[role="img"]');
      if(!container||container.closest('.q4-explanation,.q4-task-scoring')||!StudyMedia.drawn(container))return null;
      if([...container.querySelectorAll('button,input,select,textarea,[role="button"],[role="slider"],[draggable="true"],[contenteditable="true"]')].some(StudyMedia.drawn))return null;
      const doc=graphic.ownerDocument,parts=[];
      for(const name of ['aria-labelledby','aria-describedby']){
        const ids=clean(container.getAttribute(name)).split(/\s+/).filter(Boolean);
        if(ids.length>8)return null;
        for(const id of ids){
          const node=doc.getElementById(id);
          if(!node||!container.contains(node)||node.closest('.q4-explanation,.q4-task-scoring'))return null;
          parts.push(clean(node.textContent));
        }
      }
      if(container.getAttribute('aria-label'))parts.push(clean(container.getAttribute('aria-label')));
      const description=[...new Set(parts.filter(Boolean))].join(' ');
      if(description.length<80||description.length>6000||description.split(/\s+/).length<15||!/\b(?:graph|chart|diagram|curve|frontier)\b/i.test(description)||!/\b(?:inside|outside|above|below|between|bowed|curved|upward|downward|slope|intersect|increases?|decreases?|rises?|falls?)\b/i.test(description))return null;
      return {source:'MindTap authored accessible reference graph description',mode:'described-reference',description,note:'Qualitative reference only. Use the stated shape, axis labels and named point relationships. Do not infer numeric values or coordinates. This graph is not an answer control.'};
    }catch{return null;}
  }
  // Read only rendered chart geometry, never player answer keys or scripts.
  // Limit the no-picture path to labelled straight lines on linear axes.
  function readReference(svg,{allowQualitative=false,includeGeometry=false,curveLabels=null,excludePalette=false}={}){
    try{
      if(curveLabels&&(!allowQualitative||!includeGeometry||![1,2,3].includes(curveLabels.length)||new Set(curveLabels.map(s=>s.color)).size!==curveLabels.length))return null;
      if(svg?.namespaceURI!=='http://www.w3.org/2000/svg'||!StudyMedia.drawn(svg))return null;
      const win=svg.ownerDocument.defaultView,base=svg.getScreenCTM();if(!base)return null;
      const point=(node,x,y)=>{
        const matrix=node.getScreenCTM();if(!matrix)return null;
        const p=svg.createSVGPoint();p.x=x;p.y=y;
        const result=p.matrixTransform(base.inverse().multiply(matrix));
        return Number.isFinite(result.x)&&Number.isFinite(result.y)?{x:result.x,y:result.y}:null;
      };
      const numeric=text=>/^[+-]?(?:\d[\d,]*(?:\.\d*)?|\.\d+)%?$/.test(text)?number(text.replace(/%$/,'')):null;
      const texts=alignTickLabels(svg,[...svg.querySelectorAll('text')].filter(StudyMedia.drawn).map(node=>{
        const text=clean(node.textContent),x=node.getAttribute('x'),y=node.getAttribute('y');
        if(!text||x===null||y===null||!Number.isFinite(Number(x))||!Number.isFinite(Number(y)))return null;
        const pos=point(node,Number(x),Number(y));if(!pos)return null;
        const box=node.getBBox(),center=point(node,box.x+box.width/2,box.y+box.height/2);
        return {text,...pos,center: center||pos,value:numeric(text)};
      }).filter(Boolean),(node,p)=>point(node,p.x,p.y));
      const grouped=(axis,other)=>{
        const groups=[];
        for(const item of texts.filter(item=>item.value!==null)){
          let group=groups.find(group=>Math.abs(group[0][other]-item[other])<0.75);
          if(!group){group=[];groups.push(group);}group.push(item);
        }
        return groups.map(group=>[...new Map(group.map(item=>[item[axis]+':'+item.value,item])).values()].sort((a,b)=>a[axis]-b[axis])).filter(group=>{
          if(group.length<3||new Set(group.map(item=>item.value)).size!==group.length)return false;
          const first=group[0],last=group.at(-1),slope=(last.value-first.value)/(last[axis]-first[axis]);
          return Number.isFinite(slope)&&slope!==0&&group.every(item=>Math.abs((item.value-first.value)/slope+first[axis]-item[axis])<0.25);
        });
      };
      const pairs=[];
      for(const x of grouped('x','y'))for(const y of grouped('y','x')){
        if(x.at(-1).value<=x[0].value||y.at(-1).value>=y[0].value)continue;
        if(y[0].x>=x[0].x||x[0].x-y[0].x>80||x[0].y<=y.at(-1).y||x[0].y-y.at(-1).y>60)continue;
        pairs.push({x,y});
      }
      if(pairs.length>1||!pairs.length&&!allowQualitative)return null;
      const {x,y}=pairs[0]||{},map=(ticks,axis,p)=>ticks[0].value+(p-ticks[0][axis])*(ticks.at(-1).value-ticks[0].value)/(ticks.at(-1)[axis]-ticks[0][axis]);
      const round=value=>Number(value.toFixed(6));
      const step=x?Math.max(...x.slice(1).map((item,index)=>item.x-x[index].x)):0;
      const bounds=x?{left:x[0].x,right:x.at(-1).x+step,top:y[0].y,bottom:y.at(-1).y}:{left:0,right:Number(svg.getAttribute('width')),top:0,bottom:Number(svg.getAttribute('height'))};
      if(!Number.isFinite(bounds.right)||!Number.isFinite(bounds.bottom)||bounds.right<=bounds.left||bounds.bottom<=bounds.top)return null;
      const chromatic=color=>{
        const hex=color.match(/^#([\da-f]{3}|[\da-f]{6})$/i),rgb=color.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
        const values=hex?(hex[1].length===3?[...hex[1]].map(v=>parseInt(v+v,16)):[0,2,4].map(i=>parseInt(hex[1].slice(i,i+2),16))):rgb?rgb.slice(1).map(Number):null;
        return values&&Math.max(...values)-Math.min(...values)>18;
      };
      const candidates=[];
      for(const node of svg.querySelectorAll('path,line,polyline')){
        if(!StudyMedia.drawn(node))continue;
        const style=win.getComputedStyle(node),color=(style.stroke||node.getAttribute('stroke')||'').toLowerCase();
        if(!chromatic(color)||Number(style.strokeOpacity)===0||Number(style.strokeWidth)===0)continue;
        if(curveLabels&&!curveLabels.some(s=>s.color===color))continue;
        let ends;
        if(node.tagName.toLowerCase()==='line'){
          if(['x1','y1','x2','y2'].some(name=>node.getAttribute(name)===null))return null;
          ends=['1','2'].map(n=>({x:Number(node.getAttribute('x'+n)),y:Number(node.getAttribute('y'+n))}));
        }
        else{
          const raw=node.tagName.toLowerCase()==='path'?node.getAttribute('d'):node.getAttribute('points');
          const n='[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?';
          const path=node.tagName.toLowerCase()==='path';
          if(path&&!/^\s*M/.test(raw||''))return null;
          const pair=new RegExp('(?:'+(path?'[ML]\\s*':'')+')('+n+')[,\\s]+('+n+')','g'),points=[];
          let last=0,match;
          while((match=pair.exec(raw||''))){if(!/^[,\s]*$/.test((raw||'').slice(last,match.index)))return null;points.push({x:Number(match[1]),y:Number(match[2])});last=pair.lastIndex;}
          if((raw||'').slice(last).trim()||points.length<2)return null;
          const ordered=[...points].sort((a,b)=>a.x-b.x||a.y-b.y),a=ordered[0],b=ordered.at(-1),length=Math.hypot(b.x-a.x,b.y-a.y);
          if(!length||points.some(p=>Math.abs((p.x-a.x)*(b.y-a.y)-(p.y-a.y)*(b.x-a.x))/length>0.01))return null;
          ends=[a,b];
        }
        ends=ends.map(p=>point(node,p.x,p.y));
        if(excludePalette&&ends.every(p=>p&&p.x>bounds.right))continue;
        // A shifted curve's full path can extend beyond the SVG while its
        // visible section is clipped to the plot. Geometry-enabled curve
        // controls need that intercept to verify movement. Ordinary numeric
        // reference extraction keeps the strict in-bounds requirement.
        const overflow=allowQualitative&&includeGeometry;
        const marginX=overflow?bounds.right-bounds.left:0,marginY=overflow?bounds.bottom-bounds.top:0;
        if(ends.some(p=>!p||p.x<bounds.left-marginX-0.01||p.x>bounds.right+marginX+0.01||p.y<bounds.top-marginY-0.01||p.y>bounds.bottom+marginY+0.01))return null;
        if(Math.hypot(ends[1].x-ends[0].x,ends[1].y-ends[0].y)<25)return null;
        const key=ends.map(p=>[round(p.x),round(p.y)].join(',')).sort().join(';')+':'+color;
        if(!candidates.some(item=>item.key===key))candidates.push({key,color,ends,node});
      }
      if(!candidates.length||candidates.length>8)return null;
      let labels=texts.filter(t=>t.value===null&&t.center.x>bounds.left&&t.center.x<bounds.right&&t.center.y>bounds.top&&t.center.y<bounds.bottom&&(x||/^(?:supply|demand|AD|AS|aggregate demand|aggregate supply)(?:\s*\d+)?$/i.test(t.text)));
      const used=new Set(),namedPoints=[];
      // Static diagrams can label individual markers X/Y in addition to AD.
      // Read those marker coordinates separately; they are not extra curves.
      // A label alone cannot supply a coordinate or authorize graph editing.
      if(x&&!includeGeometry){
        const pointLabels=labels.filter(label=>/^[A-Z](?:[0-9]|['′])?$/.test(label.text));
        if(pointLabels.length){
          const markers=[...svg.querySelectorAll('circle,rect,path,polygon')].filter(StudyMedia.drawn).map(node=>{
            const style=win.getComputedStyle(node),fill=(style.fill||node.getAttribute('fill')||'none').toLowerCase();
            if(/^(?:none|transparent|white|#fff(?:fff)?|rgba\(0,\s*0,\s*0,\s*0\))$/.test(fill)||Number(style.fillOpacity)===0)return null;
            const box=node.getBBox();if(box.width<3||box.height<3||box.width>24||box.height>24)return null;
            const center=point(node,box.x+box.width/2,box.y+box.height/2);
            return center&&center.x>=bounds.left&&center.x<=bounds.right&&center.y>=bounds.top&&center.y<=bounds.bottom?{node,...center}:null;
          }).filter(Boolean),assigned=new Set();
          for(const label of pointLabels){
            const near=markers.map(marker=>({marker,distance:Math.hypot(label.center.x-marker.x,label.center.y-marker.y)})).filter(item=>item.distance<35).sort((a,b)=>a.distance-b.distance);
            // A lone letter can also be a genuine curve label (D/S).
            // Only classify it as a point when a rendered marker exists.
            if(!near.length)continue;
            if(near[1]&&near[1].distance-near[0].distance<5||assigned.has(near[0].marker.node)||used.has(label.text))return null;
            const marker=near[0].marker;assigned.add(marker.node);used.add(label.text);
            namedPoints.push({label:label.text,x:round(map(x,'x',marker.x)),y:round(map(y,'y',marker.y))});
          }
          labels=labels.filter(label=>!used.has(label.text));
        }
      }
      const distance=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);};
      const series=[],guides=[];
      for(const candidate of candidates){
        const known=curveLabels?.find(s=>s.color===candidate.color);
        const near=labels.map(label=>({label,distance:(excludePalette?Math.min(distance(label.center,...candidate.ends),distance(label,...candidate.ends)):distance(label.center,...candidate.ends))})).filter(item=>item.distance<40).sort((a,b)=>a.distance-b.distance);
        if(x&&(Math.abs(candidate.ends[0].x-candidate.ends[1].x)<0.25||Math.abs(candidate.ends[0].y-candidate.ends[1].y)<0.25)&&near.every(item=>candidates.some(other=>other!==candidate&&Math.abs(other.ends[0].x-other.ends[1].x)>=0.25&&Math.abs(other.ends[0].y-other.ends[1].y)>=0.25&&distance(item.label.center,...other.ends)<40))){
          // Calculator crosshairs are rendered chart data too. Keep their
          // calibrated coordinates, without inventing a curve name for them.
          guides.push({color:candidate.color,points:candidate.ends.map(p=>({x:round(map(x,'x',p.x)),y:round(map(y,'y',p.y))}))});continue;
        }
        if(!known&&(!near.length||near[1]&&near[1].distance-near[0].distance<5))return null;
        const label=known?.label||near[0].label.text;if(used.has(label))return null;
        used.add(label);
        if(x)series.push({label,color:candidate.color,points:candidate.ends.map(p=>({x:round(map(x,'x',p.x)),y:round(map(y,'y',p.y))})).sort((a,b)=>a.x-b.x)});
        else{
          const [a,b]=[...candidate.ends].sort((a,b)=>a.x-b.x);
          if(Math.abs(b.x-a.x)<1)return null;
          series.push({label,color:candidate.color,direction:Math.abs(b.y-a.y)<1?'horizontal':b.y<a.y?'upward':'downward'});
        }
      }
      if(!series.length||(curveLabels?series.length!==curveLabels.length:labels.some(label=>!used.has(label.text))))return null;
      if(!x){
        const pair=(a,b)=>series.some(s=>a.test(s.label))&&series.some(s=>b.test(s.label));
        if(!pair(/^supply$/i,/^demand$/i)&&!pair(/^(?:AS|aggregate supply)$/i,/^(?:AD|aggregate demand)$/i)&&!(includeGeometry&&series.length===1&&/^(?:AD|aggregate demand)$/i.test(series[0].label)))return null;
        return {source:'Rendered SVG labels and straight-line directions',mode:'qualitative',axisLabels:texts.filter(t=>t.value===null&&!used.has(t.text)).map(t=>t.text),series,note:'No numeric axis values are available. Use only qualitative relationships; do not infer numerical coordinates.',...(includeGeometry?{geometry:candidates}: {})};
      }
      const intersections=[];
      for(let i=0;i<series.length;i++)for(let j=i+1;j<series.length;j++){
        const [a,b]=series[i].points,[c,d]=series[j].points,den=(a.x-b.x)*(c.y-d.y)-(a.y-b.y)*(c.x-d.x);
        if(Math.abs(den)<1e-10)continue;
        const u=((a.x-c.x)*(c.y-d.y)-(a.y-c.y)*(c.x-d.x))/den,v=-((a.x-b.x)*(a.y-c.y)-(a.y-b.y)*(a.x-c.x))/den;
        if(u>=0&&u<=1&&v>=0&&v<=1)intersections.push({series:[series[i].label,series[j].label],x:round(a.x+u*(b.x-a.x)),y:round(a.y+u*(b.y-a.y))});
      }
      return {source:'Rendered SVG labels and straight-line coordinates',xAxis:{ticks:x.map(t=>t.value)},yAxis:{ticks:y.map(t=>t.value)},axisLabels:texts.filter(t=>t.value===null&&!used.has(t.text)).map(t=>t.text),series,intersections,...(namedPoints.length?{namedPoints}:{}),...(guides.length?{guides}:{}),...(includeGeometry?{geometry:candidates}: {})};
    }catch{return null;}
  }
  function readTimeSeries(svg,prompt=''){
    try{
      if(svg?.namespaceURI!=='http://www.w3.org/2000/svg'||!StudyMedia.drawn(svg))return null;
      const texts=[...svg.querySelectorAll('text')].filter(StudyMedia.drawn).map(n=>({text:clean(n.textContent),x:Number(n.getAttribute('x')),y:Number(n.getAttribute('y'))}));
      if(!texts.some(t=>/^YEAR$/i.test(t.text)))return null;
      const years=texts.filter(t=>/^\d{4}(?:\.\d+)?$/.test(t.text)&&Number(t.text)>=1800&&Number(t.text)<=2200),baseline=Math.max(...years.map(t=>t.y));
      const xs=years.filter(t=>Math.abs(t.y-baseline)<.5).sort((a,b)=>a.x-b.x);
      if(xs.length<3)return null;
      const ys=texts.filter(t=>/^[+-]?[\d,]+(?:\.\d+)?$/.test(t.text)&&t.x<xs[0].x&&t.y<baseline).sort((a,b)=>a.y-b.y);
      if(ys.length<3||new Set(ys.map(t=>t.x)).size!==1)return null;
      const calibrate=(ticks,axis)=>{
        const first=ticks[0],last=ticks.at(-1),value=t=>Number(t.text.replace(/,/g,'')),scale=(value(last)-value(first))/(last[axis]-first[axis]);
        if(!Number.isFinite(scale)||!scale||ticks.some(t=>Math.abs(value(t)-value(first)-(t[axis]-first[axis])*scale)>1e-5))throw Error('Uncalibrated axes');
        return p=>Number((value(first)+(p-first[axis])*scale).toFixed(6));
      };
      const mapX=calibrate(xs,'x'),mapY=calibrate(ys,'y'),lines=[],shaded=[];
      const bottom=ys.at(-1).y,top=ys[0].y,left=xs[0].x,right=xs.at(-1).x+(xs.at(-1).x-xs.at(-2).x);
      const inside=p=>p.x>=left-.1&&p.x<=right+.1&&p.y>=top-30&&p.y<=bottom+.1;
      for(const node of svg.querySelectorAll('path')){
        if(!StudyMedia.drawn(node))continue;
        const points=toolPath(node);if(!points||points.some(p=>!inside(p)))continue;
        const stroke=(node.getAttribute('stroke')||'').toLowerCase(),rgb=/^#([\da-f]{6})$/.exec(stroke);
        if(!rgb)continue;const values=[0,2,4].map(i=>parseInt(rgb[1].slice(i,i+2),16));if(Math.max(...values)-Math.min(...values)<20)continue;
        if(points.length>=4&&Math.hypot(points[0].x-points.at(-1).x,points[0].y-points.at(-1).y)<.1){shaded.push({from:mapX(Math.min(...points.map(p=>p.x))),to:mapX(Math.max(...points.map(p=>p.x)))});continue;}
        if(node.getAttribute('fill')!=='none'||points.length!==2||points[1].x<=points[0].x)return null;
        lines.push({color:stroke,points});
      }
      if(lines.length<2||lines.length>100||new Set(lines.map(l=>l.color)).size!==1)return null;
      lines.sort((a,b)=>a.points[0].x-b.points[0].x);
      if(lines.some((line,i)=>i&&Math.hypot(line.points[0].x-lines[i-1].points[1].x,line.points[0].y-lines[i-1].points[1].y)>.1))return null;
      const points=[lines[0].points[0],...lines.map(l=>l.points[1])].map(p=>({x:mapX(p.x),y:mapY(p.y)}));
      return {source:'Rendered segmented time-series graph',mode:'time-series-reference',axisLabels:texts.filter(t=>!/^[\d,.+-]+$/.test(t.text)).map(t=>t.text),series:[{label:'Visible time series',points}],shadedIntervals:shaded,note:'Reference only. Fractional years are positions between year ticks. Shading meaning comes from the question; this is not an editable graph.'};
    }catch{return null;}
  }
  function inspectCurves(svg,prompt=''){
    if(!/you will not be graded on (?:any )?changes you make to the graph/i.test(prompt))return null;
    const scenarios=[...prompt.matchAll(/\bScenario\s+(\d+)\s*:/gi)].map(match=>Number(match[1]));
    if(!scenarios.length||scenarios.length>10||scenarios.some((number,index)=>number!==index+1))return null;
    const data=readReference(svg,{allowQualitative:true,includeGeometry:true});if(!data)return null;
    const {geometry,...referenceData}=data;
    if(!geometry||geometry.length!==data.series.length)return null;
    const series=data.series.map((item,index)=>({label:item.label,color:item.color,node:geometry[index].node,ends:geometry[index].ends}));
    if(series.some(s=>Math.abs(s.ends[1].x-s.ends[0].x)<1||Math.abs(s.ends[1].y-s.ends[0].y)<1))return null;
    return {mode:'curve-shifts',svg,series,scenarios,prompt,referenceData,populated:false};
  }
  const shiftInstruction=/\b(?:adjust the graph to show|(?:now\s+)?show the change in (?:the )?market|show the effects?|using the graph,?\s+(?:shift|illustrate)|shift the curve on the graph|shift\s+(?:either|both)\s+(?:the\s+)?(?:AS|AD|aggregate supply|aggregate demand)\b)/i;
  function shiftAnswerTarget(root,graphics,prompt=''){
    // Bind the answer graph to its own rendered instruction. An earlier
    // calculator's ungraded disclosure cannot exempt this separate task.
    const instruction=shiftInstruction;
    if(!instruction.test(prompt))return null;
    const elements=[...root.querySelectorAll('p,div,.q4-prompt')].filter(StudyMedia.drawn);
    const candidates=elements.filter(node=>instruction.test(clean(node.textContent)));
    // Emphasized instructions can wrap the whole sentence in <em>. Select
    // the smallest eligible instruction container, not an unqueried child.
    const labels=candidates.filter(node=>!candidates.some(other=>other!==node&&node.contains?.(other)));
    if(!labels.length||labels.length>6)return null;
    const charts=[];
    for(const [index,label] of labels.entries()){
      const next=labels[index+1],svg=graphics.find(node=>Boolean(label.compareDocumentPosition(node)&4));
      if(svg?.tagName?.toLowerCase()!=='svg'||svg.closest('.q4-idmtable-exhibit')||next&&!(next.compareDocumentPosition(svg)&2)||charts.some(chart=>chart.svg===svg))return null;
      const chart=inspectShiftAnswer(svg,prompt);if(!chart)return null;
      charts.push({...chart,instruction:clean(label.textContent)});
    }
    if(charts.length===1)return charts[0];
    return {mode:'curve-answers',svg:charts[0].svg,charts,prompt,scenarios:charts.map((_,i)=>i+1),series:charts.flatMap(chart=>chart.series),referenceData:charts.map((chart,index)=>({scenario:index+1,instruction:chart.instruction,chart:chart.referenceData})),populated:charts.every(chart=>chart.populated),partial:charts.some(chart=>chart.populated)&&!charts.every(chart=>chart.populated)};
  }
  const ppfIdentities=new WeakMap();
  function ppfPoints(node){
    const raw=node.getAttribute('d')||'',n='([+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?)';
    const match=new RegExp('^\\s*M\\s*'+n+'[,\\s]+'+n+'\\s*C\\s*'+n+'[,\\s]+'+n+'[,\\s]+'+n+'[,\\s]+'+n+'[,\\s]+'+n+'[,\\s]+'+n+'\\s*$').exec(raw);
    if(!match)return null;const a=match.slice(1).map(Number);
    if(a.some(value=>!Number.isFinite(value)))return null;
    return [0,2,4,6].map(i=>({x:a[i],y:a[i+1]}));
  }
  const samePpfPoints=(a,b)=>!!a&&!!b&&a.length===4&&b.length===4&&a.every((p,i)=>Math.hypot(p.x-b[i].x,p.y-b[i].y)<1);
  function inspectPpf(svg,prompt=''){
    try{
      if(svg?.namespaceURI!=='http://www.w3.org/2000/svg'||!StudyMedia.drawn(svg)||!/(?:production possibilities frontier|\bPPF\b)/i.test(prompt)||!/(?:show what happens|shift|move|adjust|drag)/i.test(prompt))return null;
      const identity=ppfIdentities.get(svg),win=svg.ownerDocument.defaultView;
      const paths=[...svg.querySelectorAll('path')],visible=node=>StudyMedia.drawn(node)&&Number(win.getComputedStyle(node).opacity||1)>.01;
      const color=node=>(win.getComputedStyle(node).stroke||node.getAttribute('stroke')||'').toLowerCase();
      const rgb=value=>{const hex=/^#([\da-f]{6})$/i.exec(value),m=/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(value);return hex?[0,2,4].map(i=>parseInt(hex[1].slice(i,i+2),16)):m?m.slice(1).map(Number):null;};
      const colored=node=>{const values=rgb(color(node));return values&&Math.max(...values)-Math.min(...values)>25;};
      const candidates=paths.filter(node=>visible(node)&&node.getAttribute('clip-path')&&ppfPoints(node)&&colored(node)&&(!identity||color(node)===identity.color));
      const curves=[...new Map(candidates.map(node=>[JSON.stringify(ppfPoints(node)),node])).values()];if(curves.length!==1)return null;
      const node=curves[0],points=ppfPoints(node),[a,b,c,d]=points;
      if(Math.abs(a.y-b.y)>1||Math.abs(c.x-d.x)>1||!(a.x<b.x&&b.x<c.x&&a.y<c.y&&c.y<d.y))return null;
      const axes=paths.filter(visible).map(path=>{
        const m=/^M([\d.+-]+)[,\s]+([\d.+-]+)L([\d.+-]+)[,\s]+([\d.+-]+)$/.exec(path.getAttribute('d')||'');
        return m?{x1:+m[1],y1:+m[2],x2:+m[3],y2:+m[4]}:null;
      }).filter(Boolean);
      const horizontal=axes.filter(axis=>Math.abs(axis.y1-axis.y2)<.1&&Math.abs(axis.y1-d.y)<1&&Math.min(axis.x1,axis.x2)<=a.x+1&&Math.max(axis.x1,axis.x2)>d.x+8);
      const vertical=axes.filter(axis=>Math.abs(axis.x1-axis.x2)<.1&&Math.abs(axis.x1-a.x)<1&&Math.max(axis.y1,axis.y2)>=d.y-1&&Math.min(axis.y1,axis.y2)<a.y-8);
      if(horizontal.length!==1||vertical.length!==1)return null;
      const bounds={left:a.x,bottom:d.y,right:Math.max(horizontal[0].x1,horizontal[0].x2),top:Math.min(vertical[0].y1,vertical[0].y2)};
      const baselines=paths.filter(path=>visible(path)&&path.getAttribute('clip-path')&&!colored(path)).map(ppfPoints).filter(p=>p&&Math.abs(p[0].x-bounds.left)<1&&Math.abs(p[3].y-bounds.bottom)<1);
      const originals=[...new Map(baselines.map(p=>[JSON.stringify(p),p])).values()];if(originals.length!==1)return null;
      const original=originals[0];if(identity&&!samePpfPoints(original,identity.original))return null;
      const labels=[...svg.querySelectorAll('text')].filter(visible).map(label=>({text:clean(label.textContent),center:toolCenter(svg,label)})).filter(label=>label.text);
      if(labels.some(label=>/^[\d.,%+-]+$/.test(label.text))||!labels.some(label=>/^PPF$/i.test(label.text)))return null;
      const xs=labels.filter(label=>label.center.y>bounds.bottom+8&&label.center.x>bounds.left&&label.center.x<bounds.right);
      const ys=labels.filter(label=>label.center.x<bounds.left-8&&label.center.y>bounds.top&&label.center.y<bounds.bottom);
      if(xs.length!==1||ys.length!==1)return null;
      const referenceData={source:'Rendered PPF curve, axes and intercept handles',mode:'ppf-intercepts',label:'PPF',xAxis:xs[0].text,yAxis:ys[0].text,note:'A bowed-out frontier with independently draggable axis intercepts. Axes have no numeric tick values. Choose increase, decrease or unchanged for each axis intercept; do not invent coordinates.'};
      if(identity&&(referenceData.xAxis!==identity.referenceData.xAxis||referenceData.yAxis!==identity.referenceData.yAxis))return null;
      if(!identity)ppfIdentities.set(svg,{original,color:color(node),referenceData});
      return {mode:'ppf-intercepts',svg,node,points,original,bounds,prompt,referenceData:identity?.referenceData||referenceData,series:[{label:'PPF',color:color(node)}],populated:!samePpfPoints(points,original)};
    }catch{return null;}
  }
  function validatePpf(value,chart,{allowPopulated=false}={}){
    const step=Array.isArray(value)&&value.length===1?value[0]:null,choices=['increase','decrease','unchanged'];
    if(chart?.mode!=='ppf-intercepts'||chart.populated&&!allowPopulated)throw Error('The PPF already contains changed work. Review it manually.');
    if(!step||step.label!=='PPF'||!choices.includes(step.x)||!choices.includes(step.y)||Object.keys(step).some(key=>!['label','x','y'].includes(key)))throw Error('Return one PPF plan with x and y intercept changes: increase, decrease or unchanged.');
    if(step.x==='unchanged'&&step.y==='unchanged')throw Error('A no-change PPF answer requires manual review.');
    return [{label:'PPF',x:step.x,y:step.y}];
  }
  function ppfRetained(chart,receipt){
    return !!chart&&receipt?.placed===true&&samePpfPoints(chart.points,receipt.points)&&samePpfPoints(chart.original,receipt.original);
  }
  async function applyPpf(chart,value,guard,status=()=>{}){
    const [plan]=validatePpf(value,chart),doc=chart.svg.ownerDocument,win=doc.defaultView;
    const overlays=['mindtap-assistant-panel','study-assignment-ui'].map(id=>doc.getElementById(id)).filter(Boolean).map(el=>({el,visibility:el.style.visibility}));
    const current=()=>inspectPpf(chart.svg,chart.prompt);
    const equal=(a,b)=>Math.abs(a-b)<1.1;
    const changed=(next,prior,axis,direction)=>direction==='unchanged'?equal(next,prior):direction==='increase'?(axis==='x'?next>prior+2:next<prior-2):(axis==='x'?next<prior-2:next>prior+2);
    const screen=point=>{const p=chart.svg.createSVGPoint();p.x=point.x;p.y=point.y;const matrix=chart.svg.getScreenCTM();if(!matrix)throw Error('The PPF is not visible.');const q=p.matrixTransform(matrix);return {x:q.x,y:q.y};};
    try{
      if(!guard()||!samePpfPoints(current()?.points,chart.points))throw Error('The PPF changed while waiting for AI.');
      for(const {el} of overlays)el.style.visibility='hidden';
      for(const axis of ['x','y']){
        if(plan[axis]==='unchanged')continue;
        if(!guard()||!chart.svg.isConnected)throw Error('Stopped.');
        chart.svg.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
        for(let i=0;i<3;i++)await new Promise(resolve=>win.requestAnimationFrame(resolve));
        const fresh=current();if(!fresh)throw Error('The PPF controls changed.');
        const index=axis==='x'?3:0,other=axis==='x'?0:3,from=fresh.points[index],to={...from},span=axis==='x'?fresh.bounds.right-fresh.bounds.left:fresh.bounds.bottom-fresh.bounds.top;
        const sign=(plan[axis]==='increase'?1:-1)*(axis==='x'?1:-1),boundary=axis==='x'?(sign>0?fresh.bounds.right:fresh.bounds.left):(sign>0?fresh.bounds.bottom:fresh.bounds.top);
        const distance=Math.min(span*.25,Math.abs(boundary-from[axis])*.5);if(distance<4)throw Error('There is insufficient space to move this PPF intercept.');
        to[axis]+=sign*distance;status('Moving the '+(axis==='x'?fresh.referenceData.xAxis:fresh.referenceData.yAxis)+' PPF intercept…');
        await toolGesture(fresh,screen(from),screen(to),guard);
        const after=current();
        if(!after||!changed(after.points[index][axis],from[axis],axis,plan[axis])||!equal(after.points[index][axis==='x'?'y':'x'],from[axis==='x'?'y':'x'])||!equal(after.points[other].x,fresh.points[other].x)||!equal(after.points[other].y,fresh.points[other].y))throw Error('MindTap did not retain the requested PPF pivot. Auto stopped before grading.');
      }
      const placed=current();
      if(!placed||!changed(placed.points[3].x,chart.original[3].x,'x',plan.x)||!changed(placed.points[0].y,chart.original[0].y,'y',plan.y))throw Error('The PPF intercepts do not match the requested changes.');
      const receipt={completed:1,placed:true,points:placed.points.map(p=>({...p})),original:chart.original.map(p=>({...p}))};
      await new Promise(resolve=>setTimeout(resolve,500));
      if(!guard()||!ppfRetained(current(),receipt))throw Error('MindTap reverted the PPF. Auto stopped before grading.');
      return receipt;
    }finally{for(const {el,visibility} of overlays)el.style.visibility=visibility;}
  }
  const curveAnswerIdentities=new WeakMap();
  function inspectShiftAnswer(svg,prompt=''){
    if(!shiftInstruction.test(prompt))return null;
    const identity=curveAnswerIdentities.get(svg);
    const data=readReference(svg,{allowQualitative:true,includeGeometry:true,curveLabels:identity?.curves});
    if(!data||![1,2,3].includes(data.series.length)||data.geometry?.length!==data.series.length)return null;
    const pair=(a,b)=>data.series.some(s=>a.test(s.label))&&data.series.some(s=>b.test(s.label));
    if(!pair(/^Supply$/i,/^Demand$/i)&&!pair(/^(?:AS|aggregate supply)$/i,/^(?:AD|aggregate demand)$/i)&&!(data.series.length===1&&/^(?:AD|aggregate demand)$/i.test(data.series[0].label)))return null;
    const {geometry,...referenceData}=data;
    const series=data.series.map((item,index)=>({label:item.label,color:item.color,node:geometry[index].node,ends:geometry[index].ends})).sort((a,b)=>a.label.localeCompare(b.label));
    const fixed=series.filter(s=>/^LRAS$/i.test(s.label)),movable=series.filter(s=>!fixed.includes(s));
    if(![1,2].includes(movable.length)||movable.some(s=>Math.abs(s.ends[1].x-s.ends[0].x)<1||Math.abs(s.ends[1].y-s.ends[0].y)<1))return null;
    if(fixed.length&&(fixed.length!==1||!pair(/^AS$/i,/^AD$/i)||Math.abs(fixed[0].ends[1].x-fixed[0].ends[0].x)>.01||!data.xAxis||!/(?:restore|return)[\s\S]{0,100}\bnatural level of output\b/i.test(prompt)))return null;
    // Aplia can move curve labels independently and show coloured hover
    // helpers. Bind the two labelled curves once, then verify their actual
    // straight-line geometry by their unique original stroke colours.
    const qualitative={source:referenceData.source,mode:'qualitative',axisLabels:referenceData.axisLabels,series:series.map(s=>({label:s.label,color:s.color,direction:s.ends[1].y<s.ends[0].y?'upward':'downward'})),note:'Qualitative shift answer: no numeric shift distance is specified.'};
    const naturalOutput=fixed.length?data.series.find(s=>s.label===fixed[0].label).points[0].x:null;
    const metadata=fixed.length?{...referenceData,mode:'natural-output',naturalOutput,editableLabels:movable.map(s=>s.label),fixedLabels:['LRAS'],note:'Shift either AD or AS to put their intersection on fixed LRAS at naturalOutput. Return the visible curve label and left/right direction. The adapter computes and verifies the exact alignment; do not move LRAS.'}:qualitative;
    if(!identity)curveAnswerIdentities.set(svg,{curves:series.map(({label,color})=>({label,color})),referenceData:metadata});
    return {mode:'curve-answer',svg,series,editableLabels:movable.map(s=>s.label),naturalTarget:fixed.length?{x:fixed[0].ends[0].x,label:fixed[0].label}:null,scenarios:[1],prompt,referenceData:identity?.referenceData||metadata,populated:Boolean(identity?.placed&&curvesMatch({series},identity.placed))};
  }
  const inspectCurveChart=chart=>chart?.mode==='curve-answer'?inspectShiftAnswer(chart.svg,chart.prompt):inspectCurves(chart.svg,chart.prompt);
  function validateCurveAnswers(value,chart,{allowPopulated=false}={}){
    if(chart.partial&&!allowPopulated)throw Error('Some market graphs already contain completed shifts. Review the remaining graphs manually.');
    if(chart.populated&&!allowPopulated)throw Error('The market graphs already contain a confirmed shift. Review existing work first.');
    if(!Array.isArray(value)||value.length<chart.charts.length||value.length>chart.charts.reduce((n,target)=>n+target.series.length,0))throw Error('Return shifts for each market graph.');
    let previous=0;
    for(const step of value){
      if(!Number.isInteger(step?.scenario)||step.scenario<1||step.scenario>chart.charts.length||step.scenario<previous)throw Error('Market graph shifts must follow their numbered instruction order.');
      previous=step.scenario;
    }
    return chart.charts.flatMap((target,index)=>{
      const steps=value.filter(step=>step.scenario===index+1);
      if(!steps.length)throw Error('Return shifts for each market graph.');
      // Repeated scenario numbers mean two distinct curves in the SAME
      // graph. Keep the flat schema compatible with existing one-curve plans.
      return validateCurvePlan(steps.map(step=>({...step,scenario:1})),target).map(step=>({...step,scenario:index+1}));
    });
  }
  function curveAnswersRetained(chart,receipt){
    return !!chart&&receipt?.completed===chart.charts.length&&receipt.placed?.length===chart.charts.length&&chart.charts.every((target,index)=>curvesMatch(inspectCurveChart(target),receipt.placed[index]));
  }
  async function applyCurveAnswers(chart,value,guard,status=()=>{}){
    const plan=validateCurveAnswers(value,chart),placed=[];
    if(!guard()||!chart.charts.every(target=>curvesMatch(inspectCurveChart(target),target)))throw Error('A market graph changed while waiting for AI. Ask again.');
    for(const [index,target] of chart.charts.entries()){
      if(!guard()||!placed.every((result,i)=>curvesMatch(inspectCurveChart(chart.charts[i]),result)))throw Error('A completed market graph changed. Auto stopped.');
      status('Market graph '+(index+1)+' of '+chart.charts.length+'…');
      const steps=plan.filter(step=>step.scenario===index+1).map(step=>({...step,scenario:1}));
      const result=await applyCurveAnswer(target,steps,guard,status);placed.push(result.placed);
    }
    const receipt={completed:placed.length,placed};
    if(!guard()||!curveAnswersRetained(chart,receipt))throw Error('A market graph placement was not retained. Auto stopped before grading.');
    return receipt;
  }
  function validateCurvePlan(value,chart){
    if(chart.mode==='curve-answer'){
      if(!Array.isArray(value)||!value.length||value.length>(chart.editableLabels?.length||chart.series.length))throw Error('Return one curve shift per changed curve on the answer graph.');
      if(chart.naturalTarget&&value.length!==1)throw Error('Shift either AD or AS to restore natural output; keep LRAS fixed.');
      if(/\b(?:shift(?:ing)?|mov(?:e|ing)|adjust(?:ing)?)\s+both\b/i.test(chart.instruction||'')&&value.length!==chart.series.length)throw Error('This graph instruction requires both curves to shift. Include both visible labels.');
      const used=new Set();
      return value.map(step=>{
        if(!step||step.scenario!==1||!(chart.editableLabels||chart.series.map(s=>s.label)).includes(step.label)||!['left','right'].includes(step.direction)||Object.keys(step).some(key=>!['scenario','label','direction'].includes(key)))throw Error('Curve shifts must match the numbered scenario, visible curve label and left/right direction.');
        if(used.has(step.label))throw Error('Each curve may be shifted only once per graph.');
        used.add(step.label);return {scenario:1,label:step.label,direction:step.direction};
      });
    }
    if(!Array.isArray(value)||value.length!==chart.scenarios.length)throw Error('AI must return one curve shift for each scenario.');
    return chart.scenarios.map((scenario,index)=>{
      const step=value[index];
      if(!step||step.scenario!==scenario||!chart.series.some(s=>s.label===step.label)||!['left','right'].includes(step.direction)||Object.keys(step).some(key=>!['scenario','label','direction'].includes(key)))throw Error('Curve shifts must match each numbered scenario, visible curve label and left/right direction.');
      return {scenario,label:step.label,direction:step.direction};
    });
  }
  const equation=series=>{
    const [a,b]=series.ends,slope=(b.y-a.y)/(b.x-a.x);
    return {slope,at:x=>a.y+slope*(x-a.x)};
  };
  function curvesMatch(chart,baseline,tolerance=1.5){
    if(!chart||chart.series.length!==baseline.series.length)return false;
    return baseline.series.every(original=>{
      const current=chart.series.find(s=>s.label===original.label&&s.color===original.color);if(!current)return false;
      if(Math.abs(original.ends[1].x-original.ends[0].x)<.01)return Math.abs(current.ends[1].x-current.ends[0].x)<.01&&current.ends.every(p=>Math.abs(p.x-original.ends[0].x)<=tolerance)&&Math.abs(Math.min(...current.ends.map(p=>p.y))-Math.min(...original.ends.map(p=>p.y)))<=tolerance&&Math.abs(Math.max(...current.ends.map(p=>p.y))-Math.max(...original.ends.map(p=>p.y)))<=tolerance;
      const a=equation(original),b=equation(current),x=(original.ends[0].x+original.ends[1].x)/2;
      return Math.abs(a.slope-b.slope)<0.002&&Math.abs(a.at(x)-b.at(x))<=tolerance;
    });
  }
  async function moveCurve(chart,label,dx,guard,{qualitative=false}={}){
    const baseline=inspectCurveChart(chart);
    try{return await moveCurveOnce(chart,label,dx,guard,{qualitative});}
    catch(error){
      // Some Aplia widgets constrain the handle horizontally, others
      // vertically. Retry the alternate physical gesture only after a
      // verified no-op; never compound a changed or unreadable placement.
      if(!error.curveUnchanged||!guard()||!curvesMatch(inspectCurveChart(chart),baseline))throw error;
      return moveCurveOnce(chart,label,dx,guard,{qualitative,horizontal:true});
    }
  }
  async function moveCurveOnce(chart,label,dx,guard,{qualitative=false,horizontal=false}={}){
    if(!guard())throw Error('Stopped.');
    chart.svg.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
    const doc=chart.svg.ownerDocument,win=doc.defaultView;
    await new Promise(resolve=>win.requestAnimationFrame(()=>win.requestAnimationFrame(resolve)));
    if(!guard())throw Error('Stopped.');
    const before=inspectCurveChart(chart),series=before?.series.find(s=>s.label===label);
    if(!series)throw Error('The curve controls changed. Auto stopped.');
    const [a,b]=[...series.ends].sort((a,b)=>a.x-b.x);
    const screen=(x,y)=>{const p=chart.svg.createSVGPoint();p.x=x;p.y=y;return p.matrixTransform(chart.svg.getScreenCTM());};
    let from,to,x;const visibilityDeadline=Date.now()+2000;
    const inView=p=>p.x>=0&&p.y>=0&&p.x<win.innerWidth&&p.y<win.innerHeight;
    do{
      if(!guard())throw Error('Stopped.');
      // Move vertically by the change in intercept equivalent to a left/right
      // shift. Aplia's sloped-curve handles can constrain movement to y; a
      // horizontal-only mouse sequence then leaves the curve unchanged.
      // Aplia's text labels are independently draggable. Try several points
      // along the coloured line and require a shape hit, away from the other
      // curve. A fixed position near its label can move only that label.
      from=null;to=null;
      for(const fraction of [0.25,0.65,0.35,0.85,0.15,0.75]){
        const candidateX=a.x+(b.x-a.x)*fraction,candidateY=equation(series).at(candidateX);
        const start=screen(candidateX,candidateY),end=horizontal?screen(candidateX+dx,candidateY):screen(candidateX,candidateY-equation(series).slope*dx);
        if(!inView(start)||!inView(end))continue;
        const hit=doc.elementFromPoint(start.x,start.y);
        if(!chart.svg.contains(hit)||!/^(?:path|line|polyline)$/i.test(hit?.tagName||''))continue;
        if(before.series.some(other=>other.label!==label&&(Math.abs(other.ends[1].x-other.ends[0].x)<.01?Math.abs(other.ends[0].x-candidateX)<15:Math.abs(equation(other).at(candidateX)-candidateY)<15)))continue;
        x=candidateX;from=start;to=end;break;
      }
      if(from&&to)break;
      await new Promise(resolve=>win.requestAnimationFrame(resolve));
    }while(Date.now()<visibilityDeadline);
    if(!from||!to)throw Error('The curve is outside the assignment viewport or its drag target is covered. Scroll it into view and retry.');
    const overlay=doc.getElementById('mindtap-assistant-panel'),prior=overlay?.style.visibility;
    const overlayRect=overlay?.getBoundingClientRect?.();
    const covered=overlayRect&&[from,to].some(p=>p.x>=overlayRect.left&&p.x<=overlayRect.right&&p.y>=overlayRect.top&&p.y<=overlayRect.bottom);
    if(overlay&&covered)overlay.style.visibility='hidden';
    const emit=(type,x,y,buttons)=>{
      const target=doc.elementFromPoint(x,y)||doc,options={bubbles:true,cancelable:true,composed:true,view:win,detail:1,button:0,buttons,clientX:x,clientY:y,screenX:(win.screenX||0)+x,screenY:(win.screenY||0)+y};
      // Browser input sends pointer events followed by compatibility mouse
      // events. Aplia builds use both styles of drag handlers. Supply the
      // legacy primary-button/page coordinates expected by older handlers.
      if(typeof win.PointerEvent==='function')target.dispatchEvent(new win.PointerEvent(type.replace('mouse','pointer'),{...options,pointerId:1,pointerType:'mouse',isPrimary:true}));
      const event=new win.MouseEvent(type,options);
      Object.defineProperties(event,{which:{value:1},pageX:{value:x+(win.scrollX||0)},pageY:{value:y+(win.scrollY||0)}});
      return target.dispatchEvent(event);
    };
    let down=false;
    try{
      emit('mouseover',from.x,from.y,0);emit('mousemove',from.x,from.y,0);
      await new Promise(resolve=>win.requestAnimationFrame(resolve));
      if(!guard())throw Error('Stopped.');
      emit('mousedown',from.x,from.y,1);down=true;
      for(let i=1;i<=24;i++){
        if(!guard())throw Error('Stopped.');
        emit('mousemove',from.x+(to.x-from.x)*i/24,from.y+(to.y-from.y)*i/24,1);
        await new Promise(resolve=>win.requestAnimationFrame(resolve));
      }
      emit('mouseup',to.x,to.y,0);down=false;emit('mouseout',to.x,to.y,0);
      const deadline=Date.now()+1500;let lastChange=null,readable=false;
      do{
        if(!guard())throw Error('Stopped.');
        const after=inspectCurveChart(chart),moved=after?.series.find(s=>s.label===label);
        if(moved){
          readable=true;
          const old=equation(series),now=equation(moved),actual=(old.at(x)-now.at(x))/old.slope;
          lastChange=actual;
          const others={series:before.series.filter(s=>s.label!==label)},remaining=after.series.filter(s=>s.label!==label);
          const correctShift=qualitative?actual*dx>0&&Math.abs(actual)>=5&&Math.abs(actual)<=Math.abs(b.x-a.x):Math.abs(actual-dx)<=Math.max(3,Math.abs(dx)*0.4);
          if(Math.abs(old.slope-now.slope)<0.002&&correctShift&&curvesMatch({series:remaining},others))return after;
        }
        await new Promise(resolve=>win.requestAnimationFrame(resolve));
      }while(Date.now()<deadline);
      const detail=!readable?'The rendered curve could not be read after dragging.':Math.abs(lastChange||0)<1?'The curve stayed at its original position.':'The curve moved '+(lastChange>0?'right':'left')+', but its placement could not be confirmed.';
      const error=Error('MindTap did not retain the '+label+' curve shift. '+detail+' Auto stopped.');
      error.curveUnchanged=readable&&Math.abs(lastChange||0)<1&&curvesMatch(inspectCurveChart(chart),before);
      throw error;
    }finally{
      if(down)emit('mouseup',from.x,from.y,0);
      if(overlay&&covered)overlay.style.visibility=prior;
    }
  }
  async function applyCurvePlan(chart,value,guard,status=()=>{}){
    const plan=validateCurvePlan(value,chart);
    const restore=async()=>{
      let current=inspectCurves(chart.svg,chart.prompt);if(!current)throw Error('The curve graph changed. Auto stopped.');
      for(const original of chart.series){
        const live=current.series.find(s=>s.label===original.label);if(!live)throw Error('The curve labels changed. Auto stopped.');
        const baseline=equation(original),now=equation(live),x=(original.ends[0].x+original.ends[1].x)/2,delta=(now.at(x)-baseline.at(x))/now.slope;
        if(Math.abs(now.at(x)-baseline.at(x))>1.5)current=await moveCurve(current,original.label,delta,guard);
      }
      if(!curvesMatch(current,chart))throw Error('MindTap did not reset the curves between scenarios. Auto stopped.');
    };
    try{
      for(const step of plan){
        if(!guard())throw Error('Stopped.');
        await restore();
        status('Scenario '+step.scenario+' · moving '+step.label+' '+step.direction+'…');
        const original=chart.series.find(s=>s.label===step.label),width=Math.abs(original.ends[1].x-original.ends[0].x),dx=width*0.25*(step.direction==='right'?1:-1);
        await moveCurve(chart,step.label,dx,guard,{qualitative:true});
      }
      status('Resetting the graph after the scenarios…');await restore();
      return {completed:plan.length,restored:true};
    }catch(error){if(guard())await restore().catch(()=>{});throw error;}
  }
  async function applyCurveAnswer(chart,value,guard,status=()=>{}){
    const plan=validateCurvePlan(value,chart);
    if(!guard())throw Error('Stopped.');
    if(!curvesMatch(inspectCurveChart(chart),chart))throw Error('The answer graph changed while waiting for AI. Ask again.');
    let placed=chart;
    for(const step of plan){
      if(!guard())throw Error('Stopped.');
      if(!curvesMatch(inspectCurveChart(chart),placed))throw Error('A completed curve shift changed. Auto stopped before grading.');
      status('Moving '+step.label+' '+step.direction+' on the answer graph…');
      const original=chart.series.find(s=>s.label===step.label),width=Math.abs(original.ends[1].x-original.ends[0].x);
      let dx=width*0.25*(step.direction==='right'?1:-1);
      if(chart.naturalTarget){
        const other=chart.series.find(s=>s.label!==step.label&&s.label!==chart.naturalTarget.label),x=chart.naturalTarget.x;
        dx=(equation(original).at(x)-equation(other).at(x))/equation(original).slope;
        if(!Number.isFinite(dx)||Math.abs(dx)<2||Math.sign(dx)!==(step.direction==='right'?1:-1))throw Error('The selected curve direction does not restore natural output at LRAS. Review the policy answer.');
      }
      // moveCurve verifies EVERY other curve against its current geometry,
      // including a curve shifted earlier in this plan. Never reset here.
      placed=await moveCurve(chart,step.label,dx,guard,{qualitative:!chart.naturalTarget});
      if(chart.naturalTarget){
        const movable=placed.series.filter(s=>s.label!==chart.naturalTarget.label),a=equation(movable[0]),b=equation(movable[1]),intersection=(b.at(0)-a.at(0))/(a.slope-b.slope);
        if(!Number.isFinite(intersection)||Math.abs(intersection-chart.naturalTarget.x)>1.5)throw Error('AD/AS did not align with LRAS at natural output. Auto stopped before grading.');
      }
    }
    // This is a graded answer, not an ungraded scenario demonstration.
    // Leave the new geometry in place and require it to survive a redraw.
    await new Promise(resolve=>setTimeout(resolve,500));
    if(!guard())throw Error('Stopped.');
    if(!curvesMatch(inspectCurveChart(chart),placed))throw Error('MindTap reverted the answer curve. Auto stopped before grading.');
    curveAnswerIdentities.get(chart.svg).placed={series:placed.series.map(({label,color,ends})=>({label,color,ends}))};
    return {completed:plan.length,placed};
  }
  const toolColors=new WeakMap();
  const toolBackgrounds=new WeakMap();
  const toolNumber=value=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(clean(value))?Number(value):null;
  function toolPath(node){
    const d=node.getAttribute('d')||'',n='[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?';
    if(!new RegExp('^M'+n+'[, ]'+n+'(?:L'+n+'[, ]'+n+')+$','i').test(d.replace(/\s+/g,' ').trim()))return null;
    return [...d.matchAll(new RegExp('[ML]('+n+')[, ]('+n+')','ig'))].map(match=>({x:Number(match[1]),y:Number(match[2])}));
  }
  function toolCenter(svg,node){
    const box=node.getBBox(),p=svg.createSVGPoint();p.x=box.x+box.width/2;p.y=box.y+box.height/2;
    const point=p.matrixTransform(svg.getScreenCTM().inverse().multiply(node.getScreenCTM()));return {x:point.x,y:point.y};
  }
  function toolVisible(node){
    const style=node.ownerDocument.defaultView.getComputedStyle(node);
    return style.display!=='none'&&style.visibility!=='hidden'&&Number(style.opacity||1)>0.01;
  }
  function paletteKind(marker,prompt){
    // A square/diamond swatch can be either a whole line or a connected
    // point series. The question's tool instructions distinguish them;
    // marker shape alone does not (Supply commonly uses orange squares).
    const tag=marker.tagName.toLowerCase(),vertices=tag==='path'?(marker.getAttribute('d')||'').match(/[ML]/g)?.length:0,symbol=tag==='circle'?'circle':tag==='rect'?'square':tag==='path'?(vertices===3?'triangle':'diamond'):null;
    if(!symbol)return null;
    const kinds=new Set();
    for(const match of prompt.matchAll(/\b(connected\s+points|points|line|point)\s*\(([^)]*)\)/gi)){
      if(new RegExp('\\b'+symbol+'\\b','i').test(match[2]))kinds.add(/points$/i.test(match[1])?'connected-points':match[1].toLowerCase());
    }
    if(kinds.size>1)return null;
    return kinds.size?[...kinds][0]:tag==='circle'?'connected-points':'line';
  }
  function inspectTools(svg,prompt=''){
    try{
      if(svg?.namespaceURI!=='http://www.w3.org/2000/svg'||!/(?:plot|graph)/i.test(prompt)||!/(?:connected points|points?\s*\([^)]*(?:symbol|point)|line\s*\([^)]*(?:square|diamond|triangle)\s+(?:symbol|point))/i.test(prompt))return null;
      const texts=alignTickLabels(svg,[...svg.querySelectorAll('text')].map(node=>({text:clean(node.textContent),x:number(node.getAttribute('x')),y:number(node.getAttribute('y'))})).filter(t=>t.text&&t.x!==null&&t.y!==null));
      const numeric=texts.map(t=>({...t,value:toolNumber(t.text)})).filter(t=>t.value!==null);
      function groups(axis,other){
        const groups=[];for(const t of numeric){let group=groups.find(g=>Math.abs(g[0][other]-t[other])<0.5);if(!group)groups.push(group=[]);group.push(t);}
        return groups.map(g=>g.sort((a,b)=>a[axis]-b[axis])).filter(g=>{
          if(g.length<3||new Set(g.map(t=>t.value)).size!==g.length)return false;
          const first=g[0],last=g.at(-1),slope=(last.value-first.value)/(last[axis]-first[axis]);
          return slope&&g.every(t=>Math.abs((t.value-first.value)/slope+first[axis]-t[axis])<0.1);
        });
      }
      const axes=[];for(const x of groups('x','y'))for(const y of groups('y','x'))if(x.at(-1).value>x[0].value&&y.at(-1).value<y[0].value&&y[0].x<x[0].x&&x[0].x-y[0].x<80&&x[0].y>y.at(-1).y&&x[0].y-y.at(-1).y<60)axes.push({x,y});
      if(axes.length!==1)return null;
      const {x,y}=axes[0],plot={left:x[0].x,right:x.at(-1).x,top:y[0].y,bottom:y.at(-1).y};
      const shapes=[...svg.querySelectorAll('rect,path,circle')].filter(node=>!node.closest('defs')&&toolVisible(node)),series=[],cached=toolColors.get(svg)||new Map();
      for(const sample of shapes.filter(n=>n.tagName.toLowerCase()==='path')){
        const points=toolPath(sample);if(points?.length!==2||Math.abs(points[0].y-points[1].y)>0.1||Math.min(...points.map(p=>p.x))<plot.right+15||Math.abs(points[0].x-points[1].x)<15||Math.abs(points[0].x-points[1].x)>80)continue;
        const center={x:(points[0].x+points[1].x)/2,y:points[0].y};
        const parts=texts.filter(t=>t.x>plot.right+15&&t.y>center.y+25&&t.y<center.y+55).sort((a,b)=>a.x-b.x);
        if(!parts.length||parts.length>2)return null;
        const label=parts.map(p=>p.text).join(parts.length===2&&/^\d+$/.test(parts[1].text)?'':' ');
        const markers=shapes.filter(n=>{
          if(n===sample||Number(n.getAttribute('fill-opacity')||1)===0)return false;
          const box=n.getBBox();if(box.width<4||box.width>18||box.height<4||box.height>18)return false;
          const p=toolCenter(svg,n);return Math.hypot(p.x-center.x,p.y-center.y)<2;
        });
        if(markers.length!==1)return null;
        // A plus tool can have a tiny decorative line swatch as well. Its
        // native filled marker is a point, never a two-endpoint line.
        const marker=markers[0],kind=/\bpoint\s*\([^)]*plus\s+symbol/i.test(prompt)&&marker.tagName.toLowerCase()==='path'&&(marker.getAttribute('d')||'').match(/[ML]/g)?.length>=8&&marker.getAttribute('fill')!=='#ffffff'?'point':paletteKind(marker,prompt);
        if(!kind)return null;
        const color=cached.get(label)||sample.getAttribute('stroke');if(!color||color==='none')return null;
        cached.set(label,color);series.push({label,color,kind,marker,sample});
      }
      // Standalone point tools have the same native drag targets but no line
      // swatch. Read every palette slot so mixed plots cannot omit markers.
      // Aplia can add duplicate transparent targets while a tool is hovered.
      const slots=[];
      for(const slot of shapes.filter(n=>n.tagName.toLowerCase()==='rect'&&Number(n.getAttribute('fill-opacity')||1)===0)){
        const box=slot.getBBox();if(box.x<plot.right+15||box.width!==40||box.height!==30)continue;
        const center={x:box.x+box.width/2,y:box.y+box.height/2};
        if(slots.some(p=>Math.hypot(p.x-center.x,p.y-center.y)<2))continue;slots.push(center);
        if(series.some(s=>Math.hypot(toolCenter(svg,s.marker).x-center.x,toolCenter(svg,s.marker).y-center.y)<2))continue;
        const markers=shapes.filter(n=>{
          if(Number(n.getAttribute('fill-opacity')||1)<=0.01||n.getAttribute('fill')==='none')return false;
          const b=n.getBBox();return b.width>=4&&b.width<=18&&b.height>=4&&b.height<=18&&Math.hypot(toolCenter(svg,n).x-center.x,toolCenter(svg,n).y-center.y)<2;
        });
        const parts=texts.filter(t=>t.x>plot.right+15&&t.y>center.y+25&&t.y<center.y+55);
        if(markers.length!==1||parts.length!==1)return null;
        const marker=markers[0],label=parts[0].text,color=cached.get(label)||marker.getAttribute('fill');
        if(!['path','rect','circle'].includes(marker.tagName.toLowerCase())||!color||color==='none')return null;
        cached.set(label,color);series.push({label,color,kind:'point',marker});
      }
      if(!series.length||series.length>6||new Set(series.map(s=>s.label)).size!==series.length||new Set(series.map(s=>s.color)).size!==series.length)return null;
      toolColors.set(svg,cached);
      const chart={mode:'cartesian-tools',svg,prompt,plot,xTicks:x.map(t=>({value:t.value,pos:t.x})),yTicks:y.map(t=>({value:t.value,pos:t.y})),series,yAxisLabel:texts.find(t=>t.x<plot.left&&toolNumber(t.text)===null)?.text||'',unitSuffix:''};
      const priorBackground=toolBackgrounds.get(svg),background=readReference(svg,{allowQualitative:true,includeGeometry:true,excludePalette:true,curveLabels:priorBackground?.data.series.map(({label,color})=>({label,color}))});
      if(priorBackground&&!background)return null;
      if(background){
        const {geometry,...data}=background,lines={series:geometry.map((item,index)=>({label:data.series[index].label,color:item.color,ends:item.ends}))};
        if(priorBackground&&!curvesMatch(lines,priorBackground.lines))return null;
        if(!priorBackground)toolBackgrounds.set(svg,{data,lines});chart.referenceData=priorBackground?.data||data;chart.backgroundNodes=new Set(geometry.map(item=>item.node));
      }
      const marks=readTools(chart),inside=p=>p.x>=plot.left-1&&p.x<=plot.right+1&&p.y>=plot.top-1&&p.y<=plot.bottom+1;
      const colored=color=>{const m=/^#([0-9a-f]{6})$/i.exec(color||'');if(!m)return false;const rgb=[0,2,4].map(i=>parseInt(m[1].slice(i,i+2),16));return Math.max(...rgb)-Math.min(...rgb)>18;};
      // A used palette can turn gray. Existing colored work still counts as
      // populated even when this SVG has no cached palette identity yet.
      chart.populated=marks.some(item=>item.points.length>0)||shapes.some(node=>{
        const points=node.tagName.toLowerCase()==='path'?toolPath(node):null;
        const closed=(node.getAttribute('d')||'').endsWith('Z'),starXs=closed?[...(node.getAttribute('d')||'').matchAll(/[ML]([\d.+-]+)[,\s]/g)].map(m=>Number(m[1])):[],referenceStar=Boolean(chart.referenceData&&node.getAttribute('fill')==='#999999'&&new Set(starXs).size>=6);
        const box=node.getBBox(),filledMark=!referenceStar&&box.width>=4&&box.width<=18&&box.height>=4&&box.height<=18&&node.getAttribute('fill')&&node.getAttribute('fill')!=='none'&&Number(node.getAttribute('fill-opacity')||1)>0.01&&series.some(s=>s.kind==='point'&&s.marker.tagName===node.tagName)&&inside(toolCenter(svg,node));
        return filledMark||!chart.backgroundNodes?.has(node)&&points?.length>=2&&colored(node.getAttribute('stroke'))&&Math.hypot(points[0].x-points.at(-1).x,points[0].y-points.at(-1).y)>1&&points.some(inside)||node.tagName.toLowerCase()==='circle'&&colored(node.getAttribute('fill'))&&inside(toolCenter(svg,node));
      });
      return chart;
    }catch{return null;}
  }
  function readTools(chart){
    const {svg,plot}=chart,inside=p=>p.x>=plot.left-1&&p.x<=plot.right+1&&p.y>=plot.top-1&&p.y<=plot.bottom+1;
    const raw=[...svg.querySelectorAll('rect,path,circle')].filter(n=>!n.closest('defs')),shapes=raw.filter(toolVisible);
    const small=shapes.filter(n=>{const b=n.getBBox();return b.width>=4&&b.width<=18&&b.height>=4&&b.height<=18&&Number(n.getAttribute('fill-opacity')||1)>0.01&&inside(toolCenter(svg,n));});
    return chart.series.map(series=>{
      const paths=shapes.filter(n=>n.tagName.toLowerCase()==='path'&&n.getAttribute('stroke')===series.color).map(n=>toolPath(n)).filter(points=>points?.length>=2&&Math.hypot(points[0].x-points.at(-1).x,points[0].y-points.at(-1).y)>1&&points.some(inside));
      if(series.kind==='connected-points')return {...series,points:small.filter(n=>n.tagName.toLowerCase()===series.marker.tagName.toLowerCase()&&n.getAttribute('fill')===series.color).map(node=>({node,...toolCenter(svg,node)}))};
      if(series.kind==='point')return {...series,points:small.filter(n=>n.tagName.toLowerCase()===series.marker.tagName.toLowerCase()&&n.getAttribute('fill')===series.color).map(node=>({node,...toolCenter(svg,node)}))};
      const onLine=p=>paths.some(points=>{const a=points[0],b=points.at(-1);return Math.abs((p.x-a.x)*(b.y-a.y)-(p.y-a.y)*(b.x-a.x))/Math.hypot(b.x-a.x,b.y-a.y)<1.5;});
      return {...series,points:raw.filter(n=>{const b=n.getBBox();return b.width>=4&&b.width<=18&&b.height>=4&&b.height<=18&&n.getAttribute('fill')==='#ffffff'&&['rect','path'].includes(n.tagName.toLowerCase())&&inside(toolCenter(svg,n))&&onLine(toolCenter(svg,n));}).map(node=>({node,...toolCenter(svg,node)}))};
    });
  }
  function validateTools(value,chart,{allowPopulated=false}={}){
    if(!chart||chart.populated&&!allowPopulated)throw Error('The graph already contains plotted work. Review it before continuing.');
    if(!Array.isArray(value)||value.length!==chart.series.length||new Set(value.map(v=>v?.label)).size!==value.length)throw Error('Return exactly one graph entry for every visible tool label.');
    return chart.series.map(series=>{
      const entry=value.find(v=>v?.label===series.label),points=entry?.points;
      if(!Array.isArray(points)||(series.kind==='point'?points.length!==1:series.kind==='line'?points.length!==2:points.length<2||points.length>12))throw Error('Lines need two endpoints; point tools need exactly one point; connected points need an ordered set of 2–12 points.');
      const result=points.map(p=>{
        if(typeof p?.x!=='number'||typeof p?.y!=='number'||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<Math.min(...chart.xTicks.map(t=>t.value))||p.x>Math.max(...chart.xTicks.map(t=>t.value))||p.y<Math.min(...chart.yTicks.map(t=>t.value))||p.y>Math.max(...chart.yTicks.map(t=>t.value)))throw Error('Graph coordinates must be numbers within the labelled axes.');
        return {x:p.x,y:p.y};
      });
      if(new Set(result.map(p=>p.x+':'+p.y)).size!==result.length)throw Error('Graph endpoints and connected points must be distinct.');
      return {label:series.label,color:series.color,kind:series.kind,points:result};
    });
  }
  function toolRetained(chart,plan){
    if(!chart)return false;
    const actual=readTools(chart);
    return plan.every(entry=>{
      const item=actual.find(s=>s.label===entry.label);if(!item||item.points.length!==entry.points.length)return false;
      const targets=entry.points.map(p=>coordinate(chart,p));
      const matches=(point,target)=>{const p=chart.svg.createSVGPoint();p.x=point.x;p.y=point.y;const s=p.matrixTransform(chart.svg.getScreenCTM());return Math.hypot(s.x-target.x,s.y-target.y)<3;};
      // Line endpoint order is immaterial. Connected-point order controls shape.
      return item.kind==='line'?targets.every(target=>item.points.some(p=>matches(p,target))):targets.every((target,i)=>matches(item.points[i],target));
    });
  }
  async function toolGesture(chart,from,to,guard){
    const doc=chart.svg.ownerDocument,win=doc.defaultView;
    const transform=(at,matrix)=>{const p=chart.svg.createSVGPoint();p.x=at.x;p.y=at.y;const q=p.matrixTransform(matrix);return {x:q.x,y:q.y};};
    const matrix=chart.svg.getScreenCTM();if(!matrix)throw Error('The graph is not visible.');
    const start=transform(from,matrix.inverse()),end=transform(to,matrix.inverse());
    const screen=p=>{const current=chart.svg.getScreenCTM();if(!current)throw Error('The graph is not visible.');return transform(p,current);};
    const targetAt=p=>{
      const target=doc.elementFromPoint(p.x,p.y);if(!target||!chart.svg.contains(target)){
        const r=chart.svg.getBoundingClientRect?.();
        console.warn('Study Assistant graph drag blocked',JSON.stringify({point:p,viewport:{width:win.innerWidth,height:win.innerHeight},graph:r&&{left:r.left,top:r.top,width:r.width,height:r.height},scrollTop:doc.scrollingElement?.scrollTop,hit:target?.tagName}));
        throw Error('The graph control is covered or outside the viewport.');
      }
      return target;
    };
    const emit=(target,type,p,buttons)=>{
      const event=new win.MouseEvent(type,{bubbles:true,cancelable:true,view:win,button:0,buttons,clientX:p.x,clientY:p.y});Object.defineProperty(event,'which',{value:1});target.dispatchEvent(event);
    };
    if(!guard())throw Error('Stopped.');
    // Check both endpoints before picking up a marker. A clipped destination
    // must not leave another half-dragged point on the graph.
    const initial=screen(start),target=targetAt(initial);targetAt(screen(end));let last=initial;
    try{
      emit(target,'mousedown',initial,1);
      for(let i=1;i<=32;i++){
        if(!guard())throw Error('Stopped.');
        // Native focus/scrolling can move an embedded SVG after mousedown.
        // Keep the path in graph space and remeasure its screen coordinates.
        last=screen({x:start.x+(end.x-start.x)*i/32,y:start.y+(end.y-start.y)*i/32});
        emit(targetAt(last),'mousemove',last,1);await new Promise(r=>win.requestAnimationFrame(r));
      }
    }finally{
      // Mouseup must reach Raphael's document handler even if an overlay or
      // viewport clipping caused the drag to fail. Hit testing again can fail
      // for the same reason and leave the native drag active.
      emit(target.isConnected===false?doc:target,'mouseup',last,0);
    }
    await new Promise(r=>win.requestAnimationFrame(()=>win.requestAnimationFrame(r)));if(!guard())throw Error('Stopped.');
  }
  async function applyTools(chart,value,guard,status=()=>{}){
    const plan=validateTools(value,chart),doc=chart.svg.ownerDocument;
    const overlays=['mindtap-assistant-panel','study-assignment-ui'].map(id=>doc.getElementById(id)).filter(Boolean).map(el=>({el,visibility:el.style.visibility}));
    for(const {el} of overlays)el.style.visibility='hidden';
    try{
      for(const entry of plan){
        if(!guard()||!chart.svg.isConnected)throw Error('The graph changed or Auto stopped.');
        const fresh=inspectTools(chart.svg,chart.prompt),series=fresh?.series.find(s=>s.label===entry.label);
        if(!series||series.kind!==entry.kind||series.color!==entry.color)throw Error('The graph tool changed.');
        await makeVisible(fresh,series,guard);status('Plotting '+entry.label+'…');
        const center=node=>{const r=node.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};};
        if(entry.kind==='connected-points'||entry.kind==='point'){
          for(const point of entry.points){const current=inspectTools(chart.svg,chart.prompt),handle=current?.series.find(s=>s.label===entry.label);if(!handle)throw Error('The connected-point tool changed.');await toolGesture(current,center(handle.marker),coordinate(current,point),guard);}
        }else{
          const middle={x:(entry.points[0].x+entry.points[1].x)/2,y:(entry.points[0].y+entry.points[1].y)/2};
          await toolGesture(fresh,center(series.marker),coordinate(fresh,middle),guard);
          let line=readTools(fresh).find(s=>s.label===entry.label);if(line?.points.length!==2)throw Error('MindTap did not create the line’s two endpoint handles.');
          const handles=[...line.points];
          for(let i=0;i<2;i++){
            // The first endpoint may be redrawn when the second is moved.
            line=readTools(fresh).find(s=>s.label===entry.label);const from=line?.points.find(p=>p.node===handles[i].node)||line?.points.find(p=>Math.hypot(p.x-handles[i].x,p.y-handles[i].y)<2);
            if(!from)throw Error('The line endpoint changed before it could be moved.');
            await toolGesture(fresh,center(from.node),coordinate(fresh,entry.points[i]),guard);
          }
        }
        if(!toolRetained(fresh,[entry]))throw Error('MindTap did not retain the '+entry.label+' coordinates. Review the graph.');
      }
      await new Promise(r=>setTimeout(r,350));if(!guard()||!toolRetained(chart,plan))throw Error('The graph placement changed before verification.');
      return {completed:plan.length};
    }finally{for(const {el,visibility} of overlays)el.style.visibility=visibility;}
  }
  function hasEditablePalette(svg){
    if(svg?.tagName?.toLowerCase()!=='svg')return false;
    const texts=[...svg.querySelectorAll('text')].filter(StudyMedia.drawn).map(node=>({text:clean(node.textContent),x:Number(node.getAttribute('x')),y:Number(node.getAttribute('y'))}));
    return [...svg.querySelectorAll('rect,path,circle')].filter(StudyMedia.drawn).some(node=>{
      const box=node.getBBox();
      if(node.tagName.toLowerCase()==='rect'&&Number(node.getAttribute('fill-opacity')||1)===0&&box.width===40&&box.height===30&&texts.some(t=>t.x>box.x-40&&t.x<box.x+80&&t.y>box.y+30&&t.y<box.y+70))return true;
      const points=node.tagName.toLowerCase()==='path'?toolPath(node):null;
      if(points?.length!==2||Math.abs(points[0].y-points[1].y)>.1||Math.abs(points[0].x-points[1].x)<15||Math.abs(points[0].x-points[1].x)>80)return false;
      const center={x:(points[0].x+points[1].x)/2,y:points[0].y};
      return center.x>Number(svg.getAttribute('width'))*.65&&texts.some(t=>t.text&&Math.abs(t.x-center.x)<85&&t.y>center.y+25&&t.y<center.y+55);
    });
  }
  function inspectMixed(root,graphics,prompt=''){
    const targets=graphics.filter(svg=>hasEditablePalette(svg));
    if(targets.length<2)return null;
    const charts=targets.map(svg=>inspectShiftAnswer(svg,prompt)||inspectTools(svg,prompt));
    // Existing separately instructed curve graphs keep their own adapter.
    if(charts.every(chart=>chart?.mode==='curve-answer'))return null;
    if(charts.some(chart=>!chart))return {unsupported:true,reason:'One of this question’s editable graphs is unsupported. No graph or choice answer was entered.'};
    const extra=graphics.filter(graphic=>!targets.includes(graphic)).map(graphic=>readReference(graphic,{allowQualitative:true})||readTimeSeries(graphic,prompt)||readDescription(graphic,{allowQualitative:true}));
    if(extra.some(reference=>!reference))return {unsupported:true,reason:'Another graphic in this question could not be represented. Review the complete question manually.'};
    const referenceData=[...charts.map((chart,index)=>({graph:index+1,type:chart.mode,...(chart.mode==='cartesian-tools'?{tools:chart.series.map(({label,kind})=>({label,kind})),xAxis:chart.xTicks.map(t=>t.value),yAxis:chart.yTicks.map(t=>t.value),background:chart.referenceData||null}:{chart:chart.referenceData})})),...extra.map(reference=>({reference}))];
    return {mode:'graph-set',svg:charts[0].svg,charts,prompt,series:charts.flatMap(chart=>chart.series),referenceData,populated:charts.every(chart=>chart.populated),partial:charts.some(chart=>chart.populated)&&!charts.every(chart=>chart.populated)};
  }
  const freshMixedChart=chart=>chart.mode==='cartesian-tools'?inspectTools(chart.svg,chart.prompt):inspectCurveChart(chart);
  function validateMixed(value,chart,{allowPopulated=false}={}){
    if((chart.populated||chart.partial)&&!allowPopulated)throw Error('Some graphs already contain work. Review existing graphs before continuing.');
    if(!Array.isArray(value)||value.length!==chart.charts.length)throw Error('Return one complete answer for every graph in this question.');
    return chart.charts.map((target,index)=>{
      const entry=value[index];
      if(!entry||entry.graph!==index+1||Object.keys(entry).some(key=>!['graph','answer'].includes(key)))throw Error('Graph answers must match their numbered graph and contain only graph and answer.');
      return {graph:index+1,answer:validate(entry.answer,target,{allowPopulated})};
    });
  }
  function mixedRetained(chart,receipt){
    return !!chart&&receipt?.completed===chart.charts.length&&receipt.results?.length===chart.charts.length&&chart.charts.every((target,index)=>{
      const fresh=freshMixedChart(target),result=receipt.results[index];
      return target.mode==='cartesian-tools'?toolRetained(fresh,result.plan):curvesMatch(fresh,result.placed);
    });
  }
  async function applyMixed(chart,value,guard,status=()=>{}){
    const plan=validateMixed(value,chart),results=[];
    for(const [index,target] of chart.charts.entries()){
      if(!guard())throw Error('Stopped.');
      for(let previous=0;previous<results.length;previous++){
        const old=chart.charts[previous],fresh=freshMixedChart(old),result=results[previous];
        if(!(old.mode==='cartesian-tools'?toolRetained(fresh,result.plan):curvesMatch(fresh,result.placed)))throw Error('An earlier graph changed. Auto stopped before grading.');
      }
      const fresh=freshMixedChart(target);
      if(!fresh||target.mode==='cartesian-tools'&&fresh.populated||target.mode==='curve-answer'&&!curvesMatch(fresh,target))throw Error('A graph changed while waiting for AI. Review existing work.');
      status('Graph '+(index+1)+' of '+chart.charts.length+'…');
      const raw=plan[index].answer;
      if(target.mode==='cartesian-tools'){await applyTools(fresh,raw,guard,status);results.push({plan:raw});}
      else results.push(await applyCurveAnswer(fresh,raw,guard,status));
    }
    const receipt={completed:results.length,results};
    if(!guard()||!mixedRetained(chart,receipt))throw Error('Not every graph placement was retained. Auto stopped before grading.');
    return receipt;
  }
  function inspect(svg,prompt=''){
    // Do not depend on the chart library's optional <desc> text: some Aplia
    // builds expose the same interactive SVG without that metadata (or use
    // the unaccented spelling). Axis/legend structure below is the signal.
    if(!svg||svg.namespaceURI!=='http://www.w3.org/2000/svg')return null;
    const texts=[...svg.querySelectorAll('text')].map(node=>({text:clean(node.textContent),x:number(node.getAttribute('x')),y:number(node.getAttribute('y'))})).filter(item=>item.text&&item.x!==null&&item.y!==null);
    const xTicks=texts.filter(item=>/^\d{4}$/.test(item.text)&&item.y>0).map(item=>({value:Number(item.text),pos:item.x})).sort((a,b)=>a.value-b.value);
    const yTicks=texts.filter(item=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(item.text)&&item.x>0&&item.x<80&&Math.abs(Number(item.text))<1000).map(item=>({value:Number(item.text),pos:item.y})).sort((a,b)=>a.pos-b.pos);
    if(xTicks.length<2||yTicks.length<2||new Set(xTicks.map(t=>t.value)).size!==xTicks.length||new Set(yTicks.map(t=>t.pos)).size!==yTicks.length)return null;
    const range=String(prompt).match(/(?:years?\s+)?(\d{4})\s*(?:to|through|[-–])\s*(\d{4})/i);
    if(!range)return null;
    const first=Number(range[1]),last=Number(range[2]),step=first<=last?1:-1,years=[];
    if(Math.abs(last-first)>40)return null;
    for(let year=first;step>0?year<=last:year>=last;year+=step)years.push(year);
    if(years.length<2||years.some(year=>!xTicks.some(tick=>tick.value===year)))return null;
    const plot={left:Math.min(...xTicks.map(t=>t.pos)),right:Math.max(...xTicks.map(t=>t.pos)),top:Math.min(...yTicks.map(t=>t.pos)),bottom:Math.max(...yTicks.map(t=>t.pos))};
    const yAxisLabel=texts.filter(item=>item.x<plot.left&&!/^YEAR$/i.test(item.text)&&!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(item.text)).sort((a,b)=>Math.abs(plot.left-a.x)-Math.abs(plot.left-b.x))[0]?.text||'';
    const unitSuffix=/\bpercent(?:age)?\b|%/i.test(yAxisLabel)?'%':'';
    const shapes=[...svg.querySelectorAll('rect,path,circle')].map(node=>{
      const fill=(node.getAttribute('fill')||'').toLowerCase(),opacity=Number(node.getAttribute('opacity')||node.getAttribute('fill-opacity')||1);
      let x=null,y=null;
      if(node.tagName.toLowerCase()==='rect'){x=number(node.getAttribute('x'));y=number(node.getAttribute('y'));if(x!==null)x+=Number(node.getAttribute('width')||0)/2;if(y!==null)y+=Number(node.getAttribute('height')||0)/2;}
      else if(node.tagName.toLowerCase()==='path'){const match=node.getAttribute('d')?.match(/[Mm]\s*(-?\d+(?:\.\d+)?)(?:\s*,\s*|\s+)(-?\d+(?:\.\d+)?)/);if(match){x=Number(match[1]);y=Number(match[2]);}}
      return {node,fill,opacity,x,y};
    });
    const legend=texts.filter(item=>item.x>plot.right+15&&!/^YEAR$/i.test(item.text));
    const series=legend.map(label=>{
      const marker=shapes.filter(shape=>shape.x!==null&&shape.y!==null&&shape.x>plot.right&&shape.fill&&shape.fill!=='none'&&shape.opacity>0.01).sort((a,b)=>Math.abs(a.x-label.x)+Math.abs(a.y-(label.y-36))-(Math.abs(b.x-label.x)+Math.abs(b.y-(label.y-36))))[0];
      return marker?{label:label.text,color:marker.fill,marker:marker.node}:null;
    }).filter(Boolean);
    if(series.length<2)return null;
    // Aplia/Raphael can gray a legend handle after its series has been used.
    // Detect populated work from chromatic marks inside the plot: the player
    // also draws a white/gray plot background there, which is not an answer.
    const chromatic=fill=>{
      if(!fill||fill==='none'||fill==='transparent')return false;
      const hex=fill.match(/^#([\da-f]{3}|[\da-f]{6})$/i);
      if(hex){const rgb=hex[1].length===3?[...hex[1]].map(value=>parseInt(value+value,16)):[0,2,4].map(index=>parseInt(hex[1].slice(index,index+2),16));return Math.max(...rgb)-Math.min(...rgb)>18;}
      const rgb=fill.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
      if(rgb){const values=rgb.slice(1).map(Number);return Math.max(...values)-Math.min(...values)>18;}
      return !/^(?:black|white|gray|grey|silver|darkgray|darkgrey|lightgray|lightgrey)$/i.test(fill);
    };
    const populated=shapes.some(shape=>shape.x>plot.left&&shape.x<plot.right&&shape.y>plot.top&&shape.y<plot.bottom&&chromatic(shape.fill)&&shape.opacity>0.01);
    return {svg,xTicks,yTicks,years,plot,series,populated,yAxisLabel,unitSuffix};
  }
  function validate(value,chart,{allowPopulated=false}={}){
    if(chart?.mode==='graph-set')return validateMixed(value,chart,{allowPopulated});
    if(chart?.mode==='curve-answers')return validateCurveAnswers(value,chart,{allowPopulated});
    if(chart?.mode==='ppf-intercepts')return validatePpf(value,chart,{allowPopulated});
    if(chart?.mode==='cartesian-tools')return validateTools(value,chart,{allowPopulated});
    if(chart?.mode==='curve-shifts'||chart?.mode==='curve-answer')return validateCurvePlan(value,chart);
    if(!chart||chart.populated&&!allowPopulated)throw Error('This graph is unsupported or already contains plotted work. Review it manually.');
    if(!Array.isArray(value)||value.length!==chart.series.length)throw Error('AI must return one complete point series for each graph legend entry.');
    const labels=chart.series.map(s=>s.label),used=new Set();
    return chart.series.map(series=>{
      const entry=value.find(item=>item&&item.label===series.label);
      if(!entry||used.has(entry.label)||!Array.isArray(entry.points)||entry.points.length!==chart.years.length)throw Error('Graph series do not match the visible legend or required years.');
      used.add(entry.label);
      const points=chart.years.map((year,index)=>{
        const point=entry.points[index],x=number(point?.x),y=number(point?.y);
        if(x!==year||y===null||y<Math.min(...chart.yTicks.map(t=>t.value))||y>Math.max(...chart.yTicks.map(t=>t.value)))throw Error('Graph points must use each requested year and stay within the plotted y-axis.');
        return {x,y};
      });
      return {label:series.label,color:series.color,yAxisLabel:chart.yAxisLabel||'',unitSuffix:chart.unitSuffix||'',points};
    });
  }
  function coordinate(chart,point){
    const interpolate=(ticks,value,pos)=>{
      const ordered=[...ticks].sort((a,b)=>a.value-b.value),lo=ordered.filter(t=>t.value<=value).at(-1),hi=ordered.find(t=>t.value>=value);
      if(!lo||!hi)throw Error('Graph point is outside its axis.');
      if(lo.value===hi.value)return lo[pos];
      return lo[pos]+(value-lo.value)*(hi[pos]-lo[pos])/(hi.value-lo.value);
    };
    const p=chart.svg.createSVGPoint();p.x=interpolate(chart.xTicks,point.x,'pos');p.y=interpolate(chart.yTicks,point.y,'pos');
    const screen=p.matrixTransform(chart.svg.getScreenCTM());return {x:screen.x,y:screen.y};
  }
  function valueAtPosition(ticks,position){
    const ordered=[...ticks].sort((a,b)=>a.pos-b.pos);
    if(!ordered.length||position<ordered[0].pos||position>ordered.at(-1).pos)return null;
    const lo=ordered.filter(tick=>tick.pos<=position).at(-1),hi=ordered.find(tick=>tick.pos>=position);
    if(!lo||!hi)return null;
    if(lo.pos===hi.pos)return lo.value;
    return lo.value+(position-lo.pos)*(hi.value-lo.value)/(hi.pos-lo.pos);
  }
  function yearAtPosition(ticks,position,tolerance=0.02){
    const value=valueAtPosition(ticks,position);
    if(value===null)return null;
    const year=Math.round(value);
    return Math.abs(value-year)<=tolerance?year:null;
  }
  async function makeVisible(chart,series,guard){
    if(!guard())throw Error('Stopped.');
    // Aplia embeds the graph in a scrolling iframe. Its draggable legend
    // symbols can sit above that iframe's viewport even while the plot is
    // visible. Raphaël ignores drags whose starting point is outside the
    // viewport, so center the SVG before measuring either endpoint.
    chart.svg.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
    const win=chart.svg.ownerDocument.defaultView;
    if(chart.mode==='cartesian-tools'){
      // Raphael's off-plot placeholder geometry can make SVG.scrollIntoView
      // leave the actual SVG viewport below the frame. Center the measured
      // viewport explicitly in the assignment document, before any pickup.
      const bounds=chart.svg.getBoundingClientRect();
      if(typeof win.scrollBy==='function')win.scrollBy({
        top:Number.isFinite(bounds.height)&&bounds.height<win.innerHeight?bounds.top+(bounds.height-win.innerHeight)/2:0,
        left:Number.isFinite(bounds.width)&&bounds.width<win.innerWidth?bounds.left+(bounds.width-win.innerWidth)/2:0,
        behavior:'instant'
      });
      let previous=null,stable=0;
      for(let i=0;i<45&&stable<3;i++){
        await new Promise(resolve=>win.requestAnimationFrame(resolve));if(!guard())throw Error('Stopped.');
        const box=chart.svg.getBoundingClientRect();
        // Aplia can restore its old focus scroll on the next frame, after
        // scrollIntoView has returned. Recenter a clipped graph, then require
        // consecutive stable, visible frames instead of accepting that jump.
        const vertical=Number.isFinite(box.height)&&box.height<win.innerHeight&&(box.top<8||box.top+box.height>win.innerHeight-8);
        const horizontal=Number.isFinite(box.width)&&box.width<win.innerWidth&&(box.left<0||box.left+box.width>win.innerWidth);
        if((vertical||horizontal)&&typeof win.scrollBy==='function'){
          win.scrollBy({top:vertical?box.top+(box.height-win.innerHeight)/2:0,left:horizontal?box.left+(box.width-win.innerWidth)/2:0,behavior:'instant'});stable=0;previous=null;continue;
        }
        stable=previous&&Math.abs(box.left-previous.left)<0.25&&Math.abs(box.top-previous.top)<0.25?stable+1:0;previous=box;
      }
      if(stable<3)throw Error('The graph is still moving. Stop scrolling, then retry.');
    }else await new Promise(resolve=>win.requestAnimationFrame(()=>win.requestAnimationFrame(resolve)));
    if(!guard())throw Error('Stopped.');
    const r=series.marker.getBoundingClientRect();
    const visible=r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<win.innerWidth&&r.top<win.innerHeight;
    if(!visible)throw Error('MindTap’s graph point marker is outside the assignment viewport. Scroll the graph into view and retry.');
  }
  function hasPoint(chart,series,point,tolerance=8){
    const expected=coordinate(chart,point),svg=chart.svg,win=svg.ownerDocument.defaultView;
    return [...svg.querySelectorAll('rect,path,circle')].some(node=>{
      const fill=(node.getAttribute('fill')||'').toLowerCase();
      const opacity=Number(win.getComputedStyle(node).opacity||node.getAttribute('opacity')||1);
      if(fill!==series.color||opacity<=0.01)return false;
      const rect=node.getBoundingClientRect();
      if(!rect.width||!rect.height)return false;
      const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
      return x>=0&&y>=0&&x<=win.innerWidth&&y<=win.innerHeight&&Math.abs(x-expected.x)<=tolerance&&Math.abs(y-expected.y)<=tolerance;
    });
  }
  async function drag(chart,series,point,guard){
    await makeVisible(chart,series,guard);
    const r=series.marker.getBoundingClientRect();if(!r.width&&!r.height)throw Error('Graph series marker is not interactive.');
    const from={x:r.left+r.width/2,y:r.top+r.height/2},to=coordinate(chart,point),doc=chart.svg.ownerDocument,win=doc.defaultView;
    // Dispatch through the element a real pointer would hit, so SVG delegated
    // handlers see the same event path as an actual drag. Sending every move
    // directly to document skips handlers attached to the SVG/graph surface.
    const emit=(type,x,y,buttons)=>{
      const target=doc.elementFromPoint(x,y)||doc;
      target.dispatchEvent(new win.MouseEvent(type,{bubbles:true,cancelable:true,view:win,detail:1,button:0,buttons,clientX:x,clientY:y}));
    };
    if(!guard())throw Error('Stopped.');
    // The floating in-page assistant can cover the legend handle. Since the
    // page hit-tests SVG targets during a drag, hide only that overlay until
    // the graph has processed the pointer sequence; the side panel remains.
    const overlay=doc.getElementById('mindtap-assistant-panel'),priorVisibility=overlay?.style.visibility;
    if(overlay)overlay.style.visibility='hidden';
    try{
      emit('mousedown',from.x,from.y,1);
      const steps=Math.min(60,Math.max(16,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)/12)));
      for(let i=1;i<=steps;i++){
        if(!guard())throw Error('Stopped.');
        const x=from.x+(to.x-from.x)*i/steps,y=from.y+(to.y-from.y)*i/steps;
        emit('mousemove',x,y,1);
        await new Promise(resolve=>win.requestAnimationFrame(resolve));
      }
      emit('mouseup',to.x,to.y,0);
      const deadline=Date.now()+1200;
      while(!hasPoint(chart,series,point)&&Date.now()<deadline){if(!guard())throw Error('Stopped.');await new Promise(resolve=>win.requestAnimationFrame(resolve));}
      if(!guard())throw Error('Stopped.');
      if(!hasPoint(chart,series,point))throw Error(`MindTap did not retain the ${series.label} point for ${point.x}. Auto stopped.`);
    }finally{if(overlay)overlay.style.visibility=priorVisibility;}
  }
  globalThis.StudyMindTapGraph={inspectMixed,validateMixed,applyMixed,mixedRetained,hasEditablePalette,inspect,inspectTools,validateTools,validateCurveAnswers,applyCurveAnswers,curveAnswersRetained,readTools,toolRetained,applyTools,inspectPpf,validatePpf,ppfRetained,applyPpf,readReference,readTimeSeries,readDescription,inspectCurves,shiftAnswerTarget,inspectShiftAnswer,inspectCurveChart,validateCurvePlan,curvesMatch,moveCurve,applyCurvePlan,applyCurveAnswer,validate,coordinate,valueAtPosition,yearAtPosition,makeVisible,hasPoint,drag};
})();
