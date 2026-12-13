// Field-level answer state for Aplia questions with partially completed work.
(() => {
  'use strict';
  const clean=value=>String(value??'').replace(/[\u200B-\u200D\uFEFF]/g,'').trim();
  function hasAnswer({kind,value='',selectedValues=[],displayValue=''}={}){
    if(kind==='radio'||kind==='checkbox')return Array.isArray(selectedValues)&&selectedValues.length>0;
    if(kind==='graph')return value===true||value?.populated===true;
    if(kind==='dropdown'){
      const choice=clean(selectedValues[0]??displayValue);
      return Boolean(choice)&&!/^[-–—\s]*(?:select|choose)(?:\s|…|$)/i.test(choice);
    }
    if(kind==='number'){
      // Aplia numeric fields sometimes expose a bare percent suffix as their
      // input value even though the answer box is visually empty.
      const number=clean(value).replace(/%$/,'').replace(/,/g,'');
      return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(number);
    }
    return clean(value)!=='';
  }
  function sameNumber(actual,expected){
    const parse=value=>{
      const text=clean(value).replace(/%$/,'').trim();
      if(!/^[+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text))return NaN;
      return Number(text.replace(/,/g,''));
    };
    const left=parse(actual),right=parse(expected);
    return Number.isFinite(left)&&Number.isFinite(right)&&left===right;
  }
  function requiresManualGraph({hasDiagram=false,text=''}={}){
    return Boolean(hasDiagram)&&/\b(?:plot|drag)\b|\b(?:adjust|shift|move)\s+(?:the\s+)?(?:appropriate\s+)?(?:graph|curves?|supply|demand)\b|\busing the graph,?\s+(?:shift|illustrate)\b|\bshift\s+(?:either|both)\s+(?:the\s+)?(?:AS|AD|aggregate supply|aggregate demand)\b|\bshow the effects?\b|\bshow what happens\b[\s\S]*\b(?:production possibilities frontier|PPF)\b/i.test(String(text));
  }
  globalThis.StudyMindTapFields={hasAnswer,sameNumber,requiresManualGraph};
})();
