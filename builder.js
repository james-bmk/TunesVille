'use strict';
// A degree-based progression editor: scale chords transpose with the key; custom chord symbols stay fixed.
const builderModes={
 major:{steps:[0,2,4,5,7,9,11],roman:['I','ii','iii','IV','V','vi','vii°'],tri:['','m','m','','','m','dim'],seven:['maj7','m7','m7','maj7','7','m7','m7b5'],presets:[['pop','I – V – vi – IV',[0,4,5,3]],['jazz','ii – V – I',[1,4,0]],['classic','I – IV – V – I',[0,3,4,0]],['soul','vi – IV – I – V',[5,3,0,4]],['ballad','I – vi – IV – V',[0,5,3,4]]]},
 minor:{steps:[0,2,3,5,7,8,10],roman:['i','ii°','III','iv','v','VI','VII'],tri:['m','dim','','m','m','',''],seven:['m7','m7b5','maj7','m7','m7','maj7','7'],presets:[['minorPop','i – VI – III – VII',[0,5,2,6]],['minorLoop','i – iv – v – i',[0,3,4,0]],['minorSoul','i – VII – VI – VII',[0,6,5,6]],['minorRise','i – iv – VII – III',[0,3,6,2]]]}
};
Object.assign(builderModes,{
 dorian:{steps:[0,2,3,5,7,9,10],roman:['i','ii','♭III','IV','v','vi°','♭VII'],tri:['m','m','','','m','dim',''],seven:['m7','m7','maj7','7','m7','m7b5','maj7'],presets:[['modal','i – IV – i – IV',[0,3,0,3]]]},
 phrygian:{steps:[0,1,3,5,7,8,10],roman:['i','♭II','♭III','iv','v°','♭VI','♭vii'],tri:['m','','','m','dim','','m'],seven:['m7','maj7','7','m7','m7b5','maj7','m7'],presets:[['modal','i – ♭II – i – ♭II',[0,1,0,1]]]},
 lydian:{steps:[0,2,4,6,7,9,11],roman:['I','II','iii','♯iv°','V','vi','vii'],tri:['','','m','dim','','m','m'],seven:['maj7','7','m7','m7b5','maj7','m7','m7'],presets:[['modal','I – II – I – II',[0,1,0,1]]]},
 mixolydian:{steps:[0,2,4,5,7,9,10],roman:['I','ii','iii°','IV','v','vi','♭VII'],tri:['','m','dim','','m','m',''],seven:['7','m7','m7b5','maj7','m7','m7','maj7'],presets:[['modal','I – ♭VII – IV – I',[0,6,3,0]]]},
 locrian:{steps:[0,1,3,5,6,8,10],roman:['i°','♭II','♭iii','iv','♭V','♭VI','♭vii'],tri:['dim','','m','m','','','m'],seven:['m7b5','maj7','m7','m7','maj7','7','m7'],presets:[['modal','i° – ♭II – i° – ♭II',[0,1,0,1]]]}
});
const builderDefault={key:0,mode:'major',voicing:'tri',bpm:90,beats:4,instrument:'piano',loop:true,metronome:false,title:'',items:[0,4,5,3].map(degree=>({degree}))};
// `beats` is the usual chord length; an item may carry its own `beats`, and `bass` (semitones above the root) on a scale chord.
// `meter` (beats per bar) is stored only once chosen; older data keeps the bar it was already played in.
const builderLengths=[.5,1,1.5,2,3,4,5,6,7,8,12,16],builderMeters=[2,3,4,5,6,7];
function builderCleanItem(x){
 if(!x)return null;
 const degree=Number.isInteger(x.degree)&&x.degree>=0&&x.degree<7;
 if(!degree&&!(typeof x.chord==='string'&&parseSongChord(x.chord)))return null;
 const item=degree?{degree:x.degree}:{chord:x.chord};
 if(builderLengths.includes(x.beats))item.beats=x.beats;
 if(degree&&Number.isInteger(x.bass)&&x.bass>0&&x.bass<12)item.bass=x.bass;
 return item;
}
let builder=structuredClone(builderDefault),builderActive=-1,builderPlaying=false,builderTimer=null,builderVoices=new Set(),builderMessage='';
function builderLoad(raw){
 let saved;try{saved=JSON.parse(raw)}catch{return false}
 if(!saved||!Array.isArray(saved.items))return false;
 builder={...builderDefault,...saved,key:Number.isInteger(saved.key)&&saved.key>=0&&saved.key<12?saved.key:0,mode:flOwn(builderModes,saved.mode)?saved.mode:'major',voicing:saved.voicing==='seven'?'seven':'tri',bpm:flNumber(saved.bpm,40,220,90),beats:[2,3,4,5,6,7,8].includes(saved.beats)?saved.beats:4,instrument:['piano','guitar','bass'].includes(saved.instrument)?saved.instrument:'piano',loop:flBool(saved.loop,true),metronome:flBool(saved.metronome,false),title:typeof saved.title==='string'?saved.title.slice(0,100):'',items:saved.items.map(builderCleanItem).filter(Boolean).slice(0,32)};
 if(!builderMeters.includes(builder.meter))delete builder.meter;
 return true;
}
try{builderLoad(localStorage.getItem('fretlab-builder-v1'))}catch{}
// The instrument follows this tab's workspace, so loading another tab's progression keeps it. The selected chord and
// the undo history belong to the replaced progression, so they are dropped.
const builderStore=flTabStore('fretlab-builder-v1',raw=>{
 const instrument=builder.instrument;if(!builderLoad(raw))return false;
 builder.instrument=instrument;builderStop(false);builderSel=null;builderHistory=[];
 builderMessage=bhT('Updated with changes from another tab.','Đã cập nhật theo thay đổi từ tab khác.');builderRender();return true;
});
function builderPersist(){try{if(!builderStore.write(JSON.stringify(builder)))toast('This changed in another tab. The latest version is shown; make your change again.')}catch{}}
function builderChordAt(degree){
 const mode=builderModes[builder.mode],key=rootNames[builder.key],letter=diatonicLetters[(diatonicLetters.indexOf(key[0])+degree)%7],pc=(builder.key+mode.steps[degree])%12,diff=(pc-naturalPitch[letter]+18)%12-6;
 const spelling=letter+(diff>0?'#'.repeat(diff):'b'.repeat(-diff)),fallback=rootNames[pc].replace('♯','#').replace('♭','b'),raw=(Math.abs(diff)<=1?spelling:fallback)+mode[builder.voicing][degree];
 return {raw,roman:mode.roman[degree],quality:parseSongChord(raw)};
}
const builderMeter=()=>builderMeters.includes(builder.meter)?builder.meter:({2:4,3:3,4:4,6:6,8:4}[builder.beats]||4);
const builderLength=item=>builderLengths.includes(item.beats)?item.beats:builder.beats;
function builderEntry(item){
 if(Number.isInteger(item.degree)){
  const entry=builderChordAt(item.degree);if(!item.bass)return entry;
  const c=entry.quality,pc=(c.pc+item.bass)%12;let name=c.pcs.includes(pc)?bhAscii(songSpell(c,pc)):'';
  if(!/^[A-G](#|b)?$/.test(name))name=bhAscii(songNames[pc]);
  const raw=entry.raw+'/'+name;return {raw,roman:entry.roman,quality:parseSongChord(raw)};
 }
 const quality=parseSongChord(item.chord);return {raw:quality?bhRaw(quality):item.chord,roman:'Custom chord',quality};
}
function builderKeyLabel(){return rootNames[builder.key]+(builder.mode==='minor'?'m':builder.mode==='major'?'':' '+cap(builder.mode))}

// ---------- Changes and undo ----------
// Session only: the selected chord, the picker and the undo history are never stored.
let builderSel=null,builderPicked={pc:0,q:'',bass:-1},builderHistory=[];
const builderSnapshot=()=>JSON.stringify({items:builder.items,key:builder.key,mode:builder.mode,voicing:builder.voicing,beats:builder.beats,meter:builder.meter??null});
function builderRender(){
 if(page!=='builder')return;
 const el=$('#view');if(!el)return;
 // Redrawing keeps keyboard focus on the same control.
 const focused=document.activeElement?.dataset?.bk||document.activeElement?.id;
 el.innerHTML=builderPage();
 if(focused&&/^[\w-]+$/.test(focused))(el.querySelector?.('[data-bk="'+focused+'"]')||el.querySelector?.('#'+focused))?.focus({preventScroll:true});
}
function builderChanged(){builderPersist();builderRender()}
function builderCommit(change,message=''){
 builderStop(false);const before=builderSnapshot();change();const after=builderSnapshot();
 if(before!==after){builderHistory.push({before,after});if(builderHistory.length>50)builderHistory.shift();}
 builderMessage=message;builderChanged();
}
// Undo only applies on top of the change it undoes, so it never overwrites work loaded from somewhere else.
function builderUndo(){
 const last=builderHistory.at(-1);if(!last)return;
 builderStop(false);
 if(builderSnapshot()!==last.after){builderHistory=[];builderMessage=bhT('The progression changed elsewhere, so there is nothing to undo.','Vòng hợp âm đã đổi ở nơi khác nên không có gì để hoàn tác.');builderRender();return;}
 builderHistory.pop();const {meter,...state}=JSON.parse(last.before);Object.assign(builder,state);
 if(meter===null)delete builder.meter;else builder.meter=meter;
 builderSel=null;builderMessage=bhT('Undone.','Đã hoàn tác.');builderChanged();
}
function builderSet(k,v){
 if(k==='instrument'||k==='bpm'){
  builderStop(false);builderMessage='';
  if(k==='bpm')builder.bpm=Math.min(220,Math.max(40,Number(v)||90));else if(['piano','guitar','bass'].includes(v))builder.instrument=v;
  builderChanged();return;
 }
 builderCommit(()=>{
  if(k==='key')builder.key=flNumber(v,0,11,builder.key,true);
  else if(k==='mode'&&flOwn(builderModes,v))builder.mode=v;
  else if(k==='voicing'&&['tri','seven'].includes(v))builder.voicing=v;
  else if(k==='beats'&&[2,3,4,5,6,7,8].includes(Number(v))){builder.meter=builderMeter();builder.beats=Number(v);}
  // A chord without its own length keeps filling one bar.
  else if(k==='meter'&&builderMeters.includes(Number(v)))builder.meter=builder.beats=Number(v);
 });
}
function builderToggle(k,v){builder[k]=!!v;builderPersist()}
function builderTitle(v){builder.title=String(v).slice(0,100);builderPersist()}
// Original starting points: [semitones above the key, quality, beats in 4/4, slash bass above the chord root].
const builderStarters=[
 ['g-pop',['Pop','Pop'],'major',[[0,'add9'],[4,'m'],[5,''],[7,'sus4',2],[7,'',2]]],
 ['g-rock',['Rock','Rock'],'major',[[0,'5'],[10,'5'],[5,'5'],[0,'5',2],[7,'5',2]]],
 ['g-ballad',['Ballad','Ballad'],'major',[[0,''],[7,'',4,4],[9,'m7'],[5,'maj7',2],[7,'sus4',2]]],
 ['g-blues',['12-bar blues','Blues 12 ô nhịp'],'major',[[0,'7',16],[5,'7',8],[0,'7',8],[7,'7'],[5,'7'],[0,'7'],[7,'7']]],
 ['g-jazz',['Jazz','Jazz'],'major',[[2,'m9'],[7,'13'],[0,'maj9'],[9,'7b9']]],
 ['g-rnb',['R&B','R&B'],'major',[[5,'maj7'],[4,'m7'],[2,'m9'],[7,'7sus4',2],[7,'9',2]]],
 ['g-neosoul',['Neo-soul','Neo-soul'],'major',[[0,'maj9'],[4,'7#9'],[9,'m11'],[7,'m9',2],[0,'13',2]]]
];
function builderPreset(id){
 const starter=builderStarters.find(x=>x[0]===id),p=builderModes[builder.mode].presets.find(x=>x[0]===id);
 if(starter)builderCommit(()=>{
  const [,,mode,chords]=starter;builder.mode=mode;builder.beats=4;delete builder.meter;builderSel=null;
  const key=bhKey();builder.items=chords.map(([step,q,beats=4,bass])=>{const pc=(builder.key+step)%12,item={chord:bhBuild(pc,q,bass===undefined?null:(pc+bass)%12,key)};if(beats!==4)item.beats=beats;return item;});
 },bhT('Preset loaded in this key. Undo brings the previous loop back.','Đã nạp mẫu theo tông này. Hoàn tác sẽ lấy lại vòng trước.'));
 else if(p)builderCommit(()=>{builder.items=p[2].map(degree=>({degree}));builderSel=null},bhT('Preset loaded.','Đã nạp mẫu.'));
}
// New chords go after the selected chord, or at the end.
function builderInsert(item){
 if(builder.items.length>=32){toast(bhT('Maximum 32 chords.','Tối đa 32 hợp âm.'));return;}
 builderCommit(()=>{const at=builderSel===null?builder.items.length:builderSel+1;builder.items.splice(at,0,item);if(builderSel!==null)builderSel=at;});
}
function builderAdd(degree){if(Number.isInteger(degree)&&degree>=0&&degree<7)builderInsert({degree});}
// A chord that is one of the key's own stays a scale chord, so it keeps following the key.
function builderItemFor(raw){
 const c=parseSongChord(raw);if(!c)return null;
 const degree=builderModes[builder.mode].roman.findIndex((_,i)=>builderChordAt(i).quality.label===c.label);
 return degree>=0?{degree}:{chord:bhRaw(c)};
}
function builderAddChord(raw){const item=builderItemFor(raw);if(item)builderInsert(item);}
function builderAddCustom(){
 const field=$('#builderCustom');const raw=formatChord(field?.value||'');
 if(!raw){builderMessage=bhT('Enter a supported chord, for example Fmaj7, C13 or G/B.','Hãy nhập hợp âm được hỗ trợ, ví dụ Fmaj7, C13 hoặc G/B.');const n=$('#builderMessage');if(n)n.textContent=builderMessage;return;}
 builderInsert({chord:raw});$('#builderCustom')?.focus();
}
function builderReplace(i,raw){
 const item=builderItemFor(raw),old=builder.items[i];if(!item||!old)return;
 builderCommit(()=>{if(old.beats)item.beats=old.beats;builder.items[i]=item;builderSel=i;},bhT('Chord replaced. Undo brings the old one back.','Đã thay hợp âm. Hoàn tác sẽ lấy lại hợp âm cũ.'));
}
function builderMove(i,delta){
 const j=i+delta;if(j<0||j>=builder.items.length||!builder.items[i])return;
 builderCommit(()=>{[builder.items[i],builder.items[j]]=[builder.items[j],builder.items[i]];if(builderSel===i)builderSel=j;else if(builderSel===j)builderSel=i;});
}
function builderDuplicate(i){
 if(!builder.items[i])return;if(builder.items.length>=32){toast(bhT('Maximum 32 chords.','Tối đa 32 hợp âm.'));return;}
 builderCommit(()=>{builder.items.splice(i+1,0,{...builder.items[i]});builderSel=i+1;});
}
function builderRemove(i){if(!builder.items[i])return;builderCommit(()=>{builder.items.splice(i,1);builderSel=null;})}
function builderClear(){if(builder.items.length&&!uiConfirm(bhT('Clear this progression?','Xóa vòng hợp âm này?')))return;builderCommit(()=>{builder.items=[];builderSel=null;})}
function builderSetLength(i,value){
 const item=builder.items[i],beats=Number(value);if(!item||value!==''&&!builderLengths.includes(beats))return;
 builderCommit(()=>{if(value==='')delete item.beats;else item.beats=beats;});
}
// -1 removes the slash bass; 0..11 is the note to put under the chord.
function builderSetBass(i,value){
 const item=builder.items[i],pc=Number(value);if(!item||!Number.isInteger(pc)||pc<-1||pc>11)return;
 builderCommit(()=>{
  const c=builderEntry(item).quality;
  if(Number.isInteger(item.degree)){const step=pc<0?0:(pc-c.pc+12)%12;if(step)item.bass=step;else delete item.bass;}
  else{const base=bhRaw(parseSongChord(item.chord.replace(/6\/9/,'69').split('/')[0]));item.chord=pc<0||pc===c.pc?base:bhAddBass(base,pc,bhKey());}
 });
}
// Moves the key and every chord together. Scale chords follow the key by themselves.
function builderTranspose(step){
 if(step!==1&&step!==-1)return;
 builderCommit(()=>{
  const chords=builder.items.map(x=>Number.isInteger(x.degree)?null:parseSongChord(x.chord));
  builder.key=(builder.key+step+12)%12;const key=bhKey();
  builder.items.forEach((x,i)=>{const c=chords[i];if(c)x.chord=bhBuild((c.pc+step+12)%12,c.q,c.bass===c.pc?null:(c.bass+step+12)%12,key);});
 });
}
function builderSelect(i){
 builderStop(false);builderSel=i!==null&&builder.items[i]?i:null;builderRender();
}
function builderPick(field,value){
 const n=Number(value);
 if(field==='pc'&&Number.isInteger(n)&&n>=0&&n<12)builderPicked.pc=n;
 else if(field==='q'&&flOwn(cpQualities,value))builderPicked.q=value;
 else if(field==='bass'&&Number.isInteger(n)&&n>=-1&&n<12)builderPicked.bass=n;
 builderStop(false);builderRender();
}
const builderPickedRaw=()=>bhBuild(builderPicked.pc,builderPicked.q,builderPicked.bass<0?null:builderPicked.bass,bhKey());

// ---------- Sound ----------
let builderRun=null,builderClicks=new Set(),builderHearing=false,builderHearTimer=null;
function builderStopAudio(){for(const voice of builderVoices){try{voice()}catch{}}builderVoices.clear();builderClicks.forEach(c=>c.stop());builderClicks.clear();}
function builderStop(update=true){
 if(builderTimer!==null){clearTimeout(builderTimer);builderTimer=null;}
 if(builderHearTimer!==null){clearTimeout(builderHearTimer);builderHearTimer=null;}
 builderHearing=false;builderPlaying=false;builderActive=-1;builderRun=null;builderStopAudio();
 if(update&&page==='builder')builderRender();
}
function builderPitchList(c){
 if(builder.instrument==='bass')return [36+(c.bass+12-0)%12];
 if(builder.instrument==='guitar'){
  const shape=songGuitarVoicings(c)[0];
  if(shape)return shape.positions.map((f,s)=>f<0?null:tuning.guitar[s]+f).filter(m=>m!==null);
 }
 const r=48+c.pc,tones=c.ints.map(i=>r+i);
 if(c.bass!==c.pc){let note=36+c.bass;while(note>=tones[0])note-=12;tones.unshift(note)}
 return tones;
}
function builderSound(c,dur,when){
 const pitches=builderPitchList(c);
 try{
  const a=audio(),t=when??a.currentTime;
  pitches.forEach((m,index)=>{
   const delay=builder.instrument==='guitar'?index*.018:0,start=t+delay,g=a.createGain();g.connect(a.destination);
   const volume=(builder.instrument==='bass'?.21:.15)/Math.sqrt(pitches.length);
   const length=Math.max(.17,dur-delay);g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(volume,start+.018);g.gain.exponentialRampToValueAtTime(volume*.3,start+Math.min(.2,length*.5));g.gain.exponentialRampToValueAtTime(.0001,start+length);
   const oscillators=[];let remaining=3;
   for(let h=1;h<=3;h++){const o=a.createOscillator(),harm=a.createGain();o.type='sine';o.frequency.value=440*2**((m-69)/12)*h;harm.gain.value=[1,.26,.09][h-1];o.connect(harm).connect(g);o.start(start);o.stop(start+length+.04);oscillators.push(o);o.onended=()=>{o.disconnect();harm.disconnect();if(--remaining===0){g.disconnect();builderVoices.delete(stop)}};}
   const stop=()=>{const now=a.currentTime;
    // A note still waiting to start is dropped outright.
    if(start>now){g.disconnect();oscillators.forEach(o=>{try{o.stop(now)}catch{}});return;}
    g.gain.cancelScheduledValues(now);g.gain.setTargetAtTime(.0001,now,.015);oscillators.forEach(o=>{try{o.stop(now+.05)}catch{}})};
   builderVoices.add(stop);
  });
 }catch{toast(bhT('Audio is not available in this browser.','Trình duyệt này không phát được âm thanh.'))}
}
// Plays chords one after another, for previews and for hearing a substitute in context.
function builderHear(...raws){
 builderStop(false);const chords=raws.map(parseSongChord).filter(Boolean);
 if(!chords.length){builderPaint(0);return;}
 let now=0;try{now=audio().currentTime}catch{}
 chords.forEach((c,i)=>builderSound(c,1.15,now+.05+i*1.1));
 builderAudition(.05+(chords.length-1)*1.1+1.2);
}
// Stop stays available while a preview sounds; the controls return to rest when it ends.
function builderAudition(seconds){
 builderHearing=true;builderPaint(0);
 builderHearTimer=setTimeout(()=>{builderStop(false);builderPaint(0)},seconds*1000);
}
const builderClock=()=>{try{return audio().currentTime}catch{return Date.now()/1000}};
function builderPaint(beat){
 document.querySelectorAll('[data-builder-index]').forEach(el=>el.classList.toggle('active',Number(el.dataset.builderIndex)===builderActive));
 const play=$('#builderPlay'),stop=$('#builderStop'),now=$('#builderNow');
 if(play)play.textContent=builderPlaying?bhT('Stop playback','Dừng phát'):bhT('Play progression','Phát vòng hợp âm');
 if(stop)stop.disabled=builderActive<0&&!builderPlaying&&!builderHearing;
 const item=builder.items[builderActive],e=item&&builderEntry(item);
 if(now)now.textContent=e?(e.quality.label+' · '+(beat?bhT('Beat ','Phách ')+beat+'/'+builderLength(item)+' · ':'')+e.quality.pcs.map(pc=>songSpell(e.quality,pc)).join(' · ')):bhT('Ready to play','Sẵn sàng phát');
}
function builderPreview(i){
 const item=builder.items[i];if(!item)return;builderStop(false);builderSel=i;builderRender();builderActive=i;builderSound(builderEntry(item).quality,1.3);builderAudition(1.4);
}
// The Play Along timing engine on the audio clock: ticks, a short look-ahead and one timer.
function builderPlay(){
 if(builderPlaying){builderStop();return;}if(!builder.items.length)return;
 builderStop(false);
 // Warm the cached guitar voicings before starting a timed loop.
 if(builder.instrument==='guitar')builder.items.forEach(x=>builderPitchList(builderEntry(x).quality));
 const line={meter:builderMeter(),total:0},queue=[],spans=[];
 builder.items.forEach((x,n)=>{const ticks=Math.round(builderLength(x)*bsBeat);queue.push({at:line.total,n});spans.push([line.total,ticks]);line.total+=ticks;});
 builderRun={...bsNewRun(line,queue,{bpm:builder.bpm,position:0,countIn:false,now:builderClock()}),spans,beat:0,meter:line.meter,click:0};
 builderPlaying=true;builderActive=0;builderPaint(1);builderPump();
}
function builderPump(){
 if(!builderPlaying||page!=='builder'){builderStop(false);return;}
 const run=builderRun,now=builderClock();
 for(const c of builderClicks)if(c.when<now-1)builderClicks.delete(c);
 bsDue(run,now,builder.loop,(q,when)=>builderSound(builderEntry(builder.items[q.n]).quality,run.spans[q.n][1]*run.spt*.98,when));
 // The click counts beats on its own, so a loop that ends mid-beat or mid-bar never bends it.
 for(const end=builder.loop?Infinity:(run.pass+1)*run.total;run.click*bsBeat<end;run.click++){
  const when=run.origin+run.click*bsBeat*run.spt;if(!(when<=now+bsAhead))break;
  if(builder.metronome&&when>=now-.05){const stop=clickSound(run.click%run.meter===0,when);if(stop)builderClicks.add({stop,when});}
 }
 const passed=(now-run.origin)/run.spt;
 if(!builder.loop&&run.index>=run.queue.length&&passed>=(run.pass+1)*run.total){builderStop();return;}
 if(passed>=0){
  const at=passed%run.total,n=run.spans.findIndex(([start,ticks])=>at>=start&&at<start+ticks),beat=n<0?0:Math.floor((at-run.spans[n][0])/bsBeat)+1;
  if(n>=0&&(n!==builderActive||beat!==run.beat)){builderActive=n;run.beat=beat;builderPaint(beat);}
 }
 builderTimer=setTimeout(builderPump,bsStep);
}

// ---------- Songbook ----------
// The progression as bars. Chords in a bar share it equally in a chord sheet, so an uneven bar repeats
// each chord once per beat (or half beat) to keep its length. A short last bar holds its last chord.
function builderBars(){
 const meter=builderMeter(),bars=[];let room=0;
 builder.items.forEach(x=>{const raw=builderEntry(x).raw;let left=builderLength(x);while(left>0){if(!room){bars.push([]);room=meter}const take=Math.min(left,room);bars.at(-1).push([raw,take]);left-=take;room-=take;}});
 if(room)bars.at(-1).at(-1)[1]+=room;
 return {padded:room,bars:bars.map(bar=>{
  const split=bsSplit(bar.length,meter),lengths=bar.map(x=>x[1]);
  if(split&&lengths.every((v,i)=>v===lengths[0]&&v===split[i]))return bar.map(x=>x[0]);
  const unit=lengths.every(Number.isInteger)?1:.5;return bar.flatMap(([raw,v])=>Array(v/unit).fill(raw));
 })};
}
// Solo Builder writes 4/4 with at most four equal chords in a bar; null when this progression does not fit.
function builderSoloBars(){
 if(builderMeter()!==4||!builder.items.length)return null;
 const {bars}=builderBars();return bars.every(b=>b.length<=4)?bars.map(b=>b.join(' ')):null;
}
function builderSaveSong(){
 if(!builder.items.length)return;
 const name=builder.title.trim()||builderKeyLabel()+' progression',meter=builderMeter(),{bars,padded}=builderBars();
 const rows=[];for(let i=0;i<bars.length;i+=4)rows.push('| '+bars.slice(i,i+4).map(b=>b.join(' ')).join(' | ')+' |');
 const whole=builder.items.every(x=>builderLength(x)===meter);
 const id='progression-'+Date.now().toString(36),song={id,title:name,artist:'TunesVille progression',key:(rootNames[builder.key]+(['minor','dorian','phrygian','locrian'].includes(builder.mode)?'m':'')).replace('♯','#').replace('♭','b'),bpm:builder.bpm,beats:meter,level:'Custom',style:'My song',description:'Created in Progression builder. '+(whole?'Each chord lasts one bar.':'Chord lengths follow the bar lines.'),chart:'# Progression\n'+rows.join('\n')};
 songbookSync();userSongs.push(song);if(!songPersist()){userSongs.pop();return;}
 builderStop(false);songInstrument=builder.instrument;go('songs');openSong(id);
 toast(bhT('Progression saved to Songs.','Đã lưu vòng hợp âm vào Bài hát.')+(padded?' '+bhT('The last chord fills its bar.','Hợp âm cuối được giữ cho đủ ô nhịp.'):''));
}

// ---------- View ----------
const bhButton=(label,fn,bk,kind='secondary',attrs='')=>'<button type="button" class="btn '+kind+'" data-bk="'+bk+'" onclick="'+fn+'" '+attrs+'>'+label+'</button>';
const bhField=(id,label,fn,options)=>'<div class="field"><label for="'+id+'">'+label+'</label><select id="'+id+'" data-bk="'+id+'" onchange="'+fn+'">'+options+'</select></div>';
const bhNotes=c=>c.pcs.map(pc=>songSpell(c,pc)).join(' · ')+(c.pcs.includes(c.bass)?'':' · '+bhT('bass ','bass ')+c.bassName);
const bhBeats=n=>n+' '+bhT(n===1?'beat':'beats','phách');
// The chords on either side of a chord, wrapping round when the progression loops.
function builderNeighbour(i,step){
 const n=builder.items.length,j=i+step;if(j>=0&&j<n)return builderEntry(builder.items[j]).quality;
 return builder.loop&&n>1?builderEntry(builder.items[(j+n)%n]).quality:null;
}
function builderSuggestionRow(item,group,i){
 const c=parseSongChord(item.raw),name=escapeHTML(c.label),raw=escapeHTML(item.raw);
 return '<li class="bld-suggestion"><div class="bld-suggestion-name"><strong>'+name+'</strong><span class="bld-roman">'+escapeHTML(item.roman)+'</span></div><p>'+escapeHTML(bhT(...item.why))+'</p>'+
 '<div class="bld-suggestion-actions">'+bhButton('▶',"builderHear('"+raw+"')",group+'-hear-'+i,'ghost',' aria-label="'+escapeHTML(bhT('Hear ','Nghe ')+c.label)+'"')+bhButton('+',"builderAddChord('"+raw+"')",group+'-add-'+i,'secondary',' aria-label="'+escapeHTML(bhT('Add ','Thêm ')+c.label)+'"')+'</div></li>';
}
const builderSuggestionList=(items,group)=>items.length?'<ul class="bld-suggestions">'+items.map((x,i)=>builderSuggestionRow(x,group,i)).join('')+'</ul>':'<p class="small">'+bhT('Nothing to add here for this chord.','Không có gợi ý thêm cho hợp âm này.')+'</p>';
function builderSuggestionsView(key){
 const at=builderSel??builder.items.length-1,prev=builder.items[at]?builderEntry(builder.items[at]).quality:null,s=bhSuggest(prev,key);
 const context=!prev?bhT('Ideas for a first chord.','Gợi ý hợp âm mở đầu.'):bhT('Ideas to follow ','Gợi ý sau ')+escapeHTML(prev.label)+' ('+bhT('chord ','hợp âm ')+(at+1)+').';
 return '<h2>'+bhT('Suggested next chords','Gợi ý hợp âm tiếp theo')+'</h2><p class="small">'+context+' '+bhT('Options, not rules.','Chỉ là gợi ý, không phải quy tắc.')+'</p>'+
 (builderSel===null?'':bhButton(bhT('Add at the end instead','Thêm vào cuối'),'builderSelect(null)','bh-end','ghost smallbtn'))+
 '<h3 class="bld-group">'+bhT('Safe: chords of the key','An toàn: hợp âm trong tông')+'</h3>'+builderSuggestionList(s.safe,'safe')+
 fold('builder-colour',bhT('Colourful: extended chords and substitutions','Nhiều màu: hợp âm mở rộng và thay thế'),builderSuggestionList(s.colour,'colour'))+
 fold('builder-bold',bhT('Adventurous: borrowed, secondary dominant, tritone','Phá cách: vay mượn, át phụ, ba cung'),builderSuggestionList(s.bold,'bold'));
}
const builderGroups=[[['Basic','Cơ bản'],['','m','dim','aug','5']],[['Suspended','Treo'],['sus2','sus4','7sus4']],[['Sixth','Sáu'],['6','m6','69']],[['Seventh','Bảy'],['7','maj7','m7','mmaj7','m7b5','dim7']],[['Added notes','Thêm nốt'],['add9','madd9','add11']],[['Extensions','Mở rộng'],['9','maj9','m9','7b9','7#9','11','m11','13','maj13','m13']]];
function builderPickerView(){
 const raw=builderPickedRaw(),c=parseSongChord(raw),chip=(label,field,value,on,bk,extra='')=>'<button type="button" class="bld-chip" data-bk="'+bk+'" aria-pressed="'+on+'" onclick="builderPick(\''+field+'\',\''+value+'\')"'+extra+'>'+escapeHTML(label)+'</button>';
 return '<p class="small">'+bhT('Tap a root, then a chord type. No typing needed.','Chạm nốt gốc rồi chọn loại hợp âm. Không cần gõ.')+'</p>'+
 '<div class="bld-chips" role="group" aria-label="'+bhT('Chord root','Nốt gốc')+'">'+songNames.map((n,pc)=>chip(n,'pc',pc,pc===builderPicked.pc,'bh-root-'+pc)).join('')+'</div>'+
 builderGroups.map(([label,list],g)=>'<h3 class="bld-group">'+bhT(...label)+'</h3><div class="bld-chips">'+list.map((q,i)=>chip(q===''?bhT('major','trưởng'):songQualitySuffix(q),'q',q,q===builderPicked.q,'bh-q-'+g+'-'+i,' title="'+escapeHTML(cpQName(q))+'"')).join('')+'</div>').join('')+
 bhField('builderPickBass',bhT('Slash bass (lowest note)','Bass slash (nốt trầm nhất)'),"builderPick('bass',this.value)",opts([[-1,bhT('Chord root','Nốt gốc')],...songNames.map((n,i)=>[i,n])],builderPicked.bass))+
 '<p class="bld-picked" role="status"><strong>'+escapeHTML(c.label)+'</strong> · '+escapeHTML(cpQName(c.q))+'<br><span class="small">'+escapeHTML(bhNotes(c))+'</span></p>'+
 '<div class="bld-row">'+bhButton(bhT('Hear','Nghe'),"builderHear('"+escapeHTML(raw)+"')",'bh-pick-hear','ghost')+bhButton(bhT('Add chord','Thêm hợp âm'),"builderAddChord('"+escapeHTML(raw)+"')",'bh-pick-add','')+
 (builderSel===null?'':bhButton(bhT('Replace chord ','Thay hợp âm ')+(builderSel+1),"builderReplace("+builderSel+",'"+escapeHTML(raw)+"')",'bh-pick-replace'))+'</div>';
}
function builderAnalysisView(i,c,next,key){
 const roman=bhRomanIn(c,next,key),fn=bhFunction(c,next,key),outside=bhOutside(c,key),row=(label,value)=>'<dt>'+label+'</dt><dd>'+value+'</dd>';
 let roles=key.modal?[]:ciContext(c,key).roles;
 return '<dl class="bld-facts">'+row(bhT('Notes','Các nốt'),escapeHTML(bhNotes(c)))+row(bhT('Formula','Công thức'),escapeHTML(c.labels.join(' – '))+(c.bass===c.pc?'':' · '+bhT('over ','trên bass ')+escapeHTML(c.bassName)))+
 row(bhT('Roman numeral in ','Số La Mã trong ')+escapeHTML(key.name),escapeHTML(roman))+row(bhT('Possible function','Chức năng có thể'),escapeHTML(bhT(...fn.label)))+
 row(bhT('In the key?','Trong tông?'),outside.length?bhT('Non-diatonic. Outside notes: ','Ngoài tông (non-diatonic). Nốt ngoài: ')+escapeHTML(outside.join(' ')):bhT('Diatonic: every note belongs to the key.','Diatonic: mọi nốt đều thuộc tông.'))+'</dl>'+
 (roles.length?'<p class="small">'+bhT('Possible roles: ','Vai trò có thể: ')+escapeHTML(roles.join('; '))+'.</p>':'')+
 (next?'<p><b>'+bhT('Voice leading to ','Dẫn bè sang ')+escapeHTML(next.label)+'</b></p><ul>'+bhVoiceText(c,next).map(x=>'<li>'+escapeHTML(x)+'</li>').join('')+'</ul>':'');
}
function builderSubstitutionView(i,c,next,key){
 const list=bhSubstitutions(c,next,key),prev=builderNeighbour(i,-1);
 return Object.entries(bhSubGroups).map(([group,label])=>{
  const items=list.filter(x=>x.group===group);if(!items.length)return '';
  return '<h3 class="bld-group">'+bhT(...label)+'</h3><ul class="bld-subs">'+items.map((x,n)=>{
   const raw=escapeHTML(x.raw),kept=c.pcs.filter(p=>x.chord.pcs.includes(p)),bk='sub-'+group+'-'+n,context=[prev&&bhRaw(prev),x.raw,next&&bhRaw(next)].filter(Boolean).map(r=>"'"+escapeHTML(r)+"'").join(',');
   return '<li><div class="bld-suggestion-name"><strong>'+escapeHTML(x.chord.label)+'</strong><span class="bld-roman">'+escapeHTML(bhRomanIn(x.chord,next,key))+'</span></div>'+
   '<p class="small">'+bhT('Stays: ','Giữ: ')+escapeHTML(kept.length?ciNames(c,kept):bhT('no shared notes','không có nốt chung'))+'<br>'+bhT('Changes: ','Đổi: ')+escapeHTML(ciDiffText(c,x.chord).join(' '))+'</p>'+
   '<p>'+escapeHTML(bhT(...x.why))+(x.outside.length?' '+bhT('Notes outside the key: ','Nốt ngoài tông: ')+escapeHTML(x.outside.join(' '))+'.':'')+'</p>'+
   '<div class="bld-row">'+bhButton(bhT('Hear','Nghe'),"builderHear('"+raw+"')",bk+'-hear','ghost smallbtn')+bhButton(bhT('In context','Trong ngữ cảnh'),'builderHear('+context+')',bk+'-context','ghost smallbtn')+bhButton(bhT('Apply','Áp dụng'),"builderReplace("+i+",'"+raw+"')",bk+'-apply','secondary smallbtn',' aria-label="'+escapeHTML(bhT('Replace with ','Thay bằng ')+x.chord.label)+'"')+'</div></li>';
  }).join('')+'</ul>';
 }).join('');
}
function builderSelectedView(key){
 const i=builderSel;
 if(i===null)return builder.items.length?'<p class="small bld-hint">'+bhT('Tap a chord to hear it, see what it does, swap it or change its length.','Chạm một hợp âm để nghe, xem vai trò, thay hoặc đổi độ dài.')+'</p>':'';
 const item=builder.items[i],c=builderEntry(item).quality,next=builderNeighbour(i,1),fn=bhFunction(c,next,key);
 const bassValue=c.bass===c.pc?-1:c.bass;
 return '<div class="bld-selected"><h3>'+bhT('Chord ','Hợp âm ')+(i+1)+': '+escapeHTML(c.label)+' <span class="bld-roman">'+escapeHTML(bhRomanIn(c,next,key))+'</span></h3>'+
 '<p><b>'+escapeHTML(bhT(...fn.label))+'.</b> '+escapeHTML(bhT(...fn.why))+'</p><p>'+escapeHTML(bhTension(c,next,key))+'</p>'+
 fold('builder-analysis',bhT('Chord analysis','Phân tích hợp âm'),builderAnalysisView(i,c,next,key))+
 fold('builder-subs',bhT('Substitutions','Thay thế hợp âm'),builderSubstitutionView(i,c,next,key))+
 fold('builder-shape',bhT('Length and slash bass','Độ dài và bass slash'),'<div class="bld-fields">'+
  bhField('builderLength',bhT('Length of this chord','Độ dài hợp âm này'),'builderSetLength('+i+',this.value)',opts([['',bhT('Usual','Mặc định')+' ('+bhBeats(builder.beats)+')'],...builderLengths.map(n=>[n,bhBeats(n)])],item.beats??''))+
  bhField('builderBass',bhT('Slash bass (lowest note)','Bass slash (nốt trầm nhất)'),'builderSetBass('+i+',this.value)',opts([[-1,bhT('Chord root','Nốt gốc')],...songNames.map((n,pc)=>[pc,n])],bassValue))+'</div>')+'</div>';
}
function builderPage(){
 if(builderSel!==null&&!builder.items[builderSel])builderSel=null;
 const key=bhKey(),entries=builder.items.map(builderEntry),meter=builderMeter(),lengths=builder.items.map(builderLength),total=lengths.reduce((a,b)=>a+b,0),seconds=total*60/builder.bpm;
 let at=0;const places=lengths.map(n=>{const place={bar:Math.floor(at/meter)+1,beat:at%meter+1};at+=n;return place;});
 const playing=entries[builderActive],padded=total%meter?meter-total%meter:0,uneven=lengths.some(n=>n!==meter),custom=builder.items.some(x=>!Number.isInteger(x.degree)),solo=builderSoloBars(),none=entries.length?'':'disabled';
 return `<div class="bld-content">${heading('',bhT('Progressions','Vòng hợp âm'),bhT('Pick a key, tap chords to build a loop, then press play.','Chọn tông, chạm hợp âm để tạo vòng, rồi bấm phát.'))}
 <div class="builder-layout">
 <section class="card bld-key"><div class="bld-fields">${bhField('builderKey',bhT('Key','Tông'),"builderSet('key',this.value)",opts(rootNames.map((n,i)=>[i,n]),builder.key))}${bhField('builderMode',bhT('Mode','Điệu thức'),"builderSet('mode',this.value)",opts(Object.entries(bhModeNames).map(([m,n])=>[m,bhT(...n)]),builder.mode))}</div>
 ${custom?'<p class="small">'+bhT('Scale chords follow the key. Other chords stay as written; use Transpose to move everything.','Hợp âm theo bậc sẽ đổi theo tông. Hợp âm khác giữ nguyên; dùng Chuyển tông để dời tất cả.')+'</p>':''}</section>
 <section class="card builder-arrange"><div class="section-title"><h2>${bhT('Your progression','Vòng hợp âm của bạn')}</h2><div class="bld-row">${bhButton(bhT('Undo','Hoàn tác'),'builderUndo()','bh-undo','ghost smallbtn',builderHistory.length?'':'disabled')}${bhButton(bhT('Clear','Xóa hết'),'builderClear()','bh-clear','ghost smallbtn',none)}</div></div>
 <div class="builder-count">${entries.length} / 32 ${bhT('chords','hợp âm')} · ${Math.ceil(total/meter)} ${bhT('bars','ô nhịp')} · ${Math.round(seconds)} ${bhT('sec','giây')}</div>
 <div class="builder-sequence">${entries.length?entries.map((e,i)=>{const c=e.quality,roman=bhRomanIn(c,builderNeighbour(i,1),key),label=escapeHTML(c.label);return `<div class="builder-slot ${builderActive===i?'active':''} ${builderSel===i?'selected':''}" data-builder-index="${i}"><button type="button" class="builder-slot-note" data-bk="slot-${i}" aria-pressed="${builderSel===i}" onclick="builderPreview(${i})" aria-label="${escapeHTML(bhT('Select and hear ','Chọn và nghe ')+c.label+', '+bhT('bar ','ô nhịp ')+places[i].bar+', '+bhBeats(lengths[i]))}"><small>${bhT('Bar ','Ô ')}${places[i].bar} · ${bhBeats(lengths[i])}</small><strong>${label}</strong><span class="bld-roman">${escapeHTML(roman)}</span><span>${escapeHTML(bhNotes(c))}</span></button><div class="builder-slot-tools">${[['‹',`builderMove(${i},-1)`,bhT('Move earlier','Chuyển lên trước'),i===0,'earlier'],['›',`builderMove(${i},1)`,bhT('Move later','Chuyển ra sau'),i===entries.length-1,'later'],['⧉',`builderDuplicate(${i})`,bhT('Duplicate','Nhân đôi'),entries.length>=32,'copy'],['×',`builderRemove(${i})`,bhT('Remove','Xóa'),false,'remove']].map(([text,fn,name,off,id])=>`<button type="button" data-bk="${id}-${i}" onclick="${fn}" aria-label="${escapeHTML(name+' '+c.label)}" title="${escapeHTML(name)}" ${off?'disabled':''}>${text}</button>`).join('')}</div></div>`}).join(''):'<div class="builder-empty">'+bhT('Add a suggested chord or load a preset to start your loop.','Thêm một hợp âm gợi ý hoặc nạp mẫu để bắt đầu.')+'</div>'}</div>
 <div class="builder-transport">
 <div class="builder-play-actions"><button type="button" class="btn" id="builderPlay" onclick="builderPlay()" ${none}>${builderPlaying?bhT('Stop playback','Dừng phát'):bhT('Play progression','Phát vòng hợp âm')}</button><button type="button" id="builderStop" class="btn secondary" onclick="builderStop()" ${builderPlaying||builderHearing||builderActive>=0?'':'disabled'}>${bhT('Stop','Dừng')}</button></div>
 <div class="builder-now" id="builderNow" role="status">${playing?escapeHTML(playing.quality.label+' · '+bhNotes(playing.quality)):bhT('Ready to play','Sẵn sàng phát')}</div>
 <div class="builder-transport-settings"><div class="field"><label for="builderBpm">${bhT('Tempo (BPM)','Nhịp độ (BPM)')}</label><input type="number" min="40" max="220" id="builderBpm" data-bk="builderBpm" value="${builder.bpm}" onchange="builderSet('bpm',this.value)"></div>${bhField('builderMeter',bhT('Beats per bar','Số phách mỗi ô nhịp'),"builderSet('meter',this.value)",opts(builderMeters,meter))}${bhField('builderInstrument',bhT('Instrument sound','Âm nhạc cụ'),"builderSet('instrument',this.value)",opts([['piano','Piano'],['guitar','Guitar'],['bass',bhT('Bass (root notes)','Bass (nốt gốc)')]],builder.instrument))}</div>
 <div class="builder-checks"><label><input type="checkbox" ${builder.loop?'checked':''} onchange="builderToggle('loop',this.checked)"> ${bhT('Loop','Lặp lại')}</label><label><input type="checkbox" ${builder.metronome?'checked':''} onchange="builderToggle('metronome',this.checked)"> ${bhT('Metronome click','Gõ nhịp (metronome)')}</label></div>${padded?'<p class="small">'+bhT('This progression does not end on a bar line. Looped, it restarts mid-bar while the click keeps steady time.','Vòng này không kết thúc đúng vạch nhịp. Khi lặp, nó bắt đầu lại giữa ô nhịp còn tiếng gõ vẫn giữ đều.')+'</p>':''}</div>
 ${builderSelectedView(key)}
 ${fold('builder-timing',bhT('Detailed timing and transpose','Nhịp chi tiết và chuyển tông'),'<div class="bld-fields">'+bhField('builderBeats',bhT('Usual chord length (beats)','Độ dài hợp âm mặc định (phách)'),"builderSet('beats',this.value)",opts([...new Set([2,3,4,6,8,builder.beats])].sort((a,b)=>a-b),builder.beats))+'</div><p class="small">'+bhT('Choose 2 with a 4-beat bar to fit two chords in each bar. A single chord can have its own length under "Length and slash bass".','Chọn 2 với ô 4 phách để mỗi ô có hai hợp âm. Từng hợp âm có thể đặt độ dài riêng ở mục "Độ dài và bass slash".')+'</p><div class="bld-row">'+bhButton(bhT('Transpose down ½','Hạ ½ cung'),'builderTranspose(-1)','bh-down','ghost')+bhButton(bhT('Transpose up ½','Nâng ½ cung'),'builderTranspose(1)','bh-up','ghost')+'</div>')}
 <p id="builderMessage" class="feedback" role="status">${escapeHTML(builderMessage)}</p></section>
 <section class="card builder-palette">${builderSuggestionsView(key)}
 ${fold('builder-picker',bhT('Add any chord (extended harmony)','Thêm hợp âm bất kỳ (hòa âm mở rộng)'),builderPickerView())}
 ${fold('builder-presets',bhT('Start from a preset','Bắt đầu từ mẫu'),'<h3 class="bld-group">'+bhT('Styles (original examples)','Phong cách (ví dụ tự soạn)')+'</h3><div class="builder-presets">'+builderStarters.map(([id,name])=>bhButton(escapeHTML(bhT(...name)),"builderPreset('"+id+"')",id,'ghost smallbtn')).join('')+'</div><h3 class="bld-group">'+bhT('In this key','Trong tông này')+'</h3><div class="builder-presets">'+builderModes[builder.mode].presets.map(p=>bhButton(p[1],"builderPreset('"+p[0]+"')",'preset-'+p[0],'ghost smallbtn')).join('')+'</div><p class="small">'+bhT('A preset replaces the loop. Undo brings it back.','Mẫu sẽ thay vòng hiện tại. Hoàn tác để lấy lại.')+'</p>')}
 ${fold('builder-custom',bhT('Chord type and typed chords','Loại hợp âm và tự nhập'),`${bhField('builderVoicing',bhT('Scale chords as','Hợp âm theo bậc là'),"builderSet('voicing',this.value)",opts([['tri',bhT('Triads (3 notes)','Hợp âm ba (3 nốt)')],['seven',bhT('Seventh chords (4 notes)','Hợp âm bảy (4 nốt)')]],builder.voicing))}
 <div class="builder-inline field"><label for="builderCustom">${bhT('Type a chord','Nhập hợp âm')}</label><div class="builder-input-row"><input type="text" id="builderCustom" maxlength="30" placeholder="${bhT('e.g. Bbmaj7, C13, G/B','vd. Bbmaj7, C13, G/B')}" onkeydown="if(event.key==='Enter'){event.preventDefault();builderAddCustom()}"><button type="button" class="btn secondary" onclick="builderAddCustom()">${bhT('Add chord','Thêm hợp âm')}</button></div></div>`)}</section>
 <section class="card bld-share">
 <div class="builder-save"><div class="field"><label for="builderTitle">${bhT('Progression name','Tên vòng hợp âm')}</label><input maxlength="100" id="builderTitle" data-bk="builderTitle" value="${escapeHTML(builder.title)}" oninput="builderTitle(this.value)" placeholder="${bhT('e.g. My first jazz loop','vd. Vòng jazz đầu tiên')}"></div><button type="button" class="btn secondary" onclick="builderSaveSong()" ${none}>${bhT('Save to Songs','Lưu vào Bài hát')}</button><p class="small">${bhT('Open the saved song to practise the chord shapes on guitar, bass or piano.','Mở bài đã lưu để tập thế bấm trên guitar, bass hoặc piano.')}${padded?' '+bhT('The last bar is short, so the song holds its last chord for '+bhBeats(padded)+' more.','Ô cuối còn thiếu nên bài hát giữ hợp âm cuối thêm '+bhBeats(padded)+'.'):''}</p></div>
 <div class="actions">${bhButton(bhT('Explore key relationships','Khám phá quan hệ tông'),'theoryFromBuilder()','bh-theory','ghost')}${bhButton(bhT('Accompany on piano','Đệm bằng piano'),'paFromBuilder()','bh-piano','ghost',none)}${bhButton(bhT('Play along on bass','Chơi cùng bằng bass'),'bsFromBuilder()','bh-bass','ghost',none)}${bhButton(bhT('Build bass fills','Tạo bass fill'),'bfFromBuilder()','bh-fill','ghost',entries.length<2?'disabled':'')}<button class="btn ghost" type="button" onclick="gsSoloFromBuilder()" ${solo?'':'disabled'}>${bhT('Build a guitar solo','Tạo câu solo guitar')}</button></div>
 ${meter===4?solo||!entries.length?'':'<p class="small">'+bhT(...sbBuilderSplit)+'</p>':'<p class="small">'+bhT(...sbBuilderMeter)+'</p>'}${uneven&&entries.length>1?'<p class="small">'+bhT('Bass fills use one bar per chord, so chord lengths are not carried over to them.','Bass fill dùng mỗi hợp âm một ô nhịp nên không giữ độ dài hợp âm.')+'</p>':''}</section>
 </div></div>`;
}
