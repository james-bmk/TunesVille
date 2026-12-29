'use strict';
// Guitar Solo Builder: original practice phrases built from chord tones and compatible scales.
// Time uses 12 ticks per beat (16ths = 3, swung triplets = 4 and 8). Every bar is 4/4 = 48 ticks.
const sbBar=48,sbPrefix='fretlab-solo-v1-',sbLimit=40,sbMaxBars=16,sbHistoryLimit=50;
// Positive numbers are notes, negative numbers are rests. Each genre has its own rhythms.
const sbGenres={
 rock:{name:['Rock','Rock'],feel:['Straight eighth notes, played firmly, with pentatonic notes.','Móc đơn thẳng, đánh chắc, dùng nốt ngũ cung.'],
  beginner:[[12,12,12,12],[12,12,24]],intermediate:[[6,6,12,6,6,12],[6,6,6,18,12]],advanced:[[6,6,6,6,12,6,6],[3,3,6,6,6,12,12]]},
 blues:{name:['Blues','Blues'],feel:['A swing (long–short) feel, space between calls, and the “blue” flat 5th.','Nhịp swing (dài–ngắn), có khoảng nghỉ giữa các câu, và nốt “blue” quãng 5 giảm.'],
  beginner:[[24,12,-12],[12,12,-12,12]],intermediate:[[8,4,8,4,12,-12],[-12,8,4,24]],advanced:[[4,4,4,8,4,12,8,4],[-4,4,4,8,4,4,4,4,12]]},
 pop:{name:['Pop','Pop'],feel:['Simple, singable rhythms that repeat, mostly on chord notes.','Nhịp đơn giản, dễ hát, lặp lại, chủ yếu trên nốt hợp âm.'],
  beginner:[[24,24],[12,12,24]],intermediate:[[12,6,6,24],[18,6,12,12]],advanced:[[6,6,12,6,6,6,6],[12,6,6,6,12,6]]},
 indie:{name:['Indie','Indie'],feel:['Off-beat, dotted rhythms with wider jumps and the colourful 2nd (9th).','Nhịp chấm dôi lệch phách, bước nhảy rộng và nốt bậc 2 (quãng 9) giàu màu sắc.'],
  beginner:[[18,18,12],[18,6,24]],intermediate:[[9,9,6,12,12],[-6,12,6,12,12]],advanced:[[9,9,9,9,6,6],[3,6,3,12,-6,6,12]]},
 jazz:{name:['Jazz','Jazz'],feel:['Swung lines that climb chord notes; harder levels approach from one fret below.','Câu swing đi lên theo nốt hợp âm; mức khó hơn đi vào từ thấp hơn một ngăn.'],
  beginner:[[8,4,8,4,24],[-12,12,8,4,12]],intermediate:[[8,4,8,4,8,4,12],[-8,4,8,4,8,4,12]],advanced:[[8,4,8,4,8,4,8,4],[4,4,4,8,4,8,4,12]]},
 funk:{name:['Funk','Funk'],feel:['Short 16th notes with rests. The silence is as important as the notes.','Nốt móc kép ngắn xen dấu lặng. Khoảng lặng quan trọng như nốt.'],
  beginner:[[6,-6,6,-6,12,-12],[-6,6,12,-12,6,6]],intermediate:[[3,3,-6,3,-3,6,-12,6,6],[6,-3,3,-6,3,3,12,-12]],advanced:[[3,3,-3,3,3,-3,6,3,-3,3,3,-6,3,3],[-3,3,3,-3,6,3,3,-6,3,-3,3,3,6]]}
};
const sbTechniques={'':['None','Không'],h:['Hammer-on','Gõ (hammer-on)'],p:['Pull-off','Giật (pull-off)'],'/':['Slide','Trượt'],b:['Slight bend','Bend nhẹ'],v:['Vibrato','Rung (vibrato)'],m:['Palm mute','Chặn tiếng']};
const sbDegrees={major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10]};
const sbDiatonic={major:['','m','m','','','m','dim'],minor:['m','dim','','m','m','','']};
// [degree index, chord quality] pairs; degree counts from 0 within the key.
const sbPresets={
 major:{rock:[[0,''],[3,''],[4,''],[0,'']],blues:[[0,'7'],[3,'7'],[0,'7'],[4,'7']],pop:[[0,''],[4,''],[5,'m'],[3,'']],indie:[[0,'add9'],[5,'m7'],[3,'maj7'],[4,'sus4']],jazz:[[1,'m7'],[4,'7'],[0,'maj7'],[5,'7']],funk:[[0,'7'],[3,'7'],[0,'7'],[3,'7']]},
 minor:{rock:[[0,'m'],[5,''],[6,''],[0,'m']],blues:[[0,'m7'],[3,'m7'],[0,'m7'],[4,'7']],pop:[[0,'m'],[5,''],[2,''],[6,'']],indie:[[0,'m'],[2,''],[5,''],[3,'m']],jazz:[[1,'m7b5'],[4,'7'],[0,'m7'],[0,'m6']],funk:[[0,'m7'],[3,'7'],[0,'m7'],[3,'7']]}
};
const sbChordName=(key,mode,degree,q)=>cagedName(key,sbDegrees[mode][degree])+q;
const sbPreset=(key,mode,genre)=>sbPresets[mode][genre].map(([d,q])=>sbChordName(key,mode,d,q));
const sbAutoPosition=key=>gsMod(key-4);
// A bar is one chord, or up to four chords sharing it equally ("Dm7 G7"), as in the songbook.
const sbBarChords=label=>String(label).split(' ').map(parseSongChord);
const sbValidBar=label=>typeof label==='string'&&label.length<=80&&label.split(' ').length<=4&&sbBarChords(label).every(Boolean);
const sbStart=(events,i)=>events.slice(0,i).reduce((n,e)=>n+e.d,0);
function sbChordAt(label,tick){const list=sbBarChords(label);return list[Math.min(list.length-1,Math.floor(tick/(sbBar/list.length)))]}
// Fits a genre rhythm into part of a bar. Each chord starts on a note.
function sbFit(pattern,length){
 const out=[];let used=0;
 for(let i=0;used<length;i++){
  const p=pattern[i%pattern.length];let d=Math.min(Math.abs(p),length-used);
  if(length-used-d<3)d=length-used;
  out.push(p<0&&out.length?-d:d);used+=d;
 }
 return out;
}
// The notes a genre draws from, before adjusting for each chord.
function sbScale(key,mode,genre){
 const ints=genre==='blues'?[0,3,5,6,7,10]:genre==='rock'?(mode==='major'?[0,2,4,7,9]:[0,3,5,7,10]):genre==='funk'?(mode==='major'?[0,2,4,7,9]:[0,2,3,5,7,9,10]):sbDegrees[mode];
 return ints.map(i=>(key+i)%12);
}
const sbScaleName=(key,mode,genre)=>songNames[key]+' '+(genre==='blues'?gsT('blues scale','âm giai blues'):genre==='rock'?(mode==='major'?gsT('major pentatonic','ngũ cung trưởng'):gsT('minor pentatonic','ngũ cung thứ')):genre==='funk'?(mode==='major'?gsT('major pentatonic','ngũ cung trưởng'):'Dorian'):mode==='major'?gsT('major scale','âm giai trưởng'):gsT('natural minor scale','âm giai thứ tự nhiên'));
// Chord tones (plus a slash bass) are always allowed. Scale notes that clash with the chord are dropped.
function sbPool(c,key,mode,genre){
 const tones=[...new Set([...c.pcs,c.bass])],keyNotes=sbDegrees[mode].map(i=>(key+i)%12),outside=c.pcs.filter(p=>!keyNotes.includes(p));
 const scale=sbScale(key,mode,genre).filter(p=>!tones.includes(p)&&!c.pcs.includes(gsMod(p-1))&&!outside.some(q=>gsMod(p-q)===1||gsMod(q-p)===1));
 // Blues keeps its blue notes against the chord on purpose; they are only used as passing notes.
 const blue=genre==='blues'?[3,6,10].map(i=>(key+i)%12).filter(p=>!tones.includes(p)&&!scale.includes(p)):[];
 return {tones,scale,blue};
}
function sbRandom(seed){let a=seed>>>0||1;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
// Lead register: A string upward, inside a five-fret window that holds all twelve notes.
function sbSpots(position,level){
 const out=[];for(let s=level==='beginner'?2:1;s<6;s++)for(let f=position;f<=position+4;f++)out.push({s,f,m:gsOpen[s]+f});
 if(level==='beginner')for(let f=position;f<=position+4;f++)out.push({s:1,f,m:gsOpen[1]+f});
 return out.sort((a,b)=>a.m-b.m||a.f-b.f);
}
function sbTarget(c,index){
 const third=c.labels.findIndex(l=>/^(3|♭3|2|4)$/.test(l)),fifth=c.labels.findIndex(l=>/^(5|♭5|♯5)$/.test(l));
 return index%3===2&&fifth>=0?c.pcs[fifth]:third>=0?c.pcs[third]:c.pc;
}
const sbNearest=(spots,pcs,midi)=>spots.filter(p=>pcs.includes(p.m%12)).sort((a,b)=>Math.abs(a.m-midi)-Math.abs(b.m-midi)||a.f-b.f)[0];
function sbGenerate({key,mode,genre,level,chords,position,seed}){
 const segments=chords.flatMap((label,bar)=>{const list=sbBarChords(label);return list.map((c,part)=>({c,bar,part,parts:list.length}))}),random=sbRandom(seed),spots=sbSpots(position,level),g=sbGenres[genre];
 let previous=sbNearest(spots,[sbTarget(segments[0].c,0)],62),direction=1;
 const patterns=g[level],bars=chords.map(()=>[]);
 segments.forEach(({c,bar,part,parts},index)=>{
  // Pop repeats its first rhythm every other bar, so the phrase sounds like one idea.
  const whole=patterns[(genre==='pop'&&bar%2===0?seed:seed+bar)%patterns.length],pool=sbPool(c,key,mode,genre);
  const pattern=parts===1?whole:sbFit(whole,sbBar/parts);
  const next=segments[(index+1)%segments.length].c,nextTarget=sbTarget(next,index+1);
  const notes=pattern.filter(d=>d>0).length;let at=0,n=0;
  bars[bar].push(...pattern.map(d=>{
   const start=at;at+=Math.abs(d);
   if(d<0)return {d:-d,rest:true};
   let spot;
   const strong=start===0||(part*sbBar/parts+start)===24||n===0;
   if(n===0)spot=sbNearest(spots,[sbTarget(c,index)],previous.m);
   else if(n===notes-1&&notes>2){
    // Lead into the next bar: jazz slides up from a semitone below, others step in from nearby.
    const goal=sbNearest(spots,[nextTarget],previous.m);
    const approach=genre==='jazz'&&level!=='beginner'?[gsMod(nextTarget-1)]:[...pool.tones,...pool.scale].filter(p=>p!==nextTarget&&(gsMod(p-nextTarget)<=2||gsMod(nextTarget-p)<=2));
    spot=sbNearest(spots,approach.length?approach:pool.tones,goal.m-1);
   }else if(genre==='jazz'&&!strong){
    spot=spots.find(p=>p.m>previous.m&&pool.tones.includes(p.m%12))||sbNearest(spots,pool.tones,previous.m-7);
   }else{
    const allowed=strong?pool.tones:[...pool.tones,...pool.scale,...pool.blue];
    const jump=genre==='indie'?5:genre==='funk'?3:2;
    if(random()<.3)direction=-direction;
    if(previous.m>=spots.at(-1).m-3)direction=-1;else if(previous.m<=spots[0].m+3)direction=1;
    const wanted=previous.m+direction*(1+Math.floor(random()*jump));
    const near=spots.filter(p=>allowed.includes(p.m%12)&&(p.m!==previous.m||genre==='funk')).sort((a,b)=>Math.abs(a.m-wanted)-Math.abs(b.m-wanted)||a.f-b.f);
    // Blue notes pass by; they are never held on a short list's top choice for long notes.
    spot=(d>=24?near.find(p=>!pool.blue.includes(p.m%12)):near[0])||previous;
   }
   previous=spot;n++;
   return {d,s:spot.s,f:spot.f,t:''};
  }));
 });
 sbDecorate(bars,chords,key,genre,level);
 return bars;
}
function sbDecorate(bars,chords,key,genre,level){
 let previous=null;
 bars.forEach((events,bar)=>events.forEach((e,i)=>{
  if(e.rest){previous=null;return;}
  const pc=(gsOpen[e.s]+e.f)%12;
  if(e.d>=18)e.t='v';
  else if(level!=='beginner'){
   const diff=previous&&previous.s===e.s?e.f-previous.f:0;
   if(genre==='funk'&&e.d===3&&events[i+1]?.rest)e.t='m';
   else if(genre==='blues'&&pc===(key+3)%12&&!sbChordAt(chords[bar],sbStart(events,i)).pcs.includes(pc))e.t='b';
   else if(diff&&Math.abs(diff)<=3&&previous.d<=8)e.t=i===0?'/':diff>0?'h':'p';
  }
  previous=e;
 }));
}
// ---------- State and storage ----------
let sb={key:9,mode:'minor',genre:'blues',level:'beginner',chords:null,position:null,bpm:80,seed:1,title:''};
let sbBars=null,sbHistory=[],sbSelBar=0,sbSel=0,sbTapMode='listen',sbSlow=false,sbLoop=true,sbClick=true,sbChords=true,sbPlaying=false,sbLoaded=null,sbStatus='',sbPalette={pc:9,q:'m',bass:-1};
function gsSoloStopped(){sbPlaying=false}
const sbPositionNow=()=>sb.position===null?sbAutoPosition(sb.key):sb.position;
function sbEnsure(){
 if(!sb.chords)sb.chords=sbPreset(sb.key,sb.mode,sb.genre);
 if(!sbBars)sbBars=sbGenerate({...sb,position:sbPositionNow()});
 sbSelBar=Math.min(sbSelBar,sbBars.length-1);sbSel=Math.min(sbSel,sbBars[sbSelBar].length-1);
}
const sbSnapshot=()=>JSON.stringify({...sb,bars:sbBars});
// Each step also remembers which saved solo was open, so Save after Undo replaces the right one.
function sbRemember(replacesSolo=false){if(!sbBars)return;sbHistory.push({state:sbSnapshot(),loaded:sbLoaded,replacesSolo});if(sbHistory.length>sbHistoryLimit)sbHistory.shift();}
function sbApply(solo){const {bars,...settings}=solo;sb=settings;sbBars=bars;sbSelBar=0;sbSel=0;}
function sbUndo(){gsStop();const last=sbHistory.pop();if(!last)return;const bar=sbSelBar,sel=sbSel,title=sb.title,loaded=sbLoaded;sbApply(JSON.parse(last.state));
 // Undoing an edit keeps the name and saved entry of the solo in hand; undoing Open or an import brings back the earlier solo.
 if(last.replacesSolo)sbLoaded=last.loaded;else{sb.title=title;sbLoaded=loaded;}sbSelBar=Math.min(bar,sbBars.length-1);sbSel=Math.min(sel,sbBars[sbSelBar].length-1);sbStatus='';gsRender()}
function sbRegenerate(){sbBars=sbGenerate({...sb,position:sbPositionNow()});sbSelBar=0;sbSel=0;sbStatus='';}
// Stored solos are untrusted: everything is checked, and an invalid record is skipped but never changed.
function sbSanitize(v){
 if(!v||typeof v!=='object'||Array.isArray(v))return null;
 const int=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
 if(!int(v.key,0,11)||!flOwn(sbDegrees,v.mode)||!flOwn(sbGenres,v.genre)||!gsLevels.includes(v.level)||!int(v.bpm,30,240)||!int(v.seed,0,1e9)||!(v.position===null||int(v.position,0,12)))return null;
 if(!Array.isArray(v.chords)||!v.chords.length||v.chords.length>sbMaxBars||!v.chords.every(sbValidBar)||!Array.isArray(v.bars)||v.bars.length!==v.chords.length)return null;
 const bars=[];
 for(const events of v.bars){
  if(!Array.isArray(events)||!events.length||events.length>sbBar/3)return null;
  let total=0;const clean=[];
  for(const e of events){
   if(!e||!int(e.d,3,sbBar))return null;total+=e.d;
   if(e.rest===true)clean.push({d:e.d,rest:true});
   else if(int(e.s,0,5)&&int(e.f,0,17))clean.push({d:e.d,s:e.s,f:e.f,t:flOwn(sbTechniques,e.t)?e.t:''});
   else return null;
  }
  if(total!==sbBar)return null;bars.push(clean);
 }
 return {key:v.key,mode:v.mode,genre:v.genre,level:v.level,chords:v.chords.map(c=>sbBarChords(c).map(x=>x.label).join(' ')),position:v.position,bpm:v.bpm,seed:v.seed,title:flString(v.title,80),bars};
}
function sbSaved(){
 const out=[];
 try{
  for(let i=0;i<localStorage.length;i++){
   const id=localStorage.key(i);if(!id?.startsWith(sbPrefix))continue;
   try{const raw=localStorage.getItem(id);if(raw.length>100000)continue;const v=JSON.parse(raw),solo=v?.v===1&&sbSanitize(v.solo);if(solo)out.push({id,saved:flNumber(v.saved,0,Number.MAX_SAFE_INTEGER,0),solo});}catch{}
  }
 }catch{}
 return out.sort((a,b)=>b.saved-a.saved||a.id.localeCompare(b.id));
}
// Each save is a new immutable key; only the version this tab loaded is then removed.
// Two tabs saving the same solo therefore both keep their work.
function sbSave(copy=false){
 sbEnsure();
 const replacing=!copy&&sbLoaded&&sbSaved().some(x=>x.id===sbLoaded)?sbLoaded:null;
 if(!replacing&&sbSaved().length>=sbLimit){sbStatus=gsT('You have '+sbLimit+' saved solos. Delete one first.','Bạn đã lưu '+sbLimit+' bản solo. Hãy xóa bớt.');gsRender();return false;}
 const id=sbPrefix+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
 try{
  localStorage.setItem(id,JSON.stringify({v:1,saved:Date.now(),solo:{...sb,title:sb.title.trim().slice(0,80),bars:sbBars}}));
  if(replacing)localStorage.removeItem(replacing);
 }catch{sbStatus=gsT('This browser could not save the solo.','Trình duyệt không lưu được bản solo.');gsRender();return false;}
 sbLoaded=id;sbStatus=gsT('Solo saved in this browser.','Đã lưu bản solo trên trình duyệt này.');gsRender();return true;
}
function sbLoad(index){
 gsStop();const item=sbShownSaved[index];if(!item)return;
 const now=sbSaved().find(x=>x.id===item.id);
 if(!now){sbStatus=gsT('That solo changed in another tab. The list is updated.','Bản solo đó đã đổi ở tab khác. Danh sách đã được cập nhật.');gsRender();return;}
 sbRemember(true);sbApply(now.solo);sbLoaded=now.id;sbStatus=gsT('Solo loaded.','Đã mở bản solo.');gsRender();
}
function sbDelete(index){
 gsStop();const item=sbShownSaved[index];if(!item||!window.confirm(gsT('Delete this saved solo?','Xóa bản solo đã lưu này?')))return;
 try{localStorage.removeItem(item.id)}catch{}
 if(sbLoaded===item.id)sbLoaded=null;sbStatus=gsT('Saved solo deleted.','Đã xóa bản solo.');gsRender();
}
let sbShownSaved=[];
window.addEventListener?.('storage',e=>{if(e.key?.startsWith(sbPrefix)&&page==='solo'&&!sbPlaying)gsRender()});
// ---------- Settings and editing ----------
function sbSet(key,value){
 gsStop();sbEnsure();
 if(key==='bpm'){sb.bpm=flNumber(value,30,240,sb.bpm,true);gsRender();return;}
 if(key==='title'){sb.title=flString(value,80);return;}
 sbRemember();
 if(key==='key'){const old=sb.key;sb.key=flNumber(value,0,11,old,true);sb.chords=sbTransposed(sb.chords,sb.key-old);sb.position=null;}
 else if(key==='mode'&&flOwn(sbDegrees,value))sb.mode=value;
 else if(key==='genre'&&flOwn(sbGenres,value))sb.genre=value;
 else if(key==='level'&&gsLevels.includes(value))sb.level=value;
 else if(key==='position')sb.position=value==='auto'?null:flNumber(value,0,12,0,true);
 sbRegenerate();gsRender();
}
const sbTransposed=(chords,shift)=>chords.map(bar=>bar.split(' ').map(c=>transposeSongChord(c,gsMod(shift))).join(' '));
function sbLoadPreset(){sbEnsure();if(sbUseChords(sbPreset(sb.key,sb.mode,sb.genre)))gsRender()}
function sbNew(){gsStop();sbEnsure();sbRemember();sb.seed=(sb.seed+1)%1e9;sbRegenerate();gsRender()}
// Chords brought in from another tool start a new solo, so Save cannot replace the one that was open.
function sbImport(chords,extra){if(!sbUseChords(chords,extra))return false;sbLoaded=null;sbStatus=chords.length>sbMaxBars?gsT('Only the first '+sbMaxBars+' bars were used.','Chỉ dùng '+sbMaxBars+' ô nhịp đầu tiên.'):'';return true}
// Replaces the progression and writes a new phrase.
function sbUseChords(chords,extra={}){
 const valid=(Array.isArray(chords)?chords:[]).filter(sbValidBar).slice(0,sbMaxBars).map(c=>sbBarChords(c).map(x=>x.label).join(' '));
 if(!valid.length)return false;
 gsStop();sbEnsure();sbRemember('title' in extra);Object.assign(sb,extra,{chords:valid});sbRegenerate();return true;
}
function sbAddChord(label){if(sb.chords.length<sbMaxBars&&sbUseChords([...sb.chords,label]))gsRender()}
function sbAddDegree(degree){sbEnsure();sbAddChord(sbChordName(sb.key,sb.mode,degree,sbDiatonic[sb.mode][degree]))}
function sbRemoveChord(i){sbEnsure();if(sb.chords.length>1&&sbUseChords(sb.chords.filter((_,n)=>n!==i)))gsRender()}
function sbPalettePick(key,value){sbPalette[key]=key==='q'?(flOwn(songQualities,value)?value:''):flNumber(value,-1,11,0,true);gsRender()}
function sbAddCustom(){const p=sbPalette;sbAddChord(songNames[p.pc]+p.q+(p.bass>=0&&p.bass!==p.pc?'/'+songNames[p.bass]:''))}
function sbSelectBar(i){sbEnsure();sbSelBar=flNumber(i,0,sbBars.length-1,0,true);sbSel=0;gsRender()}
function sbSelect(i){sbEnsure();sbSel=flNumber(i,0,sbBars[sbSelBar].length-1,0,true);const e=sbBars[sbSelBar][sbSel];if(!e.rest&&!sbPlaying)playNote(gsOpen[e.s]+e.f,.7,'guitar');gsRender()}
function sbTap(s,f){
 sbEnsure();
 // Editing stops the solo first: stopping after the tap would cut off the note just chosen.
 if(sbTapMode==='set')gsStop();
 playNote(gsOpen[s]+f,.7,'guitar');
 if(sbTapMode!=='set'){gsFlash(s,f);return;}
 sbRemember();const events=sbBars[sbSelBar];events[sbSel]={d:events[sbSel].d,s,f,t:''};gsRender();
}
function sbSetTap(mode){sbTapMode=mode==='set'?'set':'listen';gsRender()}
function sbEdit(action,value){
 gsStop();sbEnsure();
 const events=sbBars[sbSelBar],e=events[sbSel],next=events[sbSel+1];
 if(action==='rest'){
  sbRemember();
  if(e.rest){const tones=sbChordAt(sb.chords[sbSelBar],sbStart(events,sbSel)).pcs,p=sbNearest(sbSpots(sbPositionNow(),sb.level),tones,62);events[sbSel]={d:e.d,s:p.s,f:p.f,t:''};}
  else events[sbSel]={d:e.d,rest:true};
 }else if(action==='split'&&sbCanSplit(e)){sbRemember();events.splice(sbSel,1,{...e,d:e.d/2},{...e,d:e.d/2,...(e.rest?{}:{t:''})});}
 else if(action==='join'&&sbCanJoin(events,sbSel)){sbRemember();events.splice(sbSel,2,{...e,d:e.d+next.d});}
 else if(action==='technique'&&!e.rest&&flOwn(sbTechniques,value)){sbRemember();e.t=value;}
 gsRender();
}
const sbCanSplit=e=>e.d%2===0&&e.d/2>=3;
function sbCanJoin(events,i){
 const part=sbBar/sb.chords[sbSelBar].split(' ').length;
 return !!events[i+1]&&Math.floor(sbStart(events,i)/part)===Math.floor(sbStart(events,i+1)/part);
}
// ---------- Playback ----------
function sbClickSound(accent){try{const a=audio(),t=a.currentTime,o=a.createOscillator(),g=a.createGain();o.frequency.value=accent?1500:1000;g.gain.setValueAtTime(.08,t);g.gain.exponentialRampToValueAtTime(.001,t+.05);o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+.06)}catch{}}
// Millisecond timeline of one pass, so timing can be tested without audio.
function sbTimeline(bars,bpm){
 const tick=60000/bpm/12,out=[];
 bars.forEach((events,bar)=>{let at=bar*sbBar;events.forEach((e,i)=>{out.push({at:at*tick,length:e.d*tick,bar,i,e});at+=e.d;});});
 return {events:out,total:bars.length*sbBar*tick,beat:tick*12};
}
function sbPlay(){
 gsStop();sbEnsure();audio();sbPlaying=true;
 const bpm=sbSlow?sb.bpm*.6:sb.bpm,line=sbTimeline(sbBars,bpm),beat=line.beat;
 const later=(fn,at)=>seqTimers.push(setTimeout(fn,at));
 const pass=lead=>{
  // Drop finished timer ids so a long loop does not grow the list.
  seqTimers.length=0;
  for(let b=0;b<lead;b++)later(()=>sbClickSound(b===0),b*beat);
  const start=lead*beat;
  if(sbClick)for(let b=0;b<sbBars.length*4;b++)later(()=>sbClickSound(b%4===0),start+b*beat);
  if(sbChords)sb.chords.forEach((label,bar)=>sbBarChords(label).forEach((c,part,list)=>later(()=>{const v=gsPickVoicings(c,'intermediate').list[0];if(v)v.positions.forEach((f,s)=>{if(f>=0)playNote(gsOpen[s]+f,beat*3/list.length/1000,'guitar',.035)})},start+(bar+part/list.length)*4*beat)));
  line.events.forEach(x=>later(()=>{
   if(x.bar!==sbSelBar||x.i===0){sbSelBar=x.bar;sbSel=x.i;if(page==='solo')gsRender();}
   document.querySelectorAll('.gs-event').forEach((el,i)=>el.classList.toggle('playing',i===x.i));
   if(!x.e.rest){playNote(gsOpen[x.e.s]+x.e.f,x.e.t==='m'?.12:Math.max(.12,x.length/1000*.95),'guitar',.2);gsFlash(x.e.s,x.e.f,Math.min(400,x.length));}
  },start+x.at));
  later(()=>{if(sbLoop)pass(0);else sbPlaying=false;},start+line.total);
 };
 pass(sbClick?4:0);
}
function sbToggle(key){
 gsStop();
 if(key==='slow')sbSlow=!sbSlow;if(key==='loop')sbLoop=!sbLoop;if(key==='click')sbClick=!sbClick;if(key==='chords')sbChords=!sbChords;
 gsRender();
}
// ---------- Links with other tools ----------
function gsSoloFromCompanion(){const chords=gcSeq.map(s=>gsChord(s.pc,s.q).label).filter(parseSongChord);if(!sbImport(chords,{title:''})){toast(gsT('These chords are not supported by the solo builder.','Công cụ solo chưa hỗ trợ các hợp âm này.'));return;}go('solo')}
function gsSoloFromCaged(){
 const shape=cagedShapes(cgRoot,cgQuality)[cgForm],minor=cgQuality==='minor',chord=songNames[cgRoot]+(minor?'m':'');
 sbImport([chord,chord,chord,chord],{title:'',key:cgRoot,mode:minor?'minor':'major',position:Math.max(0,Math.min(12,shape.min))});go('solo');
}
function sbOpenCaged(){gsStop();cgRoot=sb.key;cgQuality=sb.mode;cgForm=0;go('caged')}
// Solo Builder writes 4/4 only. Other meters are explained and left unimported rather than re-timed.
const sbSongMeter=['This song does not use 4 beats per bar, so it was not turned into a solo: that would change its timing. Solo Builder writes 4/4 only.','Bài này không dùng 4 phách mỗi ô nhịp nên chưa được chuyển thành solo, vì làm vậy sẽ đổi nhịp điệu. Công cụ solo chỉ viết nhịp 4/4.'];
const sbSongUnreadable=['Some chart lines cannot be timed for a solo: a chord is unreadable, or a bar holds more than four chords.','Một số dòng hợp âm không thể chia nhịp cho solo: có hợp âm không đọc được, hoặc một ô nhịp có hơn bốn hợp âm.'];
const sbBuilderMeter=['Solo Builder writes 4/4 only. Set 4 beats per bar to build a solo from this progression.','Công cụ solo chỉ viết nhịp 4/4. Đặt 4 phách mỗi ô nhịp để tạo solo từ vòng này.'];
const sbBuilderSplit=['Solo Builder takes at most four equal chords in a bar. Use chord lengths of one beat or more to build a solo from this progression.','Công cụ solo nhận tối đa bốn hợp âm bằng nhau mỗi ô. Đặt độ dài hợp âm từ một phách trở lên để tạo solo từ vòng này.'];
// The song's bars exactly as the songbook times them: chords in one bar share it, others take a bar each.
function sbSongBars(song,transpose=0){
 if(song.beats!==4)return {bars:[],reason:sbSongMeter};
 const parsed=parseSongChart(song.chart),shift=raw=>transposeSongChord(raw,transpose);
 const bars=parsed.sections.flatMap(section=>section.lines.flatMap(line=>line.kind==='bars'?line.bars.map(bar=>bar.map(t=>shift(t.raw)).join(' ')):line.tokens.filter(t=>t.type==='chord').map(t=>shift(t.raw))));
 return parsed.warnings.length||!bars.length||!bars.every(sbValidBar)?{bars:[],reason:sbSongUnreadable}:{bars,reason:null};
}
let sbSongId='',sbNote=null;
function sbImportSong(song,transpose){
 const {bars,reason}=sbSongBars(song,transpose);
 if(reason){sbNote=reason;return false;}
 const key=parseSongChord(transposeSongChord(song.key,transpose));
 if(!sbImport(bars,{...(key?{key:key.pc,mode:key.q.startsWith('m')&&!key.q.startsWith('maj')?'minor':'major',position:null}:{}),bpm:flNumber(song.bpm,30,240,80,true),title:song.title.slice(0,80)}))return false;
 sbNote=null;return true;
}
function sbPickSong(id){sbSongId=String(id);const song=songAll().find(s=>s.id===sbSongId);sbNote=song?sbSongBars(song).reason:null;gsRender()}
function sbFromSong(){
 const id=$('#sbSong')?.value||sbSongId,song=songAll().find(s=>s.id===id)||songAll()[0];if(!song)return;
 sbSongId=song.id;
 if(sbImportSong(song,0))sbStatus=sbStatus||gsT('Chords and tempo taken from the song: '+sb.chords.length+' bars.','Đã lấy hợp âm và tốc độ từ bài hát: '+sb.chords.length+' ô nhịp.');
 gsRender();
}
// Called from the song detail page: the chords as currently transposed, at the song's own tempo.
function gsSoloFromSong(){
 const song=songCurrent();if(!song)return;
 if(sbImportSong(song,songTranspose))go('solo');else if(sbNote)toast(gsT(...sbNote));
}
function gsSoloFromBuilder(){
 const chords=builderSoloBars();
 if(!chords){if(builder.items.length){sbNote=builderMeter()===4?sbBuilderSplit:sbBuilderMeter;gsRender();}return;}
 if(sbImport(chords,{title:'',key:builder.key,mode:['minor','dorian','phrygian','locrian'].includes(builder.mode)?'minor':'major',position:null,bpm:flNumber(builder.bpm,30,240,90,true)})){sbNote=null;go('solo');}
 else toast(gsT('Add a chord to your progression first.','Hãy thêm hợp âm vào vòng trước.'));
}
// ---------- Page ----------
const sbDurationName=d=>({48:gsT('whole','tròn'),36:gsT('dotted half','trắng chấm'),24:gsT('half','trắng'),18:gsT('dotted quarter','đen chấm'),12:gsT('quarter','đen'),9:gsT('dotted 8th','móc đơn chấm'),6:gsT('8th','móc đơn'),3:gsT('16th','móc kép'),8:gsT('swing long','swing dài'),4:gsT('triplet','liên ba')})[d]||(Math.round(d/12*100)/100)+gsT(' beats',' phách');
const sbNoteName=(c,pc)=>c.pcs.includes(pc)||pc===c.bass?songSpell(c,pc):songNames[pc];
function sbRole(c,pc){const i=c.pcs.indexOf(pc);return i>=0?c.labels[i]:pc===c.bass?'bass':''}
function sbTab(events){
 const rows=gsStrings.map(n=>n+'|');
 for(const e of events){const width=Math.max(4,Math.round(e.d/2)),text=e.rest?'':e.f+(e.t||'');rows.forEach((_,s)=>{rows[s]+=(!e.rest&&e.s===s?text:'').padEnd(width,'-')})}
 return rows.map(r=>r+'|').reverse().join('\n');
}
function soloPage(){
 sbEnsure();
 const events=sbBars[sbSelBar],selected=events[sbSel],position=sbPositionNow();
 // With several chords in a bar, the neck and explanation follow the chord under the selected note.
 const label=sb.chords[sbSelBar],c=sbChordAt(label,sbStart(events,sbSel)),chordOf=i=>sbChordAt(label,sbStart(events,i));
 const noteFrets=events.filter(e=>!e.rest).map(e=>e.f),from=Math.min(position,...noteFrets),to=Math.max(position+4,...noteFrets);
 const order=new Map();events.filter(e=>!e.rest).forEach((e,i)=>{const id=e.s+':'+e.f;order.set(id,[...(order.get(id)||[]),i+1])});
 const firstNote=events.find(e=>!e.rest);
 const cell=(s,f)=>{
  const pc=(gsOpen[s]+f)%12,id=s+':'+f,n=order.get(id),name=sbNoteName(c,pc),isSelected=!selected.rest&&selected.s===s&&selected.f===f;
  if(n)return {label:n.join(','),sub:name,cls:'gs-shape'+(firstNote&&firstNote.s===s&&firstNote.f===f?' gs-target':'')+(isSelected?' gs-selected':''),aria:name+', '+gsT('note ','nốt ')+n.join(', ')};
  if(f>=position&&f<=position+4&&c.pcs.includes(pc))return {label:name,cls:'gs-chordtone',aria:name+', '+gsT('chord tone','nốt hợp âm')};
  return {aria:name};
 };
 const level={beginner:gsT('Beginner','Mới học'),intermediate:gsT('Intermediate','Trung cấp'),advanced:gsT('Advanced','Nâng cao')};
 const pool=sbPool(c,sb.key,sb.mode,sb.genre),keyNotes=sbDegrees[sb.mode].map(i=>(sb.key+i)%12),outside=c.pcs.filter(p=>!keyNotes.includes(p));
 const names=pcs=>pcs.map(p=>sbNoteName(c,p)).join(', ');
 sbShownSaved=sbSaved();
 const eventButtons=events.map((e,i)=>`<button type="button" class="gs-event${i===sbSel?' on':''}" data-gs-key="e${i}" aria-pressed="${i===sbSel}" onclick="sbSelect(${i})"><b>${e.rest?gsT('rest','lặng'):escapeHTML(sbNoteName(chordOf(i),(gsOpen[e.s]+e.f)%12))}</b><small>${e.rest?'':escapeHTML(gsStrings[e.s])+' '+e.f+(e.t?' '+e.t:'')}</small><small>${sbDurationName(e.d)}</small></button>`).join('');
 return gsPage(gsT('Solo builder','Tạo câu solo'),gsT('Pick a style and chords, then learn an original phrase one bar at a time.','Chọn phong cách và hợp âm, rồi học câu solo mới từng ô nhịp.'),`<section class="card gs-card">
 <div class="gs-pick gs-pick-three">${gsSelect('sbKey',gsT('Key','Tông'),gsRootItems(),sb.key,"sbSet('key',this.value)")}${gsSelect('sbGenre',gsT('Style','Phong cách'),Object.keys(sbGenres).map(k=>[k,gsT(...sbGenres[k].name)]),sb.genre,"sbSet('genre',this.value)")}${gsSelect('sbLevel',gsT('Difficulty','Độ khó'),gsLevels.map(l=>[l,level[l]]),sb.level,"sbSet('level',this.value)")}</div>
 <div class="gs-chips" role="group" aria-label="${gsT('Bars: choose one to see','Ô nhịp: chọn để xem')}">${sb.chords.map((label,i)=>gsBtn('<small>'+(i+1)+'</small> '+escapeHTML(label),'sbSelectBar('+i+')',i===sbSelBar,'data-gs-key="bar'+i+'"')).join('')}</div>
 ${gsNeck(from,to,cell,'sbTap',gsT('Numbered notes for this bar','Các nốt đánh số của ô nhịp này'))}
 <div class="actions gs-transport"><button type="button" class="btn" onclick="sbPlay()">${gsT('Play solo','Chơi solo')}</button><button type="button" class="btn ghost" onclick="gsStop()">${gsT('Stop','Dừng')}</button>${gsBtn(gsT('Slow','Chậm'),"sbToggle('slow')",sbSlow,'data-gs-key="slow"')}${gsBtn(gsT('Loop','Lặp'),"sbToggle('loop')",sbLoop,'data-gs-key="loop"')}${gsBtn(gsT('Metronome','Máy đếm nhịp'),"sbToggle('click')",sbClick,'data-gs-key="click"')}<button type="button" class="btn secondary" onclick="sbNew()">${gsT('New phrase','Câu mới')}</button></div>
 <div class="tabwrap"><pre aria-label="${gsT('Guitar tab for this bar','Tab guitar của ô nhịp này')}">${escapeHTML(sbTab(events))}</pre></div>
 <p class="small">${gsT('Tab: the top line is the high e string; numbers are frets. h hammer-on, p pull-off, / slide, b slight bend, v vibrato, m palm mute. These technique marks are written notation only: playback does not perform them (palm mute only shortens the note).','Tab: dòng trên cùng là dây Mi cao; số là ngăn đàn. h gõ, p giật, / trượt, b bend nhẹ, v rung, m chặn tiếng. Các ký hiệu kỹ thuật chỉ để đọc: âm thanh phát lại không diễn tả chúng (chặn tiếng chỉ làm nốt ngắn lại).')}</p>
 <div class="gs-events" role="group" aria-label="${gsT('Notes and rests in this bar','Nốt và dấu lặng trong ô nhịp')}">${eventButtons}</div>
 <p class="small" role="status">${escapeHTML(sbStatus)}</p>
 ${fold('sb-why',gsT('Why these notes?','Vì sao là các nốt này?'),`<p>${gsT(...sbGenres[sb.genre].feel)}</p><p>${gsT('Bar '+(sbSelBar+1)+' is over '+label+'. The chord tones of '+c.label+' are ','Ô '+(sbSelBar+1)+' đi trên '+label+'. Các nốt của '+c.label+' là ')}${escapeHTML(names(c.pcs))}.${firstNote&&!label.includes(' ')?' '+gsT('It starts on '+sbNoteName(c,(gsOpen[firstNote.s]+firstNote.f)%12)+(sbRole(c,(gsOpen[firstNote.s]+firstNote.f)%12)?' (the '+sbRole(c,(gsOpen[firstNote.s]+firstNote.f)%12)+')':'')+', the target note marked on the neck.','Câu bắt đầu ở '+sbNoteName(c,(gsOpen[firstNote.s]+firstNote.f)%12)+(sbRole(c,(gsOpen[firstNote.s]+firstNote.f)%12)?' (bậc '+sbRole(c,(gsOpen[firstNote.s]+firstNote.f)%12)+')':'')+', nốt đích được đánh dấu trên cần đàn.'):''}</p><p>${gsT('Other notes come from the ','Các nốt còn lại lấy từ ')}${escapeHTML(sbScaleName(sb.key,sb.mode,sb.genre))}${pool.scale.length?': '+escapeHTML(names(pool.scale)):''}.${pool.blue.length?' '+gsT('Blue notes, used in passing: ','Nốt blue, chỉ lướt qua: ')+escapeHTML(names(pool.blue))+'.':''}</p>${outside.length?`<p>${escapeHTML(c.label)} ${gsT('uses notes outside the key ('+names(outside)+'), so scale notes right next to them are left out.','dùng nốt ngoài tông ('+names(outside)+') nên các nốt âm giai sát bên được bỏ ra.')}</p>`:''}${c.bass!==c.pc?`<p>${gsT('Slash chord: '+c.bassName+' is the bass under '+c.rootName+'. The solo may use it as a colour, but it does not have to follow the bass.','Hợp âm ghép: '+c.bassName+' là bass dưới '+c.rootName+'. Câu solo có thể dùng nó làm màu nhưng không cần đi theo bè bass.')}</p>`:''}`)}
 ${fold('sb-edit',gsT('Edit notes and rhythm','Sửa nốt và nhịp'),`<p class="small">${gsT('Choose a note above. Each bar always keeps four beats.','Chọn một nốt ở trên. Mỗi ô nhịp luôn giữ đủ bốn phách.')}</p><div class="actions">${gsBtn(gsT('Tap neck to listen','Chạm cần để nghe'),"sbSetTap('listen')",sbTapMode==='listen','data-gs-key="listen"')}${gsBtn(gsT('Tap neck to change the note','Chạm cần để đổi nốt'),"sbSetTap('set')",sbTapMode==='set','data-gs-key="set"')}</div><div class="actions"><button type="button" class="btn secondary" onclick="sbEdit('rest')">${selected.rest?gsT('Make it a note','Đổi thành nốt'):gsT('Make it a rest','Đổi thành lặng')}</button><button type="button" class="btn secondary" onclick="sbEdit('split')" ${sbCanSplit(selected)?'':'disabled'}>${gsT('Split in two','Chia đôi')}</button><button type="button" class="btn secondary" onclick="sbEdit('join')" ${sbCanJoin(events,sbSel)?'':'disabled'}>${gsT('Join with next','Gộp với nốt sau')}</button><button type="button" class="btn ghost" onclick="sbUndo()" ${sbHistory.length?'':'disabled'}>${gsT('Undo','Hoàn tác')}</button></div>${selected.rest?'':gsSelect('sbTech',gsT('Technique (notation only)','Kỹ thuật (chỉ ghi ký hiệu)'),Object.keys(sbTechniques).map(k=>[k,gsT(...sbTechniques[k])]),selected.t||'',"sbEdit('technique',this.value)")}`)}
 ${fold('sb-chords',gsT('Change the chords','Đổi hợp âm'),`<p class="small">${gsT('Tap to add a bar. Chords of this key:','Chạm để thêm ô nhịp. Hợp âm của tông này:')}</p><div class="actions"><button type="button" class="btn secondary" onclick="sbLoadPreset()">${gsT('Load genre preset','Nạp vòng mẫu theo phong cách')}</button></div><div class="gs-chips">${sbDiatonic[sb.mode].map((q,d)=>`<button type="button" class="gs-opt" onclick="sbAddDegree(${d})" ${sb.chords.length>=sbMaxBars?'disabled':''}>${escapeHTML(sbChordName(sb.key,sb.mode,d,q))}</button>`).join('')}</div><div class="actions"><button type="button" class="btn ghost" onclick="sbRemoveChord(${sbSelBar})" ${sb.chords.length<2?'disabled':''}>${gsT('Remove bar '+(sbSelBar+1),'Bỏ ô '+(sbSelBar+1))}</button></div><div class="gs-pick gs-pick-three">${gsSelect('sbPc',gsT('Root','Nốt gốc'),gsRootItems(),sbPalette.pc,"sbPalettePick('pc',this.value)")}${gsSelect('sbQ',gsT('Chord type','Loại hợp âm'),Object.keys(songQualities).map(q=>[q,gsQLabel(q)]),sbPalette.q,"sbPalettePick('q',this.value)")}${gsSelect('sbBass',gsT('Bass note','Nốt bass'),[[-1,gsT('Root','Nốt gốc')],...gsRootItems()],sbPalette.bass,"sbPalettePick('bass',this.value)")}</div><button type="button" class="btn secondary" onclick="sbAddCustom()" ${sb.chords.length>=sbMaxBars?'disabled':''}>${gsT('Add this chord','Thêm hợp âm này')}</button><div class="field"><label for="sbSong">${gsT('Take chords from a song','Lấy hợp âm từ bài hát')}</label><select id="sbSong" onchange="sbPickSong(this.value)">${opts(songAll().map(s=>[s.id,s.title]),sbSongId)}</select></div>${sbNote?`<p class="notice" role="status">${gsT(...sbNote)}</p>`:''}<div class="actions"><button type="button" class="btn secondary" onclick="sbFromSong()">${gsT('Use this song','Dùng bài này')}</button><button type="button" class="btn secondary" onclick="gsSoloFromBuilder()">${gsT('Use my progression','Dùng vòng hợp âm của tôi')}</button></div>`)}
 ${fold('sb-more',gsT('Tempo, mode and position','Tốc độ, điệu thức và vị trí'),`<div class="gs-pick gs-pick-three"><div class="field"><label for="sbBpm">BPM</label><input id="sbBpm" type="number" min="30" max="240" value="${sb.bpm}" onchange="sbSet('bpm',this.value)"></div>${gsSelect('sbMode',gsT('Mode','Điệu thức'),[['major',gsT('Major','Trưởng')],['minor',gsT('Minor','Thứ')]],sb.mode,"sbSet('mode',this.value)")}${gsSelect('sbPos',gsT('Neck position','Vị trí trên cần'),[['auto',gsT('Automatic','Tự động')],...Array.from({length:13},(_,f)=>[f,gsT('From fret ','Từ ngăn ')+f])],sb.position===null?'auto':sb.position,"sbSet('position',this.value)")}</div>${gsBtn(gsT('Hear the chords underneath','Nghe hợp âm đệm'),"sbToggle('chords')",sbChords,'data-gs-key="chords"')}<p class="small">${gsT('Phrases are in 4/4 time. Slow plays at 60% speed. Changing the style or mode keeps your chords; use “Load genre preset” for a matching progression.','Các câu dùng nhịp 4/4. Chậm là phát ở 60% tốc độ. Đổi phong cách hoặc điệu thức vẫn giữ hợp âm của bạn; dùng “Nạp vòng mẫu theo phong cách” nếu muốn vòng tương ứng.')}</p><div class="actions"><button type="button" class="btn secondary" onclick="sbOpenCaged()">${gsT('See this key in CAGED','Xem tông này trong CAGED')}</button></div>`)}
 ${fold('sb-saved',gsT('Save and load','Lưu và mở'),`<div class="field"><label for="sbTitle">${gsT('Name','Tên')}</label><input id="sbTitle" maxlength="80" value="${escapeHTML(sb.title)}" oninput="sbSet('title',this.value)"></div><div class="actions"><button type="button" class="btn" onclick="sbSave()">${gsT('Save solo','Lưu bản solo')}</button><button type="button" class="btn secondary" onclick="sbSave(true)">${gsT('Save as a copy','Lưu thành bản sao')}</button></div>${sbShownSaved.length?'<ul class="gs-saved">'+sbShownSaved.map((x,i)=>`<li><span><b>${escapeHTML(x.solo.title||gsT('Untitled solo','Bản solo chưa đặt tên'))}</b><small>${escapeHTML(songNames[x.solo.key]+' · '+gsT(...sbGenres[x.solo.genre].name)+' · '+x.solo.chords.join(' | '))}</small></span><button type="button" class="btn secondary smallbtn" onclick="sbLoad(${i})">${gsT('Open','Mở')}</button><button type="button" class="btn danger smallbtn" onclick="sbDelete(${i})">${gsT('Delete','Xóa')}</button></li>`).join('')+'</ul>':`<p class="small">${gsT('No saved solos yet.','Chưa có bản solo nào.')}</p>`}`)}
 </section>`);
}
