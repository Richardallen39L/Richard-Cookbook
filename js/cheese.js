'use strict';
/* ====================== Cheese tab: Cheese Book's engine on the shared Drive layer, sign-in and sync ====================== */
const Cheese = (function (RStore, RDrive) {
'use strict';
const cp = p => p.startsWith('recipes/') ? 'cheese/' + p.slice(8) : p.startsWith('notes/') ? 'cheesenotes/' + p.slice(6) : p.startsWith('makes/') ? 'cheesemakes/' + p.slice(6) : p === 'run.json' ? 'cheese-run.json' : 'cheese-other/' + p;
const un = q => q.startsWith('cheese/') ? 'recipes/' + q.slice(7) : q.startsWith('cheesenotes/') ? 'notes/' + q.slice(12) : q.startsWith('cheesemakes/') ? 'makes/' + q.slice(12) : q === 'cheese-run.json' ? 'run.json' : q;
const PFX = ['cheese/', 'cheesenotes/', 'cheesemakes/'];
/* Cheese recipes are ordinary records in recipes/ (collection 'cheese', with the timed steps, maturing stages and make settings in r.cheese),
   so Search, the catalogue and backups see them. The engine below still works on its own shape; these two functions convert. */
const toCheese = r => Object.assign({}, r.cheese, { id: r.id, name: r.name, book: r.book || '', page: r.page || '', book_title: r.book_title || '', ing: (r.ingredients || []).map(i => [i.amount, i.unit, i.name]) });
const toRec = (c, ex) => {
  const { id, name, ing, book, page, book_title, isNew, ...rest } = c, r = Object.assign({}, ex || {});
  if (book !== undefined) { r.book = book || ''; r.page = page || ''; r.book_title = book ? book_title || '' : ''; }
  r.id = ex ? ex.id : newId(); r.name = name; r.collection = 'cheese'; r.category = r.category || '';
  r.ingredients = (ing || []).map(([q, u, t]) => ({ grp: '', name: String(t || ''), amount: q, unit: u || '', note: '', kind: 'other', salt_frac: null, fat_frac: null }));
  r.method = (rest.steps || []).map(x => x.t).filter(Boolean).join('\n'); r.cheese = rest;
  r.source = r.source || ''; r.ref = r.ref || ''; r.notes = r.notes || ''; r.favorite = !!r.favorite; r.salt_class = 'none'; r.salt_basis = 'meat';
  r.cure_plan = r.cure_plan || { weigh: '', turn: '', ready: '' }; r.cured = false; r.cured_pct = 70; r.deleted = false; r.versions = r.versions || [];
  r.created_at = r.created_at || nowStr(); r.updated_at = nowStr(); return r;
};
const cheeseRecs = () => RStore.keys('recipes/').map(p => RStore.get(p)).filter(r => r && r.collection === 'cheese' && !r.deleted);
const byNm = n => cheeseRecs().find(r => r.name === n);
let reloadT = 0;
const reload = () => { clearTimeout(reloadT); reloadT = setTimeout(() => { try { load(); } catch (e) {} }, 400); };
const isRec = p => /^recipes\/.+\.json$/.test(p), recName = p => p.slice(8, -5);
const Store = {
  get: p => isRec(p) ? (r => r ? toCheese(r) : undefined)(byNm(recName(p))) : RStore.get(cp(p)),
  put: (p, v) => { if (isRec(p)) { const ex = (v.id && cheeseRecs().find(r => r.id === v.id)) || byNm(recName(p)); { const stub = ex || { id: newId() }; RStore.put(recPath(stub.id), toRec(v, stub)); v.id = stub.id; } reload(); } else RStore.put(cp(p), v); },
  del: p => { if (isRec(p)) { const ex = byNm(recName(p)); if (ex) { RStore.del(recPath(ex.id)); reload(); } } else RStore.del(cp(p)); },
  keys: pre => pre === 'recipes/' ? cheeseRecs().map(r => 'recipes/' + r.name + '.json') : PFX.concat(['cheese-run.json']).flatMap(x => RStore.keys(x)).map(un).filter(k => k.startsWith(pre))
};
const Drive = RDrive;
const D = {};
const active = () => V.page === 'cheese';
const on = (t, f) => document.addEventListener(t, e => { if (active()) f(e); });
const appEl = { set innerHTML(h) { $m('#main').innerHTML = '<div class="cb">' + h + '</div>'; } };
const navEl = { set innerHTML(h) { const l = $m('#list'); l.innerHTML = h; const c = $m('#count'); if (c) c.textContent = ''; } };
const $m = s => document.querySelector(s);
const $ = s => s === '#app' ? appEl : s === '#nav' ? navEl : document.querySelector(s);

let names=[],cur=localStorage.getItem('rc.cheese.cur')||'';
const pad=n=>String(n).padStart(2,'0'),tf=t=>{const d=new Date(t);return d.toLocaleDateString('en-GB',{weekday:'short'})+' '+pad(d.getHours())+':'+pad(d.getMinutes())};
const df=t=>new Date(t).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'});
const dur=m=>{m=Math.round(m);const h=Math.floor(m/60);return h?h+' h'+(m%60?' '+m%60+' min':''):m+' min'};
const nowIso=()=>{const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());d.setSeconds(0,0);return d.toISOString().slice(0,16)};
function frac(q){if(q>=1||q<=0)return String(+q.toFixed(2));for(const d of[2,3,4,8,16,32,64,128])if(Math.abs(q*d-Math.round(q*d))<1e-6)return Math.round(q*d)+'/'+d;return String(+q.toFixed(3))}
const ingl=(c,m)=>c.ing.map(([q,u,t])=>(q==null?'':fmtq(q*m/c.base,u)+' ')+t);
function fmtq(q,u){if(u==='tsp'){if(q*64<0.99)return 'under 1/64 tsp';const n=Math.round(q*64);const w=Math.floor(n/64);let r=n%64,d=64;while(r&&r%2===0){r/=2;d/=2}const p=[];if(w)p.push(w);if(r)p.push(r+'/'+d);return p.join(' ')+' tsp'}
 if(u==='g'||u==='ml'||u==='litres')return +q.toFixed(2)+' '+u;return (frac(q)+' '+u).trim()}
const cl=o=>JSON.parse(JSON.stringify(o)),mat=c=>c.mature!=null?!!c.mature:(c.age||[]).length>0;   // a recipe matures if ticked (or, for older recipes with no tick, if it has ageing stages)
const P={},ATT={H:'Hands-on',C:'Check',F:'Free'},esc=s=>String(s??'').replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
const pl=n=>P[n]||(P[n]={mode:'start',at:nowIso(),milk:D[n].milk});const rc=n=>pl(n).draft||D[n];
function sched(n){const c=rc(n),s=pl(n),mm=x=>x.m||0,total=c.steps.reduce((a,x)=>a+mm(x),0)*6e4;let t=new Date(s.at).getTime();if(s.mode==='end')t-=total;const start=t;
 const rows=c.steps.map((x,i)=>{const a=t;t+=mm(x)*6e4;return{...x,att:x.a,m:mm(x),i,a,b:t,n:i+1-(c.steps[0]&&c.steps[0].mise?1:0),sub:x.mise?ingl(c,s.milk):x.sub}});const act=Math.min(c.act||rows.length,rows.length);
 let r=t;const age=(mat(c)?c.age||[]:[]).map(g=>{r+=g.d*864e5;return{...g,until:r}});return{rows,act,start,actEnd:act?rows[act-1].b:start,end:t,age,ready:r}}
function frees(rows){const w=[];for(const x of rows)if(x.att==='F'&&x.m>0){const l=w[w.length-1];if(l&&l.b===x.a)l.b=x.b;else w.push({a:x.a,b:x.b})}return w.filter(x=>x.b-x.a>=15*6e4)}
function chart(S){const W=960,H=240,L=44,R=14,T=30,B=46,rows=S.rows.slice(0,S.act),t0=S.start,t1=S.actEnd,X=t=>L+(t-t0)/(t1-t0||1)*(W-L-R),mx=Math.max(45,Math.ceil(Math.max(...rows.map(r=>r.temp||0))/10)*10),Y=v=>T+(1-(v-15)/(mx-15))*100;
 let g='',col={H:'#1f5fa8',C:'#7fb0e3',F:'#e8f0fa'},temp=null,pts=[],lastX=-99;
 for(let v=20;v<mx;v+=(mx>60?20:10))g+=`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#dde7f4"/><text x="${L-6}" y="${Y(v)+4}" font-size="11" text-anchor="end" fill="#567">${v}°</text>`;
 const span=(t1-t0)/36e5,step=span>24?6:span>10?2:span>4?1:.5;let d0=new Date(t0);d0.setMinutes(0,0,0);
 for(let t=d0.getTime();t<=t1;t+=18e5){const d=new Date(t),h=d.getHours()+d.getMinutes()/60;if(t<t0||h%step)continue;g+=`<line x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${H-B+6}" stroke="${h===0?'#12355b':'#e3ecf7'}"/><text x="${X(t)}" y="${H-B+20}" font-size="11" text-anchor="middle" fill="#567">${pad(d.getHours())}:${pad(d.getMinutes())}</text>`}
 rows.forEach(x=>{{const tv=x.temp!=null?x.temp:20;if(tv!==temp&&X(x.a)-lastX>34){g+=`<text x="${X(x.a)+2}" y="${Y(tv)-5}" font-size="11" font-weight="600" fill="#c0392b">${tv}°C</text>`;lastX=X(x.a)}temp=tv}
  if(temp!=null&&x.m>0)pts.push(X(x.a)+','+Y(temp),X(x.b)+','+Y(temp));
  if(x.m>0){const w=X(x.b)-X(x.a);g+=`<rect x="${X(x.a)}" y="${H-B-34}" width="${Math.max(w,1.5)}" height="30" fill="${col[x.att]}" stroke="#12355b" stroke-width=".5"><title>${x.n}. ${esc(x.t)} (${dur(x.m)}${x.temp!=null?', '+x.temp+'°C':''})</title></rect>`;if(w>14)g+=`<text x="${X(x.a)+w/2}" y="${H-B-14}" font-size="10" text-anchor="middle" fill="${x.att==='H'?'#fff':'#10243d'}">${x.n}</text>`}
  if(x.ph)g+=`<path d="M${X(x.b)} ${T-14}l5 5-5 5-5-5z" fill="#12355b"/><text x="${X(x.b)}" y="${T-18}" font-size="10" text-anchor="middle" fill="#12355b">pH ${esc(x.ph)}</text>`});
 return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Active process timeline"><polyline points="${pts.join(' ')}" fill="none" stroke="#c0392b" stroke-width="1.8"/>${g}<text x="${L}" y="${H-4}" font-size="11" fill="#567">Active cheesemaking only. Bars: hands-on (dark), check (mid), free (pale). Red: target temperature (20°C once off the heat). Diamonds: pH checks.</text></svg>`}
const sel=(v,o)=>Object.entries(o).map(([k,l])=>`<option value="${k}"${k===v?' selected':''}>${l}</option>`).join(''),UN={'':'(none)',tsp:'tsp',tbsp:'tbsp',cup:'cup',g:'g',ml:'ml',litres:'litres',drops:'drops'};
const subs=x=>x.sub&&x.sub.length?'<br>'+x.sub.map(z=>'<small>&#9633; '+esc(z)+'</small>').join(' '):'',meas=x=>x.measure?`<br><small>Record: ${x.measure.l} (${x.measure.u})</small>`:x.calc?`<br><small>Calculated: ${x.calc.l} = ${x.calc.d||''} (${x.calc.u})</small>`:'';
function render(){if(!names.length)return renderEmpty();setTitle(cur);if(run&&run.cheese===cur&&!(P[cur]&&P[cur].noLive))return renderLive();const n=cur,c=rc(n),s=pl(n),S=sched(n),f=frees(S.rows),sc=s.milk/c.base,ed=!!s.draft;
 if(ed)return renderEdit(n);
 $('#nav').innerHTML=navHtml();
 const ing=ed?c.ing.map(([q,u,t],i)=>`<tr><td><input data-ing="q" data-i="${i}" type="number" step="any" min="0" value="${q??''}" style="width:70px"> <select data-ing="u" data-i="${i}">${sel(u,UN)}</select></td><td><input data-ing="t" data-i="${i}" value="${esc(t)}" style="width:100%"></td><td><button class="b o" data-act="idel" data-i="${i}">&#10005;</button></td></tr>`).join('')+'<tr><td colspan="3"><button class="b o" data-act="iadd">+ Ingredient</button></td></tr>':c.ing.map(([q,u,t])=>`<tr><td>${q==null?'':fmtq(q*sc,u)}</td><td>${esc(t)}</td></tr>`).join('');
 const row=x=>ed?`<tr><td class="n">${x.n}</td><td><textarea data-f="t" data-i="${x.i}" rows="2" style="width:100%">${esc(x.t)}</textarea>${x.mise?'<small>The ingredient list is added here automatically.</small>':''}<textarea data-f="sub"${x.mise?' hidden':''} data-i="${x.i}" rows="1" style="width:100%" placeholder="Sub-steps, one per line (optional)">${esc((c.steps[x.i].sub||[]).join('\n'))}</textarea></td><td><input data-f="m" data-i="${x.i}" type="number" min="0" step="any" value="${c.steps[x.i].m??''}" style="width:64px"> min<br><label><input type="checkbox" data-f="par" data-i="${x.i}"${x.par?' checked':''}> alongside</label></td><td><input data-f="temp" data-i="${x.i}" type="number" step="any" value="${x.temp??''}" style="width:60px"></td><td><input data-f="ph" data-i="${x.i}" value="${esc(x.ph||'')}" style="width:70px"></td><td><select data-f="a" data-i="${x.i}">${sel(x.att,ATT)}</select></td><td><label><input type="radio" name="brk" data-brk="${x.i}"${S.act===x.i+1?' checked':''}> chart ends here</label><br><button class="b o" data-act="up" data-i="${x.i}">&#9650;</button> <button class="b o" data-act="down" data-i="${x.i}">&#9660;</button> <button class="b o" data-act="del" data-i="${x.i}">&#10005;</button> <button class="b o" data-act="add" data-i="${x.i}">+ below</button></td></tr>`
 :`<tr class="${x.par?'par':''}"><td class="n">${x.n}</td><td>${esc(x.t)}${c.steps[x.i]&&c.steps[x.i].ai?AIF.mark(c.steps[x.i].ai,' ('+(c.steps[x.i].ai.f||[]).map(z=>({m:'time',temp:'temperature',ph:'pH'})[z]).join(', ')+')'):''}${subs(x)}${meas(x)}</td><td>${x.par?'alongside':tf(x.a).split(' ')[1]}</td><td>${x.m?(x.est?'~':'')+dur(x.m):''}</td><td>${x.temp!=null?x.temp+'°C':''}</td><td>${esc(x.ph||'')}</td><td><span class="chip ${x.att}" data-i="${x.i}" title="Click to change">${ATT[x.att]}</span></td></tr>`;
 let body='';S.rows.forEach(x=>{body+=row(x);if(x.i===S.act-1&&S.act<S.rows.length)body+=`<tr><td colspan="7" style="background:var(--pale)"><b>Long rest, press and later steps</b> <small>(not on the chart)</small></td></tr>`});
 const own=(Store.get('notes/'+n+'.json')||{}).text||'',lg=c.log||[];
 $('#app').innerHTML=`<h2>${ed?`<label style="font:inherit">Recipe name <input id="rn" data-nm="1" value="${esc(c.name||n)}" style="width:min(420px,90%);font:inherit"></label>`:esc(n)}</h2>${ed?'':Library.bookLine(c)}
 <div class="bar"><label>Plan by<select id="mode">${sel(s.mode,{start:'Start time',end:'Finish time (active work ends)'})}</select></label>
 <label>${s.mode==='start'?'Start':'Active work ends'}<input id="at" type="datetime-local" value="${s.at}"></label>
 <label>Milk (${c.unit})<input id="milk" type="number" step="0.5" min="0.5" value="${s.milk}" style="width:90px"></label>
 <button class="b o noprint" data-lv="logs">Check logs</button><button class="b o noprint" id="pc">Print chart</button><button class="b o noprint" id="ps">Print checksheet</button>${!ed&&!run?'<button class="b noprint" data-lv="go">Start make now</button>':''}${run&&run.cheese===n?'<button class="b noprint" data-lv="live">Back to live make</button>':''}${ed?'<button class="b noprint" id="sv">Save recipe</button><button class="b o noprint" id="cx">Cancel</button>':'<button class="b o noprint" id="ed">Edit recipe</button><button class=\"b o noprint\" id=\"dup\">Duplicate</button>'}</div>
 ${lessons(n)}
 <div id="err" class="box" style="display:none;border-color:#ff9d94;color:#ff9d94"></div>
 <div class="sum"><div>Start<b>${tf(S.start)}</b></div><div>Active work ends<b>${tf(S.actEnd)}</b></div><div>Hands-on time<b>${dur(S.rows.slice(0,S.act).filter(x=>x.att==='H').reduce((a,x)=>a+x.m,0))}</b></div><div>Make ends<b>${tf(S.end)}</b></div><div>Ready<b>${df(S.ready)}</b></div></div>
 <details class="box" id="chartdet"${s.chartOpen?' open':''}><summary><b>Chart</b> <small>(timeline of the active make)</small></summary><div id="chartbox">${chart(S)}</div></details>
 <details class="box" id="freedet"${s.freeOpen?' open':''}><summary><b>Free windows</b> <small>(${f.length})</small></summary><div style="margin-top:6px">${f.length?f.map(w=>`${tf(w.a)} to ${new Date(w.a).getDate()===new Date(w.b).getDate()?tf(w.b).split(' ')[1]:tf(w.b)} <small>(${dur((w.b-w.a)/6e4)})</small>`).join('<br>'):'None of 15 minutes or more.'}</div></details>
 <div class="box"><h3>Ingredients for ${s.milk} ${c.unit}</h3><table>${ing}</table></div>
 <table id="tbl"><tr><th></th><th>Step</th><th>${ed?'Time':'Clock'}</th><th>${ed?'Temp °C':'Time'}</th><th>${ed?'pH':'Temp'}</th><th>${ed?'Attendance':'pH'}</th><th>${ed?'':'Attendance'}</th></tr>${body}
 ${S.age.map(g=>`<tr><td></td><td>${esc(g.t)}</td><td>to ${df(g.until)}</td><td>${g.d?g.d+' days':'at this point'}</td><td>${g.temp!=null?g.temp+'°C':''}</td><td>${esc(g.ph||'')}</td><td></td></tr>`).join('')}</table>
 ${ed?`<div class="box"><h3>Maturing</h3><label><input type="checkbox" data-mat="1"${mat(c)?' checked':''}> This cheese has a maturing period</label>${mat(c)?`<table><tr><th>Stage</th><th>Days</th><th>Temp &deg;C</th><th>pH</th><th>Calendar</th><th></th></tr>${(c.age||[]).map((g,i)=>`<tr><td><input data-ag="t" data-i="${i}" value="${esc(g.t)}" style="width:100%" placeholder="e.g. Age in the cave, turn daily"></td><td><input data-ag="d" data-i="${i}" type="number" min="0" step="any" value="${g.d??''}" style="width:70px"></td><td><input data-ag="temp" data-i="${i}" type="number" step="any" value="${g.temp??''}" style="width:60px"></td><td><input data-ag="ph" data-i="${i}" value="${esc(g.ph||'')}" style="width:70px"></td><td><select data-ag="rep" data-i="${i}">${sel(repOf(g),{start:'Stage start only',daily:'Every day',weekly:'Every week'})}</select></td><td><button class="b o" data-act="agdel" data-i="${i}">&#10005;</button></td></tr>`).join('')}<tr><td colspan="6"><button class="b o" data-act="agadd">+ Stage</button></td></tr></table><small>The stages run one after another from the day the make finishes; 0 days is a single-day point (a taste or weigh). They give the Ready date and the Google Calendar events. Calendar: one event at the start of the stage, or one every day or every week while it runs.</small>`:'<small>Leave unticked for a cheese that is eaten fresh.</small>'}</div>`:''}
 ${(c.notes||[]).length?`<div class="box"><h3>Notes after recipe</h3>${c.notes.map(esc).join('<br>')}</div>`:''}
 <div class="box"><h3>Make log</h3>${lg.length?lg.map(l=>`<p><b>${esc(l.title)}</b> ${esc(l.date)}${l.score!==''?' &middot; '+l.score+'/10':''}<br>${l.obs?'Observations: '+esc(l.obs).replace(/\n/g,'<br>')+'<br>':''}${l.mistakes?'Mistakes: '+esc(l.mistakes).replace(/\n/g,'<br>')+'<br>':''}${l.imp?'Improvements: '+esc(l.imp).replace(/\n/g,'<br>'):''}</p>`).join(''):'<p>No makes logged yet.</p>'}${hist(n).map((h,i)=>`<details><summary><b>${df(h.start)}</b>${h.score!==''&&h.score!=null?' &middot; '+esc(h.score)+'/10':''} <small>${esc(String(h.obs||'').replace(/\s+/g,' ').slice(0,70))}</small></summary>${fld('Observations',h.obs)}${fld('Mistakes',h.mist)}${fld('Improvements',h.imp)}${!(h.obs||h.mist||h.imp)?'<p><small>No notes recorded for this make.</small></p>':''}${calRow(h,i)}<p><button class="b o" data-lv="rep" data-h="${i}">Report</button> <button class="b o" data-lv="dat" data-h="${i}">Data</button> <button class="b o" data-lv="del" data-h="${i}">Delete this make</button></p></details>`).join('')}<label>My notes<textarea id="own" rows="3" style="width:100%">${esc(own)}</textarea></label></div>
 <div id="sheet"><h2>${n} checksheet, ${s.milk} ${c.unit}, start ${tf(S.start)}</h2><table><tr><th></th><th>Step</th><th>Planned</th><th>Temp goal</th><th>Done</th><th>Actual time</th><th>Actual temp</th><th>pH</th></tr>${S.rows.map(x=>`<tr><td>${x.n}</td><td>${esc(x.t)}${subs(x)}${meas(x)}</td><td>${x.par?'':tf(x.a).split(' ')[1]}</td><td>${x.temp!=null?x.temp+'°C':''}</td><td>&#9633;</td><td style="width:70px"></td><td style="width:70px"></td><td>${esc(x.ph||'')}</td></tr>`).join('')}</table></div>
 ${(c.flags||[]).length?`<div class="box noprint"><h3>To check with you</h3>${c.flags.map(x=>'&bull; '+esc(x)).join('<br>')}</div>`:''}
 `;
 const g=id=>document.getElementById(id);g('mode').onchange=e=>{s.mode=e.target.value;render()};g('at').onchange=e=>{if(e.target.value){s.at=e.target.value;render()}};g('milk').onchange=e=>{const v=parseFloat(e.target.value);if(v>0){s.milk=v;render()}};
 const pr=k=>{const dt=g('chartdet'),was=dt.open;if(k==='pc')dt.open=true;document.body.className=k;window.print();document.body.className='';dt.open=was};g('chartdet').ontoggle=()=>{s.chartOpen=g('chartdet').open};g('freedet').ontoggle=()=>{s.freeOpen=g('freedet').open};g('pc').onclick=()=>pr('pc');g('ps').onclick=()=>pr('ps');g('own').onchange=e=>Store.put('notes/'+n+'.json',{text:e.target.value});
 if(g('ed'))g('ed').onclick=()=>{s.draft=cl(D[n]);render()};if(g('dup'))g('dup').onclick=()=>{let nn=n+' (copy)',k=2;while(D[nn])nn=n+' (copy '+(k++)+')';const r=cl(D[n]);r.name=nn;r.ord=(D[n].ord??99)+.5+names.filter(x=>x.startsWith(n+' (copy')).length/100;r.log=[];delete r.draft;delete r.id;Store.put('recipes/'+nn+'.json',r);rebuild();cur=nn;localStorage.setItem('rc.cheese.cur',nn);pl(nn).draft=cl(D[nn]);render()};
 
 }
function saveDraft(n){const s=pl(n),g=id=>document.getElementById(id);const d=s.draft,er=[],o0=d.steps[0]&&d.steps[0].mise?1:0;d.steps.forEach((x,i)=>{if(!String(x.t||'').trim())er.push('Step '+(i+1-o0)+': needs a description.');if(!x.par&&!(Number.isFinite(x.m)&&x.m>=0))er.push('Step '+(i+1-o0)+': needs a time in minutes (or tick alongside).');if(!ATT[x.a])er.push('Step '+(i+1-o0)+': needs an attendance level.')});
  if(mat(d))(d.age||[]).forEach((g,i)=>{if(!String(g.t||'').trim())er.push('Maturing stage '+(i+1)+': needs a description.');if(!(Number.isFinite(g.d)&&g.d>=0))er.push('Maturing stage '+(i+1)+': needs a number of days (0 for a single-day point).')});
  d.ing.forEach((x,i)=>{if(!String(x[2]||'').trim())er.push('Ingredient '+(i+1)+': needs a description.');if(!(Number.isFinite(x[0])&&x[0]>0))er.push('Ingredient '+(i+1)+': needs a quantity.')});
  const nn=String(g('rn')?g('rn').value:n).trim();
  if(nn!==n){if(!nn)er.push('The recipe needs a name.');else if(/[\\/:*?"<>|]/.test(nn))er.push('The name cannot contain any of these characters: \\ / : * ? " < > |');else if(names.some(k=>k!==n&&k.toLowerCase()===nn.toLowerCase()))er.push('There is already a recipe called '+nn+'.');else if(run&&run.cheese===n)er.push('A make of '+n+' is in progress. Finish or discard it before renaming.')}
  if(er.length){const e=g('err');e.style.display='block';e.innerHTML=er.map(esc).join('<br>');e.scrollIntoView();return}
  delete d.isNew;delete s.isNew;
  if(nn!==n){const old=n,rec=cl(d);rec.name=nn;Store.put('recipes/'+nn+'.json',rec);Store.del('recipes/'+old+'.json');
   const np='notes/'+old+'.json',nv=Store.get(np);if(nv!==undefined){Store.put('notes/'+nn+'.json',nv);Store.del(np)}
   Store.keys('makes/').filter(q=>q.endsWith('.json')).forEach(q=>{const h=Store.get(q);if(h&&h.cheese===old){h.cheese=nn;Store.put(q,h)}});
   const ps=P[old];delete ps.draft;P[nn]=ps;delete P[old];cur=nn;localStorage.setItem('rc.cheese.cur',nn);rebuild();keepFile(ps,nn);return render()}
  D[n]=cl(d);Store.put('recipes/'+n+'.json',D[n]);delete s.draft;keepFile(s,n);render()}
function cancelDraft(n){const s=pl(n);delete s.draft;delete s.imp;if(D[n]&&D[n].isNew){Store.del('recipes/'+n+'.json');delete P[n];rebuild()}render()}

/* ---- import a new cheese from a file, photo or pasted text (5.6.0): the same reader as the other tabs, then turned into
   cheese steps. Times, temperatures and pH are picked out of each step's text where they are written; anything not found is
   left blank for you to fill in (Save says which steps still need a time). ---- */
const CU={g:'g',gram:'g',grams:'g',ml:'ml',millilitre:'ml',millilitres:'ml',l:'litres',litre:'litres',litres:'litres',liter:'litres',liters:'litres',tsp:'tsp',teaspoon:'tsp',teaspoons:'tsp',tbsp:'tbsp',tablespoon:'tbsp',tablespoons:'tbsp',cup:'cup',cups:'cup',drop:'drops',drops:'drops'};
function stepFrom(t){const x={t,m:null,temp:null,ph:null,a:'H',par:false};
 const d=/(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(hours?|hrs?|h\b|minutes?|mins?\b)/i.exec(t);
 if(d){const v=parseFloat(d[2]||d[1]);x.m=Math.round(/^h/i.test(d[3])?v*60:v);x.est=true}
 const c=/(\d+(?:\.\d+)?)\s*°?\s*([CF])\b/.exec(t);if(c){const v=parseFloat(c[1]);x.temp=c[2]==='F'?Math.round((v-32)*5/9*10)/10:v}
 const p=/\bpH\s*(?:of|to|at|=)?\s*(\d(?:\.\d+)?)/i.exec(t);if(p)x.ph=p[1];return x}
function toCheeseDraft(n,parsed,meta){const s=pl(n),d=s.draft,w=[];
 if(parsed.name&&!names.some(k=>k!==n&&k.toLowerCase()===parsed.name.toLowerCase()))d.name=parsed.name;
 d.ing=(parsed.ingredients||[]).map(i=>{const u=String(i.unit||'').toLowerCase().replace(/\.$/,''),cu=CU[u];let q=i.amount;
  const nm=(cu||!u?'':i.unit+' ')+i.name+(i.note?', '+i.note:'');return [q==null?null:q,cu||'',nm]});
 const mk=d.ing.find(x=>/milk/i.test(x[2])&&x[0]>0&&(x[1]==='litres'||x[1]==='ml'));
 if(mk){const L=mk[1]==='ml'?mk[0]/1000:mk[0];d.base=d.milk=s.milk=+L.toFixed(2);d.unit='litres'}else w.push('No milk quantity in litres or ml was found, so the amounts are taken as being for '+d.base+' litres. Change the milk line and amounts if that is wrong.');
 const st=(parsed.steps||[]).map(stepFrom);d.steps=[d.steps[0]&&d.steps[0].mise?d.steps[0]:{t:'Mise en place: weigh out all the ingredients and have them ready',m:15,a:'H',mise:true}].concat(st.length?st:[{t:'',m:null,temp:null,ph:null,a:'H',par:false}]);
 d.act=d.steps.length;const nt=st.filter(x=>x.m==null).length;if(nt)w.push(nt+' step'+(nt===1?' has':'s have')+' no time written in it: fill in the minutes before saving.');
 if(st.length)w.push('Times, temperatures and pH were picked out of the text (the plan shows these times with ~). Check each step, the attendance levels and where the chart should end.');
 if(/\b(age|mature|ripen|cave)\b/i.test(meta.text||''))w.push('The recipe mentions ageing: tick “This cheese has a maturing period” and add the stages by hand.');
 if(parsed.notes)w.push('Notes in the original are not copied: see the original text.');
 s.imp={name:meta.name,text:meta.text,warn:(parsed.warnings||[]).concat(w),file:meta.file||null,keep:!!meta.file};render()}
/* With the AI on, its reading (steps with their times, temperatures and pH, and the ageing stages) becomes the draft and the
   ingredient lines are cross-checked against this device's reading; otherwise the device's reading is used as before. */
async function aiDraft(n,text,file,scanned,name){const pt=progressToast('The AI is reading the recipe (10–40 seconds)…');
 try{const a=await AIR.read('cheese',text,file,scanned),chunks=AIR.split(text,a.recipes);let k=0;pt.done();
  if(a.recipes.length>1){const r=await modal('<h3>This file holds '+a.recipes.length+' recipes</h3><p>Choose the one for this new cheese. To bring in another, start a New cheese and import the file again.</p>'+a.recipes.map((x,i)=>'<label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="radio" name="cb-pick" value="'+i+'"'+(i?'':' checked')+' style="width:auto;flex:none"><span><b>'+esc(x.name||'Untitled')+'</b> ('+(x.ingredients||[]).length+' ingredients)</span></label>').join(''),[{label:'Cancel',value:null},{label:'Use this one',cls:'primary',value:o=>+o.querySelector('input[name=cb-pick]:checked').value}]);if(r==null)return true;k=r}
  const j=a.recipes[k],dev=chunks[k]!=null?IMP.parse(chunks[k]):null,s=pl(n),d=s.draft,w=[];
  const ings=j.ingredients.map(i=>{const a0=i.amount==null||i.amount===''?null:+i.amount;return{name:String(i.name).trim(),amount:isFinite(a0)?a0:null,unit:String(i.unit||'').toLowerCase(),note:String(i.note||'').trim(),_flag:i.check?String(i.why||'the AI was not sure of this line'):''}});
  const cc=dev?AIR.cross(ings,dev.ingredients):{nosplit:true,devOnly:[]};if(j.name_from==='text')w.push('This recipe has no title in the file: the AI named it from the text.');
  if(j.name&&!names.some(k=>k!==n&&k.toLowerCase()===String(j.name).toLowerCase()))d.name=String(j.name).trim();
  d.ing=ings.map(i=>{const u=i.unit.replace(/\.$/,''),cu=CU[u];return[i.amount,cu||'',((cu||!u)?'':i.unit+' ')+i.name+(i.note?', '+i.note:'')]});
  const fl=ings.map((i,k)=>i._flag?(k+1)+'. '+d.ing[k][2]+': '+i._flag:'').filter(Boolean);
  const mk=d.ing.find(x=>/milk/i.test(x[2])&&x[0]>0&&(x[1]==='litres'||x[1]==='ml'));
  if(mk){const L=mk[1]==='ml'?mk[0]/1000:mk[0];d.base=d.milk=s.milk=+L.toFixed(2);d.unit='litres'}else w.push('No milk quantity in litres or ml was found, so the amounts are taken as being for '+d.base+' litres.');
  const num=v=>v==null||v===''||!isFinite(+v)?null:+v;
  const st=(j.steps||[]).filter(x=>x&&String(x.text||'').trim()).map(x=>({t:String(x.text).trim(),m:x.alongside?0:num(x.minutes),temp:num(x.temp_c),ph:x.ph?String(x.ph):null,a:'H',par:!!x.alongside}));
  d.steps=[d.steps[0]&&d.steps[0].mise?d.steps[0]:{t:'Mise en place: weigh out all the ingredients and have them ready',m:15,a:'H',mise:true}].concat(st.length?st:[{t:'',m:null,temp:null,ph:null,a:'H',par:false}]);d.act=d.steps.length;
  const ag=(j.ageing||[]).filter(x=>x&&String(x.text||'').trim()).map(x=>({t:String(x.text).trim(),d:num(x.days),temp:num(x.temp_c),ph:''}));
  if(ag.length){d.age=ag;d.mature=true;w.push(ag.length+' maturing stage'+(ag.length===1?' was':'s were')+' read from the recipe: check the days and choose the calendar setting for each.')}
  const nt=st.filter(x=>!x.par&&x.m==null).length;if(nt)w.push(nt+' step'+(nt===1?' has':'s have')+' no time written in the recipe: fill in the minutes before saving.');
  w.push('Attendance is set to hands-on for every step, and the chart ends at the last step: change them as needed.');
  if(j.translated)w.push('Translated from '+(j.language||'the original language')+' by the AI.');
  setTimeout(()=>AIF.offer(AIF.gapsCheese(d),()=>AIF.fillCheese(d),()=>render()),50);
  s.imp={name,text,warn:AIR.summary(cc,a.usage,'',' (listed below)').concat(fl.length?['Flagged lines: '+fl.join(' | ')]:[],cc.devOnly.length?['Found only by this device (not added): '+cc.devOnly.join('; ')]:[],w),file:file||null,keep:!!file};render();return true}
 catch(e){toast('The AI could not read it ('+e.message+'). This device’s reading is used instead.',true);return false}finally{pt.done()}}
async function readInto(n,file){try{const ex=await extractFile(file);if(AIR.on()&&await aiDraft(n,ex.text,file,!!ex.ocr,ex.name))return;toCheeseDraft(n,IMP.parse(ex.text),{name:ex.name,text:ex.text,file})}catch(e){if(!e.silent)toast(e.message,true)}}
function impCard(s){const im=s.imp;
 if(!im)return `<div class="card" id="cb-imp"><h2>Import from a file</h2><div class="dropzone" id="cb-drop">Drop a <b>.pdf</b>, <b>.docx</b>, <b>.txt</b> or a <b>photo</b> of a cheese recipe here, or <button class="b o sm" id="cb-choose">Choose file…</button> <button class="b o sm" id="cb-photo">Photo…</button> <button class="b o sm" id="cb-paste">Paste text…</button><input type="file" id="cb-file" accept=".pdf,.docx,.txt,.text,.md,image/*" hidden><input type="file" id="cb-pfile" accept="image/*" capture="environment" hidden></div>${AIR.hasKey()?`<div style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="cb-ai" style="width:auto;margin:0;flex:none"${AIR.on()?' checked':''}><span>\u2726 Read with the AI as well, cross-checked (the file is sent to Anthropic)</span></div>`:''}<p class="help">The recipe is turned into a draft below for you to check, then Save.</p></div>`;
 return `<div class="card" id="cb-imp"><h2>Draft made from ${esc(im.name)}</h2>${im.warn.map(x=>'<p class="help">ⓘ '+esc(x)+'</p>').join('')}<details><summary class="help" style="cursor:pointer">Show the original text</summary><pre style="white-space:pre-wrap">${esc(im.text)}</pre></details>${im.file?`<div style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="cb-keep" style="width:auto;margin:0;flex:none"${im.keep?' checked':''}><span>Keep a copy of the file in Drive (Recipe Book Data/files) and link it</span></div>`:''}</div>`}
function bindImp(n){const g=id=>document.getElementById(id),s=pl(n);
 if(g('cb-keep'))g('cb-keep').onchange=e=>{s.imp.keep=e.target.checked};if(g('cb-ai'))g('cb-ai').onchange=e=>AIR.setOn(e.target.checked);const dz=g('cb-drop');if(!dz)return;
 g('cb-choose').onclick=()=>g('cb-file').click();g('cb-photo').onclick=()=>g('cb-pfile').click();
 g('cb-file').onchange=g('cb-pfile').onchange=e=>{const f=e.target.files[0];if(f)readInto(n,f)};
 g('cb-paste').onclick=async()=>{const p=modal('<h3>Paste a cheese recipe</h3><textarea id="cb-pt" rows="12" style="width:100%" placeholder="Title, ingredients, method…"></textarea>',[{label:'Cancel',value:null},{label:'Make a draft',cls:'primary',value:o=>o.querySelector('#cb-pt').value}]);const t=await p;if(!t||!t.trim())return;if(AIR.on()&&await aiDraft(n,t,null,false,'Pasted text'))return;toCheeseDraft(n,IMP.parse(t),{name:'Pasted text',text:t})};
 ['dragenter','dragover'].forEach(v=>dz.addEventListener(v,e=>{e.preventDefault();dz.classList.add('over')}));
 ['dragleave','drop'].forEach(v=>dz.addEventListener(v,e=>{e.preventDefault();dz.classList.remove('over')}));
 dz.addEventListener('drop',e=>{const f=e.dataTransfer&&e.dataTransfer.files[0];if(f)readInto(n,f)})}
function keepFile(s,n){const im=s&&s.imp;if(!im)return;delete s.imp;if(!im.file||!im.keep)return;
 storeSourceFile(im.file).then(src=>{const r=byNm(n);if(r){const c=clone(r);c.source=src;RStore.put(recPath(c.id),c);toast('The original file is kept in Drive and linked')}}).catch(e=>toast('The original file was not copied: '+e.message,true))}

const REP={start:'Stage start only',daily:'Every day',weekly:'Every week'};
function renderEdit(n){const c=rc(n),s=pl(n),S=sched(n),isNew=!!(D[n]&&D[n].isNew)||!!s.isNew,g=id=>document.getElementById(id),mt=mat(c);s.subOpen=s.subOpen||{};
 $('#nav').innerHTML=navHtml();
 const ing=c.ing.map(([q,u,t],i)=>`<tr><td class="mv"><button class="mvb" data-act="iup" data-i="${i}" title="Move up">&#9650;</button><button class="mvb" data-act="idown" data-i="${i}" title="Move down">&#9660;</button></td><td><input data-ing="q" data-i="${i}" type="number" step="any" min="0" value="${q??''}" style="width:84px"></td><td><select data-ing="u" data-i="${i}">${sel(u,UN)}</select></td><td><input data-ing="t" data-i="${i}" value="${esc(t)}" style="width:100%"></td><td><button class="b o sm" data-act="idel" data-i="${i}" title="Remove">&#10005;</button></td></tr>`).join('');
 const steps=S.rows.map(x=>{const st=c.steps[x.i],showSub=!x.mise&&((st.sub||[]).length||s.subOpen[x.i]),brk=S.act===x.i+1;
  return `<div class="st${brk?' brk':''}"><div class="mv"><button class="mvb" data-act="up" data-i="${x.i}" title="Move up">&#9650;</button><button class="mvb" data-act="down" data-i="${x.i}" title="Move down">&#9660;</button></div><div class="no">${x.n}</div><div class="sb"><textarea data-f="t" data-i="${x.i}" rows="2">${esc(st.t)}</textarea>${x.mise?'<div class="help">The ingredient list is added here automatically.</div>':''}${showSub?`<textarea data-f="sub" data-i="${x.i}" rows="2" placeholder="Sub-steps, one per line">${esc((st.sub||[]).join('\n'))}</textarea>`:''}
  <div class="meta">${st.ai?`<span class="aimk" data-act="aiok" data-i="${x.i}" title="${esc('Filled in by the AI on '+st.ai.at+' ('+(st.ai.f||[]).map(z=>({m:'time',temp:'temperature',ph:'pH'})[z]).join(', ')+')'+(st.ai.why?': '+st.ai.why:'')+'. Click to confirm.')}">\u2726</span>`:''}<label>Time <input data-f="m" data-i="${x.i}" type="number" min="0" step="any" value="${st.m??''}" style="width:68px"> min</label><label><input type="checkbox" data-f="par" data-i="${x.i}"${st.par?' checked':''}> alongside</label><label>Temp <input data-f="temp" data-i="${x.i}" type="number" step="any" value="${st.temp??''}" style="width:62px"> &deg;C</label><label>pH <input data-f="ph" data-i="${x.i}" value="${esc(st.ph||'')}" style="width:70px"></label><label>Attendance <select data-f="a" data-i="${x.i}">${sel(st.a,ATT)}</select></label><label><input type="radio" name="brk" data-brk="${x.i}"${brk?' checked':''}> chart ends here</label>${x.mise||showSub?'':`<button class="lnk" data-act="subopen" data-i="${x.i}">+ Sub-steps</button>`}<button class="b o sm" data-act="add" data-i="${x.i}">+ Step below</button><button class="b o sm" data-act="del" data-i="${x.i}" title="Remove this step">&#10005;</button></div></div></div>`}).join('');
 const stages=mt?`<div class="edcure"><h3>Maturing stages</h3><table class="edit"><thead><tr><th>Stage</th><th>Days</th><th>Temp &deg;C</th><th>pH</th><th>Calendar</th><th></th></tr></thead><tbody>${(c.age||[]).map((a,i)=>`<tr><td><input data-ag="t" data-i="${i}" value="${esc(a.t)}" style="width:100%" placeholder="e.g. Age in the cave, turn daily"></td><td><input data-ag="d" data-i="${i}" type="number" min="0" step="any" value="${a.d??''}" style="width:70px"></td><td><input data-ag="temp" data-i="${i}" type="number" step="any" value="${a.temp??''}" style="width:62px"></td><td><input data-ag="ph" data-i="${i}" value="${esc(a.ph||'')}" style="width:70px"></td><td><select data-ag="rep" data-i="${i}">${sel(repOf(a),REP)}</select></td><td>${a.ai?`<span class="aimk" data-act="agaiok" data-i="${i}" title="Filled in by the AI on ${esc(a.ai.at)}. Click to confirm.">\u2726</span>`:''}<button class="b o sm" data-act="agdel" data-i="${i}" title="Remove">&#10005;</button></td></tr>`).join('')}</tbody></table><p><button class="b o sm" data-act="agadd">+ Stage</button></p><p class="help">The stages run one after another from the day the make finishes; 0 days is a single-day point (a weigh or taste). They give the Ready date and the Google Calendar events: one event at the start of the stage, or one every day or every week while it runs.</p></div>`:'';
 $('#app').innerHTML=`<div class="rhead"><h2>${isNew?'New recipe':'Edit: '+esc(n)}</h2><div class="actions"><button class="b" id="sv">Save</button><button class="b o" id="cx">Cancel</button></div></div>
 <p class="help">Amounts here are for ${c.base} ${c.unit} of milk; the plan scales them to the milk you choose.</p>
 <div id="err" class="box" style="display:none;border-color:#ff9d94;color:#ff9d94"></div>${(()=>{const gp=AIF.gapsCheese(c);return gp.length?`<div class="card"><p style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span><b>Gaps:</b> ${esc(gp.map(x=>x.t).join(', '))}.</span>${AIR.hasKey()?'<button class="b o sm" id="cb-aifill">\u2726 AI fill in\u2026</button>':''}</p></div>`:''})()}
 ${isNew?impCard(s):''}<div class="card"><div class="form-grid"><label class="f">Name<input id="rn" data-nm="1" value="${esc(c.name||n)}"></label></div><div class="row-inline bookpick"><label class="f" style="flex:1;min-width:220px">Book (from your Library)<select id="cb-book"></select></label><label class="f" style="width:120px">Page<input id="cb-page" value="${esc(c.page||'')}" placeholder="e.g. 112"></label></div></div>
 <div class="edflags"><label class="chk"><input type="checkbox" data-mat="1"${mt?' checked':''}> This cheese has a maturing period</label></div>${stages}
 <div class="card"><h2>Ingredients</h2><div class="tscroll"><table class="edit"><thead><tr><th></th><th>Amount</th><th>Unit</th><th>Ingredient</th><th></th></tr></thead><tbody>${ing}</tbody></table></div><p><button class="b o sm" data-act="iadd">+ Add ingredient</button></p></div>
 <div class="card"><h2>Method</h2><div class="steps">${steps}</div><p class="help">Tick \u201Cchart ends here\u201D on the last step to show on the chart; later steps are listed after a break.</p></div>
 <p><button class="b" id="sv2">Save</button> <button class="b o" id="cx2">Cancel</button></p>`;
 g('sv').onclick=g('sv2').onclick=()=>saveDraft(n);g('cx').onclick=g('cx2').onclick=()=>cancelDraft(n);
 if(g('cb-aifill'))g('cb-aifill').onclick=()=>AIF.go(()=>AIF.fillCheese(s.draft),()=>render());Library.bindBookPick(g('cb-book'),s.draft);g('cb-page').oninput=e=>{s.draft.page=e.target.value.trim()};if(isNew)bindImp(n)}

on('click',e=>{const t=e.target,k=t.dataset&&t.dataset.k;if(k&&D[k]){cur=k;localStorage.setItem('rc.cheese.cur',k);return render()}
 if(!D[cur])return;const s=pl(cur);if(t.classList.contains('chip')){const x=D[cur].steps[+t.dataset.i],o=['H','C','F'];x.a=o[(o.indexOf(x.a)+1)%3];Store.put('recipes/'+cur+'.json',D[cur]);return render()}
 const a=t.dataset&&t.dataset.act;if(!a||!s.draft)return;const d=s.draft,i=+t.dataset.i,st=d.steps;
 if(a==='add'){st.splice(i+1,0,{t:'',m:null,temp:null,ph:null,a:'H',par:false});if(i<d.act)d.act++}
 else if(a==='del'){st.splice(i,1);if(i<d.act)d.act--}else if(a==='up'&&i>0)[st[i-1],st[i]]=[st[i],st[i-1]];else if(a==='down'&&i<st.length-1)[st[i+1],st[i]]=[st[i],st[i+1]];
 else if(a==='iadd')d.ing.push([null,'tsp','']);else if(a==='idel')d.ing.splice(i,1);else if(a==='iup'&&i>0)[d.ing[i-1],d.ing[i]]=[d.ing[i],d.ing[i-1]];else if(a==='idown'&&i<d.ing.length-1)[d.ing[i+1],d.ing[i]]=[d.ing[i],d.ing[i+1]];else if(a==='subopen')(s.subOpen=s.subOpen||{})[i]=true;else if(a==='agadd'){(d.age=d.age||[]).push({t:'',d:null,temp:null,ph:''})}else if(a==='aiok')delete st[i].ai;else if(a==='agaiok')delete d.age[i].ai;else if(a==='agdel')d.age.splice(i,1);render();
 if(['up','down','iup','idown'].includes(a)){const L=a[0]==='i'?d.ing.length:st.length,j=Math.max(0,Math.min(L-1,i+(/up$/.test(a)?-1:1))),fb=document.querySelector('.cb [data-act="'+a+'"][data-i="'+j+'"]');if(fb)fb.focus({preventScroll:false})}});   // 5.9.0: the focus follows the moved line
on('change',e=>{const t=e.target,s=P[cur],d=s&&s.draft;if(!d)return;const i=+t.dataset.i;
 if(t.dataset.nm!==undefined){d.name=t.value;return}
 if(t.dataset.brk!==undefined){d.act=+t.dataset.brk+1;return render()}
 if(t.dataset.mat){d.mature=t.checked;if(t.checked&&!(d.age||[]).length)d.age=[{t:'',d:null,temp:null,ph:''}];return render()}
 if(t.dataset.ag){const g=d.age[i];delete g.ai;if(t.dataset.ag==='t')g.t=t.value;else if(t.dataset.ag==='ph')g.ph=t.value;else if(t.dataset.ag==='rep')g.rep=t.value;else g[t.dataset.ag]=t.value===''?null:parseFloat(t.value);return}
 if(t.dataset.ing){const r=d.ing[i];if(t.dataset.ing==='q')r[0]=t.value===''?null:parseFloat(t.value);else if(t.dataset.ing==='u')r[1]=t.value;else r[2]=t.value;return}
 const f=t.dataset.f;if(!f)return;const x=d.steps[i];if(x.ai&&x.ai.f&&x.ai.f.includes(f)){x.ai.f=x.ai.f.filter(z=>z!==f);if(!x.ai.f.length)delete x.ai}
 if(f==='t')x.t=t.value;else if(f==='sub')x.sub=t.value.split('\n').map(z=>z.trim()).filter(Boolean);else if(f==='m'){x.m=t.value===''?null:parseFloat(t.value);delete x.est}
 else if(f==='temp')x.temp=t.value===''?null:parseFloat(t.value);else if(f==='ph')x.ph=t.value;else if(f==='a')x.a=t.value;else if(f==='par'){x.par=t.checked;if(x.par)x.m=0}render()});
/* ---- live mode ---- */
let run=null,wl=null,ctx=null;const svr=()=>Store.put('run.json',run),nowE=()=>run&&run.pausedAt||Date.now(),allM=()=>Object.assign({},...run.st.map(s=>s.meas));
const clk=ms=>{ms=Math.floor(ms/1000);const h=Math.floor(ms/3600),m=Math.floor(ms%3600/60);return(h?h+':'+pad(m):m)+':'+pad(ms%60)};
function beep(k){try{ctx=ctx||new(window.AudioContext||window.webkitAudioContext)();for(let i=0;i<k;i++){const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+i*.5;o.frequency.value=880;o.connect(g);g.connect(ctx.destination);g.gain.setValueAtTime(.25,t);g.gain.setValueAtTime(0,t+.3);o.start(t);o.stop(t+.35)}}catch(e){}if(k&&navigator.vibrate)navigator.vibrate([200,100,200])}
async function wake(){try{if(navigator.wakeLock)wl=await navigator.wakeLock.request('screen')}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(run&&document.visibilityState==='visible')wake()});
function lsched(){const r=run,now=nowE(),k=r.st.findIndex(x=>!x.done);let t=r.start,p=r.start;return{cur:k,rows:r.rec.steps.map((x,i)=>{const s=r.st[i],p0=p,a=t,m=(x.m||0)*6e4;p+=m;const b=s.done?s.done:i===k?Math.max(a+m+(s.ext||0),now):a+m;t=b;return{...x,att:x.a,i,a,b,p0,n:i+1-(r.rec.steps[0]&&r.rec.steps[0].mise?1:0),sub:x.mise?ingl(r.rec,r.milk):x.sub}})}}
function startRun(){const n=cur,rec=cl(D[n]);run={id:Date.now(),cheese:n,milk:P[n].milk,rec,start:Date.now(),st:rec.steps.map(x=>({done:null,temp:'',ph:'',meas:{},sub:(x.mise?rec.ing:(x.sub||[])).map(()=>false),ext:0})),pausedAt:null,warned:{},fin:{}};svr();beep(0);wake();pl(n).noLive=false;render()}
function alarm(msg,k){beep(k);run.bn=msg;svr();const b=document.getElementById('bn');if(b){b.textContent=msg;b.style.display='block'}}
const navHtml=()=>names.map(k=>`<button class="${k===cur?'on':''}" data-k="${k}">${run&&run.cheese===k?'&#9679; ':''}${k}</button>`).join('');
function renderLive(){const r=run,S=lsched(),c=r.rec,n=r.cheese,k=S.cur,R=S.rows,M=allM(),now=nowE(),ck=t=>new Date(t).getDate()===new Date(r.start).getDate()?tf(t).split(' ')[1]:tf(t),act=R[Math.min(c.act||R.length,R.length)-1];
 const x=k>=0?R[k]:null,st=k>=0?r.st[k]:null,left=x?x.a+(x.m||0)*6e4+(st.ext||0)-now:0,lt=new Date(r.start-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,16);
 $('#nav').innerHTML=navHtml();
 const cv=y=>{if(!y.calc)return'';const m=/^(\w+)\*([\d.]+)$/.exec(y.calc.f),v=m&&parseFloat(M[m[1]])*parseFloat(m[2]);return`<p><b>${y.calc.l}: ${isFinite(v)?(+v.toFixed(2))+' '+y.calc.u:'enter the measurement first'}</b> <small>(${y.calc.d||''})</small></p>`};
 const inp=(l,a)=>`<label>${l}<input ${a} style="width:120px"></label>`;
 const card=x?`<div class="box" style="border:2px solid var(--blue)"><small>Step ${x.n} of ${R[R.length-1].n} &middot; ${ATT[x.att]}${r.pausedAt?' &middot; PAUSED':''}</small><h3 style="font-size:20px;margin:4px 0">${esc(x.t)}</h3>${x.m?`<div style="font:600 36px Georgia" id="cd">${left<0?'+':''}${clk(Math.abs(left))}</div>`:''}
 <p>Planned ${ck(x.p0)} &middot; forecast end ${ck(x.b)}${st.ext?' &middot; extended '+Math.round(st.ext/6e4)+' min':''}${x.temp!=null?' &middot; target '+x.temp+'°C':''}${x.ph?' &middot; pH target '+esc(x.ph):''}</p>
 <div class="bar" style="margin:6px 0">${x.temp!=null?inp('Temp °C (actual)',`type="number" step="any" data-lf="temp" data-i="${k}" value="${esc(st.temp)}"`):''}${x.ph?inp('pH (actual)',`data-lf="ph" data-i="${k}" value="${esc(st.ph)}"`):''}${x.measure?inp(x.measure.l+' ('+x.measure.u+')',`type="number" step="any" data-lf="meas" data-mk="${x.measure.k}" data-i="${k}" value="${esc(st.meas[x.measure.k]||'')}"`):''}</div>${cv(x)}
 ${(x.sub||[]).map((z,j)=>`<label style="flex-direction:row;gap:6px;font-size:15px"><input type="checkbox" data-lf="sub" data-i="${k}" data-j="${j}"${st.sub[j]?' checked':''}> ${esc(z)}</label>`).join('')}
 <p><button class="b" data-lv="done" style="font-size:18px;padding:12px 26px">Done</button> ${x.m?'<button class="b o" data-lv="ext">+5 min</button> ':''}${r.pausedAt?'<button class="b o" data-lv="resume">Resume</button>':'<button class="b o" data-lv="pause">Pause</button>'} <button class="b o" data-lv="undo">Undo last tick</button></p></div>`
 :`<div class="box" style="border:2px solid var(--blue)"><h3>All steps done: save this make</h3><div class="bar">${inp('Result (out of 10)',`type="number" min="0" max="10" step="0.5" data-lf="fin" data-ff="score" value="${esc(r.fin.score||'')}"`)}</div>${[['obs','Observations'],['mist','Mistakes'],['imp','Improvements']].map(([f,l])=>`<label>${l}<textarea rows="2" data-lf="fin" data-ff="${f}" style="width:100%">${esc(r.fin[f]||'')}</textarea></label>`).join('')}<p><button class="b" data-lv="save">Save make</button> <button class="b o" data-lv="undo">Undo last tick</button></p></div>`;
 $('#app').innerHTML=`<h2>${n} <small>live make</small></h2>
 <div class="bar"><label>Real start<input type="datetime-local" data-lf="start" value="${lt}"></label><button class="b o" data-lv="logs">Check logs</button><button class="b o" data-lv="plan">View plan</button><button class="b o" data-lv="cancel">Cancel make</button></div>
 ${lessons(n)}
 <div id="bn" class="box" style="display:${r.bn?'block':'none'};background:#4a3510;border-color:#e0a800;font-weight:600;color:#ffe3a3">${esc(r.bn||'')}</div>
 <div class="sum"><div>Started<b>${tf(r.start)}</b></div><div>Active work forecast to end<b>${ck(act.b)}</b></div><div>Make forecast to end<b>${ck(R[R.length-1].b)}</b></div><div>Steps done<b>${r.st.filter(s=>s.done).length} / ${R.length}</b></div></div>${card}
 <table><tr><th></th><th>Step</th><th>Planned</th><th>Actual / forecast</th><th>Temp</th><th>pH</th><th>Reading</th></tr>${R.map(y=>{const s=r.st[y.i],dn=!!s.done;return`<tr style="${y.i===k?'background:var(--pale)':''}"><td class="n">${dn?'&#10003;':y.n}</td><td>${esc(y.t)}${subs(y)}</td><td>${ck(y.p0)}</td><td>${dn?'<b>'+ck(s.done)+'</b>':'~'+ck(y.b)}</td><td>${y.temp!=null?y.temp+'°C':''}</td><td>${esc(y.ph||'')}</td><td>${[s.temp&&s.temp+'°C',s.ph&&'pH '+s.ph,...Object.entries(s.meas).map(([a,b])=>b&&a+' '+b)].filter(Boolean).join(', ')}</td></tr>`}).join('')}</table>
 ${mat(c)&&c.age.length?`<div class="box"><h3>After the make</h3>${c.age.map(g=>esc(g.t)+(g.d?' ('+g.d+' days)':'')).join('<br>')}</div>`:''}`}
function reportHtml(h){const d=new Date(h.start),nm=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+' '+h.cheese;let body;let p=h.start;const rows=h.rec.steps.map((x,i)=>{const s=h.st[i],p0=p;p+=(x.m||0)*6e4;const ms=Object.entries(s.meas||{}).map(([a,b])=>a+': '+b).join(', ');return`<tr><td>${i+1-(h.rec.steps[0]&&h.rec.steps[0].mise?1:0)}</td><td>${esc(x.t)}</td><td>${tf(p0).split(' ')[1]}</td><td>${s.done?tf(s.done).split(' ')[1]:''}</td><td>${x.temp??''}</td><td>${esc(s.temp)}</td><td>${esc(x.ph||'')}</td><td>${esc(s.ph)}</td><td>${esc(ms)}</td></tr>`}).join('');
 body=`<!doctype html><meta charset="utf-8"><title>${esc(nm)}</title><style>body{font:14px system-ui;margin:24px;color:#10243d}table{border-collapse:collapse}td,th{border:1px solid #bcd;padding:4px 7px;text-align:left}</style><h1>${esc(h.cheese)}, ${df(h.start)}</h1><p>${h.milk} litres of milk. Started ${tf(h.start)}. Result: ${esc(h.score)}/10</p><table><tr><th></th><th>Step</th><th>Planned</th><th>Actual</th><th>Temp goal</th><th>Temp</th><th>pH goal</th><th>pH</th><th>Measured</th></tr>${rows}</table><h3>Observations</h3><p>${esc(h.obs)}</p><h3>Mistakes</h3><p>${esc(h.mist)}</p><h3>Improvements</h3><p>${esc(h.imp)}</p>`;return body}
function dl(h,kind){const d=new Date(h.start),nm=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+' '+h.cheese;let body,type,ext;
 if(kind==='dat'){body=JSON.stringify(h,null,1);type='application/json';ext='json'}else{body=reportHtml(h);type='text/html';ext='html'}
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type}));a.download=nm+'.'+ext;a.click()}
on('click',e=>{const t=e.target.closest&&e.target.closest('[data-lv]');if(!t)return;const a=t.dataset.lv;
 if(a==='logs')return showLogs(cur);if(a==='go')return startRun();if(a==='live'){pl(cur).noLive=false;return render()}if(a==='plan'){pl(cur).noLive=true;return render()}
 if(a==='cal'||a==='calrm'){const h=hist(cur)[+t.dataset.h];return h&&calAction(a,h,t)}
 if(a==='rep'||a==='dat'){const h=hist(cur)[+t.dataset.h];return h&&dl(h,a)}
 if(a==='del'){const h=hist(cur)[+t.dataset.h];return h&&delMake(h)}
 if(!run)return;const k=lsched().cur,s=k>=0?run.st[k]:null,res=()=>{if(run.pausedAt){if(s)s.ext=(s.ext||0)+Date.now()-run.pausedAt;run.pausedAt=null}};
 if(a==='pause')run.pausedAt=Date.now();else if(a==='resume')res();else if(a==='ext'&&s){s.ext=(s.ext||0)+3e5;run.bn=''}
 else if(a==='done'&&s){res();s.done=Date.now();run.bn=''}else if(a==='undo'){const j=(k<0?run.st.length:k)-1;if(j>=0){run.st[j].done=null;run.warned={}}}
 else if(a==='cancel'){if(!confirm('Cancel this make? Readings so far will be lost.'))return;run=null;Store.del('run.json');return render()}
 else if(a==='save'){const f=run.fin||{},h={...run,finished:Date.now(),pausedAt:null,score:f.score||'',obs:f.obs||'',mist:f.mist||'',imp:f.imp||''};const mk=makeName(h);Store.put('makes/'+mk+'.json',h);Store.put('makes/'+mk+'.html',reportHtml(h));run=null;Store.del('run.json');return render()}
 svr();render()});
on('change',e=>{const t=e.target,f=t.dataset&&t.dataset.lf;if(!f||!run)return;const s=run.st[+t.dataset.i];
 if(f==='temp')s.temp=t.value;else if(f==='ph')s.ph=t.value;else if(f==='meas')s.meas[t.dataset.mk]=t.value;else if(f==='sub')s.sub[+t.dataset.j]=t.checked;
 else if(f==='fin')run.fin[t.dataset.ff]=t.value;else if(f==='start'&&t.value)run.start=new Date(t.value).getTime();svr();if(f==='meas'||f==='start')render()});
let rr=0;setInterval(()=>{if(!run||run.pausedAt)return;const S=lsched(),k=S.cur;if(k<0)return;const x=S.rows[k],st=run.st[k],m=(x.m||0)*6e4,left=x.a+m+(st.ext||0)-Date.now(),cd=document.getElementById('cd');if(cd)cd.textContent=(left<0?'+':'')+clk(Math.abs(left));
 const w=run.warned,q=k+':'+(st.ext||0);if(m>0&&left<=0&&!w['e'+q]){w['e'+q]=1;alarm('Step '+x.n+': time is up',2)}else if(m>18e4&&left>0&&left<=12e4&&!w['w'+q]){w['w'+q]=1;alarm('Step '+x.n+' ends in 2 minutes',1)}
 if(++rr%30===0&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName)&&run.cheese===cur&&!(P[cur]&&P[cur].noLive)&&!document.querySelector('details[open]'))render()},1000);
const hist=n=>Store.keys('makes/').filter(p=>p.endsWith('.json')).map(p=>Store.get(p)).filter(h=>h&&h.cheese===n).sort((a,b)=>b.start-a.start);
/* ---- ageing stages of a saved make -> Google Calendar ("Cheese and Salami") ---- */
const CAL_NAME='Cheese and Salami',ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),dayAdd=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const ageRec=h=>D[h.cheese]||h.rec||{};   // current recipe, so stages added later still work for earlier makes
const repOf=g=>g.rep||(/\bdaily\b/i.test(g.t||'')?'daily':'start');   // calendar pattern of a stage; older stages whose text says "daily" default to every day
function ageEvents(h){const rc0=ageRec(h),a=mat(rc0)?rc0.age||[]:[];if(!a.length)return[];
 const dn=(h.st||[]).map(x=>x.done).filter(Boolean),t0=new Date(dn.length?Math.max(...dn):(h.finished||h.start));   // ageing starts when the last step was ticked
 let cur=new Date(t0.getFullYear(),t0.getMonth(),t0.getDate());const ev=[],made=df(h.start);
 a.forEach(g=>{const d=Math.max(0,Math.round(g.d||0)),r=d?repOf(g):'start',e=dayAdd(cur,d),st=cur,
  info=[g.t,d?d+' days (to '+df(e)+')':'',g.temp!=null&&g.temp!==''?g.temp+'\u00B0C':'',g.ph?'pH '+g.ph:''].filter(Boolean).join(' \u00B7 '),
  one=(n,label)=>ev.push({summary:h.cheese+': '+g.t+label,description:'Cheese Book: '+h.cheese+' made '+made+'.\n'+info,start:{date:ymd(dayAdd(st,n))},end:{date:ymd(dayAdd(st,n+1))},colorId:'5'});
  if(r==='daily')for(let n=0;n<d;n++)one(n,' (day '+(n+1)+' of '+d+')');
  else if(r==='weekly')for(let n=0,k=1;n<d;n+=7,k++)one(n,' (week '+k+')');
  else one(0,'');
  cur=e});
 ev.push({summary:h.cheese+': ready',description:'Cheese Book: '+h.cheese+' made '+made+' is ready (end of the ageing stages).',start:{date:ymd(cur)},end:{date:ymd(dayAdd(cur,1))},colorId:'5'});return ev}
function calRow(h,i){if(h.cal)return'<div class="noprint"><p><small>\u2713 '+h.cal.items.length+' ageing events in the calendar \u201C'+esc(CAL_NAME)+'\u201D</small> <button class="b o" data-lv="calrm" data-h="'+i+'">Remove from calendar</button></p></div>';
 const ev=ageEvents(h);if(!ev.length)return mat(ageRec(h))?'<div class="noprint"><p><small>This cheese matures: add its maturing stages under Edit recipe to plan the calendar.</small></p></div>':'';const ds=ev.map(e=>e.start.date).sort();
 return'<div class="noprint"><p><small>Ageing: '+ev.length+' events, '+ds[0]+' to '+ds[ds.length-1]+'</small> <button class="b" data-lv="cal" data-h="'+i+'">Add to Google Calendar</button></p></div>'}
async function calAction(a,h,btn){const path=Store.keys('makes/').find(p=>p.endsWith('.json')&&Store.get(p)===h);if(!path)return;
 if(!Drive.calAdd){alert('Google Calendar is not available in test mode.');return}
 if(btn)btn.disabled=true;
 try{if(a==='cal'){const evs=ageEvents(h);if(evs.length>60&&!confirm('This adds '+evs.length+' events to the calendar \u201C'+CAL_NAME+'\u201D and may take a minute. Continue?'))return;const r=await Drive.calAdd(CAL_NAME,evs);h.cal=r;Store.put(path,h);alert(r.items.length+' events added to the calendar \u201C'+CAL_NAME+'\u201D.')}
  else{if(!confirm('Remove this make\u2019s ageing events from the calendar \u201C'+CAL_NAME+'\u201D?'))return;const n=await Drive.calRemove(h.cal.calId,h.cal.items.map(x=>x.id));delete h.cal;Store.put(path,h);alert(n+' events removed from the calendar.')}}
 catch(er){alert('Calendar: '+(er.message||er)+(er&&er.code==='auth'?'\n\nIf Google did not ask for Calendar access, allow pop-ups for this site and try again.':''))}
 finally{if(btn)btn.disabled=false;render()}}
async function delMake(h){const path=Store.keys('makes/').find(p=>p.endsWith('.json')&&Store.get(p)===h);if(!path)return;
 const calN=h.cal&&h.cal.items?h.cal.items.length:0;
 if(!confirm('Delete the make of '+df(h.start)+' for '+h.cheese+'?\n\nIts notes, report and data are removed from Drive'+(calN?', and its '+calN+' ageing events are taken out of the calendar \u201C'+CAL_NAME+'\u201D':'')+'. This cannot be undone.'))return;
 if(calN&&Drive.calRemove){try{await Drive.calRemove(h.cal.calId,h.cal.items.map(x=>x.id))}catch(er){if(!confirm('The calendar events could not be removed ('+(er.message||er)+'). Delete the make anyway? The events would stay in your calendar.'))return}}
 Store.del(path);Store.del(path.replace(/\.json$/,'.html'));render()}
const fld=(l,v)=>v&&String(v).trim()?`<p class="nt"><b>${l}</b><br>${esc(v).replace(/\n/g,'<br>')}</p>`:'';
const sc10=v=>v!==''&&v!=null?' &middot; '+esc(v)+'/10':'';
function logEntries(n){const c=D[n]||{},L=hist(n).map(h=>({t:df(h.start),d:'',s:h.score,obs:h.obs,mist:h.mist,imp:h.imp}));(c.log||[]).forEach(l=>L.push({t:l.title||'',d:l.date||'',s:l.score,obs:l.obs,mist:l.mistakes,imp:l.imp}));return L}
function lessons(n){const L=logEntries(n).filter(e=>String(e.imp||'').trim()||String(e.mist||'').trim());if(!L.length)return'';
 return `<details class="box noprint"><summary><b>Lessons from earlier makes</b> <small>(${L.length} with improvements or mistakes noted)</small></summary>${L.map(e=>`<div class="nt"><b>${esc(e.t)}</b> ${esc(e.d)}${fld('Improvements',e.imp)}${fld('Mistakes',e.mist)}</div>`).join('<hr style="border:0;border-top:1px solid var(--line)">')}</details>`}
function showLogs(n){const L=logEntries(n),o=document.createElement('div');o.style.cssText='position:fixed;inset:0;background:rgba(16,36,61,.55);z-index:99;display:flex;align-items:center;justify-content:center;padding:12px';o.id='logov';o.className='cb';
 o.innerHTML=`<div style="background:#12355b;color:#eaf1fb;max-width:760px;width:100%;max-height:90vh;overflow:auto;border-radius:8px;padding:14px"><h3 style="margin:0 0 4px">${esc(n)}: logs from earlier makes</h3><small>${L.length} make${L.length===1?'':'s'}, newest first</small>${L.length?L.map(e=>{const b=fld('Improvements',e.imp)+fld('Mistakes',e.mist)+fld('Observations',e.obs);return `<div class="box"><b>${esc(e.t)}</b> ${esc(e.d)}${sc10(e.s)}${b||'<p class="nt"><small>No notes recorded.</small></p>'}</div>`}).join(''):'<p>No makes logged yet.</p>'}<p><button class="b" id="lgc">Close</button></p></div>`;
 document.body.appendChild(o);o.onclick=ev=>{if(ev.target===o||ev.target.id==='lgc')o.remove()}}
const makeName=h=>{const d=new Date(h.start),b=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+' '+h.cheese;let n=b,i=2;while(Store.get('makes/'+n+'.json')!==undefined)n=b+' '+i++;return n};

function rebuild(){Object.keys(D).forEach(k=>delete D[k]);names=[];Store.keys('recipes/').filter(p=>p.endsWith('.json')).forEach(p=>{const r=Store.get(p);if(r&&r.name){D[r.name]=r;names.push(r.name)}});names.sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'}));
 if(!D[cur])cur=names[0]||'';run=Store.get('run.json')||null}
function renderEmpty(){$('#nav').innerHTML='';
 const s=stat,msg=s==='loading'?'Still loading from Drive'+(typeof pullProg==='string'?pullProg:'')+'\u2026 you can bring in your Cheese Book recipes below meanwhile, or wait.':s==='signin'?'Sign in to Google to load your cheese recipes.':'No cheese recipes yet.';
 $('#app').innerHTML=`<div class="card"><h2>Cheese</h2><p>${msg}</p>${s==='signin'?'<p><button class="b" id="cb-si">Sign in with Google</button></p>':''}${s==='signin'?'':`<p><button class="b" id="cb-legacy">Bring in my recipes from Cheese Book</button></p><p class="help">Copies the recipes, notes and saved makes from the Cheese Book folder in your Drive into this app. Nothing in Cheese Book is changed or deleted.</p><p><label class="b o" style="display:inline-block">Or start from a recipe file<input type="file" id="cb-seed" accept=".json,application/json" style="display:none"></label></p>`}</div>`;
 const si=document.getElementById('cb-si');if(si)si.onclick=()=>{Drive.signIn().then(()=>syncNow()).catch(()=>{})};
 const lg=document.getElementById('cb-legacy');if(lg)lg.onclick=importLegacy;
 const sf=document.getElementById('cb-seed');if(sf)sf.onchange=async e=>{const f=e.target.files[0];if(f)importSeed(await f.text())}}
function newRecipe(){let n='New cheese',i=2;while(D[n])n='New cheese '+i++;const r={name:n,base:8,unit:'litres',milk:8,ing:[[8,'litres','Milk']],steps:[{t:'Mise en place: weigh out all the ingredients and have them ready',m:15,a:'H',mise:true},{t:'',m:null,temp:null,ph:null,a:'H',par:false}],act:2,age:[],notes:[],log:[],ord:names.length+1,schema:1};
 D[n]=r;names.push(n);cur=n;try{localStorage.setItem('rc.cheese.cur',n)}catch(e){}pl(n).draft=cl(r);pl(n).isNew=true;render()}
function importSeed(text){try{const j=JSON.parse(text),L=Array.isArray(j)?j:j.recipes||[j];let k=0;L.forEach(r=>{if(r&&r.name&&r.steps){Store.put('recipes/'+r.name+'.json',Object.assign({schema:1},r));k++}});rebuild();render();toast('Imported '+k+' cheese recipe(s)')}catch(e){toast('That file is not a Cheese Book recipe file: '+e.message,true)}}
async function importLegacy(){
 if(!RDrive.legacyList){toast('This needs Google Drive.',true);return}
 try{toast('Looking in the Cheese Book folder\u2026');const L=await RDrive.legacyList('Cheese Book');
  const todo=L.filter(f=>/^(recipes|notes|makes)\//.test(f.path)||f.path==='run.json').filter(f=>/^recipes\//.test(f.path)?!byNm(f.path.slice(8,-5)):RStore.get(cp(f.path))===undefined);
  if(!L.length){toast('No Cheese Book folder was found. It may need the same Google account.',true);return}
  let done=0,bad=0;const q=todo.slice();
  await Promise.all([0,1,2,3].map(async()=>{while(q.length){const f=q.shift();try{const t=await RDrive.legacyGet(f.id);if(/^recipes\//.test(f.path)){const c=JSON.parse(t);if(c&&c.name&&!byNm(c.name)){delete c.id;Store.put('recipes/'+c.name+'.json',c)}}else{const dest=cp(f.path);RStore.put(dest,dest.endsWith('.json')?JSON.parse(t):t)}done++;if(done%10===0)toast('Brought in '+done+' of '+todo.length+'\u2026')}catch(e){bad++}}}));
  rebuild();render();toast('Brought in '+done+' file(s) from Cheese Book'+(L.length-todo.length?' ('+(L.length-todo.length)+' already here)':'')+(bad?', '+bad+' could not be read':''),!!bad)
 }catch(e){toast('Cheese Book import: '+(e.message||e),true)}}
function migrateOld(){   // 5.2.x kept cheese recipes in the cheese folder; copy any not yet in the shared list (the old files are left alone)
 if(stat==='loading'||stat==='signin')return 0;let n=0;const have=new Set(cheeseRecs().map(r=>r.name));
 RStore.keys('cheese/').filter(p=>p.endsWith('.json')).forEach(p=>{const c=RStore.get(p);if(c&&c.name&&!have.has(c.name)&&!RStore.keys('recipes/').some(k=>{const r=RStore.get(k);return r&&String(r.name).toLowerCase()===c.name.toLowerCase()})){const cc=Object.assign({},c);delete cc.id;Store.put('recipes/'+c.name+'.json',cc);have.add(c.name);n++}});
 if(n)toast('Moved '+n+' cheese recipe(s) into the shared recipe list');return n}
function select(n){if(n){cur=n;try{localStorage.setItem('rc.cheese.cur',n)}catch(e){}}}
function show(){migrateOld();rebuild();render()}
function refreshIfEmpty(){if(active()&&!names.length)show()}
return {select,refreshIfEmpty,show,newRecipe,importLegacy,rebuild};
})(Store, Drive);
