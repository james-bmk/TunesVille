'use strict';
// Guitar Accompaniment: strumming and fingerpicking patterns under a song, a progression or typed chords.
// Chords, timing and the audio-clock transport come from Play Along (bsRead, bsNewRun, bsDue), chord
// shapes from Chord positions (gpPlan) and sound from playNote. Bilingual text lives here (gsT);
// vi.js skips .ga-content. Time uses 12 ticks per beat (bsBeat).
const gaKey='fretlab-guitar-accompany-v1',gaMaxEdits=60;
const gaGenres={pop:['Pop','Pop'],ballad:['Ballad','Ballad'],rock:['Rock','Rock'],indie:['Indie','Indie'],funk:['Funk','Funk'],rnb:['R&B','R&B'],acoustic:['Acoustic fingerpicking','Rải ngón acoustic']};
// Strum cells: d/u = down/up stroke, capital = accent, x = muted stroke, p/P = palm-muted downstroke.
const gaStrumCells=['.','d','D','u','U','x','p','P','r'];
// Picking cells: B = the chord's bass string, b = the second bass string, 1–3 = the highest sounding
// strings (1 is the highest). "." lets the strings ring and "r" stops them.
const gaPickCells=['.','B','b','3','2','1','B1','B2','b1','b2','r'];
const gaPatterns={
 popEighths:{genre:'pop',kind:'strum',res:6,name:['Steady eighth notes','Móc đơn đều'],bars:{3:'Dududu',4:'duDuduDu',6:'DududuDududu'},
  when:['A first pattern for almost any mid-tempo song.','Kiểu đầu tiên cho hầu hết bài nhịp vừa.'],
  how:['Swing your hand down and up without stopping. Count “1 and 2 and”; down on the numbers, up on “and”.','Vẩy tay xuống lên liên tục. Đếm “1 và 2 và”; xuống ở số, lên ở “và”.'],
  mistake:['Stopping the hand between strokes, or hitting all six strings on the way up.','Dừng tay giữa các cú đánh, hoặc quét đủ sáu dây khi đánh lên.']},
 popSync:{genre:'pop',kind:'strum',res:6,name:['Syncopated strum','Quạt đảo phách'],bars:{3:'D.dudu',4:'D.du.udu',6:'D.du.uD.du.u'},
  when:['Choruses and sing-alongs that need some bounce.','Điệp khúc và hát tập thể cần nhún nhảy hơn.'],
  how:['Keep the hand moving down and up the whole time, and miss the strings where the grid shows a dot.','Tay vẫn vẩy xuống lên suốt, chỉ lướt qua mà không chạm dây ở ô có dấu chấm.'],
  mistake:['Freezing the hand on the dots, which loses the beat.','Khựng tay ở ô dấu chấm làm mất nhịp.']},
 balladStrum:{genre:'ballad',kind:'strum',res:6,name:['Gentle strum','Quạt nhẹ'],bars:{3:'D.d.du',4:'D...d.du',6:'D.....d...du'},
  when:['Slow songs and quiet verses under a voice.','Bài chậm và đoạn verse nhẹ dưới giọng hát.'],
  how:['Brush the strings lightly and let each chord ring. Lean a little on the first beat.','Lướt nhẹ trên dây và để hợp âm ngân. Nhấn hơi mạnh ở phách đầu.'],
  mistake:['Filling every gap: the space is part of the pattern.','Lấp mọi khoảng trống: khoảng lặng là một phần của kiểu đệm.']},
 balladBroken:{genre:'ballad',kind:'pick',res:6,name:['Broken chords','Rải hợp âm'],bars:{3:'B 3 2 1 2 3',4:'B 3 2 1 b 3 2 1',6:'B 3 2 1 2 3 b 3 2 1 2 3'},
  when:['Intros and tender verses that should flow.','Đoạn dạo và verse nhẹ nhàng cần trôi chảy.'],
  how:['Thumb plays the bass; index, middle and ring fingers take the three highest strings.','Ngón cái gảy bass; ngón trỏ, giữa, áp út gảy ba dây cao.'],
  mistake:['Lifting the fretting fingers early, which cuts the ringing notes.','Nhấc ngón bấm sớm làm đứt tiếng ngân.']},
 rockEighths:{genre:'rock',kind:'strum',res:6,power:true,name:['Driving downstrokes','Quạt xuống dồn dập'],bars:{3:'Dddddd',4:'DdddDddd',6:'DdddddDddddd'},
  when:['Energetic verses and choruses.','Verse và điệp khúc sôi động.'],
  how:['All downstrokes, evenly, from the wrist. Accent the start of each half bar.','Chỉ đánh xuống, đều tay, dùng cổ tay. Nhấn đầu mỗi nửa ô nhịp.'],
  mistake:['Speeding up, or tensing the whole arm.','Đánh nhanh dần, hoặc gồng cả cánh tay.']},
 rockMute:{genre:'rock',kind:'strum',res:6,power:true,name:['Palm-muted eighths','Móc đơn chặn tay (palm mute)'],bars:{3:'PppPpp',4:'PppPppPp',6:'PpppppPppppp'},
  when:['Tight, low-key verses before a big chorus.','Verse gọn, kìm lại trước điệp khúc lớn.'],
  how:['Rest the edge of your picking hand lightly on the strings next to the bridge and strum the low strings.','Đặt nhẹ cạnh bàn tay gảy lên dây sát ngựa đàn rồi quạt các dây trầm.'],
  mistake:['Pressing so hard that no note comes out, or muting too far from the bridge.','Đè mạnh quá nên không ra nốt, hoặc chặn quá xa ngựa đàn.']},
 indieLight:{genre:'indie',kind:'strum',res:6,name:['Light and open','Nhẹ và thoáng'],bars:{3:'d..udu',4:'d..u.udu'},
  when:['Laid-back songs where the guitar should stay light.','Bài thư thả, guitar nên đánh nhẹ.'],
  how:['Small, soft strokes, mostly on the higher strings. Keep the hand moving through the gaps.','Cú đánh nhỏ, nhẹ, chủ yếu ở dây cao. Tay vẫn chuyển động qua khoảng trống.'],
  mistake:['Playing it as loud as a rock strum.','Đánh to như quạt rock.']},
 indieSync:{genre:'indie',kind:'strum',res:6,name:['Off-beat accents','Nhấn lệch phách'],bars:{3:'d.uU.u',4:'d.uU.uD.'},
  when:['Verses that should feel a bit unexpected.','Verse muốn nghe hơi bất ngờ.'],
  how:['The accents land between beats. Count aloud slowly until they feel natural.','Dấu nhấn rơi giữa các phách. Đếm to và chậm cho đến khi quen.'],
  mistake:['Moving the accents back onto the beat.','Kéo dấu nhấn về đúng phách.']},
 funkGroove:{genre:'funk',kind:'strum',res:3,name:['Sixteenth-note groove','Groove móc kép'],bars:{3:'DrxuxuDrruxu',4:'DrxuxuDrruxuDrxu'},
  when:['Danceable grooves over one or two chords.','Groove nhảy được trên một hai hợp âm.'],
  how:['Count “1 e and a”. Keep the hand moving in sixteenths; relax the fretting hand for muted strokes and rests.','Đếm “1 e và a”. Tay vẩy đều móc kép; thả lỏng tay bấm để chặn tiếng và nghỉ.'],
  mistake:['Letting chords ring through the rests.','Để hợp âm ngân qua dấu lặng.']},
 funkSparse:{genre:'funk',kind:'strum',res:3,name:['Sparse stabs and mutes','Chấm phá và chặn tiếng'],bars:{3:'DrrxrrUrxurx',4:'DrrxrrUrxurxUrrx'},
  when:['Verses that leave room for the bass and drums.','Verse chừa chỗ cho bass và trống.'],
  how:['Squeeze the chord only for the hit, then relax the fretting hand at once.','Chỉ bóp hợp âm lúc đánh, rồi thả lỏng tay bấm ngay.'],
  mistake:['Rushing the rests.','Vội vàng ở các dấu lặng.']},
 rnbHits:{genre:'rnb',kind:'strum',res:3,name:['Syncopated chord hits','Cắt hợp âm đảo phách'],bars:{3:'DrrurrdrrrUr',4:'DrrurrdrrrurDrrr'},
  when:['Smooth grooves with a soft, short guitar.','Groove mượt, guitar đánh ngắn và mềm.'],
  how:['Short, soft hits. Release the pressure after each one to stop the sound.','Cú đánh ngắn, nhẹ. Nhả lực bấm sau mỗi cú để tắt tiếng.'],
  mistake:['Playing every hit at full volume.','Đánh cú nào cũng mạnh hết cỡ.']},
 rnbArp:{genre:'rnb',kind:'pick',res:6,name:['Laid-back arpeggio','Rải thư thả'],bars:{3:'B . 3 2 1 2',4:'B . 3 2 1 . 2 3'},
  when:['Slow jams and soft verses.','Bài chậm êm và verse nhẹ.'],
  how:['Thumb on the bass, fingers on the high strings. Leave the gaps empty and unhurried.','Ngón cái gảy bass, các ngón gảy dây cao. Để khoảng trống thong thả.'],
  mistake:['Rushing into the next string.','Vội gảy dây kế tiếp.']},
 altBass:{genre:'acoustic',kind:'pick',res:6,name:['Alternating bass','Bass luân phiên'],bars:{3:'B 3 b 2 b 1',4:'B 3 b 2 B 3 b 1',6:'B 3 b 2 B 3 b 1 B 3 b 2'},
  when:['Folk and country songs with a steady walk.','Nhạc folk, country cần bước đi đều.'],
  how:['The thumb swaps between two bass strings on the beats; fingers answer between them.','Ngón cái đổi giữa hai dây bass ở phách; các ngón đáp xen giữa.'],
  mistake:['Losing the thumb’s steady pulse when the fingers join.','Ngón cái mất đều khi thêm các ngón.']},
 pinch:{genre:'acoustic',kind:'pick',res:6,name:['Bass and treble together','Bass và dây cao cùng lúc'],bars:{3:'B1 . 3 2 b2 3',4:'B1 . 3 2 b1 . 3 2'},
  when:['Gentle songs that need a clear melody-like top.','Bài nhẹ cần bè trên rõ như giai điệu.'],
  how:['Pinch: thumb and a finger pluck at the same moment, then the fingers follow.','Kẹp dây: ngón cái và một ngón gảy cùng lúc, rồi các ngón tiếp theo.'],
  mistake:['The two pinched notes not sounding together.','Hai nốt kẹp không vang cùng lúc.']},
 rise:{genre:'acoustic',kind:'pick',res:6,name:['Rising and falling arpeggio','Rải lên xuống'],bars:{3:'B 3 2 1 2 3',4:'B 3 2 1 2 3 2 3'},
  when:['A warm-up, or a quiet bridge.','Khởi động tay, hoặc đoạn bridge yên tĩnh.'],
  how:['One finger per string; go up and back down evenly.','Mỗi ngón một dây; đi lên rồi xuống thật đều.'],
  mistake:['Using one finger for every string.','Dùng một ngón gảy mọi dây.']}
};
const gaCellList=id=>gaPatterns[id].kind==='pick'?gaPickCells:gaStrumCells;
const gaSplit=(id,text)=>gaPatterns[id].kind==='pick'?text.split(' '):text.split('');
const gaPerBeat=id=>bsBeat/gaPatterns[id].res;
// One bar of a pattern. A meter the pattern was not written for is built from its 3 and 4 beat bars,
// and the page says so.
function gaBar(id,meter,edits={}){
 const p=gaPatterns[id],n=gaPerBeat(id),own=flOwn(edits,id+':'+meter)?edits[id+':'+meter]:null;
 const written=beats=>gaSplit(id,p.bars[beats]),four=written(4),three=p.bars[3]?written(3):four.slice(0,3*n);
 const adapted=!p.bars[meter];
 const tokens=own?own.slice():p.bars[meter]?written(meter):meter===2?four.slice(0,2*n):meter===5?[...three,...four.slice(0,2*n)]:meter===6?[...three,...three]:meter===7?[...four,...three]:[...four,...four];
 return {tokens,adapted,edited:!!own};
}
function gaAdaptText(meter){
 const made={2:['the first 2 beats of the 4-beat bar','2 phách đầu của ô 4 phách'],5:['a 3-beat bar followed by 2 beats of the 4-beat bar','một ô 3 phách rồi 2 phách của ô 4 phách'],6:['the 3-beat bar twice','ô 3 phách hai lần'],7:['the 4-beat bar then the 3-beat bar','ô 4 phách rồi ô 3 phách'],8:['the 4-beat bar twice','ô 4 phách hai lần']}[meter];
 return made?gsT('This pattern was not written for '+meter+' beats per bar. It is adapted as '+made[0]+'.','Kiểu này không được viết cho ô '+meter+' phách. Đã ghép thành '+made[1]+'.'):'';
}

// ---------- Saved choices ----------
const gaDefaults={source:'manual',chart:'| C | Am | F | G |',meter:4,pattern:'popEighths',click:true,countIn:true,loop:true,slow:false,power:false,edits:{}};
const gaOwnSource=id=>id==='picked'||bsOwnSource(id);
function gaClean(v){
 const p={...gaDefaults,edits:{}};if(!v||typeof v!=='object'||Array.isArray(v))return p;
 if(gaOwnSource(v.source))p.source=flString(v.source,200);
 p.chart=flString(v.chart,4000,p.chart);if(bsMeters.includes(v.meter))p.meter=v.meter;
 if(flOwn(gaPatterns,v.pattern))p.pattern=v.pattern;
 for(const k of ['click','countIn','loop','slow','power'])p[k]=flBool(v[k],p[k]);
 if(v.edits&&typeof v.edits==='object')for(const [key,cells] of Object.entries(v.edits).slice(0,gaMaxEdits)){
  const m=/^([a-zA-Z]{1,20}):([2-8])$/.exec(key);if(!m||!flOwn(gaPatterns,m[1])||!Array.isArray(cells))continue;
  const list=gaCellList(m[1]);
  if(cells.length===Number(m[2])*gaPerBeat(m[1])&&cells.every(t=>list.includes(t)))p.edits[key]=cells.slice();
 }
 return p;
}
let gaPrefs=gaClean(null);
try{gaPrefs=gaClean(JSON.parse(localStorage.getItem(gaKey)||'null'))}catch{}
// Another tab's saved choices are adopted; this tab keeps the source it has open and any chords being typed.
const gaStore=flTabStore(gaKey,raw=>{
 let saved;try{saved=JSON.parse(raw)}catch{return false}
 const open=page==='gaccompany',field=open?$('#ga-chart'):null,typed=field&&field.value.trim()!==gaPrefs.chart?field.value:null;
 if(open&&!gaS.id)gaS.id=gaPrefs.source;
 gaPrefs=gaClean(saved);
 if(open){gaStop();gaBuild();gaRender();if(typed!==null&&$('#ga-chart'))$('#ga-chart').value=typed;}
 return true;
});
function gaSavePrefs(){try{if(!gaStore.write(JSON.stringify(gaPrefs)))bsStale()}catch{}}
// Session state: what is open and what another page handed over. `fresh` re-reads a song's saved key.
let gaS={id:'',transpose:0,bpm:null,meter:null,from:0,to:null,sel:0,held:null,fresh:true};
// `held` keeps the shapes brought over from Chord positions, one per place, until a new choice is made.
function gaForgetShapes(){gaS.held=null;}

// ---------- Chords, shapes and notes ----------
const gaStoreId=id=>id==='manual'?'gaccompany-manual':id==='picked'?'gaccompany-picked':id;
// The chords picked in Chord positions, one bar each.
const gaPickedChart=()=>'| '+gcSeq.map(s=>gsChord(s.pc,s.q).label).join(' | ')+' |';
function gaData(){
 const id=gaS.id||gaPrefs.source,typed=id==='manual'||id==='picked';
 const data=bsRead(typed?'manual':id,{transpose:gaS.transpose,meter:typed?null:gaS.meter,bpm:gaS.bpm,chart:id==='picked'?gaPickedChart():gaPrefs.chart,chartMeter:gaPrefs.meter,key:-1,store:gaStoreId(id),shapes:true});
 return {...data,capo:id.startsWith('song:')?loadSongCapo(id.slice(5)):0,id,store:data.store||gaStoreId(id)};
}
// Power chords replace a chord only when asked, only for rock patterns, and only where the chord has a
// plain fifth and no slash bass.
function gaPlayed(c){
 if(!gaPrefs.power||!gaPatterns[gaPrefs.pattern].power||c.q==='5'||c.bass!==c.pc||!c.ints.includes(7))return c;
 return parseSongChord(c.rootName+'5')||c;
}
// The second bass string: the fifth just above the bass if the shape has it, otherwise the next string.
function gaAlt(v,c,sounded){
 const near=sounded.slice(1,3);
 return near.find(s=>(gsOpen[s]+v.positions[s])%12===(c.pc+7)%12)??near[0]??sounded[0];
}
// The strings a cell plays on this shape, in the order the hand reaches them.
function gaStrings(token,v,c){
 if(!v||token==='.'||token==='r')return [];
 const sounded=v.positions.map((f,s)=>f<0?-1:s).filter(s=>s>=0);
 if(token==='d'||token==='D'||token==='x')return sounded;
 if(token==='u'||token==='U')return sounded.slice(-4).reverse();
 if(token==='p'||token==='P')return sounded.slice(0,3);
 const out=[...token].map(t=>t==='B'?sounded[0]:t==='b'?gaAlt(v,c,sounded):sounded[sounded.length-Number(t)]??sounded[0]);
 return [...new Set(out)];
}
// Lays the pattern's bar under every chord. Cells follow the song's beats, so a chord that begins between
// beats joins the pattern instead of shifting it, and every chord is sounded the moment it starts.
function gaPlan(data,{chords,path,pattern,edits={},from=0,to,loop=true}){
 const list=data.chords,p=gaPatterns[pattern],bar=gaBar(pattern,data.meter,edits),res=p.res;
 const events=[],segments=[];
 const lo=Math.max(0,Math.min(from,list.length-1)),hi=Math.max(lo,Math.min(to??list.length-1,list.length-1));
 if(!list.length)return {events,segments,total:0,from:0,to:0,offset:0,lead:0,tail:0,meter:data.meter,bar,res};
 const offset=Math.floor(list[lo].start/bsBeat)*bsBeat,barTicks=data.meter*bsBeat;
 for(let i=lo;i<=hi;i++){
  const {start,ticks}=list[i],c=chords[i],v=path[i],first=events.length,cells=[],at0=start-offset;
  for(let at=Math.ceil(start/res)*res;at<start+ticks;at+=res){
   let token=bar.tokens[(at%barTicks)/res],added=false;
   if(at===start&&(token==='.'||token==='r')){token=p.kind==='pick'?'B':'d';added=true;}
   cells.push({rel:at-start,token,added,beat:Math.floor(at/bsBeat)%data.meter+1,sub:(at%bsBeat)/res,event:-1});
  }
  const played=cells.filter(x=>x.token!=='.');
  played.forEach((cell,n)=>{
   const strings=gaStrings(cell.token,v,c);
   const notes=strings.map(s=>{
    // A strum replaces everything that was ringing; a picked string rings until it is picked again or stopped.
    const next=played.slice(n+1).find(x=>p.kind!=='pick'||x.token==='r'||gaStrings(x.token,v,c).includes(s));
    return {s,midi:gsOpen[s]+v.positions[s],len:(next?next.rel:ticks)-cell.rel};
   });
   cell.event=events.length;
   events.push({at:at0+cell.rel,token:cell.token,chord:i,strum:p.kind==='strum',notes});
  });
  const after=i<hi?i+1:loop?lo:i+1<list.length?i+1:null;
  segments.push({chord:i,start:at0,ticks,next:after,first,count:events.length-first,cells});
 }
 // Playback repeats on whole beats so the metronome stays steady. A section that begins or ends between
 // beats gets a rest there (`lead`, `tail`); the chords keep their exact lengths.
 const end=segments.at(-1).start+segments.at(-1).ticks,total=Math.ceil(end/bsBeat)*bsBeat;
 return {events,segments,total,from:lo,to:hi,offset,lead:segments[0].start,tail:total-end,meter:data.meter,bar,res};
}
let gaSong=null,gaLine=null,gaShapes=null;
function gaBuild(){
 gaSong=gaData();
 const chords=gaSong.chords.map(x=>gaPlayed(x.c));
 // A held shape applies only while the same chord is still in that place (not after transposing).
 const held=chords.map((c,i)=>{const h=gaS.held?.shapes[i];return h&&h.key===gpChordKey(c)?h.id:null}),plan=gpPlan(chords,gpPrefs,{},gaPrefs.loop,held);
 gaShapes={chords,path:plan.path,entries:plan.entries};
 gaLine=gaPlan(gaSong,{chords,path:plan.path,pattern:gaPrefs.pattern,edits:gaPrefs.edits,from:gaS.from,to:gaS.to??undefined,loop:gaPrefs.loop});
 return gaLine;
}

// ---------- Playback ----------
// One timer and one animation frame exist at most.
let gaState='stopped',gaTimer=null,gaFrame=null,gaRun=null,gaAt=0,gaClicks=new Set(),gaShown=-1,gaLit='',gaPreview=null;
const gaBpm=()=>Math.max(20,gaSong.bpm*(gaPrefs.slow?.65:1));
const gaLoud={D:.11,d:.075,U:.09,u:.06,x:.06,P:.11,p:.08};
// Sounds one stroke or pluck. `spt` is seconds per tick; `from` skips what has already passed.
// Every note ends by the time the next stroke, rest or chord is due, at any tempo.
function gaVoice(e,spt,when,from=e.at){
 const muted=e.token==='x',palm=e.token==='p'||e.token==='P';
 // A short stroke is over by the time playback resumes after it, so it is not struck again.
 if(!e.notes.length||from>e.at&&(muted||palm))return;
 // A strum reaches its strings one by one, faster when there is little time.
 const room=Math.min(...e.notes.map(n=>(e.at+n.len-from)*spt)),gap=e.strum&&e.notes.length>1?Math.max(0,Math.min(.016,room*.4/(e.notes.length-1))):0;
 e.notes.forEach((n,i)=>{
  const left=(e.at+n.len-from)*spt-i*gap;if(left<=0)return;
  // Muted strokes are a short chop and palm muting a short, dull note.
  playNote(n.midi+(gaSong?.capo||0),Math.min(muted?.05:palm?.16:3,left),'guitar',gaLoud[e.token]||.11,when+i*gap,muted?1100:palm?900:undefined);
 });
}
const gaClick=(accent,when)=>{const stop=clickSound(accent,when);if(stop)gaClicks.add({stop,when});};
function gaSilence(){
 if(gaTimer!==null){clearTimeout(gaTimer);gaTimer=null}
 if(gaFrame!==null){if(typeof cancelAnimationFrame==='function')cancelAnimationFrame(gaFrame);gaFrame=null}
 gaClicks.forEach(c=>c.stop());gaClicks.clear();stopSequence();
 if(gaPreview!==null){clearTimeout(gaPreview);gaPreview=null}
}
function gaStart(position=0,countIn=gaPrefs.countIn){
 if(!gaLine?.total)return;
 gaSilence();pianoStop(false);
 const a=audio();gaState='playing';
 gaRun=bsNewRun(gaLine,bsQueueFor(gaLine,gaPrefs.click),{bpm:gaBpm(),position,countIn,now:a.currentTime});gaAt=gaRun.at;gaLit='';
 gaRun.countIn.forEach(([accent,when])=>gaClick(accent,when));
 // Picking up inside a held note sounds the rest of it. Later strokes are queued as usual.
 const first=gaRun.first;
 for(const e of gaLine.events)if(e.at<first)gaVoice(e,gaRun.spt,gaRun.origin+first*gaRun.spt,first);
 gaPump();gaDraw();gaButtons();
}
function gaPump(){
 if(gaState!=='playing')return;
 const now=audio().currentTime;
 bsDue(gaRun,now,gaPrefs.loop,(q,when)=>{
  if(q.click!==undefined)gaClick(q.click,when);
  else gaVoice(gaLine.events[q.n],gaRun.spt,when);
 });
 gaClicks.forEach(c=>{if(c.when<now-.2)gaClicks.delete(c)});
 if(!gaPrefs.loop&&bsRunEnded(gaRun,now)){gaStop();return;}
 gaTimer=setTimeout(gaPump,bsStep);
}
const gaTick=()=>gaState==='playing'?bsRunTick(gaRun,audio().currentTime,gaPrefs.loop):gaAt;
function gaStatus(text){const node=$('#gaStatus');if(node)node.textContent=text;}
function gaSegmentAt(tick){let n=0;gaLine.segments.forEach((s,i)=>{if(s.start<=tick)n=i});return n;}
function gaDraw(){
 if(gaState!=='playing'||page!=='gaccompany')return;
 const tick=gaTick(),meter=gaSong.meter,count=t=>{const beat=Math.floor((gaLine.offset+t)/bsBeat);return (beat%meter+meter)%meter+1;};
 if(tick<0){gaShow(gaSegmentAt(gaRun.first));gaLight(null);gaStatus(gsT('Count-in: ','Đếm vào: ')+count(gaAt+tick));}
 else{gaShow(gaSegmentAt(tick));gaLight(tick);gaStatus(gsT('Playing · beat ','Đang phát · phách ')+count(tick));}
 if(typeof requestAnimationFrame==='function')gaFrame=requestAnimationFrame(gaDraw);
}
// Marks the cell being played and the strings of its stroke on the current diagram; null clears them.
function gaLight(tick){
 const segment=tick===null?null:gaLine.segments[gaSegmentAt(tick)];
 const cell=segment?segment.cells.filter(x=>x.rel<=tick-segment.start).at(-1):null;
 const key=cell?segment.chord+':'+cell.rel:'';
 if(key===gaLit)return;gaLit=key;
 document.querySelectorAll('.ga-content .ga-here,.ga-content .ga-ring').forEach(el=>el.classList.remove('ga-here','ga-ring'));
 if(!cell)return;
 document.querySelector('[data-ga-cell="'+cell.rel+'"]')?.classList.add('ga-here');
 for(const n of gaLine.events[cell.event]?.notes||[])document.querySelectorAll('.ga-sheet .active [data-s="'+n.s+'"]').forEach(el=>el.classList.add('ga-ring'));
}
function gaPause(){
 if(gaState!=='playing')return;
 gaAt=bsResumeAt(gaRun,audio().currentTime,gaPrefs.loop);
 gaState='paused';gaSilence();gaLight(null);gaButtons();gaStatus(gsT('Paused.','Đã tạm dừng.'));
}
function gaStop(){
 const previewing=gaPreview!==null;
 // Nothing is silenced elsewhere when this page was not playing anything.
 if(gaState!=='stopped'||previewing||page==='gaccompany')gaSilence();
 gaState='stopped';gaAt=0;
 if(page!=='gaccompany'||!gaLine)return;
 // Stopping a chord preview leaves the chord being looked at on screen.
 gaLight(null);gaButtons();if(!previewing)gaShow(0);gaStatus(gsT('Ready.','Sẵn sàng.'));
}
// Called when the page is left: nothing keeps sounding, and the song's saved key is read again next time.
function gaLeave(){const sel=gaS.sel;gaStop();gaS.sel=sel;gaS.fresh=true;}
function gaToggle(){
 if(gaState==='playing'){gaPause();return;}
 gaStart(gaState==='paused'?gaAt:gaLine.segments[Math.max(0,gaS.sel-gaLine.from)]?.start||0);
 // Cards and words are brought to the top once; after that only the words box scrolls.
 $('.ga-sheet')?.scrollIntoView?.({block:'start'});
}
// A preview still sounding belongs to the chord and shape shown when it started.
function gaEndPreview(){
 if(gaPreview===null)return;
 gaSilence();gaButtons();gaStatus(gsT('Ready.','Sẵn sàng.'));
}
// Plays the shape on screen once. Stop, leaving the page or Play cancel what is still to come.
function gaHearChord(){
 gaSilence();gaState='stopped';gaAt=0;gaLight(null);
 const v=gaShapes?.path[gaS.sel];
 if(v){
  audio();gsStrum(v,false,0,gaSong.capo||0);
  gaPreview=setTimeout(()=>{gaPreview=null;gaButtons();gaStatus(gsT('Ready.','Sẵn sàng.'));},1800);
 }
 gaButtons();gaStatus(v?gsT('Playing this chord.','Đang phát hợp âm này.'):gsT('Ready.','Sẵn sàng.'));
}
document.addEventListener?.('visibilitychange',()=>{if(document.hidden&&gaState==='playing')gaPause()});

// Newer saves: redraw when the chords or saved timing changed, and refuse edits to an older view.
function gaRefresh(shown=gaSong){
 if(page!=='gaccompany'||!shown)return false;
 const fresh=gaData();if(bsVersion(fresh)===bsVersion(shown))return false;
 const field=$('#ga-chart'),typed=field&&field.value.trim()!==gaPrefs.chart?field.value:null;
 const sel=gaS.sel;gaStop();gaS.sel=sel;
 if(fresh.sig!==shown.sig){gaS.from=0;gaS.to=null;gaS.sel=0;}
 if(fresh.saved!==shown.saved)gaS.bpm=null;
 gaBuild();gaRender();if(typed!==null&&$('#ga-chart'))$('#ga-chart').value=typed;
 return true;
}
function gaOutdated(){
 const shown=gaSong;bsSyncSource(shown.id,gaStore);
 if(!gaRefresh(shown))return false;
 bsStale();return true;
}
// Kept shapes or difficulty changed in another tab.
function gaShapesChanged(){gaForgetShapes();if(page==='gaccompany'){gaStop();gaRender();}}

// ---------- Links with other tools ----------
function gaOpen(id,handover={}){
 gaStop();gaS={id,transpose:handover.transpose||0,bpm:handover.bpm??null,meter:handover.meter??null,from:0,to:null,sel:handover.sel||0,held:handover.held||null,fresh:false};
 gaStore.sync();gaPrefs.source=id;gaSavePrefs();gaLine=null;
}
function gaFromSong(){
 const s=songCurrent();if(!s)return;
 gaOpen('song:'+s.id,{transpose:songTranspose,bpm:songBpm!==s.bpm?songBpm:null,meter:songBeat!==s.beats?songBeat:null,sel:songActive});go('gaccompany');
}
function gaFromBuilder(){
 if(!builder.items.length){toast(gsT('Add a chord to your progression first.','Hãy thêm hợp âm vào vòng trước.'));return;}
 gaOpen('builder');go('gaccompany');
}
// What Chord positions shows goes across as it is: the progression, the shape in every place and the key.
function gaFromPositions(){
 const {plan}=gpCurrent(),back=gpSource==='sent'?gpSent?.back:null,song=songAll().find(s=>'song:'+s.id===gpSource),sel=gpStep;
 const held={shapes:plan.path.map((v,i)=>v?{key:plan.entries[i].key,id:gpId(v)}:null),choices:{...gpChoices}};
 const id=back?back.id:song?gpSource:gpSource==='builder'?'builder':'picked';
 gsStop();gaOpen(id,{...(back||{transpose:song?loadSongTranspose(song):0}),sel,held});go('gaccompany');
}
// Chord positions reads the same source when it would show the same chords. Typed or transposed
// chords are handed over as they are.
function gaPositions(){
 const id=gaSong.id,sel=gaS.sel,transpose=gaS.transpose,choices=gaS.held?.choices||{};
 const song=songAll().find(s=>'song:'+s.id===id);
 let source=song&&transpose===loadSongTranspose(song)?id:!transpose&&id==='builder'?'builder':!transpose&&id==='picked'?'mine':'';
 if(!source){source='sent';gpSent={chords:gaSong.chords.map(x=>x.c),loop:gaPrefs.loop,back:{id,transpose,bpm:gaS.bpm,meter:gaS.meter}};}
 gpOpen(source,sel,choices);
}
// ---------- Controls ----------
// Any change pauses first, so nothing scheduled for the old version can sound. Changes to how it is
// played (`keep`) carry on from the same beat; changes to the chords or their timing stay paused.
function gaApply(change,focus,keep=false){
 const playing=gaState==='playing';if(playing)gaPause();else gaEndPreview();
 change();gaSavePrefs();gaBuild();
 if(gaState==='paused')gaAt=Math.min(gaAt,Math.max(0,gaLine.total-bsBeat));
 gaRender(focus);
 if(playing&&keep)gaStart(gaAt,false);
}
function gaSet(key,value){
 // Tempo changes no notes, so nothing is redrawn and keyboard focus can move on from the field.
 if(key==='bpm'){
  if(gaOutdated())return;
  gaPause();const bpm=flNumber(value,30,240,gaSong.bpm);gaS.bpm=bpm;bsSaveSource(gaSong.store,{bpm},gaSong);gaSong.bpm=bpm;
  const input=$('#ga-bpm');if(input)input.value=bpm;return;
 }
 gaApply(()=>{
  if(key==='pattern'&&flOwn(gaPatterns,value))gaPrefs.pattern=value;
  else if(['click','countIn','loop','slow','power'].includes(key))gaPrefs[key]=value===true;
  else if(key==='meter'&&bsMeters.includes(Number(value))){gaPrefs.meter=Number(value);gaAt=0;}
  else if(key==='level'&&gsLevels.includes(value))gpSave(()=>{gpPrefs={...gpPrefs,level:value};});
 },'#ga-'+key,key!=='meter');
}
function gaEdit(i){
 const id=gaPrefs.pattern,meter=gaSong.meter,key=id+':'+meter,tokens=gaBar(id,meter,gaPrefs.edits).tokens,list=gaCellList(id);
 if(!Number.isInteger(i)||i<0||i>=tokens.length)return;
 gaApply(()=>{
  tokens[i]=list[(list.indexOf(tokens[i])+1)%list.length];
  if(flOwn(gaPrefs.edits,key)||Object.keys(gaPrefs.edits).length<gaMaxEdits)gaPrefs.edits={...gaPrefs.edits,[key]:tokens};
 },'#ga-edit-'+i,true);
}
function gaResetPattern(){
 gaApply(()=>{const edits={...gaPrefs.edits};delete edits[gaPrefs.pattern+':'+gaSong.meter];gaPrefs.edits=edits;},'#ga-pattern',true);
}
function gaSetBeats(i,value){
 const beats=Number(value);if(!Number.isInteger(i)||!gaSong?.chords[i]||!bsBeatChoices.includes(beats)||gaOutdated())return;
 gaApply(()=>{bsSaveSource(gaSong.store,{beats:{[i]:beats}},gaSong);gaAt=0;},'#ga-beats-'+i);
}
function gaResetBeats(){if(!gaOutdated())gaApply(()=>{bsSaveSource(gaSong.store,{reset:true,beats:{}},gaSong);gaAt=0;},'#ga-reset');}
function gaTranspose(delta){
 if(gaOutdated())return;
 gaApply(()=>{
  gaS.transpose=Math.max(-11,Math.min(11,gaS.transpose+delta));
  const song=songAll().find(s=>'song:'+s.id===gaSong.id);
  if(song){songTranspose=gaS.transpose;saveSongTranspose(song);}
 },'#ga-transpose-'+(delta<0?'down':'up'));
}
function gaSetCapo(value){
 if(gaOutdated()||!gaSong.id.startsWith('song:'))return;
 gaApply(()=>saveSongCapo(gaSong.id.slice(5),value),'#ga-capo',true);
}
function gaSource(value){
 if(!gaOwnSource(value))return;
 const song=songAll().find(s=>'song:'+s.id===value);
 gaOpen(value,{transpose:song?loadSongTranspose(song):0});if(value==='manual')foldState['ga-typed']=true;gaBuild();gaRender('#ga-source');
}
function gaTyped(){
 const text=flString($('#ga-chart')?.value,4000).trim(),check=bsTypedChords(text,gaPrefs.meter);
 if(!check.chords.length||check.unreadable.length||check.crowded.length){const node=$('#gaChartError');if(node)node.textContent=bsTypedProblem(check,gaPrefs.meter,gsT);return;}
 if(gaStore.sync()){const field=$('#ga-chart');if(field)field.value=text;bsStale();return;}
 gaStop();gaPrefs.chart=text;gaS.from=0;gaS.to=null;gaS.sel=0;gaSavePrefs();gaBuild();gaRender('#ga-chart');
}
function gaSection(which,value){
 const i=Number(value);if(!Number.isInteger(i))return;
 gaStop();
 if(which==='from'){gaS.from=i;if(gaS.to!==null&&gaS.to<i)gaS.to=i;}
 else{gaS.to=i;if(gaS.from>i)gaS.from=i;}
 gaS.sel=gaS.from;gaBuild();gaRender('#ga-'+which);
}
function gaJump(i){
 if(!Number.isInteger(i)||!gaSong?.chords[i])return;
 gaEndPreview();
 const playing=gaState==='playing';gaSilence();gaState='stopped';
 const widen=i<gaLine.from||i>gaLine.to;
 gaS.sel=i;
 // Leaving the practice range renumbers the segments, so the whole page is drawn again.
 if(widen){gaS.from=0;gaS.to=null;gaBuild();gaRender('[data-ga-chord="'+i+'"]');}
 const start=gaLine.segments[i-gaLine.from].start;
 if(playing)gaStart(start,false);else{gaAt=0;gaShow(i-gaLine.from);gaButtons();}
}

// ---------- View ----------
const gaStrumText={d:['downstroke','đánh xuống'],D:['accented downstroke','đánh xuống có nhấn'],u:['upstroke','đánh lên'],U:['accented upstroke','đánh lên có nhấn'],x:['muted stroke','chặn tiếng'],p:['palm-muted downstroke','đánh xuống chặn tay'],P:['accented palm-muted downstroke','đánh xuống chặn tay, có nhấn'],'.':['let it ring','để ngân'],r:['rest, stop the strings','nghỉ, tắt tiếng']};
const gaGlyph={d:['↓',''],D:['↓','>'],u:['↑',''],U:['↑','>'],x:['✕',''],p:['↓','PM'],P:['↓','>PM'],'.':['·',''],r:['—','']};
// The words for a cell. On a chord, picking cells name the real string numbers (6 is the thickest).
function gaWords(id,token,strings){
 if(gaPatterns[id].kind==='strum'||token==='.'||token==='r')return gsT(...gaStrumText[token]);
 if(strings?.length)return gsT('pick string ','gảy dây ')+strings.map(s=>6-s).join(gsT(' and ',' và '));
 return [...token].map(t=>t==='B'?gsT('bass string','dây bass'):t==='b'?gsT('second bass string','dây bass thứ hai'):gsT('high string '+t,'dây cao '+t)).join(gsT(' and ',' và '));
}
function gaFace(id,token,strings){
 if(gaPatterns[id].kind==='strum'||token==='.'||token==='r')return gaGlyph[token];
 return [strings?.length?strings.map(s=>6-s).join('+'):token,''];
}
const gaCount=(id,cell)=>cell.sub?(gaPerBeat(id)===2?['&']:['e','&','a'])[cell.sub-1]:String(cell.beat);
function gaGrid(segment){
 const id=gaPrefs.pattern,groups=[];
 for(const cell of segment.cells){if(!groups.length||!cell.sub)groups.push([]);groups.at(-1).push(cell);}
 return '<div class="ga-grid ga-per'+gaPerBeat(id)+'" role="list" aria-label="'+gsT('What to play under this chord','Đánh gì dưới hợp âm này')+'">'+groups.map(group=>'<div class="ga-beat'+(group[0].beat===1&&!group[0].sub?' ga-down':'')+'" role="listitem">'+group.map(cell=>{
  const strings=gaLine.events[cell.event]?.notes.map(n=>n.s),[mark,extra]=gaFace(id,cell.token,strings),count=gaCount(id,cell);
  return '<div class="ga-cell'+(cell.added?' ga-added':'')+(cell.token==='.'||cell.token==='r'?' ga-quiet':'')+'" data-ga-cell="'+cell.rel+'" aria-label="'+escapeHTML(gsT('Count ','Đếm ')+count+': '+gaWords(id,cell.token,strings)+(cell.added?gsT(', added for the chord change',', thêm vào khi đổi hợp âm'):''))+'"><small>'+count+'</small><b>'+mark+'</b><i>'+extra+(cell.added?'+':'')+'</i></div>';
 }).join('')+'</div>').join('')+'</div>';
}
function gaStage(n){
 const segment=gaLine.segments[n],i=segment.chord,entry=gaSong.chords[i],c=gaShapes.chords[i],v=gaShapes.path[i],next=segment.next,id=gaPrefs.pattern,pick=gaPatterns[id].kind==='pick';
 const move=v&&next!==null&&next!==i&&gaShapes.path[next]?gsT('To '+gaShapes.chords[next].label+': ','Sang '+gaShapes.chords[next].label+': ')+gpAdvice(v,gaShapes.path[next]):'';
 const notes=v?gpTradeoffs(c,v,gaShapes.entries[i],false):[gsT('No playable shape for '+c.label+'. Nothing is played for it.','Không có thế bấm được cho '+c.label+'. Hợp âm này để trống.')];
 if(c!==entry.c)notes.unshift(gsT(c.label+' is a power chord (root and 5th) played in place of '+entry.label+'. Without the 3rd it is neither major nor minor.',c.label+' là power chord (nốt gốc và quãng 5) thay cho '+entry.label+'. Không có quãng 3 nên không trưởng cũng không thứ.'));
 const order=pick?segment.cells.filter(x=>gaLine.events[x.event]?.notes.length).map(x=>gaLine.events[x.event].notes.map(z=>6-z.s).join('+')).join(' – '):'';
 return (move?'<p>'+escapeHTML(move)+'</p>':'')+
  '<p class="small">'+escapeHTML(entry.label)+' · '+entry.beats+' '+gsT(entry.beats===1?'beat':'beats','phách')+(entry.known?'':' · '+gsT('estimated','ước lượng'))+'</p>'+
  gaGrid(segment)+
  (order?'<p class="small">'+gsT('Picking order (string numbers, 6 is the thickest): ','Thứ tự gảy (số dây, 6 là dây to nhất): ')+order+'</p>':'')+
  notes.map(x=>'<p class="small">'+escapeHTML(x)+'</p>').join('')+
  (v?'<div class="bs-row"><button type="button" class="btn ghost" onclick="gaHearChord()">'+gsT('Hear this chord','Nghe hợp âm này')+'</button></div>':'');
}
// Each different chord shape once, in the order it first appears. `of[i]` is the card that shows chord i.
let gaCards={of:[],list:[]};
function gaGroupCards(){
 const found=new Map(),of=[],list=[];
 gaShapes.chords.forEach((c,i)=>{
  // The written chord is part of the key, so C and Cm stay apart even when both are played as C5.
  const key=gaSong.chords[i].label+'|'+c.label+'|'+(gaShapes.path[i]?.positions.join(',')??'');
  if(!found.has(key)){found.set(key,list.length);list.push([]);}
  of[i]=found.get(key);list[of[i]].push(i);
 });
 return {of,list};
}
// The written name, followed by what is played instead when power chords replace it.
const gaName=i=>gaSong.chords[i].label+(gaShapes.chords[i]!==gaSong.chords[i].c?' → '+gaShapes.chords[i].label:'');
// A card stands for several places in the song: go to the one after this, inside the practice range if it can,
// and back to the first after the last.
function gaJumpCard(k){
 const places=gaCards.list[k];if(!places||!gaLine)return;
 const inside=places.filter(i=>i>=gaLine.from&&i<=gaLine.to);
 gaJump(inside.find(i=>i>gaS.sel)??inside[0]??places[0]);
}
// The song's words with its chords above them. Chords without words (typed, or from a progression) are listed
// by section. The chips are numbered in the same order as the chords that play.
function gaWordsSheet(chip){
 const chords=gaSong.chords,song=gaSong.id.startsWith('song:')?songAll().find(s=>'song:'+s.id===gaSong.id):null,parsed=song?parseSongChart(song.chart):null;
 const title=name=>name?'<h3>'+escapeHTML(name)+'</h3>':'';
 // A long saved progression joins repeated chords, so its chart no longer lines up one to one.
 if(!parsed||(gaSong.trimmed?parsed.count<chords.length:parsed.count!==chords.length)){
  const groups=[];chords.forEach((x,i)=>{if(!groups.length||groups.at(-1).name!==x.section)groups.push({name:x.section,items:[]});groups.at(-1).items.push(i);});
  return groups.map(g=>'<section class="song-section">'+title(g.name)+'<div class="ga-run">'+g.items.map(chip).join('')+'</div></section>').join('');
 }
 const show=t=>t.index<chords.length?chip(t.index):'<span class="song-plain-text">'+escapeHTML(t.raw)+'</span>';
 return parsed.sections.map(section=>'<section class="song-section">'+title(section.name)+section.lines.map(line=>{
  if(line.kind==='bars')return '<div class="song-bar-line">'+line.bars.map(bar=>'<div class="song-bar">'+bar.map(show).join('')+'</div>').join('')+'</div>';
  let html='';
  for(let a=0;a<line.tokens.length;a++){
   const t=line.tokens[a];
   if(t.type!=='chord'){html+='<span class="song-plain-text">'+escapeHTML(t.text)+'</span>';continue;}
   const words=line.tokens[a+1]?.type==='text'?line.tokens[++a].text:'';
   html+='<span class="song-lyric-pair">'+show(t)+'<span>'+escapeHTML(words)+'</span></span>';
  }
  return '<div class="song-lyric-row">'+html+'</div>';
 }).join('')+'</section>').join('');
}
// Keeps the current chord in view inside the words box, without moving the page.
function gaFollow(el){
 const box=$('#gaLyrics');if(!box||!el.getBoundingClientRect)return;
 const at=el.getBoundingClientRect(),view=box.getBoundingClientRect();
 if(at.top<view.top||at.bottom>view.bottom-40)box.scrollTop+=at.top-view.top-view.height/4;
}
function gaShow(n){
 if(page!=='gaccompany'||!gaLine?.segments[n])return;
 const chord=gaLine.segments[n].chord;gaS.sel=chord;
 const stage=$('#gaStage');if(!stage||(n===gaShown&&stage.dataset?.n===String(n)))return;
 gaShown=n;gaLit='';stage.innerHTML=gaStage(n);if(stage.dataset)stage.dataset.n=String(n);
 const next=gaLine.segments[n].next;
 const mark=(el,on,following)=>{
  el.classList.toggle('active',on);el.classList.toggle('ga-next',following&&!on);
  if(on)el.setAttribute('aria-current','true');else el.removeAttribute('aria-current');
 };
 document.querySelectorAll('[data-ga-shape]').forEach(el=>{const k=Number(el.dataset.gaShape);mark(el,k===gaCards.of[chord],k===gaCards.of[next]);});
 document.querySelectorAll('[data-ga-chord]').forEach(el=>{
  const i=Number(el.dataset.gaChord);mark(el,i===chord,i===next);
  // A long song scrolls by itself, so the player never has to reach for the screen.
  if(i===chord)gaFollow(el);
 });
}
function gaButtons(){
 const play=$('#ga-play'),stop=$('#ga-stop');
 if(play)play.textContent=gaState==='playing'?gsT('Pause','Tạm dừng'):gaState==='paused'?gsT('Resume','Tiếp tục'):gsT('Play','Phát');
 if(stop)stop.disabled=gaState==='stopped'&&gaPreview===null;
}
function gaRender(focus){
 if(page!=='gaccompany')return;
 const view=$('#view');if(!view)return;
 const y=window.scrollY;view.innerHTML=gaccompanyPage();window.scrollTo(0,y);gaButtons();
 const sounding=$('.ga-lyrics .active');if(sounding)gaFollow(sounding);
 if(focus)$(focus)?.focus({preventScroll:true});
}
const gaField=(id,label,change,options)=>'<div class="field"><label for="ga-'+id+'">'+label+'</label><select id="ga-'+id+'" onchange="'+change+'">'+options+'</select></div>';
const gaCheck=(key,label)=>'<label class="check"><input type="checkbox" id="ga-'+key+'" '+(gaPrefs[key]?'checked':'')+' onchange="gaSet(\''+key+'\',this.checked)"> '+label+'</label>';
const gaPatternOptions=()=>Object.entries(gaGenres).map(([genre,name])=>'<optgroup label="'+escapeHTML(gsT(...name))+'">'+opts(Object.entries(gaPatterns).filter(([,p])=>p.genre===genre).map(([id,p])=>[id,gsT(...p.name)]),gaPrefs.pattern)+'</optgroup>').join('');
function gaEditor(){
 const id=gaPrefs.pattern,n=gaPerBeat(id),bar=gaLine.bar,groups=[];
 bar.tokens.forEach((token,i)=>{if(!(i%n))groups.push([]);groups.at(-1).push([token,i]);});
 return '<p class="small">'+gsT('One bar. Tap a cell to change it. “.” lets the strings ring and “—” stops them.','Một ô nhịp. Chạm vào ô để đổi. “·” để ngân, “—” tắt tiếng.')+(gaPatterns[id].kind==='pick'?' '+gsT('B is the bass string, b the second bass, 1–3 the highest strings.','B là dây bass, b là bass thứ hai, 1–3 là các dây cao nhất.'):' '+gsT('PM = palm mute, > = accent, ✕ = muted stroke.','PM = chặn tay, > = nhấn, ✕ = chặn tiếng.'))+'</p>'+
  '<div class="ga-grid ga-editor ga-per'+n+'">'+groups.map((group,beat)=>'<div class="ga-beat">'+group.map(([token,i])=>{
   const [mark,extra]=gaFace(id,token),count=gaCount(id,{beat:beat+1,sub:i%n});
   return '<button type="button" id="ga-edit-'+i+'" class="ga-cell" onclick="gaEdit('+i+')" aria-label="'+escapeHTML(gsT('Count ','Đếm ')+count+': '+gaWords(id,token))+'"><small>'+count+'</small><b>'+mark+'</b><i>'+extra+'</i></button>';
  }).join('')+'</div>').join('')+'</div>'+
  (bar.edited?'<div class="bs-row"><button type="button" class="btn ghost" onclick="gaResetPattern()">'+gsT('Restore the original pattern','Khôi phục kiểu gốc')+'</button></div>':'');
}
function gaccompanyPage(){
 if(gaState==='stopped'||!gaLine){
  if(!gaS.id)gaS.id=gaPrefs.source;
  const song=songAll().find(s=>'song:'+s.id===gaS.id);
  if(gaS.fresh){if(song)gaS.transpose=loadSongTranspose(song);gaS.fresh=false;}
  gaBuild();
 }
 const t=gsT,data=gaSong,chords=data.chords,id=data.id;gaShown=-1;gaLit='';
 const sources=[['manual',t('Type my own chords','Tự nhập hợp âm')],...songAll().map(s=>['song:'+s.id,s.title]),['builder',t('My progression (Progressions)','Vòng của tôi (Vòng hợp âm)')],['picked',t('Chords picked in Chord positions','Hợp âm chọn ở Chuyển hợp âm')]];
 const head=heading('',t('Guitar accompaniment','Đệm guitar'),t('Choose chords and a style, see what to play, then listen and practise.','Chọn hợp âm và kiểu đệm, xem cần đánh gì, rồi nghe và tập.'));
 const picker=gaField('source',t('Song or chords','Bài hát hoặc hợp âm'),'gaSource(this.value)',opts(sources,id));
 const editor=id==='manual'?'<div class="field"><label for="ga-chart">'+t('Chords, with | between bars','Hợp âm, dùng | giữa các ô nhịp')+'</label><textarea id="ga-chart" rows="2" maxlength="4000" spellcheck="false" oninput="gaPause()">'+escapeHTML(gaPrefs.chart)+'</textarea></div><div class="bs-row"><button type="button" class="btn secondary" onclick="gaTyped()">'+t('Use these chords','Dùng các hợp âm này')+'</button></div><p id="gaChartError" class="bf-error" role="alert"></p>':'';
 const typed=editor&&!data.problem?fold('ga-typed',t('Edit my chords','Sửa hợp âm của tôi'),editor):editor;
 if(data.problem)return '<div class="ga-content">'+head+'<section class="card">'+picker+typed+'<p class="bfg-warning" role="status">'+escapeHTML(data.problem)+'</p></section></div>';
 const line=gaLine,n=Math.max(0,Math.min(line.segments.length-1,gaState==='stopped'?gaS.sel-line.from:gaSegmentAt(gaAt))),pattern=gaPatterns[gaPrefs.pattern];
 const now=line.segments[n];
 gaCards=gaGroupCards();
 const out=i=>i<line.from||i>line.to;
 const state=(on,following,outside)=>(on?' active':'')+(following&&!on?' ga-next':'')+(outside?' bs-outside':'');
 const current=on=>on?' aria-current="true"':'';
 const sheet=gaCards.list.map((places,k)=>{
  const i=places[0],x=chords[i],shown=gaShapes.chords[i],v=gaShapes.path[i],on=k===gaCards.of[now.chord];
  return '<button type="button" class="gp-chord'+state(on,k===gaCards.of[now.next],places.every(out))+'" data-ga-shape="'+k+'"'+current(on)+' onclick="gaJumpCard('+k+')"><span class="gp-chord-head"><b>'+escapeHTML(gaName(i))+'</b><small>'+(v?escapeHTML(gpPositionName(v)):'')+'</small></span>'+(v?gsDiagram(shown,v):'<span class="small">'+t('No playable shape.','Không có thế bấm được.')+'</span>')+'</button>';
 }).join('');
 const chip=i=>{const on=i===now.chord;return '<button type="button" class="song-chord-chip'+state(on,i===now.next,out(i))+'" data-ga-chord="'+i+'"'+current(on)+' onclick="gaJump('+i+')">'+escapeHTML(gaName(i))+'</button>';};
 const words=gaWordsSheet(chip);
 const controls='<div class="ga-controls">'+picker+gaField('pattern',t('Style and pattern','Phong cách và kiểu đệm'),"gaSet('pattern',this.value)",gaPatternOptions())+'<div class="field ga-bpm"><label for="ga-bpm">BPM</label><input id="ga-bpm" type="number" min="30" max="240" value="'+data.bpm+'" onchange="gaSet(\'bpm\',this.value)"></div></div>'+
  '<p class="small ga-how">'+t(...pattern.how)+'</p>'+(id.startsWith('song:')?'<div class="ga-capo">'+gaField('capo','Capo','gaSetCapo(this.value)',opts([0,1,2,3,4,5,6,7,8,9,10,11].map(v=>[v,v?String(v):t('None','Không')]),data.capo))+(data.capo?'<p class="small" role="status">'+t('Capo on fret '+data.capo+'. The diagrams are the shapes you play; they sound '+data.capo+' semitones higher.','Kẹp capo ngăn '+data.capo+'. Sơ đồ là thế tay, tiếng phát ra cao hơn '+data.capo+' nửa cung.')+'</p>':'')+'</div>':'')+(pattern.power?gaCheck('power',t('Play power chords (root and 5th, no 3rd)','Đánh power chord (gốc và quãng 5, bỏ quãng 3)')):'');
 const transport='<div class="bs-bar"><button type="button" id="ga-play" class="btn" onclick="gaToggle()">'+t('Play','Phát')+'</button><button type="button" id="ga-stop" class="btn secondary" onclick="gaStop()"'+(gaState==='stopped'&&gaPreview===null?' disabled':'')+'>'+t('Stop','Dừng')+'</button><p id="gaStatus" class="small" role="status">'+(gaState==='paused'?t('Paused.','Đã tạm dừng.'):t('Ready.','Sẵn sàng.'))+'</p></div>';
 const notes=[],estimated=chords.filter(x=>!x.known).length;
 if(line.bar.adapted&&!line.bar.edited)notes.push(gaAdaptText(data.meter));
 if(estimated)notes.push(t(estimated+' of '+chords.length+' chord lengths are estimated (marked ?). A chord chart does not give exact timing or the original arrangement.','Độ dài '+estimated+'/'+chords.length+' hợp âm là ước lượng (đánh dấu ?). Bảng hợp âm không cho biết nhịp chính xác hay bản phối gốc.'));
 if(line.segments.some(s=>s.cells.some(x=>x.added)))notes.push(t('A “+” marks a stroke added so a new chord sounds as soon as it starts.','Dấu “+” là cú đánh thêm vào để hợp âm mới vang ngay khi bắt đầu.'));
 if(line.lead||line.tail){
  const pad=[[line.lead,'before the first chord','trước hợp âm đầu'],[line.tail,'after the last chord','sau hợp âm cuối']].filter(x=>x[0]).map(([ticks,en,vi])=>t(ticks/bsBeat+' beat '+en,ticks/bsBeat+' phách '+vi)).join(t(' and ',' và '));
  notes.push(t('These chords do not begin and end on a beat. Playback adds a rest of '+pad+' so the metronome stays steady; chord lengths are unchanged.','Đoạn này không bắt đầu và kết thúc đúng phách. Khi phát có thêm khoảng nghỉ '+pad+' để máy đếm nhịp luôn đều; độ dài hợp âm không đổi.'));
 }
 if(data.trimmed)notes.push(t('Only the first '+bsMaxChords+' chords are used.','Chỉ dùng '+bsMaxChords+' hợp âm đầu.'));
 const chordOptions=chords.map((x,i)=>[i,(i+1)+'. '+x.label]);
 const about=fold('ga-about',t('How to play it, when and common mistakes','Cách đánh, khi nào dùng và lỗi thường gặp'),'<p><b>'+t('How','Cách đánh')+':</b> '+t(...pattern.how)+'</p><p><b>'+t('When','Khi nào')+':</b> '+t(...pattern.when)+'</p><p><b>'+t('Watch out','Lưu ý')+':</b> '+t(...pattern.mistake)+'</p><p class="small">'+t('These patterns are examples, not rules for a genre. Playback is a simple synth: accents are louder, muted strokes are a short chop and palm muting a short, dull note. It does not sound like a real guitar.','Các kiểu này là ví dụ, không phải quy tắc của thể loại. Âm phát là tổng hợp đơn giản: nốt nhấn to hơn, chặn tiếng là tiếng cụt, palm mute là nốt ngắn và đục. Không giống guitar thật.')+'</p>');
 const edit=fold('ga-editor',t('Edit the pattern','Sửa kiểu đệm'),gaEditor());
 const levels={beginner:t('Beginner','Mới học'),intermediate:t('Intermediate','Trung cấp'),advanced:t('Advanced','Nâng cao')};
 const settings=fold('ga-settings',t('More settings','Tùy chỉnh thêm'),
  '<div class="bs-row">'+gaCheck('countIn',t('One-bar count-in','Đếm vào một ô'))+gaCheck('click',t('Metronome','Máy đếm nhịp'))+gaCheck('loop',t('Loop','Lặp lại'))+gaCheck('slow',t('Slow practice','Tập chậm'))+'</div>'+
  '<div class="bs-fields">'+gaField('level',t('Chord shape difficulty','Độ khó thế bấm'),"gaSet('level',this.value)",opts(gsLevels.map(l=>[l,levels[l]]),gpPrefs.level))+
  gaField('from',t('From chord','Từ hợp âm'),"gaSection('from',this.value)",opts(chordOptions,line.from))+gaField('to',t('To chord','Đến hợp âm'),"gaSection('to',this.value)",opts(chordOptions,line.to))+
  (id==='manual'||id==='picked'?gaField('meter',t('Beats per bar','Số phách mỗi ô'),"gaSet('meter',this.value)",opts(bsMeters,data.meter)):'')+'</div>'+
  '<div class="bs-row"><span class="small">'+t('Transpose','Chuyển tông')+'</span><button type="button" id="ga-transpose-down" class="btn secondary" onclick="gaTranspose(-1)" aria-label="'+t('Transpose down','Giảm tông')+'">−</button><strong>'+(gaS.transpose>0?'+':'')+gaS.transpose+'</strong><button type="button" id="ga-transpose-up" class="btn secondary" onclick="gaTranspose(1)" aria-label="'+t('Transpose up','Tăng tông')+'">+</button>'+
  '<button type="button" class="btn ghost" onclick="gaPositions()">'+t('Compare and keep chord shapes','So sánh và giữ thế bấm')+'</button></div>');
 const timing=fold('ga-timing',t('Beats per chord','Số phách mỗi hợp âm'),'<p class="small">'+t('For songs and your progression, chord lengths and tempo are shared with bass Play Along and piano Accompaniment.','Với bài hát và vòng của bạn, độ dài hợp âm và tốc độ dùng chung với đệm bass và đệm piano.')+'</p><div class="bs-fields">'+chords.map((x,i)=>'<div>'+gaField('beats-'+i,(i+1)+'. '+escapeHTML(x.label)+(x.known?'':' ?'),'gaSetBeats('+i+',this.value)',opts([...new Set([...bsBeatChoices,x.beats])].sort((a,b)=>a-b).map(v=>[v,v+' '+t('beats','phách')]),x.beats))+'</div>').join('')+'</div>'+(chords.some(x=>x.edited)?'<div class="bs-row"><button type="button" id="ga-reset" class="btn ghost" onclick="gaResetBeats()">'+t('Reset these lengths','Đặt lại độ dài')+'</button></div>':''));
 const info=id==='manual'||id==='picked'?'':escapeHTML(data.title)+' · '+t('Key ','Tông ')+songNames[data.key]+(data.mode==='minor'?'m':'')+' · ';
 return '<div class="ga-content">'+head+'<section class="card ga-top">'+controls+typed+'</section>'+
  '<div class="ga-sheet" role="group" aria-label="'+t('Chords in this song','Các hợp âm trong bài')+'">'+sheet+'</div>'+
  '<section class="card ga-lyrics" id="gaLyrics" tabindex="0" aria-label="'+t('Song with its chords','Bài hát kèm hợp âm')+'">'+words+'</section>'+
  '<section class="card ga-stage" id="gaStage" data-n="'+n+'">'+gaStage(n)+'</section>'+transport+
  (notes.length?'<div class="bs-notice" role="note">'+notes.map(x=>'<p class="small">'+x+'</p>').join('')+'</div>':'')+
  '<section class="card ga-more"><p class="small">'+info+data.meter+' '+t('beats per bar','phách mỗi ô')+'</p>'+about+edit+settings+timing+'</section></div>';
}
