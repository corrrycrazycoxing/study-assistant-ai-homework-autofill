/* Calendar dates shared by inventory display and owned Course Auto queues. */
(() => {
  const presets=['all','upcoming','past','today','week','next7','custom'];
  function day(value){
    const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||''));if(!m)return null;
    const date=new Date(+m[1],+m[2]-1,+m[3]);return date.getFullYear()===+m[1]&&date.getMonth()===+m[2]-1&&date.getDate()===+m[3]?date:null;
  }
  function policy(value={},now=Date.now()){
    if(value.dueStartAt!==undefined||value.dueEndAt!==undefined){
      if(!Number.isFinite(value.dueStartAt)||!Number.isFinite(value.dueEndAt)||value.dueStartAt>=value.dueEndAt)throw Error('Choose a valid due-date range.');
      return {duePeriod:value.duePeriod||'custom',dueStartAt:value.dueStartAt,dueEndAt:value.dueEndAt,skipPastDue:false,onlyPastDue:false};
    }
    const name=value.duePeriod;
    if(name===undefined)return {onlyPastDue:value.onlyPastDue===true,skipPastDue:value.onlyPastDue!==true&&value.skipPastDue===true};
    if(!presets.includes(name))throw Error('Choose a valid Work due period.');
    if(['all','upcoming','past'].includes(name))return {duePeriod:name,skipPastDue:name==='upcoming',onlyPastDue:name==='past'};
    const start=new Date(now);start.setHours(0,0,0,0);let end;
    if(name==='custom'){
      const from=day(value.dueFrom),to=day(value.dueTo);if(!from||!to||from>to)throw Error('Enter a start date on or before the end date.');
      end=new Date(to);end.setDate(end.getDate()+1);return {duePeriod:name,dueFrom:value.dueFrom,dueTo:value.dueTo,dueStartAt:+from,dueEndAt:+end,skipPastDue:false,onlyPastDue:false};
    }
    if(name==='week')start.setDate(start.getDate()-((start.getDay()+6)%7));
    end=new Date(start);end.setDate(end.getDate()+(name==='today'?1:7));
    return {duePeriod:name,dueStartAt:+start,dueEndAt:+end,skipPastDue:false,onlyPastDue:false};
  }
  function allowed(time,value={},now=Date.now()){
    const p=policy(value,now);if(Number.isFinite(p.dueStartAt))return Number.isFinite(time)&&time>=p.dueStartAt&&time<p.dueEndAt;
    return p.onlyPastDue?Number.isFinite(time)&&time<now:!p.skipPastDue||!Number.isFinite(time)||time>=now;
  }
  function parse(value){
    if(Number.isFinite(value))return value>0&&Number.isFinite(+new Date(value))?value:null;
    const text=String(value||'').trim();if(!text)return null;
    if(/^\d{13}$/.test(text))return parse(Number(text));
    if(/^\d{10}$/.test(text))return parse(Number(text)*1000);
    if(/^\d{4}-\d{2}-\d{2}$/.test(text)){const d=day(text);if(!d)return null;d.setHours(23,59,0,0);return +d;}
    if(/^\d{4}-\d{2}-\d{2}T/.test(text)){const n=Date.parse(text);return Number.isFinite(n)?n:null;}
    const numeric=text.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?:\s+(\d{1,2}):(\d{2})\s*(am|pm))?(?:\s*(PST|PDT|MST|MDT|CST|CDT|EST|EDT))?\b/i);
    if(numeric){
      let [,month,date,year,hour='23',minute='59',ampm,zone]=numeric;year=+year+(year.length===2?2000:0);hour=+hour;if(ampm)hour=hour%12+(/pm/i.test(ampm)?12:0);
      if(+month<1||+month>12||+date<1||+date>31||hour>23||+minute>59)return null;
      const local=new Date(year,+month-1,+date,hour,+minute);if(local.getMonth()!==+month-1||local.getDate()!==+date)return null;
      if(zone){const offsets={PST:8,PDT:7,MST:7,MDT:6,CST:6,CDT:5,EST:5,EDT:4};return Date.UTC(year,+month-1,+date,hour,+minute)+offsets[zone.toUpperCase()]*3600000;}
      return +local;
    }
    const named=text.match(/\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{4}(?:\s+(?:at\s+)?\d{1,2}:\d{2}\s*(?:am|pm)(?:\s*(?:PST|PDT|MST|MDT|CST|CDT|EST|EDT))?)?/i);
    if(named){const n=Date.parse(named[0].replace(/\bat\s+/i,'').replace(/(\d)(am|pm)/i,'$1 $2'));return Number.isFinite(n)?n:null;}
    return null;
  }
  function rowDue(row){
    if(!row)return {dueAt:null,dueText:''};
    const due=row.querySelector?.('[data-due-date],[data-due-at],[id*="due-date"],[id*="dueDate"],[id^="activity-due-"],[class*="due-date"],time[itemprop="endDate"]');
    const values=[due?.getAttribute?.('data-due-date'),due?.getAttribute?.('data-due-at'),due?.getAttribute?.('datetime'),due?.getAttribute?.('aria-label'),due?.getAttribute?.('title'),due?.textContent];
    const visible=String(row.innerText||row.textContent||'').match(/\bDue\s*:?\s*([^\n]{1,100})/i)?.[1];values.push(visible);
    for(const raw of values){const dueAt=parse(raw);if(dueAt)return {dueAt,dueText:String(raw).trim().slice(0,120)};}
    return {dueAt:null,dueText:String(values.find(Boolean)||'').trim().slice(0,120)};
  }
  globalThis.StudyCourseDates={presets,day,policy,allowed,parse,rowDue};
})();
