'use strict';
// Piano Accompaniment: two-hand patterns under a song, a saved progression or typed chords.
// Chords, timing and the audio-clock transport come from Play Along (bsRead, bsNewRun, bsDue), voicings
// and keyboards from the Piano Companion (cp* helpers) and sound from pianoSound.
// Bilingual text lives here (cpT); vi.js skips .pa-content. Time uses 12 ticks per beat (bsBeat).
const paPrefsKey='fretlab-accompany-v1',paManualStore='accompany-manual';
const paBassLow=36,paRightLow=55;
const paPatterns={
 ballad:{name:['Basic Ballad','Ballad cơ bản'],pedal:'change',
  how:['Left hand holds the bass note. Right hand plays the chord, and again halfway through a bar of four beats or more.','Tay trái giữ nốt bass. Tay phải đánh hợp âm, và đánh lại ở giữa ô nhịp nếu ô có từ bốn phách.'],
  fits:['Slow songs and quiet verses, with the singer in front.','Bài chậm và đoạn verse nhẹ, để giọng hát nổi lên.'],
  why:['One long bass note says which chord it is. The repeated chord keeps the pulse without crowding the voice.','Một nốt bass dài cho biết hợp âm. Hợp âm lặp lại giữ nhịp mà không lấn giọng hát.'],
  rhythm:['Long notes, no rests.','Nốt dài, không nghỉ.']},
 rootfifth:{name:['Root–Fifth','Gốc – quãng 5'],pedal:'touch',
  how:['Left hand takes turns between the bass note and a higher chord tone (usually the 5th). Right hand answers on the beats between.','Tay trái luân phiên nốt bass và một nốt hợp âm cao hơn (thường là quãng 5). Tay phải đáp ở các phách xen giữa.'],
  fits:['Medium-tempo folk, country and sing-alongs that need a steady walk.','Nhạc folk, country và hát tập thể nhịp vừa, cần bước đi đều.'],
  why:['The 5th supports the root without changing the chord, so the bass can move while the harmony stays clear.','Quãng 5 đỡ nốt gốc mà không đổi hợp âm, nên bass chuyển động mà hòa âm vẫn rõ.'],
  rhythm:['“Boom–chick”: left and right hand take turns.','“Bùm–chát”: tay trái và tay phải thay phiên.']},
 octave:{name:['Octave Bass','Bass quãng tám'],pedal:'none',
  how:['Left hand swaps between the bass note and the same note an octave higher, one key at a time. Right hand holds the chord.','Tay trái đổi giữa nốt bass và chính nốt đó cao hơn một quãng tám, từng phím một. Tay phải giữ hợp âm.'],
  fits:['Choruses that need more drive without extra right-hand notes.','Đoạn điệp khúc cần đẩy hơn mà không thêm nốt tay phải.'],
  why:['An octave is the same note name higher up, so it adds movement and no new harmony.','Quãng tám là cùng tên nốt ở cao hơn, nên thêm chuyển động mà không thêm hòa âm mới.'],
  rhythm:['Long–short in the bass under a held chord.','Bass dài–ngắn dưới hợp âm giữ.']},
 arpeggio:{name:['Arpeggio 1–5–8','Rải 1–5–8'],pedal:'change',
  how:['Left hand rolls upward one key at a time: bass note (1), 5th (5), octave (8). Right hand holds the chord.','Tay trái rải đi lên từng phím: nốt bass (1), quãng 5 (5), quãng tám (8). Tay phải giữ hợp âm.'],
  fits:['Intros, gentle ballads and verses that should flow.','Đoạn dạo đầu, ballad nhẹ và verse cần trôi chảy.'],
  why:['1, 5 and 8 are widely spaced, so the low notes stay clear instead of muddy.','1, 5 và 8 cách xa nhau nên vùng trầm rõ, không đục.'],
  rhythm:['Three rising notes, then let the top one ring.','Ba nốt đi lên, rồi để nốt trên cùng ngân.']},
 broken:{name:['Broken Chord','Hợp âm rải (tay phải)'],pedal:'change',
  how:['Left hand holds the bass note. Right hand plays the chord one note at a time, up and back down.','Tay trái giữ nốt bass. Tay phải đánh hợp âm từng nốt, đi lên rồi đi xuống.'],
  fits:['Quiet, slow passages under a soft voice.','Đoạn chậm, yên tĩnh dưới giọng hát nhẹ.'],
  why:['The same chord notes arrive one by one, so the harmony is heard with very little volume.','Vẫn các nốt hợp âm nhưng vang lần lượt, nên nghe rõ hòa âm mà rất nhẹ.'],
  rhythm:['An even stream of single notes in the right hand.','Dòng nốt đơn đều đặn ở tay phải.']},
 pop:{name:['Pop Accompaniment','Đệm pop'],pedal:'none',
  how:['Short right-hand chords off the first beat, with silence between them. Left hand marks the bass twice a bar.','Hợp âm tay phải ngắn, lệch phách đầu, xen khoảng lặng. Tay trái nhấn bass hai lần mỗi ô nhịp.'],
  fits:['Upbeat pop where the gaps leave room for the words.','Nhạc pop sôi động, khoảng lặng chừa chỗ cho lời hát.'],
  why:['Rests are part of the rhythm: the chords push the beat while the singer fills the space.','Dấu lặng là một phần tiết tấu: hợp âm đẩy nhịp, giọng hát lấp chỗ trống.'],
  rhythm:['Short chords and rests, partly between the beats.','Hợp âm ngắn và dấu lặng, một phần rơi vào giữa phách.']}
};
const paPedalText={
 change:['Press the pedal just after you play the new chord, and lift as the next chord arrives, pressing again right after it.','Đạp pedal ngay sau khi đánh hợp âm mới, nhả khi hợp âm kế tiếp vang lên rồi đạp lại ngay sau đó.'],
 touch:['A light touch: press just after each bass note and lift as the right hand plays, so the rhythm stays crisp.','Đạp nhẹ: nhấn ngay sau mỗi nốt bass và nhả khi tay phải đánh, để tiết tấu vẫn gọn.'],
 none:['This pattern usually works best without pedal: the pedal would blur the short notes and rests.','Kiểu này thường hay nhất khi không dùng pedal: pedal sẽ làm nhòe nốt ngắn và khoảng lặng.']
};
const paDefaults={source:'song:city',chart:'| C | G | Am | F |',meter:4,pattern:'ballad',other:'pop',level:'easy',hand:'both',click:true,countIn:true,loop:true,slow:false,pedal:false};
function paCleanPrefs(v){
 const p={...paDefaults};if(!v||typeof v!=='object'||Array.isArray(v))return p;
 if(bsOwnSource(v.source))p.source=flString(v.source,200);
 p.chart=flString(v.chart,4000,p.chart);if(bsMeters.includes(v.meter))p.meter=v.meter;
 if(flOwn(paPatterns,v.pattern))p.pattern=v.pattern;if(flOwn(paPatterns,v.other))p.other=v.other;
 if(['easy','full'].includes(v.level))p.level=v.level;if(['both','lh','rh'].includes(v.hand))p.hand=v.hand;
 for(const k of ['click','countIn','loop','slow','pedal'])p[k]=flBool(v[k],p[k]);
 // Comparing a style with itself would sound identical.
 if(p.other===p.pattern)p.other=p.pattern==='pop'?'ballad':'pop';
 return p;
}
let paPrefs={...paDefaults};
try{paPrefs=paCleanPrefs(JSON.parse(localStorage.getItem(paPrefsKey)||'null'))}catch{}
// Another tab's saved choices are adopted; this tab keeps the source it has open and any chords still being typed.
const paStore=flTabStore(paPrefsKey,raw=>{
 let saved;try{saved=JSON.parse(raw)}catch{return false}
 const open=page==='accompany',field=open?$('#pa-chart'):null,typed=field&&field.value.trim()!==paPrefs.chart?field.value:null;
 if(open&&!paS.id)paS.id=paPrefs.source;
 paPrefs=paCleanPrefs(saved);
 if(open){paStop();paBuild();paRender();if(typed!==null&&$('#pa-chart'))$('#pa-chart').value=typed;}
 return true;
});
function paSavePrefs(){try{if(!paStore.write(JSON.stringify(paPrefs)))bsStale()}catch{}}
// Session state: what is open and what another page handed over. `fresh` re-reads a song's saved key.
let paS={id:'',transpose:0,bpm:null,meter:null,from:0,to:null,sel:0,side:'a',fresh:true};

// ---------- Voicing ----------
// The left hand's lowest note: the chord's bass (the slash note if written) between C2 and B2.
const paBass=c=>paBassLow+cpMod(c.bass-paBassLow);
// The alternate left-hand note: the 5th above the bass, or another chord tone. It stays at least three
// semitones from the bass and from its octave, so low notes never clash even when the pedal joins them.
function paAlternate(c){
 const bass=paBass(c),fifth=cpFifth(c),third=cpThird(c);
 for(const pc of [fifth<0?null:c.pcs[fifth],c.pc,third<0?null:c.pcs[third]]){if(pc===null)continue;const up=cpMod(pc-c.bass);if(up>=3&&up<=9)return bass+up;}
 return bass+12;
}
// Right-hand pitch classes. The notes that name the chord (3rd or suspension, 7th or 6th, 9th, altered 5th)
// always stay; only a perfect 5th or the root is ever left out.
function paChordPcs(c,level){
 const rank=(l,pc)=>pc===c.bass&&c.q!=='5'?9:/^(3|♭3|2|4)$/.test(l)?0:/^(7|♭7|𝄫7|6)$/.test(l)?1:/^(13|11|♭9|♯9)$/.test(l)?1.5:l==='9'?2:/^(♭5|♯5)$/.test(l)?2.5:l==='1'?(c.bass===c.pc?4:2.8):3;
 const order=c.labels.map((l,i)=>[rank(l,c.pcs[i]),c.pcs[i],l]).sort((a,b)=>a[0]-b[0]);
 const chosen=order.slice(0,level==='full'?4:3);
 // Under a slash bass the left hand is not playing the root, so the right hand must.
 if(c.bass!==c.pc&&!chosen.some(x=>x[1]===c.pc))chosen.push(order.find(x=>x[1]===c.pc));
 return [...new Set(chosen.map(x=>x[1]))];
}
// Close-position shapes above the highest note the left hand can reach, so the hands never cross.
function paCandidates(c,level){
 const pcs=paChordPcs(c,level),floor=Math.max(paRightLow,paBass(c)+14),out=[];
 for(let low=floor;low<=Math.min(72,floor+16);low++){if(pcs.includes(low%12))out.push(pcs.map(pc=>low+cpMod(pc-low)).sort((a,b)=>a-b));}
 return out;
}
const paPenalty=v=>Math.abs(v.reduce((a,b)=>a+b,0)/v.length-66)*.8+v.filter((m,i)=>i&&m-v[i-1]===1).length*3;
const paVoicings=(chords,level)=>cpSmoothest(chords.map(x=>paCandidates(x.c,level)),paPenalty);

// ---------- Patterns ----------
// Where each hand attacks within one bar: [tick, length, what]. Every position is a beat or half beat.
function paCell(pattern,level,meter){
 const bar=meter*bsBeat,full=level==='full',half=Math.ceil(meter/2)*bsBeat;
 const each=(step,fn)=>{const out=[];for(let t=0;t<bar;t+=step){const x=fn(t);if(x)out.push([t,...x]);}return out;};
 const held=[[0,bar,'chord']];
 if(pattern==='rootfifth'){
  const alt=(meter>=4?Math.ceil(meter/2):meter-1)*bsBeat;let rh=each(12,t=>t&&t!==alt?[12,'chord']:null);
  if(!rh.length)rh=[[6,6,'chord'],[18,6,'chord']];
  return {lh:[[0,alt,'bass'],[alt,bar-alt,'alt']],rh};
 }
 if(pattern==='octave')return {lh:full?each(6,t=>[6,t%12?'oct':'bass']):each(6,t=>t%24===0?[18,'bass']:t%24===18?[6,'oct']:null),rh:held,held:true};
 if(pattern==='arpeggio'){
  if(full)return {lh:each(6,()=>[6,'roll']),rh:held,held:true};
  // Rising 1–5–8, then the top note rings. Long bars roll twice.
  const span=meter>=6?half:bar,step=meter===2?6:12,lh=[];
  for(let t=0;t<bar;t+=span)lh.push([t,step,'bass'],[t+step,step,'alt'],[t+step*2,Math.min(span,bar-t)-step*2,'oct']);
  return {lh,rh:held,held:true};
 }
 if(pattern==='broken')return {lh:[[0,bar,'bass']],rh:each(full?6:12,()=>[full?6:12,'step']),held:true};
 if(pattern==='pop'){
  const left=full?[[0,12],[18,6],[24,12]]:[[0,12],[24,12]],right=full?[0,12,18,30,36,42]:[12,30,36],lh=[],rh=[];
  for(let base=0;base<bar;base+=48){
   for(const [at,len] of left)if(base+at<bar)lh.push([base+at,len,'bass']);
   for(const at of right)if(base+at<bar)rh.push([base+at,6,'chord']);
  }
  return {lh,rh,short:true};
 }
 return {lh:[[0,bar,'bass']],rh:meter>=4?[[0,half,'chord'],[half,bar-half,'chord']]:held,held:true};
}
// The attacks of one hand inside a chord that starts at `start` in the song. The pattern follows the
// song's bars, so a chord that begins mid-bar joins it rather than shifting it.
function paAttacks(cell,bar,start,end){
 const out=[];
 for(let base=Math.floor(start/bar)*bar;base<end;base+=bar)for(const [p,len,what] of cell){const at=base+p;if(at>=start&&at<end&&len>0)out.push({at,len,what});}
 return out;
}
function paChordEvents(c,voicing,pattern,level,meter,start,ticks){
 const cell=paCell(pattern,level,meter),bar=meter*bsBeat,end=start+ticks,bass=paBass(c);
 let lh=paAttacks(cell.lh,bar,start,end),rh=paAttacks(cell.rh,bar,start,end);
 // A chord shorter than the bar gets its own quicker roll, so it still reaches the top.
 if(pattern==='arpeggio'&&level!=='full'&&ticks<bar){
  const step=ticks>=36?12:6;
  lh=[[0,step,'bass'],[step,step,'alt'],[step*2,ticks-step*2,'oct']].filter(x=>x[0]<ticks&&x[1]>0).map(([at,len,what])=>({at:start+at,len,what}));
 }
 // The bass note always sounds first, so a slash bass is heard where the chart asks for it.
 if(!lh.length||lh[0].at>start)lh.unshift({at:start,len:cell.short?12:bar,what:'bass'});else lh[0].what='bass';
 // A chord too short to hear every note one at a time is rolled in half beats, or played together.
 if(pattern==='broken'&&rh.length<voicing.length)rh=ticks<voicing.length*6?[{at:start,len:ticks,what:'chord'}]:Array.from({length:ticks/6},(_,i)=>({at:start+i*6,len:6,what:'step'}));
 // Every chord is heard in the right hand at least once.
 if(cell.held){if(!rh.length||rh[0].at>start)rh.unshift({at:start,len:bar,what:pattern==='broken'?'step':'chord'});}
 else if(!rh.length)rh.push({at:start+(ticks>=12?6:0),len:6,what:'chord'});
 const cycle=voicing.map((m,i)=>i).concat(voicing.map((m,i)=>i).slice(1,-1).reverse()),roll=['bass','alt','oct','alt'];
 const out=[];
 for(const [hand,list] of [['lh',lh],['rh',rh]])list.forEach((a,k)=>{
  const what=a.what==='roll'?roll[k%4]:a.what;
  const midis=what==='chord'?voicing:what==='step'?[voicing[cycle[k%cycle.length]]]:[what==='alt'?paAlternate(c):what==='oct'?bass+12:bass];
  out.push({hand,what,at:a.at,len:Math.min(a.len,end-a.at,k+1<list.length?list[k+1].at-a.at:end-a.at),midis});
 });
 return out;
}
// Every note of the selected section, in ticks from the beat it starts in.
function paPlan(data,o){
 const list=data.chords,pattern=flOwn(paPatterns,o.pattern)?o.pattern:'ballad',level=o.level==='full'?'full':'easy',meter=data.meter;
 const from=Math.max(0,Math.min(o.from||0,list.length-1)),to=Math.max(from,Math.min(o.to??list.length-1,list.length-1));
 const events=[],segments=[];
 if(!list.length)return {events,segments,total:0,offset:0,meter,pattern,level,from:0,to:0};
 // Voicings are chosen across the whole song, so practising a section does not change its shapes.
 const voicings=paVoicings(list,level),offset=Math.floor(list[from].start/bsBeat)*bsBeat;
 for(let i=from;i<=to;i++){
  const {c,ticks,start}=list[i],first=events.length;
  for(const e of paChordEvents(c,voicings[i],pattern,level,meter,start,ticks))events.push({...e,at:e.at-offset,chord:i});
  segments.push({chord:i,start:start-offset,ticks,first,count:events.length-first,voicing:voicings[i],next:i<to?i+1:o.loop?from:i+1<list.length?i+1:null});
 }
 return {events,segments,total:Math.ceil((segments.at(-1).start+segments.at(-1).ticks)/bsBeat)*bsBeat,offset,meter,pattern,level,from,to};
}

// ---------- Source ----------
let paSong=null,paLine=null;
const paPattern=()=>paS.side==='b'?paPrefs.other:paPrefs.pattern;
// Typed chords keep their own timing record here; every other source shares one with Play Along.
const paStoreId=id=>id==='manual'?paManualStore:id;
function paData(){
 const id=paS.id||paPrefs.source;
 return bsRead(id,{transpose:paS.transpose,meter:paS.meter,bpm:paS.bpm,chart:paPrefs.chart,chartMeter:paPrefs.meter,key:-1,store:paStoreId(id)});
}
function paBuild(){
 paSong=paData();
 paLine=paPlan(paSong,{pattern:paPattern(),level:paPrefs.level,loop:paPrefs.loop,from:paS.from,to:paS.to??undefined});
 return paLine;
}

// ---------- Playback ----------
// One timer and one animation frame exist at most.
let paState='stopped',paTimer=null,paFrame=null,paRun=null,paAt=0,paClicks=new Set(),paShown=-1,paLit='';
const paHears=hand=>paPrefs.hand==='both'||paPrefs.hand===hand;
const paBpm=()=>Math.max(20,paSong.bpm*(paPrefs.slow?.65:1));
const paClick=(accent,when)=>{const stop=clickSound(accent,when);if(stop)paClicks.add({stop,when});};
function paSilence(){
 if(paTimer!==null){clearTimeout(paTimer);paTimer=null}
 if(paFrame!==null){if(typeof cancelAnimationFrame==='function')cancelAnimationFrame(paFrame);paFrame=null}
 paClicks.forEach(c=>c.stop());paClicks.clear();pianoStop(false);
}
// Sounds an event for `ticks` of the current run; a note that is already held gets only what is left of it.
function paVoice(e,ticks,when){
 const volume=e.hand==='lh'?.13:.11/Math.sqrt(e.midis.length);
 for(const m of e.midis)pianoSound(m,Math.max(.12,ticks*paRun.spt*.95),volume,when);
}
function paStart(position=0,countIn=paPrefs.countIn){
 if(!paLine?.total)return;
 paSilence();stopSequence();
 const a=audio(),queue=bsQueueFor(paLine,paPrefs.click).filter(q=>q.click!==undefined||paHears(paLine.events[q.n].hand));
 paState='playing';paRun=bsNewRun(paLine,queue,{bpm:paBpm(),position,countIn,now:a.currentTime});paAt=paRun.at;paLit='';
 paRun.countIn.forEach(([accent,when])=>paClick(accent,when));
 // Picking up inside a held note (resume, new style) sounds the rest of it. Later attacks are queued as usual.
 const first=paRun.first;
 for(const e of paLine.events)if(e.at<first&&first<e.at+e.len&&paHears(e.hand))paVoice(e,e.at+e.len-first,paRun.origin+first*paRun.spt);
 paPump();paDraw();paButtons();
}
function paPump(){
 if(paState!=='playing')return;
 const now=audio().currentTime;
 bsDue(paRun,now,paPrefs.loop,(q,when)=>{
  if(q.click!==undefined){paClick(q.click,when);return;}
  const e=paLine.events[q.n];paVoice(e,e.len,when);
 });
 paClicks.forEach(c=>{if(c.when<now-.2)paClicks.delete(c)});
 if(!paPrefs.loop&&bsRunEnded(paRun,now)){paStop();return;}
 paTimer=setTimeout(paPump,bsStep);
}
const paTick=()=>paState==='playing'?bsRunTick(paRun,audio().currentTime,paPrefs.loop):paAt;
function paStatus(text){const node=$('#paStatus');if(node&&node.textContent!==text)node.textContent=text;}
function paDraw(){
 if(paState!=='playing'||page!=='accompany')return;
 const tick=paTick(),meter=paSong.meter,count=t=>{const beat=Math.floor((paLine.offset+t)/bsBeat);return (beat%meter+meter)%meter+1;};
 if(tick<0){paShow(paSegmentAt(paRun.first));paLight(null);paStatus(cpT('Count-in: ','Đếm vào: ')+count(paAt+tick));}
 else{paShow(paSegmentAt(tick));paLight(tick);paStatus(cpT('Playing · beat ','Đang phát · phách ')+count(tick));}
 if(typeof requestAnimationFrame==='function')paFrame=requestAnimationFrame(paDraw);
}
function paSegmentAt(tick){let n=0;paLine.segments.forEach((s,i)=>{if(s.start<=tick)n=i});return n;}
// Marks the keys and grid cells of the notes sounding at `tick`; null clears them.
function paLight(tick){
 const on=tick===null?[]:paLine.events.map((e,n)=>[e,n]).filter(([e])=>e.at<=tick&&tick<e.at+e.len&&paHears(e.hand));
 const slot=tick===null?'':Math.floor(tick/6)*6,key=slot+':'+on.map(x=>x[1]).join();
 if(key===paLit)return;paLit=key;
 document.querySelectorAll('.pa-content .pa-on,.pa-content .pa-here').forEach(el=>el.classList.remove('pa-on','pa-here'));
 if(tick===null)return;
 document.querySelectorAll('[data-pa-slot="'+slot+'"]').forEach(el=>el.classList.add('pa-here'));
 for(const [e,n] of on){
  for(const m of e.midis)document.querySelector('.pa-board-'+e.hand+' [data-piano-midi="'+m+'"]')?.classList.add('pa-on');
  document.querySelectorAll('[data-pa-ev="'+n+'"]').forEach(el=>el.classList.add('pa-on'));
 }
}
function paPause(){
 if(paState!=='playing')return;
 paAt=bsResumeAt(paRun,audio().currentTime,paPrefs.loop);
 paState='paused';paSilence();paLight(null);paButtons();paStatus(cpT('Paused.','Đã tạm dừng.'));
}
function paStop(){
 paSilence();paState='stopped';paAt=0;
 if(page!=='accompany'||!paLine)return;
 paLight(null);paButtons();paShow(0);paStatus(cpT('Ready.','Sẵn sàng.'));
}
// Called when the page is left: nothing keeps sounding, and the song's saved key is read again next time.
function paLeave(){const sel=paS.sel;paStop();paS.sel=sel;paS.fresh=true;}
function paToggle(){
 if(paState==='playing'){paPause();return;}
 paStart(paState==='paused'?paAt:paLine.segments[Math.max(0,paS.sel-paLine.from)]?.start||0);
 $('.pa-content .bs-strip')?.scrollIntoView?.({block:'start'});
}
document.addEventListener?.('visibilitychange',()=>{if(document.hidden&&paState==='playing')paPause()});

// Newer saves, as in Play Along: redraw when the chords or saved timing changed, and refuse edits to an older view.
function paRefresh(shown=paSong){
 if(page!=='accompany'||!shown)return false;
 const fresh=paData();if(bsVersion(fresh)===bsVersion(shown))return false;
 const field=$('#pa-chart'),typed=field&&field.value.trim()!==paPrefs.chart?field.value:null;
 const sel=paS.sel;paStop();paS.sel=sel;
 if(fresh.sig!==shown.sig){paS.from=0;paS.to=null;paS.sel=0;}
 if(fresh.saved!==shown.saved)paS.bpm=null;
 paBuild();paRender();if(typed!==null&&$('#pa-chart'))$('#pa-chart').value=typed;
 return true;
}
function paOutdated(){
 const shown=paSong;bsSyncSource(shown.id,paStore);
 if(!paRefresh(shown))return false;
 bsStale();return true;
}

// ---------- Links with other tools ----------
function paOpen(id,handover={}){
 paStop();paS={id,transpose:handover.transpose||0,bpm:handover.bpm??null,meter:handover.meter??null,from:0,to:null,sel:handover.sel||0,side:'a',fresh:false};
 paStore.sync();paPrefs.source=id;paSavePrefs();paLine=null;
}
function paFromSong(){
 const s=songCurrent();if(!s)return;
 paOpen('song:'+s.id,{transpose:songTranspose,bpm:songBpm!==s.bpm?songBpm:null,meter:songBeat!==s.beats?songBeat:null,sel:songActive});go('accompany');
}
function paFromBuilder(){
 if(!builder.items.length){toast(cpT('Add a chord to your progression first.','Hãy thêm hợp âm vào vòng trước.'));return;}
 paOpen('builder');go('accompany');
}
// The Piano Companion explains the chord itself; it has no slash bass, so that stays on this page.
function paExplore(){
 const c=paSong?.chords[paS.sel]?.c;if(!c)return;
 cpRoot=c.pc;cpQuality=c.q;cpInv=0;cpTab='voicing';cpSave();go('companion');
}

// ---------- Controls ----------
// Any change pauses first, so nothing scheduled for the old version can sound. Changes to how it is
// played (`keep`) carry on from the same beat; changes to the chords or their timing stay paused.
function paApply(change,focus,keep=false){
 const playing=paState==='playing';if(playing)paPause();
 change();paSavePrefs();paBuild();
 if(paState==='paused')paAt=Math.min(paAt,Math.max(0,paLine.total-bsBeat));
 paRender(focus);
 if(playing&&keep)paStart(paAt,false);
}
// Chooses style A. If it was style B the two swap, so there are always two styles to compare.
function paChoose(pattern){if(paPrefs.other===pattern)paPrefs.other=paPrefs.pattern;paPrefs.pattern=pattern;paS.side='a';}
function paSet(key,value){
 // Tempo changes no notes, so nothing is redrawn and keyboard focus can move on from the field.
 if(key==='bpm'){
  if(paOutdated())return;
  paPause();const bpm=flNumber(value,30,240,paSong.bpm);paS.bpm=bpm;bsSaveSource(paSong.store,{bpm},paSong);paSong.bpm=bpm;
  const input=$('#pa-bpm');if(input)input.value=bpm;return;
 }
 const listening=['pattern','other','level','hand','click','countIn','loop','slow','pedal'].includes(key);
 paApply(()=>{
  if(key==='pattern'&&flOwn(paPatterns,value))paChoose(value);
  else if(key==='other'&&flOwn(paPatterns,value)&&value!==paPrefs.pattern)paPrefs.other=value;
  else if(key==='level')paPrefs.level=value==='full'?'full':'easy';
  else if(key==='hand'&&['both','lh','rh'].includes(value))paPrefs.hand=value;
  else if(['click','countIn','loop','slow','pedal'].includes(key))paPrefs[key]=value===true;
  else if(key==='meter'&&bsMeters.includes(Number(value))){paPrefs.meter=Number(value);paS.meter=null;paAt=0;}
 },'#pa-'+key+(key==='hand'?'-'+value:''),listening);
}
// Both styles play the same chords, key, tempo and section.
function paSide(side){
 if(side!=='a'&&side!=='b')return;
 const playing=paState==='playing';if(playing)paPause();
 paS.side=side;paBuild();
 const position=paState==='paused'?Math.min(paAt,Math.max(0,paLine.total-bsBeat)):paLine.segments[Math.max(0,paS.sel-paLine.from)]?.start||0;
 paRender('#pa-side-'+side);paStart(position,playing?false:paPrefs.countIn);
}
function paEasier(){paApply(()=>{paChoose('ballad');paPrefs.level='easy';},'#pa-pattern',true);}
function paSetBeats(i,value){
 const beats=Number(value);if(!Number.isInteger(i)||!paSong?.chords[i]||!bsBeatChoices.includes(beats)||paOutdated())return;
 paApply(()=>{bsSaveSource(paSong.store,{beats:{[i]:beats}},paSong);paAt=0;},'#pa-beats-'+i);
}
function paResetBeats(){if(!paOutdated())paApply(()=>{bsSaveSource(paSong.store,{reset:true,beats:{}},paSong);paAt=0;},'#pa-reset');}
function paTranspose(delta){
 if(paOutdated())return;
 paApply(()=>{
  paS.transpose=Math.max(-11,Math.min(11,paS.transpose+delta));
  const song=songAll().find(s=>'song:'+s.id===paSong.id);
  if(song){songTranspose=paS.transpose;saveSongTranspose(song);}
 },'#pa-transpose-'+(delta<0?'down':'up'));
}
function paSource(value){
 if(!bsOwnSource(value))return;
 const song=songAll().find(s=>'song:'+s.id===value);
 paOpen(value,{transpose:song?loadSongTranspose(song):0});if(value==='manual')foldState['pa-typed']=true;paBuild();paRender('#pa-source');
}
function paTyped(){
 const text=flString($('#pa-chart')?.value,4000).trim(),check=bsTypedChords(text,paPrefs.meter);
 if(!check.chords.length||check.unreadable.length||check.crowded.length){const node=$('#paChartError');if(node)node.textContent=bsTypedProblem(check,paPrefs.meter,cpT);return;}
 if(paStore.sync()){const field=$('#pa-chart');if(field)field.value=text;bsStale();return;}
 paStop();paPrefs.chart=text;paS.from=0;paS.to=null;paS.sel=0;paSavePrefs();paBuild();paRender('#pa-chart');
}
function paSection(which,value){
 const i=Number(value);if(!Number.isInteger(i))return;
 paStop();
 if(which==='section'){
  const all=paSong.chords,first=all[i]?.section;paS.from=i<0?0:i;let end=i;while(i>=0&&end+1<all.length&&all[end+1].section===first)end++;paS.to=i<0?null:end;
 }else if(which==='from'){paS.from=i;if(paS.to!==null&&paS.to<i)paS.to=i;}
 else{paS.to=i;if(paS.from>i)paS.from=i;}
 paS.sel=paS.from;paBuild();paRender('#pa-'+which);
}
function paJump(i){
 if(!Number.isInteger(i)||!paSong?.chords[i])return;
 const playing=paState==='playing';paSilence();paState='stopped';
 if(i<paLine.from||i>paLine.to){paS.from=0;paS.to=null;paBuild();}
 paS.sel=i;const start=paLine.segments[i-paLine.from].start;
 if(playing)paStart(start);else{paAt=0;paLight(null);paShow(i-paLine.from);paButtons();}
}
// Tapping a key or a grid cell pauses first, so nothing already scheduled is cut off mid-run.
function paHear(midis){
 paPause();pianoStop(false);
 for(const m of midis){pianoSound(m,.9,.14/Math.sqrt(midis.length));pianoFlash(m,450);}
}
function paKey(m){if(Number.isInteger(m)&&m>=21&&m<=108)paHear([m]);}
function paCellTap(n){const e=paLine?.events[n];if(e)paHear(e.midis);}

// ---------- View ----------
const paEsc=s=>escapeHTML(s);
const paHandName=hand=>hand==='lh'?cpT('Left hand','Tay trái'):cpT('Right hand','Tay phải');
const paNarrow=()=>window.matchMedia?window.matchMedia('(max-width:760px), (orientation:landscape) and (max-height:500px) and (max-width:1100px)').matches:window.innerWidth<=760;
const paSegmentEvents=segment=>paLine.events.slice(segment.first,segment.first+segment.count);
const paHandNotes=(events,hand)=>[...new Set(events.filter(e=>e.hand===hand).flatMap(e=>e.midis))].sort((a,b)=>a-b);
// On a phone each hand shows eleven white keys from the C or F below its notes, so keys stay readable.
// Wider screens keep one range per hand for the whole section.
function paRangeFor(hand,notes){
 if(!paNarrow())return cpHandRange(paHandNotes(paLine.events,hand),hand==='lh');
 let lo=Math.min(...notes);while(lo%12!==0&&lo%12!==5)lo--;
 let hi=lo,whites=1;while(whites<11||hi<Math.max(...notes)){hi++;if(!pianoBlack.has(hi%12))whites++;}
 while(pianoBlack.has(hi%12))hi++;
 return [lo,hi];
}
function paBoard(hand,segment){
 const c=paSong.chords[segment.chord].c,notes=paHandNotes(paSegmentEvents(segment),hand),fingers=cpFingering(notes,hand)||[];
 const degree=m=>cpDegree(c,m)||cpT('bass','bass');
 const marks=new Map(notes.map((m,i)=>[m,{cls:'pa-'+hand+(cpMod(m)===c.pc?' pa-root':''),top:String(fingers[i]??''),name:cpNote(c,m),sub:degree(m),aria:paHandName(hand)+', '+cpNote(c,m)+', '+degree(m)+(fingers[i]?', '+cpT('finger ','ngón ')+fingers[i]:'')}]));
 const muted=!paHears(hand);
 return '<div class="pa-board pa-board-'+hand+(muted?' pa-muted':'')+'" role="group" aria-label="'+paHandName(hand)+'">'+
  '<p class="pa-hand"><strong>'+paHandName(hand)+'</strong>'+(muted?' <em>'+cpT('(silent now)','(đang tắt tiếng)')+'</em>':'')+' <span>'+paEsc(notes.map(m=>cpNote(c,m)).join(' · '))+'</span> <span class="pa-fing">'+cpT('fingers ','ngón ')+fingers.join(' · ')+'</span></p>'+
  cpKeyboard(marks,'paKey',...paRangeFor(hand,notes))+'</div>';
}
// Pedal intervals [press, lift] within a chord, in section ticks.
function paPedal(segment){
 const type=paPatterns[paLine.pattern].pedal,end=segment.start+segment.ticks,events=paSegmentEvents(segment);
 if(type==='none'||segment.ticks<bsBeat)return [];
 if(type==='change')return [[segment.start,end]];
 return events.filter(e=>e.hand==='lh').map(e=>[e.at,events.find(x=>x.hand==='rh'&&x.at>e.at)?.at??end]);
}
// Grid rows of up to four beats that follow the song's bars.
function paRows(start,ticks,meter,offset){
 const bar=meter*bsBeat,size=Math.min(meter,4)*bsBeat,rows=[],end=start+ticks;
 for(let at=Math.floor((start+offset)/bar)*bar-offset;at<end;at+=bar)for(let from=0;from<bar;from+=size){
  const row=[at+from,at+Math.min(bar,from+size)];if(row[1]>start&&row[0]<end)rows.push(row);
 }
 return rows;
}
function paGrid(segment){
 const entry=paSong.chords[segment.chord],c=entry.c,end=segment.start+segment.ticks,meter=paSong.meter,events=paLine.events,pedal=paPrefs.pedal?paPedal(segment):null;
 const beatName=t=>{const beat=Math.floor((t+paLine.offset)/bsBeat);return (beat%meter+meter)%meter+1;};
 const spoken=t=>cpT('beat ','phách ')+beatName(t)+((t+paLine.offset)%bsBeat?cpT(' and',' và'):'');
 const width=Math.min(meter,4)*2;
 const rows=paRows(segment.start,segment.ticks,meter,paLine.offset).map(([from,to])=>{
  const slots=[];for(let t=from;t<to;t+=6)slots.push(t);
  const cells=fn=>slots.map(t=>t<segment.start||t>=end?'<span class="pa-cell pa-out"></span>':fn(t)).join('');
  const hand=h=>cells(t=>{
   const n=events.findIndex((e,i)=>i>=segment.first&&i<segment.first+segment.count&&e.hand===h&&e.at<=t&&t<e.at+e.len),e=events[n],mute=paHears(h)?'':' pa-muted';
   if(!e)return '<span class="pa-cell pa-rest'+mute+'" data-pa-slot="'+t+'" title="'+cpT('rest','nghỉ')+'"></span>';
   if(e.at<t)return '<span class="pa-cell pa-hold pa-'+h+mute+'" data-pa-slot="'+t+'" data-pa-ev="'+n+'" title="'+cpT('keep holding','giữ tiếp')+'"></span>';
   const names=e.midis.map(m=>cpNote(c,m)),label=paHandName(h)+', '+spoken(t)+', '+cpT('play ','đánh ')+names.join(' ')+', '+cpT('length in beats ','độ dài (phách) ')+e.len/bsBeat;
   return '<button type="button" class="pa-cell pa-hit pa-'+h+mute+'" data-pa-slot="'+t+'" data-pa-ev="'+n+'" onclick="paCellTap('+n+')" aria-label="'+paEsc(label)+'">'+[...e.midis].reverse().map(m=>'<b>'+paEsc(songSpell(c,m%12))+'</b>').join('')+'</button>';
  });
  const pedalCells=()=>cells(t=>{
   const p=pedal.find(([a,b])=>a<=t&&t<b);if(!p)return '<span class="pa-cell pa-rest" data-pa-slot="'+t+'"></span>';
   return '<span class="pa-cell pa-ped" data-pa-slot="'+t+'">'+(t===p[0]?'▼':'')+(t+6>=p[1]?'▲':'')+(t!==p[0]&&t+6<p[1]?'—':'')+'</span>';
  });
  const line=(label,full,content,cls='')=>'<div class="pa-line'+cls+'"><span class="pa-label" title="'+full+'">'+label+'</span>'+content+'</div>';
  return '<div class="pa-row" style="--pa-slots:'+width+'">'+
   line('','',slots.map(t=>'<span class="pa-count" aria-hidden="true">'+((t+paLine.offset)%bsBeat?'&amp;':beatName(t))+'</span>').join(''),' pa-head')+
   line(cpT('R','P'),paHandName('rh'),hand('rh'))+line(cpT('L','T'),paHandName('lh'),hand('lh'))+
   (pedal&&pedal.length?line('Ped',cpT('Sustain pedal','Pedal ngân'),pedalCells(),' pa-pedline'):'')+'</div>';
 }).join('');
 return '<div class="pa-grid" role="group" aria-label="'+cpT('Beat grid','Lưới phách')+'">'+rows+'</div>'+
  '<p class="small pa-key">'+cpT('R = right hand, L = left hand. A box with letters is a new note, a solid bar means keep holding, a dotted box is a rest.','P = tay phải, T = tay trái. Ô có chữ là nốt mới, vạch liền là giữ tiếp, ô chấm là nghỉ.')+
  (pedal?(pedal.length?' '+cpT('▼ press the pedal just after the note · ▲ lift.','▼ đạp pedal ngay sau nốt · ▲ nhả.'):' '+cpT('No pedal suggested here.','Ở đây không gợi ý pedal.')):'')+'</p>';
}
const paInversion=(c,voicing)=>{const label=cpDegree(c,voicing[0]);return label==='1'?cpT('the root is at the bottom (root position)','nốt gốc nằm dưới cùng (thế gốc)'):cpT('the '+label+' is at the bottom (an inversion: the same chord with a different note lowest)','quãng '+label+' nằm dưới cùng (thế đảo: vẫn hợp âm đó, nốt thấp nhất khác đi)');};
function paWhy(segment){
 const entry=paSong.chords[segment.chord],c=entry.c,p=paPatterns[paLine.pattern],events=paSegmentEvents(segment),n=segment.chord-paLine.from;
 const tones=c.labels.map((l,i)=>songSpell(c,c.pcs[i])+' ('+l+')').join(' · ');
 const low=paHandNotes(events,'lh'),bass=cpNote(c,low[0]);
 const left=(c.bass===c.pc?cpT(bass+' is the root: the note the chord is named after.',bass+' là nốt gốc: nốt đặt tên cho hợp âm.'):cpT(bass+' is the slash bass: the chart asks for it as the lowest note.',bass+' là nốt bass sau dấu gạch: bảng hợp âm yêu cầu nốt này thấp nhất.'))+
  low.slice(1).map(m=>' '+cpNote(c,m)+' ('+(cpMod(m-c.bass)===0?cpT('the same note an octave up','cùng nốt cao hơn một quãng tám'):cpT('a chord tone, ','nốt hợp âm, ')+(cpDegree(c,m)||''))+').').join('');
 const prev=n>0?paLine.segments[n-1]:paPrefs.loop&&paLine.segments.length>1?paLine.segments.at(-1):null;
 let leading=cpT('This is the starting shape.','Đây là thế bắt đầu.');
 if(prev){
  const before=paSong.chords[prev.chord].c,diff=cpCompare(prev.voicing,segment.voicing);
  const moves=[diff.kept.length?cpT('stay: ','giữ: ')+diff.kept.map(m=>cpNote(c,m)).join(', '):'',diff.moved.length?cpT('move: ','chuyển: ')+diff.moved.map(([a,b])=>cpNote(before,a)+' → '+cpNote(c,b)).join(', '):'',diff.released.length?cpT('let go: ','nhả: ')+diff.released.map(m=>cpNote(before,m)).join(', '):'',diff.added.length?cpT('add: ','thêm: ')+diff.added.map(m=>cpNote(c,m)).join(', '):''].filter(Boolean).join(' · ');
  leading=cpT('From '+before.label+' the right hand moves as little as it can (voice leading). ','Từ '+before.label+' tay phải di chuyển ít nhất có thể (dẫn giọng). ')+moves+'.';
 }
 const item=(title,text)=>'<li><b>'+title+':</b> '+paEsc(text)+'</li>';
 return '<ul class="pa-why">'+item(cpT('Chord tones','Nốt hợp âm'),tones+'. '+cpT('The numbers count scale steps above the root.','Số là bậc tính từ nốt gốc.'))+
  item(paHandName('lh'),left)+item(paHandName('rh'),cpT('In this shape ','Ở thế này ')+paInversion(c,segment.voicing)+'.')+
  item(cpT('Changing chords','Chuyển hợp âm'),leading)+item(cpT('Rhythm','Tiết tấu'),cpT(...p.rhythm)+' '+cpT(...p.why))+'</ul>';
}
function paStage(n){
 const segment=paLine.segments[n],entry=paSong.chords[segment.chord],c=entry.c,next=segment.next===null?null:paSong.chords[segment.next],events=paSegmentEvents(segment);
 const played=events.flatMap(e=>e.midis);
 return '<div class="bs-now"><div><span class="small">'+cpT('Now','Đang chơi')+'</span><strong>'+paEsc(entry.label)+'</strong><small>'+entry.beats+' '+cpT('beats','phách')+(entry.known?'':' · '+cpT('estimated','ước lượng'))+'</small></div><div><span class="small">'+cpT('Next','Kế tiếp')+'</span><strong>'+(next?paEsc(next.label):'—')+'</strong><small>'+(next?cpT('Bass ','Bass ')+paEsc(next.c.bassName):cpT('End','Hết'))+'</small></div></div>'+
  '<div class="pa-boards">'+paBoard('rh',segment)+paBoard('lh',segment)+'</div>'+cpOmitted(c,played)+paGrid(segment)+
  '<p class="small pa-how">'+cpT(...paPatterns[paLine.pattern].how)+' <em>'+cpT('Suits: ','Hợp với: ')+cpT(...paPatterns[paLine.pattern].fits)+'</em></p>'+
  '<div class="bs-row"><button type="button" class="btn ghost" onclick="paExplore()">'+cpT('Explore this chord in Piano Companion','Xem hợp âm này trong Trợ lý Piano')+'</button></div>'+
  fold('pa-why',cpT('Why these notes?','Vì sao là các nốt này?'),paWhy(segment));
}
function paShow(n){
 if(page!=='accompany'||!paLine?.segments[n])return;
 const chord=paLine.segments[n].chord;paS.sel=chord;
 const stage=$('#paStage');if(!stage||(n===paShown&&stage.dataset?.n===String(n)))return;
 paShown=n;paLit='';stage.innerHTML=paStage(n);if(stage.dataset)stage.dataset.n=String(n);
 document.querySelectorAll('[data-pa-chord]').forEach(el=>{const on=Number(el.dataset.paChord)===chord;el.classList.toggle('active',on);if(on){el.setAttribute('aria-current','true');const strip=el.parentElement;if(strip)strip.scrollLeft=Math.max(0,el.offsetLeft-strip.offsetLeft-strip.clientWidth*.3);}else el.removeAttribute('aria-current');});
}
function paButtons(){
 const play=$('#pa-play'),stop=$('#pa-stop');
 if(play)play.textContent=paState==='playing'?cpT('Pause','Tạm dừng'):paState==='paused'?cpT('Resume','Tiếp tục'):cpT('Play','Phát');
 if(!stop)return;
 // A disabled button cannot keep keyboard focus, so it moves to Play.
 if(paState==='stopped'&&document.activeElement===stop)play?.focus();
 stop.disabled=paState==='stopped';
}
function paRender(focus){
 if(page!=='accompany')return;
 const view=$('#view');if(!view)return;
 const y=window.scrollY;view.innerHTML=paPage();window.scrollTo(0,y);paButtons();
 if(focus)$(focus)?.focus({preventScroll:true});
}
const paSelect=(id,label,change,options)=>'<div class="field"><label for="pa-'+id+'">'+label+'</label><select id="pa-'+id+'" onchange="'+change+'">'+options+'</select></div>';
const paCheck=(key,label)=>'<label class="check"><input type="checkbox" id="pa-'+key+'" '+(paPrefs[key]?'checked':'')+' onchange="paSet(\''+key+'\',this.checked)"> '+label+'</label>';
const paPatternOptions=(selected,skip)=>opts(Object.entries(paPatterns).filter(([k])=>k!==skip).map(([k,p])=>[k,cpT(...p.name)]),selected);
function paPage(){
 if(paState==='stopped'||!paLine){
  if(!paS.id)paS.id=paPrefs.source;
  const song=songAll().find(s=>'song:'+s.id===paS.id);
  if(paS.fresh){if(song)paS.transpose=loadSongTranspose(song);paS.fresh=false;}
  paBuild();
 }
 const t=cpT,data=paSong,chords=data.chords,id=data.id;paShown=-1;paLit='';
 const sources=[...songAll().map(s=>['song:'+s.id,s.title]),['builder',t('My progression (Progressions)','Vòng của tôi (Vòng hợp âm)')],['manual',t('Type my own chords','Tự nhập hợp âm')]];
 const head=heading('',t('Accompaniment','Đệm đàn'),t('See what each hand plays, and when, while someone sings.','Xem mỗi tay đánh gì, khi nào, để đệm cho người hát.'));
 const picker=paSelect('source',t('Song or chords','Bài hát hoặc hợp âm'),'paSource(this.value)',opts(sources,id));
 const editor=id==='manual'?'<div class="field"><label for="pa-chart">'+t('Chords, with | between bars','Hợp âm, dùng | giữa các ô nhịp')+'</label><textarea id="pa-chart" rows="2" maxlength="4000" spellcheck="false" oninput="paPause()">'+paEsc(paPrefs.chart)+'</textarea></div><div class="bs-row">'+button(t('Use these chords','Dùng các hợp âm này'),'paTyped()','secondary')+'</div><p id="paChartError" class="bf-error" role="alert"></p>':'';
 const typed=editor&&!data.problem?fold('pa-typed',t('Edit my chords','Sửa hợp âm của tôi'),editor):editor;
 if(data.problem)return '<div class="pa-content">'+head+'<section class="card">'+picker+typed+'<p class="bfg-warning" role="status">'+paEsc(data.problem)+'</p></section></div>';
 const line=paLine,segment=Math.max(0,Math.min(line.segments.length-1,paState==='stopped'?paS.sel-line.from:paSegmentAt(paAt))),pattern=paPatterns[line.pattern];
 const estimated=chords.filter(x=>!x.known).length;
 let section=null;
 const sectioned=new Set(chords.map(x=>x.section)).size>1;
 const strip=chords.map((x,i)=>{const mark=sectioned&&x.section!==section?'<span class="bs-section">'+paEsc(x.section)+'</span>':'';section=x.section;return mark+'<button type="button" class="bs-chip'+(i===line.segments[segment].chord?' active':'')+(i<line.from||i>line.to?' bs-outside':'')+'" data-pa-chord="'+i+'" onclick="paJump('+i+')"><strong>'+paEsc(x.label)+'</strong><small>'+x.beats+(x.known?'':'?')+'</small></button>';}).join('');
 const hands='<div class="segmented pa-hands" role="group" aria-label="'+t('Which hands play','Tay nào phát tiếng')+'">'+[['both',t('Both','Hai tay'),t('Both hands','Hai tay')],['lh',t('Left','Trái'),t('Left hand only','Chỉ tay trái')],['rh',t('Right','Phải'),t('Right hand only','Chỉ tay phải')]].map(([v,name,full])=>'<button type="button" id="pa-hand-'+v+'" class="'+(paPrefs.hand===v?'selected':'')+'" aria-pressed="'+(paPrefs.hand===v)+'" aria-label="'+full+'" onclick="paSet(\'hand\',\''+v+'\')">'+name+'</button>').join('')+'</div>';
 const controls='<div class="pa-controls">'+picker+paSelect('pattern',t('Pattern','Kiểu đệm'),"paSet('pattern',this.value)",paPatternOptions(paPrefs.pattern))+'<div class="field pa-bpm"><label for="pa-bpm">BPM</label><input id="pa-bpm" type="number" min="30" max="240" value="'+data.bpm+'" onchange="paSet(\'bpm\',this.value)"><span aria-hidden="true">BPM</span></div>'+hands+'</div>'+
  (paS.side==='b'?'<p class="pa-side-note" role="status">'+t('Showing style B: ','Đang hiện kiểu B: ')+'<b>'+t(...pattern.name)+'</b></p>':'');
 // Play and Stop stay at the bottom of the screen while the keyboards are in view.
 const transport='<div class="bs-bar"><button type="button" id="pa-play" class="btn" onclick="paToggle()">'+t('Play','Phát')+'</button><button type="button" id="pa-stop" class="btn secondary" onclick="paStop()" disabled>'+t('Stop','Dừng')+'</button><p id="paStatus" class="small" role="status">'+(paState==='paused'?t('Paused.','Đã tạm dừng.'):t('Ready.','Sẵn sàng.'))+'</p></div>';
 const notes=[];
 if(estimated)notes.push(t(estimated+' of '+chords.length+' chord lengths are estimated (marked ?). A chord chart does not give exact timing or the original arrangement.','Độ dài '+estimated+'/'+chords.length+' hợp âm là ước lượng (đánh dấu ?). Bảng hợp âm không cho biết nhịp chính xác hay bản phối gốc.'));
 if(data.meter>4)notes.push(t(data.meter+'-beat bars are counted as even beats with one accent. Compound feels such as 6/8 are not modelled.','Ô '+data.meter+' phách được đếm đều, một nhấn đầu ô. Chưa mô phỏng nhịp kép như 6/8.'));
 if(data.trimmed)notes.push(t('Only the first '+bsMaxChords+' chords are used.','Chỉ dùng '+bsMaxChords+' hợp âm đầu.'));
 const sectionStarts=chords.map((x,i)=>[i,x.section]).filter(([i,name])=>name&&(!i||chords[i-1].section!==name));
 const chordOptions=chords.map((x,i)=>[i,(i+1)+'. '+x.label]);
 const compare=fold('pa-compare',t('Compare two styles','So sánh hai kiểu đệm'),
  '<p class="small">'+t('Same chords, key, tempo and section. Style A is the pattern above.','Cùng hợp âm, tông, tốc độ và đoạn. Kiểu A là kiểu đệm ở trên.')+'</p>'+
  paSelect('other',t('Style B','Kiểu B'),"paSet('other',this.value)",paPatternOptions(paPrefs.other,paPrefs.pattern))+
  '<div class="bs-row">'+['a','b'].map(side=>'<button type="button" id="pa-side-'+side+'" class="btn '+(paS.side===side?'':'secondary')+'" aria-pressed="'+(paS.side===side)+'" onclick="paSide(\''+side+'\')">'+t('Hear ','Nghe ')+side.toUpperCase()+': '+t(...paPatterns[side==='a'?paPrefs.pattern:paPrefs.other].name)+'</button>').join('')+'</div>'+
  '<ul class="pa-why"><li><b>A:</b> '+t(...paPatterns[paPrefs.pattern].rhythm)+'</li><li><b>B:</b> '+t(...paPatterns[paPrefs.other].rhythm)+'</li></ul>');
 const pedal=fold('pa-pedal-help',t('Sustain pedal (optional)','Pedal ngân (tùy chọn)'),
  paCheck('pedal',t('Show pedal suggestion in the grid','Hiện gợi ý pedal trong lưới'))+
  '<p>'+t(...paPedalText[pattern.pedal])+'</p><p class="small">'+t('The sustain pedal is the right-most pedal: it lets notes ring after you release the keys. This is one starting point, not a rule. Your piano, the room, the tempo and the singer all matter: if it sounds muddy, lift sooner or leave it out. Playback here does not imitate the pedal.','Pedal ngân là pedal ngoài cùng bên phải: giữ tiếng vang sau khi nhấc tay. Đây chỉ là một gợi ý, không phải quy tắc. Đàn, phòng, tốc độ và người hát đều ảnh hưởng: nếu nghe đục, hãy nhả sớm hơn hoặc bỏ pedal. Âm phát ở đây không mô phỏng pedal.')+'</p>');
 const settings=fold('pa-settings',t('More settings','Tùy chỉnh thêm'),
  '<div class="bs-row">'+paCheck('countIn',t('One-bar count-in','Đếm vào một ô'))+paCheck('click',t('Metronome','Máy đếm nhịp'))+paCheck('loop',t('Loop section','Lặp đoạn'))+paCheck('slow',t('Slow practice','Tập chậm'))+'</div>'+
  '<div class="bs-fields">'+paSelect('level',t('Difficulty','Độ khó'),"paSet('level',this.value)",opts([['easy',t('Easy (sparse)','Dễ (thưa)')],['full',t('Fuller','Dày hơn')]],paPrefs.level))+
  (sectionStarts.length>1?paSelect('section',t('Practise section','Luyện đoạn'),"paSection('section',this.value)",opts([[-1,t('Whole song','Cả bài')],...sectionStarts],line.from===0&&line.to===chords.length-1?-1:line.from)):'')+
  paSelect('from',t('From chord','Từ hợp âm'),"paSection('from',this.value)",opts(chordOptions,line.from))+paSelect('to',t('To chord','Đến hợp âm'),"paSection('to',this.value)",opts(chordOptions,line.to))+
  (id==='manual'?paSelect('meter',t('Beats per bar','Số phách mỗi ô'),"paSet('meter',this.value)",opts(bsMeters,data.meter)):'')+'</div>'+
  (paPrefs.level!=='easy'||paPrefs.pattern!=='ballad'?'<div class="bs-row"><button type="button" class="btn ghost" onclick="paEasier()">'+t('Switch to the easiest: Basic Ballad','Chuyển sang dễ nhất: Ballad cơ bản')+'</button></div>':'')+
  '<div class="bs-row"><span class="small">'+t('Transpose','Chuyển tông')+'</span><button type="button" id="pa-transpose-down" class="btn secondary" onclick="paTranspose(-1)" aria-label="'+t('Transpose down','Giảm tông')+'">−</button><strong>'+(paS.transpose>0?'+':'')+paS.transpose+'</strong><button type="button" id="pa-transpose-up" class="btn secondary" onclick="paTranspose(1)" aria-label="'+t('Transpose up','Tăng tông')+'">+</button></div>');
 const timing=fold('pa-timing',t('Beats per chord','Số phách mỗi hợp âm'),'<p class="small">'+t('Chord lengths and tempo are shared with bass Play Along.','Độ dài hợp âm và tốc độ dùng chung với phần đệm bass “Chơi theo bài”.')+'</p><div class="bs-fields">'+chords.map((x,i)=>'<div>'+paSelect('beats-'+i,(i+1)+'. '+paEsc(x.label)+(x.known?'':' ?'),'paSetBeats('+i+',this.value)',opts([...new Set([...bsBeatChoices,x.beats])].sort((a,b)=>a-b).map(v=>[v,v+' '+t('beats','phách')]),x.beats))+'</div>').join('')+'</div><div class="bs-row"><button type="button" id="pa-reset" class="btn secondary" onclick="paResetBeats()">'+t('Reset to the chart','Đặt lại theo bảng hợp âm')+'</button></div>');
 const about=id==='manual'?'':paEsc(data.title)+' · '+t('Key ','Tông ')+songNames[data.key]+(data.mode==='minor'?'m':'')+' · ';
 return '<div class="pa-content">'+head+'<section class="card pa-top">'+controls+typed+'</section>'+
  '<div class="bs-strip" role="group" aria-label="'+t('Chord progression','Vòng hợp âm')+'">'+strip+'</div>'+
  '<section class="card pa-stage" id="paStage" data-n="'+segment+'">'+paStage(segment)+'</section>'+transport+
  (notes.length?'<div class="bs-notice" role="note">'+notes.map(x=>'<p class="small">'+x+'</p>').join('')+'</div>':'')+
  '<section class="card pa-more"><p class="small pa-about">'+about+data.meter+' '+t('beats per bar','phách mỗi ô')+(data.capo?' · '+t('includes capo ','đã cộng capo ngăn ')+data.capo:'')+'</p>'+compare+pedal+settings+timing+'</section></div>';
}
// A rotation or resize changes how many keys fit.
let paWasNarrow=null;
window.addEventListener?.('resize',()=>{if(typeof page==='undefined'||page!=='accompany'||!paLine?.segments.length)return;const narrow=paNarrow();if(narrow===paWasNarrow)return;paWasNarrow=narrow;const n=paShown;paShown=-1;paShow(Math.max(0,n));});
