'use strict';
/* ====================== helpers ====================== */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone = o => JSON.parse(JSON.stringify(o));
let S = null;               // server state
/* Text size: a per-device setting (kept in this browser, so the tablet and the PC can differ). */
const TEXT_SIZES = [['normal', 'Normal', 1], ['large', 'Large', 1.12], ['larger', 'Larger', 1.25], ['largest', 'Largest', 1.4]];
const textSizeKey = () => { let k = 'large'; try { k = localStorage.getItem('rc:ts') || 'large'; } catch (e) {} return TEXT_SIZES.some(x => x[0] === k) ? k : 'large'; };
function applyTextSize(k) { const t = TEXT_SIZES.find(x => x[0] === k) || TEXT_SIZES[1]; document.documentElement.style.setProperty('--ts', t[2]); }
applyTextSize(textSizeKey());
const V = { viewMake: null, page: 'recipe', id: null, edit: false, draft: null, refTab: null, onlyBad: true, coll: 'sausage', noteId: null, logEdit: null };
const DEFAULT_TABS = [{ id: 'sausage', label: 'Sausage & bacon', emoji: '🌭' }, { id: 'pate', label: 'Pâté en croûte', emoji: '🥧' }, { id: 'other', label: 'Other recipes', emoji: '🍲' }];
let COLLS = [], TABIDS = new Set(), COLL_NAME = {};
const tabList = () => (S && S.settings && Array.isArray(S.settings.tabs) && S.settings.tabs.length ? S.settings.tabs : DEFAULT_TABS);
function refreshTabs() {
  const t = tabList();
  COLLS = t.map(x => [x.id, (x.emoji ? x.emoji + ' ' : '') + x.label]).concat([['cheese', '🧀 Cheese'], ['library', '📚 Library'], ['parties', '🍽 Dinner Parties'], ['notes', '📝 Notes']]);
  TABIDS = new Set(COLLS.map(x => x[0])); COLL_NAME = {}; t.forEach(x => COLL_NAME[x.id] = x.label);
  if (!TABIDS.has(V.coll)) V.coll = COLLS[0][0];
}
function categoriesFor(tab) {
  const st = new Set(); S.recipes.forEach(r => { if (collOf(r) === tab && r.category) st.add(r.category); });
  ((S.settings.categories || {})[tab] || []).forEach(c => st.add(c));
  return Array.from(st).sort((x, y) => x.localeCompare(y));
}
const collOf = r => { const c = (r && r.collection) || 'sausage'; return TABIDS.has(c) ? c : (TABIDS.has('other') ? 'other' : (COLLS[0] ? COLLS[0][0] : 'sausage')); };
const SR = () => S.recipes.filter(r => collOf(r) === 'sausage');
const scaleState = {};      // per-recipe scaling, kept in memory only
let dirty = false;

const VERSION = '5.20.2';
const CFG=window.RECIPE_CFG||{clientId:''};
const dev=(location.hash.match(/dev=(\w+)/)||[])[1]||'main';
const SimDrive={async _w(){if(localStorage.getItem('sim:offline'))throw new Error('offline');await new Promise(r=>setTimeout(r,20))},
 async list(){await this._w();return Object.keys(localStorage).filter(k=>k.startsWith('sim:f:')).map(k=>({path:k.slice(6),modified:JSON.parse(localStorage[k]).m}))},
 async get(p){await this._w();return JSON.parse(localStorage.getItem('sim:f:'+p)).t},
 async put(p,t){await this._w();const m=Date.now();localStorage.setItem('sim:f:'+p,JSON.stringify({t,m}));return m},
 async del(p){await this._w();localStorage.removeItem('sim:f:'+p)},
 async libList(){await this._w();return Object.keys(localStorage).filter(k=>k.startsWith('sim:lib:')).map(k=>({name:k.slice(8),modified:0}))},
 async libGet(n){await this._w();const v=localStorage.getItem('sim:lib:'+n);if(v==null)throw new Error('no such file '+n);return v},
 async libPut(n,t){await this._w();localStorage.setItem('sim:lib:'+n,t)},
 async libDel(n){await this._w();localStorage.removeItem('sim:lib:'+n)},
 async legacyList(){await this._w();return Object.keys(localStorage).filter(k=>k.startsWith('sim:l:')).map(k=>({path:k.slice(6),id:k.slice(6),m:0}))},
 async legacyGet(id){await this._w();return localStorage.getItem('sim:l:'+id)}};
const GoogleDrive=(()=>{const SC='https://www.googleapis.com/auth/drive.file',API='https://www.googleapis.com/drive/v3',UP='https://www.googleapis.com/upload/drive/v3',ROOT='Recipe Book Data',SUB=['recipes','notes','reference','makes','cheese','cheesenotes','cheesemakes'];
 let tok=null,exp=0,tc=null,ids=null,pend=null,ready=null,fid={};let lfd=null,lfid={},llisted=false;
 let tokR=null,expR=0,tcR=null,pendR=null,ffid=null;const SCR='https://www.googleapis.com/auth/drive.readonly';
 async function tokenR(){if(tokR&&Date.now()<expR)return tokR;if(pendR)return pendR.p;await load();
  if(!tcR)tcR=google.accounts.oauth2.initTokenClient({client_id:CFG.clientId,scope:SCR,callback:r=>{if(!pendR)return;if(r.error)pendR.rej(err('auth',r.error));else{tokR=r.access_token;expR=Date.now()+(r.expires_in-60)*1000;pendR.res(tokR)}},error_callback:e=>{if(pendR)pendR.rej(err('auth',(e&&e.type)||'sign-in failed'))}});
  const o={};o.p=new Promise((res,rej)=>{o.res=res;o.rej=rej});pendR=o;o.p.then(()=>{pendR=null},()=>{pendR=null});tcR.requestAccessToken({prompt:'',...hintObj()});return o.p}
 let tokC=null,expC=0,pendC=null,tcC=null;const SCC='https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly',CAL='https://www.googleapis.com/calendar/v3';
 async function tokenC(){if(tokC&&Date.now()<expC)return tokC;if(pendC)return pendC.p;await load();
  if(!tcC)tcC=google.accounts.oauth2.initTokenClient({client_id:CFG.clientId,scope:SCC,callback:r=>{if(!pendC)return;if(r.error)pendC.rej(err('auth',r.error));else{tokC=r.access_token;expC=Date.now()+(r.expires_in-60)*1000;pendC.res(tokC)}},error_callback:e=>{if(pendC)pendC.rej(err('auth',(e&&e.type)||'sign-in failed'))}});
  const o={};o.p=new Promise((res,rej)=>{o.res=res;o.rej=rej});pendC=o;o.p.then(()=>{pendC=null},()=>{pendC=null});tcC.requestAccessToken({prompt:'',...hintObj()});return Promise.race([o.p,new Promise((_,rej)=>setTimeout(()=>rej(err('auth','Calendar sign-in timed out (popup blocked or closed?)')),60000))])}
 async function calApi(url,opt={}){const go=async t=>fetch(url,{...opt,headers:{...(opt.headers||{}),Authorization:'Bearer '+t,'Content-Type':'application/json'}});
  let r=await go(await tokenC());if(r.status===401){tokC=null;r=await go(await tokenC())}
  if(!r.ok){const tx=(await r.text()).slice(0,300);throw err(r.status===403&&/insufficient|scope/i.test(tx)?'auth':'http','Calendar '+r.status+' '+tx,r.status)}
  return r.status===204?null:r.json()}
 try{const s=JSON.parse(localStorage.getItem('rc2:tok'));if(s&&s.e>Date.now()+60000){tok=s.t;exp=s.e}}catch(e){}
 const err=(code,m,status)=>Object.assign(new Error(m),{code,status});
 const load=()=>ready||(ready=new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.onerror=()=>{ready=null;rej(err('net','Google sign-in script did not load'))};
  s.onload=()=>{tc=google.accounts.oauth2.initTokenClient({client_id:CFG.clientId,scope:SC,
   callback:r=>{if(!pend)return;if(r.error){note('Google refused the sign-in: '+r.error);pend.rej(err('auth',r.error))}else{tok=r.access_token;exp=Date.now()+(r.expires_in-60)*1000;try{localStorage.setItem('rc2:tok',JSON.stringify({t:tok,e:exp}))}catch(e){}note('signed in; the token lasts about '+Math.round((exp-Date.now())/6e4)+' minutes');learnHint(tok);pend.res(tok)}},
   error_callback:e=>{note('sign-in did not complete: '+((e&&e.type)||'unknown'));if(pend)pend.rej(err('auth',(e&&e.type)||'sign-in failed'))}});res()};document.head.appendChild(s)}));
 const HK='rc2:hint',hintObj=()=>{let h='';try{h=localStorage.getItem(HK)||''}catch(e){}return h?{hint:h}:{}};
 function learnHint(t){try{if(localStorage.getItem(HK))return}catch(e){return}fetch(API+'/about?fields=user(emailAddress)',{headers:{Authorization:'Bearer '+t}}).then(r=>r.ok?r.json():null).then(j=>{const m=j&&j.user&&j.user.emailAddress;if(m)try{localStorage.setItem(HK,m)}catch(e){}}).catch(()=>{})}
 function request(){const o={};o.p=new Promise((res,rej)=>{o.res=res;o.rej=rej});pend=o;o.p.then(()=>{pend=null},()=>{pend=null});const h=hintObj();note('asking Google for a new sign-in token (account remembered: '+(h.hint?'yes':'no')+')');tc.requestAccessToken({prompt:'',...h});return o.p}
 function token(){if(tok&&Date.now()<exp)return Promise.resolve(tok);if(pend)return pend.p;if(!tc)return load().then(()=>token());return request()}
 let cool=0;
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const tokT=()=>Promise.race([token(),new Promise((_,rej)=>setTimeout(()=>rej(err('auth','sign-in timed out (popup blocked or closed?)')),45000))]);
 async function api(url,opt={}){const isGet=!opt.method||opt.method==='GET';
  const go=async t=>{const ac=isGet&&typeof AbortController!=='undefined'?new AbortController():null,tm=ac?setTimeout(()=>ac.abort(),25000):0;
   try{return await fetch(url,{...opt,...(ac?{signal:ac.signal}:{}),headers:{...(opt.headers||{}),Authorization:'Bearer '+t},cache:'no-store'})}catch(e){throw err('net',e&&e.name==='AbortError'?'timed out after 25 s':e.message)}finally{if(tm)clearTimeout(tm)}};
  let r,tries=0;
  for(;;){r=await go(await tokT());
   if(r.status===401){tok=null;try{localStorage.removeItem('rc2:tok')}catch(e){}r=await go(await tokT())}
   let rl=false;if(r.status===403){try{rl=/rateLimit|quota/i.test(await r.clone().text())}catch(e){}}
   if(isGet&&(r.status===429||r.status>=500||rl)&&tries<4){tries++;note('Drive '+r.status+', retrying ('+tries+')');await sleep(600*Math.pow(2,tries)+Math.random()*400);continue}
   break}
  if(!r.ok)throw err(r.status===401||(r.status===403&&!/rateLimit|quota|fileNotDownloadable/i.test(await r.clone().text()))?'auth':'http','Drive '+r.status+' '+(await r.text()).slice(0,200),r.status);return r}
 const jq=u=>api(u).then(r=>r.json()),enc=encodeURIComponent;
 async function mk(name,parent){const r=await api(API+'/files?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,mimeType:'application/vnd.google-apps.folder',...(parent?{parents:[parent]}:{})})});return (await r.json()).id}
 let fp=null,dg=null;const wlog=[];const note=(m)=>{wlog.push(new Date().toLocaleTimeString('en-GB')+' '+m);if(wlog.length>14)wlog.shift()};
 function folders(){if(ids)return Promise.resolve(ids);return fp||(fp=(async()=>{const F="mimeType='application/vnd.google-apps.folder'";
  const r=await jq(`${API}/files?q=${enc("name='"+ROOT+"' and "+F+" and trashed=false")}&fields=files(id,createdTime)&orderBy=createdTime&pageSize=10`);
  const roots=r.files.map(f=>f.id),root=roots[0]||await mk(ROOT,null),m={'':root},all={},nm={};(roots.length?roots:[root]).forEach(i=>{all[i]='';nm[i]=ROOT});
  const cond=(roots.length?roots:[root]).map(i=>`'${i}' in parents`).join(' or ');
  const L=await jq(`${API}/files?q=${enc('('+cond+') and '+F+' and trashed=false')}&fields=files(id,name,createdTime)&orderBy=createdTime&pageSize=100`);
  for(const x of SUB){const hits=L.files.filter(f=>f.name.trim().toLowerCase()===x);const id=hits.length?hits[0].id:await mk(x,root);m[x]=id;all[id]=x;nm[id]=hits.length?hits[0].name:x;hits.forEach(h=>{all[h.id]=x;nm[h.id]=h.name})}
  m.all=all;m.nm=nm;return ids=m})().finally(()=>{fp=null}))}
 const split=p=>{const i=p.lastIndexOf('/');return[i<0?'':p.slice(0,i),p.slice(i+1)]};
 async function legacyList(rootName){const F="mimeType='application/vnd.google-apps.folder'",enc2=encodeURIComponent;
  const r=await jq(`${API}/files?q=${enc2("name='"+rootName+"' and "+F+" and trashed=false")}&fields=files(id,createdTime)&orderBy=createdTime&pageSize=10`);const out=[];
  const page=async q=>{let pt='',all=[];do{const j=await jq(`${API}/files?q=${enc2(q)}&fields=nextPageToken,files(id,name,mimeType,modifiedTime)&pageSize=1000${pt?'&pageToken='+pt:''}`);all=all.concat(j.files||[]);pt=j.nextPageToken||''}while(pt);return all};
  for(const root of r.files.map(f=>f.id)){for(const f of await page("'"+root+"' in parents and trashed=false")){
    if(f.mimeType==='application/vnd.google-apps.folder'){const sub=f.name.trim().toLowerCase();for(const g of await page("'"+f.id+"' in parents and trashed=false"))if(g.mimeType!=='application/vnd.google-apps.folder')out.push({path:sub+'/'+g.name,id:g.id,m:Date.parse(g.modifiedTime)})}
    else out.push({path:f.name,id:f.id,m:Date.parse(f.modifiedTime)})}}
  return out}
 async function legacyGet(id){return (await api(`${API}/files/${id}?alt=media`)).text()}
 return{legacyList,legacyGet,async init(){try{await load()}catch(e){}},
  warm(){if(!(tok&&Date.now()<exp)&&tc)token().catch(()=>{})},
  renew(){   // called from a tap, where the browser allows Google's small sign-in window: renews a token that has run out or is about to
   let ever=false;try{ever=!!(localStorage.getItem('rc2:tok')||localStorage.getItem(HK))}catch(e){}
   if(!ever||!tc||(tok&&exp-Date.now()>6e5)||Date.now()<cool)return null;
   const p=pend?pend.p:request();p.catch(()=>{cool=Date.now()+3e5});return p},
  async signIn(){await load();return token()},
  async calAdd(name,events){const L=await calApi(CAL+'/users/me/calendarList?minAccessRole=writer&fields=items(id,summary)');const c=(L.items||[]).find(i=>String(i.summary||'').trim().toLowerCase()===String(name).toLowerCase());if(!c)throw err('http','No calendar called "'+name+'" that you can edit was found in your Google Calendar');
   const items=[];for(const ev of events){const j=await calApi(CAL+'/calendars/'+encodeURIComponent(c.id)+'/events',{method:'POST',body:JSON.stringify(ev)});items.push({id:j.id,date:ev.start.date})}return{calId:c.id,items}},
  async calRemove(calId,ids){let n=0;for(const id of ids){try{await calApi(CAL+'/calendars/'+encodeURIComponent(calId)+'/events/'+encodeURIComponent(id),{method:'DELETE'});n++}catch(e){if(!(e&&(e.status===404||e.status===410)))throw e}}return n},
  async list(){const m=await folders(),inv=m.all;const cond=Object.keys(inv).map(i=>`'${i}' in parents`).join(' or '),cur={},cnt={};let pt='';
   do{const r=await jq(`${API}/files?q=${enc('('+cond+") and trashed=false and mimeType!='application/vnd.google-apps.folder'")}&fields=nextPageToken,files(id,name,modifiedTime,parents)&pageSize=1000${pt?'&pageToken='+pt:''}`);
    for(const f of r.files){const d=inv[f.parents&&f.parents[0]];if(d===undefined)continue;const p=d?d+'/'+f.name:f.name,mt=Date.parse(f.modifiedTime);cnt[d||'(root)']=(cnt[d||'(root)']||0)+1;if(!cur[p]||mt>=cur[p].m)cur[p]={id:f.id,m:mt}}pt=r.nextPageToken||''}while(pt);
   fid={};Object.entries(cur).forEach(([p,x])=>fid[p]=x.id);dg={at:Date.now(),folders:Object.keys(inv).map(i=>(inv[i]||'(root)')+' = "'+m.nm[i]+'" '+i.slice(0,6)+'\u2026'),counts:cnt,files:Object.keys(cur)};return Object.entries(cur).map(([p,x])=>({path:p,modified:x.m}))},
  async audit(){const m=await folders(),out={};for(const tr of['false','true']){const L=[];let pt='';do{const r=await jq(`${API}/files?q=${enc('trashed='+tr)}&fields=nextPageToken,files(id,name,mimeType,parents,createdTime)&pageSize=1000${pt?'&pageToken='+pt:''}`);L.push(...r.files);pt=r.nextPageToken||''}while(pt);out[tr]=L}return{out,all:m.all,wlog}},
  diag(){let saved=false,hint=false;try{saved=!!localStorage.getItem('rc2:tok');hint=!!localStorage.getItem(HK)}catch(e){}return{wlog,dg,signed:!!(tok&&Date.now()<exp),mins:tok?Math.round((exp-Date.now())/6e4):0,saved,hint}},
  async putBlob(name,blob,mime){const m=await folders();if(!ffid){const F="mimeType='application/vnd.google-apps.folder'";const r=await jq(`${API}/files?q=${enc("name='files' and '"+m['']+"' in parents and "+F+" and trashed=false")}&fields=files(id)&pageSize=5`);ffid=r.files.length?r.files[0].id:await mk('files',m[''])}
   const b='rb'+Math.random().toString(36).slice(2),head=`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({name,parents:[ffid]})}\r\n--${b}\r\nContent-Type: ${mime||'application/octet-stream'}\r\n\r\n`;
   const r=await api(`${UP}/files?uploadType=multipart&fields=id,name`,{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+b},body:new Blob([head,blob,`\r\n--${b}--`])});const j=await r.json();note('uploaded file '+name);return j},
  async allowRead(){await tokenR();return true},
  async treeFiles(){if(this._tree&&Date.now()-this._tree.t<300000)return this._tree.files;
   const t=await tokenR(),H={headers:{Authorization:'Bearer '+t}},FOLD='application/vnd.google-apps.folder',files=[];
   const list=async q=>{let out=[],pt='';do{const r=await fetch(`${API}/files?q=${enc(q)}&fields=nextPageToken,files(id,name,parents,mimeType,webViewLink)&pageSize=1000&orderBy=modifiedTime%20desc${pt?'&pageToken='+enc(pt):''}`,H);if(!r.ok){if(r.status===401||r.status===403){tokR=null;throw err('auth','Google did not allow reading your Drive files. Tap Settings, Allow access to my Drive files, then try again.')}throw err('http','Drive '+r.status)}const j=await r.json();out=out.concat(j.files||[]);pt=j.nextPageToken||''}while(pt);return out};
   const queue=[],dirs=[];let nr=0,nf=0;
   for(const rt of await list("name='Recipe Book Data' and mimeType='"+FOLD+"' and trashed=false")){nr++;for(const k of await list("'"+rt.id+"' in parents and trashed=false and mimeType='"+FOLD+"'")){if(String(k.name).toLowerCase()==='files'){queue.push({id:k.id,path:'Recipe Book Data / '+k.name});nf++}}}
   let n=0;while(queue.length&&n++<300){const f=queue.shift();for(const c of await list("'"+f.id+"' in parents and trashed=false")){if(c.mimeType===FOLD){queue.push({id:c.id,path:f.path+' / '+c.name});dirs.push(f.path+' / '+c.name)}else files.push(Object.assign({},c,{path:f.path}))}}
   this._tree={t:Date.now(),files};this._treeInfo={roots:nr,filesFolders:nf,folders:dirs,count:files.length};return files},
  async findIn(rel){const files=await this.treeFiles(),parts=String(rel).replace(/\\/g,'/').split('/'),base=parts.pop(),nz=x=>String(x).toLowerCase().replace(/\.[^.]+$/,'').replace(/[^\p{L}\p{N}]/gu,''),ext=x=>((/\.([^.]+)$/.exec(x)||[])[1]||'').toLowerCase();
   if(!nz(base))return [];let L=files.filter(f=>nz(f.name)===nz(base));
   if(!L.length){const tk=x=>new Set(String(x).toLowerCase().replace(/\.[^.]+$/,'').split(/[^\p{L}\p{N}]+/u).filter(Boolean)),W=tk(base);
    if(W.size){const sc=files.map(f=>{const F=tk(f.name);let i=0;W.forEach(w=>{if(F.has(w))i++});const u=W.size+F.size-i;return{f,i,j:u?i/u:0}}).filter(x=>x.i>=Math.min(2,W.size)&&x.j>=0.6).sort((a,b)=>b.j-a.j);
     if(sc.length)L=(sc.length===1||sc[0].j>sc[1].j?[sc[0]]:sc.slice(0,3)).map(x=>Object.assign({},x.f,{approx:true}))}
    return L}
   if(L.length>1){const d=parts.map(x=>x.toLowerCase()).filter(Boolean),sc=f=>(ext(f.name)===ext(base)?2:0)+(d.length&&d.every(x=>String(f.path).toLowerCase().includes(x))?1:0);L=L.slice().sort((a,b)=>sc(b)-sc(a))}
   return L},
  async findByName(rel){this._treeErr='';const T=await this.findIn(rel).catch(e=>{if(e.code==='auth')throw e;this._treeErr=e.message||String(e);return[]});if(T.length)return T;return this.findByNameAny(rel)},
  async fileInfo(id){const t=await tokenR(),r=await fetch(`${API}/files/${id}?fields=id,name,parents,trashed`,{headers:{Authorization:'Bearer '+t}});if(r.status===404)return null;if(!r.ok){if(r.status===401||r.status===403){tokR=null;throw err('auth','Google did not allow reading your Drive files. Tap Settings, Allow access to my Drive files, then try again.')}throw err('http','Drive '+r.status)}return r.json()},
  async findByNameAny(rel){const t=await tokenR(),base=String(rel).replace(/\\/g,'/').split('/').pop(),q=s=>String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'"),NF=" and trashed=false and mimeType!='application/vnd.google-apps.folder'";
   const rq=async s=>{const r=await fetch(`${API}/files?q=${enc(s)}&fields=files(id,name,parents,webViewLink)&pageSize=25&orderBy=modifiedTime%20desc`,{headers:{Authorization:'Bearer '+t}});if(!r.ok){if(r.status===401||r.status===403){tokR=null;throw err('auth','Google did not allow reading your Drive files. The drive.readonly permission has to be added to the Google Cloud app (see README), then tap Settings, Allow access to my Drive files.')}throw err('http','Drive '+r.status)}return (await r.json()).files};
   let L=await rq("name='"+q(base)+"'"+NF);
   if(!L.length){const nz=s=>String(s).toLowerCase().replace(/\.[^.]+$/,'').replace(/[^a-z0-9]/g,''),stem=base.replace(/\.[^.]+$/,'');L=(await rq("name contains '"+q(stem)+"'"+NF)).filter(f=>nz(f.name)===nz(base))}
   return L},
  async folderPath(id){this._fp=this._fp||{};const out=[];let cur=id,n=0;while(cur&&n++<6){let f=this._fp[cur];if(!f){const i=await this.fileInfo(cur).catch(()=>null);f=this._fp[cur]=i?{name:i.name,parent:(i.parents||[])[0]||''}:{name:'…',parent:''}}out.unshift(f.name);cur=f.parent}return out.join(' / ')},
  async resolve(rel){let mm=/^drive:([^/]+)\//.exec(rel);
   if(mm){let parent='';try{parent=((await jq(`${API}/files/${mm[1]}?fields=parents`)).parents||[])[0]||''}catch(e){}return{link:'https://drive.google.com/file/d/'+mm[1]+'/view',parent}}
   let cache={};try{cache=JSON.parse(localStorage.getItem('rc2:lk'))||{}}catch(e){}if(cache[rel]&&cache[rel].id){try{const ci=await this.fileInfo(cache[rel].id);if(ci&&!ci.trashed)return cache[rel]}catch(e){}}
    try{const T=await this.findIn(rel);if(T.length&&(!T[0].approx||T.length===1)){const out={link:T[0].webViewLink,parent:(T[0].parents||[])[0]||'',id:T[0].id};cache[rel]=out;try{localStorage.setItem('rc2:lk',JSON.stringify(cache))}catch(e){}return out}}catch(e){if(e.code==='auth')throw e}
   const t=await tokenR(),base=String(rel).replace(/\\/g,'/').split('/').pop(),q=s=>String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'"),NF=" and trashed=false and mimeType!='application/vnd.google-apps.folder'";
   const rq=async s=>{const r=await fetch(`${API}/files?q=${enc(s)}&fields=files(id,name,parents,webViewLink)&pageSize=25&orderBy=modifiedTime%20desc`,{headers:{Authorization:'Bearer '+t}});if(!r.ok){if(r.status===401||r.status===403){tokR=null;throw err('auth','Google did not allow reading your Drive files. The drive.readonly permission has to be added to the Google Cloud app (see README), then tap Settings, Allow access to my Drive files.')}throw err('http','Drive '+r.status)}return (await r.json()).files};
   let L=await rq("name='"+q(base)+"'"+NF);
   if(!L.length){const nz=s=>String(s).toLowerCase().replace(/\.[^.]+$/,'').replace(/[^a-z0-9]/g,''),stem=base.replace(/\.[^.]+$/,'');L=(await rq("name contains '"+q(stem)+"'"+NF)).filter(f=>nz(f.name)===nz(base))}
   if(!L.length)throw err('http','That file was not found in your Google Drive ('+base+')');
   const out={link:L[0].webViewLink,parent:(L[0].parents||[])[0]||'',id:L[0].id};cache[rel]=out;try{localStorage.setItem('rc2:lk',JSON.stringify(cache))}catch(e){}return out},
  async putRoot(p,t){const m=await folders();if(!fid[p]){const r=await jq(`${API}/files?q=${enc("name='"+p+"' and '"+m['']+"' in parents and trashed=false")}&fields=files(id)&pageSize=5`);if(r.files.length)fid[p]=r.files[0].id}return this.put(p,t)},
  async libFolder(){if(lfd)return lfd;const m=await folders();const F="mimeType='application/vnd.google-apps.folder'";const r=await jq(`${API}/files?q=${enc("name='library' and '"+m['']+"' in parents and "+F+" and trashed=false")}&fields=files(id)&pageSize=5`);lfd=r.files.length?r.files[0].id:await mk('library',m['']);return lfd},
  async libList(){const f=await this.libFolder(),out=[];let pt='';lfid={};do{const r=await jq(`${API}/files?q=${enc("'"+f+"' in parents and trashed=false")}&fields=nextPageToken,files(id,name,modifiedTime)&pageSize=1000&orderBy=modifiedTime${pt?'&pageToken='+pt:''}`);for(const x of r.files){lfid[x.name]=x.id;out.push({name:x.name,modified:Date.parse(x.modifiedTime)})}pt=r.nextPageToken||''}while(pt);llisted=true;return out},
  async libGet(n){if(!llisted)await this.libList();if(!lfid[n])throw err('http','no such library file '+n,404);return (await api(`${API}/files/${lfid[n]}?alt=media`)).text()},
  async libPut(n,t,retry){if(!llisted)await this.libList();const f=await this.libFolder(),mime=n.endsWith('.json')?'application/json':'text/plain';
   if(lfid[n]){try{await api(`${UP}/files/${lfid[n]}?uploadType=media&fields=id`,{method:'PATCH',headers:{'Content-Type':mime+'; charset=UTF-8'},body:t});return}catch(e){if(e.status===404&&!retry){delete lfid[n];return this.libPut(n,t,1)}throw e}}
   const b='lb'+Math.random().toString(36).slice(2),body=`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({name:n,parents:[f]})}\r\n--${b}\r\nContent-Type: ${mime}; charset=UTF-8\r\n\r\n${t}\r\n--${b}--`;
   const r=await api(`${UP}/files?uploadType=multipart&fields=id`,{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+b},body});lfid[n]=(await r.json()).id},
  async libDel(n){if(!llisted)await this.libList();if(!lfid[n])return;try{await api(`${API}/files/${lfid[n]}`,{method:'DELETE'})}catch(e){if(e.status!==404)throw e}delete lfid[n]},
  async get(p){if(!fid[p])throw err('http','no such file '+p,404);return (await api(`${API}/files/${fid[p]}?alt=media`)).text()},
  async put(p,t,retry){const m=await folders(),[dir,name]=split(p),mime=p.endsWith('.json')?'application/json':p.endsWith('.csv')?'text/csv':'text/html';
   if(fid[p]){try{const r=await api(`${UP}/files/${fid[p]}?uploadType=media&fields=modifiedTime`,{method:'PATCH',headers:{'Content-Type':mime+'; charset=UTF-8'},body:t});const mt=Date.parse((await r.json()).modifiedTime);note('updated '+p+' ('+t.length+' chars)');return mt}catch(e){note('FAILED update '+p+': '+(e.message||e).toString().slice(0,120));if(e.status===404&&!retry){delete fid[p];return this.put(p,t,1)}throw e}}
   const b='cb'+Math.random().toString(36).slice(2),body=`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({name,parents:[m[dir]]})}\r\n--${b}\r\nContent-Type: ${mime}; charset=UTF-8\r\n\r\n${t}\r\n--${b}--`;
   const r=await api(`${UP}/files?uploadType=multipart&fields=id,modifiedTime`,{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+b},body}),j=await r.json();fid[p]=j.id;note('created '+p+' ('+t.length+' chars) id '+String(j.id).slice(0,6)+'\u2026 in folder '+String(m[dir]).slice(0,6)+'\u2026');return Date.parse(j.modifiedTime)},
  async del(p){if(!fid[p])return;try{await api(`${API}/files/${fid[p]}`,{method:'DELETE'})}catch(e){if(e.status!==404)throw e}delete fid[p]}}})();
const Drive=CFG.clientId?GoogleDrive:SimDrive;
const FS={},Q=[];let busy=false,stat='loading';
try{const c=JSON.parse(localStorage.getItem('rc2:c:'+dev));if(c){Object.assign(FS,c.F);Q.push(...c.Q)}}catch(e){}
const persist=()=>{try{localStorage.setItem('rc2:c:'+dev,JSON.stringify({F:FS,Q}))}catch(e){}};
const setStat=s=>{stat=s;const e=document.getElementById('sync');if(e)e.textContent=({synced:'\u25CF Synced'+(Drive===SimDrive?' (test)':''),signin:'\u25CB Tap here to sign in to Google Drive',loading:'Loading from Drive\u2026',saving:'Saving\u2026',offline:'\u25CB Offline, '+Q.length+' waiting to save',warn:'\u25B2 Synced, '+pullErr.length+' file(s) unreadable (tap for details)'})[s]||s;if(e)e.style.cursor='pointer';if(window.__rbReady&&typeof needWelcome==='function'&&needWelcome())renderWelcome();try{if(V&&V.page==='cheese')Cheese.refreshIfEmpty()}catch(e){}};
const isJ=p=>p.endsWith('.json');
const Store={get:p=>FS[p]?FS[p].v:undefined,keys:pre=>Object.keys(FS).filter(k=>k.startsWith(pre)),
 put(p,v){FS[p]={v,m:Date.now()};const i=Q.findIndex(q=>q.p===p);if(i>=0)Q.splice(i,1);Q.push({p,op:'put'});persist();flushQ();catHook(p)},
 del(p){delete FS[p];const i=Q.findIndex(q=>q.p===p);if(i>=0)Q.splice(i,1);Q.push({p,op:'del'});persist();flushQ();catHook(p)}};
async function flushQ(){if(busy)return;busy=true;if(Drive.warm)Drive.warm();try{while(Q.length){setStat('saving');const q=Q[0];if(q.op==='put'){const e=FS[q.p];if(e){const m=await Drive.put(q.p,isJ(q.p)?JSON.stringify(e.v):e.v);if(FS[q.p]===e)e.m=m}}else await Drive.del(q.p);const i=Q.indexOf(q);if(i>=0)Q.splice(i,1);persist()}setStat('synced')}catch(e){setStat(e&&e.code==='auth'?'signin':'offline')}busy=false}
let pullErr=[],pullAt=0;
let pullProg='';
async function pull(){try{const L=await Drive.list(),seen={};let ch=false;pullErr=[];
 const todo=[];for(const f of L){seen[f.path]=1;if(f.path==='catalogue.csv'||f.path==='originals.csv')continue;if(Q.some(q=>q.p===f.path))continue;const c=FS[f.path];if(!c||c.m<f.modified)todo.push(f)}
 let done=0,fatal=null;const total=todo.length,upd=()=>{pullProg=total?' ('+done+' of '+total+')':'';const e=document.getElementById('sync');if(e&&stat==='loading')e.textContent='Loading from Drive\u2026'+pullProg};upd();
 let lastR=0;
 const one=async f=>{try{const t=await Drive.get(f.path);FS[f.path]={v:isJ(f.path)?JSON.parse(t):t,m:f.modified};ch=true}catch(e){if(e&&e.code==='auth'){fatal=e;return}pullErr.push(f.path+': '+(e&&e.message||e))}done++;upd();
  if(ch&&Date.now()-lastR>2500&&typeof load==='function'&&!dirty&&!(V&&V.edit)){lastR=Date.now();try{persist();await load();render()}catch(x){}}};
 const q=todo.slice();await Promise.all([0,1,2,3].map(async()=>{while(q.length&&!fatal){await one(q.shift())}}));
 pullProg='';if(fatal)throw fatal;
 for(const p of Object.keys(FS))if(!seen[p]&&!Q.some(q=>q.p===p)&&Date.now()-(FS[p].m||0)>6e5){delete FS[p];ch=true}persist();pullAt=Date.now();if(stat!=='saving')setStat(pullErr.length?'warn':'synced');return ch}catch(e){setStat(e&&e.code==='auth'?'signin':'offline');return false}}

Store.putMany=function(puts,dels){dels.forEach(p=>{delete FS[p];const i=Q.findIndex(q=>q.p===p);if(i>=0)Q.splice(i,1);Q.push({p,op:'del'})});puts.forEach(([p,v])=>{FS[p]={v,m:Date.now()};const i=Q.findIndex(q=>q.p===p);if(i>=0)Q.splice(i,1);Q.push({p,op:'put'})});persist();flushQ();if(puts.length||dels.length)catHook('recipes/')};
/* ---- catalogue.csv and originals.csv: one row per recipe/note and one per original file, so everything can be found without opening each recipe ---- */
const csvCell = v => { const x = String(v == null ? '' : v); return /[",\r\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
const csvText = rows => '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
const srcParts = v => { const x = String(v || '').trim(), m = /^drive:([^/]+)\/(.*)$/.exec(x); return m ? { kind: 'by ID', id: m[1], name: m[2] } : x ? { kind: 'name only', id: '', name: x } : { kind: 'none', id: '', name: '' }; };
const driveUrl = id => id ? 'https://drive.google.com/file/d/' + id + '/view' : '';
function catalogueRows() {
  const st = buildState(), tabName = id => COLL_NAME[id] || id;
  const rows = [['Type', 'ID', 'Name', 'Tab', 'Category', 'Favourite', 'Source', 'Source file ID', 'Source file name', 'Source URL', 'Updated']];
  st.recipes.map(r => ({ r, t: tabName(collOf(r)) })).sort((a, b) => a.t.localeCompare(b.t) || String(a.r.category || '').localeCompare(String(b.r.category || '')) || byName(a.r, b.r))
    .forEach(({ r, t }) => { const p = srcParts(r.source); rows.push(['recipe', r.id, r.name, t, r.category || '', r.favorite ? 'yes' : '', p.kind, p.id, p.name, driveUrl(p.id), r.updated_at || '']); });
  st.notes.forEach(n => { const p = srcParts(n.file_path); rows.push(['note', n.id, n.title, 'Notes', n.kind || '', '', p.kind, p.id, p.name, driveUrl(p.id), n.updated_at || '']); });
  return rows;
}
let catT = null, catBusy = false;
const catHash = x => { let h = 5381; for (let i = 0; i < x.length; i++) h = ((h << 5) + h + x.charCodeAt(i)) | 0; return String(h); };
function catHook(p) { if (/^(recipes|notes)\//.test(p)) scheduleCatalogue(); }
function scheduleCatalogue(ms) { if (Drive === SimDrive || !Drive.putRoot) return; clearTimeout(catT); catT = setTimeout(() => writeCatalogue(false), ms == null ? 8000 : ms); }
async function writeCatalogue(force) {
  if (Drive === SimDrive || !Drive.putRoot || catBusy || !S) return false;
  if (Q.length || busy) { scheduleCatalogue(4000); return false; }
  const d = Drive.diag ? Drive.diag() : {}; if (!force && !d.signed) return false;
  catBusy = true;
  try {
    const t = csvText(catalogueRows()), h = catHash(t); let last = ''; try { last = localStorage.getItem('rc2:cat'); } catch (e) {}
    if (!force && last === h) return false;
    await Drive.putRoot('catalogue.csv', t);
    try { localStorage.setItem('rc2:cat', h); } catch (e) {}
    return true;
  } catch (e) { return false; } finally { catBusy = false; }
}
async function writeOriginals() {   // needs the Drive read permission (the same one Check source files uses)
  if (!Drive.treeFiles || !Drive.putRoot) throw new Error('Not available in test mode');
  const files = await Drive.treeFiles(), st = buildState(), use = {}, nm = {};
  const add = (v, label) => { const p = srcParts(v); if (p.id) { (use[p.id] = use[p.id] || []).push(label); nm[p.id] = p.name; } };
  st.recipes.forEach(r => add(r.source, r.name)); st.notes.forEach(n => add(n.file_path, n.title + ' (note)'));
  const rows = [['File ID', 'File name', 'Folder', 'Used by (count)', 'Used by', 'Link']], inTree = new Set(files.map(f => f.id));
  files.slice().sort((a, b) => (a.path + '/' + a.name).localeCompare(b.path + '/' + b.name)).forEach(f => { const u = use[f.id] || []; rows.push([f.id, f.name, String(f.path).replace(/^Recipe Book Data \/ /, ''), u.length, u.join('; '), driveUrl(f.id)]); });
  Object.keys(use).filter(id => !inTree.has(id)).forEach(id => rows.push([id, nm[id], '(outside the files folder)', use[id].length, use[id].join('; '), driveUrl(id)]));
  await Drive.putRoot('originals.csv', csvText(rows));
  return { files: files.length, unused: rows.slice(1).filter(r => !r[3]).length, outside: rows.slice(1).filter(r => r[2] === '(outside the files folder)').length };
}
/* ---- Drive status window ---- */
function showDiag() {
  const d = Drive.diag ? Drive.diag() : {}, g = d.dg;
  const cnt = pre => Store.keys(pre).filter(p => p.endsWith('.json')).length;
  const t = ['Recipe Book v' + VERSION,
    'Signed in: ' + (Drive === SimDrive ? 'test mode (no Drive)' : d.signed ? 'yes (token valid for about ' + d.mins + ' min)' : 'no / token expired'),
    'Sign-in kept on this device: ' + (Drive === SimDrive ? 'n/a' : (d.saved ? 'yes' : 'no') + ', Google account remembered: ' + (d.hint ? 'yes' : 'no')),
    'Last Drive refresh: ' + (pullAt ? new Date(pullAt).toLocaleTimeString('en-GB') : 'none yet'), '',
    'Folders the app reads:', ...(g ? g.folders.map(x => '  ' + x) : ['  (not read yet)']), '',
    'Files found in Drive per folder: ' + (g ? JSON.stringify(g.counts) : '-'),
    'Held on this device: ' + cnt('recipes/') + ' recipes, ' + cnt('notes/') + ' notes, ' + cnt('reference/') + ' reference tables', '',
    'Waiting to save: ' + Q.length, '', 'Recent uploads and sign-ins this session:',
    ...(d.wlog && d.wlog.length ? d.wlog.map(x => '  ' + x) : ['  none since the page opened']),
    'Files that could not be read: ' + (pullErr.length ? '' : 'none'), ...pullErr.map(x => '  ' + x)].join('\n');
  const o = document.createElement('div'); o.className = 'overlay';
  o.innerHTML = '<div class="modal" style="max-width:640px"><h3>Drive status</h3><pre style="white-space:pre-wrap;font:12px/1.4 ui-monospace,Consolas,monospace;margin:0 0 10px;max-height:60vh;overflow:auto"></pre><div class="row"><button class="btn primary" id="dgc">Close</button><button class="btn" id="dgy">Copy</button><button class="btn" id="dgr">Refresh now</button></div></div>';
  o.querySelector('pre').textContent = t; document.body.appendChild(o);
  o.querySelector('#dgc').onclick = () => o.remove();
  o.querySelector('#dgy').onclick = () => { try { navigator.clipboard.writeText(t); } catch (e) {} };
  o.querySelector('#dgr').onclick = async () => { o.remove(); await syncNow(); showDiag(); };
}

/* ---- the recipe database, kept as small JSON files in the store ---- */
const VALID_TAB = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const KINDSET = new Set(['meat', 'salt', 'cure', 'cure2', 'saltpetre', 'saltmix', 'other']);
const pad2 = n => String(n).padStart(2, '0');
const nowStr = () => { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()); };
let idSeq = 0;
const newId = () => Date.now() * 10 + (idSeq++ % 10);
const byName = (a, b) => String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'base' });
const recPath = id => 'recipes/' + id + '.json', notePath = id => 'notes/' + id + '.json', refPath = id => 'reference/' + id + '.json';
const allRecipes = () => Store.keys('recipes/').filter(p => p.endsWith('.json')).map(p => Store.get(p)).filter(r => r && r.name);

function normRecipe(r) {
  r.name = String(r.name || '').trim();
  if (!r.name) throw new Error('the recipe needs a name');
  r.category = String(r.category || '').trim();
  if (!VALID_TAB.test(r.collection || '')) r.collection = 'sausage';
  r.source = String(r.source || '').trim();
  if (!['fresh', 'cured', 'dry', 'none'].includes(r.salt_class)) r.salt_class = 'fresh';
  if (r.salt_basis !== 'total') r.salt_basis = 'meat';
  if (r.collection !== 'sausage') r.salt_class = 'none';
  r.cure_method = ['mixed', 'dry', 'brine'].includes(r.cure_method) ? r.cure_method : '';
  if (r.ai_fill && typeof r.ai_fill === 'object') { const a = {}; ['method', 'category', 'origin', 'main'].forEach(k => { if (r.ai_fill[k]) a[k] = r.ai_fill[k]; }); r.ai_fill = Object.keys(a).length ? a : undefined; } else delete r.ai_fill;
  if (typeof DP !== 'undefined') { const dp = DP.clean(r.dp); if (dp) r.dp = dp; else delete r.dp; }
  r.origin = String(r.origin || '').trim(); r.main = String(r.main || '').trim();
  r.book = String(r.book || '').trim(); r.page = String(r.page || '').trim(); r.book_title = r.book ? String(r.book_title || '').trim() : '';
  r.ref = r.ref || ''; r.notes = r.notes || ''; r.method = r.method || ''; r.favorite = !!r.favorite;
  { const cp = r.cure_plan || {}; r.cure_plan = { weigh: String(cp.weigh || '').trim(), turn: String(cp.turn || '').trim(), ready: String(cp.ready || '').trim() }; }
  r.cured = !!r.cured; r.cured_pct = (r.cured_pct != null && isFinite(+r.cured_pct) && +r.cured_pct > 0 && +r.cured_pct <= 100) ? +r.cured_pct : 70;
  const out = [];
  for (const i0 of (r.ingredients || [])) {
    const i = {
      grp: String(i0.grp || '').trim(), name: String(i0.name || '').trim(), unit: String(i0.unit || '').trim(), note: String(i0.note || '').trim(),
      amount: (i0.amount === null || i0.amount === undefined || i0.amount === '' || !isFinite(+i0.amount)) ? null : +i0.amount,
      kind: KINDSET.has(i0.kind) ? i0.kind : 'other', salt_frac: null, fat_frac: null
    };
    if (i0.ai && typeof i0.ai === 'object') i.ai = { at: String(i0.ai.at || ''), why: String(i0.ai.why || '') };
    if (i0.rec != null && i0.rec !== '' && isFinite(+i0.rec)) { i.rec = +i0.rec; i.unit = i0.unit === 'g' ? 'g' : 'batch'; i.follow = i.unit === 'batch' && !!i0.follow;   /* 5.19.2: or by weight in g */ i.kind = 'other'; if (i.amount == null) i.amount = 1; }   // 5.17.0: a recipe used as an ingredient
    if (!i.name && i.amount === null && !i.note) continue;
    if (!i.name) i.name = '(unnamed)';
    if (i.kind === 'saltmix' && i0.salt_frac !== null && i0.salt_frac !== undefined && isFinite(+i0.salt_frac)) i.salt_frac = +i0.salt_frac;
    if (i0.fat_frac !== null && i0.fat_frac !== undefined && isFinite(+i0.fat_frac) && +i0.fat_frac >= 0 && +i0.fat_frac <= 1) i.fat_frac = +i0.fat_frac;
    out.push(i);
  }
  r.ingredients = out;
  return r;
}
const publicRecipe = r => { const c = clone(r); delete c.versions; delete c.deleted; delete c.created_at; return c; };
function checkName(r, id) {
  const n = r.name.toLowerCase();
  if (allRecipes().some(x => x.id !== id && String(x.name).toLowerCase() === n)) throw new Error('a recipe with that name already exists (it may be in the Trash)');
}
function buildState() {
  const all = allRecipes();
  const refs = Store.keys('reference/').filter(p => p.endsWith('.json')).map(p => Store.get(p)).filter(t => t && t.name).sort((a, b) => (a.pos - b.pos) || (a.id - b.id));
  const notes = Store.keys('notes/').filter(p => p.endsWith('.json')).map(p => Store.get(p)).filter(n => n && n.title)
    .sort((a, b) => String(a.kind).localeCompare(String(b.kind), undefined, { sensitivity: 'base' }) || String(a.title).localeCompare(String(b.title), undefined, { sensitivity: 'base' }));
  return {
    recipes: all.filter(r => !r.deleted).sort(byName).map(publicRecipe),
    trash: all.filter(r => r.deleted).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))).map(r => ({ id: r.id, name: r.name, category: r.category, updated_at: r.updated_at })),
    ref_tables: refs.map(t => ({ id: t.id, name: t.name, columns: t.columns || [], rows: t.rows || [], note: t.note || '' })),
    settings: Object.assign({}, Store.get('settings.json') || {}),
    notes: notes.map(n => ({ id: n.id, title: n.title, kind: n.kind, body: n.body || '', file_path: n.file_path || '', updated_at: n.updated_at || '' })),
    pate_log: [], files_root: '', files_root_ok: true, smart: { has_key: false }, smart_model: '',
    info: { version: VERSION, notice: '' }
  };
}
const cleanRel = p => String(p || '').trim().replace(/^"+|"+$/g, '').replace(/\\/g, '/');
const pendingFiles = {};

function saveRecipeNew(body) {
  const r = normRecipe(clone(body)); checkName(r, 0);
  r.id = newId(); r.created_at = r.updated_at = nowStr(); r.deleted = false; r.versions = [];
  Store.put(recPath(r.id), r); return publicRecipe(r);
}
function saveRecipeUpdate(id, body, snapshot) {
  const old = Store.get(recPath(id)); if (!old) throw new Error('that recipe no longer exists');
  const r = normRecipe(clone(body)); checkName(r, id);
  r.id = id; r.created_at = old.created_at; r.deleted = !!old.deleted; r.versions = (old.versions || []).slice();
  if (snapshot) { const snap = publicRecipe(old); r.versions.push({ id: newId(), saved_at: nowStr(), snapshot: snap }); while (r.versions.length > 25) r.versions.shift(); }
  r.updated_at = nowStr();
  Store.put(recPath(id), r); return publicRecipe(r);
}
function setDeleted(id, del) {
  const r = Store.get(recPath(id)); if (!r) throw new Error('that recipe no longer exists');
  const c = clone(r); c.deleted = del; c.updated_at = nowStr(); Store.put(recPath(id), c);
}
function saveSettings(patch) { const s = Object.assign({}, Store.get('settings.json') || {}, patch); Store.put('settings.json', s); }

function exportData() {
  const st = buildState(), s = clone(st.settings);
  return { format: 'SausageBook export', version: VERSION, exported_at: nowStr(), recipes: st.recipes, ref_tables: st.ref_tables, settings: s, notes: st.notes, pate_log: [] };
}
/* Replace everything with the contents of an export file (from this app or from Recipe Book 2.x on Windows). */
function importAll(ex) {
  if (!ex || (ex.format !== 'SausageBook export' && ex.format !== 'RecipeBook export')) throw new Error('this is not a Recipe Book export file');
  const del = [], put = [], skipped = { cheese: 0 };
  const hasCheese = (ex.recipes || []).some(r => (r.collection || '') === 'cheese');
  Store.keys('recipes/').filter(p => hasCheese || (Store.get(p) || {}).collection !== 'cheese').concat(Store.keys('notes/'), Store.keys('reference/')).forEach(p => del.push(p));
  const seen = new Set(), used = new Set();
  const uid = want => { let i = (typeof want === 'number' && want > 0 && !used.has(want)) ? want : newId(); while (used.has(i)) i = newId(); used.add(i); return i; };
  const t = nowStr();
  for (const r0 of (ex.recipes || [])) {
    const r = normRecipe(clone(r0)); const k = r.name.toLowerCase(); if (seen.has(k)) continue; seen.add(k);
    r.id = uid(r0.id); r.created_at = t; r.updated_at = r0.updated_at || t; r.deleted = false; r.versions = [];
    put.push([recPath(r.id), r]);
  }
  (ex.ref_tables || []).forEach((rt, i) => { const id = uid(rt.id); put.push([refPath(id), { id, pos: i, name: rt.name, columns: rt.columns || [], rows: rt.rows || [], note: rt.note || '' }]); });
  const addNote = n => { const id = uid(n.id); put.push([notePath(id), { id, title: String(n.title || '').trim() || '(untitled)', kind: String(n.kind || '').trim() || 'Notes', body: n.body || '', file_path: cleanRel(n.file_path), updated_at: n.updated_at || t }]); };
  (ex.notes || []).forEach(addNote);
  (ex.pate_log || []).forEach(p => addNote({ title: 'Pâté log: ' + [p.date, p.pate].filter(Boolean).join(' '), kind: 'Logs & workbooks',
    body: [p.source && 'Recipe source: ' + p.source, p.score && 'Result: ' + p.score + '/10', p.observations && 'Observations:\n' + p.observations, p.mistakes && 'Mistakes:\n' + p.mistakes, p.improvements && 'Improvements for next time:\n' + p.improvements].filter(Boolean).join('\n\n') }));
  const st = clone(ex.settings || {});
  ['seeded', 'shortcut_done', 'content_v2', 'files_root', 'smart_import', 'smart_model'].forEach(k => delete st[k]);
  if (Array.isArray(st.tabs)) st.tabs = st.tabs.filter(x => x.id !== 'cheese');
  if (st.categories && st.categories.cheese) delete st.categories.cheese;
  put.push(['settings.json', st]);
  Store.putMany(put, del);
  return { recipes: put.filter(x => x[0].startsWith('recipes/')).length, notes: put.filter(x => x[0].startsWith('notes/')).length, skipped };
}

async function api(method, path, body) {
  const [p, qs] = path.split('?'), q = new URLSearchParams(qs || ''), a = p.split('/').filter(Boolean).slice(1), num = a[1] !== undefined && /^\d+$/.test(a[1]), id = num ? +a[1] : 0, sub = num ? a[2] : a[1];
  const key = method + ' ' + a[0] + (sub ? '/' + sub : '');
  switch (key) {
    case 'GET state': return buildState();
    case 'POST recipes': return saveRecipeNew(body);
    case 'PUT recipes': return saveRecipeUpdate(id, body, true);
    case 'DELETE recipes': if (q.get('purge') === '1') Store.del(recPath(id)); else setDeleted(id, true); return { ok: true };
    case 'POST recipes/undelete': setDeleted(id, false); return { ok: true };
    case 'GET recipes/versions': {
      const r = Store.get(recPath(id)); if (!r) throw new Error('not found');
      return (r.versions || []).slice().reverse().map(v => ({ id: v.id, saved_at: v.saved_at, name: v.snapshot.name + ' (' + v.snapshot.ingredients.length + ' ingredients)' }));
    }
    case 'POST versions/restore': {
      for (const r of allRecipes()) { const v = (r.versions || []).find(x => x.id === id); if (v) return saveRecipeUpdate(r.id, v.snapshot, true); }
      throw new Error('that version is no longer available');
    }
    case 'POST ref_tables': case 'PUT ref_tables': {
      const t = clone(body); t.name = String(t.name || '').trim(); if (!t.name) throw new Error('the table needs a name');
      const tabs = Store.keys('reference/').map(k => Store.get(k)).filter(Boolean);
      if (tabs.some(x => x.id !== id && String(x.name).toLowerCase() === t.name.toLowerCase())) throw new Error('a table with that name already exists');
      const old = id ? Store.get(refPath(id)) : null, nid = id || newId();
      Store.put(refPath(nid), { id: nid, pos: old ? old.pos : (tabs.reduce((m, x) => Math.max(m, x.pos || 0), 0) + 1), name: t.name, columns: t.columns || [], rows: t.rows || [], note: t.note || '' });
      return { id: nid };
    }
    case 'DELETE ref_tables': Store.del(refPath(id)); return { ok: true };
    case 'PUT settings': saveSettings(body); return { ok: true };
    case 'POST notes': case 'PUT notes': {
      const n = clone(body); n.title = String(n.title || '').trim(); if (!n.title) throw new Error('the note needs a title');
      const nid = id || newId();
      const out = { id: nid, title: n.title, kind: String(n.kind || '').trim() || 'Notes', body: n.body || '', file_path: cleanRel(n.file_path), updated_at: nowStr() };
      Store.put(notePath(nid), out); return out;
    }
    case 'DELETE notes': Store.del(notePath(id)); return { ok: true };
    case 'POST categories': {
      const req = body, from = String(req.from || '').trim(), to = String(req.to || '').trim(), tab = req.collection;
      if (!VALID_TAB.test(tab || '')) throw new Error('unknown tab');
      const st = Store.get('settings.json') || {}, lists = clone(st.categories || {}); let l = lists[tab] || [];
      const same = (x, y) => x.toLowerCase() === y.toLowerCase(), has = (li, s) => li.some(x => same(x, s)), drop = (li, s) => li.filter(x => !same(x, s));
      const move = (f, t2) => allRecipes().filter(r => r.collection === tab && r.category === f).forEach(r => { const c = clone(r); c.category = t2; c.updated_at = nowStr(); Store.put(recPath(r.id), c); });
      if (req.action === 'rename') {
        if (!from || !to) throw new Error('the category needs a name');
        move(from, to); const had = has(l, from); l = drop(l, from); if (had && !has(l, to)) l.push(to);
      } else if (req.action === 'delete') {
        if (!from) throw new Error('choose a category'); move(from, to); l = drop(l, from);
      } else if (req.action === 'add') {
        if (!to) throw new Error('the category needs a name'); if (!has(l, to)) l.push(to);
      } else throw new Error('unknown action');
      lists[tab] = l; saveSettings({ categories: lists }); return { ok: true };
    }
    case 'POST tabs/delete': {
      if (body.id === 'sausage' || body.id === 'notes') throw new Error('that tab cannot be deleted');
      if (!VALID_TAB.test(body.id || '') || !VALID_TAB.test(body.to || '') || body.id === body.to) throw new Error('choose another tab to move the recipes to');
      allRecipes().filter(r => r.collection === body.id).forEach(r => { const c = clone(r); c.collection = body.to; c.updated_at = nowStr(); Store.put(recPath(r.id), c); });
      const st = Store.get('settings.json') || {}, lists = clone(st.categories || {}); delete lists[body.id];
      saveSettings({ tabs: body.tabs, categories: lists }); return { ok: true };
    }
    case 'POST import': importAll(body); return buildState();
    case 'POST backup': return { file: '' };
    case 'POST import/keep': {
      const f = pendingFiles[body.token]; if (!f) throw new Error('that import has expired; import the file again');
      if (f.src) return { source: f.src };
      if (Drive === SimDrive) { f.src = 'Imported recipes/' + f.file.name; return { source: f.src }; }
      const j = await Drive.putBlob(f.file.name, f.file, f.file.type); f.src = 'drive:' + j.id + '/' + f.file.name; return { source: f.src };
    }
  }
  throw new Error('That action is not available in this version (' + method + ' ' + path + ')');
}
async function storeSourceFile(file) {   // keep a copy in Drive (Recipe Book Data/files) and return the source value that points at it by ID
  if (Drive === SimDrive) return 'Imported recipes/' + file.name;
  const j = await Drive.putBlob(file.name, file, file.type); return 'drive:' + j.id + '/' + file.name;
}
const SRC_ORDER = ['error', 'notfound', 'missing', 'trashed', 'several', 'maybe', 'none', 'byname', 'ok'];
const SRC_LABEL = { error: 'Could not check', notfound: 'Not found in Drive', missing: 'Linked file is gone', trashed: 'Linked file is in the Bin', several: 'Found in several places', maybe: 'Possible match (please check)', byname: 'Found by name (fine)', ok: 'Linked by ID', none: 'No source file' };
const closestNames = (rel, files) => {
  const tok = x => String(x).toLowerCase().replace(/\.[^.]+$/, '').split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1), want = tok(String(rel).replace(/\\/g, '/').split('/').pop());
  if (!want.length) return [];
  return files.map(f => ({ f, n: tok(f.name).filter(w => want.includes(w)).length })).filter(x => x.n >= Math.min(2, want.length)).sort((a, b) => b.n - a.n).slice(0, 3).map(x => x.f.path + ' / ' + x.f.name);
};
async function showDriveScan() {
  if (!Drive.treeFiles) return toast('This needs the Google Drive connection (not available in test mode)', true);
  const o = document.createElement('div'); o.className = 'overlay';
  o.innerHTML = '<div class="modal wide"><h3>What the app can see in Recipe Book Data</h3><div class="pop-body" style="max-height:62vh;overflow:auto"><p class="muted">Reading your Drive…</p></div><div class="row"><button class="btn small" id="ds-copy" hidden>Copy list</button><button class="btn primary" id="ds-close">Close</button></div></div>';
  const onKey = ev => { if (ev.key === 'Escape') close(); }, close = () => { o.remove(); document.removeEventListener('keydown', onKey); };
  o.addEventListener('mousedown', ev => { if (ev.target === o) close(); }); o.querySelector('#ds-close').onclick = close; document.addEventListener('keydown', onKey); document.body.appendChild(o);
  try {
    Drive._tree = null; const files = await Drive.treeFiles(), inf = Drive._treeInfo || {};
    if (!o.isConnected) return;
    const rows = files.slice().sort((a, b) => (a.path + a.name).localeCompare(b.path + b.name));
    o.querySelector('.pop-body').innerHTML = '<p>Recipe Book v' + esc(VERSION) + '. Found <b>' + (inf.roots || 0) + '</b> folder(s) called “Recipe Book Data”, <b>' + (inf.filesFolders || 0) + '</b> “files” folder(s) inside, <b>' + (inf.folders || []).length + '</b> sub-folder(s) and <b>' + files.length + '</b> file(s).</p>' +
      ((inf.roots || 0) === 0 ? '<p>No folder called “Recipe Book Data” is visible to this Google account. If the files are in your Drive, check you are signed in to the same Google account as the app’s data (Settings → Drive &amp; data).</p>' : (inf.filesFolders || 0) === 0 ? '<p>“Recipe Book Data” has no folder called “files” in it.</p>' : '') +
      '<input id="ds-q" placeholder="Type part of a file name to test" style="width:100%;margin:6px 0"><div style="max-height:44vh;overflow:auto"><table><thead><tr><th>Folder</th><th>File</th></tr></thead><tbody id="ds-body"></tbody></table></div>';
    const draw = q => { const w = String(q || '').toLowerCase().trim(); o.querySelector('#ds-body').innerHTML = rows.filter(x => !w || (x.path + ' ' + x.name).toLowerCase().includes(w)).slice(0, 400).map(x => '<tr><td class="muted">' + esc(x.path) + '</td><td>' + esc(x.name) + '</td></tr>').join(''); };
    draw(''); o.querySelector('#ds-q').oninput = e => draw(e.target.value);
    const cp = o.querySelector('#ds-copy'); cp.hidden = false; cp.onclick = async () => { try { await navigator.clipboard.writeText(rows.map(x => x.path + '\t' + x.name).join('\n')); toast('List copied'); } catch (e) { toast('Could not copy: ' + e.message, true); } };
  } catch (e) { if (o.isConnected) o.querySelector('.pop-body').innerHTML = '<p>' + esc(e.message || String(e)) + '</p>'; }
}
async function checkSources() {
  if (!Drive.fileInfo) return toast('Checking source files needs the Google Drive connection (not available in test mode)', true);
  const o = document.createElement('div'); o.className = 'overlay';
  o.innerHTML = '<div class="modal wide"><h3>Source files <span class="muted" style="font-size:.6em">v' + esc(VERSION) + '</span></h3><div class="pop-body"><p class="muted" id="sc-prog">Reading your Drive folder…</p></div><div class="row"><button class="btn small" id="sc-copy" hidden>Copy report</button><button class="btn primary" id="sc-close">Close</button></div></div>';
  const onKey = ev => { if (ev.key === 'Escape') close(); }, close = () => { o.remove(); document.removeEventListener('keydown', onKey); };
  o.addEventListener('mousedown', ev => { if (ev.target === o) close(); }); o.querySelector('#sc-close').onclick = close; document.addEventListener('keydown', onKey); document.body.appendChild(o);
  const recs = S.recipes.slice().concat((S.notes || []).filter(n => String(n.file_path || '').trim()).map(n => ({ id: n.id, name: n.title, source: n.file_path, isNote: true }))).sort((a, b) => String(a.name).localeCompare(String(b.name))), rows = [];
  let done = 0, fatal = '', tmap = null;
  Drive._tree = null;
  /* One listing of the files folder tells us which ID links are fine, so most items need no separate Drive call. */
  try { const tf = await Drive.treeFiles(); tmap = new Map(tf.map(f => [f.id, f])); } catch (e) { if (e.code === 'auth' || /allow reading/i.test(e.message || '')) fatal = e.message || String(e); }
  const where = f => f.path ? String(f.path).replace(/^Recipe Book Data \/ /, '') : '';
  const candOf = async f => ({ id: f.id, name: f.name, where: f.path ? where(f) : (f.parents && f.parents[0] ? await Drive.folderPath(f.parents[0]) : 'My Drive') });
  const one = async r => {
    const src = String(r.source || '').trim(), row = { r, src, st: 'none', where: '', id: '', fname: '', cands: [] };
    try {
      let m;
      if (!src) row.st = 'none';
      else if ((m = /^drive:([^/]+)\//.exec(src))) {
        const hit = tmap && tmap.get(m[1]);
        if (hit) { row.st = 'ok'; row.where = where(hit); }
        else {
          const i = await Drive.fileInfo(m[1]);
          if (!i) { row.st = 'missing'; row.where = 'The linked file no longer exists in Drive.'; } else if (i.trashed) { row.st = 'trashed'; row.where = 'The linked file is in the Bin.'; } else { row.st = 'ok'; row.where = (i.parents && i.parents[0]) ? await Drive.folderPath(i.parents[0]) : 'My Drive'; }
          if (row.st === 'missing' || row.st === 'trashed') {   // is there a live file with the same name to switch to?
            const nm = src.replace(/^drive:[^/]+\//, '');
            if (nm) { const L2 = (await Drive.findByName(nm)).filter(f => f.id !== m[1]); if (L2.length) { row.cands = await Promise.all(L2.slice(0, 6).map(candOf)); row.where += ' A file with this name is still in Drive: choose it below.'; } else row.where += ' No other file with this name was found.'; }
          }
        }
      } else if (/^Imported recipes\//.test(src)) row.st = 'none';
      else {
        const L = await Drive.findByName(src);
        if (!L.length) { row.st = 'notfound'; try { const cl = closestNames(src, await Drive.treeFiles()); row.where = (Drive._treeErr ? 'Folder search failed: ' + Drive._treeErr + '. ' : '') + (cl.length ? 'Closest in Recipe Book Data: ' + cl.join('  |  ') : (Drive._treeInfo ? 'Nothing similar in Recipe Book Data (' + Drive._treeInfo.count + ' files seen)' : '')); } catch (e) { row.where = e.message || ''; } }
        else {
          row.id = L[0].id; row.fname = L[0].name; row.cands = await Promise.all(L.slice(0, 6).map(candOf));
          row.st = L[0].approx ? (L.length === 1 ? 'maybe' : 'several') : (L.length === 1 ? 'byname' : 'several');
          row.where = row.cands.slice(0, 3).map(c => c.where + ' / ' + c.name).join('  |  ') + (L.length > 3 ? '  | …' : '');
        }
      }
    } catch (e) { if (e.code === 'auth' || /allow reading/i.test(e.message || '')) fatal = e.message; row.st = 'error'; row.where = e.message || String(e); }
    rows.push(row); done++; const pg = o.querySelector('#sc-prog'); if (pg) pg.textContent = 'Checking ' + done + ' of ' + recs.length + '…';
  };
  if (!fatal) { const queue = recs.slice(); await Promise.all([0, 1, 2, 3].map(async () => { while (queue.length && !fatal) await one(queue.shift()); })); }
  if (!o.isConnected) return;
  if (fatal) { o.querySelector('.pop-body').innerHTML = '<p>' + esc(fatal) + '</p>'; return; }
  rows.sort((a, b) => SRC_ORDER.indexOf(a.st) - SRC_ORDER.indexOf(b.st) || String(a.r.name).localeCompare(String(b.r.name)));
  const cnt = {}; rows.forEach(x => cnt[x.st] = (cnt[x.st] || 0) + 1);
  const ATT = ['error', 'notfound', 'missing', 'trashed', 'several', 'maybe'], attn = rows.filter(x => ATT.includes(x.st)), byn = rows.filter(x => x.st === 'byname'), nos = rows.filter(x => x.st === 'none' && !x.r.isNote);
  const pl = (n, w) => n + ' ' + w + (n === 1 ? '' : 's'), tabOf = r => r.isNote ? '📝 Notes' : ((COLLS.find(c => c[0] === collOf(r)) || [])[1] || '');
  const key = x => x.r.id + (x.r.isNote ? 'n' : 'r');
  const tr = (x, first) => '<tr><td>' + first + '</td><td>' + esc(x.r.name) + '</td><td class="muted">' + esc(tabOf(x.r)) + '</td><td class="muted">' + esc(linkName(x.src)) + '</td><td>' + esc(SRC_LABEL[x.st]) + '</td><td class="muted">' + esc(x.where) + '</td></tr>';
  const head = '<thead><tr><th></th><th>Recipe</th><th>Tab</th><th>Source</th><th>Status</th><th>Where</th></tr></thead>';
  const pickCell = x => ['several', 'maybe', 'missing', 'trashed'].includes(x.st) && x.cands.length
    ? (x.st === 'missing' || x.st === 'trashed' ? '<div class="muted">' + esc(x.where) + '</div>' : '') + '<select class="sc-cand" data-k="' + key(x) + '" style="width:auto;max-width:340px">' + x.cands.map((c, i) => '<option value="' + i + '">' + esc(c.where + ' / ' + c.name) + '</option>').join('') + '</select> <button class="btn small sc-pick" data-k="' + key(x) + '" type="button">Link this one</button>'
    : '<span class="muted">' + esc(x.where) + '</span>';
  const sum = [(cnt.ok || 0) + ' of ' + rows.length + ' items are linked by ID and open directly.', byn.length ? pl(byn.length, 'item') + ' found by name (one tap links them by ID).' : '', attn.length ? '<b>' + pl(attn.length, 'item') + ' need a decision.</b>' : (byn.length ? '' : '<b>Nothing needs your attention.</b>'), nos.length ? pl(nos.length, 'recipe') + (nos.length === 1 ? ' has' : ' have') + ' no source file.' : ''].filter(Boolean).join(' ');
  const body = o.querySelector('.pop-body');
  body.innerHTML = '<p>' + sum + '</p>' +
    (byn.length ? '<p><button class="btn primary" id="sc-linkall" type="button">Link all ' + byn.length + ' found-by-name file' + (byn.length === 1 ? '' : 's') + ' by ID</button></p>' : '') +
    (attn.length ? '<div style="max-height:40vh;overflow:auto"><table><thead><tr><th>Item</th><th>Tab</th><th>Source</th><th>Status</th><th>Choose the file / where</th></tr></thead><tbody>' +
      attn.map(x => '<tr><td>' + esc(x.r.name) + '</td><td class="muted">' + esc(tabOf(x.r)) + '</td><td class="muted">' + esc(linkName(x.src)) + '</td><td>' + esc(SRC_LABEL[x.st]) + '</td><td data-k="' + key(x) + '">' + pickCell(x) + '</td></tr>').join('') + '</tbody></table></div>' : '') +
    (nos.length ? '<details style="margin-top:10px"><summary>Recipes with no source file (' + nos.length + ')</summary><div style="max-height:34vh;overflow:auto"><table>' + head + '<tbody>' + nos.map(x => tr(x, '<input type="checkbox" class="sc-tick" data-st="none" data-tab="' + collOf(x.r) + '" data-r="' + x.r.id + '" style="width:auto">')).join('') + '</tbody></table></div>' +
      '<div class="row-inline" style="margin-top:10px;flex-wrap:wrap;gap:6px"><button class="btn small" id="sc-tickall" type="button">Tick all with no source file in</button><select id="sc-tab" style="width:auto"><option value="">all tabs</option>' + [...new Set(nos.map(x => collOf(x.r)))].map(t => '<option value="' + t + '">' + esc(((COLLS.find(c => c[0] === t) || [])[1]) || t) + '</option>').join('') + '</select><input id="sc-name" placeholder="File name, e.g. Sausage_Calculator_v30.xlsm" style="flex:1;min-width:220px"><button class="btn small" id="sc-set" type="button">Use this file for the ticked recipes</button></div></details>' : '') +
    '<details style="margin-top:10px"><summary>Show all ' + rows.length + ' items</summary><div style="max-height:40vh;overflow:auto"><table>' + head + '<tbody>' + rows.map(x => tr(x, '')).join('') + '</tbody></table></div></details>' +
    '<p class="help">“Linked by ID” files keep opening if you rename or move them, and this check no longer needs to look at them again. Recipes that only exist in a workbook (for example the Sausage Calculator) can be given that workbook as their source in the “no source file” list.</p>';
  const linkOne = async (x, id, name) => { const v = 'drive:' + id + '/' + name; if (x.r.isNote) { const nn = clone(S.notes.find(q => q.id === x.r.id)); nn.file_path = v; await api('PUT', '/api/notes/' + x.r.id, nn); } else { const d = clone(x.r); d.source = v; await api('PUT', '/api/recipes/' + x.r.id, d); } };
  const la = o.querySelector('#sc-linkall'); if (la) la.onclick = async () => {
    if (!await confirmBox('<h3>Link ' + pl(byn.length, 'file') + ' by ID?</h3><p>Each of these recipes will point straight at its file in Drive. It then opens without any searching, and keeps working if the file is renamed or moved. The files themselves are not touched.</p>', 'Link them all')) return;
    la.disabled = true; let n = 0, bad = 0;
    for (const x of byn) { la.textContent = 'Linking ' + (n + bad + 1) + ' of ' + byn.length + '…'; try { await linkOne(x, x.id, x.fname); n++; } catch (e) { bad++; toast(x.r.name + ': ' + e.message, true); } }
    await load(); close(); render(); toast(n + ' linked' + (bad ? ', ' + bad + ' failed' : '')); checkSources();
  };
  o.querySelectorAll('.sc-pick').forEach(b => b.onclick = async () => {
    const x = rows.find(y => key(y) === b.dataset.k), sel = o.querySelector('.sc-cand[data-k="' + b.dataset.k + '"]'), c = x && sel && x.cands[+sel.value];
    if (!c) return; b.disabled = true; sel.disabled = true;
    try { await linkOne(x, c.id, c.name); const td = b.closest('td'); td.textContent = 'Linked ✔ ' + c.where + ' / ' + c.name; await load(); toast('Linked ' + x.r.name); }
    catch (e) { b.disabled = false; sel.disabled = false; toast(e.message || String(e), true); }
  });
  const ta = o.querySelector('#sc-tickall'); if (ta) ta.onclick = () => { const tb = o.querySelector('#sc-tab').value; o.querySelectorAll('.sc-tick[data-st="none"]').forEach(c => { if (!tb || c.dataset.tab === tb) c.checked = true; }); };
  const st = o.querySelector('#sc-set'); if (st) st.onclick = async () => {
    const ids = Array.from(o.querySelectorAll('.sc-tick:checked')).map(c => +c.dataset.r), nm = o.querySelector('#sc-name').value.trim();
    if (!ids.length) return toast('Tick the recipes first', true); if (!nm) return toast('Type the file name first', true);
    try {
      const L = await Drive.findByName(nm);
      if (!L.length) return toast('No file called ' + nm + ' was found in your Drive', true);
      if (L.length > 1) return toast(L.length + ' files are called ' + nm + '. Rename or remove the extra copies first, then try again', true);
      if (!await confirmBox('<h3>Use ' + esc(L[0].name) + ' for ' + ids.length + ' recipe' + (ids.length > 1 ? 's' : '') + '?</h3><p>Their Source file will point at that file.</p>', 'Use it')) return;
      let n = 0; for (const id of ids) { const r = S.recipes.find(x => x.id === id); if (!r) continue; try { const d = clone(r); d.source = 'drive:' + L[0].id + '/' + L[0].name; await api('PUT', '/api/recipes/' + id, d); n++; } catch (e) { toast(r.name + ': ' + e.message, true); } }
      await load(); toast(n + ' recipe' + (n === 1 ? '' : 's') + ' updated'); close(); render();
    } catch (e) { toast(e.message || String(e), true); }
  };
  const cp = o.querySelector('#sc-copy'); cp.hidden = false;
  cp.onclick = async () => { const t = rows.map(x => [x.r.name, linkName(x.src), SRC_LABEL[x.st], x.where].join('\t')).join('\n'); try { await navigator.clipboard.writeText(t); toast('Report copied'); } catch (e) { toast('Could not copy: ' + e.message, true); } };
  writeOriginals().catch(() => {});   // keep originals.csv in step with what this check just saw
}
const linkName = s => String(s || '').replace(/^drive:[^/]+\//, '');
async function openFile(path, folder) {
  const w = window.open('about:blank', '_blank');
  try {
    if (!Drive.resolve) throw new Error('Open file needs the Google Drive connection (not available in test mode)');
    const r = await Drive.resolve(path);
    const url = folder ? (r.parent ? 'https://drive.google.com/drive/folders/' + r.parent : 'https://drive.google.com/drive/my-drive') : r.link;
    if (w) w.location = url; else location.href = url;
  } catch (e) { if (w) w.close(); toast(e.message, true); }
}

/* ---- reading .txt / .docx / .pdf in the browser (libraries load only when needed) ---- */
const LIBS = { jszip: 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js', pdf: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', pdfw: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  tess: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js', tessLang: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int' };
const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load the reader for this file type. Check you are online.')); document.head.appendChild(s); });
function decodeText(buf) {
  const b = new Uint8Array(buf);
  if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b.subarray(2));
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF ? b.subarray(3) : b); } catch (e) { return new TextDecoder('windows-1252').decode(b); }
}
async function docxText(buf) {
  if (!window.JSZip) await loadScript(LIBS.jszip);
  let z; try { z = await JSZip.loadAsync(buf); } catch (e) { throw new Error('that does not look like a Word .docx file'); }
  const f = z.file('word/document.xml'); if (!f) throw new Error('no text found in that .docx file');
  const doc = new DOMParser().parseFromString(await f.async('string'), 'application/xml');
  let out = '';
  /* a table row becomes one line ("1 cup<tab>red lentils"), so ingredient tables read like ingredient lines (5.7.1) */
  const walk = (n, cell) => {
    for (const c of n.childNodes) {
      if (c.nodeType !== 1) continue; const t = c.localName;
      if (t === 't') out += c.textContent; else if (t === 'tab') out += '\t'; else if (t === 'br' || t === 'cr') out += cell ? ' ' : '\n';
      else if (t === 'tc') { walk(c, true); out = out.replace(/[ \t]+$/, '') + '\t'; }
      else if (t === 'tr') { walk(c, cell); out = out.replace(/[ \t]+$/, '') + '\n'; }
      else { walk(c, cell); if (t === 'p') out += cell ? ' ' : '\n'; }
    }
  };
  walk(doc.documentElement); return out;
}
async function pdfText(buf) {
  if (!window.pdfjsLib) await loadScript(LIBS.pdf);
  try { const w = await (await fetch(LIBS.pdfw)).text(); pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([w], { type: 'text/javascript' })); } catch (e) { pdfjsLib.GlobalWorkerOptions.workerSrc = LIBS.pdfw; }
  let doc; try { doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise; } catch (e) { throw new Error('that PDF could not be read (' + (e.message || e) + ')'); }
  let out = '';
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent(), rows = [];
    for (const it of tc.items) {
      if (it.str === undefined) continue; const y = it.transform[5], x = it.transform[4];
      let row = rows.find(r => Math.abs(r.y - y) < 2.5); if (!row) { row = { y, items: [] }; rows.push(row); } row.items.push({ x, w: it.width || 0, s: it.str });
    }
    rows.sort((a, b) => b.y - a.y);
    const ls = rows.map(r => { r.items.sort((a, b) => a.x - b.x); let s = '', end = null; for (const i of r.items) { if (end !== null && i.x - end > 1.2 && !/\s$/.test(s) && !/^\s/.test(i.s)) s += ' '; s += i.s; end = i.x + i.w; } return { y: r.y, s: s.trim() }; }).filter(l => l.s);
    const gaps = []; for (let i = 1; i < ls.length; i++) { const g = ls[i - 1].y - ls[i].y; if (g > 0) gaps.push(g); }
    let med = 0; if (gaps.length) { gaps.sort((a, b) => a - b); med = gaps[Math.floor(gaps.length / 2)]; const lq = gaps[Math.floor(gaps.length / 4)]; if (lq < med) med = lq; }
    ls.forEach((l, i) => { if (i > 0 && med > 0 && ls[i - 1].y - l.y > med * 1.3) out += '\n'; out += l.s + '\n'; }); out += '\n';
  }
  return out;
}
/* OCR START */
/* ---- text recognition (OCR) for photos and scanned PDFs; Tesseract is loaded only when needed ---- */
const IMG_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.gif', '.heic', '.heif'];
function progressToast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  return { el: t, set(m) { t.textContent = m; }, done() { t.remove(); } };
}
async function fileToCanvas(file) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (e) {
    src = await new Promise((res, rej) => {
      const u = URL.createObjectURL(file), im = new Image();
      im.onload = () => { URL.revokeObjectURL(u); res(im); };
      im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('that picture could not be opened here (iPhone HEIC photos need converting to JPG first)')); };
      im.src = u;
    });
  }
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0);
  if (src.close) src.close();
  return c;
}
function prepCanvas(src) {   // a good size for OCR, in grey, with uneven lighting flattened out and the contrast stretched
  const long = Math.max(src.width, src.height);
  let k = 1; if (long > 2600) k = 2600 / long; else if (long < 1400) k = Math.min(2, 1400 / long);
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(src.width * k)); c.height = Math.max(1, Math.round(src.height * k));
  const g = c.getContext('2d', { willReadFrequently: true }), w = c.width, h = c.height;
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
  const im = g.getImageData(0, 0, w, h), d = im.data, lum = new Float32Array(w * h), ii = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) { const i = y * w + x, v = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000; lum[i] = v; row += v; ii[(y + 1) * (w + 1) + x + 1] = ii[y * (w + 1) + x + 1] + row; }
  }
  const R = 25, flat = new Float32Array(w * h), hist = new Uint32Array(256);   // divide by the local background so shadows and gradients disappear
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R + 1), y0 = Math.max(0, y - R), y1 = Math.min(h, y + R + 1);
    const m = (ii[y1 * (w + 1) + x1] - ii[y0 * (w + 1) + x1] - ii[y1 * (w + 1) + x0] + ii[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    const v = Math.max(0, Math.min(255, lum[y * w + x] / Math.max(m, 30) * 235)); flat[y * w + x] = v; hist[v | 0]++;
  }
  let lo = 0, hi = 255, acc = 0; const n = w * h;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * 0.005) { lo = v; break; } }
  acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= n * 0.005) { hi = v; break; } }
  if (hi - lo < 40) { lo = 0; hi = 255; }
  const sc = 255 / (hi - lo);
  for (let i = 0; i < n; i++) { const v = Math.max(0, Math.min(255, ((flat[i] - lo) * sc) | 0)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; }
  g.putImageData(im, 0, 0); return c;
}
function rotCanvas(c, deg) {
  const r = document.createElement('canvas'), q = deg % 180 !== 0; r.width = q ? c.height : c.width; r.height = q ? c.width : c.height;
  const g = r.getContext('2d'); g.translate(r.width / 2, r.height / 2); g.rotate(deg * Math.PI / 180); g.drawImage(c, -c.width / 2, -c.height / 2); return r;
}
function deskewAngle(c, range) {   // the tilt (degrees, canvas direction) that makes the text rows sharpest; 0 when the page is already level
  const k = Math.min(1, 700 / Math.max(c.width, c.height)), w = Math.max(1, Math.round(c.width * k)), h = Math.max(1, Math.round(c.height * k));
  const sm = document.createElement('canvas'); sm.width = w; sm.height = h;
  const sg = sm.getContext('2d', { willReadFrequently: true }); sg.fillStyle = '#fff'; sg.fillRect(0, 0, w, h); sg.drawImage(c, 0, 0, w, h);
  const d0 = sg.getImageData(0, 0, w, h).data, lum = new Float32Array(w * h), ii = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { const v = (d0[(y * w + x) * 4] * 299 + d0[(y * w + x) * 4 + 1] * 587 + d0[(y * w + x) * 4 + 2] * 114) / 1000; lum[y * w + x] = v; row += v; ii[(y + 1) * (w + 1) + x + 1] = ii[y * (w + 1) + x + 1] + row; } }
  // text = pixels clearly darker than their surroundings (so shadows, the page edge and the table do not matter)
  const ink = new Uint8Array(w * h), R = 9; let nInk = 0; range = range || 10;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R + 1), y0 = Math.max(0, y - R), y1 = Math.min(h, y + R + 1);
    const m = (ii[y1 * (w + 1) + x1] - ii[y0 * (w + 1) + x1] - ii[y1 * (w + 1) + x0] + ii[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    if (lum[y * w + x] < m * 0.78 && m > 60) { ink[y * w + x] = 1; nInk++; }
  }
  if (nInk < w * h * 0.004) return 0;   // hardly any text (a picture or a blank area)
  const rin = document.createElement('canvas'); rin.width = w; rin.height = h; const rg = rin.getContext('2d', { willReadFrequently: true });
  const id = rg.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = ink[i] ? 0 : 255; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; } rg.putImageData(id, 0, 0);
  const r = document.createElement('canvas'); r.width = w; r.height = h; const g = r.getContext('2d', { willReadFrequently: true });
  const score = deg => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    g.translate(w / 2, h / 2); g.rotate(deg * Math.PI / 180); g.drawImage(rin, -w / 2, -h / 2);
    const d = g.getImageData(0, 0, w, h).data; let prev = 0, s = 0;
    for (let y = 0; y < h; y++) {
      let n = 0; for (let x = 0; x < w; x++) { if (d[(y * w + x) * 4] < 128) n++; }
      const df = n - prev; s += df * df; prev = n;
    }
    return s;
  };
  let best = 0, bs = score(0);
  for (let a = -range; a <= range; a += 1) { if (!a) continue; const s = score(a); if (s > bs) { bs = s; best = a; } }
  const c0 = best; for (let a = c0 - 0.75; a <= c0 + 0.75; a += 0.25) { const s = score(a); if (s > bs) { bs = s; best = a; } }
  return Math.abs(best) < 0.4 ? 0 : best;
}
function rotateBy(c, deg) {   // rotate by any angle, enlarging the canvas so nothing is cut off; the corners are white
  if (!deg) return c;
  const rad = deg * Math.PI / 180, cw = Math.abs(c.width * Math.cos(rad)) + Math.abs(c.height * Math.sin(rad)), ch = Math.abs(c.width * Math.sin(rad)) + Math.abs(c.height * Math.cos(rad));
  const o = document.createElement('canvas'); o.width = Math.round(cw); o.height = Math.round(ch);
  const g = o.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height); g.translate(o.width / 2, o.height / 2); g.rotate(rad); g.drawImage(c, -c.width / 2, -c.height / 2);
  return o;
}
function shrinkCanvas(c, maxSide) {
  const k = Math.min(1, maxSide / Math.max(c.width, c.height)); if (k >= 1) return c;
  const o = document.createElement('canvas'); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k);
  const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height); return o;
}
async function cropDialog(src) {   // shows the photo (straightened) and lets the person drag a box round each part to read, in order; returns the areas as canvases (the whole picture if no box was drawn), or null if cancelled
  let turn90 = 0, base = src, small = shrinkCanvas(src, 1600), ang = 0, rc = small, boxes = [], cur = null, k = 1, st = null;
  const p = modal('<h3>Which parts of the photo?</h3><p class="help">Drag a box round each block to read, one after another: for example the ingredients, then the method. Leave out the introduction and the pictures. Leave a little space beyond the first and last letters, because a box that clips a letter loses the word. Boxes are read in the order you draw them. If the lines of text are not level, move the straighten slider (it clears the boxes). Use the turn buttons if the photo is sideways.</p>' +
    '<div style="text-align:center"><canvas id="crop-cv" style="max-width:100%;touch-action:none;cursor:crosshair;border:1px solid var(--line,#ccc)"></canvas></div>' +
    '<div class="row-inline" style="margin-top:8px"><button class="btn small" id="crop-l">↺ Turn left</button> <button class="btn small" id="crop-r">↻ Turn right</button> ' +
    '<label style="display:flex;gap:6px;align-items:center">Straighten <input type="range" id="crop-ang" min="-15" max="15" step="0.25" value="0" style="width:170px"> <span id="crop-angv">0°</span></label> <button class="btn small" id="crop-undo">Undo last box</button> <button class="btn small" id="crop-all">Clear boxes</button></div>',
    [{ label: 'Cancel', value: false }, { label: 'Read these areas', value: true, cls: 'primary' }]);
  const cv = $('#crop-cv'), slider = $('#crop-ang'); cv.closest('.modal').style.maxWidth = 'min(960px, 96vw)';
  const draw = () => {
    k = Math.min(1, Math.min(window.innerWidth * 0.84, 900) / rc.width, window.innerHeight * 0.55 / rc.height);
    cv.width = Math.round(rc.width * k); cv.height = Math.round(rc.height * k);
    const g = cv.getContext('2d'); g.drawImage(rc, 0, 0, cv.width, cv.height);
    const all = cur ? boxes.concat([cur]) : boxes;
    if (all.length) {
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 0, cv.width, cv.height);
      all.forEach(b => { if (b.w > 0 && b.h > 0) g.drawImage(rc, b.x / k, b.y / k, b.w / k, b.h / k, b.x, b.y, b.w, b.h); });
      g.lineWidth = 2;
      all.forEach((b, i) => {
        g.setLineDash([6, 4]); g.strokeStyle = '#fff'; g.lineDashOffset = 0; g.strokeRect(b.x, b.y, b.w, b.h);
        g.strokeStyle = '#c00'; g.lineDashOffset = 5; g.strokeRect(b.x, b.y, b.w, b.h);
        g.setLineDash([]); g.fillStyle = '#c00'; g.font = 'bold 18px sans-serif'; g.fillText(String(i + 1), b.x + 6, b.y + 20);
      });
    }
  };
  const refresh = () => { rc = rotateBy(small, ang); $('#crop-angv').textContent = ang + '°'; draw(); };
  const pos = e => { const b = cv.getBoundingClientRect(); return { x: Math.max(0, Math.min(cv.width, (e.clientX - b.left) * cv.width / b.width)), y: Math.max(0, Math.min(cv.height, (e.clientY - b.top) * cv.height / b.height)) }; };
  cv.onpointerdown = e => { st = pos(e); cur = null; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (!st) return; const q = pos(e); cur = { x: Math.min(st.x, q.x), y: Math.min(st.y, q.y), w: Math.abs(q.x - st.x), h: Math.abs(q.y - st.y) }; draw(); };
  cv.onpointerup = () => { st = null; if (cur && cur.w >= 30 && cur.h >= 30) boxes.push(cur); cur = null; draw(); };
  const turn = d => { turn90 = (turn90 + d + 360) % 360; base = turn90 ? rotCanvas(src, turn90) : src; small = shrinkCanvas(base, 1600); ang = deskewAngle(small); slider.value = ang; boxes = []; cur = null; refresh(); };
  $('#crop-l').onclick = () => turn(-90); $('#crop-r').onclick = () => turn(90);
  $('#crop-undo').onclick = () => { boxes.pop(); draw(); }; $('#crop-all').onclick = () => { boxes = []; draw(); };
  slider.oninput = () => { ang = +slider.value; boxes = []; cur = null; refresh(); };
  ang = deskewAngle(small); slider.value = ang; refresh();
  if (!(await p)) return null;
  const full = rotateBy(base, ang), r = full.width / rc.width, dbg = 'photo ' + src.width + 'x' + src.height + ', turned ' + turn90 + ' deg, straightened ' + ang + ' deg';
  if (!boxes.length) { full.dbg = dbg + ', whole picture'; return [full]; }
  return boxes.map(sel => {
    const x = Math.round(sel.x / k * r), y = Math.round(sel.y / k * r), w = Math.min(full.width - x, Math.round(sel.w / k * r)), h = Math.min(full.height - y, Math.round(sel.h / k * r));
    const o = document.createElement('canvas'); o.width = w; o.height = h; o.getContext('2d').drawImage(full, x, y, w, h, 0, 0, w, h); o.dbg = 'box at ' + x + ',' + y + ' size ' + w + 'x' + h; return o;
  }).map((o, i, arr) => { if (!i) o.dbg = dbg + ', ' + arr.length + ' box' + (arr.length === 1 ? '' : 'es') + ': ' + o.dbg; return o; });
}
async function pdfPageCanvases(buf, max) {   // the pages of a scanned PDF as pictures (pdf.js is already loaded by pdfText)
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise, out = [];
  for (let i = 1; i <= Math.min(doc.numPages, max); i++) {
    const pg = await doc.getPage(i), v0 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: 2000 / Math.max(v0.width, v0.height) });
    const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
    await pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; out.push(c);
  }
  return { canvases: out, total: doc.numPages };
}
function ocrClean(t) {   // typical recognition slips in recipes
  return String(t).replace(/\u00AD/g, '').replace(/\uFB01/g, 'fi').replace(/\uFB02/g, 'fl')
    .replace(/(\d)\s*[_~]\s*(\d)/g, '$1\u2013$2')
    .replace(/^1%\s+(?=(?:tea|table)spoons?|tsp|tbsp|cups?)/i, '\u00BD ')
    .replace(/^[eo\u00BB\u00AB\u00A9\u00AE\u2022\u00B7*\u00B0]\s+(?=[\d\u00BC\u00BD\u00BE\u2153\u2154])/, '')
    .replace(/^[lI|]\s+(?=(?:tsp|tbsp|tbs|cups?|g|kg|ml|oz|lb|cloves?|pinch|small|large|medium|bunch|tin|can)\b)/, '1 ')
    .replace(/\s+/g, ' ').trim();
}
function ocrPageText(data, unsure) {   // lines and paragraphs from Tesseract's result: specks are trimmed, unclear lines become one marker, uncertain numbers are noted
  const out = [], UN = IMP.UNCLEAR;
  (data.blocks || []).forEach(b => (b.paragraphs || []).forEach(p => {
    (p.lines || []).forEach(l => {
      let ws = (l.words || []).slice();
      const mark = w => /^[^A-Za-z0-9%\u00BC-\u00BE]+$/.test(w.text);   // a lone . ; | -
      while (ws.length && (mark(ws[ws.length - 1]) || (ws[ws.length - 1].confidence < 75 && ws[ws.length - 1].text.length <= 3))) ws.pop();
      while (ws.length && (mark(ws[0]) || (ws[0].confidence < 40 && ws[0].text.length <= 2))) ws.shift();
      ws = ws.filter(w => !(w.confidence < 35 && w.text.length <= 4 && !/^\d+$/.test(w.text)));   // specks inside a line
      if (!ws.length) return;
      const chars = ws.reduce((a, w) => a + w.text.length, 0), mean = ws.reduce((a, w) => a + w.confidence, 0) / ws.length, low = ws.filter(w => w.confidence < 50).length / ws.length;
      if (chars < 4) return;
      if (ws.length > 1 && ws.every(w => w.text.length <= 2) && mean < 80) return;   // specks such as "A A"
      const alpha = ws.filter(w => /^[A-Za-z]{3,}/.test(w.text)), odd = alpha.filter(w => !w.in_dictionary && w.confidence < 80).length;   // words the reader neither knows nor is sure of
      if (mean < 55 || (ws.length >= 3 && low >= 0.34) || (alpha.length >= 3 && odd / alpha.length >= 0.4)) { if (out[out.length - 1] !== UN) out.push(UN); return; }   // too unclear to trust: say so instead of passing on nonsense
      const t = ocrClean(ws.map(w => w.text).join(' ')); if (!t) return;
      if (ws.some(w => /\d/.test(w.text) && w.confidence < 88)) unsure.push(t);
      out.push(t);
    });
    out.push('');
  }));
  return out.join('\n');
}
async function ocrCanvases(canvases, say, psm, label) {   // psm 4 = one column of text (keeps table rows together); left out = automatic layout
  if (!window.Tesseract) { say('Loading the text reader (first time only)…'); await loadScript(LIBS.tess); }
  let page = 0;
  const worker = await Tesseract.createWorker('eng', 1, {
    langPath: LIBS.tessLang, gzip: true,
    logger: m => {
      if (m.status === 'recognizing text') say('Reading ' + (canvases.length > 1 ? (label || 'page') + ' ' + (page + 1) + ' of ' + canvases.length : 'the picture') + ': ' + Math.round(m.progress * 100) + '%');
      else if (/load|initiali/.test(m.status)) say('Loading the text reader (first time only)…');
    }
  });
  try {
    if (psm) await worker.setParameters({ tessedit_pageseg_mode: String(psm), preserve_interword_spaces: '1' });
    const texts = [], unsure = []; let confSum = 0;
    for (; page < canvases.length; page++) {
      let best = null;
      for (const deg of [0, 90, 270, 180]) {   // the other ways up are tried only when the first read is poor (a sideways photo)
        const r = (await worker.recognize(deg ? rotCanvas(canvases[page], deg) : canvases[page])).data;
        if (!best || r.confidence > best.confidence) best = r;
        if (best.confidence >= 60) break;
      }
      confSum += best.confidence; texts.push(ocrPageText(best, unsure));
    }
    return { text: texts.join('\n\n'), unsure, conf: confSum / canvases.length };
  } finally { try { await worker.terminate(); } catch (e) { /* ignore */ } }
}
function flagUnsure(parsed, lines) {   // highlight the ingredient lines whose numbers the reader was unsure of
  let n = 0;
  (lines || []).forEach(L => IMP.parseIngredientLine(L).forEach(x => {
    if (!x.hasAmount) return;
    const hit = parsed.ingredients.find(i => (i.name === x.name || i.name.startsWith(x.name + ' ')) && i.amount === x.amount && !/photo reader/.test(i._flag || ''));
    if (hit) { hit._flag = (hit._flag ? hit._flag + '; ' : '') + 'the photo reader was unsure of the amount: check it against the picture'; n++; }
  }));
  return n;
}
/* OCR END */

async function extractFile(file, opt) {   // opt.whole (5.18.0, bulk import): read a photo as a whole page, without asking where the recipe is
  const ext = (file.name.match(/\.[^.]+$/) || [''])[0].toLowerCase();
  if (file.size > 30 * 1024 * 1024) throw new Error('that file is bigger than 30 MB');
  if (!file.size) throw new Error('that file is empty');
  const buf = await file.arrayBuffer(); let text, ocr = null, img = '';
  const noText = 'no readable text was found. Try a sharper, well-lit photo taken straight on to the page';
  if (['.txt', '.text', '.md'].includes(ext)) text = decodeText(buf);
  else if (ext === '.docx') text = await docxText(buf);
  else if (ext === '.pdf') {
    text = await pdfText(buf);
    if (text.replace(/\s/g, '').length < 40) {   // a scan or a photo saved as PDF: read the pages as pictures
      const pt = progressToast('This PDF is a scan: reading the pages as pictures…');
      try {
        const pc = await pdfPageCanvases(buf, 6);
        ocr = await ocrCanvases(pc.canvases.map(prepCanvas), m => pt.set(m)); text = ocr.text;
        if (pc.total > 6) ocr.note = 'Only the first 6 of ' + pc.total + ' pages were read.';
      } finally { pt.done(); }
      if (text.replace(/\s/g, '').length < 25) throw new Error(noText);
    }
  } else if (IMG_EXT.includes(ext)) {
    const pt = progressToast('Preparing the picture…');
    try {
      const whole = await fileToCanvas(file);
      pt.done(); const areas = opt && opt.whole ? [whole] : await cropDialog(whole); pt.set('Preparing the picture…'); document.body.appendChild(pt.el);
      if (!areas) { const e = new Error('cancelled'); e.silent = true; throw e; }
      const cvs = areas.map(a => prepCanvas(rotateBy(a, deskewAngle(a, 6))));   // each box is also straightened on its own: the lines of a block rarely slope like the rest of the page
      ocr = await ocrCanvases(cvs, m => pt.set(m), 4, 'area'); text = ocr.text; ocr.dbg = areas.map(a => a.dbg).filter(Boolean).join(' | ') + '; each box read as one column'; img = URL.createObjectURL(file);
    } finally { pt.done(); }
    if (text.replace(/\s/g, '').length < 25) throw new Error(noText);
  } else throw new Error('Recipe Book can import .txt, .docx and .pdf files and photos (.jpg, .png), not "' + ext + '"');
  if (!text.trim()) throw new Error('no text was found in that file');
  const token = 'f' + Date.now() + Math.random().toString(36).slice(2, 8); pendingFiles[token] = { file };
  return { token, name: file.name, text, ocr, img };
}

