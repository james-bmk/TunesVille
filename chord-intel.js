'use strict';
// Chord Intelligence: what a chord is, how it differs from another, and where it fits in a key.
// Shown inside Piano Companion and Guitar Chord Studio, about the chord selected there.
// Chords and intervals come from cpChord/cpQualities, keys from the Theory module, shapes from the two tools.
// Bilingual text lives here (see ciT); it renders inside .cp-content/.gs-content, which vi.js skips. Nothing is stored.
const ciT=(en,vi)=>uiLang==='vi'?vi:en;
// Per quality: sound (subjective), common uses, and typical roles. Each is [English, Vietnamese].
const ciQualities={
 '':[['Stable and clear; often heard as bright.','Vững và rõ; thường nghe tươi sáng.'],['Almost everything: pop, rock, country, folk, gospel.','Hầu như mọi thể loại: pop, rock, country, folk, gospel.'],['Home chord (I), or IV and V in a major key.','Hợp âm chủ (I), hoặc IV và V trong tông trưởng.']],
 m:[['Stable but darker; often heard as serious or sad.','Vững nhưng trầm hơn; thường nghe nghiêm, buồn.'],['Pop, rock, ballads, Latin and film music.','Pop, rock, ballad, nhạc Latin và nhạc phim.'],['Home chord in a minor key (i), or ii, iii, vi in a major key.','Hợp âm chủ của tông thứ (i), hoặc ii, iii, vi trong tông trưởng.']],
 '5':[['Open and strong, with no major or minor colour.','Mở và mạnh, không mang màu trưởng hay thứ.'],['Rock, punk and metal riffs, especially with distortion.','Riff rock, punk, metal, nhất là khi có distortion.'],['Can stand in for major or minor because the 3rd is missing.','Có thể thay cho trưởng hoặc thứ vì thiếu quãng 3.']],
 '6':[['Warm and settled, a little old-fashioned.','Ấm và yên, hơi hoài cổ.'],['Swing, vintage pop, bossa nova, country endings.','Swing, pop xưa, bossa nova, câu kết country.'],['A colourful home chord (I) or IV.','Hợp âm chủ (I) hoặc IV có thêm màu.']],
 m6:[['Dark with a bright edge.','Tối nhưng có nét sáng.'],['Gypsy jazz, film noir colour, bossa nova.','Gypsy jazz, màu nhạc phim noir, bossa nova.'],['A minor home chord, or iv borrowed into a major key.','Hợp âm chủ thứ, hoặc iv mượn vào tông trưởng.']],
 '7':[['Restless and bluesy; it often wants to move.','Bứt rứt, đậm blues; thường muốn chuyển tiếp.'],['Blues, funk, soul, jazz, rock and roll.','Blues, funk, soul, jazz, rock and roll.'],['V7 leading home. In blues it can also be the home chord.','V7 dẫn về chủ âm. Trong blues nó cũng có thể là hợp âm chủ.']],
 maj7:[['Soft, dreamy and resolved.','Mềm, mơ màng và đã giải quyết.'],['Jazz, neo-soul, city pop, lo-fi, ballads.','Jazz, neo-soul, city pop, lo-fi, ballad.'],['Imaj7 or IVmaj7 in a major key.','Imaj7 hoặc IVmaj7 trong tông trưởng.']],
 m7:[['Mellow and smooth.','Êm và mượt.'],['Soul, R&B, funk, jazz, pop.','Soul, R&B, funk, jazz, pop.'],['ii7 before a dominant, or vi7, iii7, or a minor home chord.','ii7 đứng trước hợp âm át, hoặc vi7, iii7, hay chủ âm thứ.']],
 mmaj7:[['Tense and mysterious.','Căng và bí ẩn.'],['Film and spy themes, jazz, descending-line ballads.','Nhạc phim điệp viên, jazz, ballad có bè đi xuống.'],['A passing colour on a minor home chord.','Màu lướt qua trên hợp âm chủ thứ.']],
 sus2:[['Open and airy.','Thoáng và nhẹ.'],['Pop, rock, ambient and worship intros.','Intro pop, rock, ambient, nhạc thờ phượng.'],['Decorates a major or minor chord, or stays unresolved.','Trang trí cho hợp âm trưởng, thứ, hoặc để lửng.']],
 sus4:[['Suspended, leaning toward resolution.','Treo lơ lửng, nghiêng về giải quyết.'],['Pop, rock, hymns and endings.','Pop, rock, thánh ca và câu kết.'],['Delays the 3rd, often on I or V.','Trì hoãn quãng 3, thường trên I hoặc V.']],
 '7sus4':[['Tense but soft-edged.','Căng nhưng mềm.'],['Gospel, soul, funk, modal jazz.','Gospel, soul, funk, jazz điệu thức.'],['A gentler V before V7 or before home.','Hợp âm V nhẹ hơn, đứng trước V7 hoặc chủ âm.']],
 dim:[['Tight and unstable.','Chật chội, bất ổn.'],['Classical, gospel and jazz passing moves.','Câu lướt trong cổ điển, gospel, jazz.'],['vii° in a major key, or a passing chord.','vii° trong tông trưởng, hoặc hợp âm lướt.']],
 dim7:[['Very tense and dramatic.','Rất căng, kịch tính.'],['Jazz, classical, gypsy jazz, silent-film drama.','Jazz, cổ điển, gypsy jazz, nhạc kịch tính.'],['Passing chord up a half step, or vii°7 in minor.','Hợp âm lướt đi lên nửa cung, hoặc vii°7 trong tông thứ.']],
 m7b5:[['Dark and unsettled, softer than dim7.','Tối, chưa yên, mềm hơn dim7.'],['Jazz, bossa nova and minor-key ballads.','Jazz, bossa nova, ballad tông thứ.'],['iiø before V in a minor key; viiø in a major key.','iiø trước V trong tông thứ; viiø trong tông trưởng.']],
 aug:[['Floating and uneasy.','Lơ lửng, không yên.'],['Old pop, soul, film music and chromatic lines.','Pop xưa, soul, nhạc phim, bè nửa cung.'],['A passing V or I whose raised 5th pulls upward.','V hoặc I lướt qua, quãng 5 tăng kéo đi lên.']],
 add9:[['Sparkling and open.','Lấp lánh, thoáng.'],['Pop, rock, folk, worship.','Pop, rock, folk, nhạc thờ phượng.'],['I or IV with extra colour; no dominant pull is added.','I hoặc IV thêm màu; không tạo thêm sức hút át.']],
 madd9:[['Wistful and cinematic.','Man mác, điện ảnh.'],['Indie, ambient, film music, ballads.','Indie, ambient, nhạc phim, ballad.'],['A colourful i, or vi in a major key.','Hợp âm i thêm màu, hoặc vi trong tông trưởng.']],
 '9':[['Rich, funky dominant.','Át dày, đậm funk.'],['Funk, soul, blues, jazz.','Funk, soul, blues, jazz.'],['V9 in place of V7, or a funk home chord.','V9 thay V7, hoặc hợp âm chủ kiểu funk.']],
 maj9:[['Lush and calm.','Dày đẹp, êm.'],['Neo-soul, jazz, city pop, lo-fi.','Neo-soul, jazz, city pop, lo-fi.'],['A richer Imaj7 or IVmaj7.','Imaj7 hoặc IVmaj7 giàu hơn.']],
 m9:[['Deep and smooth.','Sâu và mượt.'],['R&B, neo-soul, jazz, lo-fi.','R&B, neo-soul, jazz, lo-fi.'],['ii9, or a minor home chord with more colour.','ii9, hoặc chủ âm thứ nhiều màu hơn.']],
 add11:[['Ringing, with a deliberate clash near the 3rd.','Vang, có độ chỏi cố ý gần quãng 3.'],['Alternative rock and ambient, often with open strings.','Alternative rock, ambient, hay dùng dây buông.'],['A colour on I or V; spread the notes to soften it.','Thêm màu cho I hoặc V; giãn nốt để bớt chỏi.']],
 '69':[['Bright, full and at rest.','Sáng, đầy, yên.'],['Jazz and swing endings, bossa nova, funk.','Câu kết jazz, swing, bossa nova, funk.'],['A home chord without the pull of a 7th.','Hợp âm chủ không có sức kéo của quãng 7.']],
 '7b9':[['Dark, urgent dominant.','Át tối, gấp gáp.'],['Jazz, Latin, flamenco colour.','Jazz, Latin, màu flamenco.'],['V7♭9, especially into a minor chord.','V7♭9, nhất là khi về hợp âm thứ.']],
 '7#9':[['Gritty: major and minor thirds rub together.','Gai góc: quãng 3 trưởng và thứ cọ vào nhau.'],['Funk, blues-rock, jazz.','Funk, blues-rock, jazz.'],['A home chord in funk, or a tense V7.','Hợp âm chủ trong funk, hoặc V7 rất căng.']],
 '11':[['Wide and unresolved; the 3rd is left out.','Rộng, lửng; bỏ quãng 3.'],['Gospel, soul, fusion.','Gospel, soul, fusion.'],['A soft dominant, close to 7sus4 with a 9th.','Át mềm, gần với 7sus4 thêm quãng 9.']],
 m11:[['Spacious and modern.','Rộng rãi, hiện đại.'],['Neo-soul, jazz, funk vamps.','Neo-soul, jazz, vòng funk.'],['ii11 or a modal minor home chord.','ii11 hoặc chủ âm thứ kiểu điệu thức.']],
 '13':[['Full, warm dominant.','Át đầy và ấm.'],['Jazz, big band, funk, blues.','Jazz, big band, funk, blues.'],['V13 resolving home.','V13 giải quyết về chủ âm.']],
 maj13:[['Very rich and relaxed.','Rất dày và thư thái.'],['Jazz and neo-soul endings.','Câu kết jazz, neo-soul.'],['An extended Imaj7.','Imaj7 mở rộng.']],
 m13:[['Rich minor with a bright 13th.','Thứ dày, quãng 13 sáng.'],['Modal jazz, funk, neo-soul.','Jazz điệu thức, funk, neo-soul.'],['A Dorian home chord or ii13.','Chủ âm kiểu Dorian hoặc ii13.']]
};
const ciFamily=q=>['','6','69','add9','add11'].includes(q)?'major':['maj7','maj9','maj13'].includes(q)?'major7':['m','m6','madd9','m7','m9','m11','m13'].includes(q)?'minor':['7','9','13','11','7b9','7#9'].includes(q)?'dominant':q==='5'?'power':q;
// Next chords: [semitones above this root, quality, English, Vietnamese]. Q stands for the selected quality.
const ciNext={
 major:[[5,'','Down a fifth. This root becomes the 5th of the new chord.','Xuống quãng 5. Nốt gốc này thành quãng 5 của hợp âm mới.'],[7,'7','To the V7, which builds tension back to here.','Sang V7, tạo sức căng kéo về đây.'],[9,'m','To the relative minor, a close neighbour.','Sang thứ song song, một hợp âm rất gần.']],
 major7:[[5,'maj7','A gentle I to IV move; this root stays as the 5th.','Bước I sang IV nhẹ nhàng; nốt gốc ở lại làm quãng 5.'],[9,'m7','To vi7, a close neighbour.','Sang vi7, một hợp âm rất gần.'],[2,'m7','Up a step to ii7, the start of a way back.','Lên một bậc tới ii7, mở đầu đường quay về.']],
 minor:[[5,'7','As ii to V: this root becomes the 5th of the dominant.','Như ii sang V: nốt gốc thành quãng 5 của hợp âm át.'],[8,'','Down a major third: shared notes make it smooth.','Xuống quãng 3 trưởng: nhiều nốt chung nên mượt.'],[5,'m','Minor i to iv: this root stays as the 5th of the new chord.','i sang iv thứ: nốt gốc ở lại làm quãng 5 của hợp âm mới.']],
 dominant:[[5,'maj7',c=>c.labels.includes('3')?['Resolves down a fifth: the 3rd rises a half step and the ♭7 falls a half step.','Giải quyết xuống quãng 5: quãng 3 lên nửa cung, ♭7 xuống nửa cung.']:['Moves down a fifth. With no 3rd the pull is softer: the ♭7 falls a half step and the 11th is already the new root.','Xuống quãng 5. Không có quãng 3 nên sức kéo nhẹ hơn: ♭7 xuống nửa cung, quãng 11 đã là nốt gốc mới.']],[5,'m7','The same root movement into a minor chord: the ♭7 falls a whole step.','Cùng bước nốt gốc đó về một hợp âm thứ: ♭7 xuống một cung.'],[2,'m','A surprise turn instead of going home.','Rẽ bất ngờ thay vì về chủ âm.']],
 power:[[5,'5','Up a fourth: a basic rock move.','Lên quãng 4: bước rock cơ bản.'],[10,'5','Down a whole step: a heavier rock colour.','Xuống một cung: màu rock nặng hơn.']],
 sus2:[[0,'','The 2nd moves up to the 3rd and settles.','Quãng 2 lên quãng 3 và yên lại.'],[5,'','Up a fourth: this root becomes the 5th, and the new chord is clearly major.','Lên quãng 4: nốt gốc thành quãng 5, và hợp âm mới rõ màu trưởng.']],
 sus4:[[0,'','The 4th falls a half step to the 3rd.','Quãng 4 xuống nửa cung về quãng 3.'],[5,'','Up a fourth: this root becomes the 5th, and the new chord is clearly major.','Lên quãng 4: nốt gốc thành quãng 5, và hợp âm mới rõ màu trưởng.']],
 '7sus4':[[0,'7','The 4th falls to the 3rd, sharpening the pull.','Quãng 4 xuống quãng 3, sức kéo rõ hơn.'],[5,'maj7','Resolve softly, straight home.','Giải quyết mềm, về thẳng chủ âm.']],
 dim:[[1,'m','The root rises a half step into a minor chord.','Nốt gốc lên nửa cung vào hợp âm thứ.'],[1,'','The same half-step lift into a major chord.','Cũng bước nửa cung đó vào hợp âm trưởng.']],
 dim7:[[1,'m7','Passing upward: every note has a short way to go.','Lướt lên: mỗi nốt chỉ đi một đoạn ngắn.'],[1,'','A dramatic half-step resolution.','Giải quyết nửa cung đầy kịch tính.']],
 m7b5:[[5,'7','The minor-key iiø to V.','Bước iiø sang V của tông thứ.'],[5,'7b9','The same move with a darker V.','Cùng bước đó với V tối hơn.']],
 aug:[[5,'','The raised 5th continues up to the next chord’s 3rd.','Quãng 5 tăng đi tiếp lên quãng 3 của hợp âm sau.'],[0,'6','The raised 5th rises a half step to the 6th.','Quãng 5 tăng lên nửa cung thành quãng 6.']],
 mmaj7:[[0,'m7','The major 7th steps down: a descending inner line.','Quãng 7 trưởng bước xuống: bè giữa đi xuống.'],[5,'7','Move to the IV7 for a soul colour.','Sang IV7 tạo màu soul.']]
};
// Chords that often come just before: [semitones above this root, quality].
const ciBefore={major:[[7,'7'],[5,'']],major7:[[7,'7'],[5,'maj7']],minor:[[7,'7'],[3,'']],dominant:[[7,'m7'],[5,'maj7']],power:[[7,'5']],sus2:[[5,'']],sus4:[[5,'']],'7sus4':[[7,'m7']],dim:[[11,'']],dim7:[[11,'']],m7b5:[[10,'m']],aug:[[0,'']],mmaj7:[[0,'m']]};
// Original short examples built from interval moves. `null` is the selected chord.
const ciExamples={
 major:[[[0,null],[7,''],[9,'m'],[5,'']],[[0,null],[5,''],[7,'7'],[0,null]]],
 major7:[[[0,null],[9,'m7'],[2,'m7'],[7,'7']],[[0,null],[5,'maj7'],[0,null],[5,'maj7']]],
 minor:[[[0,null],[5,'7'],[10,'maj7']],[[0,null],[8,''],[3,''],[10,'']]],
 dominant:[[[7,'m7'],[0,null],[5,'maj7']],[[0,null],[5,'7'],[0,null],[7,'7']]],
 power:[[[0,null],[3,'5'],[5,'5'],[0,null]],[[0,null],[10,'5'],[5,'5'],[0,null]]],
 sus2:[[[0,null],[0,''],[5,''],[0,'']],[[5,''],[0,null],[0,''],[7,'']]],
 sus4:[[[0,null],[0,''],[5,''],[0,'']],[[5,''],[0,null],[0,''],[7,'']]],
 '7sus4':[[[7,'m7'],[0,null],[0,'7'],[5,'maj7']],[[0,null],[5,'maj7'],[0,null],[5,'maj7']]],
 dim:[[[11,''],[0,null],[1,'m'],[6,'7']],[[0,null],[1,''],[6,''],[8,'7']]],
 dim7:[[[11,''],[0,null],[1,'m7'],[6,'7']],[[0,null],[1,'m'],[8,'7'],[1,'m']]],
 m7b5:[[[0,null],[5,'7'],[10,'m']],[[10,'m'],[3,'m'],[0,null],[5,'7']]],
 aug:[[[0,''],[0,null],[0,'6'],[0,'7']],[[0,null],[5,''],[7,'7'],[0,'']]],
 mmaj7:[[[0,'m'],[0,null],[0,'m7'],[0,'m6']],[[0,null],[0,'m7'],[5,'7'],[0,'m']]]
};
// The home key of each example above, as [semitones from the selected chord's root, minor].
const ciExampleKeys={major:[[0],[0]],major7:[[0],[0]],minor:[[10],[0,true]],dominant:[[5],[0]],power:[[0,true],[0,true]],sus2:[[0],[0]],sus4:[[0],[0]],'7sus4':[[5],[5]],dim:[[11],[1]],dim7:[[11],[1,true]],m7b5:[[10,true],[10,true]],aug:[[0],[0]],mmaj7:[[0,true],[0,true]]};
// The Progression Builder reads song chords only; anything else is sent as this close, simpler chord.
const ciSimpler={add11:'add9','69':'6','7b9':'7','7#9':'7','11':'7sus4',m11:'m9','13':'9',maj13:'maj9',m13:'m9'};
const ciBuildable=q=>flOwn(songQualities,q)?q:ciSimpler[q];
const ciScales=[['Major (Ionian)','Trưởng (Ionian)',[0,2,4,5,7,9,11]],['Lydian','Lydian',[0,2,4,6,7,9,11]],['Mixolydian','Mixolydian',[0,2,4,5,7,9,10]],['Dorian','Dorian',[0,2,3,5,7,9,10]],['Natural minor (Aeolian)','Thứ tự nhiên (Aeolian)',[0,2,3,5,7,8,10]],['Phrygian','Phrygian',[0,1,3,5,7,8,10]],['Locrian','Locrian',[0,1,3,5,6,8,10]],['Locrian ♮2','Locrian ♮2',[0,2,3,5,6,8,10]],['Melodic minor','Thứ giai điệu',[0,2,3,5,7,9,11]],['Harmonic minor','Thứ hòa thanh',[0,2,3,5,7,8,11]],['Phrygian dominant','Phrygian dominant',[0,1,4,5,7,8,10]],['Lydian dominant','Lydian dominant',[0,2,4,6,7,9,10]],['Altered','Altered',[0,1,3,4,6,8,10]],['Half–whole diminished','Giảm nửa–nguyên cung',[0,1,3,4,6,7,9,10]],['Whole–half diminished','Giảm nguyên–nửa cung',[0,2,3,5,6,8,9,11]],['Lydian augmented','Lydian tăng',[0,2,4,6,8,9,11]],['Whole tone','Toàn cung',[0,2,4,6,8,10]],['Major pentatonic','Ngũ cung trưởng',[0,2,4,7,9]],['Minor pentatonic','Ngũ cung thứ',[0,3,5,7,10]]];

// ---------- State and logic ----------
let ciKey=0,ciMinor=false,ciOther={offset:0,q:'add9'};
const ciMod=n=>((n%12)+12)%12;
// Chord tones are spelled by their degree; other notes by the usual degree for their distance from the root.
const ciName=(c,pc)=>c.pcs.includes(pc)?songSpell(c,pc):thSpell(c.rootName,ciMod(pc-c.pc),[0,1,1,2,2,3,3,4,5,5,6,6][ciMod(pc-c.pc)]);
const ciNames=(c,pcs=c.pcs)=>pcs.map(p=>ciName(c,p)).join(' ');
const ciOtherChord=c=>cpChord(ciMod(c.pc+ciOther.offset),ciOther.q);
// The degree slot a chord tone occupies, so that 3 → ♭3 (or a suspension) reads as one change.
const ciSlot=(c,label)=>/^(♭3|3)$/.test(label)||/sus/.test(c.q)&&/^(2|4)$/.test(label)?'third':/5$/.test(label)?'fifth':/7$/.test(label)?'seventh':label.replace(/[♭♯]/g,'');
// Pitch classes of B against A. With a shared root, a note that moved within its slot is "changed".
function ciDiff(a,b){
 const shared=a.pcs.filter(p=>b.pcs.includes(p)),removed=a.pcs.filter(p=>!b.pcs.includes(p)),added=b.pcs.filter(p=>!a.pcs.includes(p)),changed=[];
 if(a.pc===b.pc)for(const from of [...removed]){
  const slot=ciSlot(a,a.labels[a.pcs.indexOf(from)]),to=added.find(p=>ciSlot(b,b.labels[b.pcs.indexOf(p)])===slot);
  if(to!==undefined){changed.push([from,to]);removed.splice(removed.indexOf(from),1);added.splice(added.indexOf(to),1);}
 }
 return {shared,added,removed,changed};
}
const ciTag=(c,p)=>ciName(c,p)+' ('+c.labels[c.pcs.indexOf(p)]+')';
function ciDiffText(a,b){
 const d=ciDiff(a,b),out=[];
 if(!d.added.length&&!d.removed.length&&!d.changed.length)return [ciT('These two use the same note names.','Hai hợp âm này dùng cùng các nốt.')+(a.pc!==b.pc?' '+ciT('The root decides which name fits.','Nốt gốc quyết định tên nào phù hợp.'):'')];
 for(const [x,y] of d.changed){
  const up=ciMod(y-x)<6,steps=up?ciMod(y-x):ciMod(x-y),size=steps===1?ciT('a half step','nửa cung'):steps===2?ciT('a whole step','một cung'):ciT(steps+' half steps',steps+' nửa cung');
  out.push(ciTag(a,x)+' → '+ciTag(b,y)+': '+ciT('moves '+(up?'up ':'down ')+size+'.',(up?'lên ':'xuống ')+size+'.'));
 }
 if(d.added.length)out.push(ciT(b.label+' adds ',b.label+' thêm ')+d.added.map(p=>ciTag(b,p)).join(', ')+'.');
 if(d.removed.length)out.push(ciT(b.label+' leaves out ',b.label+' bỏ ')+d.removed.map(p=>ciTag(a,p)).join(', ')+'.');
 const third=c=>c.labels.includes('3')?'major':c.labels.includes('♭3')?'minor':'none';
 if(a.pc===b.pc&&third(a)!==third(b))out.push(third(b)==='none'?ciT('Without a 3rd it is neither major nor minor.','Không có quãng 3 nên không trưởng cũng không thứ.'):third(a)==='none'?ciT('The 3rd now states '+third(b)+'.','Quãng 3 giờ xác định màu '+(third(b)==='major'?'trưởng':'thứ')+'.'):ciT('The 3rd turns it from '+third(a)+' to '+third(b)+'.','Quãng 3 đổi hợp âm từ '+(third(a)==='major'?'trưởng':'thứ')+' sang '+(third(b)==='major'?'trưởng':'thứ')+'.'));
 return out;
}
const ciTriad=c=>cpChord(c.pc,c.labels.includes('♭3')?'m':'');
function ciFromTriad(c){
 const base=ciTriad(c);
 if(c.q===base.q)return ciT('This is the basic '+(base.q?'minor':'major')+' triad: root, 3rd and 5th.','Đây là hợp âm ba '+(base.q?'thứ':'trưởng')+' cơ bản: gốc, quãng 3, quãng 5.');
 return ciT('Compared with '+base.label+': ','So với '+base.label+': ')+ciDiffText(base,c).join(' ');
}
// The key is spelled by the Theory module; minor means natural minor.
function ciKeyInfo(){
 const tonic=(ciMinor?thMinor:thCircle)[ciIndexOfKey()],mode=theoryModes[ciMinor?5:0];
 return {tonic,mode,name:tonic+' '+(ciMinor?ciT('minor','thứ'):ciT('major','trưởng')),pcs:thNotes(tonic,mode).map(songPC)};
}
const ciIndexOfKey=()=>(ciMinor?thMinor:thCircle).findIndex(n=>songPC(n)===ciKey);
const ciNumerals=['I','♭II','II','♭III','III','IV','♯IV','V','♭VI','VI','♭VII','VII'];
function ciRoman(c,key){
 const i=key.pcs.indexOf(c.pc);let n=i>=0?['I','II','III','IV','V','VI','VII'][i]:ciNumerals[ciMod(c.pc-ciKey)];
 if(c.labels.includes('♭3'))n=n.toLowerCase();
 const suffix=c.q==='m7b5'?'ø7':c.q==='dim'?'°':c.q==='dim7'?'°7':c.q==='aug'?'+':c.q==='m'?'':c.q.replace(/^m(?!aj)/,'').replace(/b/g,'♭').replace(/#/g,'♯');
 return n+suffix;
}
const ciWithin=(c,pcs)=>c.pcs.every(p=>pcs.includes(p));
// Whether the chord belongs to the key, and the roles it could play there. Context decides; these are options.
function ciContext(c){
 const key=ciKeyInfo(),degree=key.pcs.indexOf(c.pc),inKey=ciWithin(c,key.pcs),roman=ciRoman(c,key),roles=[];
 const family=ciFamily(c.q),dominant=family==='dominant'||c.q==='7sus4';
 if(inKey){
  const table=ciMinor?[['home (tonic)','chủ âm'],['pre-dominant: leads to V','tiền át: dẫn tới V'],['relative major, a second resting place','trưởng song song, điểm nghỉ thứ hai'],['pre-dominant (subdominant)','tiền át (hạ át)'],['soft minor dominant','át thứ, lực kéo nhẹ'],['pre-dominant or a lift away from home','tiền át hoặc bước rời chủ âm'],['often leads to III or back to i','thường dẫn tới III hoặc về i']]
   :[['home (tonic)','chủ âm'],['pre-dominant: leads to V','tiền át: dẫn tới V'],['a gentler stand-in for home','thay thế nhẹ cho chủ âm'],['subdominant: moves away from home','hạ át: rời chủ âm'],['dominant: leads home','át: dẫn về chủ âm'],['relative minor, a stand-in for home','thứ song song, thay cho chủ âm'],['dominant family: leads home','nhóm át: dẫn về chủ âm']];
  roles.push(ciT(...table[degree]));
  if(!c.labels.includes('3')&&!c.labels.includes('♭3'))roles.push(ciT('it has no 3rd, so it fits more places than a major or minor chord','không có quãng 3 nên hợp nhiều chỗ hơn hợp âm trưởng hay thứ'));
 }else{
  const target=key.pcs.indexOf(ciMod(c.pc+5)),harmonic=[0,2,3,5,7,8,11].map(s=>ciMod(ciKey+s)),parallel=theoryModes[ciMinor?0:5].steps.map(s=>ciMod(ciKey+s));
  if(ciMinor&&ciWithin(c,harmonic))roles.push(ciT('from harmonic minor, which raises the 7th note to pull home','từ thứ hòa thanh, nâng bậc 7 để kéo về chủ âm'));
  if(dominant&&target>0&&!(ciMinor?[1]:[6]).includes(target)){const goal=thChords(key.tonic,key.mode,false)[target];roles.push(ciT('secondary dominant: a temporary V leading to '+goal.label,'át phụ: V tạm thời dẫn tới '+goal.label));}
  if(dominant&&target===0)roles.push(ciT('V of the key with added tension, leading home','V của tông có thêm sức căng, dẫn về chủ âm'));
  if(dominant&&c.pc===ciMod(ciKey+1))roles.push(ciT('tritone substitute: replaces V and slides down to home','thay thế quãng ba cung: thay V rồi trượt xuống chủ âm'));
  if(ciWithin(c,parallel))roles.push(ciT('borrowed from the parallel '+(ciMinor?'major':'minor'),'mượn từ giọng '+(ciMinor?'trưởng':'thứ')+' cùng chủ âm'));
  if(!roles.length)roles.push(/dim|aug/.test(c.q)?ciT('a passing chord between chords of the key','hợp âm lướt giữa các hợp âm trong tông'):ciT('outside colour; what comes next gives it its meaning','màu ngoài tông; hợp âm đi sau mới cho nó ý nghĩa'));
 }
 return {key,inKey,roman,roles};
}
// Scales on the chord's root that contain its notes (a perfect 5th may be missing), with notes to treat with care.
// Complete scales made of the selected key's notes lead, then the usual choice for the chord type.
function ciScalesFor(c){
 const need=c.pcs.filter((p,i)=>c.labels[i]!=='5'||c.pcs.length<4),key=ciKeyInfo().pcs,out=[];
 for(const [en,vi,steps] of ciScales){
  const pcs=steps.map(s=>ciMod(c.pc+s));if(!need.every(p=>pcs.includes(p)))continue;
  const care=pcs.filter(p=>!c.pcs.includes(p)&&c.pcs.some(t=>ciMod(p-t)===1));
  out.push({name:[en,vi],pcs,care,lacks:c.pcs.filter(p=>!pcs.includes(p)),inKey:pcs.every(p=>key.includes(p))});
 }
 const usual=c.q==='7sus4'?'Mixolydian':{major:'Major (Ionian)',major7:'Major (Ionian)',minor:'Dorian',dominant:'Mixolydian',m7b5:'Locrian',dim:'Locrian',dim7:'Whole–half diminished',aug:'Whole tone',mmaj7:'Melodic minor',sus2:'Major (Ionian)',sus4:'Mixolydian',power:'Minor pentatonic'}[ciFamily(c.q)];
 const rank=s=>[s.lacks.length,s.inKey?0:1,s.inKey&&s.pcs.length<7?1:0,s.name[0]===usual?0:1,s.care.length];
 return out.sort((a,b)=>{const x=rank(a),y=rank(b),i=x.findIndex((v,n)=>v!==y[n]);return i<0?0:x[i]-y[i]});
}
const ciScaleName=(c,s)=>c.rootName+' '+ciT(...s.name);
const ciScaleNotes=(c,s)=>(s.inKey?ciT('in key','trong tông'):ciT('outside key','ngoài tông'))+(s.lacks.length?ciT('; no ','; không có ')+ciNames(c,s.lacks)+ciT(', the chord’s 5th',', quãng 5 của hợp âm'):'');
// An example progression as chords the Builder can read.
function ciExample(c,index){
 const moves=ciExamples[ciFamily(c.q)][index];if(!moves)return null;
 return moves.map(([step,q])=>cpChord(ciMod(c.pc+step),ciBuildable(q??c.q)));
}

// The example's key and the chords that step outside it.
function ciExampleKey(c,index){
 const [step,minor=false]=ciExampleKeys[ciFamily(c.q)][index],pc=ciMod(c.pc+step),tonic=(minor?thMinor:thCircle).find(n=>songPC(n)===pc),pcs=thNotes(tonic,theoryModes[minor?5:0]).map(songPC);
 const outside=ciExample(c,index).filter(x=>!ciWithin(x,pcs)).map(x=>x.label+' ('+ciNames(x,x.pcs.filter(p=>!pcs.includes(p)))+')');
 return {pc,minor,name:tonic+' '+(minor?ciT('minor','thứ'):ciT('major','trưởng')),outside:[...new Set(outside)]};
}

// ---------- Actions ----------
const ciSelected=host=>host==='guitar'?cpChord(gcRoot,gcQuality):cpChord(cpRoot,cpQuality);
function ciRedraw(host){if(host==='guitar')gsRender();else cpRender();}
function ciStop(host){if(host==='guitar')gsStop();else pianoStop(false);}
function ciChange(host,change){ciStop(host);change();ciRedraw(host);}
// Loads a chord into the tool the person is in.
function ciLoad(host,pc,q){
 if(!Number.isInteger(pc)||pc<0||pc>11||!flOwn(cpQualities,q))return;
 if(host==='guitar'){gsStop();gcRoot=pc;gcQuality=q;gcIndex=0;gcBass='root';gsRender();}
 else cpSet(()=>{cpRoot=pc;cpQuality=q;cpInv=0});
}
function ciSetKey(host,value){const pc=Number(value);if(Number.isInteger(pc)&&pc>=0&&pc<12)ciChange(host,()=>ciKey=pc);}
function ciSetMode(host,value){ciChange(host,()=>ciMinor=value==='minor');}
function ciSetOtherRoot(host,value){const pc=Number(value);if(Number.isInteger(pc)&&pc>=0&&pc<12)ciChange(host,()=>ciOther.offset=ciMod(pc-ciSelected(host).pc));}
function ciSetOtherQuality(host,q){if(flOwn(cpQualities,q))ciChange(host,()=>ciOther.q=q);}
const ciPresets=[['','add9'],['7','maj7'],['sus2','sus4'],['m7','m9'],['maj7','maj9']];
// A preset keeps the root, so the same comparison can be heard in every key.
function ciPreset(host,i){
 const pair=ciPresets[i];if(!pair)return;const root=ciSelected(host).pc;
 ciOther={offset:0,q:pair[1]};ciLoad(host,root,pair[0]);
}
// Root-position notes around middle C, and a shape near the first chord's, so only the chord changes.
function ciPianoNotes(c){return cpStack(c,c.ints,48+c.pc);}
function ciGuitarShapes(a,b){
 const first=gsPickVoicings(a,gcLevel,'root').list[0],list=gsPickVoicings(b,gcLevel,'root').list;
 return [first,first?[...list].sort((x,y)=>gsMoveCost(first,x)-gsMoveCost(first,y)||x.score-y.score)[0]:list[0]];
}
function ciHear(host,which){
 const a=ciSelected(host),c=which==='b'?ciOtherChord(a):a;ciStop(host);
 if(host==='guitar'){const v=ciGuitarShapes(a,ciOtherChord(a))[which==='b'?1:0];if(v){audio();gsStrum(v);}}
 else cpPlay(ciPianoNotes(c));
}
// Opens the same chord, with the same lowest note where possible, on the other instrument.
function ciOpen(host){
 const c=ciSelected(host);
 if(host==='guitar'){
  const v=gcCurrent().v,inv=v?c.pcs.indexOf(v.bass):0;gsStop();
  cpTab='voicing';cpRoot=c.pc;cpQuality=c.q;cpType='close';cpInv=Math.max(0,inv);cpSave();go('companion');
 }else{
  const bass=cpCurrentVoicing().voicing.notes[0]%12;pianoStop(false);
  gcTab='chord';gcRoot=c.pc;gcQuality=c.q;gcIndex=0;gcBass=bass===c.pc?'root':'inversions';
  const list=gsPickVoicings(cpChord(c.pc,c.q),gcLevel,gcBass).list,match=list.findIndex(v=>v.bass===bass);
  if(match>=0)gcIndex=match;else gcBass='root';
  go('gchords');
 }
}
function ciSend(host,index){
 const c=ciSelected(host),chords=ciExample(c,index);if(!chords)return;
 if(builder.items.length&&!confirm(ciT('Replace the current Builder loop with this example?','Thay vòng hợp âm đang có trong Builder bằng vòng mẫu này?')))return;
 const key=ciExampleKey(c,index);ciStop(host);builderStop(false);builder.key=key.pc;builder.mode=key.minor?'minor':'major';builder.title=ciT('Example with ','Vòng mẫu với ')+c.label;builder.items=chords.map(x=>({chord:x.raw}));builderPersist();go('builder');
}
function ciCircle(host){ciStop(host);thIndex=ciIndexOfKey();thIsMinor=ciMinor;thTab='circle';go('theory');}

// ---------- View ----------
const ciAttr=key=>'data-cp="'+key+'" data-gs-key="'+key+'" id="'+key+'"';
const ciButton=(label,fn,key,kind='secondary')=>'<button type="button" class="btn '+kind+'" '+ciAttr(key)+' onclick="'+fn+'">'+label+'</button>';
const ciSelectBox=(key,label,fn,options)=>'<div class="field"><label for="'+key+'">'+label+'</label><select '+ciAttr(key)+' onchange="'+fn+'">'+options+'</select></div>';
const ciChip=(host,c,key,note='')=>'<button type="button" class="ci-chip" '+ciAttr(key)+' onclick="ciLoad(\''+host+'\','+c.pc+',\''+c.q+'\')"><b>'+escapeHTML(c.label)+'</b>'+(note?'<small>'+escapeHTML(note)+'</small>':'')+'</button>';
const ciList=items=>'<ul>'+items.map(x=>'<li>'+escapeHTML(x)+'</li>').join('')+'</ul>';
function ciWhat(c){
 const info=ciQualities[c.q];
 return '<p><b>'+escapeHTML(c.label+' · '+cpQName(c.q))+'</b></p>'+
 '<p>'+ciT('Notes: ','Các nốt: ')+'<b>'+escapeHTML(ciNames(c))+'</b><br>'+ciT('Formula: ','Công thức: ')+'<b>'+c.labels.join(' – ')+'</b><br><span class="small">'+ciT('1 is the root, the note the chord is named after. Other numbers count up the major scale from it.','1 là nốt gốc, nốt đặt tên cho hợp âm. Các số khác đếm theo âm giai trưởng tính từ nốt gốc.')+'</span></p>'+
 '<p>'+escapeHTML(ciFromTriad(c))+'</p><p>'+ciT('Sound (a matter of taste): ','Màu âm (tùy cảm nhận): ')+escapeHTML(ciT(...info[0]))+'</p>';
}
function ciWhen(host,c){
 const info=ciQualities[c.q],x=ciContext(c),scales=ciScalesFor(c).slice(0,3);
 const keys=(ciMinor?thMinor:thCircle).map(n=>[songPC(n),n]).sort((a,b)=>a[0]-b[0]);
 return '<p>'+ciT('Common uses: ','Hay dùng: ')+escapeHTML(ciT(...info[1]))+'<br>'+ciT('Typical roles: ','Vai trò thường gặp: ')+escapeHTML(ciT(...info[2]))+'</p>'+
 '<div class="ci-fields">'+ciSelectBox('ciKey',ciT('In the key of','Trong tông'),"ciSetKey('"+host+"',this.value)",opts(keys,ciKey))+ciSelectBox('ciMode',ciT('Major or minor','Trưởng hay thứ'),"ciSetMode('"+host+"',this.value)",opts([['major',ciT('Major','Trưởng')],['minor',ciT('Minor','Thứ')]],ciMinor?'minor':'major'))+'</div>'+
 '<p class="ci-verdict" role="status"><b>'+escapeHTML(c.label+' · '+x.roman+' · '+x.key.name)+'</b><br>'+(x.inKey?ciT('Diatonic: every note is in the key.','Thuộc tông (diatonic): mọi nốt đều nằm trong tông.'):ciT('Non-diatonic: ','Ngoài tông (non-diatonic): ')+escapeHTML(c.pcs.filter(p=>!x.key.pcs.includes(p)).map(p=>ciName(c,p)).join(', '))+ciT(' is outside the key.',' nằm ngoài tông.'))+'</p>'+
 '<p>'+ciT('It could work as:','Có thể đóng vai:')+'</p>'+ciList(x.roles)+
 '<p>'+ciT('Scales to try:','Âm giai nên thử:')+'</p>'+ciList(scales.length?scales.map(s=>ciScaleName(c,s)+' ('+ciScaleNotes(c,s)+')'):[ciT('Use the chord notes.','Dùng các nốt hợp âm.')])+'<p class="small">'+ciT('“In key” means every note of the scale is in '+x.key.name+'. Starting points only; the song decides.','“Trong tông” nghĩa là mọi nốt của âm giai đều thuộc '+x.key.name+'. Chỉ là điểm bắt đầu; bài nhạc mới quyết định.')+'</p>';
}
function ciTogether(host,c){
 const family=ciFamily(c.q),key=ciKeyInfo(),mark=x=>ciWithin(x,key.pcs)?ciT('in key','trong tông'):ciT('outside key','ngoài tông');
 const before=ciBefore[family].map(([s,q],i)=>ciChip(host,cpChord(ciMod(c.pc+s),q),'ciBefore'+i,mark(cpChord(ciMod(c.pc+s),q)))).join('');
 const next=ciNext[family].map(([s,q,en,vi],i)=>{const n=cpChord(ciMod(c.pc+s),q),kept=c.pcs.filter(p=>n.pcs.includes(p)),why=typeof en==='function'?en(c):[en,vi];return '<li>'+ciChip(host,n,'ciNext'+i,mark(n))+'<span>'+escapeHTML(ciT(...why))+' <small>'+ciT('Shared notes','Nốt chung')+' ('+kept.length+'): '+escapeHTML(kept.length?ciNames(c,kept):ciT('none','không có'))+'</small></span></li>';}).join('');
 const examples=[0,1].map(i=>{const chords=ciExample(c,i),x=ciExampleKey(c,i),other=x.pc!==ciKey||x.minor!==ciMinor;
  return '<div class="ci-example"><p><b>'+escapeHTML(chords.map(y=>y.label).join(' – '))+'</b><br><small>'+escapeHTML(ciT('Key: ','Tông: ')+x.name+(other?ciT(', not the selected '+key.name,', khác tông đang chọn '+key.name):'')+(x.outside.length?ciT('. Outside this key: ','. Ngoài tông này: ')+x.outside.join(', '):''))+'</small></p>'+ciButton(ciT('Send to Progression Builder','Gửi sang Vòng hợp âm'),"ciSend('"+host+"',"+i+')','ciSend'+i)+'</div>';}).join('');
 return '<p>'+ciT('Often comes before it:','Thường đứng trước:')+'</p><div class="ci-row">'+before+'</div>'+
 '<p>'+ciT('Try next (tap to open):','Thử đi tiếp (chạm để mở):')+'</p><ul class="ci-next">'+next+'</ul>'+
 '<p>'+ciT('Short examples:','Ví dụ ngắn:')+'</p>'+examples+
 (ciBuildable(c.q)!==c.q?'<p class="small">'+ciT('The Builder does not read '+c.label+' yet, so examples use '+cpChord(c.pc,ciBuildable(c.q)).label+'.','Trình tạo vòng chưa đọc được '+c.label+' nên ví dụ dùng '+cpChord(c.pc,ciBuildable(c.q)).label+'.')+'</p>':'');
}
// A small three-octave keyboard from C3. Squares mark notes the other chord does not have.
function ciMiniPiano(c,other){
 const marks=new Map(ciPianoNotes(c).map(m=>[m,ciName(c,m%12)])),black=m=>pianoBlack.has(m%12);let w=0,whites='',blacks='',dots='';
 for(let m=48;m<84;m++){
  const x=black(m)?w*14-4.5:w*14;
  if(black(m))blacks+='<rect class="ci-black" x="'+x+'" y="0" width="9" height="34"/>';else{whites+='<rect class="ci-white" x="'+x+'" y="0" width="14" height="58"/>';w++;}
  if(marks.has(m)){const cx=black(m)?x+4.5:x+7,cy=black(m)?25:47,own=!other.pcs.includes(m%12);
   dots+=(own?'<rect class="ci-dot ci-own" x="'+(cx-6.5)+'" y="'+(cy-6.5)+'" width="13" height="13" rx="2"/>':'<circle class="ci-dot" cx="'+cx+'" cy="'+cy+'" r="6.5"/>')+'<text class="ci-note" x="'+cx+'" y="'+(cy+2.8)+'">'+escapeHTML(marks.get(m))+'</text>';}
 }
 return '<svg class="ci-piano" viewBox="0 0 294 59" role="img" aria-label="'+escapeHTML(c.label+': '+[...marks.values()].join(', '))+'">'+whites+blacks+dots+'</svg>';
}
function ciCompare(host,c){
 const b=ciOtherChord(c),d=ciDiff(c,b),shapes=host==='guitar'?ciGuitarShapes(c,b):null;
 const side=(chord,other,i)=>'<figure class="ci-side"><figcaption><b>'+(i?'B':'A')+': '+escapeHTML(chord.label)+'</b><br><small>'+escapeHTML(ciNames(chord))+'</small></figcaption>'+
  (host!=='guitar'?ciMiniPiano(chord,other):shapes[i]?gsDiagram(chord,shapes[i])+(shapes[i].omitted.length?'<small>'+ciT('Leaves out ','Bỏ nốt ')+escapeHTML(ciNames(chord,shapes[i].omitted))+'</small>':''):'<p class="small">'+ciT('No compact shape.','Không có thế gọn.')+'</p>')+'</figure>';
 const line=(label,text)=>'<li><b>'+label+':</b> '+escapeHTML(text||'—')+'</li>';
 return '<div class="ci-row" role="group" aria-label="'+ciT('Common comparisons','So sánh thường dùng')+'">'+ciPresets.map(([x,y],i)=>ciButton(escapeHTML(cpChord(c.pc,x).label+' vs '+cpChord(c.pc,y).label),"ciPreset('"+host+"',"+i+')','ciPreset'+i,c.q===x&&ciOther.q===y&&!ciOther.offset?'':'secondary')).join('')+'</div>'+
 '<p class="small">'+ciT('A is the chord selected above. Choose B:','A là hợp âm đang chọn ở trên. Chọn B:')+'</p><div class="ci-fields">'+ciSelectBox('ciOtherRoot',ciT('B root','Nốt gốc B'),"ciSetOtherRoot('"+host+"',this.value)",opts(songNames.map((n,i)=>[i,n]),b.pc))+ciSelectBox('ciOtherQuality',ciT('B chord type','Loại hợp âm B'),"ciSetOtherQuality('"+host+"',this.value)",opts(Object.keys(cpQualities).map(q=>[q,cpQName(q)]),b.q))+'</div>'+
 '<div class="ci-sides '+(host==='guitar'?'ci-guitar':'')+'">'+side(c,b,0)+side(b,c,1)+'</div>'+
 '<div class="ci-row">'+ciButton(ciT('Listen A','Nghe A'),"ciHear('"+host+"','a')",'ciHearA','')+ciButton(ciT('Listen B','Nghe B'),"ciHear('"+host+"','b')",'ciHearB','')+ciButton(ciT('Stop','Dừng'),"ciStop('"+host+"')",'ciStop','ghost')+'</div>'+
 '<ul>'+line(ciT('Shared','Chung'),ciNames(c,d.shared))+line(ciT('Added in B','B thêm'),d.added.length?ciNames(b,d.added):'')+line(ciT('Removed','B bỏ'),d.removed.length?ciNames(c,d.removed):'')+line(ciT('Changed','Thay đổi'),d.changed.map(([x,y])=>ciName(c,x)+' → '+ciName(b,y)).join(', '))+'</ul>'+ciList(ciDiffText(c,b))+
 '<p class="small">'+ciT('Both are shown from the root so only the chords differ.','Cả hai đều xếp từ nốt gốc để chỉ thấy khác biệt của hợp âm.')+(host==='guitar'?'':' '+ciT('A square marks a note the other chord lacks.','Hình vuông là nốt hợp âm kia không có.'))+'</p>';
}
function ciAdvanced(host,c){
 const scales=ciScalesFor(c);
 return '<p>'+ciT('Half steps above the root: ','Số nửa cung tính từ nốt gốc: ')+escapeHTML(c.ints.map((v,i)=>ciName(c,c.pcs[i])+' '+v).join(' · '))+'</p>'+
 '<p>'+ciT('Inversions (slash chords): ','Thế đảo (hợp âm có gạch chéo): ')+escapeHTML(c.pcs.slice(1).map(p=>c.label+'/'+ciName(c,p)).join(', '))+'. <span class="small">'+ciT('The note after / is the lowest.','Nốt sau dấu / là nốt thấp nhất.')+'</span></p>'+
 '<p>'+ciT('Scales containing the chord:','Các âm giai chứa hợp âm này:')+'</p>'+ciList(scales.map(s=>ciScaleName(c,s)+' ('+ciScaleNotes(c,s)+(s.care.length?ciT('; pass quickly over ','; chỉ lướt qua ')+s.care.map(p=>ciName(c,p)).join(', '):'')+')'))+
 '<div class="ci-row">'+ciButton(ciT('See this key on the circle of fifths','Xem tông này trên vòng quãng 5'),"ciCircle('"+host+"')",'ciCircle','ghost')+'</div>';
}
function ciPanel(host){
 const c=ciSelected(host);
 return '<div class="ci-content"><div class="ci-row">'+ciButton(host==='guitar'?ciT('See on piano','Xem trên piano'):ciT('See on guitar','Xem trên guitar'),"ciOpen('"+host+"')",'ciOpen','ghost')+'</div>'+
 fold('ci-what',ciT('What is this chord?','Hợp âm này là gì?'),ciWhat(c))+
 fold('ci-when',ciT('When should I use it?','Khi nào nên dùng?'),ciWhen(host,c))+
 fold('ci-compare',ciT('Compare chords','So sánh hợp âm'),ciCompare(host,c))+
 fold('ci-together',ciT('Chords that work together','Hợp âm đi cùng nhau'),ciTogether(host,c))+
 fold('ci-advanced',ciT('Advanced theory','Lý thuyết nâng cao'),ciAdvanced(host,c))+'</div>';
}
