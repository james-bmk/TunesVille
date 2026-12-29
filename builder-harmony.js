'use strict';
// Harmony for the Progression builder: what each chord does in the chosen key, what could follow it
// and what could replace it. Keys come from the Theory module, chord tones from the shared chord
// definitions and key roles from Chord Intelligence. Everything here is an option, never a rule.
// Bilingual text lives here (bhT); it renders inside .bld-content, which vi.js skips. Nothing is stored.
const bhT=(en,vi)=>uiLang==='vi'?vi:en;
const bhModeNames={major:['Major','Trưởng'],minor:['Natural minor','Thứ tự nhiên'],dorian:['Dorian','Dorian'],phrygian:['Phrygian','Phrygian'],lydian:['Lydian','Lydian'],mixolydian:['Mixolydian','Mixolydian'],locrian:['Locrian','Locrian']};
const bhAscii=text=>text.replace(/♯/g,'#').replace(/♭/g,'b');
const bhRaw=c=>bhAscii(c.label);
const bhMod=n=>((n%12)+12)%12;
function bhKey(){
 const id=builder.mode,index=thModes.indexOf(id),mode=theoryModes[index],tonic=rootNames[builder.key];
 return {id,pc:builder.key,mode,tonic,pcs:thNotes(tonic,mode).map(songPC),minor:id==='minor',modal:id!=='major'&&id!=='minor',name:tonic+' '+bhT(...bhModeNames[id])};
}
// A note name that suits the key: scale notes keep their scale letter, others follow their degree.
function bhSpell(pc,key){
 const off=bhMod(pc-key.pc),degree=key.pcs.indexOf(pc),name=bhAscii(thSpell(key.tonic,off,degree>=0?degree:[0,1,1,2,2,3,3,4,5,5,6,6][off]));
 return !/^[A-G](#|b)?$/.test(name)||degree<0&&/^(E#|B#|Cb|Fb)$/.test(name)?bhAscii(songNames[pc]):name;
}
// A temporary V or tritone substitute is spelled from the chord it points to: a fifth or a step above it.
function bhToward(target,semitones,letters,q,key){
 const goal=bhSpell(target,key),letter=songLetters[(songLetters.indexOf(goal[0])+letters)%7],d=bhMod(target+semitones-songNatural[letter]+6)-6;
 const name=letter+(d>0?'#'.repeat(d):'b'.repeat(-d));
 return (/^[A-G](#|b)?$/.test(name)&&!/^(E#|B#|Cb|Fb)$/.test(name)?name:bhSpell(bhMod(target+semitones),key))+q;
}
// A slash bass is spelled as the chord tone it is, where it is one.
function bhAddBass(raw,pc,key){
 const c=parseSongChord(raw);let name=c.pcs.includes(pc)?bhAscii(songSpell(c,pc)):'';
 if(!/^[A-G](#|b)?$/.test(name))name=bhSpell(pc,key);
 return raw+'/'+name;
}
// A chord symbol from its pitch classes.
function bhBuild(pc,q,bass,key){
 const raw=bhSpell(pc,key)+(q==='69'?'6/9':q);
 return Number.isInteger(bass)&&bass!==pc?bhAddBass(raw,bass,key):raw;
}
const bhDiatonic=(c,key)=>ciWithin(c,key.pcs)&&key.pcs.includes(c.bass);
const bhDominantType=c=>ciFamily(c.q)==='dominant'||c.q==='7sus4';
const bhOutside=(c,key)=>[...new Set([...c.pcs,c.bass])].filter(p=>!key.pcs.includes(p)).map(p=>ciName(c,p));
// The scale degree a non-diatonic dominant would lead to as a temporary V, or -1.
function bhSecondaryTarget(c,key){
 if(!(bhDominantType(c)||c.q==='')||bhDiatonic(c,key))return -1;
 const target=key.pcs.indexOf(bhMod(c.pc+5));
 return target>0&&builderModes[key.id].tri[target]!=='dim'?target:-1;
}
const bhNumeralBase=['I','♭II','II','♭III','III','IV','♯IV','V','♭VI','VI','♭VII','VII'];
// Roman numeral against the chosen key. A slash bass is named by the chord tone or note in the bass.
function bhRoman(c,key){
 const off=bhMod(c.pc-key.pc),degree=key.pcs.indexOf(c.pc);
 let n=degree>=0?builderModes[key.id].roman[degree].replace('°','').toUpperCase():key.minor&&[4,9,11].includes(off)&&!(off===11&&c.q.startsWith('dim'))?'♮'+['III','VI','VII'][[4,9,11].indexOf(off)]:bhNumeralBase[off];
 if(c.labels.includes('♭3'))n=n.toLowerCase();
 const suffix=c.q==='m7b5'?'ø7':c.q==='dim'?'°':c.q==='dim7'?'°7':c.q==='aug'?'+':c.q==='m'?'':songQualitySuffix(c.q.replace(/^m(?!aj)/,''));
 const tone=c.labels[c.pcs.indexOf(c.bass)];
 return n+suffix+(c.bass!==c.pc?' ('+bhT('bass ','bass ')+(tone||c.bassName)+')':'');
}
const bhDegreeName=(degree,key)=>builderModes[key.id].roman[degree];
// The numeral with what follows taken into account: V7/x and tritone substitutes are only named when they resolve.
function bhRomanIn(c,next,key){
 if(next&&bhDominantType(c)&&c.pc===bhMod(next.pc+1)&&!bhDiatonic(c,key)){const to=key.pcs.indexOf(next.pc);if(to===0)return 'subV7';if(to>0)return 'subV7/'+bhDegreeName(to,key);}
 const target=bhSecondaryTarget(c,key);
 if(next&&target>=0&&next.pc===key.pcs[target])return (c.q===''?'V':'V'+songQualitySuffix(c.q))+'/'+bhDegreeName(target,key);
 return bhRoman(c,key);
}
const bhFunctions={tonic:['Tonic (home)','Chủ âm'],predominant:['Predominant','Tiền át'],dominant:['Dominant','Át'],context:['Context-dependent','Tùy ngữ cảnh']};
const bhFunctionWhy={
 tonic:['Home. It sounds settled, so it can start or end a phrase.','Chủ âm. Nghe yên ổn nên có thể mở hoặc kết một câu.'],
 predominant:['Moves away from home and often sets up the dominant (V).','Rời chủ âm và thường dọn đường cho hợp âm át (V).'],
 dominant:['Builds tension that wants to resolve.','Tạo sức căng muốn được giải quyết.'],
 context:['Colour or a side step: the chords around it decide how it feels.','Màu sắc hoặc bước rẽ: các hợp âm xung quanh quyết định cảm giác của nó.']
};
// A possible function, not a verdict. Modes and ambiguous chords stay context-dependent.
function bhFunction(c,next,key){
 const degree=key.pcs.indexOf(c.pc),diatonic=bhDiatonic(c,key),dominant=bhDominantType(c),off=bhMod(c.pc-key.pc),out=(id,why=bhFunctionWhy[id])=>({id,label:bhFunctions[id],why});
 if(off===0){
  if(diatonic)return out('tonic');
  if(dominant)return out('context',['A dominant chord on the home note: home in blues and funk, or a V leading to the IV. Context decides.','Hợp âm át trên chủ âm: là chủ âm trong blues, funk, hoặc là V dẫn tới IV. Ngữ cảnh quyết định.']);
 }
 const resolves=next&&(next.pc===bhMod(c.pc+5)||next.pc===bhMod(c.pc+11))&&key.pcs.includes(next.pc);
 if(dominant&&resolves)return out('dominant',['Builds tension that '+next.label+' resolves.','Tạo sức căng và '+next.label+' giải quyết nó.']);
 if(key.modal)return out('context',['A mode has its own pull: chords mostly colour the home chord rather than follow major-key roles.','Điệu thức có lực kéo riêng: hợp âm chủ yếu tô màu cho chủ âm, không theo vai trò như giọng trưởng.']);
 if(off===7&&(c.labels.includes('3')||c.q.includes('sus'))&&(diatonic||key.minor&&ciWithin(c,[0,2,3,5,7,8,11].map(s=>bhMod(key.pc+s)))))return out('dominant');
 if(next&&c.q.startsWith('dim')&&next.pc===bhMod(c.pc+1))return out('dominant',['A passing chord that pushes up a half step into '+next.label+'.','Hợp âm lướt đẩy lên nửa cung vào '+next.label+'.']);
 if(diatonic)return out((key.minor?['tonic','predominant','context','predominant','context','context','context']:['tonic','predominant','context','predominant','dominant','context','dominant'])[degree]);
 if(key.minor&&off===11&&c.q.startsWith('dim'))return out('dominant');
 const target=bhSecondaryTarget(c,key);
 if(target>=0&&dominant){const goal=builderChordAt(target).quality.label;return out('context',['It could be a temporary V leading to '+goal+', but the next chord does not take it there.','Có thể là V tạm dẫn tới '+goal+', nhưng hợp âm sau không đi theo hướng đó.']);}
 return out('context');
}
// What happens between a chord and the one after it.
function bhTension(c,next,key){
 if(!next)return bhT('This is the last chord. Without loop, the music ends on it.','Đây là hợp âm cuối. Nếu không lặp, nhạc kết ở đây.');
 const down5=next.pc===bhMod(c.pc+5),third=next.labels.findIndex(l=>/^(3|♭3)$/.test(l));
 if(bhDominantType(c)&&down5&&c.labels.includes('3')&&c.labels.includes('♭7')&&third>=0)return bhT('Tension releases: ','Sức căng được giải tỏa: ')+ciName(c,bhMod(c.pc+4))+' → '+next.rootName+', '+ciName(c,bhMod(c.pc+10))+' → '+ciName(next,next.pcs[third])+'.';
 if(c.q.includes('sus')&&next.pc===c.pc&&third>=0)return bhT('The suspended note moves to the 3rd and the tension lets go.','Nốt treo chuyển về quãng 3 và sức căng được buông.');
 if(bhDominantType(c)&&c.pc===bhMod(next.pc+1))return bhT('Everything can slide down a half step into ','Mọi nốt có thể trượt xuống nửa cung vào ')+next.label+'.';
 const fn=bhFunction(c,next,key).id;
 if(bhMod(c.pc-key.pc)===7&&bhMod(next.pc-key.pc)===(key.minor?8:9))return bhT('A surprise: you expect home, but '+next.label+' delays it.','Bất ngờ: tai chờ về chủ âm, nhưng '+next.label+' trì hoãn nó.');
 if(next.pc===key.pc&&c.pc!==key.pc)return bhT('Arrives home on '+next.label+', so the phrase feels finished.','Về chủ âm '+next.label+', nên câu nghe trọn.');
 if(fn==='dominant')return bhT('The pull is left hanging, because '+next.label+' is not where it points.','Lực kéo còn treo lại, vì '+next.label+' không phải nơi nó hướng tới.');
 if(fn==='tonic')return bhT('Leaves home toward '+next.label+', which opens the phrase up.','Rời chủ âm sang '+next.label+', mở câu nhạc ra.');
 return bhT('A gentle change of colour into '+next.label+'.','Đổi màu nhẹ sang '+next.label+'.');
}
// Shared notes stay where they are; the notes that leave move to the new ones by the shortest path.
function bhVoiceLead(a,b){
 const from=cpStack(a,a.ints,48+a.pc),leaving=from.filter(m=>!b.pcs.includes(m%12)),anchors=leaving.length?leaving:from;
 // Try each new note in the octave nearest every leaving note and keep the smallest total movement.
 let tries=[[]];for(const pc of b.pcs.filter(p=>!a.pcs.includes(p))){const spots=[...new Set(anchors.map(m=>m+bhMod(pc-m+5)-5))];tries=tries.flatMap(t=>spots.map(m=>[...t,m])).slice(0,800);}
 const held=[...new Set(leaving)].sort((x,y)=>x-y),move=tries.map(t=>cpCompare(held,t.sort((x,y)=>x-y))).reduce((x,y)=>y.cost<x.cost?y:x);
 return {common:a.pcs.filter(p=>b.pcs.includes(p)),...move};
}
function bhVoiceText(a,b){
 const v=bhVoiceLead(a,b),out=[bhT('Common tones: ','Nốt chung: ')+(v.common.length?ciNames(a,v.common):bhT('none','không có'))+'.'];
 for(const [x,y] of v.moved){const d=y-x,size=Math.abs(d);out.push(ciName(a,bhMod(x))+' → '+ciName(b,bhMod(y))+': '+bhT((d>0?'up ':'down ')+size+(size===1?' half step':' half steps'),(d>0?'lên ':'xuống ')+size+' nửa cung')+'.');}
 if(v.added.length)out.push(bhT('New notes: ','Nốt thêm: ')+[...new Set(v.added.map(m=>ciName(b,bhMod(m))))].join(' ')+'.');
 if(v.released.length)out.push(bhT('Notes to let go: ','Nốt bỏ: ')+[...new Set(v.released.map(m=>ciName(a,bhMod(m))))].join(' ')+'.');
 return out;
}

// ---------- Suggestions ----------
const bhSafeWhy={
 major:[['Home: settled and complete.','Chủ âm: yên và trọn vẹn.'],['Steps away from home and sets up V.','Rời chủ âm và dọn đường cho V.'],['A soft stand-in for home.','Thay thế nhẹ cho chủ âm.'],['Opens up: go on to V or back home.','Mở ra: đi tiếp tới V hoặc về chủ âm.'],['Builds tension that wants to go home.','Tạo sức căng muốn về chủ âm.'],['Relative minor: a sadder resting place.','Thứ song song: điểm nghỉ trầm hơn.'],['Tense: usually passes on to home.','Căng: thường lướt về chủ âm.']],
 minor:[['Home: the minor centre.','Chủ âm thứ.'],['Dark step that leads toward v or V.','Bước tối dẫn tới v hoặc V.'],['Relative major: a brighter resting place.','Trưởng song song: điểm nghỉ sáng hơn.'],['Deepens the minor colour and sets up V.','Làm đậm màu thứ và dọn đường cho V.'],['The soft dominant of natural minor.','Hợp âm át nhẹ của thứ tự nhiên.'],['A warm lift away from home.','Nâng ấm áp rời chủ âm.'],['A step below home: on to III or back to i.','Dưới chủ âm một bậc: tới III hoặc về i.']]
};
// Likely degrees after each kind of chord, most usual first.
const bhOrder={start:[0,3,4,5,1,2,6],tonic:[3,4,5,1,2,6,0],predominant:[4,0,6,3,1,5,2],dominant:[0,5,3,2,1,4,6],context:[3,1,4,0,5,2,6]};
// The degree a previous secondary dominant or tritone substitute is pulling toward, or -1.
function bhPull(prev,key){
 if(!prev||!bhDominantType(prev)||bhDiatonic(prev,key))return -1;
 if(prev.pc===bhMod(key.pc+1))return 0;
 return bhSecondaryTarget(prev,key);
}
function bhSafeDegrees(prev,key){
 const kind=prev?bhFunction(prev,null,key).id:'start',pull=bhPull(prev,key);
 let order=[...bhOrder[kind]];
 if(key.modal){
  // In a mode: home first, then the chords that carry its characteristic note.
  const colour=bhMod(key.pc+key.mode.feature[0]);
  order=[0,...[1,2,3,4,5,6].sort((a,b)=>Number(builderChordAt(b).quality.pcs.includes(colour))-Number(builderChordAt(a).quality.pcs.includes(colour)))];
 }
 if(pull>=0)order=[pull,...order.filter(d=>d!==pull)];
 if(prev){const same=order.filter(d=>builderChordAt(d).quality.pc===prev.pc);order=[...order.filter(d=>!same.includes(d)),...same];}
 return order;
}
function bhSafe(prev,key){
 const pull=bhPull(prev,key),dominant=prev&&!key.modal&&bhFunction(prev,null,key).id==='dominant';
 return bhSafeDegrees(prev,key).map(degree=>{
  const chord=builderChordAt(degree).quality;let why=key.modal?null:bhSafeWhy[key.id][degree];
  if(key.modal)why=degree===0?['The home of this mode: return to it often.','Chủ âm của điệu thức: hãy quay về thường xuyên.']:chord.pcs.includes(bhMod(key.pc+key.mode.feature[0]))?['Carries the note that gives this mode its colour.','Có nốt tạo nên màu riêng của điệu thức.']:['Stays inside the mode.','Ở trong điệu thức.'];
  if(degree===pull)why=['Resolves '+prev.label+', which is pulling here.','Giải quyết '+prev.label+', vốn đang kéo về đây.'];
  else if(dominant&&degree===0)why=['Releases the tension of '+prev.label+'.','Giải tỏa sức căng của '+prev.label+'.'];
  else if(dominant&&degree===5)why=['A surprise landing instead of home.','Đáp bất ngờ thay vì về chủ âm.'];
  return {raw:bhRaw(chord),roman:bhRoman(chord,key),why};
 });
}
function bhItem(pc,q,key,why,roman,raw=bhBuild(pc,q,null,key)){return {raw,roman:roman||bhRoman(parseSongChord(raw),key),why};}
const bhColourTypes={'':['maj9','add9','maj7','69','6','9','13','7sus4','sus2','sus4'],m:['m9','m7','m11','madd9','m6'],dim:['m7b5']};
function bhColourful(prev,key){
 const out=[],top=bhSafeDegrees(prev,key).slice(0,3);
 for(const degree of top){
  const base=builderChordAt(degree).quality,pc=base.pc,dominant=builderModes[key.id].seven[degree]==='7';
  const types=(dominant?['9','13','7sus4','sus4']:bhColourTypes[builderModes[key.id].tri[degree]]).filter(q=>q!==base.q&&cpQualities[q].ints.every(i=>key.pcs.includes(bhMod(pc+i))));
  for(const q of types.slice(0,2)){const item=bhItem(pc,q,key,null),c=parseSongChord(item.raw),sound=ciQualities[q][0];const kind=bhHasThird(base)&&!bhHasThird(c)?['A suspended '+base.label+'. ','Phiên bản treo của '+base.label+'. ']:base.pcs.every(p=>c.pcs.includes(p))?['A richer '+base.label+'. ','Phiên bản giàu màu hơn của '+base.label+'. ']:['Another colour on '+base.label+'. ','Một màu khác của '+base.label+'. '];item.why=[kind[0]+sound[0],kind[1]+sound[1]];out.push(item);}
 }
 const first=builderChordAt(top[0]).quality,major=first.labels.includes('3'),pc=bhMod(first.pc+(major?9:3)),degree=key.pcs.indexOf(pc);
 if(degree>=0){const chord=builderChordAt(degree).quality;if(chord.pc!==prev?.pc&&ciWithin(chord,key.pcs))out.splice(2,0,{raw:bhRaw(chord),roman:bhRoman(chord,key),why:['Shares notes with '+first.label+', so it can stand in for it.','Có nốt chung với '+first.label+' nên có thể thay cho nó.']});}
 return out.slice(0,6);
}
const bhBorrowed={
 major:[[5,'m',['The minor iv: wistful, and it falls well back to I.','Hợp âm iv thứ: man mác, về I rất êm.']],[10,'',['A rock and pop lift: on to IV or I.','Cú nâng kiểu rock, pop: đi tiếp tới IV hoặc I.']],[8,'',['Big and cinematic: often on to ♭VII or V.','Rộng, đậm chất điện ảnh: thường đi tới ♭VII hoặc V.']],[3,'',['A bright, bluesy surprise.','Bất ngờ sáng và đậm blues.']],[2,'m7b5',['A darker way into V.','Đường vào V tối hơn.']]],
 minor:[[7,'7',['Raises the 7th note for a strong pull home (harmonic minor).','Nâng bậc 7 để kéo mạnh về chủ âm (thứ hòa thanh).']],[5,'',['A brighter IV, the Dorian colour.','IV sáng hơn, màu Dorian.']],[1,'',['Dramatic: often on to V.','Kịch tính: thường đi tới V.']],[0,'',['Ends a minor phrase on a major home chord.','Kết câu thứ bằng chủ âm trưởng.']]]
};
function bhAdventurous(prev,key){
 const home=builderChordAt(0).quality.label,safe=bhSafeDegrees(prev,key),out=[];
 const borrowed=(key.modal?[...bhBorrowed.major.slice(0,3),...bhBorrowed.minor.slice(0,2)]:bhBorrowed[key.id]).map(([s,q,why])=>({pc:bhMod(key.pc+s),q,why})).filter(x=>!cpQualities[x.q].ints.every(i=>key.pcs.includes(bhMod(x.pc+i))));
 out.push(...borrowed.slice(0,3).map(x=>bhItem(x.pc,x.q,key,x.why)));
 const targets=safe.filter(d=>d&&builderModes[key.id].tri[d]!=='dim'&&!bhDiatonic(cpChord(bhMod(key.pcs[d]+7),'7'),key));
 for(const d of targets.slice(0,2)){const goal=builderChordAt(d).quality.label;out.push(bhItem(bhMod(key.pcs[d]+7),'7',key,['A temporary V that leans into '+goal+'. Follow it with '+goal+'.','V tạm thời nghiêng về '+goal+'. Hãy nối tiếp bằng '+goal+'.'],'V7/'+bhDegreeName(d,key),bhToward(key.pcs[d],7,4,'7',key)));}
 out.push(bhItem(bhMod(key.pc+1),'7',key,['Tritone substitute for V: it slides down a half step into '+home+'.','Thay V bằng hợp âm cách ba cung: trượt xuống nửa cung vào '+home+'.'],'subV7',bhToward(key.pc,1,1,'7',key)));
 if(targets.length){const d=targets[0],goal=builderChordAt(d).quality.label;out.push(bhItem(bhMod(key.pcs[d]+1),'7',key,['Tritone substitute that slides down into '+goal+'.','Hợp âm thay thế ba cung, trượt xuống vào '+goal+'.'],'subV7/'+bhDegreeName(d,key),bhToward(key.pcs[d],1,1,'7',key)));}
 return out;
}
// Options for what comes after `prev` (null at the start of a progression).
function bhSuggest(prev,key=bhKey()){
 const differs=x=>!prev||x.raw!==bhRaw(prev);
 return {safe:bhSafe(prev,key).filter(differs),colour:bhColourful(prev,key).filter(differs),bold:bhAdventurous(prev,key).filter(differs)};
}

// ---------- Substitutions ----------
const bhSubGroups={ext:['Extensions','Mở rộng'],colour:['Suspended and added notes','Treo và thêm nốt'],relative:['Relative chords','Hợp âm họ hàng'],borrow:['Borrowed (modal interchange)','Hợp âm vay mượn'],secondary:['Secondary dominant','Át phụ'],tritone:['Tritone substitution','Thay thế ba cung']};
// What a swap on the same root changes.
function bhDifference(c,chord){
 const added=ciNames(chord,chord.pcs.filter(p=>!c.pcs.includes(p))),removed=ciNames(c,c.pcs.filter(p=>!chord.pcs.includes(p)));
 if(added&&removed)return ['Same root: swaps '+removed+' for '+added+'.','Cùng nốt gốc: đổi '+removed+' lấy '+added+'.'];
 if(added)return ['Same root: adds '+added+' for more colour.','Cùng nốt gốc: thêm '+added+' cho đậm màu.'];
 if(removed)return ['Same root: leaves out '+removed+' for a plainer sound.','Cùng nốt gốc: bỏ '+removed+' nên nghe gọn hơn.'];
 return ['The same notes under another name.','Cùng các nốt, tên gọi khác.'];
}
const bhShared=(a,b)=>a.pcs.filter(p=>b.pcs.includes(p));
const bhHasThird=c=>c.labels.includes('3')||c.labels.includes('♭3');
function bhSubstitutions(c,next,key=bhKey()){
 const out=[],seen=new Set([bhRaw(c)]),degree=key.pcs.indexOf(c.pc),family=ciFamily(c.q),dominant=bhDominantType(c)||!key.modal&&c.q===''&&bhMod(c.pc-key.pc)===7;
 const add=(group,pc,q,why,spelled)=>{
  // A written slash bass stays only where the new chord still contains that note.
  const bass=c.bass!==c.pc&&cpQualities[q].ints.some(i=>bhMod(pc+i)===c.bass)?c.bass:null,raw=spelled?bass===null||bass===pc?spelled:bhAddBass(spelled,bass,key):bhBuild(pc,q,bass,key);
  if(seen.has(raw))return;seen.add(raw);const chord=parseSongChord(raw),outside=bhOutside(chord,key);
  out.push({group,raw,chord,why:typeof why==='function'?why(chord):why,outside});
 };
 const minor=c.labels.includes('♭3'),dim=c.q==='dim'||c.q==='dim7'||c.q==='m7b5';
 for(const q of dim?['dim7','m7b5']:dominant?['7','9','13','7b9','7#9','11']:minor?['m7','m9','m11','m6','m13','mmaj7']:['maj7','maj9','6','69','maj13'])add('ext',c.pc,q,chord=>bhDifference(c,chord));
 if(!dim)for(const q of dominant?['7sus4','sus4']:['sus2','sus4',minor?'madd9':'add9',...(minor?[]:['add11'])])add('colour',c.pc,q,chord=>q.includes('sus')&&bhHasThird(c)?['The 3rd steps aside, so it floats and can fall back to '+c.label+'.','Quãng 3 tạm vắng nên nghe lơ lửng và có thể về lại '+c.label+'.']:bhDifference(c,chord));
 if(family!=='power'&&!dim&&!c.q.includes('sus')&&!dominant)for(const [s,q] of minor?[[3,''],[8,'']]:[[9,'m'],[4,'m']]){
  if(!cpQualities[q].ints.every(i=>key.pcs.includes(bhMod(c.pc+s+i))))continue;
  add('relative',bhMod(c.pc+s),q,chord=>{const shared=bhShared(c,chord),n=shared.length,names=ciNames(c,shared);return ['Shares '+n+(n===1?' note (':' notes (')+names+') with '+c.label+', so it can take its place with a different mood.','Chung '+n+' nốt ('+names+') với '+c.label+' nên thay được, với sắc thái khác.'];});
 }
 const parallel=key.mode.steps[2]===4?'minor':'major';
 if(degree>=0){const seventh=c.pcs.length>3,p=builderModes[parallel];add('borrow',bhMod(key.pc+p.steps[degree]),(seventh?p.seven:p.tri)[degree],['The same step of the parallel '+parallel+' key: the mood turns while home stays put.','Cùng bậc ở giọng '+(parallel==='major'?'trưởng':'thứ')+' cùng chủ âm: đổi sắc thái mà chủ âm giữ nguyên.']);}
 if(next){
  const pc=bhMod(next.pc+7),to=key.pcs.indexOf(next.pc);
  if(to>=0&&builderModes[key.id].tri[to]!=='dim')add('secondary',pc,'7',to===0?['The V7 of the key, leading into '+next.label+'.','Hợp âm V7 của tông, dẫn vào '+next.label+'.']:['A temporary V that leads into '+next.label+', the chord that follows.','V tạm thời dẫn vào '+next.label+', hợp âm đi ngay sau.'],bhToward(next.pc,7,4,'7',key));
  add('tritone',bhMod(next.pc+1),'7',chord=>{
   const names=ciNames(chord,bhShared(chord,cpChord(bhMod(next.pc+7),'7'))),slides=chord.bass===chord.pc&&next.bass===next.pc;
   return ['Shares '+names+' with the V7 of '+next.label+(slides?', and the bass slides down a half step.':'.'),'Chung '+names+' với V7 của '+next.label+(slides?', và bass trượt xuống nửa cung.':'.')];
  },bhToward(next.pc,1,1,'7',key));
 }else if(bhDominantType(c))add('tritone',bhMod(c.pc+6),'7',chord=>{const names=ciNames(chord,bhShared(chord,c));return ['A dominant from the root a tritone away. It shares '+names+' with '+c.label+'.','Hợp âm át có nốt gốc cách ba cung. Nó chung '+names+' với '+c.label+'.'];});
 return out;
}
