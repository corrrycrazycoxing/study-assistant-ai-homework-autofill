/* Pure helpers for visible HireVue situational-judgment choices. */
(() => {
  const clean=value=>String(value||'').replace(/\s+/g,' ').trim();
  function classify(prompt){
    const text=clean(prompt);
    const most=/\bmost\s+likely\b/i.test(text),least=/\bleast\s+likely\b/i.test(text);
    return most!==least?(most?'most':'least'):null;
  }
  function inspect(prompt,choices){
    const kind=classify(prompt);
    if(!kind||!Array.isArray(choices)||choices.length<2||choices.length>12)return null;
    const options=choices.map(choice=>({label:clean(choice.label),selected:choice.selected===true}));
    if(options.some(choice=>!choice.label)||new Set(options.map(choice=>choice.label.toLowerCase())).size!==options.length||options.filter(choice=>choice.selected).length>1)return null;
    return {kind,prompt:clean(prompt),choices:options};
  }
  function validateAnswer(snapshot,answer,current){
    if(!snapshot||!current||snapshot.kind!==current.kind||snapshot.prompt!==current.prompt||JSON.stringify(snapshot.choices.map(c=>c.label))!==JSON.stringify(current.choices.map(c=>c.label)))throw Error('The assessment question changed. Ask again.');
    if(typeof answer!=='string'||!answer.trim())throw Error('No supported answer was returned.');
    const exact=current.choices.filter(choice=>choice.label===answer);
    if(exact.length!==1)throw Error('The suggestion does not match an available choice.');
    if(current.choices.some(choice=>choice.selected&&choice.label!==answer))throw Error('An existing selection differs. Review it before replacing.');
    return exact[0].label;
  }
  const positions=['left-most','left-somewhat','right-somewhat','right-most'];
  function validatePairs(snapshot,answer,current){
    if(!snapshot||!current||snapshot.kind!=='workstyle'||current.kind!=='workstyle'||JSON.stringify(snapshot.rows.map(r=>[r.left,r.right]))!==JSON.stringify(current.rows.map(r=>[r.left,r.right])))throw Error('The assessment page changed. Ask again.');
    if(!answer||typeof answer!=='object'||Array.isArray(answer))throw Error('No supported pair suggestions were returned.');
    const expected=snapshot.rows.filter(r=>r.selected===null).map(r=>r.key);
    if(!expected.length||Object.keys(answer).length!==expected.length||expected.some(key=>!positions.includes(answer[key])))throw Error('The suggestions do not match all unanswered pairs.');
    for(let i=0;i<snapshot.rows.length;i++)if(snapshot.rows[i].selected!==current.rows[i].selected)throw Error('An existing selection changed. Ask again.');
    return expected.map(key=>({key,index:positions.indexOf(answer[key])}));
  }
  globalThis.StudyHireVueSituation={classify,inspect,validateAnswer,validatePairs,positions};
})();
