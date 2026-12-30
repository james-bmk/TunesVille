'use strict';
// Guitar chord positions: one playable shape for every chord of a whole progression.
// Shapes, fingerings and required notes come from the voicing engine in guitar-chords.js. The planner
// (gpPlan) is also used by Guitar Accompaniment. Bilingual text lives here (see gsT).
const gpKey='fretlab-guitar-positions-v1',gpMaxLocks=200,gpShown=6;
const gpPositions={any:['Anywhere on the neck','Bất kỳ đâu trên cần'],open:['Open chords','Hợp âm mở (dây buông)'],low:['Low neck (up to fret 5)','Đầu cần (đến ngăn 5)'],middle:['Middle (from frets 4 to 8)','Giữa cần (từ ngăn 4 đến 8)'],high:['High (fret 8 and up)','Cao (từ ngăn 8)']};
const gpFits={open:v=>v.open,low:v=>v.max<=5,middle:v=>v.min>=4&&v.max<=8,high:v=>v.min>=8};
const gpChordKey=c=>c.pc+'|'+c.q+'|'+c.bass+'|'+(c.bass!==c.pc||c.raw?.includes('/')?1:0);
const gpId=v=>v.positions.join(',');
// A saved chord key is a root, a supported chord type, a bass note and the slash flag (see gpChordKey).
function gpKeyValid(key){
 const m=/^(\d{1,2})\|([^|]*)\|(\d{1,2})\|[01]$/.exec(key);
 return !!m&&Number(m[1])<12&&flOwn(cpQualities,m[2])&&Number(m[3])<12;
}
// The fret the hand sits at: the barre, or else the lowest fretted note.
const gpHand=v=>{const f=v.positions.filter(f=>f>0);return v.barre?v.barre.fret:f.length?Math.min(...f):0};

// ---------- Saved choices ----------
const gpDefaults={level:'beginner',position:'any',compact:false,noBarre:false,inversions:false,same:true,locks:{}};
function gpClean(v){
 const p={...gpDefaults,locks:{}};if(!v||typeof v!=='object'||Array.isArray(v))return p;
 if(gsLevels.includes(v.level))p.level=v.level;if(flOwn(gpPositions,v.position))p.position=v.position;
 for(const k of ['compact','noBarre','inversions','same'])p[k]=flBool(v[k],p[k]);
 if(v.locks&&typeof v.locks==='object')for(const [key,id] of Object.entries(v.locks).slice(0,gpMaxLocks))
  if(gpKeyValid(key)&&typeof id==='string'&&/^(-1|\d{1,2})(,(-1|\d{1,2})){5}$/.test(id))p.locks[key]=id;
 return p;
}
let gpPrefs=gpClean(null);
try{gpPrefs=gpClean(JSON.parse(localStorage.getItem(gpKey)||'null'))}catch{}
const gpStore=flTabStore(gpKey,raw=>{
 let saved;try{saved=JSON.parse(raw)}catch{return false}
 gpPrefs=gpClean(saved);if(page==='gchords'){gsStop();gsRender();}gaShapesChanged();return true;
});
const gpStale=()=>toast(gsT('This changed in another tab. The latest version is shown; make your change again.','Nội dung này đã được đổi ở tab khác. Bản mới nhất đang hiển thị; hãy chỉnh lại lần nữa.'));
// Another tab changed a song or the progression: a source being shown here is read again.
function gpRefresh(){if(page==='gchords'&&gcTab==='changes'&&gpSource!=='mine'){gsStop();gsRender();}}
// A change is applied to the latest saved choices, never over them.
function gpSave(change){
 if(gpStore.sync()){gpStale();return false;}
 change();
 try{if(!gpStore.write(JSON.stringify({v:1,...gpPrefs}))){gpStale();return false;}}catch{toast(gsT('This setting could not be saved on this browser.','Không thể lưu cài đặt này trên trình duyệt.'));}
 // Choices made now replace the shapes handed to Accompaniment earlier.
 gaForgetShapes();return true;
}

// ---------- Planning ----------
// A power chord is normally played low: two or three neighbouring strings from the E or A string.
const gpPowerShape=v=>{const s=v.positions.map((f,i)=>f<0?-1:i).filter(i=>i>=0);return s.length<=3&&s[0]<=1&&s.at(-1)-s[0]===s.length-1;};
// Shapes allowed for a chord. When nothing satisfies every preference, as few as possible are set aside.
// `list` is what the planner chooses from; `options`, offered for picking by hand, also has inversions.
function gpCandidates(c,prefs){
 const all=gsVoicings(c),max=gsLevels.indexOf(prefs.level),rules=[];
 // Root in the bass unless inversions are wanted. Slash chords already keep their stated bass.
 if(!prefs.inversions&&c.bass===c.pc)rules.push(['root',v=>v.bass===c.pc]);
 if(prefs.compact)rules.push(['compact',v=>v.max-v.min<=2&&!v.inner]);
 if(flOwn(gpFits,prefs.position))rules.push(['position',gpFits[prefs.position]]);
 if(prefs.noBarre)rules.push(['barre',v=>!v.barre]);
 rules.push(['level',v=>gsLevels.indexOf(v.level)<=max]);
 if(c.q==='5')rules.push(['power',gpPowerShape]);
 const usual=gsPickVoicings(c,prefs.level).list;
 const pick=set=>{
  // Bit i set means rule i is set aside; earlier rules are given up first.
  for(let drop=0;drop<1<<set.length;drop++){
   const pool=all.filter(v=>set.every(([,fits],i)=>drop>>i&1||fits(v)));
   if(pool.length)return {list:[...new Set([...pool.slice(0,12),...usual.filter(v=>pool.includes(v))])],drop};
  }
  return {list:[],drop:0};
 };
 const main=pick(rules),options=pick(rules.filter(r=>r[0]!=='root')).list;
 // An inversion is explained with the shape itself.
 return {list:main.list,options:[...new Set([...main.list,...options])],relaxed:rules.filter((_,i)=>main.drop>>i&1).map(r=>r[0]).filter(r=>r!=='root'&&r!=='power')};
}
// What changes between two shapes. A finger is held only when it stays on the same string and fret.
function gpMove(a,b){
 const held=[],moving=new Set();let notes=0;
 for(let s=0;s<6;s++){
  const f=b.positions[s];if(f<0)continue;
  const same=a.positions[s]===f;if(same)notes++;
  if(f>0){if(same&&a.fingers[s]===b.fingers[s])held.push(s);else moving.add(b.fingers[s]);}
 }
 return {frets:gpHand(b)-gpHand(a),held,fingers:moving.size,notes};
}
const gpCost=(a,b)=>{const m=gpMove(a,b);return Math.abs(m.frets)*3+m.fingers*1.5-m.held.length*2-m.notes*.5+(b.barre&&!a.barre?2:0)};
const gpShapeCost=v=>v.score*.3;
// The cost of playing a whole path, including the return to the first chord when it loops.
function gpTotal(path,loop){
 const chain=path.filter(Boolean);
 return chain.reduce((n,v,i)=>n+gpShapeCost(v)+(i?gpCost(chain[i-1],v):0),0)+(loop&&chain.length>1?gpCost(chain.at(-1),chain[0]):0);
}
const gpMemo=()=>{const seen=new Map();return (a,b)=>{let row=seen.get(a);if(!row)seen.set(a,row=new Map());let n=row.get(b);if(n===undefined)row.set(b,n=gpCost(a,b));return n}};
// Best shape for every chord in turn (dynamic programming). A loop is closed by trying each first shape.
function gpShortest(chain,loop,cost){
 const closes=loop&&chain.length>1;let best=null;
 for(const first of closes?chain[0].map(v=>[v]):[chain[0]]){
  let rows=first.map(v=>({v,cost:gpShapeCost(v),back:null}));
  for(let i=1;i<chain.length;i++)rows=chain[i].map(v=>{
   let back=rows[0],least=Infinity;
   for(const r of rows){const n=r.cost+cost(r.v,v);if(n<least){least=n;back=r}}
   return {v,cost:least+gpShapeCost(v),back};
  });
  for(const r of rows){const total=r.cost+(closes?cost(r.v,first[0]):0);if(!best||total<best.total)best={total,row:r};}
 }
 const path=[];for(let r=best.row;r;r=r.back)path.unshift(r.v);return path;
}
// One shape per chord name, chosen for the whole progression: start from several places on the neck and
// keep swapping a chord's shape while the total gets cheaper.
function gpUniform(keys,sets,loop,cost,start){
 const names=[...new Set(keys)],options=new Map(names.map(k=>[k,sets[keys.indexOf(k)]])),count=new Map(),pairs=new Map();
 keys.forEach((k,i)=>{
  count.set(k,(count.get(k)||0)+1);
  if(i<keys.length-1||loop&&keys.length>1){const next=keys[(i+1)%keys.length],id=k+'>'+next,p=pairs.get(id);if(p)p.n++;else pairs.set(id,{a:k,b:next,n:1});}
 });
 const links=[...pairs.values()];
 const total=pick=>names.reduce((n,k)=>n+count.get(k)*gpShapeCost(pick.get(k)),0)+links.reduce((n,l)=>n+l.n*cost(pick.get(l.a),pick.get(l.b)),0);
 const nearest=(list,fret)=>list.reduce((a,b)=>Math.abs(gpHand(b)-fret)+gpShapeCost(b)<Math.abs(gpHand(a)-fret)+gpShapeCost(a)?b:a);
 const starts=[new Map(names.map(k=>[k,start[keys.indexOf(k)]])),...[0,3,5,7,9].map(f=>new Map(names.map(k=>[k,nearest(options.get(k),f)])))];
 let best=null;
 for(const pick of starts){
  let now=total(pick);
  for(let pass=0;pass<6;pass++){
   let changed=false;
   for(const k of names)for(const v of options.get(k)){
    const was=pick.get(k);if(v===was)continue;pick.set(k,v);const n=total(pick);
    if(n<now-1e-9){now=n;changed=true;}else pick.set(k,was);
   }
   if(!changed)break;
  }
  if(!best||now<best.now)best={now,pick};
 }
 return keys.map(k=>best.pick.get(k));
}
const gpPlanCache=new Map();
// chords: parsed chords. choices: shapes picked by hand, keyed by chord (or place:chord when shapes may differ).
// held: shapes already chosen for each place in the progression (ids, or null).
// Returns, per chord, the chosen shape (null when none can be played), the shapes to choose from, the
// preferences set aside and whether the shape was fixed by hand.
function gpPlan(chords,prefs=gpPrefs,choices={},loop=true,held=[]){
 const cacheId=JSON.stringify([chords.map(gpChordKey),prefs,choices,loop,held]),hit=gpPlanCache.get(cacheId);if(hit)return hit;
 const entries=chords.map((c,i)=>{
  const key=gpChordKey(c),found=gpCandidates(c,prefs);
  const byId=id=>id&&gsVoicings(c).find(v=>gpId(v)===id);
  const picked=byId(held[i])||byId(choices[prefs.same?key:i+':'+key]),locked=byId(flOwn(prefs.locks,key)?prefs.locks[key]:null),fixed=picked||locked;
  return {key,list:found.list,options:found.options,relaxed:fixed?[]:found.relaxed,fixed:picked?'choice':locked?'lock':null,use:fixed?[fixed]:found.list};
 });
 const at=entries.map((e,i)=>e.use.length?i:-1).filter(i=>i>=0),path=entries.map(()=>null);
 if(at.length){
  const cost=gpMemo(),chain=at.map(i=>entries[i].use);
  let best=gpShortest(chain,loop,cost);
  // A held shape may differ between two places of one chord, so each is kept as its own group.
  if(prefs.same)best=gpUniform(at.map(i=>held[i]?entries[i].key+'#'+held[i]:entries[i].key),chain,loop,cost,best);
  at.forEach((i,n)=>{path[i]=best[n]});
 }
 const result={path,entries};
 if(gpPlanCache.size>40)gpPlanCache.clear();gpPlanCache.set(cacheId,result);return result;
}

// ---------- Plain-language notes about a shape ----------
const gpRelaxed={compact:['a compact shape','thế bấm gọn'],position:['your neck position','vị trí trên cần bạn chọn'],barre:['a shape without a barre','thế không chặn (barre)'],level:['your difficulty level','mức độ khó bạn chọn']};
const gpPositionName=v=>v.open?gsT('open position','thế mở'):gsT('fret ','ngăn ')+gpHand(v);
// The CAGED form a major or minor shape belongs to, if it is one.
function gpCagedForm(c,v){
 if(!['','m'].includes(c.q)||c.bass!==c.pc)return null;
 const match=cagedShapes(c.pc,c.q==='m'?'minor':'major').find(s=>[0,12].some(up=>v.positions.every((f,n)=>f<0||s.positions[n]>=0&&s.positions[n]+up===f)));
 return match?match.name:null;
}
function gpTradeoffs(c,v,entry,forms=true){
 const out=[];
 if(entry.relaxed.length)out.push(gsT('No shape for '+c.label+' has ','Không có thế '+c.label+' đạt ')+entry.relaxed.map(r=>gsT(...gpRelaxed[r])).join(gsT(' and ',' và '))+gsT(', so the closest one is shown.',', nên hiển thị thế gần nhất.'));
 if(v.omitted.length){
  const names=v.omitted.map(p=>gsSpell(c,p)+' ('+c.labels[c.pcs.indexOf(p)]+')').join(', ');
  out.push(gsT('Leaves out '+names+'. It is optional: the chord still sounds like '+c.label+', a little thinner.','Bỏ nốt '+names+'. Đây là nốt tùy chọn: hợp âm vẫn đúng chất '+c.label+', chỉ mỏng hơn một chút.'));
 }
 if(v.bass!==c.pc&&c.bass===c.pc)out.push(gsT('The lowest note is '+gsSpell(c,v.bass)+', not the root (an inversion). It saves hand movement but sounds less settled.','Nốt trầm nhất là '+gsSpell(c,v.bass)+', không phải nốt gốc (thế đảo). Đỡ di chuyển tay nhưng nghe kém vững hơn.'));
 const form=forms&&gpCagedForm(c,v);if(form)out.push(gsT('This is the CAGED '+form+' form.','Đây là hình '+form+' trong hệ CAGED.'));
 return out;
}
function gpAdvice(a,b){
 const m=gpMove(a,b),n=Math.abs(m.frets);
 const held=m.held.map(s=>gsT('finger '+b.fingers[s]+' on the '+gsStringName(s)+' string','ngón '+b.fingers[s]+' trên dây '+gsStringName(s)));
 const direction=!n?gsT('Your hand stays where it is.','Bàn tay giữ nguyên vị trí.')
  :m.frets>0?gsT('Move your hand '+n+(n===1?' fret':' frets')+' toward the guitar body (higher frets).','Dời tay '+n+' ngăn về phía thân đàn (ngăn cao hơn).')
  :gsT('Move your hand '+n+(n===1?' fret':' frets')+' toward the headstock (lower frets).','Dời tay '+n+' ngăn về phía đầu đàn (ngăn thấp hơn).');
 return (held.length?gsT('Keep down ','Giữ nguyên ')+held.join(', ')+'. ':m.fingers?gsT('Lift and place the fingers together. ','Nhấc và đặt các ngón cùng lúc. '):'')+direction;
}
function gpFacts(c,a,b){
 const out=[gpPositionName(b),...(b.bass!==c.pc&&c.bass===c.pc?[gsT('inversion, '+gsSpell(c,b.bass)+' in the bass','thế đảo, nốt trầm là '+gsSpell(c,b.bass))]:[]),gsT('spans ','trải ')+(b.max-b.min+1)+gsT(b.max===b.min?' fret':' frets',' ngăn')];
 if(a){const m=gpMove(a,b),n=Math.abs(m.frets);out.push(n?gsT('hand moves ','tay dời ')+n+gsT(n===1?' fret':' frets',' ngăn'):gsT('hand stays','tay đứng yên'),gsT('fingers to move: ','ngón phải dời: ')+m.fingers,gsT('shared notes: ','nốt chung: ')+m.notes);}
 out.push(b.omitted.length?gsT('leaves out optional notes','bỏ nốt tùy chọn'):gsT('every chord note','đủ mọi nốt hợp âm'));
 if(b.barre)out.push(gsT('barre','chặn (barre)'));
 return out.join(' · ');
}

// ---------- The progression being worked on ----------
// Session only: the source, the selected chord and hand-picked shapes are never stored.
let gpSource='mine',gpStep=0,gpChoices={},gpSent=null;
const gpSources=()=>[['mine',gsT('Picked here','Chọn tại đây')],...(gpSent?[['sent',gsT('From Accompaniment','Từ Đệm đàn')]]:[]),['builder',gsT('My progression (Progressions)','Vòng của tôi (Vòng hợp âm)')],...songAll().map(s=>['song:'+s.id,s.title])];
// The chords of a source. Songs and Progressions are read the same way Play Along reads them.
function gpData(){
 // The progression handed over by Accompaniment, as it was played there.
 if(gpSource==='sent'&&gpSent)return {chords:gpSent.chords,problem:'',trimmed:false,loop:gpSent.loop};
 if(gpSource!=='mine'){
  const song=songAll().find(s=>'song:'+s.id===gpSource);
  if(gpSource==='builder'||song){
   const data=bsRead(gpSource,{transpose:song?loadSongTranspose(song):0,meter:null,bpm:null,chart:'',chartMeter:4,key:-1});
   return {chords:data.chords.map(x=>x.c),problem:data.problem,trimmed:!!data.trimmed,loop:gpSource==='builder'&&builder.loop};
  }
  gpSource='mine';
 }
 return {chords:gcSeq.map(s=>gsChord(s.pc,s.q)),problem:'',trimmed:false,loop:true};
}
function gpCurrent(){
 const data=gpData(),plan=gpPlan(data.chords,gpPrefs,gpChoices,data.loop),n=data.chords.length;
 gpStep=Math.max(0,Math.min(n-1,gpStep));
 const next=n>1&&(data.loop||gpStep<n-1)?(gpStep+1)%n:null,prev=n>1&&(data.loop||gpStep>0)?(gpStep-1+n)%n:null;
 return {data,plan,next,prev};
}
function gpPick(value){
 gsStop();if(gpSources().some(([id])=>id===value)){gpSource=value;gpStep=0;gpChoices={};}gsRender();
}
function gpSelect(i){gsStop();gpStep=flNumber(i,0,9999,0,true);gsRender()}
function gpSet(key,value){
 gsStop();
 gpSave(()=>{
  if(key==='level'&&gsLevels.includes(value))gpPrefs={...gpPrefs,level:value};
  else if(key==='position'&&flOwn(gpPositions,value))gpPrefs={...gpPrefs,position:value};
  else if(['compact','noBarre','inversions','same'].includes(key))gpPrefs={...gpPrefs,[key]:value===true};
 });
 gsRender();
}
// The ranked shapes for the selected chord, judged by the change from the chord before and to the one after.
function gpRanked(current=gpCurrent()){
 const {plan,next,prev}=current,entry=plan.entries[gpStep];if(!entry)return [];
 const cost=v=>gpShapeCost(v)+(prev!==null&&plan.path[prev]?gpCost(plan.path[prev],v):0)+(next!==null&&plan.path[next]?gpCost(v,plan.path[next]):0);
 const chosen=plan.path[gpStep],list=[...new Set([...entry.options,...(chosen?[chosen]:[])])].sort((a,b)=>cost(a)-cost(b)||a.score-b.score);
 const short=list.slice(0,gpShown);if(chosen&&!short.includes(chosen))short.push(chosen);
 return short;
}
const gpChoiceKey=entry=>gpPrefs.same?entry.key:gpStep+':'+entry.key;
function gpUse(id){
 gsStop();const {data,plan}=gpCurrent(),entry=plan.entries[gpStep],c=data.chords[gpStep];
 const v=c&&gsVoicings(c).find(x=>gpId(x)===id);if(!v)return;
 gpChoices[gpChoiceKey(entry)]=id;gaForgetShapes();
 // A kept shape follows the choice, so it never fights it.
 if(flOwn(gpPrefs.locks,entry.key))gpSave(()=>{gpPrefs={...gpPrefs,locks:{...gpPrefs.locks,[entry.key]:id}};});
 gsRender();
}
function gpShapeStep(delta){
 const current=gpCurrent(),list=gpRanked(current),chosen=current.plan.path[gpStep];if(list.length<2)return;
 gpUse(gpId(list[(list.indexOf(chosen)+delta+list.length)%list.length]));
}
// Keeping a shape uses it for this chord everywhere, and remembers it.
function gpLock(){
 gsStop();const {plan}=gpCurrent(),entry=plan.entries[gpStep],v=plan.path[gpStep];if(!v)return;
 const kept=flOwn(gpPrefs.locks,entry.key);
 if(gpSave(()=>{const locks={...gpPrefs.locks};if(kept)delete locks[entry.key];else if(Object.keys(locks).length<gpMaxLocks)locks[entry.key]=gpId(v);gpPrefs={...gpPrefs,locks};})){
  // Releasing a shape lets the planner choose again, so the hand-picked one is dropped too.
  if(kept){delete gpChoices[entry.key];delete gpChoices[gpStep+':'+entry.key];}
 }
 gsRender();
}
function gpReset(){gsStop();gpChoices={};gpSave(()=>{gpPrefs={...gpPrefs,locks:{}};});gsRender()}

// ---------- Sound ----------
function gpHear(id){
 gsStop();const {data,plan}=gpCurrent(),c=data.chords[gpStep];
 const v=id?c&&gsVoicings(c).find(x=>gpId(x)===id):plan.path[gpStep];if(v){audio();gsStrum(v)}
}
function gpHearAll(){
 gsStop();const {plan}=gpCurrent();if(!plan.path.some(Boolean))return;audio();
 plan.path.forEach((v,i)=>{
  if(v)gsStrum(v,false,i*1500);
  seqTimers.push(setTimeout(()=>{if(page!=='gchords')return;gpStep=i;gsRender()},i*1500));
 });
}

// ---------- Links with other tools ----------
function gpOpen(source,step=0,choices={}){gsStop();gpSource=source;gpStep=step;gpChoices={...choices};gcTab='changes';go('gchords');gsRender();}
function gpFromSong(){const s=songCurrent();if(s){const at=songActive;gpOpen('song:'+s.id);gpStep=at;gsRender();}}
function gpFromBuilder(){
 if(!builder.items.length){toast(gsT('Add a chord to your progression first.','Hãy thêm hợp âm vào vòng trước.'));return;}
 gpOpen('builder');
}

// ---------- View (the Changes tab of Guitar chords) ----------
function gpCheck(key,label){return `<label class="check"><input type="checkbox" data-gs-key="gp-${key}" ${gpPrefs[key]?'checked':''} onchange="gpSet('${key}',this.checked)"> ${label}</label>`}
function gpFigure(c,v,heading){
 return `<figure><figcaption>${heading}: <b>${escapeHTML(c.label)}</b>${v?' · '+escapeHTML(gpPositionName(v)):''}</figcaption>${v?gsDiagram(c,v):`<p class="notice">${gsT('No playable shape.','Không có thế bấm được.')}</p>`}</figure>`;
}
function gcChangesView(){
 const level={beginner:gsT('Beginner','Mới học'),intermediate:gsT('Intermediate','Trung cấp'),advanced:gsT('Advanced','Nâng cao')};
 const current=gpCurrent(),{data,plan,next,prev}=current,chords=data.chords;
 const top=`<section class="card gs-card gp-card"><h2>${gsT('Smooth chord changes','Chuyển hợp âm mượt')}</h2><p>${gsT('Shapes are chosen for the whole progression, so your hand moves as little as possible.','Thế bấm được chọn cho cả vòng hợp âm, để bàn tay di chuyển ít nhất.')}</p>
 <div class="gs-pick">${gsSelect('gpSource',gsT('Progression','Vòng hợp âm'),gpSources().map(([id,name])=>[escapeHTML(id),escapeHTML(name)]),escapeHTML(gpSource),'gpPick(this.value)')}${gsSelect('gpLevel',gsT('Difficulty','Độ khó'),gsLevels.map(l=>[l,level[l]]),gpPrefs.level,"gpSet('level',this.value)")}</div>`;
 const edit=gpSource==='mine'?fold('gc-edit',gsT('Change the chords','Đổi hợp âm'),`<p class="small">${gsT('Pick a root and type, then add it.','Chọn nốt gốc và loại rồi thêm vào.')}</p><div class="gs-pick">${gsSelect('gcRoot',gsT('Root','Nốt gốc'),gsRootItems(),gcRoot,"gcSet('root',this.value)")}${gsSelect('gcQ',gsT('Chord type','Loại hợp âm'),[...gsCommon,...gsMore].map(q=>[q,gsQLabel(q)]),gcQuality,"gcSet('quality',this.value)")}</div><div class="actions"><button type="button" class="btn secondary" onclick="gcAdd()" ${gcSeq.length>=8?'disabled':''}>${gsT('Add chord','Thêm hợp âm')}</button><button type="button" class="btn ghost" onclick="gcRemove()" ${gcSeq.length<2?'disabled':''}>${gsT('Remove selected','Bỏ hợp âm đang chọn')}</button></div>`):'';
 if(!chords.length)return top+`<p class="notice" role="status">${escapeHTML(data.problem||gsT('There are no chords here yet.','Chưa có hợp âm nào.'))}</p>${edit}</section>`;
 const c=chords[gpStep],v=plan.path[gpStep],entry=plan.entries[gpStep],ranked=gpRanked(current),kept=flOwn(gpPrefs.locks,entry.key);
 // Every chord of the progression is on screen in playing order, so nothing needs to be pressed while playing.
 const sheet=chords.map((x,i)=>{
  const shape=plan.path[i],where=shape?gpPositionName(shape):gsT('No playable shape.','Không có thế bấm được.');
  return `<button type="button" class="gp-chord${i===gpStep?' on':''}" data-gs-key="step${i}" aria-pressed="${i===gpStep}" onclick="gpSelect(${i})"><span class="gp-chord-head"><b>${i+1}. ${escapeHTML(x.label)}</b><small>${escapeHTML(where)}</small></span>${shape?gsDiagram(x,shape):''}</button>`;
 }).join('');
 const notes=v?gpTradeoffs(c,v,entry):[gsT('No playable shape for '+c.label+' with these notes. It is left out rather than shown incomplete.','Không có thế bấm được cho '+c.label+' với đủ các nốt. Hợp âm này được bỏ trống thay vì hiển thị thiếu.')];
 const move=v&&next!==null&&plan.path[next]?gsT('To '+chords[next].label+': ','Sang '+chords[next].label+': ')+gpAdvice(v,plan.path[next]):'';
 const alternatives=v?ranked.map((x,i)=>`<li class="gp-option${x===v?' on':''}">${gsDiagram(c,x)}<div><p><b>${i+1}. ${x===v?gsT('Selected','Đang chọn'):gsT('Option','Lựa chọn')}</b></p><p class="small">${escapeHTML(gpFacts(c,prev!==null?plan.path[prev]:null,x))}</p><div class="actions"><button type="button" class="btn ghost smallbtn" onclick="gpHear('${gpId(x)}')">${gsT('Hear','Nghe')}</button><button type="button" class="btn secondary smallbtn" data-gs-key="use${i}" aria-pressed="${x===v}" onclick="gpUse('${gpId(x)}')">${gsT('Use this shape','Dùng thế này')}</button></div></div></li>`).join(''):'';
 return top+`
 ${data.problem?`<p class="notice" role="status">${escapeHTML(data.problem)}</p>`:''}
 ${data.trimmed?`<p class="small">${gsT('Only the first 200 chords are used.','Chỉ dùng 200 hợp âm đầu tiên.')}</p>`:''}
 <div class="gp-sheet" role="group" aria-label="${gsT('Your chords','Hợp âm của bạn')}">${sheet}</div>
 ${move?`<p>${escapeHTML(move)}</p>`:''}
 ${notes.map(n=>`<p class="small">${escapeHTML(n)}</p>`).join('')}
 ${v?`${ranked.length>1?`<div class="gs-stepper"><button type="button" class="btn secondary" data-gs-key="gp-prev" onclick="gpShapeStep(-1)">${gsT('Previous shape','Thế trước')}</button><span>${ranked.indexOf(v)+1} / ${ranked.length}</span><button type="button" class="btn secondary" data-gs-key="gp-next" onclick="gpShapeStep(1)">${gsT('Next shape','Thế sau')}</button></div>`:''}`:''}
 <div class="actions gp-actions"><button type="button" class="btn secondary" onclick="gaFromPositions()">${gsT('Practise with a pattern','Tập với kiểu đệm')}</button><button type="button" class="btn" onclick="gpHearAll()">${gsT('Hear the changes','Nghe chuyển hợp âm')}</button><button type="button" class="btn secondary" onclick="gpHear()" ${v?'':'disabled'}>${gsT('Hear this chord','Nghe hợp âm này')}</button><button type="button" class="btn ghost" onclick="gsStop()">${gsT('Stop','Dừng')}</button>${v?gsBtn(kept?gsT('Shape kept for '+c.label,'Đã giữ thế cho '+c.label):gsT('Keep this shape for '+c.label,'Giữ thế này cho '+c.label),'gpLock()',kept,'data-gs-key="gp-lock"'):''}</div>
 <p class="small">${gsT('Numbers are fingers: 1 index, 2 middle, 3 ring, 4 little. × means do not sound that string, ○ means play it open.','Số là ngón tay: 1 trỏ, 2 giữa, 3 áp út, 4 út. × nghĩa là không để dây kêu, ○ là gảy dây buông.')}</p>
 ${v?fold('gp-compare',gsT('Compare shapes for ','So sánh các thế của ')+escapeHTML(c.label),`<p class="small">${gsT('Ranked by how easily each one fits between the chord before and after.','Xếp theo mức dễ nối với hợp âm trước và sau.')}</p><ol class="gp-options">${alternatives}</ol>`):''}
 ${fold('gp-prefs',gsT('Position and preferences','Vị trí và tùy chọn'),`${gsSelect('gpPosition',gsT('Where on the neck','Vị trí trên cần'),Object.entries(gpPositions).map(([k,n])=>[k,gsT(...n)]),gpPrefs.position,"gpSet('position',this.value)")}${gpCheck('compact',gsT('Compact shapes (3 frets at most)','Thế gọn (tối đa 3 ngăn)'))}${gpCheck('noBarre',gsT('No barre chords','Không dùng thế chặn'))}${gpCheck('inversions',gsT('Allow inversions (another chord note in the bass, smoother changes)','Cho phép thế đảo (nốt khác ở bè trầm, chuyển mượt hơn)'))}${gpCheck('same',gsT('Use the same shape every time a chord repeats','Hợp âm lặp lại dùng cùng một thế'))}<div class="actions"><button type="button" class="btn ghost" onclick="gpReset()" ${Object.keys(gpPrefs.locks).length||Object.keys(gpChoices).length?'':'disabled'}>${gsT('Release all kept and picked shapes','Bỏ mọi thế đã giữ và đã chọn')}</button></div>`)}
 ${edit}
 </section>`;
}
