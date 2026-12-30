'use strict';
// Bass Song Companion: play along with a song, a saved progression or typed chords.
// Chords come from parseSongChord/parseSongChart, pitches and fills from the bass fill planner,
// and sound from bfSound/clickSound. Time uses 12 ticks per beat (a swung beat is 8 + 4).
// A meter is a number of even counts at the song's BPM; compound and odd-meter accents are not modelled.
const bsPrefsKey='fretlab-bass-song-prefs-v1',bsSongPrefix='fretlab-bass-song-v1-';
const bsBeat=12,bsMaxChords=200,bsAhead=.2,bsStep=25;
const bsMeters=[2,3,4,5,6,7,8],bsBeatChoices=builderLengths;
const bsGrooves={
 root5:{name:['Root–5','Gốc–5'],desc:['One note on every beat: the bass note, then the 5th. Count “1 2 3 4”.','Mỗi phách một nốt: nốt bass rồi đến quãng 5. Đếm “1 2 3 4”.']},
 rock:{name:['Rock eighths','Rock (móc đơn)'],desc:['Two even notes on every beat, mostly the bass note, with the 5th on the last beat. Count “1 & 2 &”.','Mỗi phách hai nốt đều nhau, chủ yếu là nốt bass, quãng 5 ở phách cuối. Đếm “1 và 2 và”.']},
 shuffle:{name:['Blues shuffle','Blues shuffle'],desc:['Each beat is long then short (two thirds and one third), climbing the chord. Say “long-short”.','Mỗi phách dài rồi ngắn (hai phần ba và một phần ba), đi lên theo hợp âm. Đọc “dài-ngắn”.']}
};
const bsFillStyles={scale:['Scale notes','Nốt âm giai'],arp:['Chord notes','Nốt hợp âm'],chromatic:['Chromatic','Nửa cung']};
const bsDefaults={source:'song:city',chart:'| Am | F | C | G |',meter:4,key:-1,minor:false,groove:'root5',fill:false,fillBeats:2,fillStyle:'scale',click:true,countIn:true,loop:true,slow:false,position:3};
const bsOwnSource=id=>id==='builder'||id==='manual'||typeof id==='string'&&id.startsWith('song:');
function bsCleanPrefs(v){
 const p={...bsDefaults};if(!v||typeof v!=='object'||Array.isArray(v))return p;
 if(bsOwnSource(v.source))p.source=flString(v.source,200);
 p.chart=flString(v.chart,4000,p.chart);if(bsMeters.includes(v.meter))p.meter=v.meter;
 p.key=flNumber(v.key,-1,11,-1,true);p.minor=flBool(v.minor,false);
 if(flOwn(bsGrooves,v.groove))p.groove=v.groove;if(flOwn(bsFillStyles,v.fillStyle))p.fillStyle=v.fillStyle;
 p.fillBeats=[1,2,3,4].includes(v.fillBeats)?v.fillBeats:2;p.position=[0,3,5,7,9].includes(v.position)?v.position:3;
 for(const k of ['fill','click','countIn','loop','slow'])p[k]=flBool(v[k],p[k]);
 return p;
}
let bsPrefs={...bsDefaults};
try{bsPrefs=bsCleanPrefs(JSON.parse(localStorage.getItem(bsPrefsKey)||'null'))}catch{}
// Another tab's saved choices are adopted; this tab keeps the source it has open and any chords still being typed.
const bsStore=flTabStore(bsPrefsKey,raw=>{
 let saved;try{saved=JSON.parse(raw)}catch{return false}
 const open=page==='bassplay',field=open?$('#bs-chart'):null,typed=field&&field.value.trim()!==bsPrefs.chart?field.value:null;
 if(open&&!bsS.id)bsS.id=bsPrefs.source;
 bsPrefs=bsCleanPrefs(saved);
 if(open){bsStop();bsBuild();bsRender();if(typed!==null&&$('#bs-chart'))$('#bs-chart').value=typed;}
 return true;
});
const bsStale=()=>toast(bfT('This changed in another tab. The latest version is shown; make your change again.','Nội dung này đã được đổi ở tab khác. Bản mới nhất đang hiển thị; hãy chỉnh lại lần nữa.'));
function bsSavePrefs(){try{if(!bsStore.write(JSON.stringify(bsPrefs)))bsStale()}catch{}}
// Session state: what is open and anything handed over from another page. Never stored as is.
// `fresh` re-reads a song's saved key.
let bsS={id:'',transpose:0,bpm:null,meter:null,from:0,to:null,sel:0};

// ---------- Song data ----------
const bsHash=text=>{let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619)}return text.length+'-'+(h>>>0).toString(36)};
// Chords sharing a bar get whole beats where possible, otherwise half beats, and always add up to the bar.
// The split is shown as estimated. More chords than half beats cannot be played and returns null.
function bsSplit(count,meter){
 if(count===1)return [meter];
 const step=count<=meter?1:.5,units=meter/step;
 return count>units?null:Array.from({length:count},(_,i)=>(Math.floor(units/count)+(i<units%count?1:0))*step);
}
// A chord alone between bar lines has a known length. Everything else is an estimate.
function bsChartChords(chart,meter,verified=true){
 const parsed=parseSongChart(chart),out=[],crowded=[];
 for(const section of parsed.sections)for(const line of section.lines){
  if(line.kind==='bars')for(const bar of line.bars){const split=bsSplit(bar.length,meter);if(!split){crowded.push(bar.map(t=>t.raw).join(' '));continue;}bar.forEach((t,i)=>out.push({raw:t.raw,section:section.name,beats:split[i],known:verified&&line.barred&&bar.length===1}));}
  else for(const t of line.tokens)if(t.type==='chord')out.push({raw:t.raw,section:section.name,beats:meter,known:false});
 }
 return {chords:out,unreadable:parsed.warnings,crowded};
}
// Typed chords hold no lyrics, so every symbol that cannot be read is reported.
const bsTypedChords=(chart,meter)=>({...bsChartChords(typedChordText(chart),meter),unreadable:typedChordErrors(chart)});
const bsTypedProblem=(check,meter,t)=>check.crowded.length?bsCrowded(check.crowded,meter):check.unreadable.length?t('Check these chords.','Kiểm tra các hợp âm.')+'\n'+chordProblems(check.unreadable):t('Type at least one chord, for example C G Am F.','Hãy gõ ít nhất một hợp âm, ví dụ C G Am F.');
const bsCrowded=(bars,meter)=>bfT('Too many chords in one bar. A '+meter+'-beat bar holds '+meter*2+' at most (half a beat each). Split it with |: ','Quá nhiều hợp âm trong một ô nhịp. Ô '+meter+' phách chứa tối đa '+meter*2+' hợp âm (mỗi hợp âm nửa phách). Hãy tách bằng dấu |: ')+bars[0].slice(0,80);
function bsStored(id){
 let record=null;
 try{record=localStorage.getItem(bsSongPrefix+id);const v=JSON.parse(record);if(v&&v.v===1&&v.beats&&typeof v.beats==='object')return {record,sig:flString(v.sig,60),beats:v.beats,bpm:Number.isFinite(v.bpm)?flNumber(v.bpm,30,240,null):null,base:v.base};}catch{}
 return {record,sig:'',beats:{},bpm:null};
}
function bsKeyOf(label){const c=parseSongChord(label);return c?{key:c.pc,mode:c.q.startsWith('m')&&!c.q.startsWith('maj')?'minor':'major'}:{key:0,mode:'major'};}
// Builds a source into transposed chords with their lengths. Reading never writes.
// Play Along and the piano Accompaniment share it; `use` is what the calling page has chosen.
// `store` names the record that keeps this source's chord lengths and tempo.
function bsRead(id,use){
 const store=use.store||id;let title='',meter=4,bpm=80,raw=[],unreadable=[],crowded=[],key=null,capo=0;
 if(id==='builder'){
  title=builder.title.trim()||bfT('Your progression','Vòng hợp âm của bạn');
  meter=builderMeter();bpm=builder.bpm;
  builder.items.forEach(x=>{const e=builderEntry(x),beats=builderLength(x);if(e.quality)raw.push({raw:e.raw,section:'',beats,known:true});else unreadable.push(e.raw)});
  key={key:builder.key,mode:flOwn(bfScaleModes,builder.mode)?builder.mode:'major'};
 }else if(id==='manual'){
  title=bfT('Your chords','Hợp âm của bạn');meter=use.meter||use.chartMeter;
  ({chords:raw,unreadable,crowded}=bsTypedChords(use.chart,meter));
  key=use.key>=0?{key:use.key,mode:use.minor?'minor':'major'}:raw.length?bsKeyOf(raw[0].raw):bsKeyOf('C');
 }else{
  const song=songAll().find(s=>'song:'+s.id===id);
  if(!song)return {id,title:'',chords:[],problem:bfT('That song is no longer in your songbook. Choose another one.','Bài này không còn trong sổ bài hát. Hãy chọn bài khác.'),meter:4,bpm:80,key:0,mode:'major'};
  title=song.title;meter=use.meter||song.beats;bpm=song.bpm;
  ({chords:raw,unreadable,crowded}=bsChartChords(song.chart,bsMeters.includes(meter)?meter:4,song.importKind!=='chorddata'));
  key=bsKeyOf(song.key);
  // Guitar pages ask for the shapes; bass and piano read what a capo makes them sound.
  if(!use.shapes)capo=loadSongCapo(song.id);
 }
 if(!bsMeters.includes(meter))meter=4;
 // A saved progression holds 32 chords at most but spells long ones out bar by bar. Past the limit, repeats
 // are joined back into one chord of the same total length, so no beat is lost.
 if(raw.length>bsMaxChords&&id.startsWith('song:progression-'))raw=raw.reduce((out,x)=>{const last=out.at(-1);if(last&&last.raw===x.raw&&last.section===x.section){last.beats+=x.beats;last.known=last.known&&x.known}else out.push({...x});return out},[]);
 const trimmed=raw.length>bsMaxChords;raw=raw.slice(0,bsMaxChords);
 const sig=bsHash(meter+'|'+raw.map(x=>x.raw+':'+x.beats).join(' ')),stored=bsStored(store),shift=(use.transpose||0)+capo;
 let start=0;
 const chords=raw.map((x,i)=>{
  const label=transposeSongChord(x.raw,shift),edit=stored.sig===sig&&flOwn(stored.beats,String(i))?stored.beats[i]:null,edited=bsBeatChoices.includes(edit);
  const beats=edited?edit:x.beats,entry={label,c:parseSongChord(label),section:x.section,beats,known:edited||x.known,edited,ticks:Math.round(beats*bsBeat),start};
  start+=entry.ticks;return entry;
 });
 const problem=crowded.length?bsCrowded(crowded,meter):unreadable.length?(chords.length||(id==='manual'&&String(use.chart).split(/[\s|\[\]]+/).some(x=>parseSongChord(x)))?bfT('Fix these chords first, so no timing is lost.','Hãy sửa các hợp âm này trước để không mất nhịp.'):bfT('There are no chords here yet.','Chưa có hợp âm nào.'))+'\n'+chordProblems(unreadable)
  :!chords.length?bfT('There are no chords here yet.','Chưa có hợp âm nào.'):'';
 return {id,store,title,capo,meter,sig,record:stored.record,saved:stored.bpm,trimmed,problem,chords:problem?[]:chords,base:bpm,bpm:flNumber(use.bpm??(stored.base===bpm?stored.bpm:null)??bpm,30,240,80),key:(key.key+shift+120)%12,mode:key.mode};
}
const bsData=()=>bsRead(bsS.id||bsPrefs.source,{transpose:bsS.transpose,meter:bsS.meter,bpm:bsS.bpm,chart:bsPrefs.chart,chartMeter:bsPrefs.meter,key:bsPrefs.key,minor:bsPrefs.minor});

// ---------- Newer saves ----------
// A play page shows chords and saved timing as they were when it was built. These tell whether either has changed since.
const bsVersion=d=>JSON.stringify([d.id,d.sig,d.record,d.base,d.key,d.mode,!!d.problem,d.capo||0]);
function bsSyncSource(id,prefs){if(id==='builder')builderStore.sync();else if(id==='manual')prefs.sync();else songbookSync();}

// ---------- Groove and fill planning ----------
const bsTone=(c,labels)=>{const i=c.labels.findIndex(l=>labels.includes(l));return i<0?null:c.pcs[i];};
// The fret for a pitch class at or just above the chord's lowest note, close to it on the neck.
function bsSpot(anchor,pc){const midi=anchor.midi+bfMod(pc-anchor.pc);return bfPositions(pc).filter(p=>p.midi===midi).sort((a,b)=>bfMoveCost(anchor,a)-bfMoveCost(anchor,b))[0]||anchor;}
const bsGrooveFor=(groove,meter)=>groove==='shuffle'&&(meter===6||meter===8)?'root5':flOwn(bsGrooves,groove)?groove:'root5';
function bsSlots(groove){return groove==='root5'?[[0,12]]:groove==='rock'?[[0,6],[6,6]]:[[0,8],[8,4]];}
// `start` is the chord's place in the song. The rhythm follows the song's beats, so a chord that
// begins between beats joins the groove instead of shifting it. Its bass note always sounds first.
function bsGrooveNotes(c,start,ticks,groove,anchor){
 const fifth=bsTone(c,['5','♭5','♯5']),third=bsTone(c,['3','♭3','2','4']),seventh=bsTone(c,['7','♭7','𝄫7','6']);
 const other=fifth===null?c.pc:fifth===c.bass?c.pc:fifth,end=start+ticks,first=Math.floor(start/bsBeat),slots=[];
 const octave=()=>bfPositions(c.bass).filter(p=>p.midi===anchor.midi+12).sort((a,b)=>bfMoveCost(anchor,a)-bfMoveCost(anchor,b))[0]||anchor;
 const climb=[anchor,bsSpot(anchor,third??other),bsSpot(anchor,other),seventh===null?octave():bsSpot(anchor,seventh)];
 for(let beat=first;beat*bsBeat<end;beat++)for(const [offset,len] of bsSlots(groove)){
  const at=beat*bsBeat+offset;
  // Grid notes too close behind the chord change are left out, so the first note is not clipped to a blip.
  if(at<end&&at>=start+4)slots.push({at,len,beat:beat-first});
 }
 slots.unshift({at:start,len:12,beat:0});
 return slots.map((x,i)=>{
  const at=x.at-start,until=i+1<slots.length?slots[i+1].at:end,len=i?Math.min(x.len,until-x.at):until-x.at;
  const p=!i?anchor:groove==='shuffle'?climb[x.beat%4]:groove==='root5'?(x.beat%2?bsSpot(anchor,other):anchor):ticks>=24&&at>=ticks-bsBeat?bsSpot(anchor,other):anchor;
  return {at,len,s:p.s,f:p.f,midi:p.midi,pc:p.pc,fill:false};
 });
}
// The fill planner writes the notes; they take over the last beats and end next to the target.
function bsFillNotes(c,next,beats,groove,anchor,target,opts){
 const slots=bsSlots(groove),count=beats*slots.length;
 const seq=bfPlan(c,next,anchor,target,{beats:count+1,division:1,style:opts.fillStyle,variation:0,late:false,key:opts.key,mode:opts.mode,position:opts.position});
 return seq.slice(1,count+1).map((p,i)=>({at:Math.floor(i/slots.length)*bsBeat+slots[i%slots.length][0],len:slots[i%slots.length][1],s:p.s,f:p.f,midi:p.midi,pc:p.pc,fill:true,passing:p.role==='passing',approach:i===count-1}));
}
// Every note of the selected section, in ticks from its first beat.
function bsPlan(data,opts){
 const list=data.chords,from=Math.max(0,Math.min(opts.from||0,list.length-1)),to=Math.max(from,Math.min(opts.to??list.length-1,list.length-1));
 const groove=bsGrooveFor(opts.groove,data.meter),events=[],segments=[];
 if(!list.length)return {events,segments,total:0,groove,from:0,to:0,offset:0,meter:data.meter};
 // The section is counted from the beat it starts in and loops after a whole beat.
 const offset=Math.floor(list[from].start/bsBeat)*bsBeat;
 for(let i=from;i<=to;i++){
  const {c,ticks}=list[i],start=list[i].start-offset,after=i<to?i+1:opts.loop?from:i+1<list.length?i+1:null,next=after===null?null:list[after].c;
  const anchor=bfAnchor(c.bass,opts.position),target=next?bfAnchor(next.bass,opts.position):null;
  let notes=bsGrooveNotes(c,list[i].start,ticks,groove,anchor),fillFrom=null;
  // Fills only lead into a different chord, and always leave at least the first beat to the groove.
  // They are whole beats, so the chord has to end on one.
  const beats=Math.min(opts.fillBeats,Math.floor((ticks-bsBeat)/bsBeat));
  if(opts.fill&&next&&next.label!==c.label&&beats>=1&&(list[i].start+ticks)%bsBeat===0){
   fillFrom=ticks-beats*bsBeat;
   notes=notes.filter(n=>n.at<fillFrom).map(n=>({...n,len:Math.min(n.len,fillFrom-n.at)}));
   notes.push(...bsFillNotes(c,next,beats,groove,anchor,target,{...opts,key:data.key,mode:data.mode}).map(n=>({...n,at:n.at+fillFrom})));
  }
  const first=events.length;
  for(const n of notes)events.push({...n,at:start+n.at,chord:i,name:bfName(c,n.pc),role:n.pc===c.bass?'root':c.pcs.includes(n.pc)?'chord':n.passing?'passing':'scale'});
  segments.push({chord:i,start,ticks,next:after,target,first,count:notes.length,fillFrom});
 }
 return {events,segments,total:Math.ceil((segments.at(-1).start+segments.at(-1).ticks)/bsBeat)*bsBeat,groove,from,to,offset,meter:data.meter};
}
const bsOptions=()=>({...bsPrefs,from:bsS.from,to:bsS.to??undefined});
let bsSong=null,bsLine=null;
function bsBuild(){bsSong=bsData();bsLine=bsPlan(bsSong,bsOptions());return bsLine;}

// ---------- Audio-clock transport, shared with the piano Accompaniment ----------
// Notes are scheduled a little ahead on the audio clock, with every time worked out from one origin,
// so late timers never add up to drift. A run holds one playback: its queue, origin and position.
// Time starts on a beat. Notes before `first` belong to the chord before and are left out once.
function bsNewRun(line,queue,{bpm,position,countIn,now}){
 const spt=60/bpm/bsBeat,first=position<line.total?position:0,at=Math.floor(first/bsBeat)*bsBeat,lead=countIn?line.meter*bsBeat:0,begin=now+.08,clicks=[];
 // The count-in is one bar leading up to the same place in the song's bar.
 for(let t=0;t<lead;t+=bsBeat)clicks.push([(line.offset+at-lead+t)%lead===0,begin+t*spt]);
 const index=queue.findIndex(q=>q.at>=at);
 return {queue,total:line.total,spt,first,at,origin:begin+(lead-at)*spt,index:index<0?0:index,pass:0,countIn:clicks};
}
function bsDue(run,now,loop,emit){
 for(let guard=0;guard<500;guard++){
  if(run.index>=run.queue.length){if(!loop)break;run.index=0;run.pass++;}
  const q=run.queue[run.index],when=run.origin+(run.pass*run.total+q.at)*run.spt;
  if(when>now+bsAhead)break;
  run.index++;
  // A note whose time has already passed is skipped rather than played late.
  if(when<now-.05)continue;
  if(q.click===undefined&&run.pass===0&&q.at<run.first)continue;
  emit(q,when);
 }
}
const bsRunEnded=(run,now)=>now>=run.origin+run.total*run.spt;
// The position in the section, in ticks; negative while counting in.
function bsRunTick(run,now,loop){
 const t=(now-run.origin)/run.spt;
 if(t<run.at)return t-run.at;
 return loop?t%run.total:Math.min(t,run.total-.001);
}
// Resume from the start of the beat that was interrupted; before the chosen chord has sounded, keep that chord.
const bsResumeAt=(run,now,loop)=>(now-run.origin)/run.spt<run.first?run.first:Math.floor(Math.max(0,bsRunTick(run,now,loop))/bsBeat)*bsBeat;

// ---------- Playback ----------
// One timer and one animation frame exist at most.
let bsState='stopped',bsTimer=null,bsFrame=null,bsRun=null,bsAt=0,bsClicks=new Set(),bsShown=-1,bsLit=-1;
const bsBpm=()=>Math.max(20,bsSong.bpm*(bsPrefs.slow?.65:1));
const bsClick=(accent,when)=>{const stop=clickSound(accent,when);if(stop)bsClicks.add({stop,when});};
function bsSilence(){
 if(bsTimer!==null){clearTimeout(bsTimer);bsTimer=null}
 if(bsFrame!==null){if(typeof cancelAnimationFrame==='function')cancelAnimationFrame(bsFrame);bsFrame=null}
 bsClicks.forEach(c=>c.stop());bsClicks.clear();bfStop(false);
}
// One pass of the section: notes and, on every beat, a metronome click accented on bar downbeats.
function bsQueueFor(line,click){
 const out=line.events.map((e,n)=>({at:e.at,n}));
 if(click)for(let at=0;at<line.total;at+=bsBeat)out.push({at,click:(at+line.offset)%(line.meter*bsBeat)===0});
 return out.sort((a,b)=>a.at-b.at);
}
function bsStart(position=0){
 if(!bsLine?.total)return;
 bsSilence();stopSequence();pianoStop(false);
 const a=audio();bsState='playing';
 bsRun=bsNewRun(bsLine,bsQueueFor(bsLine,bsPrefs.click),{bpm:bsBpm(),position,countIn:bsPrefs.countIn,now:a.currentTime});
 bsAt=bsRun.at;bsLit=-1;
 bsRun.countIn.forEach(([accent,when])=>bsClick(accent,when));
 bsPump();bsDraw();bsButtons();
}
function bsPump(){
 if(bsState!=='playing')return;
 const now=audio().currentTime;
 bsDue(bsRun,now,bsPrefs.loop,(q,when)=>{
  if(q.click!==undefined)bsClick(q.click,when);
  else{const e=bsLine.events[q.n];bfSound(e.midi,e.len*bsRun.spt*.85,when);}
 });
 bsClicks.forEach(c=>{if(c.when<now-.2)bsClicks.delete(c)});
 if(!bsPrefs.loop&&bsRunEnded(bsRun,now)){bsStop();return;}
 bsTimer=setTimeout(bsPump,bsStep);
}
const bsTick=()=>bsState==='playing'?bsRunTick(bsRun,audio().currentTime,bsPrefs.loop):bsAt;
function bsDraw(){
 if(bsState!=='playing'||page!=='bassplay')return;
 const tick=bsTick(),status=$('#bsStatus');
 if(tick<0){const beat=Math.floor((bsLine.offset+bsAt+tick)/bsBeat),meter=bsSong.meter;if(status)status.textContent=bfT('Count-in: ','Đếm vào: ')+((beat%meter+meter)%meter+1);bsShow(bsSegmentAt(bsRun.first));}
 else{
  let n=-1;for(let i=0;i<bsLine.events.length&&bsLine.events[i].at<=tick;i++)n=i;
  bsShow(bsSegmentAt(tick));
  if(n!==bsLit){bsLit=n;bsLight(n);const e=bsLine.events[n];if(status&&e)status.textContent=e.name+' · '+bsPlace(e.s,e.f);}
 }
 if(typeof requestAnimationFrame==='function')bsFrame=requestAnimationFrame(bsDraw);
}
function bsSegmentAt(tick){let n=0;bsLine.segments.forEach((s,i)=>{if(s.start<=tick)n=i});return n;}
function bsPause(){
 if(bsState!=='playing')return;
 bsAt=bsResumeAt(bsRun,audio().currentTime,bsPrefs.loop);
 bsState='paused';bsSilence();bsLit=-1;bsLight(-1);bsButtons();
 const status=$('#bsStatus');if(status)status.textContent=bfT('Paused.','Đã tạm dừng.');
}
function bsStop(){
 bsSilence();bsState='stopped';bsAt=0;bsLit=-1;
 if(page!=='bassplay'||!bsLine)return;
 bsLight(-1);bsButtons();bsShow(0);const status=$('#bsStatus');if(status)status.textContent=bfT('Ready.','Sẵn sàng.');
}
function bsToggle(){
 if(bsState==='playing'){bsPause();return;}
 bsStart(bsState==='paused'?bsAt:bsLine.segments[Math.max(0,bsS.sel-bsLine.from)]?.start||0);
 $('.bs-strip')?.scrollIntoView?.({block:'start'});
}
// Hidden tabs slow timers down, which would leave gaps, so playback pauses instead.
document.addEventListener?.('visibilitychange',()=>{if(document.hidden&&bsState==='playing')bsPause()});

// Called when the page is left: the song's saved key may change elsewhere, so it is read again next time.
function bsLeave(){const sel=bsS.sel;bsStop();bsS.sel=sel;bsS.fresh=true;}

// Redraws the page when its chords or saved timing have changed, keeping chords still being typed.
function bsRefresh(shown=bsSong){
 if(page!=='bassplay'||!shown)return false;
 const fresh=bsData();if(bsVersion(fresh)===bsVersion(shown))return false;
 const field=$('#bs-chart'),typed=field&&field.value.trim()!==bsPrefs.chart?field.value:null;
 // Stopping moves the selection to the start of the range, so it is put back while the chords are the same.
 const sel=bsS.sel;bsStop();bsS.sel=sel;
 if(fresh.sig!==shown.sig){bsS.from=0;bsS.to=null;bsS.sel=0;}
 if(fresh.saved!==shown.saved)bsS.bpm=null;
 bsBuild();bsRender();if(typed!==null&&$('#bs-chart'))$('#bs-chart').value=typed;
 return true;
}
// Checked before anything is saved for a source: an edit made to an older view is refused and the latest one shown.
function bsOutdated(){
 const shown=bsSong;bsSyncSource(shown.id,bsStore);
 if(!bsRefresh(shown))return false;
 bsStale();return true;
}

// ---------- Links with other tools ----------
function bsOpen(id,handover={}){
 bsStop();bsS={id,transpose:handover.transpose||0,bpm:handover.bpm??null,meter:handover.meter??null,from:0,to:null,sel:handover.sel||0};
 bsStore.sync();bsPrefs.source=id;bsSavePrefs();bsLine=null;
}
function bsFromSong(){
 const s=songCurrent();if(!s)return;
 bsOpen('song:'+s.id,{transpose:songTranspose,bpm:songBpm!==s.bpm?songBpm:null,meter:songBeat!==s.beats?songBeat:null,sel:songActive});go('bassplay');
}
function bsFromBuilder(){
 if(!builder.items.length){toast(bfT('Add a chord to your progression first.','Hãy thêm hợp âm vào vòng trước.'));return;}
 bsOpen('builder');go('bassplay');
}

// ---------- Controls ----------
function bsChange(change,focus){
 const resume=bsState!=='stopped';if(bsState==='playing')bsPause();
 change();bsSavePrefs();bsBuild();
 if(resume)bsAt=Math.min(bsAt,Math.max(0,bsLine.total-bsBeat));
 bsRender(focus);
}
function bsSet(key,value){
 // Tempo changes no notes, so nothing is redrawn and keyboard focus can move on from the field.
 if(key==='bpm'){
  if(bsOutdated())return;
  if(bsState==='playing')bsPause();
  const bpm=flNumber(value,30,240,bsSong.bpm);bsS.bpm=bpm;bsSaveSource(bsSong.id,{bpm});bsSong.bpm=bpm;
  const input=$('#bs-bpm');if(input)input.value=bpm;return;
 }
 bsChange(()=>{
  if(key==='groove'&&flOwn(bsGrooves,value))bsPrefs.groove=value;
  else if(key==='fillStyle'&&flOwn(bsFillStyles,value))bsPrefs.fillStyle=value;
  else if(key==='fillBeats'||key==='position')bsPrefs=bsCleanPrefs({...bsPrefs,[key]:Number(value)});
  else if(['fill','click','countIn','loop','slow'].includes(key))bsPrefs[key]=value===true;
  else if(key==='meter'&&bsMeters.includes(Number(value))){bsPrefs.meter=Number(value);bsS.meter=null;bsAt=0;}
  else if(key==='key')bsPrefs.key=flNumber(value,-1,11,-1,true);
  else if(key==='minor')bsPrefs.minor=value===true||value==='true';
 },'#bs-'+key);
}
// Lengths and tempo set here are kept per source, in their own key.
function bsSaveSource(id,{beats,bpm,reset},song=bsSong){
 const stored=bsStored(id),same=stored.sig===song.sig;
 // A tempo change leaves saved lengths as they are, even ones for an earlier version of the chart.
 const value={v:1,sig:beats?song.sig:stored.sig,beats:beats?{...(same&&!reset?stored.beats:{}),...beats}:stored.beats,bpm:bpm??stored.bpm,base:bpm===undefined?stored.base:song.base};
 const record=JSON.stringify(value);
 try{localStorage.setItem(bsSongPrefix+id,record)}catch{toast(bfT('This setting could not be saved on this browser.','Không thể lưu cài đặt này trên trình duyệt.'));return;}
 // What this page shows now includes its own save.
 song.record=record;song.saved=value.bpm;
 // A saved tempo is now the newest one: both pages let go of what they held for this record and read it.
 if(bpm!==undefined){if((bsS.id||bsPrefs.source)===id)bsS.bpm=null;if(paStoreId(paS.id||paPrefs.source)===id)paS.bpm=null;if(gaStoreId(gaS.id||gaPrefs.source)===id)gaS.bpm=null;}
}
function bsSetBeats(i,value){
 const beats=Number(value);if(!Number.isInteger(i)||!bsSong?.chords[i]||!bsBeatChoices.includes(beats)||bsOutdated())return;
 bsChange(()=>{bsSaveSource(bsSong.id,{beats:{[i]:beats}});bsAt=0;},'#bs-beats-'+i);
}
function bsResetBeats(){if(!bsOutdated())bsChange(()=>{bsSaveSource(bsSong.id,{reset:true,beats:{}});bsAt=0;},'#bs-reset');}
function bsTranspose(delta){
 if(bsOutdated())return;
 bsChange(()=>{
  bsS.transpose=Math.max(-11,Math.min(11,bsS.transpose+delta));
  const song=songAll().find(s=>'song:'+s.id===bsSong.id);
  if(song){songTranspose=bsS.transpose;saveSongTranspose(song);}
 },'#bs-transpose-'+(delta<0?'down':'up'));
}
function bsSource(value){
 if(!bsOwnSource(value))return;
 const song=songAll().find(s=>'song:'+s.id===value);
 bsOpen(value,{transpose:song?loadSongTranspose(song):0});bsBuild();bsRender('#bs-source');
}
function bsTyped(){
 const text=flString($('#bs-chart')?.value,4000).trim();
 const check=bsTypedChords(text,bsPrefs.meter);
 if(!check.chords.length||check.unreadable.length||check.crowded.length){const node=$('#bsChartError');if(node)node.textContent=bsTypedProblem(check,bsPrefs.meter,bfT);return;}
 if(bsStore.sync()){const field=$('#bs-chart');if(field)field.value=text;bsStale();return;}
 bsStop();bsPrefs.chart=text;bsS.from=0;bsS.to=null;bsS.sel=0;bsSavePrefs();bsBuild();bsRender('#bs-chart');
}
function bsRange(which,value){
 const i=Number(value);if(!Number.isInteger(i))return;
 bsStop();
 if(which==='section'){
  const all=bsSong.chords,first=all[i]?.section;bsS.from=i<0?0:i;let end=i;while(i>=0&&end+1<all.length&&all[end+1].section===first)end++;bsS.to=i<0?null:end;
 }else if(which==='from'){bsS.from=i;if(bsS.to!==null&&bsS.to<i)bsS.to=i;}
 else{bsS.to=i;if(bsS.from>i)bsS.from=i;}
 bsS.sel=bsS.from;bsBuild();bsRender('#bs-'+which);
}
function bsJump(i){
 if(!Number.isInteger(i)||!bsSong?.chords[i])return;
 const playing=bsState==='playing';bsSilence();bsState='stopped';
 if(i<bsLine.from||i>bsLine.to){bsS.from=0;bsS.to=null;bsBuild();}
 bsS.sel=i;const start=bsLine.segments[i-bsLine.from].start;
 if(playing)bsStart(start);else{bsAt=0;bsShow(i-bsLine.from);bsButtons();}
}
// Every tap on the fretboard or a beat box comes here: the play-along pauses first, so nothing
// already scheduled is cut off while its timer keeps running. `n` is the note's number, or -1.
function bsHear(s,f,n=-1){
 if(!Number.isInteger(s)||s<0||s>3||!Number.isInteger(f)||f<0||f>20)return;
 bsPause();bfStop(false);bfSound(tuning.bass[s]+f,.6);bsLight(n);
 if(n<0)document.querySelector('[data-bs-cell="'+s+'-'+f+'"]')?.classList.add('playing');
}
const bsTap=(s,f,n)=>'bsHear('+s+','+f+','+n+')';

// ---------- View ----------
const bsEsc=s=>escapeHTML(s);
const bsPlace=(s,f)=>bfT(names.bass[s]+' string, fret '+f,'dây '+names.bass[s]+', ngăn '+f);
const bsRoleName=e=>e.approach?bfT('Approach note','Nốt dẫn'):e.role==='root'?bfT('Bass note','Nốt bass'):e.role==='chord'?bfT('Chord tone','Nốt hợp âm'):e.role==='passing'?bfT('Passing note','Nốt lướt'):bfT('Scale note','Nốt âm giai');
const bsClass=e=>e.role==='root'?'root':e.role==='chord'?'chord':e.role==='passing'?'passing':'scale';
// Numbered fretboard for one chord: each fret shows the order in which it is first played.
function bsNeck(segment){
 const notes=bsLine.events.slice(segment.first,segment.first+segment.count),target=segment.target,frets=notes.map(n=>n.f).concat(target?[target.f]:[]);
 const low=Math.max(0,Math.min(...frets)-1),high=Math.min(20,Math.max(low+4,Math.max(...frets))),cols=Array.from({length:high-low+1},(_,i)=>low+i),order=new Map();
 notes.forEach(n=>{const k=n.s+'-'+n.f;if(!order.has(k))order.set(k,order.size+1)});
 let h='<div class="bf-fret-head">'+bfT('Fret','Ngăn')+'</div>'+cols.map(f=>'<div class="bf-fret-head">'+f+'</div>').join('');
 for(let s=3;s>=0;s--){
  h+='<div class="bf-string">'+names.bass[s]+'</div>';
  for(const f of cols){
   const k=s+'-'+f,n=notes.findIndex(x=>x.s===s&&x.f===f),e=notes[n],isTarget=target&&target.s===s&&target.f===f,pc=bfMod(tuning.bass[s]+f);
   const next=isTarget?bsSong.chords[segment.next].c:null,name=e?e.name:next?next.bassName:'';
   const label=bsPlace(s,f)+(name?', '+name:', '+songNames[pc])+(e?', '+bfT('note ','nốt ')+order.get(k):'')+(isTarget?', '+bfT('next target','nốt đích kế tiếp'):'');
   h+='<button type="button" class="bf-fret '+(e?'on '+bsClass(e):'')+(isTarget?' bs-target':'')+'" data-bs-cell="'+k+'" aria-label="'+bsEsc(label)+'" onclick="'+bsTap(s,f,e?segment.first+n:-1)+'">'+
    (e?'<span class="bf-dot"><strong>'+bsEsc(e.name)+'</strong><small>'+order.get(k)+(isTarget?' →':'')+'</small></span>':isTarget?'<span class="bs-ring"><strong>'+bsEsc(name)+'</strong><small>→</small></span>':'')+'</button>';
  }
 }
 return '<div class="bf-neck-scroll bs-neck" tabindex="0" aria-label="'+bfT('Numbered bass fretboard','Cần bass đánh số')+'"><div class="bf-neck" style="--bf-frets:'+cols.length+'">'+h+'</div></div>';
}
function bsBeats(segment){
 const notes=bsLine.events.slice(segment.first,segment.first+segment.count),entry=bsSong.chords[segment.chord],cells=[],end=entry.start+segment.ticks;
 for(let beat=Math.floor(entry.start/bsBeat)*bsBeat;beat<end;beat+=bsBeat){
  const at=beat-entry.start,count=(beat/bsBeat%bsSong.meter+1)+(at<0?' &amp;':''),spoken=(beat/bsBeat%bsSong.meter+1)+(at<0?bfT(' and',' và'):'');
  const inside=notes.map((n,i)=>[n,segment.first+i]).filter(([n])=>n.at-segment.start>=at&&n.at-segment.start<at+bsBeat);
  const fill=segment.fillFrom!==null&&at>=segment.fillFrom;
  cells.push('<div class="bs-beat'+(fill?' bs-fill':'')+'"><span class="bs-count">'+count+(fill?' · fill':'')+'</span>'+inside.map(([n,i])=>'<button type="button" class="bs-note '+bsClass(n)+(bsLine.groove==='shuffle'?(n.len>=8?' bs-long':' bs-short'):'')+'" data-bs-ev="'+i+'" onclick="'+bsTap(n.s,n.f,i)+'" aria-label="'+bsEsc(bfT('Beat ','Phách ')+spoken+', '+n.name+', '+bsPlace(n.s,n.f)+', '+bsRoleName(n))+'"><strong>'+bsEsc(n.name)+'</strong><small>'+bfSpot(n.s,n.f)+'</small></button>').join('')+'</div>');
 }
 return '<div class="bs-beats">'+cells.join('')+'</div>';
}
function bsWhy(segment){
 const notes=bsLine.events.slice(segment.first,segment.first+segment.count),c=bsSong.chords[segment.chord].c,seen=new Map();
 notes.forEach(n=>{const k=n.name+'|'+bsRoleName(n);if(!seen.has(k))seen.set(k,n)});
 const text=n=>n.approach?bfT('sits close to the next bass note and pulls your ear into it.','nằm sát nốt bass kế tiếp và dẫn tai vào nốt đó.')
  :n.role==='root'?(c.bass===c.pc?bfT('is the root, the note the chord is named after.','là nốt gốc, nốt đặt tên cho hợp âm.'):bfT('is the slash bass: the chart asks for it as the lowest note.','là nốt bass sau dấu gạch: bảng hợp âm yêu cầu nốt này thấp nhất.'))
  :n.role==='chord'?bfT('belongs to the chord, so it sounds settled.','thuộc hợp âm nên nghe ổn định.')
  :n.role==='passing'?bfT('is outside the chord and scale for a moment; keep it short.','tạm nằm ngoài hợp âm và âm giai; chơi ngắn.')
  :bfT('comes from the key’s scale and links chord notes.','lấy từ âm giai của tông, nối các nốt hợp âm.');
 const next=segment.next===null?null:bsSong.chords[segment.next].c;
 return '<ul>'+[...seen.values()].map(n=>'<li><b>'+bsEsc(n.name)+'</b> ('+bsRoleName(n)+') '+text(n)+'</li>').join('')+(next?'<li><b>'+bsEsc(next.bassName)+'</b> ('+bfT('Target','Đích')+') '+bfT('is the next chord’s bass note. Play it on that chord’s first beat.','là nốt bass của hợp âm kế tiếp. Đánh đúng phách đầu của hợp âm đó.')+'</li>':'')+'</ul><p class="small">'+bfT(...bsGrooves[bsLine.groove].desc)+'</p>';
}
function bsStage(n){
 const segment=bsLine.segments[n],entry=bsSong.chords[segment.chord],next=segment.next===null?null:bsSong.chords[segment.next],notes=bsLine.events.slice(segment.first,segment.first+segment.count);
 return '<div class="bs-now"><div><span class="small">'+bfT('Now','Đang chơi')+'</span><strong>'+bsEsc(entry.label)+'</strong><small>'+entry.beats+' '+bfT('beats','phách')+(entry.known?'':' · '+bfT('estimated','ước lượng'))+'</small></div><div><span class="small">'+bfT('Next','Kế tiếp')+'</span><strong>'+(next?bsEsc(next.label):'—')+'</strong><small>'+(next?bfT('Land on ','Đáp vào ')+bsEsc(next.c.bassName):bfT('End','Hết'))+'</small></div></div>'+
 '<div class="bs-play-area">'+bsNeck(segment)+bsBeats(segment)+'</div>'+
 '<p class="small bs-hint">'+bfT('Numbers on the neck show the playing order. “A · fret 5” means the A string at fret 5.','Số trên cần đàn là thứ tự đánh. “A · ngăn 5” là dây A, ngăn 5.')+(bsLine.groove==='shuffle'?' '+bfT('Wide box = long, narrow box = short.','Ô rộng = dài, ô hẹp = ngắn.'):'')+'</p>'+
 fold('bs-tab',bfT('TAB for this chord','TAB của hợp âm này'),'<div class="tabwrap"><pre>'+makeTab(notes.map(e=>[e.s,e.f]),'bass')+'</pre></div><p class="small">'+bfT('Read left to right. The top line is the G string.','Đọc từ trái sang phải. Dòng trên cùng là dây G.')+'</p>')+
 fold('bs-why',bfT('Why these notes?','Vì sao là các nốt này?'),bsWhy(segment));
}
function bsShow(n){
 if(page!=='bassplay'||!bsLine?.segments[n])return;
 const chord=bsLine.segments[n].chord;bsS.sel=chord;
 const stage=$('#bsStage');if(!stage||(n===bsShown&&stage.dataset?.n===String(n)))return;
 bsShown=n;stage.innerHTML=bsStage(n);if(stage.dataset)stage.dataset.n=String(n);
 document.querySelectorAll('[data-bs-chord]').forEach(el=>{const on=Number(el.dataset.bsChord)===chord;el.classList.toggle('active',on);if(on){el.setAttribute('aria-current','true');const strip=el.parentElement;if(strip)strip.scrollLeft=Math.max(0,el.offsetLeft-strip.offsetLeft-strip.clientWidth*.3);}else el.removeAttribute('aria-current');});
}
function bsLight(n){
 document.querySelectorAll('.bs-content .playing').forEach(el=>el.classList.remove('playing'));
 const e=bsLine?.events[n];if(!e)return;
 document.querySelector('[data-bs-ev="'+n+'"]')?.classList.add('playing');
 const cell=document.querySelector('[data-bs-cell="'+e.s+'-'+e.f+'"]'),neck=$('.bs-neck');
 if(!cell)return;cell.classList.add('playing');
 // Scroll only the neck, and only when the note is outside it.
 if(neck&&(cell.offsetLeft<neck.scrollLeft+34||cell.offsetLeft+cell.offsetWidth>neck.scrollLeft+neck.clientWidth))neck.scrollLeft=Math.max(0,cell.offsetLeft-neck.clientWidth/2);
}
function bsButtons(){
 const play=$('#bs-play'),stop=$('#bs-stop');
 if(play)play.textContent=bsState==='playing'?bfT('Pause','Tạm dừng'):bsState==='paused'?bfT('Resume','Tiếp tục'):bfT('Play','Phát');
 if(stop)stop.disabled=bsState==='stopped';
}
function bsRender(focus){
 if(page!=='bassplay')return;
 const view=$('#view');if(!view)return;
 const y=window.scrollY;view.innerHTML=bsPage();window.scrollTo(0,y);bsButtons();
 if(focus)$(focus)?.focus({preventScroll:true});
}
const bsSelect=(id,label,change,options)=>'<div class="field"><label for="bs-'+id+'">'+label+'</label><select id="bs-'+id+'" onchange="'+change+'">'+options+'</select></div>';
const bsCheck=(key,label)=>'<label class="check"><input type="checkbox" id="bs-'+key+'" '+(bsPrefs[key]?'checked':'')+' onchange="bsSet(\''+key+'\',this.checked)"> '+label+'</label>';
function bsPage(){
 if(bsState==='stopped'||!bsLine){
  if(!bsS.id){bsS.id=bsPrefs.source;bsS.fresh=true;}
  if(bsS.fresh){const song=songAll().find(s=>'song:'+s.id===bsS.id);if(song)bsS.transpose=loadSongTranspose(song);bsS.fresh=false;}
  bsBuild();
 }
 const t=bfT,data=bsSong,chords=data.chords,id=data.id;bsShown=-1;
 const sources=[...songAll().map(s=>['song:'+s.id,s.title]),['builder',t('My progression (Progressions)','Vòng của tôi (Vòng hợp âm)')],['manual',t('Type my own chords','Tự nhập hợp âm')]];
 const head=heading('',t('Play Along','Chơi theo bài'),t('Pick a song, press Play and follow the numbered frets.','Chọn bài, bấm Phát và đánh theo số trên cần đàn.'));
 const picker=bsSelect('source',t('Song or chords','Bài hát hoặc hợp âm'),'bsSource(this.value)',opts(sources,id));
 const editor=id==='manual'?'<div class="field"><label for="bs-chart">'+t('Chords, with | between bars','Hợp âm, dùng | giữa các ô nhịp')+'</label><textarea id="bs-chart" rows="2" maxlength="4000" spellcheck="false">'+bsEsc(bsPrefs.chart)+'</textarea></div><div class="bs-row">'+button(t('Use these chords','Dùng các hợp âm này'),'bsTyped()','secondary')+'</div><p id="bsChartError" class="bf-error" role="alert"></p>':'';
 const typed=editor&&!data.problem?fold('bs-typed',t('Edit my chords','Sửa hợp âm của tôi'),editor):editor;
 if(data.problem)return '<div class="bs-content">'+head+'<section class="card">'+picker+typed+'<p class="bfg-warning" role="status">'+bsEsc(data.problem)+'</p></section></div>';
 const line=bsLine,segment=Math.max(0,Math.min(line.segments.length-1,bsState==='stopped'?bsS.sel-line.from:bsSegmentAt(bsAt)));
 const estimated=chords.filter(x=>!x.known).length;
 let section=null;
 const sectioned=new Set(chords.map(x=>x.section)).size>1;
 const strip=chords.map((x,i)=>{const head=sectioned&&x.section!==section?'<span class="bs-section">'+bsEsc(x.section)+'</span>':'';section=x.section;return head+'<button type="button" class="bs-chip'+(i===line.segments[segment].chord?' active':'')+(i<line.from||i>line.to?' bs-outside':'')+'" data-bs-chord="'+i+'" onclick="bsJump('+i+')"><strong>'+bsEsc(x.label)+'</strong><small>'+x.beats+(x.known?'':'?')+'</small></button>';}).join('');
 const grooveOptions=Object.entries(bsGrooves).map(([k,g])=>'<option value="'+k+'"'+(line.groove===k?' selected':'')+(bsGrooveFor(k,data.meter)!==k?' disabled':'')+'>'+t(...g.name)+'</option>').join('');
 const controls='<div class="bs-fields">'+bsSelect('groove',t('Groove (rhythm)','Groove (tiết tấu)'),"bsSet('groove',this.value)",grooveOptions)+'<div class="field"><label for="bs-bpm">BPM</label><input id="bs-bpm" type="number" min="30" max="240" value="'+data.bpm+'" onchange="bsSet(\'bpm\',this.value)"></div></div>'+
  '<div class="bs-row">'+bsCheck('fill',t('Fills','Fill'))+bsCheck('loop',t('Loop','Lặp'))+bsCheck('slow',t('Slow','Chậm'))+'</div>';
 // Play and Stop stay at the bottom of the screen while the neck is in view.
 const transport='<div class="bs-bar"><button type="button" id="bs-play" class="btn" onclick="bsToggle()">'+t('Play','Phát')+'</button><button type="button" id="bs-stop" class="btn secondary" onclick="bsStop()" disabled>'+t('Stop','Dừng')+'</button><p id="bsStatus" class="small" role="status">'+(bsState==='paused'?t('Paused.','Đã tạm dừng.'):t('Ready.','Sẵn sàng.'))+'</p></div>';
 const notes=[];
 if(estimated)notes.push(t(estimated+' of '+chords.length+' chord lengths are estimated (marked ?). A chord chart does not give exact timing.','Độ dài '+estimated+'/'+chords.length+' hợp âm là ước lượng (đánh dấu ?). Bảng hợp âm không cho biết nhịp chính xác.'));
 if(bsPrefs.groove!==line.groove)notes.push(t('Shuffle is not offered in this '+data.meter+'-beat meter, so Root–5 is used.','Shuffle không dùng cho nhịp '+data.meter+' phách này nên chuyển sang Gốc–5.'));
 if(data.meter>4)notes.push(t(data.meter+'-beat bars are counted as even beats with one accent. Compound feels such as 6/8 are not modelled.','Ô '+data.meter+' phách được đếm đều, một nhấn đầu ô. Chưa mô phỏng nhịp kép như 6/8.'));
 if(data.trimmed)notes.push(t('Only the first '+bsMaxChords+' chords are used.','Chỉ dùng '+bsMaxChords+' hợp âm đầu.'));
 const sectionStarts=chords.map((x,i)=>[i,x.section]).filter(([i,name])=>name&&(!i||chords[i-1].section!==name));
 const chordOptions=chords.map((x,i)=>[i,(i+1)+'. '+x.label]);
 const timing=chords.map((x,i)=>'<div class="bs-length">'+bsSelect('beats-'+i,(i+1)+'. '+bsEsc(x.label)+(x.known?'':' ?'),'bsSetBeats('+i+',this.value)',opts([...new Set([...bsBeatChoices,x.beats])].sort((a,b)=>a-b).map(v=>[v,v+' '+t('beats','phách')]),x.beats))+'</div>').join('');
 const settings=fold('bs-settings',t('More settings','Tùy chỉnh thêm'),
  '<div class="bs-row">'+bsCheck('countIn',t('One-bar count-in','Đếm vào một ô'))+bsCheck('click',t('Metronome','Máy đếm nhịp'))+'</div>'+
  '<div class="bs-fields">'+bsSelect('fillBeats',t('Fill length','Độ dài fill'),"bsSet('fillBeats',this.value)",opts([1,2,3,4].map(v=>[v,t('Last '+v+(v===1?' beat':' beats'),v+' phách cuối')]),bsPrefs.fillBeats))+
  bsSelect('fillStyle',t('Fill notes','Nốt fill'),"bsSet('fillStyle',this.value)",opts(Object.entries(bsFillStyles).map(([k,v])=>[k,t(...v)]),bsPrefs.fillStyle))+
  bsSelect('position',t('Preferred fret','Vùng ngăn ưu tiên'),"bsSet('position',this.value)",opts([0,3,5,7,9],bsPrefs.position))+
  (sectionStarts.length>1?bsSelect('section',t('Practise section','Luyện đoạn'),"bsRange('section',this.value)",opts([[-1,t('Whole song','Cả bài')],...sectionStarts],line.from===0&&line.to===chords.length-1?-1:line.from)):'')+
  bsSelect('from',t('From chord','Từ hợp âm'),"bsRange('from',this.value)",opts(chordOptions,line.from))+bsSelect('to',t('To chord','Đến hợp âm'),"bsRange('to',this.value)",opts(chordOptions,line.to))+
  (id==='manual'?bsSelect('meter',t('Beats per bar','Số phách mỗi ô'),"bsSet('meter',this.value)",opts(bsMeters,data.meter))+bsSelect('key',t('Key','Tông'),"bsSet('key',this.value)",opts([[-1,t('First chord','Hợp âm đầu')],...songNames.map((n,i)=>[i,n])],bsPrefs.key))+bsSelect('minor',t('Scale','Âm giai'),"bsSet('minor',this.value)",opts([['false',t('Major','Trưởng')],['true',t('Minor','Thứ')]],String(bsPrefs.minor))):'')+'</div>'+
  '<div class="bs-row"><span class="small">'+t('Transpose','Chuyển tông')+'</span><button type="button" id="bs-transpose-down" class="btn secondary" onclick="bsTranspose(-1)" aria-label="'+t('Transpose down','Giảm tông')+'">−</button><strong>'+(bsS.transpose>0?'+':'')+bsS.transpose+'</strong><button type="button" id="bs-transpose-up" class="btn secondary" onclick="bsTranspose(1)" aria-label="'+t('Transpose up','Tăng tông')+'">+</button></div>'+
  '<p class="small">'+t('A fill replaces the last beats before a different chord and always keeps the first beat. A chord that ends between beats gets no fill.','Fill thay các phách cuối trước khi đổi sang hợp âm khác và luôn giữ phách đầu. Hợp âm kết thúc giữa phách thì không có fill.')+'</p>');
 const lengths=fold('bs-timing',t('Beats per chord','Số phách mỗi hợp âm'),'<div class="bs-fields">'+timing+'</div><div class="bs-row"><button type="button" id="bs-reset" class="btn secondary" onclick="bsResetBeats()">'+t('Reset to the chart','Đặt lại theo bảng hợp âm')+'</button></div>');
 return '<div class="bs-content">'+head+'<section class="card bs-top">'+picker+typed+'<p class="small">'+bsEsc(data.title)+' · '+t('Key ','Tông ')+songNames[data.key]+(data.mode==='minor'?'m':'')+' · '+data.meter+' '+t('beats per bar','phách mỗi ô')+(data.capo?' · '+t('includes capo ','đã cộng capo ngăn ')+data.capo:'')+'</p>'+controls+'</section>'+
 (notes.length?'<div class="bs-notice" role="note">'+notes.map(n=>'<p class="small">'+n+'</p>').join('')+'</div>':'')+
 '<div class="bs-strip" role="group" aria-label="'+t('Chord progression','Vòng hợp âm')+'">'+strip+'</div>'+
 '<section class="card bs-stage" id="bsStage" data-n="'+segment+'">'+bsStage(segment)+'</section>'+transport+
 '<section class="card bs-more">'+settings+lengths+'</section></div>';
}
