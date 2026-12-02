/* Direct publisher courses. Passwords never enter saved course records. */
(() => {
  function normalize(value){
    let url;try{url=new URL(String(value||'').trim());}catch{throw Error('ADD_INVALID_URL · Enter a complete https:// website.');}
    const safe=u=>u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.href.length<=2500;
    if(!safe(url))throw Error('ADD_INVALID_URL · Use HTTPS without credentials in the URL.');
    let loginUrl='';
    if(url.origin==='https://login.pearson.com'&&url.pathname==='/v1/piapi/iesui/signin'){
      const destination=url.searchParams.get('login_success_url');
      try{const target=new URL(destination);if(!safe(target)||!['mylab.pearson.com','mylabmastering.pearson.com','tdx.acs.pearson.com'].includes(target.hostname))throw Error();
        const login=new URL(url.origin+url.pathname);login.searchParams.set('login_success_url',target.href);if(url.searchParams.has('client_id'))login.searchParams.set('client_id',url.searchParams.get('client_id'));login.searchParams.set('auto_login','false');loginUrl=login.href;url=target;
      }catch{throw Error('ADD_INVALID_LOGIN_LINK · Pearson sign-in must return to a supported Pearson course.');}
    }
    const platform=['mylab.pearson.com','mylabmastering.pearson.com','tdx.acs.pearson.com'].includes(url.hostname)?'pearson':url.hostname==='ng.cengage.com'&&url.pathname==='/static/nb/ui/evo/index.html'?'mindtap':null;
    if(!platform)throw Error('ADD_UNSUPPORTED_SITE · No direct Course Auto adapter exists for this website. Supported: Pearson MyLab and MindTap course pages.');
    for(const name of url.searchParams.keys())if(/password|passwd|token|authorization|session|ticket|secret|assertion|saml|code$/i.test(name))throw Error('ADD_PRIVATE_LINK · Use the permanent course link, not a temporary authentication link.');
    if(platform==='pearson')url.hash='';
    return {url:url.href,platform,loginUrl,courseId:url.searchParams.get('courseId')||url.searchParams.get('courseID')||''};
  }
  function mount(container,source,onChange=()=>{}){
    container.innerHTML='<hr data-added-divider hidden style="border:0;border-top:1px solid #627298;margin:12px 0"><div data-added-list></div><button type="button" data-add-toggle class="secondary" aria-label="Add course" aria-expanded="false" title="Add course" style="font-size:20px;line-height:1;padding:4px 10px">+</button><form data-add-form hidden><h4>Add course</h4><label>Website<input data-add-url type="url" required placeholder="https://…" autocomplete="off" style="display:block;width:100%;box-sizing:border-box;background:#303c58;color:#fff;border:1px solid #6d7da5;border-radius:6px;padding:7px;margin:4px 0 8px"></label><label>Course name (optional)<input data-add-title maxlength="180" style="display:block;width:100%;box-sizing:border-box;background:#303c58;color:#fff;border:1px solid #6d7da5;border-radius:6px;padding:7px;margin:4px 0 8px"></label><label>Username<input data-add-username autocomplete="off" style="display:block;width:100%;box-sizing:border-box;background:#303c58;color:#fff;border:1px solid #6d7da5;border-radius:6px;padding:7px;margin:4px 0 8px"></label><label>Password<input data-add-password type="password" autocomplete="off" style="display:block;width:100%;box-sizing:border-box;background:#303c58;color:#fff;border:1px solid #6d7da5;border-radius:6px;padding:7px;margin:4px 0 8px"></label><small>Leave login fields empty to use Chrome’s signed-in session or saved login. Entered credentials are sent only to Pearson for this sign-in and are not saved by the extension. Complete any verification on Pearson.</small><p><button type="submit" data-add-save>Add course</button> <button type="button" data-add-cancel>Cancel</button></p></form><p data-add-status role="status"></p>';
    const el=s=>container.querySelector('[data-'+s+']'),form=el('add-form'),toggle=el('add-toggle');let last='',courses=[];
    const send=(action,extra={})=>chrome.runtime.sendMessage({type:'canvasAdded'+action,...source(),...extra});
    const expand=value=>{form.hidden=!value;toggle.setAttribute('aria-expanded',String(value));if(value)el('add-url').focus();else{el('add-password').value='';el('add-username').value='';}};
    toggle.onclick=()=>expand(form.hidden);el('add-cancel').onclick=()=>expand(false);
    const permission=async()=>{const result=await send('Permission');if(!result?.received)throw Error(result?.error||'ADD_LOGIN_PERMISSION · Allow Pearson sign-in access.');};
    form.onsubmit=async event=>{
      event.preventDefault();el('add-save').disabled=true;
      let username=el('add-username').value,password=el('add-password').value;el('add-password').value='';el('add-username').value='';
      try{
        const checked=normalize(el('add-url').value);
        if(Boolean(username)!==Boolean(password))throw Error('ADD_LOGIN_FIELDS · Enter both username and password, or leave both empty.');
        if(password){if(checked.platform!=='pearson'||!checked.loginUrl)throw Error('ADD_LOGIN_LINK · For credential insertion use your Pearson sign-in link, including its return-to-course address.');await permission();}
        const result=await send('Save',{website:el('add-url').value,title:el('add-title').value,username,password});username='';password='';
        if(!result?.received)throw Error(result?.error||'ADD_SAVE_FAILED · Course could not be added.');
        render(result.courses);expand(false);el('add-url').value='';el('add-title').value='';el('add-status').textContent=result.message||'Course added. Check assignments here, then enable it for Start Course Auto.';onChange();
      }catch(error){el('add-status').textContent=error.message;}finally{username='';password='';el('add-save').disabled=false;}
    };
    function render(values){
      courses=values||[];el('added-divider').hidden=!courses.length;const key=JSON.stringify(courses);if(key===last)return;last=key;
      const opened=new Set([...el('added-list').querySelectorAll('details[data-added-id]')].filter(e=>e.open).map(e=>e.dataset.addedId));
      el('added-list').replaceChildren(...courses.map(course=>{
        const box=document.createElement('details'),heading=document.createElement('summary');box.dataset.addedId=course.id;box.open=opened.has(course.id);heading.textContent=course.title+' · '+(course.enabled?'enabled':'disabled')+' · '+(course.totalAssignments===undefined?'not checked':course.totalAssignments+' assignments');box.append(heading);
        const row=document.createElement('label'),enable=document.createElement('input');enable.type='checkbox';enable.checked=course.enabled;row.append(enable,document.createTextNode(' Include in Start Course Auto'));box.append(row);
        const note=document.createElement('p');note.textContent=(course.platform==='pearson'?'Pearson MyLab':'MindTap')+' · '+(course.status||'Adapter available; sign in and check assignments.');box.append(note);
        const link=document.createElement('a');link.href=course.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open course ↗';box.append(link);
        async function act(action,extra={}){try{const result=await send(action,{id:course.id,...extra});if(!result?.received)throw Error(result?.error||'Course action failed.');render(result.courses);el('add-status').textContent=result.message||'';onChange();}catch(error){el('add-status').textContent=error.message;}}
        enable.onchange=()=>act('Toggle',{enabled:enable.checked});
        for(const [text,action] of [['Check assignments','Check'],['Sign in','OpenLogin'],['Remove','Remove']]){const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent=text;button.onclick=()=>act(action);box.append(button);}
        const details=document.createElement('ul');for(const item of course.assignments||[]){const li=document.createElement('li');li.textContent=item.title+' · '+item.status;details.append(li);}box.append(details);return box;
      }));
    }
    return {render};
  }
  globalThis.StudyAddedCourseLinks={normalize,mount};
})();
