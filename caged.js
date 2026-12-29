'use strict';
// CAGED Explorer: the five open major chord shapes moved up the neck.
// Each template is the open chord; adding the same number of frets to every string moves it to a new key.
const cagedForms={
 C:{pc:0,major:[-1,3,2,0,1,0],minor:[-1,3,1,0,1,-1]},
 A:{pc:9,major:[-1,0,2,2,2,0],minor:[-1,0,2,2,1,0]},
 G:{pc:7,major:[3,2,0,0,0,3],minor:[3,1,0,0,3,3]},
 E:{pc:4,major:[0,2,2,1,0,0],minor:[0,2,2,0,0,0]},
 D:{pc:2,major:[-1,-1,0,2,3,2],minor:[-1,-1,0,2,3,1]}
};
const cagedOrder=['C','A','G','E','D'];
const cagedLayers={
 chord:{ints:null},arpeggio:{ints:null},
 scale:{major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10]},
 pentatonic:{major:[0,2,4,7,9],minor:[0,3,5,7,10]}
};
const cagedText={
 C:{rhythm:['Strum from the A string. The shape reaches down the neck from the root, so it sounds open and ringing.','Quạt từ dây A. Hình này trải về phía đầu đàn tính từ nốt gốc nên nghe thoáng và ngân.'],solo:['The root sits on the A and B strings. Aim for the 3rd on the D string to make a phrase sound settled.','Nốt gốc nằm ở dây A và B. Nhắm vào quãng 3 trên dây D để câu nhạc nghe trọn vẹn.']},
 A:{rhythm:['A compact barre with its root on the A string. It is a standard rhythm shape; you may play only the middle strings.','Thế chặn gọn có nốt gốc trên dây A. Đây là thế đệm quen thuộc; bạn có thể chỉ quạt các dây giữa.'],solo:['Start or finish phrases on the A-string root, then use the B and G strings for the melody.','Bắt đầu hoặc kết câu ở nốt gốc trên dây A, rồi dùng dây B và G cho giai điệu.']},
 G:{rhythm:['A wide shape that is tiring to hold in full. In songs, play just three or four neighbouring strings of it.','Hình rộng, giữ trọn sẽ mỏi tay. Khi đệm hát, chỉ cần chơi ba hoặc bốn dây liền nhau.'],solo:['The root is on both E strings. It overlaps the familiar pentatonic boxes, a good place for fills.','Nốt gốc nằm trên cả hai dây Mi. Vùng này trùng với các ô ngũ cung quen thuộc, rất hợp để chèn câu.']},
 E:{rhythm:['The classic barre chord with its root on the low E string. It gives the fullest rhythm sound.','Thế chặn kinh điển có nốt gốc trên dây Mi trầm. Cho tiếng đệm dày nhất.'],solo:['Three roots make it easy to find home. Practise landing on the root after every short phrase.','Có ba nốt gốc nên dễ tìm nốt chủ. Tập kết thúc mỗi câu ngắn ở nốt gốc.']},
 D:{rhythm:['A small, bright shape on the top four strings. Use it for light strumming or arpeggios.','Hình nhỏ và sáng trên bốn dây cao. Hợp để quạt nhẹ hoặc rải.'],solo:['Its 3rd is on the high E string, a strong note to end a melody on.','Quãng 3 nằm trên dây Mi cao, nốt mạnh để kết giai điệu.']}
};
let cgRoot=0,cgQuality='major',cgForm=0,cgView='shape',cgLayer='chord',cgFeedback='';
// The five forms of a key, ordered from the nut upward. The order is always a rotation of C A G E D.
function cagedShapes(root,quality='major'){
 return cagedOrder.map(name=>{
  const form=cagedForms[name],offset=gsMod(root-form.pc);
  const positions=form[quality].map(f=>f<0?-1:f+offset);
  const frets=positions.filter(f=>f>=0);
  return {name,offset,positions,min:Math.min(...frets),max:Math.max(...frets)};
 }).sort((a,b)=>a.offset-b.offset);
}
// The form above the last one is the first form again, one octave (12 frets) higher.
function cagedNext(shapes,i){const n=shapes[(i+1)%5];return i<4?n:{...n,positions:n.positions.map(f=>f<0?-1:f+12),min:n.min+12,max:n.max+12}}
// Notes two forms share: the same string and fret.
const cagedShared=(a,b)=>a.positions.map((f,s)=>f>=0&&f===b.positions[s]?s+':'+f:null).filter(Boolean);
const cagedChord=(root,quality)=>gsChord(root,quality==='minor'?'m':'');
function cagedLayerInts(layer,quality){return layer==='chord'||layer==='arpeggio'?(quality==='minor'?[0,3,7]:[0,4,7]):cagedLayers[layer][quality]}
function cagedWindow(shape){const from=Math.max(0,shape.min-(cgLayer==='chord'?0:1));return [from,Math.max(from+4,shape.max+(cgLayer==='chord'?0:1))]}
const cagedDegree=(interval,quality)=>({0:'1',2:'2',3:'♭3',4:'3',5:'4',7:'5',8:'♭6',9:'6',10:'♭7',11:'7'})[interval];
// Spells scale notes by their degree so that, for example, G major shows F♯.
function cagedName(root,interval){
 const tonic=songNames[root],degree=Number(cagedDegree(interval).replace(/[^0-9]/g,''));
 const letter=songLetters[(songLetters.indexOf(tonic[0])+degree-1)%7],diff=(gsMod(root+interval)-songNatural[letter]+18)%12-6;
 return Math.abs(diff)>1?songNames[gsMod(root+interval)]:letter+(diff>0?'♯':diff<0?'♭':'');
}
function cgSet(key,value){
 gsStop();cgFeedback='';
 if(key==='root')cgRoot=flNumber(value,0,11,cgRoot,true);
 if(key==='quality'&&['major','minor'].includes(value))cgQuality=value;
 if(key==='form')cgForm=flNumber(value,0,4,0,true);
 if(key==='view'&&['shape','neck'].includes(value))cgView=value;
 if(key==='layer'&&flOwn(cagedLayers,value))cgLayer=value;
 gsRender();
}
function cgStep(delta){cgSet('form',(cgForm+delta+5)%5)}
function cgTap(s,f){
 const m=gsOpen[s]+f;playNote(m,.8,'guitar');gsFlash(s,f);
 const interval=gsMod(m-cgRoot),inLayer=cagedLayerInts(cgLayer,cgQuality).includes(interval);
 cgFeedback=(inLayer?cagedName(cgRoot,interval)+' · '+cagedDegree(interval):songNames[m%12]+' · '+gsT('not in this layer','không thuộc lớp này'))+' · '+gsT('fret ','ngăn ')+f;
 const el=document.getElementById('cgFeedback');if(el)el.textContent=cgFeedback;
}
function cgPlay(){
 gsStop();const shape=cagedShapes(cgRoot,cgQuality)[cgForm];audio();
 if(cgLayer==='chord'){gsStrum(shape,true);return;}
 // Scale and arpeggio layers: every layer note in the window, low to high and back.
 const [from,to]=cagedWindow(shape),ints=cagedLayerInts(cgLayer,cgQuality),byPitch=new Map();
 for(let s=0;s<6;s++)for(let f=from;f<=to;f++){const m=gsOpen[s]+f;if(ints.includes(gsMod(m-cgRoot)))byPitch.set(m,{s,f});}
 const up=[...byPitch.keys()].sort((a,b)=>a-b),start=Math.max(0,up.findIndex(m=>m%12===cgRoot)),run=up.slice(start);
 [...run,...run.slice(0,-1).reverse()].forEach((m,i)=>seqTimers.push(setTimeout(()=>{const p=byPitch.get(m);playNote(m,.45,'guitar');gsFlash(p.s,p.f)},i*300)));
}
function cagedPage(){
 const shapes=cagedShapes(cgRoot,cgQuality),shape=shapes[cgForm],next=cagedNext(shapes,cgForm),c=cagedChord(cgRoot,cgQuality),ints=cagedLayerInts(cgLayer,cgQuality);
 const full=cgView==='neck',[from,to]=full?[0,Math.max(15,shapes[4].max)]:cagedWindow(shape);
 const layerName={chord:gsT('Chord tones','Nốt hợp âm'),arpeggio:gsT('Arpeggio (chord notes one at a time)','Hợp âm rải (từng nốt hợp âm)'),scale:cgQuality==='minor'?gsT('Natural minor scale','Âm giai thứ tự nhiên'):gsT('Major scale','Âm giai trưởng'),pentatonic:cgQuality==='minor'?gsT('Minor pentatonic','Ngũ cung thứ'):gsT('Major pentatonic','Ngũ cung trưởng')};
 const overlap=new Set(cagedShared(shape,next));
 const cell=(s,f)=>{
  const interval=gsMod(gsOpen[s]+f-cgRoot),inShape=shape.positions[s]===f,shared=full&&overlap.has(s+':'+f);
  const inLayer=ints.includes(interval)&&(full||cgLayer!=='chord');
  if(!inShape&&!inLayer)return {};
  const chordTone=cagedLayerInts('chord',cgQuality).includes(interval);
  return {label:cagedName(cgRoot,interval),sub:cagedDegree(interval),cls:(interval===0?'gs-isroot ':'')+(inShape?'gs-shape':chordTone?'gs-chordtone':'gs-scaletone')+(shared?' gs-shared':''),aria:cagedName(cgRoot,interval)+(inShape?gsT(', in the shape',', thuộc hình'):'')+(shared?gsT(', shared with the next shape',', chung với hình kế'):'')};
 };
 const minorName=rootNames[gsMod(cgRoot+9)];
 const note=cgQuality==='minor'?gsT('These are minor adaptations: each major form with its 3rds lowered one fret. CAGED itself names the five major chord forms.','Đây là các biến thể thứ: mỗi hình trưởng được hạ quãng 3 xuống một ngăn. Bản thân CAGED là tên năm hình hợp âm trưởng.'):
  gsT('Major pentatonic of '+songNames[cgRoot]+' has the same notes as '+minorName+' minor pentatonic. In blues and rock, players also use '+songNames[cgRoot]+' minor pentatonic over a major chord for a tense, bluesy colour.','Ngũ cung trưởng '+songNames[cgRoot]+' có cùng nốt với ngũ cung thứ '+minorName+'. Trong blues và rock, người chơi còn dùng ngũ cung thứ '+songNames[cgRoot]+' trên hợp âm trưởng để tạo màu căng, đậm chất blues.');
 const text=cagedText[shape.name];
 return gsPage(gsT('CAGED explorer','Khám phá CAGED'),gsT('One chord, five places on the neck. Each place reuses the look of an open C, A, G, E or D chord.','Một hợp âm, năm vị trí trên cần đàn. Mỗi vị trí giống hình hợp âm mở C, A, G, E hoặc D.'),`<section class="card gs-card">
 <div class="gs-pick">${gsSelect('cgRoot',gsT('Key','Tông'),gsRootItems(),cgRoot,"cgSet('root',this.value)")}${gsSelect('cgLayer',gsT('Show','Hiển thị'),Object.keys(cagedLayers).map(k=>[k,layerName[k]]),cgLayer,"cgSet('layer',this.value)")}</div>
 <div class="gs-stepper"><button type="button" class="btn secondary" data-gs-key="prev" onclick="cgStep(-1)">${gsT('Previous','Trước')}</button><h2 aria-live="polite">${escapeHTML(c.label)} · ${gsT('Form '+shape.name,'Hình '+shape.name)}${cgQuality==='minor'?' ('+gsT('minor adaptation','biến thể thứ')+')':''}<small>${gsT('frets ','ngăn ')}${shape.min}–${shape.max} · ${cgForm+1}/5</small></h2><button type="button" class="btn secondary" data-gs-key="next" onclick="cgStep(1)">${gsT('Next','Sau')}</button></div>
 ${gsNeck(from,to,cell,'cgTap',gsT('CAGED fretboard','Cần đàn CAGED'))}
 <p class="small" id="cgFeedback" role="status">${escapeHTML(cgFeedback)}</p>
 <div class="gs-legend"><span><i class="gs-key-root"></i>${gsT('Root (square)','Nốt gốc (vuông)')}</span><span><i class="gs-key-shape"></i>${gsT('Shape','Hình đang chọn')}</span>${cgLayer!=='chord'||full?`<span><i class="gs-key-chord"></i>${gsT('Other chord tones','Nốt hợp âm khác')}</span><span><i class="gs-key-scale"></i>${gsT('Scale notes (dashed)','Nốt âm giai (viền đứt)')}</span>`:''}${full?`<span><i class="gs-key-shared"></i>${gsT('Also in form '+next.name,'Cũng thuộc hình '+next.name)}</span>`:''}</div>
 <div class="actions"><button type="button" class="btn" onclick="cgPlay()">${gsT('Play','Nghe')}</button><button type="button" class="btn ghost" onclick="gsStop()">${gsT('Stop','Dừng')}</button>${gsBtn(gsT('Full neck','Cả cần đàn'),"cgSet('view','"+(full?'shape':'neck')+"')",full,'data-gs-key="view"')}</div>
 ${fold('cg-shape',gsT('How to use this shape','Cách dùng hình này'),`<h3>${gsT('Rhythm','Đệm')}</h3><p>${gsT(...text.rhythm)}</p><h3>${gsT('Soloing','Solo')}</h3><p>${gsT(...text.solo)}</p><p class="small">${gsT('This shape shares '+overlap.size+(overlap.size===1?' note':' notes')+' with form '+next.name+'. Use them as the doorway between the two.','Hình này có '+overlap.size+' nốt chung với hình '+next.name+'. Dùng chúng làm cửa nối giữa hai hình.')}</p>`)}
 ${fold('cg-practice',gsT('Practice exercises','Bài tập'),`<ol><li>${gsT('Strum the shape four times, then say where each root is.','Quạt hình bốn lần, rồi đọc vị trí từng nốt gốc.')}</li><li>${gsT('Set “Show” to Arpeggio. Play up and down slowly, pausing on the root.','Chọn “Hiển thị” là Hợp âm rải. Chơi đi lên rồi đi xuống chậm, dừng ở nốt gốc.')}</li><li>${gsT('Set “Show” to Major or Minor pentatonic. Make a four-note phrase that ends on a chord tone.','Chọn “Hiển thị” là Ngũ cung. Tạo câu bốn nốt kết ở một nốt hợp âm.')}</li><li>${gsT('Press Next and repeat. Move between the two shapes through their shared notes.','Bấm Sau và lặp lại. Chuyển giữa hai hình qua các nốt chung.')}</li></ol>`)}
 ${fold('cg-more',gsT('Major or minor, and scale notes','Trưởng hoặc thứ, và nốt âm giai'),`${gsSelect('cgQuality',gsT('Chord','Hợp âm'),[['major',gsT('Major forms','Hình trưởng')],['minor',gsT('Minor adaptations','Biến thể thứ')]],cgQuality,"cgSet('quality',this.value)")}<p class="small">${note}</p>`)}
 <div class="actions"><button type="button" class="btn secondary" onclick="gsSoloFromCaged()">${gsT('Solo in this position','Solo ở vị trí này')}</button></div>
 </section>`);
}
