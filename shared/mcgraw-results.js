/* Public rendered Results controls only; no service calls or attempt creation. */
(() => {
  const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
  function listUrl(value){try{const u=new URL(value);return u.origin==='https://newconnect.mheducation.com'&&/^\/student\/results\/\d+\/?$/.test(u.pathname)?u.origin+u.pathname.replace(/\/$/,''):null;}catch{return null;}}
  const excluded=title=>/\b(?:smartbook|exam|quiz|proctor(?:io|ing|ed)?)\b/i.test(title);
  function items(values){
    if(!Array.isArray(values))return [];
    const seen=new Set();return values.slice(0,400).filter(item=>item&&typeof item.title==='string'&&item.title.length<=250&&Number.isSafeInteger(item.attempt)&&item.attempt>0&&item.attempt<=100).map(item=>({title:clean(item.title),attempt:item.attempt})).filter(item=>{const key=item.title+'|'+item.attempt;if(!item.title||excluded(item.title)||seen.has(key))return false;seen.add(key);return true;});
  }
  function rows(doc){return [...doc.querySelectorAll('li[data-automation-id^="result-assignment-"]')].map(row=>({row,title:clean(row.querySelector('.result-title')?.textContent),toggle:row.querySelector('button[data-automation-id^="result-assignment-button-"]'),attempts:[...row.querySelectorAll('a[data-automation-id^="view-attempt-link-"]')].map(link=>({link,attempt:Number(clean(link.textContent).match(/^View attempt\s*(\d+)$/i)?.[1])})).filter(item=>Number.isSafeInteger(item.attempt)&&item.attempt>0)}));}
  function discover(doc){return items(rows(doc).flatMap(row=>row.attempts.map(item=>({title:row.title,attempt:item.attempt}))));}
  function target(doc,item){const matches=rows(doc).filter(row=>row.title===item.title);if(matches.length!==1)return null;const row=matches[0],attempts=row.attempts.filter(a=>a.attempt===item.attempt);return attempts.length===1?{toggle:row.toggle,link:attempts[0].link}:null;}
  globalThis.StudyMcGrawResults={listUrl,items,rows,discover,target};
})();
