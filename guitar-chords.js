'use strict';
// Guitar Studio: shared helpers and the Guitar Chord Companion.
// Bilingual text lives here (see gsT); vi.js skips .gs-content.
const gsT=(en,vi)=>uiLang==='vi'?vi:en;
const gsMod=n=>((n%12)+12)%12;
const gsOpen=[40,45,50,55,59,64],gsStrings=['E','A','D','G','B','e'];
const gsStringName=s=>s===0?gsT('low E','Mi trầm'):s===5?gsT('high E','Mi cao'):gsStrings[s];
const gsBtn=(label,fn,on,extra='')=>`<button type="button" class="gs-opt${on?' on':''}" aria-pressed="${!!on}" onclick="${fn}" ${extra}>${label}</button>`;
const gsSelect=(id,label,items,value,fn)=>`<div class="field"><label for="${id}">${label}</label><select id="${id}" onchange="${fn}">${opts(items,value)}</select></div>`;
const gsRootItems=()=>songNames.map((n,i)=>[i,n]);
const gsChord=(pc,q)=>cpChord(pc,q);
const gsSpell=(c,pc)=>songSpell(c,pc);
// Re-render keeping scroll positions and keyboard focus.
function gsRender(){
 if(page!=='gchords'&&page!=='caged'&&page!=='solo')return;
 const y=window.scrollY,focus=document.activeElement?.dataset?.gsKey||document.activeElement?.id,lefts=[...document.querySelectorAll('.gs-scroll')].map(e=>e.scrollLeft);
 render();window.scrollTo(0,y);
 document.querySelectorAll('.gs-scroll').forEach((e,i)=>{e.scrollLeft=lefts[i]||0});
 if(focus)(document.querySelector('[data-gs-key="'+focus+'"]')||document.getElementById(focus))?.focus?.({preventScroll:true});
}
// One button-grid fretboard for CAGED, the solo builder and the chord finder. High strings are on top.
// cell(s,f) returns {label, sub, cls, aria, pressed} or null.
function gsNeck(from,to,cell,click,name){
 const cols=Array.from({length:to-from+1},(_,i)=>from+i);
 let h=`<div class="gs-scroll" tabindex="0" role="group" aria-label="${escapeHTML(name)}"><div class="gs-neck" style="--gs-cols:${cols.length}"><span class="gs-head">${gsT('Fret','Ngăn')}</span>${cols.map(f=>`<span class="gs-head">${f}</span>`).join('')}`;
 for(let s=5;s>=0;s--){
  h+=`<span class="gs-string">${gsStrings[s]}</span>`;
  for(const f of cols){
   const c=cell(s,f)||{},aria=gsStringName(s)+', '+gsT('fret ','ngăn ')+f+(c.aria?', '+c.aria:'');
   h+=`<button type="button" class="gs-cell ${f===0?'gs-nut ':''}${c.cls||''}" data-gs-key="n${s}-${f}" aria-label="${escapeHTML(aria)}" ${c.pressed===undefined?'':`aria-pressed="${c.pressed}"`} onclick="${click}(${s},${f})">${c.label!==undefined?`<span class="gs-dot"><b>${escapeHTML(c.label)}</b>${c.sub?`<small>${escapeHTML(c.sub)}</small>`:''}</span>`:''}</button>`;
  }
 }
 return h+'</div></div>';
}
function gsFlash(s,f,ms=350){const el=document.querySelector('.gs-neck [data-gs-key="n'+s+'-'+f+'"]');if(!el)return;el.classList.add('playing');setTimeout(()=>el.classList.remove('playing'),ms);}

// ---------- Voicing engine ----------
// Which chord tones a guitar shape must contain. The perfect 5th (and the 9th under an 11th or 13th) may be left out.
function gsRequired(c){
 const out=new Set();
 c.labels.forEach((l,i)=>{
  if(l==='5'&&c.pcs.length>3)return;
  if(l==='9'&&/11|13/.test(c.q))return;
  out.add(c.pcs[i]);
 });
 return out;
}
// Fingers for positions (-1 muted, 0 open). Returns null when one hand cannot hold the shape.
const gsKnownFingers={'-1,3,2,0,1,0':[0,3,2,0,1,0],'-1,0,2,2,2,0':[0,0,1,2,3,0],'3,2,0,0,0,3':[2,1,0,0,0,3],'0,2,2,1,0,0':[0,2,3,1,0,0],'-1,-1,0,2,3,2':[0,0,0,1,3,2],
 '-1,0,2,2,1,0':[0,0,2,3,1,0],'0,2,2,0,0,0':[0,2,3,0,0,0],'-1,-1,0,2,3,1':[0,0,0,2,3,1],'0,2,0,1,0,0':[0,2,0,1,0,0],'-1,0,2,0,2,0':[0,0,2,0,3,0],
 '-1,-1,0,2,1,2':[0,0,0,2,1,3],'3,2,0,0,0,1':[3,2,0,0,0,1],'-1,3,2,3,1,0':[0,3,2,4,1,0],'-1,2,1,2,0,2':[0,2,1,3,0,4],'-1,3,2,0,3,3':[0,2,1,0,3,4],'-1,-1,3,2,1,0':[0,0,3,2,1,0]};
function gsFingering(pos){
 const known=gsKnownFingers[pos.join(',')];
 const fretted=pos.map((f,s)=>({f,s})).filter(p=>p.f>0);
 if(known){return {fingers:known,barre:null,count:Math.max(...known)};}
 if(!fretted.length)return {fingers:pos.map(()=>0),barre:null,count:0};
 const low=Math.min(...fretted.map(p=>p.f)),atLow=fretted.filter(p=>p.f===low),from=atLow[0].s,to=atLow.at(-1).s;
 const canBarre=atLow.length>1&&pos.slice(from,to+1).every(f=>f!==0);
 const sorted=[...fretted].sort((a,b)=>a.f-b.f||a.s-b.s),lastPlayed=pos.findLastIndex(f=>f>=0),firstPlayed=pos.findIndex(f=>f>=0);
 const barred=canBarre&&(fretted.length>4||from===firstPlayed&&to===lastPlayed);
 const fingers=pos.map(()=>0),rest=barred?sorted.filter(p=>p.f!==low):sorted;
 if(barred)atLow.forEach(p=>{fingers[p.s]=1});
 let next=barred?2:1;
 if(rest.length>5-next)return null;
 rest.forEach((p,i)=>{
  // Prefer the finger that matches the fret distance, leaving enough fingers for the notes after it.
  const finger=Math.max(next,Math.min(p.f-low+1,4-(rest.length-1-i)));
  fingers[p.s]=finger;next=finger+1;
 });
 return {fingers,barre:barred?{fret:low,from,to}:null,count:Math.max(0,...fingers)};
}
const gsInversionName=i=>[gsT('Root position','Thế gốc'),gsT('1st inversion','Đảo 1'),gsT('2nd inversion','Đảo 2'),gsT('3rd inversion','Đảo 3')][i];
function gsShapeInfo(c,pos){
 const played=pos.map((f,s)=>f<0?null:{s,f,m:gsOpen[s]+f}).filter(Boolean);
 if(played.length<Math.min(3,c.pcs.length))return null;
 const midis=played.map(p=>p.m),bass=Math.min(...midis)%12,pcs=new Set(midis.map(m=>m%12));
 if(![...pcs].every(p=>c.pcs.includes(p)||p===c.bass)||![...gsRequired(c)].every(p=>pcs.has(p)))return null;
 const fretted=pos.filter(f=>f>0),min=fretted.length?Math.min(...fretted):0,max=fretted.length?Math.max(...fretted):0;
 if(max>17||max-min>(min>=5?4:3))return null;
 const first=played[0].s,last=played.at(-1).s,inner=last-first+1-played.length;
 if(inner>1||pos.includes(0)&&max>5)return null;
 const fing=gsFingering(pos);if(!fing)return null;
 const open=pos.includes(0)&&max<=4;
 const level=!fing.barre&&!inner&&fing.count<=3&&max<=3?'beginner':!inner&&max-min<=2?'intermediate':'advanced';
 const inversion=c.pcs.indexOf(bass);
 return {positions:pos,fingers:fing.fingers,barre:fing.barre,min,max,open,inner,level,bass,inversion,midis,omitted:c.pcs.filter(p=>!pcs.has(p))};
}
const gsVoicingCache=new Map();
const gsLevels=['beginner','intermediate','advanced'];
// Every playable shape of a chord, easiest and fullest first. Slash chords keep their stated bass.
function gsVoicings(c){
 const slash=c.bass!==c.pc||!!c.raw?.includes('/'),key=c.pc+'|'+c.q+'|'+c.bass+'|'+slash;if(gsVoicingCache.has(key))return gsVoicingCache.get(key);
 const seen=new Set(),list=[],allowed=new Set([...c.pcs,c.bass]);
 const add=(pos,known=false)=>{
  const id=pos.join(',');if(seen.has(id))return;
  const v=gsShapeInfo(c,pos);if(!v||slash&&v.bass!==c.bass)return;
  seen.add(id);
  const sounded=pos.filter(f=>f>=0).length;
  v.score=gsLevels.indexOf(v.level)*30+(known?-20:0)+(v.open?-6:0)+(v.bass===c.pc?0:12)+v.min*.6+(v.max-v.min)*2+v.inner*14+v.omitted.length*6+(6-sounded)*1.5+(v.barre?3:0);
  list.push(v);
 };
 for(const id of Object.keys(gsKnownFingers))add(id.split(',').map(Number),true);
 // The songbook's open and movable E and A shapes are the ones players learn first.
 if(!slash){
  for(const [label,pos] of Object.entries({...chords,...songOpenVoicings})){const p=parseSongChord(label);if(p&&p.pc===c.pc&&p.q===c.q&&p.bass===c.pc)add(pos,true)}
  for(const [string,templates] of [[0,songEShapes],[1,songAShapes]]){
   const shape=flOwn(templates,c.q)&&templates[c.q];if(!shape)continue;
   const fret=gsMod(c.pc-gsOpen[string]);add(shape.map(f=>f<0?-1:f+fret),true);
  }
 }
 for(let low=0;low<=13;low++){
  const hi=low+(low>=5?4:3);
  const options=gsOpen.map(m=>[-1,...(low?[0]:[]),...Array.from({length:hi-low+1},(_,i)=>low+i)].filter((f,i,a)=>(f<0||allowed.has((m+f)%12))&&a.indexOf(f)===i));
  const pos=[];
  (function visit(s){
   if(s===6){add([...pos]);return;}
   for(const f of options[s]){pos.push(f);visit(s+1);pos.pop();}
  })(0);
 }
 // A shape that only drops strings from a fuller one in the same place adds nothing.
 list.sort((a,b)=>a.score-b.score);
 const fuller=[...list].sort((a,b)=>b.midis.length-a.midis.length||a.score-b.score),kept=[];
 for(const v of fuller)if(!kept.some(w=>w.bass===v.bass&&w.midis.length>v.midis.length&&w.score<=v.score&&gsLevels.indexOf(w.level)<=gsLevels.indexOf(v.level)&&v.positions.every((f,s)=>f<0||w.positions[s]===f)))kept.push(v);
 kept.sort((a,b)=>a.score-b.score);
 gsVoicingCache.set(key,kept);return kept;
}
// A short, varied choice: one per neck position and bass note.
function gsPickVoicings(c,level,bassFilter='all'){
 const max=gsLevels.indexOf(level),all=gsVoicings(c).filter(v=>bassFilter==='all'||(bassFilter==='root'?v.bass===c.pc:v.bass!==c.pc));
 let pool=all.filter(v=>gsLevels.indexOf(v.level)<=max),raised=false;
 if(!pool.length){pool=all;raised=true;}
 const out=[],seen=new Set();
 for(const v of pool){
  const id=v.bass+':'+v.level+':'+(v.open?'open':Math.round(v.min/3));
  if(seen.has(id))continue;seen.add(id);out.push(v);
  if(out.length===8)break;
 }
 return {list:out,raised};
}
// ---------- Smooth changes ----------
function gsMoveCost(a,b){
 let kept=0,travel=0;
 for(let s=0;s<6;s++)if(a.positions[s]>0&&a.positions[s]===b.positions[s]&&a.fingers[s]===b.fingers[s])kept++;
 travel=Math.abs((a.min||0)-(b.min||0));
 return travel*3-kept*4+(b.barre&&!a.barre?2:0);
}
// Dynamic programming over a few candidate shapes per chord.
function gsPlanChanges(chords,level){
 const sets=chords.map(c=>gsPickVoicings(c,level).list);
 if(!sets.length||sets.some(s=>!s.length))return [];
 let rows=sets[0].map(v=>({cost:v.score*.3,path:[v]}));
 for(let i=1;i<sets.length;i++)rows=sets[i].map(v=>{
  let best=null;
  for(const r of rows){const cost=r.cost+gsMoveCost(r.path.at(-1),v)+v.score*.3;if(!best||cost<best.cost)best={cost,path:[...r.path,v]};}
  return best;
 });
 return rows.sort((a,b)=>a.cost-b.cost)[0].path;
}
function gsChangeAdvice(c,a,b){
 const kept=[],moved=Math.abs(a.min-b.min);
 for(let s=0;s<6;s++)if(a.positions[s]>0&&a.positions[s]===b.positions[s]&&a.fingers[s]===b.fingers[s])kept.push(gsT('finger '+a.fingers[s]+' on the '+gsStringName(s)+' string','ngón '+a.fingers[s]+' trên dây '+gsStringName(s)));
 return (kept.length?gsT('Keep down ','Giữ nguyên ')+kept.join(', ')+'. ':gsT('Lift and place the fingers together. ','Nhấc và đặt các ngón cùng lúc. '))+(moved?gsT('Move your hand '+moved+(moved===1?' fret.':' frets.'),'Dời bàn tay '+moved+' ngăn.'):gsT('Your hand stays in the same place.','Bàn tay giữ nguyên vị trí.'));
}
// ---------- Diagram ----------
function gsDescribe(c,v){
 return c.label+': '+v.positions.map((f,s)=>gsStringName(s)+' '+(f<0?gsT('muted','chặn'):f===0?gsT('open','dây buông'):gsT('fret ','ngăn ')+f+gsT(' finger ',' ngón ')+v.fingers[s])).join(', ');
}
function gsDiagram(c,v){
 const base=v.max<=4?1:v.min,rows=Math.max(4,v.max-base+1),W=190,H=44+rows*30+34,x=s=>30+s*28,y=f=>44+(f-base)*30+15;
 let h=`<svg class="gs-diagram" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHTML(gsDescribe(c,v))}">`;
 for(let s=0;s<6;s++)h+=`<line class="gs-wire" x1="${x(s)}" y1="44" x2="${x(s)}" y2="${44+rows*30}"/>`;
 for(let r=0;r<=rows;r++)h+=`<line class="${r===0&&base===1?'gs-nutline':'gs-wire'}" x1="${x(0)}" y1="${44+r*30}" x2="${x(5)}" y2="${44+r*30}"/>`;
 if(base>1)h+=`<text class="gs-base" x="6" y="${y(base)+4}">${base}</text>`;
 if(v.barre)h+=`<rect class="gs-barre" x="${x(v.barre.from)-9}" y="${y(v.barre.fret)-9}" width="${x(v.barre.to)-x(v.barre.from)+18}" height="18" rx="9"/>`;
 v.positions.forEach((f,s)=>{
  if(f<0)h+=`<text class="gs-mark" x="${x(s)}" y="34">×</text>`;
  else if(f===0)h+=`<text class="gs-mark" x="${x(s)}" y="34">○</text>`;
  else{const root=(gsOpen[s]+f)%12===c.pc;h+=root?`<rect class="gs-finger gs-root" x="${x(s)-11}" y="${y(f)-11}" width="22" height="22" rx="4"/>`:`<circle class="gs-finger" cx="${x(s)}" cy="${y(f)}" r="11"/>`;h+=`<text class="gs-fingernum" x="${x(s)}" y="${y(f)+4}">${v.fingers[s]}</text>`;}
  if(f>=0){const pc=(gsOpen[s]+f)%12;h+=`<text class="gs-notename" x="${x(s)}" y="${44+rows*30+18}">${escapeHTML(gsSpell(c,pc))}</text>`;}
 });
 return h+'</svg>';
}
// ---------- Companion page ----------
const gsCommon=['','m','7','maj7','m7','sus2','sus4','add9'];
const gsMore=['5','6','m6','dim','aug','dim7','m7b5','mmaj7','7sus4','madd9','69','9','maj9','m9','add11','7b9','7#9','11','m11','13','maj13','m13'];
const gsQLabel=q=>q===''?gsT('Major','Trưởng'):q==='m'?gsT('Minor','Thứ'):q==='69'?'6/9':q.replace(/b/g,'♭').replace(/#/g,'♯');
let gcTab='chord',gcRoot=0,gcQuality='',gcLevel='beginner',gcBass='root',gcIndex=0,gcSeq=[{pc:0,q:''},{pc:9,q:'m'},{pc:5,q:''},{pc:7,q:''}],gcStep=0,gcPicked=[-1,-1,-1,-1,-1,-1],gcFinderFrom=0;
function gcCurrent(){
 const c=gsChord(gcRoot,gcQuality),{list,raised}=gsPickVoicings(c,gcLevel,gcBass);
 gcIndex=Math.max(0,Math.min(gcIndex,list.length-1));return {c,list,raised,v:list[gcIndex]};
}
function gcSet(key,value){
 gsStop();
 if(key==='tab'&&['chord','changes','finder'].includes(value))gcTab=value;
 if(key==='root'){gcRoot=flNumber(value,0,11,gcRoot,true);gcIndex=0}
 if(key==='quality'&&flOwn(cpQualities,value)){gcQuality=value;gcIndex=0}
 if(key==='level'&&gsLevels.includes(value)){gcLevel=value;gcIndex=0}
 if(key==='bass'&&['all','root','inversions'].includes(value)){gcBass=value;gcIndex=0}
 if(key==='index')gcIndex=flNumber(value,0,20,0,true);
 gsRender();
}
function gsStop(){stopSequence();gsSoloStopped();}
function gsStrum(v,arpeggio=false,delay=0){
 const notes=v.positions.map((f,s)=>f<0?null:gsOpen[s]+f).filter(m=>m!==null);
 notes.forEach((m,i)=>seqTimers.push(setTimeout(()=>playNote(m,arpeggio?1.1:1.6,'guitar',.12),delay+i*(arpeggio?260:28))));
}
function gcPlay(arpeggio){gsStop();const {v}=gcCurrent();if(v){audio();gsStrum(v,arpeggio)}}
function gcString(s){const {v}=gcCurrent();if(v&&v.positions[s]>=0)playNote(gsOpen[s]+v.positions[s],1,'guitar')}
function gcChordView(){
 const {c,list,raised,v}=gcCurrent();
 const chips=items=>items.map(q=>gsBtn(escapeHTML(gsQLabel(q)),"gcSet('quality','"+q+"')",gcQuality===q,'data-gs-key="q'+q+'"')).join('');
 const inversion=v?(v.inversion>=0?gsInversionName(v.inversion)||gsT('Extension in the bass','Nốt mở rộng ở bè trầm'):gsT('Slash bass','Bass ghép')):'';
 const level={beginner:gsT('Beginner','Mới học'),intermediate:gsT('Intermediate','Trung cấp'),advanced:gsT('Advanced','Nâng cao')};
 const name=escapeHTML(c.label+(v&&v.bass!==c.pc?'/'+gsSpell(c,v.bass):''));
 return `<section class="card gs-card gs-shapes">
 <div class="gs-pick">${gsSelect('gcRoot',gsT('Root','Nốt gốc'),gsRootItems(),gcRoot,"gcSet('root',this.value)")}${gsSelect('gcLevel',gsT('Difficulty','Độ khó'),gsLevels.map(l=>[l,level[l]]),gcLevel,"gcSet('level',this.value)")}</div>
 <div class="gs-chips" role="group" aria-label="${gsT('Chord type','Loại hợp âm')}">${chips(gsCommon)}</div>
 ${v?`<div class="gs-chord"><div class="gs-chord-figure">${gsDiagram(c,v)}</div><div class="gs-chord-info">
  <h2>${name}</h2><p>${escapeHTML(cpQName(c.q))} · ${inversion} · ${level[v.level]}${v.barre?' · '+gsT('Barre at fret ','Chặn (barre) ở ngăn ')+v.barre.fret:''}</p>
  <div class="gs-stepper"><button type="button" class="btn secondary" data-gs-key="prev" onclick="gcSet('index',${(gcIndex+list.length-1)%list.length})">${gsT('Previous shape','Thế trước')}</button><span>${gcIndex+1} / ${list.length}</span><button type="button" class="btn secondary" data-gs-key="next" onclick="gcSet('index',${(gcIndex+1)%list.length})">${gsT('Next shape','Thế sau')}</button></div>
  ${list.length<2&&gcLevel!=='advanced'?`<p class="small">${gsT('Choose a higher difficulty to see more shapes.','Chọn độ khó cao hơn để xem thêm thế bấm.')}</p>`:''}
  <div class="actions"><button type="button" class="btn" onclick="gcPlay(false)">${gsT('Strum','Quạt hợp âm')}</button><button type="button" class="btn secondary" onclick="gcPlay(true)">${gsT('One string at a time','Gảy từng dây')}</button><button type="button" class="btn ghost" onclick="gsStop()">${gsT('Stop','Dừng')}</button></div>
  <div class="gs-strings" role="group" aria-label="${gsT('Tap a string to hear it','Chạm vào dây để nghe')}">${v.positions.map((f,s)=>`<button type="button" class="gs-opt" ${f<0?'disabled':''} onclick="gcString(${s})"><b>${gsStrings[s]}</b><small>${f<0?'×':f}</small></button>`).join('')}</div>
 </div></div>`:`<p class="notice">${gsT('No compact shape exists for this choice. Try another bass note filter.','Không có thế bấm gọn cho lựa chọn này. Hãy thử bộ lọc bè trầm khác.')}</p>`}
 ${raised?`<p class="small" role="status">${gsT('This chord has no shape at that level, so harder shapes are shown.','Hợp âm này không có thế bấm ở mức đó nên các thế khó hơn được hiển thị.')}</p>`:''}
 <p class="small">${gsT('Numbers are fingers: 1 index, 2 middle, 3 ring, 4 little. × means do not sound that string, ○ means play it open. A square marks the root.','Số là ngón tay: 1 trỏ, 2 giữa, 3 áp út, 4 út. × nghĩa là không để dây kêu, ○ là gảy dây buông. Hình vuông đánh dấu nốt gốc.')}</p>
 ${v&&v.omitted.length?`<p class="small">${gsT('This shape leaves out: ','Thế này bỏ các nốt: ')}${escapeHTML(v.omitted.map(p=>gsSpell(c,p)+' ('+c.labels[c.pcs.indexOf(p)]+')').join(', '))}. ${gsT('The chord keeps its character without them.','Hợp âm vẫn giữ được nét riêng khi thiếu chúng.')}</p>`:''}
 ${fold('gc-more',gsT('More chord types','Thêm loại hợp âm'),`<div class="gs-chips">${chips(gsMore)}</div>`)}
 ${fold('gc-theory',gsT('Notes, inversions and barre','Nốt, thế đảo và thế chặn'),`<p>${gsT('Chord tones','Các nốt hợp âm')}: ${escapeHTML(c.pcs.map((p,i)=>gsSpell(c,p)+' ('+c.labels[i]+')').join(' · '))}</p><p class="small">${gsT('An inversion puts a chord tone other than the root at the bottom. A barre is one finger pressing several strings.','Thế đảo đặt một nốt hợp âm khác nốt gốc ở dưới cùng. Thế chặn (barre) là một ngón bấm nhiều dây.')}</p>${gsSelect('gcBass',gsT('Lowest note','Nốt trầm nhất'),[['all',gsT('Any chord tone','Bất kỳ nốt hợp âm')],['root',gsT('Root only','Chỉ nốt gốc')],['inversions',gsT('Inversions only','Chỉ thế đảo')]],gcBass,"gcSet('bass',this.value)")}`)}
 ${ciPanel('guitar')}
 </section>`;
}
function gcAdd(){gsStop();if(gcSeq.length<8){gcSeq.push({pc:gcRoot,q:gcQuality});gcStep=gcSeq.length-1}gsRender()}
function gcRemove(){gsStop();if(gcSeq.length>1){gcSeq.splice(gcStep,1);gcStep=Math.min(gcStep,gcSeq.length-1)}gsRender()}
function gcSelectStep(i){gsStop();gcStep=flNumber(i,0,gcSeq.length-1,0,true);gsRender()}
function gcPlayChanges(){
 gsStop();const path=gsPlanChanges(gcSeq.map(s=>gsChord(s.pc,s.q)),gcLevel);if(!path.length)return;audio();
 path.forEach((v,i)=>{gsStrum(v,false,i*1500);seqTimers.push(setTimeout(()=>{gcStep=i;gsRender()},i*1500))});
}
function gcChangesView(){
 const chords=gcSeq.map(s=>gsChord(s.pc,s.q)),path=gsPlanChanges(chords,gcLevel);gcStep=Math.min(gcStep,chords.length-1);
 const next=(gcStep+1)%chords.length;
 return `<section class="card gs-card"><h2>${gsT('Smooth chord changes','Chuyển hợp âm mượt')}</h2><p>${gsT('Shapes are chosen so your hand moves as little as possible.','Các thế bấm được chọn để bàn tay di chuyển ít nhất.')}</p>
 <div class="gs-chips" role="group" aria-label="${gsT('Your chords','Hợp âm của bạn')}">${chords.map((c,i)=>gsBtn(escapeHTML(c.label),'gcSelectStep('+i+')',i===gcStep,'data-gs-key="step'+i+'"')).join('')}</div>
 ${path.length?`<div class="gs-pair"><figure><figcaption>${gsT('Now','Hiện tại')}: <b>${escapeHTML(chords[gcStep].label)}</b></figcaption>${gsDiagram(chords[gcStep],path[gcStep])}</figure><figure><figcaption>${gsT('Next','Tiếp theo')}: <b>${escapeHTML(chords[next].label)}</b></figcaption>${gsDiagram(chords[next],path[next])}</figure></div><p>${escapeHTML(gsChangeAdvice(chords[gcStep],path[gcStep],path[next]))}</p>`:''}
 <div class="actions"><button type="button" class="btn" onclick="gcPlayChanges()">${gsT('Hear the changes','Nghe chuyển hợp âm')}</button><button type="button" class="btn ghost" onclick="gsStop()">${gsT('Stop','Dừng')}</button><button type="button" class="btn secondary" onclick="gsSoloFromCompanion()">${gsT('Solo over these chords','Solo trên các hợp âm này')}</button></div>
 ${fold('gc-edit',gsT('Change the chords','Đổi hợp âm'),`<p class="small">${gsT('Pick a root and type, then add it.','Chọn nốt gốc và loại rồi thêm vào.')}</p><div class="gs-pick">${gsSelect('gcRoot',gsT('Root','Nốt gốc'),gsRootItems(),gcRoot,"gcSet('root',this.value)")}${gsSelect('gcQ',gsT('Chord type','Loại hợp âm'),[...gsCommon,...gsMore].map(q=>[q,gsQLabel(q)]),gcQuality,"gcSet('quality',this.value)")}</div><div class="actions"><button type="button" class="btn secondary" onclick="gcAdd()" ${gcSeq.length>=8?'disabled':''}>${gsT('Add chord','Thêm hợp âm')}</button><button type="button" class="btn ghost" onclick="gcRemove()" ${gcSeq.length<2?'disabled':''}>${gsT('Remove selected','Bỏ hợp âm đang chọn')}</button></div>`)}
 </section>`;
}
function gcTap(s,f){
 gcPicked[s]=gcPicked[s]===f?-1:f;if(gcPicked[s]>=0)playNote(gsOpen[s]+f,.8,'guitar');gsRender();
}
function gcClear(){gsStop();gcPicked=[-1,-1,-1,-1,-1,-1];gsRender()}
function gcFinderMove(v){gcFinderFrom=flNumber(v,0,12,0,true);gsRender()}
function gcPlayPicked(){gsStop();audio();gsStrum({positions:gcPicked})}
function gcFinderMatches(){return cpIdentify(gcPicked.map((f,s)=>f<0?null:gsOpen[s]+f).filter(m=>m!==null));}
function gcFinderView(){
 const matches=gcFinderMatches(),picked=gcPicked.filter(f=>f>=0).length,from=gcFinderFrom,to=from+5;
 return `<section class="card gs-card"><h2>${gsT('Find a chord name','Tìm tên hợp âm')}</h2><p>${gsT('Tap the frets you are holding, one per string. Strings you do not tap stay silent.','Chạm vào các ngăn bạn đang bấm, mỗi dây một nốt. Dây không chọn sẽ im lặng.')}</p>
 ${gsNeck(from,to,(s,f)=>gcPicked[s]===f?{label:songNames[(gsOpen[s]+f)%12],cls:'gs-picked',pressed:true}:{pressed:false},'gcTap',gsT('Chord finder fretboard','Cần đàn tìm hợp âm'))}
 <div class="fret-feedback" role="status">${picked<2?gsT('Choose at least two notes.','Chọn ít nhất hai nốt.'):matches.length?'<strong>'+escapeHTML(matches[0].name)+'</strong>'+(matches.length>1?' · '+gsT('also','cũng có thể là')+' '+escapeHTML(matches.slice(1,4).map(m=>m.name).join(', ')):''):gsT('No common chord matches these notes.','Không có hợp âm thông dụng nào khớp các nốt này.')}</div>
 <div class="actions"><button type="button" class="btn" onclick="gcPlayPicked()" ${picked?'':'disabled'}>${gsT('Hear it','Nghe')}</button><button type="button" class="btn ghost" onclick="gcClear()">${gsT('Clear','Xóa')}</button></div>
 ${gsSelect('gcFrom',gsT('Show frets from','Hiện từ ngăn'),[0,2,3,5,7,9,12].map(f=>[f,f]),gcFinderFrom,'gcFinderMove(this.value)')}
 </section>`;
}
function gsTabs(tab,items,fn){return `<div class="gs-tabs" role="group" aria-label="${gsT('View','Chế độ xem')}">${items.map(([id,label])=>gsBtn(label,fn+"'"+id+"')",tab===id,'data-gs-key="tab'+id+'"')).join('')}</div>`}
const gsPage=(title,lead,body)=>`<div class="gs-content">${heading('',title,lead)}${body}</div>`;
function gchordsPage(){
 return gsPage(gsT('Guitar chords','Hợp âm guitar'),gsT('See which fingers go where, hear the chord and move to the next one.','Xem ngón nào đặt ở đâu, nghe hợp âm và chuyển sang hợp âm kế.'),
  gsTabs(gcTab,[['chord',gsT('Chord shapes','Thế bấm')],['changes',gsT('Changes','Chuyển hợp âm')],['finder',gsT('Chord finder','Tìm hợp âm')]],"gcSet('tab',")+(gcTab==='finder'?gcFinderView():gcTab==='changes'?gcChangesView():gcChordView()));
}
