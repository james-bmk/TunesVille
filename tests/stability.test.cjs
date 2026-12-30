'use strict';
// Dependency-free regression checks for the static FretLab application.
// Run from the repository root: node --test tests/stability.test.cjs
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(__dirname,'..');
function boot(seed={},sharedStorage=null,session=null){
 const storage=sharedStorage||new Map(Object.entries(seed));const app={innerHTML:''},toast={textContent:'',classList:{add(){},remove(){}}};
 const ctx=vm.createContext({sessionStorage:session?{getItem:k=>session.get(k)??null,setItem:(k,v)=>session.set(k,String(v))}:undefined,console,structuredClone,TextDecoder,TextEncoder,URL,Blob,setTimeout,clearTimeout,queueMicrotask,window:{innerWidth:390,scrollTo(){},scrollY:0},document:{querySelector:s=>s==='#app'?app:s==='#toast'?toast:null,querySelectorAll:()=>[],addEventListener(){},getElementById(){return null}},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>{storage.delete(k)},key:i=>[...storage.keys()][i]??null,get length(){return storage.size}}});
 const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
 for(const m of index.matchAll(/<script src="([^"?]+)(?:\?[^"]*)?"><\/script>/g)){
  let code=fs.readFileSync(path.join(root,m[1]),'utf8');
  if(m[1]==='app.js')code=code.replace(/render\(\);\s*initUiLanguage\(\);\s*$/,'');
  vm.runInContext(code,ctx,{filename:m[1]});
 }
 return {run:code=>vm.runInContext(code,ctx),ctx,storage,app};
}
test('all nine pages render in English and Vietnamese with damaged local state',()=>{
 const seed={'fretlab-data-v1':JSON.stringify({instrument:'bad',done:null,sessions:[null],ear:{correct:999,total:1},goal:{}}),'fretlab-builder-v1':JSON.stringify({items:[{degree:100,chord:'Am7'},{degree:2},{chord:'Cconstructor'}],mode:'__proto__',bpm:'NaN'}),'fretlab-companion-v1':JSON.stringify({tab:'x',root:99,quality:'__proto__',type:'constructor',seq:[null,{pc:-1,q:'m'}],locks:7,picked:'no'}),'fretlab-bass-fill-v1':JSON.stringify({chart:'Am7 | D7',mode:'constructor',style:'__proto__',position:2.5,variation:1.2,key:0.5})};
 const {run}=boot(seed);assert.equal(run('inst'),'guitar');assert.equal(run('data.ear.correct'),1);
 for(const lang of ['en','vi'])for(const fn of ['home','fretPage','pianoPage','cpPage','songsPage','builderPage','bfPage','theoryPage','earPage']){
  run('uiLang='+JSON.stringify(lang));const html=run(fn+'()');assert.equal(typeof html,'string');assert.ok(html.length>100,fn+' returned empty content');
 }
});
test('all supported chords, modes, keys and fretboard transitions',()=>{
 const {run}=boot();
 const n=run("(()=>{let count=0;for(const root of songNames)for(const q of Object.keys(songQualities)){const c=parseSongChord(root+q);if(!c||!c.pcs.length)throw Error(root+q);count++;}for(const bad of ['Cconstructor','C__proto__','C<script>','C/','Cmaj999','C'+ 'x'.repeat(1000)])if(parseSongChord(bad))throw Error('Accepted '+bad);for(const k of Object.keys(builderModes)){builder.mode=k;for(let pc=0;pc<12;pc++){builder.key=pc;for(let i=0;i<7;i++){if(!builderChordAt(i).quality)throw Error(k+' '+pc+' '+i);count++;}}}for(let pc=0;pc<12;pc++)for(const mode of theoryModes){const c=thChords(songNames[pc],mode,true);if(c.length!==7)throw Error('Theory chord failure');count++;}for(const style of Object.keys(bfModes))for(const mode of Object.keys(bfScaleModes))for(const position of [0,5,12])for(const division of [1,2]){const settings={...bfDefault,style,mode,position,division};const c=parseSongChord('G/B'),next=parseSongChord('Cmaj7');const seq=bfPlan(c,next,bfAnchor(c.bass,position),bfAnchor(next.bass,position),settings);if(seq[0].pc!==11||seq.at(-1).pc!==0||seq.length!==4*division+1||seq.some(p=>tuning.bass[p.s]+p.f!==p.midi))throw Error('Invalid bass path');count++;}return count})()");
 assert.ok(n>1000,n+' cases');
});
test('songbook escapes hostile IDs and repairs invalid values without overwriting the original',()=>{
 const id="x');alert(1);//";
 const raw=JSON.stringify([{id,title:'<img src=x onerror=alert(1)>',chart:'| C | G |',bpm:'\"><img src=x onerror=alert(1)>',beats:0},null]);
 const {run,storage}=boot({'fretlab-songbook-v1':raw});
 assert.equal(run('userSongs.length'),1);assert.equal(run('userSongs[0].bpm'),80);assert.equal(run('userSongs[0].beats'),4);
 assert.equal(storage.get('fretlab-songbook-v1'),raw);assert.equal(run('songbookRecoveryRaw'),raw);
 const html=run('songCards()');assert.match(html,/onclick="openSong\(this.dataset.songId\)"/);assert.doesNotMatch(html,/onclick="openSong\('x/);assert.doesNotMatch(html,/<img/);
 assert.equal(run('songPersist()'),true);assert.ok([...storage.keys()].some(k=>k.startsWith('fretlab-songbook-recovery-')));
});
test('song chart upload boundaries and supported source allowlists',()=>{
 const {run}=boot();
 assert.equal(run("safeSongURL('https://evil.example/song/12')"),null);
 assert.equal(run("safeSongURL('https://hopamchuan.com@evil.example/song/12')"),null);
 assert.equal(run("safeSongURL('https://hopamchuan.com/song/12')"),'https://hopamchuan.com/song/12');
 assert.equal(run("validSpotifyTrack('https://evil.example/track/1234567890123456789012')"),null);
 assert.throws(()=>run("importMusicXML('<!DOCTYPE x [<!ENTITY x \"test\">]><score-partwise/>')"),/Unsupported XML entity/);
});
test('bounded streaming network response is rejected before accumulating oversized input',async()=>{
 const {run}=boot();const fn=run('flReadResponse');
 const ok={headers:{get:()=>null},body:new Blob(['abc']).stream()};assert.equal(await fn(ok,4),'abc');
 const bad={headers:{get:()=>null},body:new Blob(['abcde']).stream()};await assert.rejects(fn(bad,4),/too large/i);
});
test('CSV rejects oversized quoted fields and preserves legitimate matching rows',async()=>{
 const code=fs.readFileSync(path.join(root,'chord-csv-worker.js'),'utf8');
 const id='1234567890123456789012',messages=[];
 const ctx=vm.createContext({TextDecoder,self:{postMessage:x=>messages.push(x)}});
 vm.runInContext(code,ctx);
 await ctx.self.onmessage({data:{id,file:new Blob(['spotify_song_id,chords\n'+id+',"C,G"\n'])}});
 assert.equal(messages.at(-1).type,'done');assert.equal(messages.at(-1).rows[0].row.chords,'C,G');
 await ctx.self.onmessage({data:{id,file:new Blob(['spotify_song_id,chords\n'+id+',"'+ 'x'.repeat(2000001)+'"\n'])}});
 assert.equal(messages.at(-1).type,'error');
});
test('Piano Companion voicings are correct, playable and fingered for all roots and qualities',()=>{
 const {run}=boot();
 const n=run(`(()=>{let count=0;for(let pc=0;pc<12;pc++)for(const q of Object.keys(cpQualities)){const c=cpChord(pc,q),fail=w=>{throw Error(c.label+' '+w)};
  for(const type of Object.keys(cpVoicingTypes))for(const oct of [2,5]){cpOct=oct;for(const v of cpInversions(c,type)){if(v.notes.some((m,i)=>!c.pcs.includes(m%12)||i&&m<=v.notes[i-1]))fail(type+' notes');if(type==='rootless'&&v.notes.some(m=>m%12===pc))fail('root in rootless');const h=v.hands||cpSplit(v.notes);if(h.lh.length+h.rh.length!==v.notes.length)fail('lost note');for(const hand of ['lh','rh']){const a=h[hand];if(a.length>5||a.length&&a[a.length-1]-a[0]>12)fail(type+' stretch '+a);const f=cpFingering(a,hand);if(!f||f.length!==a.length)fail('fingering');}count++;}}
  if(!cpInversions(c,'close').length)fail('no close voicing');
  for(const style of Object.keys(cpHandStyles))for(const oct of [3,4]){const h=cpTwoHands(c,style,oct);if(!h)continue;const all=[...h.lh,...h.rh];if(all.some(m=>!c.pcs.includes(m%12))||Math.max(...h.lh)>=Math.min(...h.rh))fail(style+' hands '+all);for(const a of [h.lh,h.rh])if(!a.length||a.length>5||Math.max(...a)-Math.min(...a)>12)fail(style+' stretch');count++;}
  if(!cpTwoHands(c,'basic',3))fail('basic');
 }return count})()`);
 assert.ok(n>5000,n+' cases');
 run('cpOct=4');assert.equal(run("cpInversions(cpChord(0,''),'close')[1].notes.map(m=>cpNote(cpChord(0,''),m)).join()"),'E4,G4,C5');
 assert.equal(run("[cpFingering([64,67,72],'rh'),cpFingering([67,72,76],'rh'),cpFingering([55,60,64],'lh')].join(';')"),'1,2,5;1,3,5;5,2,1');
});
test('Piano Companion voice leading keeps common tones and moves by step',()=>{
 const {run}=boot();
 for(let key=0;key<12;key++){
  const result=run(`(()=>{const seq=[[2,'m7'],[7,'7'],[0,'maj7']].map(([pc,q])=>({pc:(pc+${key})%12,q})),path=cpPlan(seq);return path.map((v,i)=>i?cpCompare(path[i-1],v).cost:v[v.length-1]-v[0])})()`);
  assert.ok(result[0]<=12,'span');assert.ok(result[1]<=6&&result[2]<=6,'key '+key+': '+result);
 }
 assert.equal(run("JSON.stringify(cpCompare([60,64,67],[60,65,69]))"),'{"kept":[60],"cost":3,"moved":[[64,65],[67,69]],"released":[],"added":[]}');
 assert.equal(run("cpPlan([]).length"),0);
});
test('Piano Companion reverse finder names inversions, slash chords and ambiguities',()=>{
 const {run}=boot();const names=m=>run('cpIdentify('+JSON.stringify(m)+').map(r=>r.name)');
 assert.equal(names([60,64,67])[0],'C');assert.equal(names([64,67,72,76])[0],'C/E');assert.equal(names([62,60+12,76,79])[0],'C/D');
 assert.equal(names([60,64,70])[0],'C7');assert.deepEqual([...names([57,60,64,67])].slice(0,2),['Am7','C6/A']);assert.equal(names([60,64,67,69])[0],'C6');
 assert.equal(names([60]).length,0);assert.equal(names([]).length,0);
 for(let pc=0;pc<12;pc++)for(const q of Object.keys(run('cpQualities'))){
  const found=run(`cpIdentify(cpChord(${pc},'${q}').ints.map(i=>48+${pc}+i)).map(r=>r.c.pc+':'+r.c.q)`);assert.ok(found.includes(pc+':'+q),pc+' '+q+' '+found);
 }
});
test('Piano Companion sequence editing, undo and saved data stay safe',()=>{
 const {run,storage}=boot();run("page='companion';cpRender=()=>{}");
 run("cpPreset('251');cpMove(0,1);cpRemove(2);cpAdd()");assert.equal(run("cpSeq.map(s=>s.q).join()"),'7,m7,');
 run("cpToggle(60);cpToggle(64);cpClear();cpUndo()");assert.equal(run('cpPicked.join()'),'60,64');
 run('cpResetFinder()');assert.equal(run('cpPicked.length+cpHistory.length'),0);assert.deepEqual([...storage.keys()],['fretlab-companion-v1']);
});
test('Piano Companion basic voicings keep defining tones and name what they leave out',()=>{
 const {run}=boot();
 run(`for(let pc=0;pc<12;pc++)for(const q of Object.keys(cpQualities)){const c=cpChord(pc,q),h=cpTwoHands(c,'basic',3),played=[...h.lh,...h.rh].map(m=>m%12),text=cpOmitted(c,[...h.lh,...h.rh]);
  c.labels.forEach((l,i)=>{const defining=/^(1|3|♭3|2|4|♭5|♯5|7|♭7|𝄫7|6)$/.test(l)||/add/.test(q)&&/^(9|11)$/.test(l)||q==='11'&&l==='11';if(defining&&!played.includes(c.pcs[i]))throw Error(c.label+' basic lost '+l);if(!played.includes(c.pcs[i])&&!text.includes('('+l+')'))throw Error(c.label+' unexplained '+l);});}`);
 assert.match(run("cpOmitted(cpChord(0,'m9'),[36,63,67,70])"),/D \(9\)/);
 assert.equal(run("cpOmitted(cpChord(0,'maj7'),[36,64,67,71])"),'');
});
test('Piano Companion voice leading labels chords that cannot form the chosen style',()=>{
 const {run}=boot();run("cpSeq=[{pc:0,q:''},{pc:7,q:'7'}];cpStep=0;cpStyle='shell'");
 let html=run('cpLeadView()');assert.match(html,/full chord/);assert.match(html,/C cannot form this shape/);
 run('cpStep=1');assert.doesNotMatch(run('cpLeadView()'),/cannot form this shape/);
 run("cpSeq=[{pc:0,q:''},{pc:5,q:''}];cpStyle='rootless'");html=run('cpLeadView()');
 assert.equal(run('cpStyle'),'full');assert.match(html,/cpSetStyle\('rootless'\)[^>]*disabled/);assert.match(html,/cpSetStyle\('shell'\)[^>]*disabled/);
});
test('Piano Companion reports finger changes on retained notes',()=>{
 const {run}=boot();
 // C major (1-3-5) to A minor first inversion (1-2-5): E keeps a key but changes finger.
 assert.equal(run("JSON.stringify(cpRetainedFingers([60,64,67],[60,64,69]))"),'[{"m":60,"from":1,"to":1},{"m":64,"from":3,"to":2}]');
 assert.match(run("cpFingerAdvice(cpChord(9,'m'),[60,64,67],[60,64,69],[60,64])"),/E4 changes from finger 3 to 2/);
 run("cpSeq=[{pc:0,q:''},{pc:9,q:'m'}];cpStep=1");assert.doesNotMatch(run('cpLeadView()'),/same fingers/);
});
test('Piano Companion selections persist and hostile stored values are rejected',()=>{
 const first=boot({'fretlab-data-v1':'{"goal":30}'});
 first.run("page='companion';cpRender=()=>{};cpSetRoot(3);cpSetQuality('m9');cpSetType('spread');cpSetOct(3);cpPreset('1564');cpSetStep(2);cpSetStyle('shell');cpLock('60,64,69');cpSetHand('jazz');cpToggleFingers();cpFindShift(1);cpToggle(64);cpSetTab('leading')");
 assert.equal(first.storage.get('fretlab-data-v1'),'{"goal":30}');
 const state="JSON.stringify([cpTab,cpRoot,cpQuality,cpType,cpOct,cpSeq,cpStep,cpStyle,cpLocks,cpHand,cpFingers,cpPicked,cpFindStart])";
 assert.equal(boot(Object.fromEntries(first.storage)).run(state),first.run(state));
 const defaults=boot().run(state);
 for(const raw of ['{bad','null','[]','{"root":"3","oct":99,"seq":"x","picked":[1e9,"60"],"quality":"<img>","hand":"toString"}']){
  const {run,storage}=boot({'fretlab-companion-v1':raw});assert.equal(run(state),defaults,raw);assert.equal(storage.get('fretlab-companion-v1'),raw);
 }
 const partial=boot({'fretlab-companion-v1':JSON.stringify({seq:Array(40).fill({pc:1,q:'m7',x:'<img>'}),locks:{0:'"><img>'},extra:1})});
 assert.equal(partial.run('cpSeq.length'),12);assert.equal(partial.run('JSON.stringify([cpSeq[0],cpLocks])'),'[{"pc":1,"q":"m7"},{}]');
});


test('Bass genre guide preserves actual chord and slash bass, next target, and key constraints for every root',()=>{
 const {run}=boot();
 const n=run(`(()=>{let count=0;for(const root of songNames)for(const q of Object.keys(songQualities)){
  const c=parseSongChord(root+q+'/D'),next=parseSongChord('G/B');
  for(const genre of Object.keys(bfgGenres))for(const level of Object.keys(bfgOptions.level)){
   const a=bfgAnalyze(c,next,0,'major',{genre,level});
   const notes=a.candidates;
   if(![...c.pcs,c.bass,next.bass].every(pc=>notes.some(n=>n.pc===pc)))throw Error('missing chord or bass');
   if(notes.filter(n=>n.target).length!==1||!notes.find(n=>n.target&&n.pc===11))throw Error('target');
   if(notes.find(n=>n.pc===c.bass).role!=='bass')throw Error('slash bass');
   if(new Set(notes.map(n=>n.pc)).size!==notes.length)throw Error('duplicate');
   if(notes.some(n=>n.role==='scale'&&!a.scale.includes(n.pc)))throw Error('outside scale');
   if((level==='beginner'||a.mismatch.length)&&notes.some(n=>n.role==='scale'))throw Error('unexpected scale colour');
   count++;
  }
 }return count})()`);
 assert.ok(n>7000,n+' cases');
});
test('Bass genre guide differentiates note pools and makes chromatic tensions opt-in',()=>{
 const {run}=boot();
 assert.equal(run(`(()=>{const c=parseSongChord('Dm7'),next=parseSongChord('G7');return bfgAnalyze(c,next,0,'major',{genre:'pop',level:'intermediate'}).candidates.length>bfgAnalyze(c,next,0,'major',{genre:'rock',level:'intermediate'}).candidates.length})()`),true);
 assert.equal(run(`bfgAnalyze(parseSongChord('Dm7'),parseSongChord('G7'),0,'major',{approach:'chromatic',level:'intermediate'}).candidates.some(n=>n.role==='tension')`),false);
 assert.equal(run(`bfgAnalyze(parseSongChord('Dm7'),parseSongChord('G7'),0,'major',{approach:'chromatic',level:'advanced'}).candidates.some(n=>n.approach&&n.role==='tension')`),true);
});
test('Bass genre settings survive reload without mutating existing bass or user data',()=>{
 const old=JSON.stringify({chart:'Dm7 | G/B',position:5});
 const {run,storage}=boot({'fretlab-bass-fill-v1':old,'fretlab-bass-genre-v1':'{"genre":"__proto__","level":"bad","density":4,"view":"constructor"}'});
 assert.equal(run('bfg.genre'),'indie');assert.equal(run('bfg.view'),'guide');
 run("bfgSet('genre','funk');bfgSet('level','advanced');bfgSet('density','sparse');bfgSet('view','classic');bfgSet('bad','x');bfgSet('genre','<img>')");
 assert.equal(storage.get('fretlab-bass-fill-v1'),old);
 const re=boot(Object.fromEntries(storage));assert.equal(re.run('bfg.genre'),'funk');assert.equal(re.run('bfg.level'),'advanced');assert.equal(re.run('bfg.view'),'classic');
 assert.match(re.run('bfPage()'),/Play this fill/);
 re.run("bfgSet('view','guide');uiLang='vi'");assert.match(re.run('bfPage()'),/Thể loại và cách xử lý/);
 assert.doesNotMatch(re.run('bfPage()'),/Play this fill/);
});

test('Bass links from the songbook and progression builder open the classic builder with source tempo',()=>{
 const {run}=boot();
 // Stub only navigation, not the import or rendering logic.
 run("go=p=>{page=p};builder.items=[{chord:'Dm7'},{chord:'G7'}];builder.bpm=112;builder.beats=3;bfg.view='guide';bfFromBuilder()");
 assert.equal(run('bfg.view'),'classic');assert.equal(run('page'),'bassfill');assert.equal(run('bf.bpm'),112);assert.equal(run('bf.beats'),3);
 assert.match(run('bfPage()'),/Play this fill/);
 run("bfg.view='guide';songCurrent=()=>({title:'Test',chart:'| Dm7 | G7 |',key:'C'});songBpm=96;songBeat=4;bfFromSong()");
 assert.equal(run('bfg.view'),'classic');assert.equal(run('bf.bpm'),96);assert.equal(run('bf.beats'),4);
 for(const lang of ['en','vi']){run('uiLang='+JSON.stringify(lang));assert.match(run('bfPage()'),lang==='en'?/Play this fill/:/Nghe câu fill này/)}
});
test('Genre focus is distinct from essential harmony at all levels',()=>{
 const {run}=boot();
 for(const level of ['beginner','intermediate','advanced']){
  const count=run(`(()=>{const c=parseSongChord('Dm7'),next=parseSongChord('G7');return new Set(Object.keys(bfgGenres).map(genre=>bfgAnalyze(c,next,0,'major',{genre,level:'${level}'}).candidates.filter(n=>n.focus).map(n=>n.pc).join(','))).size})()`);
  assert.ok(count>=4,'genre focus diversity '+level+': '+count);
 }
 assert.equal(run(`(()=>{for(const genre of Object.keys(bfgGenres))for(const label of ['C7','Csus4','Am/G','Cdim','Caug','Cmaj9']){
 const c=parseSongChord(label),a=bfgAnalyze(c,parseSongChord('F7'),0,'major',{genre});
 if(!a.candidates.find(n=>n.pc===c.bass&&n.essential)||!a.candidates.find(n=>n.pc===c.pc&&n.essential))return false;
 if(c.labels.some((d,i)=>d!=='5'&&!a.candidates.some(n=>n.pc===c.pcs[i]&&n.essential)))return false;
 }return true})()`),true);
});
test('Advanced dominant blues exposes correctly named flat third and flat fifth tensions in every root and key',()=>{
 const {run}=boot();
 assert.equal(run(`(()=>{for(const root of songNames){const c=parseSongChord(root+'7'),next=parseSongChord('F7');for(const mode of ['major','mixolydian']){
 const a=bfgAnalyze(c,next,c.pc,mode,{genre:'blues',level:'advanced'});
 for(const [relative,degree] of [[3,'♭3'],[6,'♭5']]){const n=a.candidates.find(n=>n.pc===bfMod(c.pc+relative));if(!n||n.role!=='tension'||n.blueDegree!==degree||songPC(bfgName(c,next,n))!==n.pc)return false;}
 if(a.candidates.some(n=>n.role==='scale'&&[2,9].includes(bfMod(n.pc-c.pc))))return false;
 }}return true})()`),true);
 assert.equal(run(`bfgName(parseSongChord('C7'),parseSongChord('F7'),bfgAnalyze(parseSongChord('C7'),parseSongChord('F7'),0,'major',{genre:'blues',level:'advanced'}).candidates.find(n=>n.blueDegree==='♭5'))`),'G♭');
});
test('Guide spells diatonic note letters by the selected key and locks unavailable approaches',()=>{
 const {run}=boot();
 for(const [chord,key,pc,expected] of [['E',4,3,'D♯'],['A',9,8,'G♯']]){
  assert.equal(run(`(()=>{const c=parseSongChord('${chord}'),next=parseSongChord('C');return bfgName(c,next,bfgAnalyze(c,next,${key},'major',{level:'intermediate',approach:'scale'}).candidates.find(n=>n.pc===${pc}))})()`),expected);
 }
 assert.equal(run("bfgSanitize({level:'intermediate',approach:'chromatic'}).approach"),'auto');
 assert.equal(run("bfgSanitize({level:'beginner',approach:'scale'}).approach"),'auto');
 run("bfgSet('level','advanced');bfgSet('approach','chromatic');bfgSet('level','beginner')");
 assert.equal(run('bfg.approach'),'auto');assert.match(run('bfgPage()'),/disabled onclick="bfgSet\('approach','chromatic'\)"/);
 run("uiLang='vi';bfgPickerOpen=true");assert.match(run('bfPage()'),/Áp dụng hợp âm/);
 assert.doesNotMatch(run('bfPage()'),/>Tạo fill<\/button>/);
});

test('Genre guide uses conventional major and minor spellings in all twelve pitch classes',()=>{
 const {run}=boot();
 const major=['C D E F G A B','D♭ E♭ F G♭ A♭ B♭ C','D E F♯ G A B C♯','E♭ F G A♭ B♭ C D','E F♯ G♯ A B C♯ D♯','F G A B♭ C D E','F♯ G♯ A♯ B C♯ D♯ E♯','G A B C D E F♯','A♭ B♭ C D♭ E♭ F G','A B C♯ D E F♯ G♯','B♭ C D E♭ F G A','B C♯ D♯ E F♯ G♯ A♯'];
 const minor=['C D E♭ F G A♭ B♭','C♯ D♯ E F♯ G♯ A B','D E F G A B♭ C','E♭ F G♭ A♭ B♭ C♭ D♭','E F♯ G A B C D','F G A♭ B♭ C D♭ E♭','F♯ G♯ A B C♯ D E','G A B♭ C D E♭ F','G♯ A♯ B C♯ D♯ E F♯','A B C D E F G','B♭ C D♭ E♭ F G♭ A♭','B C♯ D E F♯ G A'];
 for(const [mode,expected] of [['major',major],['minor',minor]])for(let pc=0;pc<12;pc++){
  assert.equal(run(`bfgScaleInfo(${pc},'${mode}').names.join(' ')`),expected[pc],mode+' '+pc);
 }
 assert.equal(run(`bfgScaleInfo(1,'major','C♯').names.join(' ')`),'C♯ D♯ E♯ F♯ G♯ A♯ B♯');
 assert.equal(run(`bfgScaleInfo(8,'minor','A♭').names.join(' ')`),'A♭ B♭ C♭ D♭ E♭ F♭ G♭');
 assert.equal(run(`bfgScaleInfo(1,'major','G♯').tonic`),'D♭');
 assert.equal(run(`(()=>{for(let pc=0;pc<12;pc++)for(const mode of Object.keys(bfScaleModes))for(const tonic of ['auto',...bfgTonicAliases[pc]]){
 const a=bfgScaleInfo(pc,mode,tonic);if(new Set(a.names.map(n=>n[0])).size!==7||a.names.some((n,i)=>songPC(n)!==a.scale[i]))return false;
 }return true})()`),true);
});
test('Enharmonic override persists, applies to unhighlighted scale frets, and rejects unrelated spellings',()=>{
 const {run,storage}=boot();
 run("bfApply('E | B');bfSet('key',4);bfgSet('level','beginner')");
 const html=run('bfgPage()');
 assert.match(html,/class="bf-ghost">D♯<\/span>/);
 assert.doesNotMatch(html,/class="bf-ghost">E♭<\/span>/);
 run("bfSet('key',1);bfgSet('tonic','C♯');bfgSet('tonic','G♯')");
 assert.equal(run('bfg.tonic'),'C♯');
 assert.match(run('bfgPage()'),/C♯ D♯ E♯|C♯ · D♯ · E♯/);
 assert.equal(boot(Object.fromEntries(storage)).run('bfg.tonic'),'C♯');
 assert.equal(run("bfgSanitize({tonic:'<img>'}).tonic"),'auto');
 run("bfSet('key',8);bfSet('mode','minor')");
 assert.match(run('bfgPage()'),/G♯ · A♯ · B · C♯ · D♯ · E · F♯/);
});
test('Guide labels actual chord-only or colour-note scope and exposes a focusable fretboard jump target',()=>{
 const {run}=boot();
 run("bfApply('C7 | F7');bfgSet('genre','blues');bfgSet('level','beginner')");
 assert.match(run('bfgPage()'),/Blues · Chord \/ reference focus/);
 assert.doesNotMatch(run('bfgPage()'),/Blues · Blues colour tensions/);
 assert.match(run('bfgPage()'),/id="bfgNeck" class="bf-neck-scroll" tabindex="0"/);
 run("bfgSet('level','advanced')");
 assert.match(run('bfgPage()'),/Blues · Blues colour tensions/);
});

test('Custom editor starts blank, edits only the selected fret and supports rest, move, duplicate, undo and redo',()=>{
 const {run}=boot();run("bfgSet('view','editor');bfeInit()");
 assert.match(run('bfPage()'),/Custom Fill Editor/);
 assert.equal(run('bfeState.draft.slots.every(v=>v===null)'),true);
 run('bfeSelect(1);bfePut(1,5);bfeSelect(2);bfeSetCell("rest");bfeSelect(1);bfeMove(-1);bfeDuplicate()');
 assert.equal(run('JSON.stringify(bfeState.draft.slots.slice(0,3))'),'[{"kind":"note","s":1,"f":5},{"kind":"note","s":1,"f":5},{"kind":"rest"}]');
 run('bfeUndo()');assert.equal(run('bfeState.draft.slots[1]'),null);
 run('bfeUndo(true)');assert.equal(run('bfeState.draft.slots[1].f'),5);
 run('bfeSelect(1);bfeSetCell("empty")');assert.equal(run('bfeState.draft.slots[1]'),null);
 run('bfePut(9,90);bfeSelect(-1);bfeSelect(99)');assert.equal(run('bfeState.draft.slots[1]'),null);
 run('bfeClear();bfeUndo()');assert.equal(run('bfeState.draft.slots[0].f'),5);
});
test('Custom editor grid changes preserve exact beat positions and reject lossy conversions',()=>{
 const {run}=boot();run('bfeInit();bfeSetting("division",4);bfeSelect(2);bfePut(0,8);bfeSelect(16);bfePut(1,3)');
 assert.equal(run('bfeState.draft.slots.length'),17);
 run('bfeSetting("division",1)');assert.equal(run('bfeState.draft.division'),4);
 assert.match(run('bfeMessage'),/move or remove/);
 run('bfeSetting("division",2)');assert.equal(run('bfeState.draft.slots[1].f'),8);assert.equal(run('bfeState.draft.slots[8].f'),3);
 run('bfeSelect(7);bfeSetCell("rest");bfeSetting("beats",3)');assert.equal(run('bfeState.draft.beats'),4);
 run('bfeSetCell("empty");bfeSetting("beats",3)');assert.equal(run('bfeState.draft.slots.length'),7);assert.equal(run('bfeState.draft.slots[6].f'),3);
});
test('Custom editor saves separate drafts and library entries, renames, loads and deletes without touching legacy storage',()=>{
 const old=JSON.stringify({chart:'Dm7 | G/B',position:5});
 const {run,storage}=boot({'fretlab-bass-fill-v1':old});
 run("confirm=()=>true;prompt=()=> 'Renamed';bfeInit();bfePut(0,8);bfeDraftName('My fill');bfeSave()");
 assert.equal(run('bfeState.saved.length'),1);
 run('bfePut(0,9)');assert.equal(run('bfeState.saved[0].draft.slots[0].f'),8);
 run('bfeSave(true);bfeRename(1);bfeLoad(1)');assert.equal(run('bfeState.draft.name'),'Renamed');assert.equal(run('bfeState.draft.slots[0].f'),8);
 run('bfeDelete(1)');assert.equal(run('bfeState.saved.length'),1);assert.equal(run('bfeState.draft.name'),'Renamed');assert.equal(run('bfeState.activeId'),null);
 assert.equal(storage.get('fretlab-bass-fill-v1'),old);
 const fresh=boot(Object.fromEntries(storage));fresh.run('bfeInit()');assert.equal(fresh.run('bfeState.saved.length'),1);assert.equal(fresh.run('bfeState.draft.name'),'Renamed');
 run("localStorage.setItem=()=>{throw Error('quota')};bfeDraftName('No write');bfeSave(true)");
 assert.equal(run('bfeState.saved.length'),1);assert.equal(run('bfeStorageError'),true);
});
test('Custom editor validates hostile storage and escapes user-entered names without auto-generating content',()=>{
 const bad={draft:{name:'<img src=x onerror=alert(1)>',current:'<script>',next:'G/B',key:99,mode:'constructor',genre:'__proto__',beats:999,division:10,bpm:Infinity,position:80,slots:[{kind:'note',s:99,f:999},{kind:'rest'},{kind:'note',s:1,f:0},{kind:'note',s:'1',f:4}]},saved:[{id:1,draft:{name:'<img>',current:'C',next:'G',slots:[{kind:'note',s:0,f:1}]}},{id:1,draft:{name:'duplicate',current:'C',next:'G'}},{id:'"><img>',draft:{}}]};
 const {run,storage}=boot({'fretlab-bass-editor-v1':JSON.stringify(bad)});
 run('bfeInit();bfg.view="editor"');assert.equal(run('bfeState.draft.slots.length'),5);assert.equal(run('bfeState.draft.slots[0]'),null);assert.equal(run('bfeState.draft.slots[3]'),null);assert.equal(run('bfeState.saved.length'),1);
 assert.equal(storage.get('fretlab-bass-editor-v1'),JSON.stringify(bad));
 for(const lang of ['en','vi']){run('uiLang='+JSON.stringify(lang));const html=run('bfPage()');assert.doesNotMatch(html,/<img/);assert.match(html,/&lt;img/);assert.match(html,/data-bfe-step=/)}
});
test('Custom editor analyses every root, slash bass, target and actual next downbeat correctly',()=>{
 const {run}=boot();
 const n=run(`(()=>{let count=0;for(const root of songNames)for(const genre of Object.keys(bfgGenres)){
 const d=bfeSanitize({...bfeDefault(),current:root+'m7/D',next:'G/B',key:0,mode:'major',genre});
 for(let s=0;s<4;s++)for(let f=0;f<=20;f++){const v={kind:'note',s,f},a=bfeAnalyze(v,d,0),b=bfeAnalyze(v,d,d.slots.length-1);
 if(a.pc!==bfMod(tuning.bass[s]+f)||a.midi!==tuning.bass[s]+f||a.role==='bass'!==(a.pc===2)||b.target!==(b.pc===11)||b.role==='bass'!==(b.pc===11))throw Error(root+' '+s+' '+f);
 count++;}
 }return count})()`);
 assert.ok(n>=10000);
 run("bfApply('Dm7 | G/B');bfSelected=0;bfeInit();bfePut(0,3);bfeUseTransition(1)");
 assert.equal(run('bfeState.draft.current'),'G/B');assert.equal(run('bfeState.draft.slots[0].f'),3);
});
test('Custom editor playback invokes existing bass sound only for entered notes, preserves silence and stops on exit',()=>{
 const {run}=boot();
 run("bfeInit();bfg.view='editor';page='bassfill';bfePut(0,3);bfeSelect(1);bfeSetCell('rest');bfeSelect(3);bfePut(1,5);var played=[];var pending=[];bfSound=(m,d)=>played.push(m);setTimeout=fn=>{pending.push(fn);return 1};clearTimeout=()=>{pending=[]};bfePlay();while(pending.length)pending.shift()()");
 assert.equal(run('JSON.stringify(played)'),'[31,38]');assert.equal(run('bfPlaying'),false);
 run('played=[];bfePlay();bfStop(false);while(pending.length)pending.shift()()');assert.equal(run('played.length'),1);assert.equal(run('bfPlaying'),false);
});

// Saved fills live one per key, so concurrent tabs never rewrite a shared list.
const fills=storage=>[...storage].filter(([k])=>k.startsWith('fretlab-bass-editor-fill-')).map(([,v])=>JSON.parse(v)).sort((a,b)=>a.id-b.id);
test('Custom editor stale tab autosaves preserve other saved fills and reject stale overwrites',()=>{
 const shared=new Map(),a=boot({},shared),b=boot({},shared);
 a.run('bfeInit();confirm=()=>true');b.run('bfeInit();confirm=()=>true');
 a.run("bfePut(0,8);bfeDraftName('A');bfeSave()");
 b.run("bfePut(0,9);bfeDraftName('B');bfeSave()");
 assert.equal(fills(shared).length,2);
 assert.equal(a.run('bfeState.draft.slots[0].f'),8);
 a.run("bfePut(0,10)");assert.equal(fills(shared).length,2);
 b.run('bfeLoad(1);bfePut(0,11);bfeSave()');
 a.run('bfeSave()');assert.match(a.run('bfeMessage'),/changed in another tab/);
 assert.equal(fills(shared)[0].draft.slots[0].f,11);
 a.run('bfeSave(true)');assert.equal(fills(shared).length,3);
 b.run('bfeDelete(1)');a.run('bfePut(0,12)');
 assert.equal(fills(shared).some(x=>x.id===1),false);
});
test('Custom editor keeps both fills when another tab writes in the middle of a save, without Web Locks',()=>{
 const shared=new Map(),a=boot({},shared),b=boot({},shared);
 a.run("bfeInit();bfePut(0,8);bfeDraftName('A')");b.run("bfeInit();bfePut(0,9);bfeDraftName('B')");
 // Tab B saves after A has read the library and before A writes.
 a.run('var write=bfeWriteFill,hook=null;bfeWriteFill=(id,d)=>{hook?.();hook=null;return write(id,d)}');
 const race=code=>{a.ctx.other=()=>b.run(code);a.run('hook=other;bfeSave()')};
 race('bfeSave()');
 assert.deepEqual(fills(shared).map(x=>x.draft.name).sort(),['A','B']);
 b.run('bfeSync()');assert.equal(b.run('new Set(bfeState.saved.map(x=>x.id)).size'),2);
 // Both tabs open the same fill and save different edits at the same moment.
 a.run("confirm=()=>true;bfeSync();bfeLoad(bfeState.saved.find(x=>x.draft.name==='A').id);bfePut(0,10)");
 b.run("confirm=()=>true;bfeSync();bfeLoad(bfeState.saved.find(x=>x.draft.name==='A').id);bfePut(0,11)");
 race('bfeSave()');
 assert.deepEqual(fills(shared).filter(x=>x.draft.name==='A').map(x=>x.draft.slots[0].f).sort(),[10,11]);
});
test('Custom editor never rewrites unreadable stored data',()=>{
 const key='fretlab-bass-editor-v1',raw='{"draft":';
 const a=boot({[key]:raw});a.run('bfeInit();bfePut(0,8)');
 assert.equal(a.storage.get(key),raw);assert.match(a.run('bfeStatusText()'),/could not be read/);
 const b=boot({[key]:raw});b.run("localStorage.setItem=()=>{throw Error('quota')};bfeInit();bfePut(0,8)");
 assert.equal(b.storage.get(key),raw);assert.equal(b.run('bfeStorageError'),true);
 const c=boot();c.run("bfeInit();bfePut(0,8);bfeDraftName('Keep');bfeSave()");
 const good=fills(c.storage)[0],bad='fretlab-bass-editor-fill-2-bad',unsupported=JSON.stringify({id:2,draft:{...good.draft,current:'invalid'}});
 c.storage.set(bad,unsupported);c.storage.set('fretlab-bass-editor-draft-bad','{');
 const d=boot({},c.storage);d.run("confirm=()=>true;bfeInit();bfePut(0,9);bfeSave();bfeDelete(1)");
 assert.equal(d.storage.get(bad),unsupported);assert.equal(d.storage.get('fretlab-bass-editor-draft-bad'),'{');
 assert.match(d.run('bfeStatusText()'),/could not be read/);
});
test('Custom editor imports the single-key library once and keeps the original',()=>{
 const key='fretlab-bass-editor-v1',draft={name:'Old',current:'C',next:'G',slots:[{kind:'note',s:0,f:3}]};
 const raw=JSON.stringify({draft,saved:[{id:4,draft}],activeId:4}),a=boot({[key]:raw});
 a.run('bfeInit();confirm=()=>true');assert.equal(a.run('bfeState.activeId'),4);assert.equal(a.run('bfeState.draft.name'),'Old');
 a.run('bfeDelete(4)');const b=boot({},a.storage);b.run('bfeInit()');
 assert.equal(b.run('bfeState.saved.length'),0);assert.equal(b.storage.get(key),raw);
});
test('Custom editor restores each tab\'s own unsaved draft after reload and offers drafts from closed tabs',()=>{
 const shared=new Map(),sa=new Map(),sb=new Map(),a=boot({},shared,sa),b=boot({},shared,sb);
 a.run("bfeInit();bfePut(0,8);bfeDraftName('Draft A')");b.run("bfeInit();bfeDraftName('Draft B');bfePut(0,9)");
 const again=boot({},shared,sa);again.run('bfeInit()');
 assert.equal(again.run('bfeState.draft.name'),'Draft A');assert.equal(again.run('bfeState.draft.slots[0].f'),8);
 // Tab B is gone and a new tab starts: every draft is still reachable.
 const fresh=boot({},shared,new Map());fresh.run('confirm=()=>true;bfeInit()');
 const names=()=>fresh.run('JSON.stringify([bfeState.draft.name,...bfeOtherDrafts.map(x=>x.draft.name)].sort())');
 assert.match(names(),/Draft A/);assert.match(names(),/Draft B/);
 assert.match(fresh.run('bfePage()'),/Unsaved drafts from other tabs/);
 const other=fresh.run('bfeOtherDrafts[0].draft.name');fresh.run('bfeOpenDraft(0)');
 assert.equal(fresh.run('bfeState.draft.name'),other);assert.match(names(),/Draft A/);assert.match(names(),/Draft B/);
});
test('Custom editor duplicated tab cannot remove the original tab\'s draft',()=>{
 const shared=new Map(),session=new Map(),a=boot({},shared,session);a.run('bfeInit();bfePut(0,8)');
 const copy=boot({},shared,new Map(session));copy.run('bfeInit()');assert.equal(copy.run('bfeState.draft.slots[0].f'),8);
 a.run('bfeStorageChanged({key:bfeDraftPrefix+bfeTab})');copy.run('bfePut(0,9)');
 const frets=[...shared].filter(([k])=>k.startsWith('fretlab-bass-editor-draft-')).map(([,v])=>JSON.parse(v).draft.slots[0].f).sort();
 assert.deepEqual(frets,[8,9]);
});
test('Use in editor is offered by both guide views and editor transitions stay in sync',()=>{
 const {run}=boot();
 for(const [lang,label] of [['en','Use in editor'],['vi','Dùng trong editor']])for(const view of ['guide','classic']){
  run('uiLang='+JSON.stringify(lang)+';bfg.view='+JSON.stringify(view));
  assert.ok(run('bfPage()').includes('onclick="bfeFromGuide()">'+label+'<'),lang+' '+view);
 }
 run("bfApply('Dm7 | G7 | Cmaj7');bfeInit();bfeUseTransition(2)");
 assert.equal(run('bfSelected'),2);assert.equal(run('bfeState.draft.current'),'Cmaj7');
});

test('Custom editor Undo and Redo preserve name, rename keeps history and grid conversions retain duration',()=>{
 const {run,storage}=boot();
 run("bfeInit();bfePut(0,8);bfeDraftName('My name');bfeUndo()");
 assert.equal(run('bfeState.draft.name'),'My name');assert.equal(run('bfeState.draft.slots[0]'),null);
 run("bfeUndo(true);bfeSave();prompt=()=> 'New name';bfeRename(1);bfeUndo()");
 assert.equal(run('bfeState.draft.name'),'New name');assert.equal(run('bfeState.draft.slots[0]'),null);
 run('bfeUndo(true);bfeSetting("division",4)');
 assert.equal(run('bfeDurationTicks(bfeState.draft,0)'),4);assert.equal(run('bfeHeld(bfeState.draft,1)'),true);
 const re=boot(Object.fromEntries(storage));re.run('bfeInit()');assert.equal(re.run('bfeDurationTicks(bfeState.draft,0)'),4);
 run('bfeSelect(2);bfeSetCell("rest")');assert.equal(run('bfeDurationTicks(bfeState.draft,0)'),2);
 run('bfeSetCell("empty");bfeSetting("division",1)');assert.equal(run('bfeDurationTicks(bfeState.draft,0)'),4);
 run('bfeSetting("division",4);bfeSelect(0);bfePut(0,8);bfeSetting("division",1)');assert.equal(run('bfeDurationTicks(bfeState.draft,0)'),1);
});
test('Custom editor uses corrected downbeat labels and moves focus to an enabled target',()=>{
 const {run}=boot();
 run("bfeInit();page='bassfill';bfg.view='editor';bfRender=()=>{};var focused='';document.querySelector=s=>({disabled:s==='#bfeUndo',focus(){focused=s}});bfePut(0,8);bfeUndo()");
 assert.equal(run('focused'),'#bfeRedo');
 run("bfeUndo(true);bfeDraftName('Test');bfeSave()");assert.equal(run('focused'),'#bfe-save');
 for(const lang of ['en','vi']){
  run('uiLang='+JSON.stringify(lang));const html=run('bfePage()');
  assert.match(html,lang==='en'?/Next bar · beat 1/:/Ô sau · phách 1/);
  assert.doesNotMatch(html,/Beat Next|Phách Phách/);
 }
 run("bfeSetting('key',4);bfeSetting('mode','minor')");assert.equal(run('bfeState.draft.key'),4);assert.equal(run('bfeState.draft.mode'),'minor');
});

test('Custom editor actually plays the same note duration after refining the grid and never sounds a held slot twice',()=>{
 const {run}=boot();
 run(`bfeInit();page='bassfill';bfg.view='editor';bfeSetting('bpm',80);bfePut(0,8);
 var sounded=[],pending=[];bfSound=(m,d)=>sounded.push([m,d]);setTimeout=fn=>{pending.push(fn);return 1};clearTimeout=()=>{pending=[]};
 var drain=()=>{while(pending.length)pending.shift()()};
 bfePlay();drain();var original=sounded[0][1];sounded=[];bfeSetting('division',4);bfePlay();drain()`);
 assert.equal(run('sounded.length'),1);assert.equal(run('sounded[0][1]'),run('original'));
});

test('Short guide exercises reuse the planner and land on the real bass across all twelve roots',()=>{
 const {run}=boot();
 const count=run(`(()=>{let count=0;for(let root=0;root<12;root++)for(const q of ['', 'm', '7', 'maj7','m7b5','sus4','aug']){
  const c=parseSongChord(songNames[root]+q+'/'+songNames[(root+2)%12]),next=parseSongChord(songNames[(root+5)%12]+'7/'+songNames[(root+9)%12]);
  for(const genre of Object.keys(bfgGenres))for(const beats of [3,4]){
   const base={...bfDefault,key:root,beats,position:root%2?0:12,division:2,loop:true,late:true,click:true},before=JSON.stringify(base);
   const e=bfgExample({c,next},{genre},base,false),n=e.notes;
   if(n.length!==beats+1||n[0].pc!==c.bass||n.at(-1).pc!==next.bass||n.at(-1).label!==next.bassName)throw Error('wrong duration or slash bass '+c.label);
   if(n.slice(0,-1).some(p=>!c.pcs.includes(p.pc)&&p.pc!==c.bass))throw Error('outside chord');
   if(n.some(p=>p.f<0||p.f>20||p.s<0||p.s>3||tuning.bass[p.s]+p.f!==p.midi||bfMod(p.midi)!==p.pc||songPC(p.label)!==p.pc))throw Error('bad fret');
   if(e.settings.division!==1||e.settings.loop||e.settings.click||before!==JSON.stringify(base))throw Error('changed classic settings');
   const original=bfPlan(c,next,bfAnchor(c.bass,base.position),bfAnchor(next.bass,base.position),e.settings);
   if(JSON.stringify(n)!==JSON.stringify(original))throw Error('not using existing planner');count++;
  }
 }return count})()`);
 assert.equal(count,1680);
 assert.ok(run(`(()=>{const e={c:parseSongChord('Dm7'),next:parseSongChord('G7')};return new Set(Object.keys(bfgGenres).map(genre=>bfgExample(e,{genre}).notes.map(p=>p.pc).join())).size})()`)>=4);
});

test('Beginner guide places numbered, audible frets ahead of closed controls and explanations in both languages',()=>{
 const {run}=boot();
 for(const lang of ['en','vi']){
  run('uiLang='+JSON.stringify(lang));const html=run('bfgPage()');
  assert.ok(html.indexOf('id="bfgTransition"')<html.indexOf('id="bfgSampleNeck"'));
  assert.ok(html.indexOf('id="bfgGenre"')<html.indexOf('id="bfgSampleNeck"'));
  assert.ok(html.indexOf('id="bfgSampleNeck"')<html.indexOf('id="bfgMore"'));
  assert.match(html,/id="bfgMore" hidden/);assert.match(html,/id="bfgTheory" hidden/);
  assert.match(html,/bfg-sample-target/);assert.match(html,/data-bf-step="4"/);
  assert.match(html,/data-bf-cell="\d-\d+" onclick="bfHear\(\d+,-1,\d+,\d+\)"/);
  assert.match(html,lang==='vi'?/Bắt đầu ở đây/:/Start here/);
  assert.match(html,lang==='vi'?/Đích: bấm khi đổi hợp âm/:/Target: play when the chord changes/);
  assert.match(html,lang==='vi'?/Trầm<\/small>/:/Low<\/small>/);
  assert.match(html,lang==='vi'?/Cao<\/small>/:/High<\/small>/);
  assert.match(html,lang==='vi'?/có thể trùng mẫu/:/some share a pattern/);
 }
 run("bfgToggleSection('more')");assert.doesNotMatch(run('bfgPage()'),/id="bfgMore" hidden/);
 run("bfgSet('level','advanced')");assert.doesNotMatch(run('bfgPage()'),/id="bfgTheory" hidden/);
 run("bfgSet('level','beginner')");assert.match(run('bfgPage()'),/id="bfgTheory" hidden/);
});

test('Slow preference persists on a separate key and keeps all prior settings intact',()=>{
 const oldFill=JSON.stringify({chart:'Dm7 | G/B',bpm:40,beats:3,position:5}),oldGenre=JSON.stringify({genre:'jazz',level:'beginner',density:'busy',tonic:'auto'});
 const {run,storage}=boot({'fretlab-bass-fill-v1':oldFill,'fretlab-bass-genre-v1':oldGenre});
 const initial=run('JSON.stringify(bfgExample().notes)');run('bfgSetSlow(true)');
 assert.equal(run('bfgExample().settings.bpm'),26);assert.equal(run('JSON.stringify(bfgExample().notes)'),initial);
 assert.equal(storage.get('fretlab-bass-fill-v1'),oldFill);assert.equal(storage.get('fretlab-bass-genre-v1'),oldGenre);
 const re=boot(Object.fromEntries(storage));assert.equal(re.run('bfgSlow'),true);assert.equal(re.run('bfg.genre'),'jazz');
 re.run('bfgSetSlow(false)');assert.equal(re.run('bfgExample().settings.bpm'),40);
 assert.equal(boot({'fretlab-bass-guide-slow-v1':'<img>'}).run('bfgSlow'),false);
});

test('Guide playback follows the visible drill, stops on chord/genre/navigation changes, and hears tapped frets',()=>{
 const {run}=boot();
 run(`page='bassfill';bfApply('Dm7 | G/B | C');bf.bpm=80;bf.click=true;bf.loop=true;bf.division=2;
  var sounds=[],delays=[],timers=new Map(),timerId=0,stops=0;
  setTimeout=(fn,ms)=>{delays.push(ms);timers.set(++timerId,fn);return timerId};
  clearTimeout=id=>timers.delete(id);
  audio=()=>({});stopSequence=()=>{};clickSound=()=>{throw Error('guide should not click')};
  bfSound=(m,d)=>{sounds.push(m);bfVoiceStops.add(()=>stops++)};bfRender=()=>{};render=()=>{};
  var drain=()=>{for(let i=0;i<20&&timers.size;i++){const [id,fn]=timers.entries().next().value;timers.delete(id);fn()}}
 `);
 const expected=run('bfgExample().notes.map(p=>p.midi)');
 run('bfPlay(false);drain()');assert.deepEqual([...run('sounds')],[...expected]);assert.equal(run('bfPlaying'),false);assert.equal(run('timers.size'),0);
 assert.ok([...run('delays')].every(d=>d===750));
 run('sounds=[];delays=[];bfgSetSlow(true);bfPlay(false)');assert.equal(run('sounds.length'),1);assert.ok(run('delays[0]')>750);
 run('bfSelect(1);drain()');assert.equal(run('sounds.length'),1);assert.equal(run('timers.size'),0);assert.equal(run('bfPlaying'),false);assert.ok(run('stops')>0);
 run("bfPlay(false);bfgSet('genre','rock');drain()");assert.equal(run('timers.size'),0);
 run("bfPlay(false);go('today');drain()");assert.equal(run('bfPlaying'),false);assert.equal(run('timers.size'),0);
 run("page='bassfill';sounds=[];bfHear(tuning.bass[2]+7,-1,2,7)");assert.equal(run('sounds[0]'),run('tuning.bass[2]+7'));
 run('bfgSelect(bfgEntry().c.bass)');assert.equal(run('bfMod(sounds.at(-1))'),run('bfgEntry().c.bass'));
 run('bfStop(false)');assert.equal(run('bfVoiceStops.size'),0);
});

test('Guide explains numbered chord-tone steps, meter and target; controls precede the board',()=>{
 const {run}=boot();
 for(const lang of ['en','vi'])for(const beats of [3,4]){
  run('uiLang='+JSON.stringify(lang)+';bf.beats='+beats);
  const html=run('bfgPage()'),sample=html.slice(html.indexOf('class="card bfg-example"'),html.indexOf('class="card bfg-settings bfg-edit"'));
  assert.ok(html.indexOf('id="bfgSampleTransport"')<html.indexOf('id="bfgSampleNeck"'));
  assert.ok(html.indexOf('id="bfgSampleNeck"')<html.indexOf('id="bfgPickerToggle"'));
  assert.match(sample,lang==='vi'?/Tiếp theo/:/Next note/);
  assert.doesNotMatch(sample,/Lướt qua|Passing note|>Pass</i);
  assert.match(sample,new RegExp('1–'+beats));
  assert.match(sample,lang==='vi'?/phách 1 của ô nhịp sau/:/beat 1 of the next bar/);
  assert.match(html,lang==='vi'?/Nốt lặp là các phách riêng/:/Repeated notes are separate beats/);
 }
 run("bfgSet('level','advanced')");assert.doesNotMatch(run('bfgPage()'),/id="bfgMore" hidden/);
 run("bfgSet('level','intermediate')");assert.doesNotMatch(run('bfgPage()'),/id="bfgMore" hidden/);
 run("bfgSet('level','beginner')");assert.match(run('bfgPage()'),/id="bfgMore" hidden/);
 assert.doesNotMatch(boot({'fretlab-bass-genre-v1':'{"level":"advanced"}'}).run('bfgPage()'),/id="bfgMore" hidden/);
});

test('Guide metronome is opt-in and marks both downbeats without mutating classic settings',()=>{
 const {run,storage}=boot();
 run(`page='bassfill';bf.beats=3;bf.click=false;bf.bpm=80;
  var ticks=[],sounds=[],timers=new Map(),timerId=0;
  setTimeout=(fn,ms)=>{timers.set(++timerId,fn);return timerId};clearTimeout=id=>timers.delete(id);
  audio=()=>({});stopSequence=()=>{};bfRender=()=>{};
  clickSound=accent=>ticks.push(accent);bfSound=m=>sounds.push(m);
  var drain=()=>{for(let i=0;i<20&&timers.size;i++){const [id,fn]=timers.entries().next().value;timers.delete(id);fn()}}
 `);
 run('bfPlay(false);drain()');assert.equal(run('ticks.length'),0);
 run('sounds=[];bfgSetGuideClick(true);bfPlay(false);drain()');
 assert.deepEqual([...run('ticks')],[true,false,false,true]);assert.equal(run('sounds.length'),4);
 assert.equal(run('bf.click'),false);assert.equal(storage.has('fretlab-bass-fill-v1'),false);
 run('ticks=[];bfPlay(false);bfgSetGuideClick(false);drain()');
 assert.deepEqual([...run('ticks')],[true]);assert.equal(run('bfPlaying'),false);assert.equal(run('timers.size'),0);
});

test('Reference navigation is bilingual, placed immediately before the fretboard, and theory is collapsed at all levels',()=>{
 const {run}=boot();
 run("bfApply('Am7 | Gm7 | C7/G')");
 for(const lang of ['en','vi'])for(const level of ['beginner','intermediate','advanced']){
  run('uiLang='+JSON.stringify(lang)+';bfgSet("level",'+JSON.stringify(level)+')');
  const html=run('bfgPage()'),ref=html.slice(html.indexOf('id="bfgResult"'));
  assert.match(ref,/id="bfgPrev"[^>]*onclick="bfgMoveTransition\(-1\)"/);
  assert.match(ref,/id="bfgNext"[^>]*onclick="bfgMoveTransition\(1\)"/);
  assert.match(ref,/aria-describedby="bfgReferenceCurrent"/);
  assert.match(ref,/Am7 → Gm7/);
  assert.match(ref,/<ol class="bfg-reference-steps"><li>.*?<\/li><li>.*?<\/li><li>.*?<\/li><\/ol>/);
  assert.match(ref,lang==='vi'?/‹ Trước.*Sau ›/:/‹ Previous.*Next ›/);
  assert.match(ref,lang==='vi'?/Đi qua 2–3 nốt tô sáng/:/Choose 2–3 highlighted notes/);
  assert.match(ref,/id="bfgMusicTheory" class="bfg-music-theory"\s*>/);
  assert.ok(ref.indexOf('id="bfgPrev"')<ref.indexOf('id="bfgNeck"'));
  const theory=ref.slice(ref.indexOf('id="bfgMusicTheory"'));
  assert.match(theory,lang==='vi'?/Xem thêm nhạc lý/:/More music theory/);
  assert.match(theory,lang==='vi'?/Tông và âm giai đã chọn/:/Selected key and scale/);
  assert.match(theory,lang==='vi'?/Mode trên nốt gốc/:/Chord-root modes/);
  assert.doesNotMatch(ref.slice(0,ref.indexOf('id="bfgMusicTheory"')),/Selected key and scale:|Tông và âm giai đã chọn:/);
 }
 run('document.querySelector=s=>s==="#bfgMusicTheory"?{open:true}:null');
 assert.match(run('bfgPage()'),/id="bfgMusicTheory" class="bfg-music-theory" open/);
});

test('Previous and next wrap, synchronize the selected transition, stop sound and preserve saved settings',()=>{
 const {run,storage}=boot();
 run("page='bassfill';bfApply('Am7 | Gm7 | C7/G');bfRender=()=>{};bfgSelectedPc=9;bfgSelectedFret={s:0,f:5}");
 const before=[...storage];
 run(`var stopped=0,cancelled=0;bfPlaying=true;bfTimer=17;clearTimeout=id=>{if(id===17)cancelled++};bfVoiceStops.add(()=>stopped++);
 bfgMoveTransition(1)`);
 assert.equal(run('bfSelected'),1);assert.equal(run('bfgEntry().next.bassName'),'G');
 assert.equal(run('bfPlaying'),false);assert.equal(run('bfTimer'),null);assert.equal(run('stopped'),1);assert.equal(run('cancelled'),1);
 assert.equal(run('bfgSelectedPc'),null);assert.equal(run('bfgSelectedFret'),null);
 assert.match(run('bfgPage()'),/value="1" selected>2\. Gm7 → C7\/G/);
 run('bfgMoveTransition(-1);bfgMoveTransition(-1)');assert.equal(run('bfSelected'),2);
 run('bfgMoveTransition(1);bfgMoveTransition(999)');assert.equal(run('bfSelected'),0);
 run("page='today';bfgMoveTransition(1)");assert.equal(run('bfSelected'),0);
 run("page='bassfill';bfgOpenClassic();bfgMoveTransition(1)");assert.equal(run('bfSelected'),0);
 assert.deepEqual([...storage],before);
});

test('Reference rerender restores focus without scrolling, preserves horizontal offset and compensates upstream layout changes',()=>{
 const {run}=boot();
 run(`page='bassfill';bfApply('Am7 | Gm7 | C');
 var newRender=false,oldNeck={scrollLeft:91},newNeck={scrollLeft:0},focused='',focusOpts=null,scrollOpts=null;
 window.scrollY=600;window.scrollX=0;window.scrollTo=o=>{scrollOpts=o;window.scrollY=o.top};
 document.querySelector=s=>s==='#bfgResult'?{getBoundingClientRect:()=>({top:newRender?-180:-200})}:s==='#bfgNeck'?(newRender?newNeck:oldNeck):s==='#bfgNext'||s==='#bfgPrev'?{focus:o=>{focused=s;focusOpts=o}}:null;
 bfRender=()=>{newRender=true};bfgMoveTransition(1)`);
 assert.equal(run('focused'),'#bfgNext');assert.equal(run('focusOpts.preventScroll'),true);
 assert.equal(run('scrollOpts.behavior'),'instant');assert.equal(run('scrollOpts.top'),620);
 assert.equal(run('newNeck.scrollLeft'),91);
});

test('At the page bottom a shorter reference card retains enough height to prevent scroll clamping',()=>{
 const {run}=boot();
 run(`page='bassfill';bfApply('C/E | E5 | Bbm7b5 | G#sus4 | Dm9');bfgSet('level','intermediate');
 var sectionTop=800,naturalHeight=1050,style={},maxScroll=1600,focused='',scrollLeft=32;
 window.scrollY=1600;window.scrollX=0;
 var card={style,getBoundingClientRect:()=>({top:sectionTop-window.scrollY,height:Math.max(naturalHeight,parseFloat(style.minHeight)||0)})};
 document.querySelector=s=>s==='#bfgResult'?card:s==='#bfgNeck'?{get scrollLeft(){return scrollLeft},set scrollLeft(v){scrollLeft=v}}:s==='#bfgNext'?{focus:()=>{focused=s}}:null;
 var shrinkTo=922;
 bfRender=()=>{naturalHeight=shrinkTo;style={};card.style=style;window.scrollY=Math.min(window.scrollY,maxScroll-(1050-naturalHeight))};
 window.scrollTo=o=>{window.scrollY=Math.min(o.top,maxScroll-(1050-card.getBoundingClientRect().height))};
 bfgMoveTransition(1)`);
 assert.equal(run('style.minHeight'),'1050px');assert.equal(run('window.scrollY'),1600);
 assert.equal(run('card.getBoundingClientRect().top'),-800);assert.equal(run('focused'),'#bfgNext');
 run('shrinkTo=890;bfgMoveTransition(1)');
 assert.equal(run('style.minHeight'),'1050px');assert.equal(run('window.scrollY'),1600);
 run('shrinkTo=1100;bfgMoveTransition(1)');
 assert.equal(run('style.minHeight'),undefined);assert.equal(run('window.scrollY'),1600);
 assert.match(fs.readFileSync(path.join(root,'bass-genre.css'),'utf8'),/#bfgResult\{align-content:start\}/);
});

test('The sample provides its own navigation with distinct IDs and keeps focus and horizontal scroll',()=>{
 const {run,storage}=boot();
 run("page='bassfill';bfApply('Am7 | Gm7 | C7/G');bfgSet('level','beginner')");
 for(const lang of ['en','vi']){
  run('uiLang='+JSON.stringify(lang));const html=run('bfgPage()');
  assert.match(html,/id="bfgSamplePrev"[^>]*onclick="bfgMoveTransition\(-1,true\)"/);
  assert.match(html,/id="bfgSampleNext"[^>]*onclick="bfgMoveTransition\(1,true\)"/);
  assert.match(html,/id="bfgSampleReferenceCurrent"/);
  assert.ok(html.indexOf('id="bfgSampleNeck"')<html.indexOf('id="bfgSampleNext"'));
  assert.ok(html.indexOf('id="bfgSampleNext"')<html.indexOf('id="bfgTheory"'));
  assert.match(html,/id="bfgTheory" hidden/);
 }
 const before=[...storage];
 run(`var selectedFocus='',sampleNeck={scrollLeft:50},cancelled=0;window.scrollY=600;
 document.querySelector=s=>s==='.bfg-example'?{getBoundingClientRect:()=>({top:120,height:500})}:s==='#bfgSampleNeck'?sampleNeck:s==='#bfgSampleNext'?{focus:o=>{selectedFocus=s; if(!o.preventScroll)throw Error('focus scrolled')}}:null;
 bfPlaying=true;bfVoiceStops.add(()=>cancelled++);bfRender=()=>{sampleNeck={scrollLeft:0}};
 bfgMoveTransition(1,true)`);
 assert.equal(run('bfSelected'),1);assert.equal(run('selectedFocus'),'#bfgSampleNext');
 assert.equal(run('sampleNeck.scrollLeft'),50);assert.equal(run('cancelled'),1);assert.equal(run('bfPlaying'),false);
 assert.deepEqual([...storage],before);
});

test('Scale mismatch warning remains visible outside collapsed music theory in both languages',()=>{
 const {run}=boot();
 run("bfApply('C7 | F');bf.key=0;bf.mode='major';bfgSet('level','intermediate')");
 for(const lang of ['en','vi']){
  run('uiLang='+JSON.stringify(lang));const html=run('bfgPage()'),ref=html.slice(html.indexOf('id="bfgResult"')),i=ref.indexOf('id="bfgMusicTheory"');
  const warning=lang==='vi'?/Âm giai đã chọn thiếu nốt hợp âm:/:/The selected scale misses chord tones:/;
  assert.match(ref.slice(0,i),warning);assert.doesNotMatch(ref.slice(i),warning);
  assert.match(ref,/id="bfgMusicTheory" class="bfg-music-theory"\s*>/);
 }
});

const draftsOf=storage=>[...storage].filter(([k])=>k.startsWith('fretlab-bass-editor-draft-')).map(([,v])=>v);
test('Custom editor duplicate-tab race: the source draft survives edits made while the copy starts, without any storage event',()=>{
 const shared=new Map(),session=new Map(),a=boot({},shared,session);a.run("bfeInit();bfePut(0,8)");
 const source=a.run('bfeDraftPrefix+bfeTab'),copy=boot({},shared,new Map(session));
 const set=copy.ctx.localStorage.setItem;let raced=false;
 // Tab A edits after tab B has read A's draft and while B writes its own copy.
 copy.ctx.localStorage.setItem=(k,v)=>{if(!raced&&k.startsWith('fretlab-bass-editor-draft-')){raced=true;a.run('bfePut(0,10)')}set(k,v)};
 copy.run('bfeInit()');assert.equal(raced,true);
 assert.equal(JSON.parse(shared.get(source)).draft.slots[0].f,10);
});
test('Custom editor reloads and unedited new tabs do not accumulate draft copies',()=>{
 const shared=new Map(),session=new Map();let tab=boot({},shared,session);tab.run('bfeInit();bfePut(0,8)');
 for(let i=0;i<5;i++){tab.run('bfePageHide()');tab=boot({},shared,session);tab.run('bfeInit()')}
 assert.equal(draftsOf(shared).length,1);assert.equal(tab.run('bfeState.draft.slots[0].f'),8);
 for(let i=0;i<5;i++){const t=boot({},shared,new Map());t.run('bfeInit();bfePageHide()');assert.equal(t.run('bfeState.draft.slots[0].f'),8)}
 assert.equal(draftsOf(shared).length,1);
 // A page restored from the back/forward cache is live again, so a copy of it must not remove its draft.
 tab.run('bfePageHide();bfePageShow()');const dup=boot({},shared,new Map(session));dup.run('bfeInit()');assert.equal(draftsOf(shared).length,2);
});
test('Custom editor Open never loads a different fill after the shown one is deleted or its number reused',()=>{
 const shared=new Map(),a=boot({},shared),b=boot({},shared);
 a.run("confirm=()=>true;bfeInit();bfePut(0,3);bfeDraftName('A');bfeSave();bfePut(0,4);bfeDraftName('B');bfeSave(true);bfePage();bfeNew()");
 a.run('bfePage()');b.run('confirm=()=>true;bfeInit();bfeDelete(1)');
 a.run('bfeLoad(1)');assert.equal(a.run('bfeState.draft.name'),'');assert.match(a.run('bfeMessage'),/changed in another tab/);
 a.run('bfeSync()');b.run("bfePut(0,5);bfeDraftName('C');bfeSave(true)");
 assert.equal(fills(shared)[0].draft.name,'C');
 // The screen still shows the list from before the other tab's changes.
 a.run("bfeDisplayedSaved=[{id:1,key:'fretlab-bass-editor-fill-1-gone',draft:bfeState.draft}];bfeLoad(1)");
 assert.equal(a.run('bfeState.draft.name'),'');
});
test('Custom editor keeps the raw copy of a partly damaged fill or draft through save, rename and delete',()=>{
 const key='fretlab-bass-editor-fill-1-x',draft={name:'Hurt',current:'C',next:'G',beats:4,division:1,slots:[{kind:'note',s:0,f:3},{kind:'note',s:9,f:1},null,null,null]};
 const raw=JSON.stringify({id:1,draft}),kept=s=>[...s].some(([k,v])=>k.startsWith('fretlab-bass-editor-recovery-')&&v===raw);
 for(const action of ['bfeLoad(1);bfeSave()','bfeRename(1)','bfeDelete(1)']){
  const t=boot({[key]:raw});t.run("confirm=()=>true;prompt=()=>'Renamed';bfeInit()");
  assert.match(t.run('bfeStatusText()'),/could not be read/);t.run(action);
  assert.equal(t.storage.has(key),false,action);assert.ok(kept(t.storage),action);
  // If the recovery copy cannot be written, the original stays.
  const full=boot({[key]:raw});full.run("confirm=()=>true;prompt=()=>'Renamed';bfeInit();var set=localStorage.setItem;localStorage.setItem=(k,v)=>{if(k.startsWith('fretlab-bass-editor-recovery-'))throw Error('quota');set(k,v)}");
  full.run(action);assert.equal(full.storage.get(key),raw,action);
 }
 const session=new Map([['fretlab-bass-editor-tab','old'],['fretlab-bass-editor-closed','old']]),damaged=JSON.stringify({draft,activeKey:null,at:1});
 const t=boot({},new Map([['fretlab-bass-editor-draft-old',damaged]]),session);t.run('bfeInit()');
 assert.ok([...t.storage].some(([k,v])=>k.startsWith('fretlab-bass-editor-recovery-')&&v===damaged)||t.storage.get('fretlab-bass-editor-draft-old')===damaged);
});
test('Custom editor Discard keeps edits another tab makes while it runs, without any storage event',()=>{
 const shared=new Map(),a=boot({},shared),b=boot({},shared);
 a.run("bfeInit();bfePut(0,8);bfeDraftName('A')");b.run("confirm=()=>true;bfeInit();bfeNew();bfePage()");
 assert.equal(b.run('bfeOtherDrafts.length'),1);
 const source=a.run('bfeDraftPrefix+bfeTab'),{setItem,removeItem}=b.ctx.localStorage;let raced=false;
 // Tab A edits after tab B has read the drafts and just before B first changes storage.
 const race=()=>{if(!raced){raced=true;a.run('bfePut(0,10)')}};
 b.ctx.localStorage.setItem=(k,v)=>{race();setItem(k,v)};b.ctx.localStorage.removeItem=k=>{race();removeItem(k)};
 b.run('bfeDiscardDraft(0)');assert.equal(raced,true);
 assert.equal(JSON.parse(shared.get(source)).draft.slots[0].f,10);
 // Tab A is closed: its latest version is still offered.
 b.run('bfeSync()');assert.equal(b.run('JSON.stringify(bfeOtherDrafts.map(x=>x.draft.slots[0].f))'),'[10]');
});
test('Custom editor discarded draft version stays hidden and is not adopted by a new tab',()=>{
 const shared=new Map(),session=new Map(),a=boot({},shared,session),b=boot({},shared);
 a.run("bfeInit();bfePut(0,8)");b.run("confirm=()=>true;bfeInit();bfeNew();bfeDiscardDraft(0)");
 assert.equal(b.run('bfeOtherDrafts.length'),0);
 const fresh=boot({},shared);fresh.run('bfeInit()');
 assert.equal(fresh.run('bfeOtherDrafts.length'),0);assert.equal(fresh.run('bfeState.draft.slots[0]'),null);
 // The tab that owns it still restores it on reload.
 a.run('bfePageHide()');const again=boot({},shared,session);again.run('bfeInit()');assert.equal(again.run('bfeState.draft.slots[0].f'),8);
});
// --- TunesVille: three instrument workspaces and progressive disclosure ---
test('three instrument workspaces preset the instrument in every shared module',()=>{
 const {run,app}=boot();
 for(const [hub,w] of [['pianohub','piano'],['guitarhub','guitar'],['basshub','bass']]){
  run(`go('${hub}')`);
  assert.equal(run('workspace'),w);assert.equal(run('songInstrumentMode()'),w);assert.equal(run('builder.instrument'),w);assert.equal(run('tgInstrument'),w);
  if(w!=='piano'){assert.equal(run('inst'),w);assert.equal(run('data.instrument'),w);}
  const bar=app.innerHTML.slice(app.innerHTML.indexOf('class="mobilebar"'));
  assert.deepEqual([...bar.matchAll(/data-workspace="(\w+)"/g)].map(m=>m[1]),['bass','piano','guitar']);
 }
 assert.equal(run('JSON.stringify(Object.fromEntries(Object.entries(workspaces).map(([k,v])=>[k,v.tools])))'),JSON.stringify({bass:['bassplay','fretboard','bassfill','songs','builder','theory','ear'],piano:['piano','companion','accompany','songs','builder','theory','ear'],guitar:['fretboard','gchords','gaccompany','caged','songs','builder','theory','ear']}));
});
test('previous routes and cross-module links keep working and follow the instrument; the logo returns Home',()=>{
 const {run,app}=boot();
 for(const p of ['today','fretboard','piano','companion','songs','builder','bassfill','theory','ear']){run(`go('${p}')`);assert.equal(run('page'),p);}
 assert.match(app.innerHTML,/class="brand" onclick="go\('today'\)"/);
 run("go('guitarhub');theoryFromScale(2,'Dorian');thInstrument('piano')");assert.equal(run('page+workspace'),'pianopiano');
 run("thInstrument('bass')");assert.equal(run('page+workspace+inst'),'fretboardbassbass');
 run("go('pianohub');builderSaveSong()");assert.equal(run('page+songInstrumentMode()'),'songspiano');
 run("go('pianohub');go('ear')");assert.doesNotMatch(run('earPage()'),/value="strings"/);assert.equal(run('earMode'),'interval');
});
test('advanced settings start collapsed and stay open across re-renders',()=>{
 const {run}=boot();
 const panels=()=>run("page='fretboard',fretPage()")+run("page='piano',pianoPage()")+run('cpVoicingView()')+run('builderPage()')+run('earPage()')+run('songsPage()');
 const before=panels();
 for(const id of ['fret-more','piano-more','cp-voicing','cp-quality','builder-custom','ear-more','song-import']){
  assert.match(before,new RegExp('data-fold="'+id+'"><summary>'),id+' should start closed');
  run(`foldState['${id}']=true`);assert.match(panels(),new RegExp('data-fold="'+id+'" open>'),id);
 }
});
test('beginner entry points are named clearly in both languages',()=>{
 const {run}=boot();
 for(const [lang,tabs,bass] of [['en',['Play Chords','Smooth Chord Changes','Play with Two Hands','Identify a Chord'],['Learn Bass Fills','Create Your Own Fill','Practice Chord Changes']],['vi',['Chơi hợp âm','Chuyển hợp âm mượt','Chơi bằng hai tay','Nhận diện hợp âm'],['Học câu fill','Tự tạo câu fill','Luyện đổi hợp âm']]]){
  run('uiLang='+JSON.stringify(lang));for(const name of tabs)assert.ok(run('cpPage()').includes(name),name);for(const name of bass)assert.ok(run('bfPage()').includes(name),name);
 }
 for(const text of ['Understand what you play.','Or start with a goal','Play and learn','Songs and listening','Keyboard','Progressions','Import and backup','More settings'])assert.notEqual(run(`uiLang='vi',viTranslate(${JSON.stringify(text)})`),text,text);
});
test('switching instruments keeps saved songs and progress under the same storage keys',()=>{
 const songs=JSON.stringify([{id:'my-1',title:'Old Song',artist:'',key:'C',bpm:80,beats:4,chart:'| C | G |'}]);
 const {run,storage}=boot({'fretlab-songbook-v1':songs,'fretlab-data-v1':JSON.stringify({instrument:'bass',ear:{correct:3,total:5}})});
 run("go('pianohub');go('songs');go('guitarhub');go('basshub');go('today')");
 assert.equal(storage.get('fretlab-songbook-v1'),songs);assert.equal(run('data.ear.correct'),3);assert.equal(run('userSongs[0].title'),'Old Song');
 assert.ok([...storage.keys()].every(k=>k.startsWith('fretlab-')),[...storage.keys()].join());
});
test('changing instrument or page stops playback',()=>{
 const {run}=boot();
 run("var stops=0;var timers=new Set();var n=0;setTimeout=fn=>{timers.add(++n);return n};clearTimeout=id=>timers.delete(id);playNote=()=>{};highlight=()=>{};audio=()=>({})");
 run("go('basshub');go('fretboard');playSeq([[0,1],[0,2]],60)");assert.equal(run('seqPlaying'),true);
 run("go('guitarhub')");assert.equal(run('seqPlaying'),false);assert.equal(run('seqTimers.length'),0);
 run("go('builder');builderSound=()=>{};builderPlay()");assert.equal(run('builderPlaying'),true);
 run("go('pianohub')");assert.equal(run('builderPlaying'),false);assert.equal(run('builderTimer'),null);
 run("go('ear');pianoSound=()=>{};playEar();pianoVoices.add({stop(){stops++}});go('basshub')");assert.equal(run('stops'),1);assert.equal(run('seqTimers.length'),0);
});
// --- Navigation must not write over another tab's data ---
test('a stale tab navigating between instruments never rewrites a progression saved in another tab',()=>{
 const shared=new Map(),a=boot({},shared),b=boot({},shared);
 b.run("builderAdd(0);builderAdd(4);builderTitle('Saved in tab B')");
 const saved=shared.get('fretlab-builder-v1');
 assert.equal(JSON.parse(saved).title,'Saved in tab B');assert.equal(JSON.parse(saved).items.length,b.run('builder.items.length'));
 assert.notEqual(a.run('JSON.stringify(builder.items)'),b.run('JSON.stringify(builder.items)'),'tab A must really be stale');
 a.run('cancelAnimationFrame=()=>{}');
 for(const step of ["go('basshub')","go('guitarhub')","go('pianohub')","go('builder')","switchInst('bass')","go('today')"]){a.run(step);assert.equal(shared.get('fretlab-builder-v1'),saved,step);}
});
test('a stale tab switching guitar and bass keeps the scores and sessions saved in another tab',()=>{
 const shared=new Map([['fretlab-data-v1',JSON.stringify({instrument:'guitar',ear:{correct:1,total:2}})]]),a=boot({},shared),b=boot({},shared);
 b.run("go('ear');answerEar(earQ.answer);answerEar(earQ.answer);earSelected=null;answerEar(earQ.answer);data.sessions.push({date:'2026-12-29',minutes:5,kind:'Technique',instrument:'guitar',time:1});save()");
 const saved=JSON.parse(shared.get('fretlab-data-v1'));assert.equal(saved.ear.total,4);
 a.run('cancelAnimationFrame=()=>{}');
 for(const [step,instrument] of [["go('basshub')",'bass'],["go('guitarhub')",'guitar'],["switchInst('bass')",'bass'],["go('pianohub')",'bass'],["go('guitarhub');go('ear')",'guitar']]){
  a.run(step);
  assert.deepEqual(JSON.parse(shared.get('fretlab-data-v1')),saved,step);
  assert.equal(a.run('inst'),instrument,step);
 }
});
// --- Home shortcuts give shared modules one consistent instrument ---
const context=run=>run('JSON.stringify([workspace,songInstrumentMode(),builder.instrument,tgInstrument])');
test('every Home goal shortcut opens with one consistent instrument context',()=>{
 for(const saved of ['guitar','bass'])for(const [p,w] of [['fretboard',saved],['songs',saved],['builder',saved],['theory',saved],['ear',saved],['companion','piano'],['bassfill','bass']]){
  const {run,app}=boot({'fretlab-data-v1':JSON.stringify({instrument:saved}),'fretlab-builder-v1':JSON.stringify({instrument:'piano',items:[]})});
  run(`go('today');go('${p}')`);
  assert.equal(context(run),JSON.stringify([w,w,w,w]),saved+' saved, Home to '+p);
  assert.match(app.innerHTML,new RegExp('class="crumb">'+w[0].toUpperCase()+w.slice(1)+' / '),p);
 }
});
test('instrument choices made inside a module survive returning Home',()=>{
 const {run}=boot();
 run("go('today');go('builder');builderSet('instrument','piano');go('today');go('builder')");
 assert.equal(run('builder.instrument'),'piano');
 run("go('songs');setSongInstrument('bass');go('today');go('songs')");assert.equal(run('songInstrumentMode()'),'bass');
 run("go('theory');tgInstrument='piano';go('today');go('theory')");assert.equal(run('tgInstrument'),'piano');
});
test('opening a fretboard from Theory in a stale tab keeps newer scores and sessions',()=>{
 for(const ins of ['guitar','bass']){
  const shared=new Map(),a=boot({},shared),b=boot({},shared);
  b.run("go('ear');answerEar(earQ.answer);earSelected=null;answerEar(earQ.answer)");const saved=shared.get('fretlab-data-v1');
  a.run(`go('theory');thInstrument('${ins}')`);
  assert.equal(a.run('page+inst+workspace'),'fretboard'+ins+ins);assert.equal(shared.get('fretlab-data-v1'),saved,ins);
  assert.equal(boot({},shared).run('inst'),ins);
 }
});
test('choosing an instrument never reads or writes learning data, so a concurrent update cannot be lost',()=>{
 const shared=new Map(),a=boot({},shared),b=boot({},shared),used=[];
 const {getItem,setItem}=a.ctx.localStorage;
 // Another tab saves a new score in the middle of any access this tab makes to the progress record.
 const otherTab=key=>{if(key!=='fretlab-data-v1')return;used.push(key);b.run('data.ear.total++;save()')};
 a.ctx.localStorage.getItem=k=>{const v=getItem(k);otherTab(k);return v};
 a.ctx.localStorage.setItem=(k,v)=>{otherTab(k);setItem(k,v)};
 b.run('data.ear.total=7;save()');a.run('cancelAnimationFrame=()=>{}');
 for(const step of ["go('basshub')","go('guitarhub')","switchInst('bass')","go('theory');thInstrument('guitar')"])a.run(step);
 assert.deepEqual(used,[]);assert.equal(JSON.parse(shared.get('fretlab-data-v1')).ear.total,7);
 assert.equal(shared.get('fretlab-instrument-v1'),'guitar');
});
test('the instrument preference stays backward compatible with older saved data',()=>{
 const old=JSON.stringify({instrument:'bass',ear:{correct:3,total:5}});
 for(const [seed,want] of [[{'fretlab-data-v1':old},'bass'],[{'fretlab-data-v1':old,'fretlab-instrument-v1':'guitar'},'guitar'],[{'fretlab-data-v1':old,'fretlab-instrument-v1':'__proto__'},'bass']]){
  const {run,storage}=boot(seed);
  assert.equal(run('inst+data.instrument'),want+want);assert.equal(run('data.ear.correct'),3);assert.equal(storage.get('fretlab-data-v1'),old);
 }
});
test('small-screen styles never remove actions: Use in editor, octave buttons and Find root stay reachable',()=>{
 const css=fs.readFileSync(path.join(root,'tunesville.css'),'utf8');
 for(const selector of ['.bfg-quick .btn','.piano-board-head','.shape-panel .fret-board-top'])assert.ok(!css.includes(selector+'{display:none}'),selector);
});
// --- Editing in an older tab must not write over newer saves ---
const twoTabs=(seed={})=>{const shared=new Map(Object.entries(seed)),a=boot({},shared),b=boot({},shared);for(const t of [a,b])t.run('cancelAnimationFrame=()=>{}');return {shared,a,b,stored:key=>JSON.parse(shared.get(key))}};
test('answers, practice and goals from a stale tab are added to the newer progress',()=>{
 const {a,b,stored}=twoTabs({'fretlab-data-v1':JSON.stringify({ear:{correct:1,total:2}})});
 b.run("go('ear');answerEar(earQ.answer);setGoal(30);practiceElapsed=120;logPractice()");
 a.run("go('ear');answerEar(earQ.answer)");
 const saved=stored('fretlab-data-v1');
 assert.deepEqual(saved.ear,{correct:3,total:4});assert.equal(saved.goal,30);assert.equal(saved.sessions.length,1);
 b.run('practiceElapsed=60;logPractice()');
 assert.equal(stored('fretlab-data-v1').sessions.length,2);assert.equal(stored('fretlab-data-v1').ear.total,4);
});
test('a stale tab cannot replace a newer progression, and can edit it after reloading',()=>{
 const {shared,a,b,stored}=twoTabs();
 b.run("builderAdd(1);builderTitle('Saved in tab B')");
 const saved=shared.get('fretlab-builder-v1');
 a.run("builderRemove(0)");
 assert.equal(shared.get('fretlab-builder-v1'),saved);assert.equal(a.run('builder.title'),'Saved in tab B');
 a.run("builderAdd(2)");
 assert.equal(stored('fretlab-builder-v1').title,'Saved in tab B');assert.equal(stored('fretlab-builder-v1').items.length,JSON.parse(saved).items.length+1);
});
test('stale bass fill, genre and companion settings do not replace newer ones',()=>{
 for(const [key,first,second] of [
  ['fretlab-bass-fill-v1',"bfSet('bpm',120)","bfSet('beats',3)"],
  ['fretlab-bass-genre-v1',"bfgSet('genre','jazz')","bfgSet('genre','rock')"],
  ['fretlab-companion-v1',"cpRender=()=>{};cpSet(()=>{cpSeq=[{pc:5,q:'m'}]})","cpRender=()=>{};cpSet(()=>{cpRoot=4})"]]){
  const {shared,a,b}=twoTabs();
  b.run(first);const saved=shared.get(key);assert.ok(saved,key);
  a.run(second);assert.equal(shared.get(key),saved,key);
  a.run(second);assert.notEqual(shared.get(key),saved,key+' accepts the change once the tab is current');
 }
});
const song=(id,title)=>({id,title,artist:'',key:'C',bpm:80,beats:4,chart:'| C | G |'});
const titles=stored=>stored('fretlab-songbook-v1').map(s=>s.title);
test('adding or deleting a song in a stale tab keeps the songs saved in another tab',()=>{
 const {a,b,stored}=twoTabs({'fretlab-songbook-v1':JSON.stringify([song('one','One')])});
 b.run(`songbookSync();userSongs.push(${JSON.stringify(song('two','Two'))});songPersist()`);
 a.run("songSelectedId='one';confirm=()=>true;window.confirm=confirm;deleteSong()");
 assert.deepEqual(titles(stored),['Two']);
 b.run("go=()=>{};openSong=()=>{};builderSaveSong()");
 assert.equal(titles(stored).length,2);assert.ok(!titles(stored).includes('One'),'a deleted song must not come back');
});
test('saving a song that another tab changed keeps both versions',()=>{
 const {a,b,stored}=twoTabs({'fretlab-songbook-v1':JSON.stringify([song('one','One')])});
 const submit=(tab,title)=>{tab.run(`var fields={'#songTitle':{value:${JSON.stringify(title)}},'#songArtist':{value:''},'#songKey':{value:'C'},'#editBpm':{value:'80'},'#editBeats':{value:'4'},'#songChart':{value:'| C | G |'},'#songFormError':{}};var real=document.querySelector;document.querySelector=s=>fields[s]||real(s);formatSongEditor=()=>null;openSong=()=>{};saveSongForm({preventDefault(){}});document.querySelector=real`)};
 for(const t of [a,b])t.run("render=()=>{};previewSongFormat=()=>{};editSong('one')");
 submit(b,'Edited in B');submit(a,'Edited in A');
 assert.deepEqual(titles(stored),['Edited in B','Edited in A']);
});
test('a storage event brings an idle tab up to date before it edits',()=>{
 const shared=new Map();let listener;const a=boot({},shared),b=boot({},shared);
 a.ctx.window.addEventListener=(type,fn)=>{if(type==='storage')listener=fn};
 const code=fs.readFileSync(path.join(root,'app.js'),'utf8'),start=code.indexOf("window.addEventListener?.('storage'"),end=code.indexOf('render();\ninitUiLanguage');
 a.run(code.slice(start,end));
 b.run("builderTitle('From B')");listener({key:'fretlab-builder-v1'});
 assert.equal(a.run('builder.title'),'From B');
 a.run('builderAdd(0)');assert.equal(JSON.parse(shared.get('fretlab-builder-v1')).title,'From B');
});

// ---------- Guitar Studio ----------
test('Guitar chord shapes hold the right notes, a slash bass and a possible fingering for all 12 roots',()=>{
 const {run}=boot();
 const n=run(`(()=>{let count=0;for(let pc=0;pc<12;pc++)for(const q of Object.keys(cpQualities)){const c=gsChord(pc,q),list=gsVoicings(c);if(!list.length)throw Error('no shape '+c.label);
  for(const v of list){const fail=w=>{throw Error(c.label+' '+v.positions+' '+w)};
   const midis=v.positions.map((f,s)=>f<0?null:[40,45,50,55,59,64][s]+f).filter(m=>m!==null),pcs=midis.map(m=>m%12);
   if(pcs.some(p=>!c.pcs.includes(p)))fail('foreign note');if([...gsRequired(c)].some(p=>!pcs.includes(p)))fail('missing tone');
   if(Math.min(...midis)%12!==v.bass)fail('bass label');if(v.inversion>=0&&c.pcs[v.inversion]!==v.bass)fail('inversion label');
   const fretted=v.positions.map((f,s)=>({f,finger:v.fingers[s],s})).filter(p=>p.f>0);
   if(fretted.some(p=>p.finger<1||p.finger>4)||v.positions.some((f,s)=>f<=0&&v.fingers[s]))fail('finger range');
   if(fretted.length&&Math.max(...fretted.map(p=>p.f))-Math.min(...fretted.map(p=>p.f))>4)fail('span');
   for(const a of fretted)for(const b of fretted){if(a.f<b.f&&a.finger>b.finger)fail('crossed fingers');if(a!==b&&a.finger===b.finger&&!(v.barre&&a.finger===1&&a.f===v.barre.fret&&b.f===v.barre.fret))fail('one finger on two notes');}
   if(v.barre&&v.positions.slice(v.barre.from,v.barre.to+1).includes(0))fail('open string under barre');
   count++;}
 }return count})()`);
 assert.ok(n>2000,n+' shapes');
});
test('Guitar chord companion shows the familiar open and barre shapes and keeps slash bass notes',()=>{
 const {run}=boot();
 const shapes=(pc,q,level)=>run(`gsPickVoicings(gsChord(${pc},'${q}'),'${level}','root').list.map(v=>v.positions.join(','))`);
 for(const [pc,q,pos] of [[0,'','-1,3,2,0,1,0'],[9,'','-1,0,2,2,2,0'],[7,'','3,2,0,0,0,3'],[4,'','0,2,2,1,0,0'],[2,'','-1,-1,0,2,3,2'],[9,'m','-1,0,2,2,1,0'],[4,'m','0,2,2,0,0,0'],[2,'m','-1,-1,0,2,3,1']])assert.equal(shapes(pc,q,'beginner')[0],pos,pc+q);
 assert.ok(shapes(5,'','intermediate').includes('1,3,3,2,1,1'),'F barre');
 assert.equal(run(`gsShapeInfo(gsChord(5,''),[1,3,3,2,1,1]).barre.fret`),1);
 assert.equal(run(`(()=>{for(const root of songNames)for(const bass of songNames)for(const q of ['','m','7']){const c=parseSongChord(root+q+'/'+bass);for(const v of gsVoicings(c))if(v.bass!==c.bass)return c.label;if(!gsVoicings(c).length&&c.pcs.includes(c.bass))return 'none '+c.label}return ''})()`),'');
});
test('CAGED forms are the right chords in all 12 keys, in CAGED order with shared notes',()=>{
 const {run}=boot();
 run(`for(let root=0;root<12;root++)for(const quality of ['major','minor']){
  const shapes=cagedShapes(root,quality),want=(quality==='major'?[0,4,7]:[0,3,7]).map(i=>(root+i)%12).sort().join();
  const order=shapes.map(s=>s.name).join(''),fail=w=>{throw Error(root+quality+' '+order+' '+w)};
  if(!'CAGEDCAGED'.includes(order))fail('order');
  for(const [i,s] of shapes.entries()){const pcs=s.positions.map((f,n)=>f<0?null:(gsOpen[n]+f)%12).filter(p=>p!==null);
   if([...new Set(pcs)].sort().join()!==want)fail(s.name+' notes '+pcs);if(pcs[0]!==root)fail(s.name+' lowest note is not the root');if(s.min<0||s.max>15)fail(s.name+' frets');
   if(!cagedShared(s,cagedNext(shapes,i)).length)fail(s.name+' shares nothing with the next form');}
 }`);
 assert.equal(run("cagedShapes(0).map(s=>s.positions.join(' ')).join('|')"),'-1 3 2 0 1 0|-1 3 5 5 5 3|8 7 5 5 5 8|8 10 10 9 8 8|-1 -1 10 12 13 12');
 assert.equal(run("[cagedName(7,11),cagedName(5,5),cagedName(2,4),cagedName(9,3)].join()"),'F♯,B♭,F♯,C');
});
test('Guitar tools render in both languages',()=>{
 const {run,app,storage}=boot();
 run("go('gchords')");assert.equal(run('workspace'),'guitar');
 for(const lang of ['en','vi'])for(const p of ['gchords','caged']){run(`uiLang='${lang}';page='${p}';render()`);assert.match(app.innerHTML,/class="gs-content"/);assert.doesNotMatch(app.innerHTML,/undefined|NaN/,p+' '+lang);}
 run("page='gchords';gcPicked=[-1,3,2,0,1,0]");assert.equal(run('gcFinderMatches()[0].name'),'C');
 assert.equal(storage.has('fretlab-builder-v1'),false);
});

// ---------- Guitar Studio ----------
test('Review 4: Stop and navigation silence notes that are already ringing',()=>{
 const {run}=boot();
 run(`globalThis.stopped=[];const param={value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(){}};
  const node=()=>({gain:param,frequency:param,Q:param,connect(x){return x},disconnect(){},start(){},stop(t){globalThis.stopped.push(t)}});
  window.AudioContext=function(){return {currentTime:1,state:'running',destination:{},createGain:node,createOscillator:node,createBiquadFilter:node}};setTimeout=()=>1;`);
 for(const stop of ['gsStop()',"go('songs')"]){
  run("page='gchords';gcString(1)");assert.equal(run('noteVoices.size'),1);run('stopped.length=0;'+stop);
  assert.deepEqual([...run('stopped')],[1.06,1.06,1.06,1.06],stop);assert.equal(run('noteVoices.size'),0);
 }
});

// Phase 0: per-song transpose, two-hand keyboards on small screens, seventh arpeggios, honest bass descriptions.
test('Transpose is remembered per song in its own key and leaves the songbook as it was',()=>{
 const book=JSON.stringify([{id:'mine',title:'Mine',key:'C',bpm:80,beats:4,chart:'| C | G |'}]);
 const {run,storage,ctx}=boot({'fretlab-songbook-v1':book});ctx.scrollY=0;run('render=()=>{}');
 run("openSong('mine')");assert.equal(run('songTranspose'),0);assert.ok(![...storage.keys()].some(k=>k.startsWith('fretlab-song-transpose')),'opening never writes');
 run('transposeSong(1);transposeSong(1)');run("openSong('jazz')");assert.equal(run('songTranspose'),0);run('transposeSong(-3)');
 run("openSong('mine')");assert.equal(run('songTranspose'),2);
 assert.equal(storage.get('fretlab-songbook-v1'),book);
 const re=boot(Object.fromEntries(storage));re.ctx.scrollY=0;re.run("render=()=>{};openSong('jazz')");assert.equal(re.run('songTranspose'),-3);
 re.run('transposeSong(1);transposeSong(1);transposeSong(1)');assert.equal(re.storage.has('fretlab-song-transpose-v1-jazz'),false);
});
test('A saved transpose is ignored after the chords or key change, and damaged values are harmless',()=>{
 const {run,storage,ctx}=boot({'fretlab-songbook-v1':JSON.stringify([{id:'mine',title:'Mine',key:'C',chart:'| C | G |'}])});ctx.scrollY=0;
 run("render=()=>{};openSong('mine');transposeSong(2)");
 run("userSongs[0].title='New name';openSong('mine')");assert.equal(run('songTranspose'),2);
 run("userSongs[0].chart='| D | A |';openSong('mine')");assert.equal(run('songTranspose'),0);
 run("userSongs[0].chart='| C | G |';userSongs[0].key='D';openSong('mine')");assert.equal(run('songTranspose'),0);
 for(const bad of ['{','null','7','{"t":99}','{"t":"2"}']){storage.set('fretlab-song-transpose-v1-jazz',bad);run("openSong('jazz')");assert.equal(run('songTranspose'),0,bad);}
});
test('Seventh arpeggios are spelled by chord degree and fit the fretboard from every root, string and start',()=>{
 const {run}=boot();
 const count=run(`(()=>{const types={'Major 7th arpeggio':[0,4,7,11],'Dominant 7th arpeggio':[0,4,7,10],'Minor 7th arpeggio':[0,3,7,10],'Minor 7th ♭5 arpeggio':[0,3,6,10]};let n=0;
  for(const i of ['bass','guitar'])for(const [name,ints] of Object.entries(types))for(let r=0;r<12;r++)for(let s=0;s<tuning[i].length;s++){inst=i;scale=name;root=r;shapeString=s;shapeVariant='compact';
   for(const f of rootFretChoices(tuning[i],s)){shapeStart=f;const sh=getShape(),first=tuning[i][sh.seq[0].s]+sh.seq[0].f;
    const want=sh.direction===1?[...ints,12]:[0,...ints.slice(1).reverse().map(x=>x-12),-12];
    const got=sh.seq.map(p=>tuning[i][p.s]+p.f-first);if(got.join()!==want.join())throw Error(i+name+r+s+f+' '+got);
    for(const p of sh.seq){if(p.f<0||p.f>20)throw Error('fret');
     const step={0:0,3:2,4:2,6:4,7:4,10:6,11:6,12:0}[p.interval],letters='CDEFGAB';
     if(p.n[0]!==letters[(letters.indexOf(rootNames[r][0])+step)%7])throw Error(i+name+rootNames[r]+' spelled '+p.n);}
    n++;}}
  return n})()`);
 assert.equal(count,4*21*(4+6)); // 21 of the 24 root and octave starts are at or below fret 20
 run("inst='bass';root=11;scale='Minor 7th ♭5 arpeggio';shapeString=0;shapeStart=null");
 assert.equal(run('getShape().intervals.slice(0,-1).map(spelledNote).join()'),'B,D,F,A');
 assert.equal(run('getShape().intervals.map(scaleDegree).join()'),'1,♭3,♭5,♭7,8');
 run("root=3;scale='Minor 7th ♭5 arpeggio'");assert.equal(run('getShape().intervals.slice(0,-1).map(spelledNote).join()'),'E♭,G♭,B♭♭,D♭');
});
test('Small screens give each piano hand its own keyboard containing all of its notes',()=>{
 const {run,ctx}=boot();
 const result=run(`(()=>{let shown=0,widest=0;const check=(c,hands)=>{const marks=cpMarks(c,hands),html=cpHandBoards(marks,'cpKey');
   if(!hands.lh.length||!hands.rh.length){if(html.includes('cp-split'))throw Error('one hand split');return;}
   const boards=html.split('class="cp-handboard"').slice(1);if(boards.length!==2)throw Error('boards');
   [hands.lh,hands.rh].forEach((notes,i)=>{for(const m of notes)if(!boards[i].includes('data-piano-midi="'+m+'"'))throw Error(c.label+' misses '+m);widest=Math.max(widest,Number(boards[i].match(/--white-count:(\\d+)/)[1]));});shown++;};
  for(let pc=0;pc<12;pc++)for(const q of Object.keys(cpQualities)){const c=cpChord(pc,q);
   for(const style of Object.keys(cpHandStyles))for(const oct of [3,4]){const h=cpTwoHands(c,style,oct);if(h)check(c,h);}
   for(const type of Object.keys(cpVoicingTypes))for(const v of cpInversions(c,type))check(c,v.hands||cpSplit(v.notes));}
  return [shown,widest]})()`);
 assert.ok(result[0]>5000,result[0]+' shapes');assert.ok(result[1]<=15,result[1]+' white keys on one hand keyboard');
 run("cpTab='hands'");assert.match(run('cpPage()'),/cp-split/);
 run("uiLang='vi'");assert.match(run('cpPage()'),/aria-label="Tay trái"/);
 // Tablet widths still cannot show three or four octaves at once; a wide desktop can.
 ctx.window.innerWidth=768;assert.match(run('cpPage()'),/cp-split/);
 ctx.window.innerWidth=1920;assert.doesNotMatch(run('cpPage()'),/cp-split/);
});
test('Bass descriptions say what the examples really are, in both languages',()=>{
 const {run}=boot();
 assert.match(run('bfgPage()'),/one-bar bass line[^<]*not a groove or a short fill[^<]*not the rhythm/);
 assert.match(run('bfgPage()'),/often on beats 3–4/);assert.match(run('bfgPage()'),/Playing tip \(not in the audio\)/);
 run("bfg.view='classic';bf.late=false");assert.match(run('bfPage()'),/whole bar from beat 1/);
 run('bf.late=true');assert.match(run('bfPage()'),/Short fill:/);
 run("uiLang='vi'");assert.match(run('bfPage()'),/Fill ngắn:/);
 run("bfg.view='guide'");assert.match(run('bfgPage()'),/không phải groove/);
});
const bsBoot=(seed={})=>{const b=boot(seed);b.run("render=()=>{}");return b;};
const bsType=(run,chart,extra={})=>run(`bsPrefs=bsCleanPrefs(${JSON.stringify({source:'manual',chart,...extra})});bsS={id:'manual',transpose:0,bpm:null,meter:null,from:0,to:null,sel:0};bsBuild();0`);
test('Bass play-along plays correct, reachable notes for every root, slash bass and next target',()=>{
 const {run}=bsBoot();
 const count=run(`(()=>{let n=0;for(const meter of bsMeters)for(const groove of Object.keys(bsGrooves))for(const fillStyle of Object.keys(bsFillStyles))for(let pc=0;pc<12;pc++){
   const r=songNames[pc],next=songNames[(pc+5)%12],third=songNames[(pc+4)%12];
   bsPrefs=bsCleanPrefs({source:'manual',chart:'| '+r+' | '+next+'m7 | '+r+'/'+third+' | '+r+'dim7 '+next+'sus4 |',meter,groove,fill:true,fillStyle,fillBeats:4});bsS={id:'manual',transpose:0,bpm:null,meter:null,from:0,to:null,sel:0};
   const line=bsBuild();
   for(const e of line.events){if(e.s<0||e.s>3||e.f<0||e.f>20||tuning.bass[e.s]+e.f!==e.midi||e.midi%12!==e.pc)throw Error('position '+r+groove);if(e.len<=0)throw Error('length');n++;}
   for(const seg of line.segments){const c=bsSong.chords[seg.chord].c,own=line.events.slice(seg.first,seg.first+seg.count),nextChord=bsSong.chords[seg.next].c;
    if(own[0].pc!==c.bass||own[0].at!==seg.start)throw Error('downbeat '+c.label);
    if(seg.target.pc!==nextChord.bass||tuning.bass[seg.target.s]+seg.target.f!==seg.target.midi)throw Error('target '+c.label);
    for(const e of own){if(e.at<seg.start||e.at+e.len>seg.start+seg.ticks)throw Error('boundary '+c.label);if(!e.fill&&!c.pcs.includes(e.pc)&&e.pc!==c.bass)throw Error('groove tone '+c.label+' '+e.name);if(e.fill&&e.at<seg.start+12)throw Error('fill took beat 1');}}
  }return n;})()`);
 assert.ok(count>20000,count+' notes');
});
test('Bass grooves differ in rhythm and shuffle is long then short',()=>{
 const {run}=bsBoot();
 const rhythm=g=>{bsType(run,'| C |',{groove:g});return run('JSON.stringify(bsLine.events.map(e=>[e.at,e.len]))');};
 assert.equal(rhythm('root5'),'[[0,12],[12,12],[24,12],[36,12]]');
 assert.equal(rhythm('rock'),JSON.stringify([0,6,12,18,24,30,36,42].map(at=>[at,6])));
 assert.equal(rhythm('shuffle'),'[[0,8],[8,4],[12,8],[20,4],[24,8],[32,4],[36,8],[44,4]]');
 bsType(run,'| C |',{groove:'shuffle'});assert.equal(run("bsLine.events.map(e=>e.name).join()"),'C,C,E,E,G,G,C,C');
 bsType(run,'| C |',{groove:'root5'});assert.equal(run("bsLine.events.map(e=>e.name).join()"),'C,G,C,G');
 bsType(run,'| C F |',{groove:'shuffle'});assert.equal(run('JSON.stringify(bsLine.segments.map(s=>[s.start,s.ticks]))'),'[[0,24],[24,24]]');
 bsType(run,'| C |',{groove:'shuffle',meter:6});assert.equal(run('bsLine.groove'),'root5');assert.match(run('bsPage()'),/Shuffle is not offered/);
});
test('Bass fills are optional, land before a new chord and keep the groove in front',()=>{
 const {run}=bsBoot();
 bsType(run,'| C | F | F |');assert.equal(run('bsLine.events.some(e=>e.fill)'),false);
 bsType(run,'| C | F | F |',{fill:true,loop:false});
 assert.equal(run('bsLine.segments[0].fillFrom'),24);assert.equal(run('JSON.stringify(bsLine.events.slice(0,4).map(e=>[e.at,e.fill]))'),'[[0,false],[12,false],[24,true],[36,true]]');
 assert.equal(run('bsLine.segments[1].fillFrom'),null,'no fill into the same chord');assert.equal(run('bsLine.segments[2].fillFrom'),null,'no fill at the end');
 bsType(run,'| C | F |',{fill:true,fillBeats:4,meter:3});assert.equal(run('bsLine.segments[0].fillFrom'),12);
});
test('Bass timing keeps known lengths, marks estimates and keeps edits after transposing',()=>{
 const song={id:'w',title:'Test waltz',key:'C',bpm:96,beats:3,chart:'[Verse]\n| C | G/B |\n| Am F |\n[Chorus]\nDm G'};
 const {run,storage}=bsBoot({'fretlab-songbook-v1':JSON.stringify([song])});
 const state=()=>run('JSON.stringify(bsSong.chords.map(c=>[c.label,c.beats,c.known]))');
 run("bsOpen('song:w');bsBuild();0");
 assert.equal(state(),'[["C",3,true],["G/B",3,true],["Am",2,false],["F",1,false],["Dm",3,false],["G",3,false]]');
 assert.equal(run('bsSong.bpm'),96);assert.equal(run('bsSong.meter'),3);
 const before=storage.size;run('bsBuild();bsPage();0');assert.equal(storage.size,before,'reading never writes');
 run('bsSetBeats(4,1.5)');assert.equal(run('bsSong.chords[4].beats'),1.5);
 run('bsTranspose(2)');assert.equal(state(),'[["D",3,true],["A/C♯",3,true],["Bm",2,false],["G",1,false],["Em",1.5,true],["A",3,false]]');
 assert.equal(run('bsSong.key'),2);assert.equal(JSON.parse(storage.get('fretlab-song-transpose-v1-w')).t,2);assert.equal(storage.get('fretlab-songbook-v1'),JSON.stringify([song]));
 run('bsSet("bpm",70)');assert.equal(run('JSON.stringify([bsSong.bpm,bsSong.chords[4].beats])'),'[70,1.5]','tempo and lengths are kept together');
 run('bsS.bpm=null;bsBuild();0');assert.equal(run('bsSong.bpm'),70);
 run('bsResetBeats()');assert.equal(run('bsSong.chords[4].beats'),3);
 run("builder={...builderDefault,bpm:120,beats:2,items:[{degree:0},{chord:'G/B'}]};bsOpen('builder');bsBuild();0");
 assert.equal(state(),'[["C",2,true],["G/B",2,true]]');assert.equal(run('bsSong.bpm'),120);
});
test('Bass play-along storage survives hostile and damaged values without overwriting them',()=>{
 const seed={'fretlab-bass-song-prefs-v1':'{"source":"song:<img>","chart":"<img src=x onerror=alert(1)>","meter":99,"groove":"__proto__","fillBeats":"9","position":-1,"loop":"yes"}','fretlab-bass-song-v1-manual':'{"v":1,"beats":null'};
 const {run,storage}=bsBoot(seed);
 assert.equal(run('JSON.stringify([bsPrefs.meter,bsPrefs.groove,bsPrefs.fillBeats,bsPrefs.position,bsPrefs.loop])'),'[4,"root5",2,3,true]');
 let html=run('bsPage()');assert.doesNotMatch(html,/<img/);assert.match(html,/no longer in your songbook/);
 run("bsS.id='manual';bsBuild();0");html=run('bsPage()');assert.doesNotMatch(html,/<img/);
 for(const [k,v] of Object.entries(seed))assert.equal(storage.get(k),v);
 for(const source of ['constructor','__proto__',{},7])assert.equal(run(`bsCleanPrefs({source:${JSON.stringify(source)}}).source`),'song:city');
 run("uiLang='vi'");assert.match(run('bsPage()'),/Chưa có hợp âm nào/);
 run("bsPrefs.chart='| C | H7x |';bsBuild();0");assert.match(run('bsPage()'),/Hãy sửa các hợp âm này[^<]*H7x/);
});
test('Bass play-along schedules on the audio clock, loops a selection and cleans up',()=>{
 const {run,ctx}=bsBoot();
 const sounds=[],timers=new Set();let now=10,id=0,stopped=0;
 ctx.setTimeout=()=>{timers.add(++id);return id};ctx.clearTimeout=t=>timers.delete(t);
 ctx.audio=()=>({get currentTime(){return now}});ctx.bfSound=(m,d,when)=>sounds.push(['note',when]);ctx.clickSound=(accent,when)=>{sounds.push([accent?'accent':'click',when]);return ()=>stopped++};
 bsType(run,'| C | F | G | C |',{countIn:true,click:true,loop:true});run('bsS.from=1;bsS.to=2;bsSong.bpm=120;bsLine=bsPlan(bsSong,bsOptions());page="bassplay";bsStart()');
 assert.equal(timers.size,1);run('bsStart()');run('bsToggle();bsToggle()');assert.equal(timers.size,1,'never two timers');
 sounds.length=0;run('bsStop();bsStart()');
 while(now<10+20){now+=.025;timers.clear();run('bsPump()');}
 const notes=sounds.filter(s=>s[0]==='note').map(s=>s[1]),gaps=notes.slice(1).map((t,i)=>t-notes[i]);
 assert.ok(notes.length>25,'loops past one pass');assert.ok(gaps.every(g=>Math.abs(g-.5)<1e-9),'no drift or gap at the loop point');
 assert.ok(Math.abs(notes[0]-(10.08+4*.5))<1e-9,'starts after a one-bar count-in');
 assert.equal(run('bsLine.total'),96);
 run('bsPause()');assert.equal(run('bsState'),'paused');assert.equal(timers.size,0);assert.equal(run('bsAt%12'),0);assert.ok(stopped>0);
 run('bsStart(bsAt)');run("go('songs')");assert.equal(run('bsState'),'stopped');assert.equal(timers.size,0);
 run('page="bassplay";bsPrefs.loop=false;bsBuild();bsStart()');now+=60;timers.clear();run('bsPump()');assert.equal(run('bsState'),'stopped');
});
test('Songs and Progressions open the bass play-along with their settings',()=>{
 const {run,ctx}=bsBoot({'fretlab-songbook-v1':JSON.stringify([{id:'a',title:'One',key:'G',bpm:100,beats:4,chart:'| G | D |'}])});
 ctx.scrollY=0;run("page='songs';openSong('a');transposeSong(2);songBpm=70;0");
 assert.match(run('songDetailPage()'),/bsFromSong\(\)/);
 run('bsFromSong();bsBuild();0');assert.equal(run('page'),'bassplay');
 assert.equal(run('JSON.stringify([bsSong.id,bsSong.bpm,bsSong.chords.map(c=>c.label)])'),'["song:a",70,["A","E"]]');
 assert.match(run('builderPage()'),/bsFromBuilder\(\)/);run('bsFromBuilder();bsBuild();0');assert.equal(run('bsSong.id'),'builder');
});
const bsClock=(run,ctx)=>{const sounds=[],timers=new Set();let now=10,id=0;
 ctx.setTimeout=()=>{timers.add(++id);return id};ctx.clearTimeout=t=>timers.delete(t);
 ctx.audio=()=>({get currentTime(){return now}});ctx.bfSound=(midi,d,when)=>sounds.push({midi,when:when??now});ctx.clickSound=(accent,when)=>{sounds.push({accent,when});return ()=>{}};
 return {sounds,timers,advance(seconds){for(const end=now+seconds;now<end;){now+=.025;timers.clear();run('bsPump()');}},get now(){return now}};
};
test('Bass shared bars keep their full length in every meter or are refused',()=>{
 const {run}=bsBoot();
 for(const meter of [2,3,4,5,6,7,8])for(let count=1;count<=meter*2+2;count++){
  bsType(run,'| '+Array.from({length:count},(_,i)=>'CDEFGAB'[i%7]).join(' ')+' |',{meter,groove:'shuffle',fill:true});
  const label=count+' chords in '+meter;
  if(count>meter*2){assert.equal(run('bsSong.chords.length'),0,label);assert.match(run('bsSong.problem'),/half a beat/,label);continue;}
  const beats=JSON.parse(run('JSON.stringify(bsSong.chords.map(c=>c.beats))'));
  assert.equal(beats.reduce((a,b)=>a+b,0),meter,label);assert.ok(beats.every(b=>b>=.5&&b*2%1===0),label);
  assert.equal(run('bsLine.total'),meter*12,label);
 }
 run("uiLang='vi'");bsType(run,'| C D E F G A B C D |');assert.match(run('bsPage()'),/nửa phách/);
});
test('Bass selections that start between beats stay on the song beat grid',()=>{
 const {run,ctx}=bsBoot(),clock=bsClock(run,ctx);
 bsType(run,'| C D E F G | A | B |',{countIn:false,click:true,loop:true,groove:'root5'});
 run('bsS.from=4;bsS.to=5;bsSong.bpm=120;bsLine=bsPlan(bsSong,bsOptions());page="bassplay"');
 assert.equal(run('bsSong.chords[4].start'),42,'G starts on the "and" of beat 4');assert.equal(run('bsLine.total%12'),0,'whole beats per loop');
 run('bsStart()');const origin=10.08;clock.advance(12);
 const tick=s=>Math.round((s.when-origin)/(.5/12)),loop=run('bsLine.total');
 const clicks=clock.sounds.filter(s=>'accent' in s),notes=clock.sounds.filter(s=>'midi' in s);
 assert.ok(tick(clicks.at(-1))>loop*2,'several passes');
 assert.ok(clicks.every(c=>tick(c)%12===0),'a click on every beat');
 // The range begins at song tick 36, so the next bar line (48) is 12 ticks in, on every pass.
 assert.ok(clicks.every(c=>c.accent===(tick(c)%loop===12)),'accent on the bar line only');
 assert.equal(tick(notes[0]),6);assert.equal(tick(notes[1]),12,'the next chord lands on the accented beat');
 assert.match(run('bsBeats(bsLine.segments[0])'),/<span class="bs-count">4 &amp;<\/span>/);
 assert.match(run('bsBeats(bsLine.segments[1])'),/<span class="bs-count">1<\/span>/);
 // The count-in counts up to the same place in the bar: 4 1 2 3 before beat 4.
 run('bsStop();bsPrefs.countIn=true');clock.sounds.length=0;run('bsStart()');clock.advance(2);
 assert.equal(JSON.stringify(clock.sounds.slice(0,4).map(s=>s.accent)),'[false,true,false,false]');
 // Starting from a chord between beats does not replay the chord before it.
 run('bsStop();bsPrefs.countIn=false;bsS.from=0;bsS.to=null;bsBuild();bsSong.bpm=120');clock.sounds.length=0;const at=clock.now+.08;run('bsStart(42)');clock.advance(1);
 assert.equal(Math.round((clock.sounds.find(s=>'midi' in s).when-at)*1000),250);assert.equal(clock.sounds.find(s=>'midi' in s).midi%12,7);
 run('bsStop();bsPrefs.countIn=true;bsStart(42);bsPause()');assert.equal(run('bsAt'),42,'pausing in the count-in keeps the chosen chord');
});
test('Bass grooves and fills after a split bar follow the beat grid in every meter',()=>{
 const {run}=bsBoot();
 const bad=run(`(()=>{for(const meter of bsMeters)for(const groove of Object.keys(bsGrooves))for(let count=meter+1;count<=meter*2;count++){
   bsPrefs=bsCleanPrefs({source:'manual',chart:'| '+Array.from({length:count},()=>'C').join(' ')+' | F |',meter,groove,fill:true,fillBeats:4});bsS={id:'manual',transpose:0,bpm:null,meter:null,from:0,to:null,sel:0};const line=bsBuild();
   for(const seg of line.segments){const own=line.events.slice(seg.first,seg.first+seg.count),grid=bsSlots(line.groove).map(x=>x[0]);
    if(own[0].at!==seg.start)return 'downbeat';
    for(const [i,e] of own.entries()){if(i&&!grid.includes(e.at%12))return 'off grid '+[meter,groove,count,e.at];if(e.len<=0||e.at+e.len>seg.start+seg.ticks||(own[i+1]&&e.at+e.len>own[i+1].at))return 'length '+[meter,groove,count,e.at,e.len];}}
  }return ''})()`);
 assert.equal(bad,'');
});
test('Bass fretboard taps pause the play-along before sounding a note',()=>{
 const {run,ctx}=bsBoot(),clock=bsClock(run,ctx);
 bsType(run,'| C | F |',{countIn:false});run('page="bassplay";bsStart()');
 const neck=run('bsNeck(bsLine.segments[0])'),handlers=[...neck.matchAll(/onclick="([^"]+)"/g)].map(m=>m[1]);
 assert.ok(handlers.length>10);assert.ok(handlers.every(h=>h.startsWith('bsHear(')),'one handler for every fret');
 for(const handler of [handlers.find(h=>h.endsWith(',-1)')),handlers.find(h=>!h.endsWith(',-1)'))]){
  run('bsStart()');assert.equal(run('bsState'),'playing');clock.sounds.length=0;run(handler);
  assert.equal(run('bsState'),'paused',handler);assert.equal(clock.timers.size,0);assert.equal(clock.sounds.length,1,'only the tapped note');
  run('bsPump()');assert.equal(clock.sounds.length,1,'nothing scheduled behind the tap');
 }
});
test('a stale Play Along tab does not replace newer typed chords or choices',()=>{
 const {shared,a,b,stored}=twoTabs();
 const type=(t,text)=>t.run(`var real=document.querySelector;document.querySelector=s=>s==='#bs-chart'?{value:${JSON.stringify(text)}}:real(s);bsTyped();document.querySelector=real`);
 type(b,'| Dm | G |');
 const saved=shared.get('fretlab-bass-song-prefs-v1');assert.equal(stored('fretlab-bass-song-prefs-v1').chart,'| Dm | G |');
 a.run("bsSet('loop',false)");assert.equal(shared.get('fretlab-bass-song-prefs-v1'),saved);
 a.run("bsSet('loop',false)");
 assert.equal(stored('fretlab-bass-song-prefs-v1').loop,false);assert.equal(stored('fretlab-bass-song-prefs-v1').chart,'| Dm | G |');
 b.run("bsOpen('builder')");
 assert.equal(stored('fretlab-bass-song-prefs-v1').source,'builder');assert.equal(stored('fretlab-bass-song-prefs-v1').loop,false,'opening a source keeps the newer choices');
});

// --- Piano Accompaniment Studio ---
const paType=(run,chart,prefs={})=>{run(`paPrefs=paCleanPrefs(${JSON.stringify({source:'manual',chart,...prefs})});paS={id:'manual',transpose:0,bpm:null,meter:null,from:0,to:null,sel:0,side:'a',fresh:false};paState='stopped';paBuild();0`)};
// A controllable audio clock that records when every piano note and click is scheduled.
const paClock=(run,ctx)=>{const sounds=[],clicks=[],timers=new Set();let now=10,id=0;
 ctx.setTimeout=()=>{timers.add(++id);return id};ctx.clearTimeout=t=>timers.delete(t);
 ctx.audio=()=>({get currentTime(){return now}});ctx.pianoSound=(midi,dur,volume,when)=>sounds.push({midi,dur,when:when??now});ctx.clickSound=(accent,when)=>{clicks.push({accent,when});return ()=>{}};
 return {sounds,clicks,timers,advance(seconds){for(const end=now+seconds;now<end;){now+=.025;timers.clear();run('paPump()');}},get now(){return now}};
};
// Checks one chord's events against the playing rules; returns the first broken rule.
const paRules=`function paViolation(c,events,voicing,start,ticks){
 const lh=events.filter(e=>e.hand==='lh'),rh=events.filter(e=>e.hand==='rh'),lows=lh.flatMap(e=>e.midis),highs=rh.flatMap(e=>e.midis),all=[...lows,...highs];
 if(!lh.length||!rh.length)return 'a hand never plays';
 if(lh[0].at!==start||lh[0].midis.join()!==String(paBass(c)))return 'chord does not start on its bass';
 if(Math.min(...all)!==paBass(c)||paBass(c)%12!==c.bass)return 'bass is not the lowest note';
 if(all.some(m=>!c.pcs.includes(m%12)&&m%12!==c.bass))return 'foreign note';
 if(Math.min(...highs)<=Math.max(...lows))return 'hands cross';
 if(Math.min(...lows)<36||Math.max(...lows)>59||Math.min(...highs)<55||Math.max(...highs)>83)return 'range';
 for(const hand of [lows,highs])if(Math.max(...hand)-Math.min(...hand)>12)return 'stretch';
 if(voicing.length>5||!cpFingering(voicing,'rh'))return 'right hand cannot be fingered';
 const played=new Set(all.map(m=>m%12));
 if(c.labels.some((l,i)=>l!=='5'&&l!=='1'&&!played.has(c.pcs[i]))||!played.has(c.pc))return 'identity lost';
 for(const hand of [lh,rh])for(const [i,e] of hand.entries()){
  if(e.len<=0||e.at<start||e.at+e.len>start+ticks||e.at%6||e.len%6)return 'timing '+[e.at,e.len];
  if(i&&hand[i-1].at+hand[i-1].len>e.at)return 'overlap in one hand';
 }
 // Low notes that can ring together (also through the pedal) are never a semitone or tone apart.
 const low=[...new Set(all.filter(m=>m<52))].sort((a,b)=>a-b);
 if(low.some((m,i)=>i&&m-low[i-1]<3))return 'low cluster '+low;
 return '';
}`;
test('Accompaniment plays correct, reachable two-hand notes for every root, quality and slash bass',()=>{
 const {run}=boot();run(paRules);
 const result=run(`(()=>{let count=0;for(const root of songNames)for(const q of Object.keys(songQualities))for(const slash of ['',...songNames]){
  const c=parseSongChord(root+q+(slash?'/'+slash:''));
  for(const level of ['easy','full']){const [voicing]=paVoicings([{c}],level);
   for(const pattern of Object.keys(paPatterns)){const events=paChordEvents(c,voicing,pattern,level,4,0,48),bad=paViolation(c,events,voicing,0,48);if(bad)return c.label+' '+pattern+' '+level+': '+bad;count++;}
  }
 }return count})()`);
 assert.ok(Number.isInteger(result)&&result>30000,String(result));
});
test('Accompaniment keeps chord boundaries and rests in every meter, chord length and starting beat',()=>{
 const {run}=boot();run(paRules);
 assert.equal(run(`(()=>{const c=parseSongChord('Fm9/C');
  for(const level of ['easy','full'])for(const pattern of Object.keys(paPatterns))for(const meter of bsMeters)for(const beats of bsBeatChoices)for(let start=0;start<meter*12;start+=6){
   const [voicing]=paVoicings([{c}],level),events=paChordEvents(c,voicing,pattern,level,meter,start,beats*12),bad=paViolation(c,events,voicing,start,beats*12);
   if(bad)return [pattern,level,meter,beats,start,bad].join(' ');
  }return ''})()`),'');
});
test('Accompaniment patterns differ in rhythm and notes, and leave real rests',()=>{
 const {run}=boot();
 const shape=(pattern,level='easy')=>run(`(()=>{const c=parseSongChord('C'),[v]=paVoicings([{c}],'${level}'),e=paChordEvents(c,v,'${pattern}','${level}',4,0,48);return ['lh','rh'].map(h=>e.filter(x=>x.hand===h).map(x=>x.at+':'+x.len+':'+x.midis.length+':'+(x.midis[0]-paBass(c))).join(' ')).join(' | ')})()`);
 const names=Object.keys(run('paPatterns'));assert.equal(names.join(),'ballad,rootfifth,octave,arpeggio,broken,pop');
 const rhythm=p=>shape(p).split(' | ').map(h=>h.split(' ').map(x=>x.split(':')[0]).join()).join('/');
 assert.equal(new Set(names.map(rhythm)).size,6,names.map(rhythm).join(' ; '));
 assert.equal(rhythm('ballad'),'0/0,24');assert.equal(rhythm('rootfifth'),'0,24/12,36');assert.equal(rhythm('octave'),'0,18,24,42/0');
 assert.equal(rhythm('arpeggio'),'0,12,24/0');assert.equal(rhythm('broken'),'0/0,12,24,36');assert.equal(rhythm('pop'),'0,24/12,30,36');
 // Root–5th, octave and 1–5–8 left hands, in semitones above the bass.
 const lh=p=>shape(p).split(' | ')[0].split(' ').map(x=>+x.split(':')[3]).join();
 assert.equal(lh('rootfifth'),'0,7');assert.equal(lh('octave'),'0,12,0,12');assert.equal(lh('arpeggio'),'0,7,12');assert.equal(lh('ballad'),'0');
 // Pop leaves silence in the right hand; the ballad sustains without a gap.
 const sounding=p=>shape(p).split(' | ')[1].split(' ').reduce((n,x)=>n+ +x.split(':')[1],0);
 assert.ok(sounding('pop')<48/2);assert.equal(sounding('ballad'),48);
});
test('Accompaniment voice leading moves little and does not change with the practised section',()=>{
 const {run}=boot();
 for(let key=0;key<12;key++){
  const chart='| '+[[2,'m7'],[7,'7'],[0,'maj7'],[9,'m']].map(([pc,q])=>run(`songNames[${(pc+key)%12}]`)+q).join(' | ')+' |';
  paType(run,chart);
  const costs=run('paLine.segments.slice(1).map((s,i)=>cpCompare(paLine.segments[i].voicing,s.voicing).cost)');
  assert.ok(costs.every(c=>c<=9),'key '+key+': '+costs);
 }
 paType(run,'| C | G | Am | F |');const all=run('JSON.stringify(paLine.segments.map(s=>s.voicing))');
 run('paS.from=2;paBuild();0');assert.equal(run('JSON.stringify(paLine.segments.map(s=>s.voicing))'),JSON.stringify(JSON.parse(all).slice(2)));
});
test('Accompaniment schedules both hands on the audio clock, isolates hands and cleans up',()=>{
 const {run,ctx}=boot(),clock=paClock(run,ctx);
 paType(run,'| C | F |',{countIn:true,click:true,loop:true,pattern:'rootfifth'});run('paSong.bpm=120;paLine=paPlan(paSong,{pattern:"rootfifth",loop:true});page="accompany";paStart()');
 assert.equal(clock.timers.size,1);run('paStart()');run('paToggle();paToggle()');assert.equal(clock.timers.size,1,'never two timers');
 run('paStop()');clock.sounds.length=0;clock.clicks.length=0;const origin=clock.now+.08+4*.5;run('paStart()');clock.advance(12);
 const beat=s=>(s.when-origin)/.5,onGrid=s=>Math.abs(beat(s)*2-Math.round(beat(s)*2))<1e-6;
 assert.ok(clock.sounds.every(onGrid),'no drift over several loops');assert.ok(beat(clock.sounds.at(-1))>16,'looped');
 // Left hand on beats 1 and 3, right hand on 2 and 4, each with the other hand in the same audio timeline.
 const first=clock.sounds.filter(s=>beat(s)<3.999).map(s=>[Math.round(beat(s)),s.midi<55?'L':'R'].join(''));
 assert.equal([...new Set(first)].join(),'0L,1R,2L,3R');
 assert.equal(clock.clicks.slice(0,4).map(c=>c.accent).join(),'true,false,false,false','count-in bar');
 for(const [hand,test] of [['lh',m=>m<55],['rh',m=>m>=55]]){
  run('paStop()');clock.sounds.length=0;run(`paPrefs.hand='${hand}';paStart()`);clock.advance(6);
  assert.ok(clock.sounds.length&&clock.sounds.every(s=>test(s.midi)),hand+' only');
 }
 run("paStop();paPrefs.hand='both';paStart()");clock.advance(3);run('paPause()');assert.equal(run('paState'),'paused');assert.equal(clock.timers.size,0);assert.equal(run('paAt%12'),0);
 const at=run('paAt'),resume=clock.now;clock.sounds.length=0;run('paStart(paAt,false)');assert.equal(run('paAt'),at);clock.advance(.5);
 assert.ok(Math.abs(clock.sounds[0].when-resume-.08)<1e-6,'resumes without a count-in');
 run("go('songs')");assert.equal(run('paState'),'stopped');assert.equal(clock.timers.size,0);
 run('page="accompany";paPrefs.loop=false;paBuild();paStart()');clock.advance(30);assert.equal(run('paState'),'stopped');assert.equal(clock.timers.size,0);
});
test('Accompaniment stops scheduling when the chords, their timing or the source change',()=>{
 const {run,ctx}=boot(),clock=paClock(run,ctx);
 paType(run,'| C | F |',{countIn:false});run('page="accompany";paRender=()=>{}');
 for(const change of ["paTranspose(1)","paSetBeats(0,2)","paResetBeats()","paSet('bpm',90)","paSet('meter',3)"]){
  run('paStart()');run(change);assert.notEqual(run('paState'),'playing',change);assert.equal(clock.timers.size,0,change);
 }
 for(const change of ["paSource('song:city')","paSection('from',2)"]){run('paStart()');run(change);assert.equal(run('paState'),'stopped',change);assert.equal(clock.timers.size,0,change);}
 // How it is played carries on from the same beat.
 for(const change of ["paSet('pattern','pop')","paSet('hand','lh')","paSet('level','full')","paSet('loop',false)"]){
  run('paStart()');run(change);assert.equal(run('paState'),'playing',change);assert.equal(clock.timers.size,1,change);run('paStop()');
 }
 run('paStart()');run('paHear([60])');assert.equal(run('paState'),'paused');assert.equal(clock.timers.size,0);
});
test('Accompaniment compares two styles with the same chords, key, tempo and section',()=>{
 const {run,ctx}=boot(),clock=paClock(run,ctx);
 paType(run,'| Am | F | C | G |',{countIn:false,pattern:'ballad',other:'pop'});run('page="accompany";paRender=()=>{};paS.from=1;paS.to=2;paS.sel=1;paBuild();paSong.bpm=100;paS.bpm=100');
 const state="JSON.stringify([paSong.bpm,paSong.key,paSong.chords.map(c=>c.label),paLine.from,paLine.to,paLine.total,paLine.segments.map(s=>s.voicing)])";
 run("paSide('a')");const a=run(state);assert.equal(run('paLine.pattern'),'ballad');assert.equal(run('paState'),'playing');
 run("paSide('b')");assert.equal(run('paLine.pattern'),'pop');assert.equal(run(state),a);assert.equal(clock.timers.size,1);
 assert.equal(run('paPrefs.pattern'),'ballad','style A is kept');
 run("paSet('pattern','broken')");assert.equal(run('paS.side+paLine.pattern'),'abroken');
});
test('Accompaniment keeps transposition, slash chords, tempo and chord lengths from Songs and Progressions',()=>{
 const book=JSON.stringify([{id:'a',title:'One',key:'G',bpm:100,beats:4,chart:'| G D/F# | Em |\n[C]words'}]);
 const {run,ctx,storage}=boot({'fretlab-songbook-v1':book});
 ctx.scrollY=0;run("page='songs';openSong('a');transposeSong(2);songBpm=70;songActive=1;0");
 assert.match(run('songDetailPage()'),/paFromSong\(\)/);
 run('paFromSong();paBuild();0');assert.equal(run('page+workspace'),'accompanypiano');
 const view="JSON.stringify([paSong.id,paSong.bpm,paSong.key,paSong.chords.map(c=>c.label+':'+c.beats+(c.known?'':'?')),paS.sel])";
 assert.equal(run(view),'["song:a",70,9,["A:2?","E/A♭:2?","F♯m:4","D:4?"],1]');
 assert.equal(run('paLine.events.find(e=>e.chord===1&&e.hand==="lh").midis[0]%12'),8,'slash bass is played');
 // A corrected length is kept for this song, is used by bass Play Along too, and leaves the songbook alone.
 run('paRender=()=>{};paSetBeats(0,3);paSetBeats(1,1)');
 assert.equal(run('JSON.stringify(paSong.chords.slice(0,2).map(c=>[c.beats,c.known]))'),'[[3,true],[1,true]]');
 run("bsS={id:'song:a',transpose:2,bpm:null,meter:null,from:0,to:null,sel:0}");assert.equal(run('bsData().chords[0].beats'),3);
 assert.equal(storage.get('fretlab-songbook-v1'),book);assert.ok(storage.has('fretlab-bass-song-v1-song:a'));
 run('paResetBeats()');assert.equal(run('paSong.chords[0].beats'),2);
 // A key changed on the Songs page is used the next time the page is opened from the navigation.
 run("go('songs');openSong('a');transposeSong(-2);go('accompany');paPage();0");assert.equal(run('paSong.chords[0].label'),'G');
 assert.match(run('builderPage()'),/paFromBuilder\(\)/);run('builder.bpm=96;builder.beats=2;paFromBuilder();paBuild();0');
 assert.equal(run("JSON.stringify([paSong.id,paSong.bpm,paSong.chords.every(c=>c.beats===2&&c.known)])"),'["builder",96,true]');
});
test('Accompaniment typed chords keep their own timing record and reject unreadable input',()=>{
 const {run,storage}=boot();
 paType(run,'| C | F |');run('paRender=()=>{};paSetBeats(0,2)');
 assert.ok(storage.has('fretlab-bass-song-v1-accompany-manual'));assert.ok(!storage.has('fretlab-bass-song-v1-manual'),'bass typed chords are untouched');
 paType(run,'| C15 | F |');assert.match(run('paPage()'),/Fix these chords first[^<]*C15/);
 paType(run,'| C9 | Cdim7 |');assert.match(run('paPage()'),/Left out of this shape: <\/?[^>]*>?G \(5\)|Left out of this shape: G \(5\)/);
});
test('Accompaniment storage survives hostile values and leaves other saved data alone',()=>{
 const seed={'fretlab-accompany-v1':'{"source":"song:<img>","chart":"<img src=x onerror=alert(1)>","meter":99,"pattern":"__proto__","other":"constructor","hand":"feet","level":9,"loop":"yes"}','fretlab-data-v1':'{"goal":30}','fretlab-bass-song-prefs-v1':'{"meter":3}'};
 const {run,storage}=boot(seed);
 assert.equal(run('JSON.stringify([paPrefs.meter,paPrefs.pattern,paPrefs.other,paPrefs.hand,paPrefs.level,paPrefs.loop])'),'[4,"ballad","pop","both","easy",true]');
 let html=run('page="accompany",paPage()');assert.doesNotMatch(html,/<img/);assert.match(html,/no longer in your songbook/);
 run("paS.id='manual';paBuild();0");assert.doesNotMatch(run('paPage()'),/<img/);
 for(const [k,v] of Object.entries(seed))assert.equal(storage.get(k),v);
 for(const raw of ['{bad','null','[]','7'])assert.equal(boot({'fretlab-accompany-v1':raw}).run('JSON.stringify(paPrefs)===JSON.stringify(paDefaults)'),true,raw);
});
test('Accompaniment page shows both keyboards, the beat grid and both languages',()=>{
 const {run}=boot();paType(run,'| C | G/B |',{pattern:'pop',pedal:true});run('page="accompany"');
 let html=run('paPage()');
 for(const part of ['pa-board-rh','pa-board-lh','pa-hit pa-rh','pa-hit pa-lh','pa-rest','No pedal suggested here','paExplore()','Compare two styles'])assert.ok(html.includes(part),part);
 assert.match(html,/data-fold="pa-why"><summary>/,'theory starts closed');
 run("paPrefs.pattern='ballad';paBuild();0");html=run('paPage()');for(const part of ['pa-hold','▼','▲','Sustain pedal'])assert.ok(html.includes(part),part);
 run("uiLang='vi'");html=run('paPage()');for(const part of ['Đệm đàn','Tay phải','Tay trái','Lưới phách','So sánh hai kiểu đệm','Vì sao là các nốt này?'])assert.ok(html.includes(part),part);
 for(const text of ['Accompaniment','Accompany on piano','Back a singer: what each hand plays, and when.'])assert.notEqual(run(`viTranslate(${JSON.stringify(text)})`),text);
 run('paExplore()');assert.equal(run("page+':'+cpRoot+':'+cpQuality"),'companion:0:');
});
test('Accompaniment never compares a style with itself, and opens the editor for typed chords',()=>{
 const {run}=boot({'fretlab-accompany-v1':'{"pattern":"pop","other":"pop"}'});
 assert.equal(run('paPrefs.other'),'ballad');
 run("paRender=()=>{};paBuild=()=>{};paApply=change=>change();paSet('pattern','ballad')");
 assert.equal(run("paPrefs.pattern+':'+paPrefs.other"),'ballad:pop','choosing style B as style A swaps them');
 run("paSet('other','ballad')");assert.equal(run('paPrefs.other'),'pop');
 assert.doesNotMatch(run("paPatternOptions(paPrefs.other,paPrefs.pattern)"),/value="ballad"/);
 run("paSource('manual')");assert.equal(run("foldState['pa-typed']"),true);
});
test('Accompaniment resume, style changes and A/B switching restore only the notes still held',()=>{
 const {run,ctx}=boot(),clock=paClock(run,ctx),spt=.5/12;
 const setup=prefs=>{run('paStop()');paType(run,'| C | F |',{countIn:false,click:false,loop:true,...prefs});run('paS.bpm=120;paBuild();page="accompany"');};
 // Starts from the top and stops inside the given beat of the first bar.
 const playTo=beat=>{run('paStart(0,false)');clock.advance(.08+(beat-1)*.5+.2);};
 // Every note that starts where playback picks up, as midi:remaining-ticks.
 const resume=(action,lead=0)=>{clock.sounds.length=0;const when=clock.now+.08+lead;run(action);
  assert.ok(clock.sounds.every(s=>s.when>when-1e-6),'nothing restarts earlier in the bar');
  return clock.sounds.filter(s=>Math.abs(s.when-when)<1e-6).map(s=>s.midi+':'+Math.round(s.dur/spt/.95)).sort().join();};
 setup({pattern:'ballad'});playTo(2);run('paPause()');assert.equal(run('paAt'),12);
 assert.equal(resume('paToggle()'),'36:36,60:12,64:12,67:12','bass and chord sustain for what is left of them');
 clock.advance(1);assert.equal(clock.sounds.filter(s=>s.midi===36).length,1,'the held bass is not struck twice');
 setup({pattern:'ballad'});playTo(3);run('paPause()');
 assert.equal(resume('paToggle()'),'36:24,60:24,64:24,67:24','the chord that ended on beat 3 is not replayed beside the new one');
 setup({pattern:'ballad',hand:'rh'});playTo(2);run('paPause()');assert.equal(resume('paToggle()'),'60:12,64:12,67:12','hand isolation still applies');
 setup({pattern:'ballad',countIn:true});run('paStart(0,false)');clock.advance(.78);run('paPause()');
 assert.equal(resume('paToggle()',4*.5),'36:36,60:12,64:12,67:12','held notes wait for the count-in');
 setup({pattern:'arpeggio'});playTo(2);
 assert.equal(resume("paSet('pattern','ballad')"),'36:36,60:12,64:12,67:12','mid-playback pattern change');
 assert.equal(run('paState'),'playing');
 setup({pattern:'rootfifth',other:'ballad'});playTo(2);
 assert.equal(resume("paSide('b')"),'36:36,60:12,64:12,67:12','A/B switch');
 run('paStop()');
});
test('Accompaniment and Play Along pick up a tempo changed on the other page',()=>{
 const {run}=boot();
 const piano=()=>run('paLeave();paPage();paSong.bpm'),bass=()=>run('bsStop();bsPage();bsSong.bpm');
 run("paOpen('song:city');bsOpen('song:city')");
 assert.equal(piano(),104);run("paSet('bpm',90)");assert.equal(bass(),90);
 run("bsSet('bpm',110)");assert.equal(piano(),110,'bass to piano');
 run("paSet('bpm',95)");assert.equal(bass(),95,'piano to bass');
 // A tempo handed over from the song page stays until a newer one is set.
 run("paOpen('song:city',{bpm:70})");assert.equal(piano(),70);assert.equal(piano(),70);
 bass();run("bsSet('bpm',112)");assert.equal(piano(),112);
 // Typed chords are kept apart, so neither page's tempo leaks into the other's.
 run("paOpen('manual');bsOpen('manual')");piano();run("paSet('bpm',60)");bass();run("bsSet('bpm',130)");
 assert.equal(piano(),60);assert.equal(bass(),130);
});
test('Accompaniment easiest setting keeps two different styles to compare',()=>{
 const {run}=boot();
 for(const [pattern,other,expected] of [['pop','ballad','ballad:pop'],['octave','ballad','ballad:octave'],['octave','pop','ballad:pop'],['ballad','pop','ballad:pop']]){
  paType(run,'| C |',{pattern,other,level:'full'});run('page="accompany";paEasier()');
  assert.equal(run("paPrefs.pattern+':'+paPrefs.other+':'+paPrefs.level"),expected+':easy',pattern+'/'+other);
 }
});
test('Play Along and Accompaniment pick up a transposition changed on the other page',()=>{
 const {run}=boot(),keys=name=>run(`${name}S.transpose+':'+${name}Song.chords[0].label`);
 run("go('accompany');go('bassplay')");assert.equal(keys('bs'),'0:C');
 run("go('accompany');paTranspose(2);go('bassplay')");assert.equal(keys('bs'),'2:D','piano to bass');
 run("bsTranspose(-1);go('accompany')");assert.equal(keys('pa'),'1:C♯','bass to piano');
 run("paTranspose(-1);go('bassplay')");assert.equal(keys('bs'),'0:C','back to the original key');
 // Redrawing the page without leaving it (as a language change does) keeps the key in use.
 run("bsTranspose(3);bsStop();render()");assert.equal(keys('bs'),'3:E♭');
});
const ciBoot=()=>{const b=boot();b.run("render=()=>{};cpRender=()=>{};gsRender=()=>{}");b.ctx.scrollY=0;return b;};
test('Chord Intelligence covers every supported quality in all 12 roots with matching formulas and examples',()=>{
 const {run}=ciBoot();
 const count=run(`(()=>{let n=0;const offsets={'1':0,'2':2,'♭3':3,'3':4,'4':5,'♭5':6,'5':7,'♯5':8,'6':9,'𝄫7':9,'♭7':10,'7':11,'♭9':1,'9':2,'♯9':3,'11':5,'13':9};
  for(const q of Object.keys(cpQualities)){const family=ciFamily(q);if(!ciQualities[q]||!ciNext[family]||!ciBefore[family]||!ciExamples[family])throw Error('missing data '+q);
   for(let pc=0;pc<12;pc++){const c=cpChord(pc,q);
    c.labels.forEach((l,i)=>{if(c.pcs[i]!==(pc+offsets[l])%12)throw Error(c.label+' formula '+l);if(songPC(ciName(c,c.pcs[i]).replace(/𝄫/g,'bb'))!==c.pcs[i])throw Error(c.label+' spelling '+l);});
    for(const i of [0,1]){const chords=ciExample(c,i);for(const x of chords)if(!parseSongChord(x.raw))throw Error('builder cannot read '+x.raw);
     if(!chords.some(x=>x.pc===pc&&x.q===q))throw Error('example misses '+c.label);}
    for(const s of ciScalesFor(c))if(!c.pcs.every((p,j)=>s.pcs.includes(p)||c.labels[j]==='5'))throw Error(c.label+' scale '+s.name[0]);
    for(const minor of [false,true])for(const key of [0,pc]){ciKey=key;ciMinor=minor;const x=ciContext(c);if(!x.roles.length||x.roles.some(r=>!r||/undefined/.test(r))||!x.roman)throw Error(c.label+' context');}
    cpRoot=pc;cpQuality=q;for(const lang of ['en','vi']){uiLang=lang;const html=ciPanel('piano');if(/undefined|NaN/.test(html))throw Error(c.label+' renders '+html.match(/.{40}(undefined|NaN).{40}/)?.[0]);}
    n++;}}
  return n})()`);
 assert.equal(count,run('Object.keys(cpQualities).length*12'));
});
test('Chord comparisons name shared, added, removed and changed notes with correct spelling',()=>{
 const {run}=ciBoot();
 const diff=(a,b)=>run(`(()=>{const a=cpChord(${a}),b=cpChord(${b}),d=ciDiff(a,b);return JSON.stringify([ciNames(a,d.shared),ciNames(b,d.added),ciNames(a,d.removed),d.changed.map(([x,y])=>ciName(a,x)+'>'+ciName(b,y)).join()])})()`);
 assert.equal(diff("0,''","0,'add9'"),'["C E G","D","",""]');
 assert.equal(diff("0,'7'","0,'maj7'"),'["C E G","","","B♭>B"]');
 assert.equal(diff("0,'sus2'","0,'sus4'"),'["C G","","","D>F"]');
 assert.equal(diff("0,'m7'","0,'m9'"),'["C E♭ G B♭","D","",""]');
 assert.equal(diff("0,'maj7'","0,'maj9'"),'["C E G B","D","",""]');
 assert.equal(diff("3,''","3,'m'"),'["E♭ B♭","","","G>G♭"]');
 assert.equal(diff("6,'7'","6,'maj7'"),'["F♯ A♯ C♯","","","E>E♯"]');
 assert.equal(diff("0,''","9,'m'"),'["C E","A","G",""]');
 assert.match(run("ciDiffText(cpChord(0,''),cpChord(0,'m')).join(' ')"),/E \(3\) → E♭ \(♭3\): moves down a half step\..*major to minor/);
 // Presets keep the chosen root and follow it when the root changes.
 run('cpRoot=5;ciPreset("piano",1)');assert.equal(run('cpChord(cpRoot,cpQuality).label+" "+ciOtherChord(cpChord(cpRoot,cpQuality)).label'),'F7 Fmaj7');
 run('cpRoot=10');assert.equal(run('ciOtherChord(ciSelected("piano")).label'),'B♭maj7');
});
test('Chord key context separates diatonic, borrowed and secondary chords',()=>{
 const {run}=ciBoot();
 const context=(pc,q,key,minor)=>run(`ciKey=${key};ciMinor=${minor};(x=>[x.inKey,x.roman,x.roles.join('; ')])(ciContext(cpChord(${pc},'${q}'))).join('|')`);
 assert.match(context(7,'7',0,false),/^true\|V7\|dominant/);
 assert.match(context(2,'m7',0,false),/^true\|ii7\|pre-dominant/);
 assert.match(context(2,'7',0,false),/^false\|II7\|secondary dominant: a temporary V leading to G/);
 assert.match(context(5,'m',0,false),/^false\|iv\|borrowed from the parallel minor/);
 assert.match(context(4,'7',9,true),/^false\|V7\|from harmonic minor/);
 assert.match(context(1,'7',0,false),/tritone substitute/);
 assert.match(context(7,'7b9',0,false),/leading home/);
 assert.match(context(11,'m7b5',0,false),/^true\|viiø7\|/);
});
test('Chord Intelligence rejects bad input, stays escaped, stores nothing and hands progressions to the Builder',()=>{
 const {run,ctx,storage}=ciBoot();
 const before=JSON.stringify([...storage]);
 run(`for(const v of ['13x','<img>',-1,null,1.5]){ciSetKey('piano',v);ciSetOtherRoot('piano',v);ciSetOtherQuality('piano',v);ciLoad('piano',v,'m');ciLoad('guitar',0,v)}ciSetOtherQuality('piano','__proto__');ciPreset('piano',99);ciSend('piano',7)`);
 assert.equal(run('JSON.stringify([ciKey,ciOther.offset,ciOther.q,cpRoot,cpQuality])'),'[0,0,"add9",0,""]');
 assert.doesNotMatch(run("ciPanel('piano')+ciPanel('guitar')"),/<img|onclick="[^"]*&/);
 assert.equal(JSON.stringify([...storage]),before,'viewing and bad input write nothing');
 ctx.confirm=()=>false;run("cpRoot=0;cpQuality='13';ciKey=2;ciSend('piano',0)");assert.equal(run('builder.items[0].degree'),0,'declined, nothing replaced');
 ctx.confirm=()=>true;run("ciSend('piano',0)");
 assert.equal(run('page'),'builder');assert.equal(run('JSON.stringify([builder.key,builder.mode,builder.items.map(x=>x.chord)])'),'[5,"major",["Gm7","C13","Fmaj7"]]');
 assert.equal(run('builder.items.map(x=>builderEntry(x).quality.label).join()'),'Gm7,C13,Fmaj7');
 assert.doesNotMatch(run("page='companion';cpQuality='13';ciPanel('piano')"),/does not read|examples use/,'extended chords are no longer simplified');
 assert.equal(run('Object.keys(JSON.parse(localStorage.getItem("fretlab-builder-v1"))).sort().join()'),'beats,bpm,instrument,items,key,loop,metronome,mode,title,voicing');
});
test('Chord Intelligence sits in both chord tools, opens the other one and stops sound on changes',()=>{
 const {run}=ciBoot();
 assert.match(run('cpPage()'),/class="ci-content"/);assert.match(run('gcChordView()'),/class="ci-content"/);
 assert.equal(run('navs.length'),run('new Set(navs.map(n=>n[0])).size'));
 run('globalThis.log=[];pianoStop=()=>log.push("piano");gsStop=()=>log.push("guitar");cpPlay=n=>log.push(n.join("."));audio=()=>({});gsStrum=v=>log.push(v.positions.join("."))');
 run("cpRoot=0;cpQuality='';cpInv=1;cpType='close';page='companion';ciHear('piano','b')");assert.equal(run('log.join()'),'piano,48.52.55.62');
 run("log.length=0;ciSetKey('piano',7);ciLoad('piano',9,'m')");assert.equal(run('log.join()'),'piano,piano');
 run("cpRoot=0;cpQuality='';cpInv=1;ciOpen('piano')");assert.equal(run('page'),'gchords');assert.equal(run('gsChord(gcRoot,gcQuality).label+"/"+gsSpell(gsChord(gcRoot,gcQuality),gcCurrent().v.bass)'),'C/E');
 run('log.length=0;ciHear("guitar","a")');assert.match(run('log.join()'),/^guitar,-?\d/);
 run("ciOpen('guitar')");assert.equal(run('page'),'companion');assert.equal(run('cpCurrentVoicing().voicing.notes[0]%12'),4);
 run("ciKey=9;ciMinor=true;ciCircle('piano')");assert.equal(run('page'),'theory');assert.equal(run('thMinor[thIndex]+thIsMinor+thTab'),'Atruecircle');
});
test('Chord Intelligence lists the usual scale first and says when a scale drops the 5th',()=>{
 const {run}=ciBoot();
 for(const [q,name] of [['','Major (Ionian)'],['m7','Dorian'],['7','Mixolydian'],['maj7','Major (Ionian)'],['m7b5','Locrian']])assert.equal(run(`ciScalesFor(cpChord(0,'${q}'))[0].name[0]`),name);
 assert.match(run("ciAdvanced('piano',cpChord(0,'7'))"),/C Whole tone \(outside key; no G, the chord’s 5th/);
});
test('Chord scale suggestions follow the selected key and label what falls outside it or is missing',()=>{
 const {run}=ciBoot();
 const first=(q,key,minor)=>run(`ciKey=${key};ciMinor=${minor};(s=>s.name[0]+'|'+s.inKey)(ciScalesFor(cpChord(0,'${q}'))[0])`);
 assert.equal(first('maj7',7,false),'Lydian|true');assert.equal(first('maj7',0,false),'Major (Ionian)|true');
 assert.equal(first('7',5,false),'Mixolydian|true');assert.equal(first('m7',8,false),'Phrygian|true');assert.equal(first('m7',10,false),'Dorian|true');
 run('ciKey=7;ciMinor=false');const when=run("ciWhen('piano',cpChord(0,'maj7'))");
 assert.ok(when.indexOf('C Lydian (in key)')<when.indexOf('C Major (Ionian) (outside key)'));
 run('ciKey=0');assert.match(run("ciWhen('piano',cpChord(0,'7'))"),/outside key; no G, the chord’s 5th|C Mixolydian \(outside key\)/);
 run("uiLang='vi';ciKey=7");assert.match(run("ciWhen('piano',cpChord(0,'maj7'))"),/C Lydian \(trong tông\)/);
});
test('Chord examples carry their own key, name departures and send that key to the Builder',()=>{
 const {run,ctx}=ciBoot();ctx.confirm=()=>true;
 run("cpRoot=9;cpQuality='m7';ciKey=0;ciMinor=false;ciSend('piano',0)");
 assert.equal(run('JSON.stringify([builder.key,builder.mode,builder.items.map(x=>x.chord)])'),'[7,"major",["Am7","D7","Gmaj7"]]');
 assert.match(run("ciTogether('piano',cpChord(9,'m7'))"),/Key: G major, not the selected C major/);
 assert.match(run("ciTogether('piano',cpChord(0,'7'))"),/Outside this key: C7 \(B♭\), F7 \(E♭\)/);
 const bad=run(`(()=>{for(const q of Object.keys(cpQualities))for(let pc=0;pc<12;pc++)for(const i of [0,1]){const c=cpChord(pc,q),x=ciExampleKey(c,i),chords=ciExample(c,i),pcs=thNotes((x.minor?thMinor:thCircle).find(n=>songPC(n)===x.pc),theoryModes[x.minor?5:0]).map(songPC);
   if(!chords.some(y=>y.pc===x.pc))return 'no home chord '+c.label+' '+i;
   for(const y of chords)if(!y.pcs.every(p=>pcs.includes(p))&&!x.outside.some(o=>o.startsWith(y.label+' (')))return 'unflagged '+c.label+' '+y.label}return ''})()`);
 assert.equal(bad,'');
});
test('Chord transition reasons fit the chord quality and count shared notes',()=>{
 const {run}=ciBoot();
 const text=(q,pc=0)=>run(`ciTogether('piano',cpChord(${pc},'${q}'))`);
 assert.match(text('11'),/With no 3rd the pull is softer/);assert.doesNotMatch(text('11'),/the 3rd rises/);assert.match(text('7'),/the 3rd rises a half step/);
 for(const q of ['sus2','sus4']){assert.doesNotMatch(text(q),/without ever stating|keeping the open sound/);assert.match(text(q),/clearly major/);}
 assert.match(text('6'),/Shared notes \(3\): C E A/);assert.match(text(''),/Shared notes \(2\): C E/);
 assert.doesNotMatch(run('JSON.stringify(Object.values(ciNext).flat().map(x=>[x[2],x[3]]))'),/two |three |hai nốt|ba nốt/);
 // Every claim about a 3rd is only made for chords that have one.
 const bad=run(`(()=>{for(const q of Object.keys(cpQualities)){const c=cpChord(0,q);for(const [s,nq,en,vi] of ciNext[ciFamily(q)]){const why=typeof en==='function'?en(c):[en,vi];if(/the 3rd rises/.test(why[0])&&!c.labels.includes('3'))return q}}return ''})()`);
 assert.equal(bad,'');
 run("uiLang='vi'");assert.match(text('11'),/Không có quãng 3/);assert.match(text('6'),/Nốt chung \(3\)/);
});
test('a stale piano accompaniment tab does not replace newer typed chords or choices',()=>{
 const {shared,a,b,stored}=twoTabs(),key='fretlab-accompany-v1';
 b.run(`var real=document.querySelector;document.querySelector=s=>s==='#pa-chart'?{value:'| Dm | G |'}:real(s);paTyped();document.querySelector=real`);
 const saved=shared.get(key);assert.equal(stored(key).chart,'| Dm | G |');
 a.run("paSet('loop',false)");assert.equal(shared.get(key),saved);
 a.run("paSet('loop',false)");
 assert.equal(stored(key).loop,false);assert.equal(stored(key).chart,'| Dm | G |');
});

// ---------- Smart Progression Builder ----------
const pbBoot=(seed={})=>{const b=boot(seed);b.run('render=()=>{};toast=()=>{}');b.ctx.window.confirm=()=>true;return b;};
// Start of every chord in beats, plus the total, as the Builder times them.
const pbTimes='(()=>{let at=0;const out=builder.items.map(x=>{const start=at;at+=builderLength(x);return [builderEntry(x).quality.label,start]});return JSON.stringify([out,at])})()';
test('Every Piano Companion quality and slash chord is read, in all 12 roots, without substitution',()=>{
 const {run}=pbBoot();
 const count=run(`(()=>{let n=0;for(const q of Object.keys(cpQualities))for(let pc=0;pc<12;pc++){
   const want=cpChord(pc,q),c=parseSongChord(want.label);if(!c||c.q!==q||c.pc!==pc||c.pcs.join()!==want.pcs.join())throw Error('read '+want.label);
   for(let bass=0;bass<12;bass++){const slash=parseSongChord(bhRaw(want)+'/'+songNames[bass]);if(!slash||slash.q!==q||slash.bass!==bass)throw Error('slash '+want.label+'/'+songNames[bass]);if(!parseSongChord(transposeSongChord(slash.raw,1)))throw Error('transpose '+slash.label);}
   builder.items=[{chord:bhRaw(want)}];const e=builderEntry(builder.items[0]).quality;if(e.q!==q||e.pc!==pc)throw Error('builder '+want.label);
   if(formatChord(want.label)!==bhRaw(want))throw Error('format '+want.label);n++;}
  return n})()`);
 assert.equal(count,run('Object.keys(cpQualities).length*12'));
 assert.equal(run("JSON.stringify([parseSongChord('CM13').q,parseSongChord('C6/9/E').label,parseSongChord('C7(b9)').q,parseSongChord('CM11'),parseSongChord('C15')])"),'["maj13","C6/9/E","7b9",null,null]');
 assert.equal(run('builderGroups.flatMap(g=>g[1]).sort().join()'),run('Object.keys(cpQualities).sort().join()'),'the picker offers every quality exactly once');
});
test('Builder suggestions follow the key, mode and previous chord',()=>{
 const {run}=pbBoot();
 run(`for(let key=0;key<12;key++)for(const mode of Object.keys(builderModes))for(const voicing of ['tri','seven']){
  builder.key=key;builder.mode=mode;builder.voicing=voicing;const k=bhKey();
  for(const prev of [null,...[0,1,2,3,4,5,6].map(d=>builderChordAt(d).quality)]){const s=bhSuggest(prev,k),where=key+mode+voicing;
   if(s.safe.length<6||s.safe.some(x=>!bhDiatonic(parseSongChord(x.raw),k)))throw Error(where+' safe');
   if(s.colour.some(x=>!bhDiatonic(parseSongChord(x.raw),k)))throw Error(where+' colour');
   if(!s.bold.length||s.bold.some(x=>!parseSongChord(x.raw)||bhDiatonic(parseSongChord(x.raw),k)))throw Error(where+' adventurous');
   for(const x of [...s.safe,...s.colour,...s.bold])if(!x.roman||!x.why[0]||!x.why[1])throw Error(where+' text '+x.raw);}
 }`);
 run("builder.key=0;builder.mode='major';builder.voicing='tri'");
 const first=chord=>run(`bhSuggest(parseSongChord('${chord}')).safe[0].raw`);
 assert.equal(first('G7'),'C');assert.equal(first('D7'),'G','a secondary dominant points to its target');assert.equal(first('Db7'),'C','a tritone substitute slides home');
 assert.match(run("bhSuggest(parseSongChord('G7')).safe[0].why[0]"),/Releases the tension of G7/);
 assert.equal(run("JSON.stringify(bhSuggest(parseSongChord('C')).bold.filter(x=>/subV7$/.test(x.roman)).map(x=>x.raw))"),'["Db7"]');
});
test('Builder analysis keeps ambiguous and modal chords context-dependent',()=>{
 const {run}=pbBoot();run("builder.key=0;builder.mode='major'");
 const fn=(chord,next)=>run(`bhFunction(parseSongChord('${chord}'),${next?`parseSongChord('${next}')`:'null'},bhKey()).id`);
 assert.equal(fn('C'),'tonic');assert.equal(fn('Dm7'),'predominant');assert.equal(fn('G7','C'),'dominant');assert.equal(fn('Em'),'context');assert.equal(fn('C7'),'context');assert.equal(fn('A7'),'context');assert.equal(fn('A7','Dm'),'dominant');assert.equal(fn('Ab'),'context');
 assert.equal(run("bhRomanIn(parseSongChord('A7'),parseSongChord('Dm'),bhKey())+' '+bhRomanIn(parseSongChord('A7'),parseSongChord('F'),bhKey())+' '+bhRomanIn(parseSongChord('Db7'),parseSongChord('C'),bhKey())+' '+bhRoman(parseSongChord('C/E'),bhKey())"),'V7/ii VI7 subV7 I (bass 3)');
 run("builder.mode='dorian';builder.key=2");assert.equal(fn('Am','Dm'),'context');assert.equal(fn('Dm'),'tonic');assert.equal(fn('G'),'context');
 assert.equal(run("bhOutside(parseSongChord('G'),bhKey()).join()"),'');
});
test('Builder substitutions explain changes, keep a written bass that still fits and can be undone',()=>{
 const {run}=pbBoot();run("builder.key=0;builder.mode='major';builder.items=[{chord:'F/A'},{degree:4},{degree:0}];builder.beats=4");
 const subs=(chord,next)=>run(`bhSubstitutions(parseSongChord('${chord}'),parseSongChord('${next}')).map(x=>x.group+':'+x.raw).join(' ')`);
 assert.match(subs('G7','C'),/ext:G9 .*colour:G7sus4 .*tritone:Db7/);assert.match(subs('F','G'),/ext:Fmaj7 .*relative:Dm .*borrow:Fm .*secondary:D7 tritone:Ab7/);
 assert.match(subs('F/A','G'),/ext:Fmaj7\/A/);assert.match(subs('F/A','G'),/borrow:Fm(?!\/)/,'A is not in F minor, so that bass is dropped');
 assert.equal(run(`(()=>{for(let k=0;k<12;k++)for(const mode of Object.keys(builderModes)){builder.key=k;builder.mode=mode;for(const q of Object.keys(cpQualities))for(const x of bhSubstitutions(cpChord(k,q),builderChordAt(3).quality))if(!parseSongChord(x.raw)||!x.why[1]||/##|bbb/.test(x.raw))return mode+k+q+x.raw}return 'ok'})()`),'ok');
 run("builder.key=0;builder.mode='major';builderSel=0;builderSetLength(0,2);builderReplace(0,'Fm')");
 assert.equal(run('JSON.stringify(builder.items[0])'),'{"chord":"Fm","beats":2}');
 run('builderUndo()');assert.equal(run('JSON.stringify(builder.items[0])'),'{"chord":"F/A","beats":2}');
 run('builderUndo()');assert.equal(run('JSON.stringify(builder.items[0])'),'{"chord":"F/A"}');
});
test('Builder voice leading holds shared notes and names the movements',()=>{
 const {run}=pbBoot();
 const text=(a,b)=>run(`bhVoiceText(parseSongChord('${a}'),parseSongChord('${b}')).join(' ')`);
 assert.equal(text('C','F'),'Common tones: C. E → F: up 1 half step. G → A: up 2 half steps.');
 assert.equal(text('C','Am'),'Common tones: C E. G → A: up 2 half steps.');
 assert.match(run("bhTension(parseSongChord('G7'),parseSongChord('C'),bhKey())"),/B → C, F → E\./);
 assert.equal(run(`(()=>{for(const a of Object.keys(cpQualities))for(const b of Object.keys(cpQualities))for(const pc of [0,1,6]){const x=cpChord(0,a),y=cpChord(pc,b),v=bhVoiceLead(x,y);if(v.moved.some(m=>!m.every(Number.isFinite))||v.common.some(p=>!x.pcs.includes(p)||!y.pcs.includes(p)))return a+b+pc}return 'ok'})()`),'ok');
});
test('Builder presets and transposition work in all 12 keys, with undo',()=>{
 const {run}=pbBoot();
 run(`for(let key=0;key<12;key++)for(const [id,,mode,chords] of builderStarters){builder.key=key;builderPreset(id);
  if(builder.items.length!==chords.length||builder.mode!==mode)throw Error(id);
  builder.items.forEach((x,i)=>{const c=builderEntry(x).quality;if(c.pc!==(key+chords[i][0])%12||c.q!==chords[i][1]||(chords[i][3]!==undefined&&c.bass!==(c.pc+chords[i][3])%12))throw Error(id+key+c.label)});
  const beats=builder.items.reduce((n,x)=>n+builderLength(x),0);if(beats%4)throw Error(id+' does not fill its bars');}`);
 run("builder.key=0;builder.mode='major';builder.items=[{degree:0},{chord:'E7#9/G#',beats:2},{chord:'Bbmaj13'},{degree:4,bass:4}];builderHistory=[]");
 const sound=()=>run('JSON.stringify(builder.items.map(x=>{const c=builderEntry(x).quality;return [c.pc,c.q,c.bass]}))');
 const before=sound(),items=run('JSON.stringify(builder.items)');
 run('builderTranspose(1)');assert.equal(run('builder.key'),1);assert.equal(sound(),JSON.stringify(JSON.parse(before).map(([pc,q,bass])=>[(pc+1)%12,q,(bass+1)%12])));
 run('builderUndo()');assert.equal(run('JSON.stringify(builder.items)'),items);
 run('for(let i=0;i<12;i++)builderTranspose(1)');assert.equal(sound(),before);
});
test('Builder editing: duplicate, reorder, slash bass, insert after the selection and safe undo',()=>{
 const {run}=pbBoot();run("builder.items=[{degree:0},{degree:4}];builderDuplicate(0);builderMove(2,-1)");
 assert.equal(run('JSON.stringify(builder.items)'),'[{"degree":0},{"degree":4},{"degree":0}]');
 run("builderSel=0;builderAddChord('Am');builderAddChord('C9')");assert.equal(run('JSON.stringify(builder.items.slice(0,3))'),'[{"degree":0},{"degree":5},{"chord":"C9"}]','a chord of the key stays a scale chord');
 run('builderSetBass(0,4);builderSetBass(2,10)');assert.equal(run('builderEntry(builder.items[0]).raw+" "+builderEntry(builder.items[2]).raw'),'C/E C9/Bb');
 run('builderSet("key",2)');assert.equal(run('builderEntry(builder.items[0]).raw'),'D/F#','a scale chord keeps its bass when the key moves');
 run('builderSetBass(0,-1);builderSetBass(2,-1)');assert.equal(run('builderEntry(builder.items[0]).raw+" "+builderEntry(builder.items[2]).raw'),'D C9');
 run('builderClear()');assert.equal(run('builder.items.length'),0);run('builderUndo()');assert.equal(run('builder.items.length'),5);
 run("builder.items=[{chord:'G'}];builderUndo()");assert.equal(run('JSON.stringify(builder.items)'),'[{"chord":"G"}]','undo never overwrites a progression loaded elsewhere');
 run('for(let i=0;i<40;i++)builderAdd(0)');assert.equal(run('builder.items.length'),32);
});
test('Builder timing survives reload, songbook export and the Bass and Piano handover',()=>{
 const layout="builder.items=[{chord:'C',beats:2},{chord:'G/B',beats:2},{chord:'Am11',beats:3},{chord:'C13',beats:1},{chord:'Fmaj7',beats:8},{degree:4,beats:1.5},{chord:'D7b9',beats:.5},{chord:'F69',beats:2}];builder.beats=4";
 for(const meter of [2,3,4,5,6,7]){
  const {run,storage}=pbBoot();run(layout);run(`builderSet('meter',${meter});builder.beats=4;builderChanged()`);
  const expected=JSON.parse(run(pbTimes)),label='meter '+meter;
  const again=pbBoot({'fretlab-builder-v1':storage.get('fretlab-builder-v1')});
  assert.equal(again.run(pbTimes),JSON.stringify(expected),label+' reload');assert.equal(again.run('builderMeter()'),meter);
  // Bass Play Along and Piano Accompaniment read the same chords at the same beats.
  for(const [open,song] of [["bsOpen('builder');bsBuild()",'bsSong'],["paOpen('builder');paBuild()",'paSong']]){
   run(open+';0');assert.equal(run(`JSON.stringify([${song}.chords.map(c=>[c.label,c.start/bsBeat]),${song}.chords.reduce((n,c)=>n+c.ticks,0)/bsBeat])`),JSON.stringify(expected),label+' '+song);
   assert.equal(run(song+'.meter'),meter);
  }
  run("go=p=>{page=p};openSong=id=>{songSelectedId=id};builderSaveSong()");
  const chart=run('userSongs.at(-1).chart'),read=JSON.parse(run(`JSON.stringify(bsChartChords(userSongs.at(-1).chart,userSongs.at(-1).beats))`));
  assert.deepEqual([read.unreadable,read.crowded],[[],[]],label+' '+chart);
  // Every half beat of the saved song plays the same chord; a short last bar holds its last chord.
  const grid=list=>list.flatMap(([name,beats])=>Array(beats*2).fill(name));
  const built=grid(expected[0].map(([name,start],i)=>[name,(expected[0][i+1]?.[1]??expected[1])-start]));
  const saved=grid(read.chords.map(c=>[run(`parseSongChord('${c.raw}').label`),c.beats]));
  assert.equal(saved.length,Math.ceil(expected[1]/meter)*meter*2,label+' bars');assert.deepEqual(saved.slice(0,built.length),built,label+' chart timing');
  assert.ok(saved.slice(built.length).every(x=>x===built.at(-1)));
  assert.equal(run('userSongs.at(-1).beats'),meter);
 }
});
test('Builder keeps older saved progressions and rejects hostile values',()=>{
 const old={key:2,mode:'minor',voicing:'seven',bpm:100,beats:2,instrument:'guitar',loop:false,metronome:true,title:'Old loop',items:[{degree:0},{chord:'Bbmaj7'}]};
 const {run,storage}=pbBoot({'fretlab-builder-v1':JSON.stringify(old)});
 assert.equal(storage.get('fretlab-builder-v1'),JSON.stringify(old),'loading writes nothing');
 assert.equal(run('JSON.stringify([builderMeter(),builder.items.map(builderLength),builder.items,"meter" in builder])'),'[4,[2,2],[{"degree":0},{"chord":"Bbmaj7"}],false]');
 const bad={items:[{degree:0,beats:'2',bass:99},{degree:1,beats:-4,bass:'3'},{chord:'C"><img src=x>',beats:4},{chord:'Am',beats:1e9,bass:3},null,{chord:7}],meter:'<img>',beats:99,title:'<img src=x onerror=alert(1)>',mode:'__proto__'};
 const h=pbBoot({'fretlab-builder-v1':JSON.stringify(bad)});
 assert.equal(h.run('JSON.stringify([builder.items,builder.beats,builderMeter()])'),'[[{"degree":0},{"degree":1},{"chord":"Am"}],4,4]');
 h.run("builderPick('pc',99);builderPick('q','__proto__');builderPick('bass','x');builderAddChord('<img>');builderAddChord(\"C');alert(1)//\");builderSet('meter','9');builderSetLength(0,'<img>');builderSetBass(0,40);builderPreset('constructor');builderTranspose(5);builderAdd(99);builderSelect(50)");
 assert.equal(h.run('JSON.stringify([builder.items.length,builderPicked,builderSel,builder.key])'),'[3,{"pc":0,"q":"","bass":-1},null,0]');
 for(const lang of ['en','vi']){h.run(`uiLang='${lang}';builderSel=0`);const html=h.run('builderPage()');assert.doesNotMatch(html,/<img|undefined|NaN/);assert.match(html,/&lt;img/);}
});
test('Builder page shows timeline, suggestions and analysis in both languages',()=>{
 const {run}=pbBoot();run('builderPreset("g-jazz");builderSel=1');
 const en=run('builderPage()');
 for(const text of [/Suggested next chords/,/Safe: chords of the key/,/Colourful/,/Adventurous/,/data-fold="builder-analysis"/,/data-fold="builder-subs"/,/data-fold="builder-picker"/,/data-fold="builder-timing"/,/V13/,/Voice leading to/])assert.match(en,text);
 run("uiLang='vi'");const vi=run('builderPage()');
 for(const text of [/Gợi ý hợp âm tiếp theo/,/An toàn/,/Phân tích hợp âm/,/Thay thế hợp âm/,/Chuyển tông/,/Lưu vào Bài hát/])assert.match(vi,text);
});
test('Builder playback schedules each chord for its own length on the audio clock and stops',()=>{
 const {run,ctx}=pbBoot();const sounds=[],clicks=[],timers=new Set();let now=10,id=0;
 ctx.setTimeout=()=>{timers.add(++id);return id};ctx.clearTimeout=t=>timers.delete(t);ctx.audio=()=>({get currentTime(){return now}});
 ctx.clickSound=(accent,when)=>{clicks.push([accent,when]);return ()=>{}};ctx.pbSound=(label,dur,when)=>sounds.push([label,dur,when]);
 run("builderSound=(c,dur,when)=>pbSound(c.label,dur,when);page='builder';builder.items=[{chord:'C',beats:2},{chord:'G',beats:.5},{chord:'Am',beats:1.5}];builder.beats=4;builder.bpm=60;builder.loop=false;builder.metronome=true;builderPlay()");
 for(let i=0;i<300&&run('builderPlaying');i++){now+=.025;run('builderPump()');}
 assert.equal(run('builderPlaying'),false,'stops after one pass without loop');assert.equal(run('builderTimer'),null);
 assert.deepEqual(sounds.map(s=>s[0]),['C','G','Am']);
 assert.deepEqual(sounds.map(s=>+(s[2]-sounds[0][2]).toFixed(3)),[0,2,2.5]);
 assert.deepEqual(sounds.map(s=>+s[1].toFixed(2)),[1.96,.49,1.47]);
 assert.deepEqual(clicks.map(c=>[c[0],+(c[1]-sounds[0][2]).toFixed(3)]),[[true,0],[false,1],[false,2],[false,3]]);
 run('builder.loop=true;builderPlay()');now+=4.1;run('builderPump()');assert.equal(run('builderPlaying'),true);
 run('builderSet("bpm",90)');assert.equal(run('builderPlaying'),false,'a change stops playback');
});
test('Every chord name the songbook can show has a Vietnamese translation',()=>{
 const {run}=pbBoot();
 assert.equal(run("uiLang='vi';Object.values(songExtendedQualities).map(x=>x.name).filter(n=>viTranslate(n)===n).join()"),'');
});
// A fake audio graph that records when each note starts and stops, with timers run by hand.
const pbAudio=ctx=>{const notes=[],timers=new Map(),param={value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(){}};let now=10,id=0;
 const node=extra=>({connect(n){return n},disconnect(){this.off=true},...extra});
 ctx.audio=()=>({get currentTime(){return now},destination:{},createGain:()=>node({gain:param}),createOscillator:()=>{const note=node({frequency:{value:0},start(t){note.from=t},stop(t){note.until=t}});notes.push(note);return note}});
 ctx.setTimeout=(fn,ms)=>{timers.set(++id,{fn,ms});return id};ctx.clearTimeout=t=>timers.delete(t);
 return {notes,timers,advance(s){now+=s},get now(){return now},fire(){const list=[...timers.values()];timers.clear();list.forEach(t=>t.fn())}};
};
test('The Builder click stays even when a loop ends mid-beat or mid-bar',()=>{
 for(const [chords,meter,bpm] of [["[{chord:'C',beats:1.5}]",4,60],["[{chord:'C',beats:.5}]",3,60],["[{chord:'C',beats:4},{chord:'G',beats:1.5}]",4,60],["[{chord:'C'},{chord:'G'}]",4,60]]){
  const {run,ctx}=pbBoot(),audio=pbAudio(ctx),clicks=[];ctx.clickSound=(accent,when)=>{clicks.push([accent,when]);return ()=>{}};
  run(`builderSound=()=>{};page='builder';builder.items=${chords};builder.beats=4;builder.meter=${meter};builder.bpm=${bpm};builder.loop=true;builder.metronome=true;builderPlay()`);
  for(let i=0;i<500;i++){audio.advance(.025);run('builderPump()');}
  assert.ok(clicks.length>10,chords);
  assert.deepEqual([...new Set(clicks.slice(1).map((c,i)=>(c[1]-clicks[i][1]).toFixed(3)))],['1.000'],chords+' click spacing');
  assert.deepEqual(clicks.map(c=>c[0]),clicks.map((c,i)=>i%meter===0),chords+' accents');
 }
 const {run}=pbBoot();run("builder.items=[{chord:'C',beats:1.5}]");assert.match(run('builderPage()'),/does not end on a bar line/);
 run("builder.items=[{chord:'C'}]");assert.doesNotMatch(run('builderPage()'),/does not end on a bar line/);
});
test('Every Builder preview can be stopped, cancels its notes and returns the controls to rest',()=>{
 for(const [start,seconds] of [["builderHear('C')",1.25],["builderHear('Dm7','G7','Cmaj7')",3.45],['builderPreview(0)',1.4]]){
  const {run,ctx}=pbBoot(),audio=pbAudio(ctx),stopOff=()=>/id="builderStop"[^>]*disabled/.test(run('builderPage()'));
  run("page='builder';builder.instrument='piano'");assert.equal(stopOff(),true);
  run(start);assert.equal(stopOff(),false,start+' enables Stop');assert.equal(run('builderHearing'),true);
  assert.equal(Math.round([...audio.timers.values()][0].ms),seconds*1000,start);
  run('builderStop()');
  assert.equal(audio.timers.size,0);assert.equal(run('builderVoices.size&&builderHearing'),0);
  assert.ok(audio.notes.length&&audio.notes.every(n=>n.until<=Math.max(n.from,audio.now+.05)),start+' cancels scheduled notes');
  assert.ok(audio.notes.filter(n=>n.from>audio.now).every(n=>n.until===audio.now),start+' never starts a waiting note');
  assert.equal(stopOff(),true,start+' rests after Stop');
  run(start);audio.advance(seconds);audio.fire();assert.equal(run('builderHearing'),false);assert.equal(run('builderActive'),-1);assert.equal(stopOff(),true,start+' rests when it ends');
 }
});
test('A long saved progression keeps every beat in Play Along and Accompaniment',()=>{
 for(const [meter,items] of [[2,"Array.from({length:32},()=>({chord:'C',beats:16}))"],[2,"Array.from({length:32},(_,i)=>({chord:i%2?'G7':'C13',beats:16}))"],[4,"Array.from({length:32},(_,i)=>({chord:i%2?'F':'C',beats:i%2?12:16}))"],[3,"Array.from({length:32},(_,i)=>({chord:i%2?'Am':'E',beats:7.5}))"]]){
  const {run}=pbBoot();run(`builder.items=${items};builder.meter=${meter};builder.beats=${meter};go=p=>{page=p};openSong=id=>{songSelectedId=id};builderSaveSong()`);
  const total=run('builder.items.reduce((n,x)=>n+builderLength(x),0)'),bars=Math.ceil(total/meter),id="'song:'+userSongs.at(-1).id";
  for(const [open,song] of [['bsOpen('+id+');bsBuild()','bsSong'],['paOpen('+id+');paBuild()','paSong']]){
   run(open+';0');assert.equal(run(song+'.trimmed'),false,meter+' '+song);
   assert.equal(run(`${song}.chords.reduce((n,c)=>n+c.beats,0)`),bars*meter,meter+' '+song+' beats');
  }
 }
 // Other long songs are read as before, with the same notice.
 const {run}=pbBoot();run("userSongs.push({id:'mine',title:'Long',key:'C',bpm:80,beats:4,chart:Array(60).fill('| C | C | C | C |').join('\\n')})");
 assert.equal(run("(d=>d.chords.length+' '+d.trimmed)(bsRead('song:mine',{}))"),'200 true');
});
test('Substitution explanations match the notes that actually differ',()=>{
 const {run}=pbBoot();
 assert.equal(run("JSON.stringify([bhSubstitutions(parseSongChord('C6'),null).find(x=>x.raw==='Am').why[0],bhSubstitutions(parseSongChord('C13'),null).find(x=>x.raw==='C7').why[0]])"),
  '["Shares 3 notes (C E A) with C6, so it can take its place with a different mood.","Same root: leaves out D A for a plainer sound."]');
 assert.equal(run(`(()=>{for(let k=0;k<12;k++)for(const mode of ['major','minor','dorian'])for(const q of Object.keys(cpQualities)){builder.key=k;builder.mode=mode;const c=cpChord(k,q);
  for(const next of [null,builderChordAt(0).quality,parseSongChord(bhRaw(builderChordAt(3).quality)+'/'+songNames[(k+9)%12].replace('♯','#').replace('♭','b'))])for(const x of bhSubstitutions(c,next)){
   const why=x.why[0],added=x.chord.pcs.filter(p=>!c.pcs.includes(p)).length,removed=c.pcs.filter(p=>!x.chord.pcs.includes(p)).length,shared=x.chord.pcs.length-added,where=c.label+' '+x.raw+': '+why;
   if(/: adds /.test(why)&&(!added||removed)||/: leaves out /.test(why)&&(added||!removed)||/: swaps /.test(why)&&(!added||!removed))return where;
   const count=why.match(/Shares (\\d+) notes?/);if(count&&+count[1]!==shared)return where;
   if(/3rd steps aside/.test(why)&&!(bhHasThird(c)&&!bhHasThird(x.chord)))return where;
   if(/bass slides/.test(why)&&(x.chord.bass!==(next.bass+1)%12))return where;
   if(!x.why[1]||/undefined/.test(why+x.why[1]))return where;}
 }return 'ok'})()`),'ok');
});

// Solo Builder is retired: nothing leads to it, and what people saved with it stays untouched.
test('Solo Builder is gone from every route and entry point in both languages',()=>{
 const {run,app,ctx}=boot();ctx.scrollY=0;
 assert.equal(fs.existsSync(path.join(root,'solo.js')),false);assert.doesNotMatch(fs.readFileSync(path.join(root,'index.html'),'utf8'),/solo\.js/);
 assert.equal(run("navs.some(n=>n[0]==='solo')||Object.values(workspaces).some(w=>w.tools.includes('solo'))||'solo' in toolText"),false);
 for(const file of fs.readdirSync(root).filter(f=>f.endsWith('.js')))assert.doesNotMatch(fs.readFileSync(path.join(root,file),'utf8'),/gsSolo|soloPage|builderSoloBars|sbSongBars|sbBuilder|Solo Builder/,file);
 run("userSongs.push({id:'t1',title:'Four four',key:'C',bpm:90,beats:4,chart:'| C | G |'});builder.items=[{chord:'Dm7'},{chord:'G7'}]");
 for(const lang of ['en','vi'])for(const view of ["page='today'","page='guitarhub'","page='gchords'","page='caged'","page='builder'","songSelectedId='t1';songEditing=false;page='songs'"]){
  run(`uiLang='${lang}';${view};render()`);
  assert.doesNotMatch(app.innerHTML,/gsSolo|go\('solo'\)|Build a guitar solo|Solo (builder|over|in this)|Tạo câu solo|Solo (trên|ở vị trí)/i,lang+' '+view);
 }
 // An old route lands on the Guitar workspace.
 run("go('today');go('solo')");assert.equal(run('page+" "+workspace'),'guitarhub guitar');
 run("go('solo')");assert.equal(run('page'),'guitarhub');
});
test('Solo records saved earlier are never read, changed or removed',()=>{
 const seed={'fretlab-solo-v1-one':JSON.stringify({v:1,saved:1,solo:{title:'Kept',key:9}}),'fretlab-solo-v1-damaged':'{oops','fretlab-builder-v1':JSON.stringify({items:[{chord:'Dm7'}]})};
 const {run,storage,ctx}=boot(seed);ctx.scrollY=0;const touched=[],local=ctx.localStorage;
 for(const name of ['getItem','setItem','removeItem']){const real=local[name];local[name]=(k,...rest)=>{if(String(k).startsWith('fretlab-solo'))touched.push(name+' '+k);return real.call(local,k,...rest)};}
 run("go('guitarhub');go('gchords');go('caged');go('songs');go('builder');builderAdd(0);builderSaveSong();go('solo');save();confirm=()=>true;resetProgress()");
 assert.deepEqual(touched,[]);
 for(const k of ['fretlab-solo-v1-one','fretlab-solo-v1-damaged'])assert.equal(storage.get(k),seed[k],k);
});
// ---------- Cross-tab protection with the Smart Progression Builder ----------
const bkey='fretlab-builder-v1',richItems=[{chord:'C13',beats:1.5},{degree:0,beats:8,bass:4},{chord:'G/B',beats:.5},{chord:'F7#9'}];
const pbTabs=(seed={})=>{const tabs=twoTabs(seed);for(const t of [tabs.a,tabs.b])t.run('render=()=>{};toast=()=>{};window.confirm=()=>true;confirm=window.confirm');return tabs;};
test('A stale Builder tab adopts extended chords, slash bass, chord lengths and meter instead of replacing them',()=>{
 const {shared,a,b,stored}=pbTabs();
 b.run(`builder.items=${JSON.stringify(richItems)};builder.meter=7;builder.beats=5;builderPersist()`);
 const saved=shared.get(bkey);
 for(const edit of ["builderAdd(1)","builderRemove(0)","builderSetLength(0,'2')","builderSetBass(0,7)","builderTranspose(1)","builderPreset('g-jazz')","builderClear()","builderSet('bpm',140)","builderToggle('metronome',true)","builderTitle('Old tab')"]){
  const old=boot({},new Map([[bkey,JSON.stringify({items:[{degree:2}]})]]));old.run('render=()=>{};toast=()=>{};window.confirm=()=>true;confirm=window.confirm');
  old.ctx.localStorage.getItem=k=>shared.get(k)??null;old.ctx.localStorage.setItem=(k,v)=>shared.set(k,String(v));
  old.run(edit);assert.equal(shared.get(bkey),saved,edit);
  assert.equal(old.run('JSON.stringify([builder.items,builder.meter,builder.beats])'),JSON.stringify([richItems,7,5]),edit);
 }
 a.run('builderAdd(1)');a.run('builderAdd(1)');
 assert.deepEqual(stored(bkey).items,[...richItems,{degree:1}]);assert.deepEqual([stored(bkey).meter,stored(bkey).beats],[7,5]);
});
test('Loading another tab drops Builder undo and selection, and says so in both languages',()=>{
 for(const [lang,message] of [['en',/Updated with changes from another tab/],['vi',/Đã cập nhật theo thay đổi từ tab khác/]]){
  const {shared,a,b,stored}=pbTabs();
  a.run(`uiLang='${lang}';builderAdd(1);builderSelect(2)`);assert.equal(a.run('builderHistory.length'),1);
  b.run("builderStore.sync();builderRemove(0);builderTitle('From B')");const saved=shared.get(bkey);
  a.run('builderStore.sync()');
  assert.equal(a.run('builderHistory.length'),0);assert.equal(a.run('builderSel'),null);assert.match(a.run('builderPage()'),message);
  a.run('builderUndo()');assert.equal(shared.get(bkey),saved,'undo cannot bring back the replaced progression');
  // A refused edit leaves nothing to undo either, and the next edit builds on the newer work.
  b.run("builderAdd(3)");a.run('builderAdd(4)');assert.equal(a.run('builderHistory.length'),0);assert.equal(stored(bkey).title,'From B');
 }
});
test('A stale tab sending an example to the Builder leaves the newer progression alone',()=>{
 const {shared,a,b}=pbTabs();
 b.run("builderTitle('Keep me')");const saved=shared.get(bkey);
 a.run("go=()=>{};thSend()");assert.equal(shared.get(bkey),saved);assert.equal(a.run('builder.title'),'Keep me');
});
test('Saving a timed progression from one tab keeps songs another tab added or left damaged',()=>{
 const {shared,a,b,stored}=pbTabs(),book='fretlab-songbook-v1';
 b.run(`userSongs.push(${JSON.stringify(song('other','Other tab'))});songPersist()`);
 a.run(`go=()=>{};openSong=()=>{};builder.items=${JSON.stringify(richItems)};builder.meter=3;builderSaveSong()`);
 assert.equal(stored(book)[0].title,'Other tab');assert.equal(stored(book).length,2);
 for(const chord of ['C13','C/E','G/B','F7♯9'])assert.ok(stored(book)[1].chart.replace(/#/g,'♯').includes(chord),chord);
 assert.equal(stored(book)[1].beats,3);
 // Damaged data written elsewhere is backed up as it was, then replaced by a readable list.
 shared.set(book,'{oops');a.run('builderSaveSong()');
 assert.equal(stored(book).length,3);assert.ok([...shared].some(([k,v])=>k.startsWith('fretlab-songbook-recovery-')&&v==='{oops'));
});
test('Damaged or hostile saves from another tab never break or reshape this one',()=>{
 const {shared,a}=pbTabs();
 const before=a.run('JSON.stringify(builder)');
 for(const bad of ['{oops','null','7','{"items":"x"}']){shared.set(bkey,bad);assert.equal(a.run('builderStore.sync()'),false,bad);assert.equal(a.run('JSON.stringify(builder)'),before,bad);}
 a.run('builderAdd(1)');assert.equal(JSON.parse(shared.get(bkey)).items.length,5);
 shared.set(bkey,JSON.stringify({meter:99,beats:'x',mode:'__proto__',items:[{chord:'<img>'},{chord:'C13',beats:999,bass:3},null]}));
 assert.equal(a.run('builderStore.sync()'),true);
 assert.equal(a.run('JSON.stringify([builder.items,builder.meter??null,builder.beats,builder.mode])'),'[[{"chord":"C13"}],null,4,"major"]');
 shared.set('fretlab-data-v1','{oops');a.run('save(()=>data.goal=45)');assert.equal(JSON.parse(shared.get('fretlab-data-v1')).goal,45);
});

// ---------- Stale timing edits in Play Along and Accompaniment ----------
// Delivers another tab's storage event to this one through the listener app.js registers.
const storageListener=tab=>{let listener;const add=tab.ctx.window.addEventListener;tab.ctx.window.addEventListener=(type,fn)=>{if(type==='storage')listener=fn};
 const code=fs.readFileSync(path.join(root,'app.js'),'utf8'),start=code.indexOf("window.addEventListener?.('storage'");tab.run(code.slice(start,code.indexOf('render();\ninitUiLanguage',start)));
 tab.ctx.window.addEventListener=add;return key=>listener({key});};
const playPages={bass:{page:'bassplay',open:'bsOpen',build:'bsBuild',data:'bsSong',beats:'bsSetBeats',reset:'bsResetBeats',set:'bsSet',transpose:'bsTranspose'},piano:{page:'accompany',open:'paOpen',build:'paBuild',data:'paSong',beats:'paSetBeats',reset:'paResetBeats',set:'paSet',transpose:'paTranspose'}};
const timingKey=id=>'fretlab-bass-song-v1-'+id;
function timingTabs(){
 const tabs=twoTabs({'fretlab-songbook-v1':JSON.stringify([{...song('mine','Mine'),chart:'| C | G |'}]),'fretlab-builder-v1':JSON.stringify({items:[{chord:'C'},{chord:'G'}]})});
 for(const t of [tabs.a,tabs.b])t.run('var toasts=[];render=()=>{};toast=m=>toasts.push(m)');return tabs;
}
const openOn=(tab,p,id)=>tab.run(`page='${p.page}';${p.open}('${id}');${p.build}();0`);
const changeSource=(tab,id,chords)=>tab.run(id==='builder'?`builder.items=${JSON.stringify(chords.map(chord=>({chord})))};builderPersist()`
 :`userSongs[0].chart=${JSON.stringify('| '+chords.join(' | ')+' |')};songPersist()`);
const viewed=(tab,p)=>tab.run(`${p.data}.chords.map(c=>c.label+':'+c.beats).join(' ')`);
for(const [name,p] of Object.entries(playPages))for(const id of ['builder','song:mine'])for(const heard of [false,true]){
 test(`A stale ${name} timing edit keeps newer lengths for ${id}, ${heard?'after':'before'} the storage events`,()=>{
  const {shared,a,b}=timingTabs(),key=timingKey(id),deliver=storageListener(b);
  openOn(b,p,id);assert.equal(viewed(b,p),'C:4 G:4');
  changeSource(a,id,['Dm7','G7','Cmaj7']);openOn(a,p,id);a.run(`${p.beats}(0,8)`);
  const saved=shared.get(key);assert.equal(JSON.parse(saved).beats['0'],8);
  if(heard){
   deliver(id==='builder'?'fretlab-builder-v1':'fretlab-songbook-v1');deliver(key);
   assert.equal(viewed(b,p),'Dm7:8 G7:4 Cmaj7:4','the open page shows the newer chords and lengths');
  }else{
   b.run(`${p.beats}(1,2)`);
   assert.equal(shared.get(key),saved,'the stale edit is refused');assert.equal(viewed(b,p),'Dm7:8 G7:4 Cmaj7:4');
   assert.match(b.run('toasts.join()'),/changed in another tab/);
  }
  b.run(`${p.beats}(1,2)`);
  assert.deepEqual(JSON.parse(shared.get(key)).beats,{0:8,1:2});assert.equal(JSON.parse(shared.get(key)).sig,JSON.parse(saved).sig);
 });
}
test('A stale reset, tempo or transposition never replaces newer saved settings',()=>{
 for(const [name,p] of Object.entries(playPages))for(const edit of [`${p.reset}()`,`${p.set}('bpm',150)`,`${p.beats}(0,2)`]){
  const {shared,a,b}=timingTabs(),key=timingKey('song:mine');
  openOn(b,p,'song:mine');openOn(a,p,'song:mine');a.run(`${p.beats}(0,8);${p.set}('bpm',66)`);const saved=shared.get(key);
  b.run(edit);assert.equal(shared.get(key),saved,name+' '+edit);
  assert.equal(b.run(`${p.data}.chords[0].beats+' '+${p.data}.bpm`),'8 66',name+' '+edit);
  b.run(edit);assert.notEqual(shared.get(key),saved,name+' accepts '+edit+' once the page is current');
 }
 for(const p of Object.values(playPages)){
  const {shared,a,b}=timingTabs(),key='fretlab-song-transpose-v1-mine';
  openOn(b,p,'song:mine');changeSource(a,'song:mine',['Dm','Am']);a.run("userSongs[0].id;songTranspose=3;saveSongTranspose(userSongs[0])");const saved=shared.get(key);
  b.run(`${p.transpose}(1)`);assert.equal(shared.get(key),saved);
 }
});
test('Refreshing a play page stops playback, keeps a typed draft and ignores unrelated saves',()=>{
 for(const [name,p] of Object.entries(playPages)){
  const {a,b}=timingTabs(),deliver=storageListener(b),state=name==='bass'?'bsState':'paState',stop=name==='bass'?'bsStop':'paStop';
  openOn(b,p,'song:mine');b.run(`var stops=0;${stop}=()=>{stops++;${state}='stopped'};${state}='paused'`);
  a.run("userSongs.push("+JSON.stringify(song('other','Other'))+");songPersist()");deliver('fretlab-songbook-v1');
  assert.equal(b.run('stops+" "+'+state),'0 paused',name+' is left alone by another song');
  changeSource(a,'song:mine',['Am','F']);deliver('fretlab-songbook-v1');
  assert.equal(b.run('stops+" "+'+state),'1 stopped',name);assert.equal(viewed(b,p),'Am:4 F:4');
  // Chords still being typed stay in the box when the saved timing for typed chords changes.
  const manual=name==='bass'?'manual':'accompany-manual',field=name==='bass'?'#bs-chart':'#pa-chart';
  b.run(`${name==='bass'?'bsPrefs':'paPrefs'}.chart='| C | G |'`);openOn(b,p,'manual');
  b.run(`var box={value:'| C | G | Em'},real=document.querySelector;document.querySelector=s=>s==='${field}'?box:s==='#view'?{set innerHTML(v){box.value='redrawn'},get innerHTML(){return ''}}:real(s);${name==='bass'?'bsRender=()=>{box.value="redrawn"}':'paRender=()=>{box.value="redrawn"}'}`);
  a.run(`localStorage.setItem('${timingKey(manual)}',JSON.stringify({v:1,sig:'x',beats:{},bpm:99,base:80}))`);deliver(timingKey(manual));
  assert.equal(b.run('box.value'),'| C | G | Em',name+' draft');assert.equal(b.run(p.data+'.bpm'),99);
 }
});

// ---------- Smart chord positions ----------
const gpProgressions=['C Am F G','C Am F G7','E B7 A E','Dm7 G7 Cmaj7 A7','F Bb C F','G D/F# Em C','C#m A E B','Bbm7 Eb9 Abmaj7','C5 G5 Am C/Bb','Eb Cm Ab Bb','B F# G#m E','Am7 D9 Gmaj13 Cadd9 F#m7b5 B7b9'];
const gpParse=text=>`${JSON.stringify(text)}.split(' ').map(parseSongChord)`;

test('chord positions: every root and quality gets a playable shape that keeps the chord identity',()=>{
 const {run}=boot();
 const problem=run(`(()=>{
  for(let pc=0;pc<12;pc++)for(const q of Object.keys(cpQualities))for(const level of gsLevels){
   const c=gsChord(pc,q),{path,entries}=gpPlan([c],{...gpDefaults,level,locks:{}}),v=path[0];
   if(!v)return 'none '+c.label;
   if(!gsVoicings(c).includes(v))return 'not from the voicing engine '+c.label;
   if(v.midis.some(m=>!c.pcs.includes(m%12)&&m%12!==c.bass))return 'foreign note '+c.label;
   const missing=[...gsRequired(c)].filter(p=>!v.midis.some(m=>m%12===p));if(missing.length)return 'incomplete '+c.label;
   const fretted=v.positions.filter(f=>f>0);if(fretted.length&&Math.max(...fretted)-Math.min(...fretted)>4)return 'span '+c.label;
   if(v.positions.some((f,s)=>f>0&&!(v.fingers[s]>=1&&v.fingers[s]<=4)))return 'fingering '+c.label;
   if(gsLevels.indexOf(v.level)>gsLevels.indexOf(level)&&!entries[0].relaxed.includes('level'))return 'silent level '+c.label;
  }
  return '';
 })()`);
 assert.equal(problem,'');
});

test('chord positions: slash chords keep their bass and inversions are only used when needed or allowed',()=>{
 const {run}=boot();
 assert.equal(run(`(()=>{for(const root of songNames)for(const bass of songNames)for(const q of ['','m','7']){const c=parseSongChord(root+q+'/'+bass),v=gpPlan([c],{...gpDefaults,locks:{}}).path[0];if(v&&v.bass!==c.bass)return c.label;if(!v&&c.pcs.includes(c.bass))return 'none '+c.label}return ''})()`),'');
 // A root-position shape is used whenever one satisfies the other preferences.
 assert.equal(run(`(()=>{const c=parseSongChord('F'),open=gsVoicings(c).filter(v=>v.bass===c.pc&&v.level==='beginner');const v=gpPlan(${gpParse('C Am F G')},{...gpDefaults,locks:{}}).path[2];return open.length>0&&v.bass===c.pc})()`),true);
});

test('chord positions: a chord with no playable shape is left out and said so, never shown incomplete',()=>{
 const {run,app}=boot();
 run("gsVoicings=(all=>c=>c.label==='G'?[]:all(c))(gsVoicings)");
 assert.equal(run(`JSON.stringify(gpPlan(${gpParse('C G F')},{...gpDefaults,locks:{}}).path.map(v=>!!v))`),'[true,false,true]');
 run("page='gchords';gcTab='changes';gpStep=3;render()");
 assert.match(app.innerHTML,/left out rather than shown incomplete/);assert.doesNotMatch(app.innerHTML,/undefined|NaN/);
});

test('chord positions: neck position, compact and barre-free preferences hold, or are said to be set aside',()=>{
 const {run}=boot();
 for(const text of gpProgressions)for(const extra of [{position:'open'},{position:'low'},{position:'middle'},{position:'high'},{compact:true},{noBarre:true},{position:'high',compact:true,noBarre:true}]){
  const problem=run(`(()=>{const prefs={...gpDefaults,level:'advanced',locks:{},...${JSON.stringify(extra)}},r=gpPlan(${gpParse(text)},prefs);
   for(let i=0;i<r.path.length;i++){const v=r.path[i],off=r.entries[i].relaxed;if(!v)return 'no shape';
    if(prefs.position!=='any'&&!off.includes('position')&&!gpFits[prefs.position](v))return 'position';
    if(prefs.compact&&!off.includes('compact')&&(v.max-v.min>2||v.inner))return 'compact';
    if(prefs.noBarre&&!off.includes('barre')&&v.barre)return 'barre';}
   return ''})()`);
  assert.equal(problem,'',text+' '+JSON.stringify(extra));
 }
 assert.ok(run(`gpPlan([parseSongChord('Bbm7')],{...gpDefaults,locks:{}}).entries[0].relaxed.length`)>0,'no beginner Bbm7 shape, so it says so');
});

test('chord positions: the whole-progression path is never worse than per-chord or neighbour-only choices',()=>{
 const {run}=boot();
 for(const text of gpProgressions)for(const level of ['beginner','intermediate','advanced'])for(const loop of [true,false]){
  const [best,first,pairs]=JSON.parse(run(`(()=>{const chords=${gpParse(text)},prefs={...gpDefaults,level:'${level}',inversions:true,same:false,locks:{}},r=gpPlan(chords,prefs,{},${loop});
   // Both baselines pick from the same shapes: each chord's first recommendation, then the nearest to the previous one.
   const firsts=chords.map((c,i)=>gsPickVoicings(c,prefs.level).list.find(v=>r.entries[i].list.includes(v))||r.entries[i].list[0]);
   const near=[firsts[0]];for(let i=1;i<chords.length;i++)near.push([...r.entries[i].list].sort((a,b)=>gsMoveCost(near[i-1],a)-gsMoveCost(near[i-1],b)||a.score-b.score)[0]);
   return JSON.stringify([gpTotal(r.path,${loop}),gpTotal(firsts,${loop}),gpTotal(near,${loop})])})()`));
  assert.ok(best<=first+1e-9,`${text} ${level}: ${best} > first choices ${first}`);
  assert.ok(best<=pairs+1e-9,`${text} ${level}: ${best} > neighbour choices ${pairs}`);
 }
});

test('chord positions: repeated chords share one shape by default and long progressions stay quick',()=>{
 const {run}=boot();
 const long=Array.from({length:50},()=>'C Am F G').join(' ');
 const started=Date.now();
 assert.equal(run(`(()=>{const chords=${gpParse(long)},r=gpPlan(chords,{...gpDefaults,locks:{}});return r.path.length===200&&new Set(r.path).size===4&&r.path.every((v,i)=>v===r.path[i%4])})()`),true);
 assert.ok(Date.now()-started<5000);
});

test('chord positions: locked and picked shapes are used, and releasing them returns to the recommendation',()=>{
 const {run,storage:values}=boot();
 run("page='gchords';gcTab='changes';render()");
 const usual=run('gpId(gpCurrent().plan.path[0])');
 run('gpStep=0;gpShapeStep(1)');
 const other=run('gpId(gpCurrent().plan.path[0])');assert.notEqual(other,usual);
 assert.equal(values.has('fretlab-guitar-positions-v1'),false,'picking a shape is for this visit only');
 run('gpLock()');
 assert.equal(JSON.parse(values.get('fretlab-guitar-positions-v1')).locks['0||0|0'],other);
 run('gpChoices={}');assert.equal(run('gpId(gpCurrent().plan.path[0])'),other,'the kept shape survives');
 run('gpLock()');assert.equal(run('gpId(gpCurrent().plan.path[0])'),usual);
 run("gpSet('level','advanced');gpSet('position','high')");
 const saved=JSON.parse(values.get('fretlab-guitar-positions-v1'));assert.equal(saved.level,'advanced');assert.equal(saved.position,'high');
});

test('chord positions: the Changes view reads songs and progressions without altering them, in both languages',()=>{
 const songs=JSON.stringify([song('t1','Test song')]);
 const {run,app,storage:values}=boot({'fretlab-songbook-v1':songs});
 run('builderAdd(0);builderAdd(3);builderAdd(4)');
 const builderBefore=values.get('fretlab-builder-v1'),songsBefore=values.get('fretlab-songbook-v1');
 for(const lang of ['en','vi'])for(const source of ['mine','builder','song:t1']){
  run(`uiLang='${lang}';page='gchords';gcTab='changes';gpSource='${source}';gpStep=0;render()`);
  assert.doesNotMatch(app.innerHTML,/undefined|NaN|\[object/,source+' '+lang);
  assert.match(app.innerHTML,/gs-diagram/,source);
 }
 run("gpFromBuilder()");assert.equal(run('gpSource'),'builder');assert.equal(run('gpCurrent().data.chords.length===builder.items.length'),true);
 run("songSelectedId='t1';songEditing=false;page='songs';render()");assert.match(app.innerHTML,/gpFromSong\(\)/);
 run("gpOpen('song:gone')");assert.equal(run('gpCurrent(),gpSource'),'mine','a removed song falls back to the picked chords');
 assert.equal(values.get('fretlab-builder-v1'),builderBefore);assert.equal(values.get('fretlab-songbook-v1'),songsBefore);
});

test('chord positions: damaged saved choices are ignored and odd values are refused',()=>{
 for(const bad of ['{','null','[]','"x"',JSON.stringify({level:'x',position:'__proto__',compact:'yes',locks:{'__proto__':'1,1,1,1,1,1','0||0|0':'<img>','bad':'0,0,0,0,0,0'}})]){
  const {run}=boot({'fretlab-guitar-positions-v1':bad});
  assert.equal(run('JSON.stringify(gpPrefs)'),JSON.stringify({level:'beginner',position:'any',compact:false,noBarre:false,inversions:false,same:true,locks:{}}),bad);
  run("page='gchords';gcTab='changes';render()");
 }
 const {run}=boot({'fretlab-guitar-positions-v1':JSON.stringify({locks:{'0||0|0':'9,9,9,9,9,9'}})});
 assert.equal(run(`gpPlan([parseSongChord('C')],gpPrefs).entries[0].fixed`),null,'a shape that does not exist is not forced');
 run("gpSet('position','constructor');gpPick('nope');gpSelect('x');gpUse('1,2')");
 assert.equal(run('gpPrefs.position'),'any');assert.equal(run('gpSource'),'mine');
});

test('chord positions: a tab holding older choices does not overwrite newer ones',()=>{
 const {a,b,stored}=twoTabs();
 a.run("gpSet('level','advanced')");
 b.run("gpSet('position','low')");
 const saved=stored('fretlab-guitar-positions-v1');
 assert.equal(saved.level,'advanced');assert.equal(saved.position,'any','the stale change is refused');
 assert.equal(b.run('gpPrefs.level'),'advanced','and the newer choices are shown');
 b.run("gpSet('position','low')");assert.equal(stored('fretlab-guitar-positions-v1').position,'low');
});

test('chord positions: the browser storage event brings in newer choices and progression edits',()=>{
 const {a,b}=timingTabs(),deliver=storageListener(b);
 b.run("render=()=>{globalThis.renders=(globalThis.renders||0)+1};window.scrollTo=()=>{};page='gchords';gcTab='changes';gpSource='builder'");
 a.run("gpSet('level','advanced')");deliver('fretlab-guitar-positions-v1');
 assert.equal(b.run('gpPrefs.level'),'advanced');
 const before=b.run('renders');
 changeSource(a,'builder',['D','A']);deliver('fretlab-builder-v1');
 assert.ok(b.run('renders')>before);assert.equal(b.run('gpCurrent().data.chords.map(c=>c.label).join()'),'D,A');
});

test('chord positions: a kept shape survives a reload for every chord type, including sharps',()=>{
 const first=boot();
 const kept=JSON.parse(first.run(`JSON.stringify((()=>{const out={};for(const q of Object.keys(cpQualities))for(const text of ['C'+q,'F#'+q,'C'+q+'/G']){
  const c=parseSongChord(text.replace(/C69/,'C6/9').replace(/F#69/,'F#6/9'));if(!c)throw Error('unreadable '+text);
  const v=gsVoicings(c);if(v.length)out[gpChordKey(c)]=gpId(v.at(-1))}return out})())`));
 assert.ok(Object.keys(kept).some(k=>k.includes('7#9')));
 assert.equal(new Set(Object.keys(kept).map(k=>k.split('|')[1])).size,first.run('Object.keys(cpQualities).length'),'every chord type');
 assert.ok(Object.keys(kept).length<=first.run('gpMaxLocks'));
 const {run}=boot({'fretlab-guitar-positions-v1':JSON.stringify({v:1,locks:kept})});
 assert.deepEqual(JSON.parse(run('JSON.stringify(gpPrefs.locks)')),kept);

 // Keeping a C7#9 shape in the page and reloading uses the same shape again.
 const page=boot();
 page.run("page='gchords';gcTab='changes';gcSeq=[{pc:0,q:'7#9'}];render();gpShapeStep(1);gpLock()");
 const id=page.run('gpId(gpCurrent().plan.path[0])'),again=boot({'fretlab-guitar-positions-v1':page.storage.get('fretlab-guitar-positions-v1')});
 assert.equal(again.run("gpPlan([gsChord(0,'7#9')],gpPrefs).entries[0].fixed"),'lock');
 assert.equal(again.run("gpId(gpPlan([gsChord(0,'7#9')],gpPrefs).path[0])"),id);
});

test('chord positions: saved keys with unknown chord types or notes are refused',()=>{
 const locks=Object.fromEntries(['0|__proto__|0|0','0|constructor|0|0','0|zz|0|0','12||0|0','0||12|0','0||0|2','0||0|0|0'].map(k=>[k,'-1,3,2,0,1,0']));
 const {run}=boot({'fretlab-guitar-positions-v1':JSON.stringify({locks})});
 assert.equal(run('JSON.stringify(gpPrefs.locks)'),'{}');
});

test('chord positions: the middle of the neck means frets 4 to 8, or the plan says it could not',()=>{
 const {run}=boot();
 assert.equal(run("gpFits.middle(gsVoicings(parseSongChord('C5')).find(v=>v.min>=4&&v.min<=8&&v.max>8))"),false,'a shape reaching past fret 8 is not middle');
 assert.equal(run(`(()=>{for(const level of gsLevels)for(let pc=0;pc<12;pc++)for(const q of Object.keys(cpQualities)){
  const c=gsChord(pc,q),r=gpPlan([c],{...gpDefaults,level,position:'middle',locks:{}}),v=r.path[0];
  if(!r.entries[0].relaxed.includes('position')&&(v.min<4||v.max>8))return c.label+' '+level+' '+v.positions}return ''})()`),'');
});

// ---------- Guitar accompaniment ----------
// A page to play on: a fake audio clock and speakers that note down every string sounded.
function gaBoot(seed={}){
 const t=boot(seed);
 t.run("page='gaccompany';render=()=>{};cancelAnimationFrame=()=>{};globalThis.toasts=[];toast=m=>toasts.push(m)");
 return t;
}
const gaBuildOn=(run,set='')=>run(`gaS={id:gaS.id||gaPrefs.source,transpose:0,bpm:null,meter:null,from:0,to:null,sel:0,fresh:false};${set};gaBuild();0`);
// Runs playback on a clock that only moves when told to, and returns every note with its start time.
function gaRecord(run,seconds){
 run(`globalThis.clock=0;globalThis.sounds=[];globalThis.timers=[];audio=()=>({currentTime:clock,state:'running'});
  playNote=(m,d,i,v,when,cutoff)=>sounds.push({m,d,v,when,cutoff});clickSound=(accent,when)=>{sounds.push({click:accent,when});return ()=>{}};
  setTimeout=fn=>{timers.push(fn);return timers.length};clearTimeout=()=>{timers.length=0};gaStart(0)`);
 for(let t=0;t<seconds;t+=.1)run(`clock=${t.toFixed(2)};timers.splice(0).forEach(fn=>fn())`);
 return JSON.parse(run('JSON.stringify(sounds)'));
}

test('accompaniment: every pattern fills every supported meter, and adapted bars are said to be adapted',()=>{
 const {run,app}=gaBoot();
 assert.equal(run(`(()=>{const bad=[];for(const [id,p] of Object.entries(gaPatterns)){
  for(const beats of Object.keys(p.bars))if(gaSplit(id,p.bars[beats]).length!==beats*gaPerBeat(id))bad.push(id+' written '+beats);
  for(const m of bsMeters){const bar=gaBar(id,m);if(bar.tokens.length!==m*gaPerBeat(id)||!bar.tokens.every(t=>gaCellList(id).includes(t)))bad.push(id+' '+m);
   if(bar.adapted!==!p.bars[m]||bar.adapted&&!gaAdaptText(m))bad.push(id+' notice '+m)}
  if(!gaGenres[p.genre]||[p.name,p.when,p.how,p.mistake].some(x=>x.length!==2||!x[0]||!x[1]))bad.push(id+' text')}
  return bad.join()})()`),'');
 assert.equal(run("[...new Set(Object.values(gaPatterns).map(p=>p.genre))].length"),7);
 assert.equal(run("new Set(Object.values(gaPatterns).map(p=>p.kind+p.res+JSON.stringify(p.bars[4]))).size===Object.keys(gaPatterns).length"),true,'no two patterns are the same');
 gaBuildOn(run,"gaPrefs.meter=5");
 assert.match(run('gaccompanyPage()'),/was not written for 5 beats/);
});

test('accompaniment: notes stay on real strings of the chosen shape, in time, through mixed chord lengths',()=>{
 const {run}=gaBoot();
 for(const meter of [2,3,4,5,6,7,8]){
  const problem=run(`(()=>{
   const beats=[.5,1.5,1,3,4,2,7,16];let start=0;
   const chords=['C','G/B','Am7','F','Bb','E7#9','Cm7b5','D/F#'].map((x,i)=>{const ticks=beats[i]*12,e={c:parseSongChord(x),ticks,start};start+=ticks;return e});
   const data={meter:${meter},chords},path=gpPlan(chords.map(x=>x.c),gpDefaults).path;
   for(const id of Object.keys(gaPatterns)){
    const line=gaPlan(data,{chords:chords.map(x=>x.c),path,pattern:id});
    if(line.total<start||line.total>=start+12)return id+' total';
    for(const [i,s] of line.segments.entries()){
     if(s.start!==chords[i].start||s.ticks!==chords[i].ticks)return id+' timing '+i;
     const first=line.events[s.first];if(!first||first.at!==s.start||!first.notes.length)return id+' chord '+i+' does not sound when it starts';
     for(const e of line.events.slice(s.first,s.first+s.count)){
      if(e.at<s.start||e.at>=s.start+s.ticks||e.at%gaPatterns[id].res)return id+' placement';
      if((e.token==='r'||e.token==='.')&&e.notes.length)return id+' rest sounds';
      for(const n of e.notes){
       if(path[i].positions[n.s]<0||n.midi!==gsOpen[n.s]+path[i].positions[n.s])return id+' string';
       if(!(n.len>0)||e.at+n.len>s.start+s.ticks)return id+' note runs into the next chord';
      }
     }
    }
   }
   return ''})()`);
  assert.equal(problem,'','meter '+meter);
 }
});

test('accompaniment: strokes move the right way, picking follows string numbers and alternate bass stays low',()=>{
 const {run}=gaBoot();
 const strings=token=>run(`(()=>{const c=parseSongChord('C'),v=gsVoicings(c).find(v=>v.positions.join()==='-1,3,2,0,1,0');return gaStrings('${token}',v,c).map(s=>6-s).join()})()`);
 assert.equal(strings('d'),'5,4,3,2,1');assert.equal(strings('u'),'1,2,3,4');assert.equal(strings('p'),'5,4,3');
 assert.equal(strings('B'),'5');assert.equal(strings('b'),'3','the fifth, G');assert.equal(strings('1'),'1');assert.equal(strings('3'),'3');assert.equal(strings('B1'),'5,1');
 assert.equal(strings('r'),'');assert.equal(strings('.'),'');
});

test('accompaniment: power chords are used only when asked, never for diminished, augmented or slash chords',()=>{
 const {run,app}=gaBoot();
 gaBuildOn(run,"gaPrefs.pattern='rockEighths';gaPrefs.chart='| C | Am | Bdim | Caug | C/E |'");
 assert.equal(run('gaShapes.chords.map(c=>c.label).join()'),'C,Am,Bdim,Caug,C/E');
 gaBuildOn(run,"gaPrefs.power=true");
 assert.equal(run('gaShapes.chords.map(c=>c.label).join()'),'C5,A5,Bdim,Caug,C/E');
 assert.equal(run('gaShapes.path.slice(0,2).every(gpPowerShape)'),true,'power chords sit on the low strings');
 assert.match(run('gaccompanyPage()'),/C → C5/);assert.equal(run('gaSong.chords.map(x=>x.label).join()'),'C,Am,Bdim,Caug,C/E','the chords themselves are unchanged');
 gaBuildOn(run,"gaPrefs.pattern='balladStrum'");assert.equal(run('gaShapes.chords[0].label'),'C','only rock patterns');
 assert.equal(run(`(()=>{for(const n of songNames){const v=gpPlan([parseSongChord(n+'5')],gpDefaults).path[0];if(!v||!gpPowerShape(v))return n}return ''})()`),'');
});

test('accompaniment: playback is scheduled on the audio clock with a count-in, loops at the right time and stops',()=>{
 const {run}=gaBoot();
 gaBuildOn(run,"gaPrefs.chart='| C | G |';gaPrefs.pattern='popEighths'");
 run("gaS.bpm=120");run('gaBuild()');
 const sounds=gaRecord(run,9),clicks=sounds.filter(s=>s.click!==undefined),notes=sounds.filter(s=>s.m!==undefined);
 assert.deepEqual(clicks.slice(0,4).map(c=>c.click),[true,false,false,false],'one bar of count-in');
 const origin=.08+4*.5;assert.ok(Math.abs(notes[0].when-origin)<1e-9);
 // Two bars of four beats at 120 BPM last four seconds, then the pattern starts again exactly on time.
 assert.ok(notes.some(n=>Math.abs(n.when-(origin+4))<1e-9),'second pass');
 assert.ok(notes.every(n=>{const strum=(n.when-origin)/.25,late=(strum-Math.floor(strum+1e-6))*.25;return late<.09}),'every string is within one stroke of an eighth note');
 run('gaStop()');const stoppedAt=run('sounds.length');run('timers.splice(0).forEach(fn=>fn())');
 assert.equal(run('sounds.length'),stoppedAt);assert.equal(run('gaState'),'stopped');
});

test('accompaniment: tempo extremes and slow practice stay bounded, and a section can be looped',()=>{
 const {run}=gaBoot();
 gaBuildOn(run,"gaPrefs.chart='| C | F | G |'");
 run("gaSet('bpm','9999')");assert.equal(run('gaSong.bpm'),240);
 run("gaSet('bpm','1')");assert.equal(run('gaSong.bpm'),30);
 run('gaPrefs.slow=true');assert.ok(Math.abs(run('gaBpm()')-20)<1e-9);
 run("gaPrefs.slow=false;gaSection('from','1');gaSection('to','1')");
 assert.equal(run('gaLine.segments.length'),1);assert.equal(run('gaLine.total'),48);
 run("gaJump(2)");assert.equal(run('gaLine.segments.length'),3,'jumping outside the section plays everything again');
});

test('accompaniment: navigation and changing the source silence playback',()=>{
 for(const action of ["gaSource('builder')","go('songs')","gaSet('pattern','funkGroove');gaStop()","gaOpen('manual')"]){
  const {run}=gaBoot();
  gaBuildOn(run);run('render=()=>{};window.scrollTo=()=>{}');
  gaRecord(run,3);run('globalThis.stopped=0;noteVoices.add({stop(){stopped++}})');
  run(action);
  assert.equal(run('gaState'),'stopped',action);assert.equal(run('stopped'),1,action);assert.equal(run('gaTimer'),null,action);
 }
});

test('accompaniment: tapping a cell changes one bar, is saved, and the original can be restored',()=>{
 const {run,storage}=gaBoot();
 gaBuildOn(run);
 const before=run('gaLine.bar.tokens.join()');
 run('gaEdit(1)');
 assert.equal(run('gaLine.bar.tokens.join()'),before.replace('d,u','d,U'));
 assert.equal(JSON.parse(storage.get('fretlab-guitar-accompany-v1')).edits['popEighths:4'].length,8);
 run('gaEdit(99);gaEdit(-1);gaEdit(1.5)');
 run('gaResetPattern()');assert.equal(run('gaLine.bar.tokens.join()'),before);
 assert.deepEqual(JSON.parse(storage.get('fretlab-guitar-accompany-v1')).edits,{});
});

test('accompaniment: corrupted or hostile saved choices are ignored and shown safely',()=>{
 for(const bad of ['{','null','[]',JSON.stringify({source:'evil',chart:{},meter:99,pattern:'__proto__',power:'yes',edits:{'popEighths:4':['<img>'],'nope:4':[],'popSync:4':['d']}})]){
  const {run}=gaBoot({'fretlab-guitar-accompany-v1':bad});
  assert.equal(run('JSON.stringify([gaPrefs.source,gaPrefs.meter,gaPrefs.pattern,gaPrefs.power,gaPrefs.edits])'),'["manual",4,"popEighths",false,{}]',bad);
 }
 const {run}=gaBoot({'fretlab-guitar-accompany-v1':JSON.stringify({chart:'| <img src=x onerror=alert(1)> |'})});
 gaBuildOn(run);assert.doesNotMatch(run('gaccompanyPage()'),/<img src=x/);
});

test('accompaniment: a tab holding older choices does not overwrite newer ones',()=>{
 const {a,b,stored}=twoTabs();
 for(const t of [a,b])t.run("render=()=>{};toast=()=>{}");
 a.run("gaS.id='manual';gaBuild();gaSet('pattern','funkGroove')");
 b.run("gaS.id='manual';gaBuild();gaSet('loop',false)");
 assert.equal(stored('fretlab-guitar-accompany-v1').pattern,'funkGroove');assert.equal(stored('fretlab-guitar-accompany-v1').loop,true);
 assert.equal(b.run('gaPrefs.pattern'),'funkGroove');
});

test('accompaniment: songs, progressions and picked chords open with their own chords, in both languages',()=>{
 const songs=JSON.stringify([{...song('t1','Test song'),chart:'| C Am | F | G |'}]);
 const {run,storage}=gaBoot({'fretlab-songbook-v1':songs});
 run('render=()=>{};window.scrollTo=()=>{};builderAdd(0);builderAdd(3)');
 const songsBefore=storage.get('fretlab-songbook-v1'),builderBefore=storage.get('fretlab-builder-v1');
 for(const lang of ['en','vi'])for(const source of ['manual','picked','builder','song:t1','song:city']){
  run(`uiLang='${lang}';gaOpen('${source}');gaBuild()`);
  const html=run('gaccompanyPage()');assert.doesNotMatch(html,/undefined|NaN|\[object/,source+' '+lang);assert.match(html,/ga-grid/,source);
 }
 run("gaOpen('song:t1');gaBuild()");assert.equal(run('gaSong.chords.map(x=>x.label+x.beats).join()'),'C2,Am2,F4,G4');
 run("gaOpen('picked');gaBuild()");assert.equal(run('gaSong.chords.map(x=>x.label).join()'),'C,Am,F,G');
 run("gaOpen('song:gone');gaBuild()");assert.match(run('gaccompanyPage()'),/bfg-warning/);
 run("gpOpen('builder')");run('gaFromPositions()');assert.equal(run('gaPrefs.source'),'builder');assert.equal(run('page'),'gaccompany');
 assert.equal(storage.get('fretlab-songbook-v1'),songsBefore);assert.equal(storage.get('fretlab-builder-v1'),builderBefore);
});

// A Web Audio stand-in that keeps each oscillator's scheduled start and stop, so the real playNote runs.
const gaFakeAudio=run=>run(`globalThis.clock=0;globalThis.oscs=[];
 {const p={value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(){}},node=x=>({connect(n){return n},disconnect(){},...x});
 audio=()=>({get currentTime(){return clock},destination:{},createGain:()=>node({gain:{...p}}),createBiquadFilter:()=>node({frequency:{value:0},Q:{value:0}}),
  createOscillator:()=>{const o=node({frequency:{value:0},start(t){o.from=t},stop(t){o.until=t}});oscs.push(o);return o}});}
 clickSound=()=>()=>{};setTimeout=()=>1;clearTimeout=()=>{};`);
// Every note must start inside its stroke and end by the time its string, stroke or chord is over.
const gaLate=run=>run(`(()=>{const {origin,spt,total,at}=gaRun,eps=1e-6;
 if(!oscs.length)return 'silent';
 for(let k=0;k<oscs.length;k+=4){
  const o=oscs[k],midi=Math.round(69+12*Math.log2(o.frequency.value/440)),tick=(o.from-origin)/spt;
  const pass=Math.floor((tick+eps)/total),inPass=tick-pass*total;
  const e=gaLine.events.filter(e=>e.notes.length&&e.at<=Math.max(inPass,pass?0:at)+eps).at(-1),n=e?.notes.find(n=>n.midi===midi);
  if(!n)return 'stray note '+midi+' at '+tick;
  const due=origin+(pass*total+e.at+n.len)*spt,s=gaLine.segments.find(s=>e.at>=s.start&&e.at<s.start+s.ticks);
  if(!(o.until>o.from))return 'empty note';
  if(o.until>due+eps)return 'ends '+(o.until-due)+'s late, '+e.token+' at '+e.at;
  if(o.until>origin+(pass*total+s.start+s.ticks)*spt+eps)return 'crosses into the next chord';
  for(let h=1;h<4;h++)if(oscs[k+h].from!==o.from||oscs[k+h].until!==o.until)return 'partials differ';
 }
 return ''})()`);
const gaRunFor=(run,seconds)=>{for(let t=0;t<seconds;t+=.05)run('clock+=.05;gaPump()');};

test('accompaniment: at any tempo, every scheduled note ends before the next stroke, rest or chord',()=>{
 const {run}=gaBoot();
 run("builder.items=[{chord:'C',beats:1.5},{chord:'G',beats:.5},{chord:'Am7',beats:3},{chord:'F',beats:1},{chord:'E7#9',beats:4}]");
 gaFakeAudio(run);
 for(const id of JSON.parse(run('JSON.stringify(Object.keys(gaPatterns))')))for(const bpm of [30,97,180,240]){
  run(`gaStop();gaS={id:'builder',transpose:0,bpm:${bpm},meter:null,from:0,to:null,sel:0,held:null,fresh:false};gaPrefs.pattern='${id}';gaPrefs.countIn=false;gaBuild();clock=0;oscs.length=0;gaStart(0,false)`);
  const seconds=run('gaLine.total*gaRun.spt');
  gaRunFor(run,seconds*1.3);
  assert.equal(gaLate(run),'',id+' '+bpm);
  // Pausing and resuming inside held notes keeps the same limits.
  run('gaPause();clock+=1;oscs.length=0;gaStart(gaAt,false)');gaRunFor(run,seconds);
  assert.equal(gaLate(run),'',id+' '+bpm+' resumed');
 }
 assert.equal(run('toasts.join()'),'');
});

test('accompaniment: Stop cancels notes that are scheduled but not yet sounding',()=>{
 const {run}=gaBoot();
 gaFakeAudio(run);
 run("gaS.id='manual';gaBuild();gaS.bpm=60;gaBuild();gaStart(0,false);clock=.07;gaPump()");
 assert.ok(run('oscs.some(o=>o.from>clock)'));
 run('gaStop()');
 assert.equal(run('oscs.filter(o=>o.from>clock&&o.until>o.from).length'),0);
});

test('accompaniment: a section that starts or ends between beats keeps its lengths and says what is added',()=>{
 const {run}=gaBoot();
 run("builder.items=[{chord:'C',beats:1.5}]");
 gaBuildOn(run,"gaS.id='builder';gaS.bpm=120");
 assert.equal(run('JSON.stringify([gaLine.segments[0].ticks,gaLine.total,gaLine.lead,gaLine.tail])'),'[18,24,0,6]');
 assert.match(run('gaccompanyPage()'),/rest of 0\.5 beat after the last chord so the metronome stays steady/);
 const clicks=gaRecord(run,5).filter(s=>s.click!==undefined).map(c=>c.when);
 assert.ok(clicks.length>8);
 clicks.slice(1).forEach((t,i)=>assert.ok(Math.abs(t-clicks[i]-.5)<1e-9,'the metronome is steady across repeats'));
 run('gaStop()');
 run("builder.items=[{chord:'C',beats:1.5},{chord:'G',beats:1.5}]");gaBuildOn(run,"gaS.id='builder';gaS.from=1");
 assert.equal(run('JSON.stringify([gaLine.segments[0].ticks,gaLine.lead,gaLine.tail])'),'[18,6,0]');
 run("uiLang='vi'");assert.match(run('gaccompanyPage()'),/0\.5 phách trước hợp âm đầu/);
 gaBuildOn(run,"gaS.id='manual'");assert.equal(run('gaLine.lead+gaLine.tail'),0);assert.doesNotMatch(run('gaccompanyPage()'),/khoảng nghỉ/);
});

test('accompaniment: hearing one chord plays the chord on screen, with Stop working until it ends',()=>{
 for(const [action,cancels] of [['gaStop()',true],["go('songs')",true],['gaStart(0)',true],['gaJump(0)',true],['timers.splice(0).forEach(t=>t.fn())',false]]){
  const {run,ctx}=gaBoot(),stop={},status={};
  ctx.document.querySelector=s=>s==='#ga-stop'?stop:s==='#gaStatus'?status:s==='#toast'?{classList:{add(){},remove(){}}}:s==='#app'?{}:null;
  run(`window.scrollTo=()=>{};globalThis.played=[];playNote=m=>played.push(m);audio=()=>({currentTime:0});clickSound=()=>()=>{};
   globalThis.timers=[];setTimeout=(fn,ms)=>{const t={fn,ms};timers.push(t);return t};clearTimeout=t=>{const i=timers.indexOf(t);if(i>=0)timers.splice(i,1)}`);
  gaBuildOn(run,"gaS.id='manual';gaS.sel=2");
  run('gaHearChord()');
  assert.equal(stop.disabled,false,'Stop is available');assert.equal(run('gaS.sel'),2);
  assert.doesNotMatch(run('gaccompanyPage()'),/id="ga-stop"[^>]*disabled/);
  // The strum's own timers are the short ones; run them, then look at what sounded.
  run('timers.filter(t=>t.ms<1000).forEach(t=>{t.fn();clearTimeout(t)})');
  assert.equal(run("played.join()===gaShapes.path[2].positions.map((f,s)=>f<0?null:gsOpen[s]+f).filter(m=>m!==null).join()"),true,'the third chord, not the first');
  run('played.length=0;gaHearChord()');
  run(action);
  if(cancels){run('timers.filter(t=>t.ms<300).forEach(t=>t.fn())');if(action!=='gaStart(0)')assert.equal(run('played.length'),0,action+' cancels pending notes');assert.equal(run('gaPreview'),null,action);}
  else{assert.equal(run('gaPreview'),null);assert.equal(stop.disabled,true,'idle again');assert.equal(status.textContent,'Ready.');}
  if(action==='gaStop()'){assert.equal(stop.disabled,true);assert.equal(run('gaS.sel'),2,'the chord stays on screen');}
 }
});

test('accompaniment: shapes selected or kept in Chord positions arrive as they are, place by place',()=>{
 const {run}=gaBoot();
 run("window.scrollTo=()=>{};gcSeq=[{pc:0,q:''},{pc:5,q:''},{pc:0,q:''},{pc:7,q:'7'}];page='gchords';gcTab='changes';gpSet('level','advanced');gpSet('same',false)");
 const pick=(step,nth)=>run(`gpStep=${step};{const list=gpRanked(),now=gpCurrent().plan.path[${step}];gpUse(gpId(list.filter(v=>v!==now)[${nth}]))}`);
 pick(1,0);run('gpStep=1;gpLock()');pick(0,0);pick(2,1);
 const shown=run('gpCurrent().plan.path.map(gpId).join(" ")');
 assert.notEqual(shown.split(' ')[0],shown.split(' ')[2],'one chord, two shapes');
 run('gaFromPositions();gaBuild()');
 assert.equal(run('gaShapes.path.map(gpId).join(" ")'),shown);
 // Keeping the same shape everywhere still honours what was shown.
 run("page='gchords';gpSet('same',true)");
 const same=run('gpCurrent().plan.path.map(gpId).join(" ")');
 run('gaFromPositions();gaBuild()');assert.equal(run('gaShapes.path.map(gpId).join(" ")'),same);
 // Back again, the hand-picked shapes are still picked.
 run('gaPositions()');assert.equal(run('page'),'gchords');assert.equal(run('gpCurrent().plan.path.map(gpId).join(" ")'),same);
 // Transposed chords get new shapes, and returning to the old key brings the held ones back.
 run('gaFromPositions();gaBuild();gaTranspose(2)');assert.equal(run('gaShapes.chords[0].label'),'D');assert.equal(run('gaShapes.path.every(Boolean)'),true);
 run('gaTranspose(-2)');assert.equal(run('gaShapes.path.map(gpId).join(" ")'),same);
 // A new choice made afterwards wins over what was carried over.
 run("gaSet('level','beginner')");assert.equal(run('gaS.held'),null);
});

test('accompaniment: going back to Chord positions keeps the chords and key being played',()=>{
 const songs=JSON.stringify([{...song('t1','Test song'),chart:'| D | A |'}]);
 const {run}=gaBoot({'fretlab-songbook-v1':songs});
 run("window.scrollTo=()=>{};render=()=>{};builderAdd(0);builderAdd(3)");
 const labels=()=>run('gpData().chords.map(c=>c.label).join()'),mine=()=>run('gaSong.chords.map(x=>x.c.label).join()');
 for(const [source,transpose] of [['manual',0],['manual',2],['picked',-1],['builder',3],['builder',0],['picked',0],['song:t1',0],['song:t1',2]]){
  run(`gaOpen('${source}');gaS.transpose=0;gaPrefs.chart='| Bm7 | E9 | Amaj7 |';page='gaccompany';gaBuild()`);
  for(let i=0;i<Math.abs(transpose);i++)run(`gaTranspose(${Math.sign(transpose)})`);
  const played=mine(),shift=run('gaS.transpose');
  run('gaPositions()');
  assert.equal(labels(),played,source+' '+transpose);
  run('gaFromPositions();gaBuild()');
  assert.equal(mine(),played,source+' '+transpose+' round trip');
  assert.equal(run('gaS.id'),source);assert.equal(run('gaS.transpose'),shift);
 }
 run("gaOpen('manual');gaPrefs.chart='| Bm7 | E9 |';page='gaccompany';gaBuild();gaPositions()");
 assert.equal(run('gpSource'),'sent');assert.equal(labels(),'Bm7,E9','not the chords picked in Chord positions');
});

test('accompaniment: a chord preview is silenced before the chord, key or shape on screen changes',()=>{
 const changes=['gaTranspose(2)','gaTranspose(-1)',"gaSet('level','advanced')","gaSet('power',true)","gaSet('meter','3')","gaSet('pattern','rockEighths')",
  'gaSetBeats(0,2)','gaResetBeats()','gaEdit(0)','gaResetPattern()','gaJump(0)',"gaSection('from','1')","gaSource('builder')",'gaTyped()','gaShapesChanged()'];
 for(const change of changes){
  const {run,ctx}=gaBoot(),stop={},status={},chart={value:'| A | D |'};
  ctx.document.querySelector=s=>s==='#ga-stop'?stop:s==='#gaStatus'?status:s==='#ga-chart'?chart:s==='#toast'?{classList:{add(){},remove(){}}}:s==='#app'?{}:null;
  run(`window.scrollTo=()=>{};globalThis.played=[];playNote=m=>played.push(m);audio=()=>({currentTime:0});clickSound=()=>()=>{};builderAdd(0);
   globalThis.timers=[];setTimeout=(fn,ms)=>{const t={fn,ms};timers.push(t);return t};clearTimeout=t=>{const i=timers.indexOf(t);if(i>=0)timers.splice(i,1)}`);
  gaBuildOn(run,"gaS.id='manual';gaPrefs.pattern='rockEighths';gaPrefs.chart='| E | C |';gaS.sel=0");
  run('gaHearChord();globalThis.silenced=0;noteVoices.add({stop(){silenced++}})');
  assert.ok(run('timers.filter(t=>t.ms<300).length')>0,'notes are waiting');
  run(change);
  run('timers.splice(0).forEach(t=>t.fn())');
  assert.equal(run('played.length'),0,change+' cancels the pending notes');
  assert.equal(run('silenced'),1,change+' stops what is sounding');
  assert.equal(run('gaPreview'),null,change);
  assert.equal(stop.disabled,true,change+' leaves Stop idle');
  assert.equal(status.textContent,'Ready.',change);
 }
});

// ---------- Phase 5A: address, history and restored choices ----------
// A browser history just large enough to follow: push, replace and an asynchronous back.
function navBoot(seed={},hash='',shared=null,session=new Map()){
 const tab=boot(seed,shared,session),{run,ctx}=tab,entries=[{hash,state:null}];let at=0,pending=0;
 ctx.location={get hash(){return entries[at].hash}};
 ctx.history={get state(){return entries[at].state},pushState(state,_,hash){entries.splice(at+1);entries.push({hash,state});at++},
  replaceState(state,_,hash){entries[at]={hash,state}},back(){pending--}};
 const move=step=>{at=Math.max(0,Math.min(entries.length-1,at+step));run('flPopState()')};
 const settle=()=>{while(pending){pending++;move(-1)}};
 run('flStart();render()');settle();
 return {...tab,session,entries,back(){move(-1);settle()},forward(){move(1);settle()},visit(hash){entries.splice(at+1);entries.push({hash,state:null});at++;run('flPopState()');settle()},do(code){const v=run(code);settle();return v},hash:()=>entries[at].hash};
}
test('navigation: Back and Forward walk pages, songs and workspaces, and never start sound',()=>{
 const t=navBoot(),{run}=t;
 t.do("go('basshub');go('fretboard');go('songs')");assert.equal(t.hash(),'#/bass/songs');
 t.do("globalThis.song=songAll()[0].id;openSong(song);chooseSongChord(1)");assert.equal(t.hash(),'#/bass/songs/'+run('song'));
 run("playNote=()=>{throw Error('sound')}");
 t.back();assert.equal(t.hash(),'#/bass/songs');assert.equal(run('songSelectedId'),null);
 t.back();assert.equal(run('page+inst'),'fretboardbass');
 t.back();assert.equal(run('page'),'basshub');
 t.back();assert.equal(run('page'),'today');
 t.forward();t.forward();t.forward();t.forward();assert.equal(run('songSelectedId'),run('song'),'Forward reopens the song');
 assert.equal(run('seqPlaying||songPlaying'),false);
 // The in-app "All songs" button steps back rather than adding a second list entry.
 const size=t.entries.length;t.do('songHome()');assert.equal(t.hash(),'#/bass/songs');assert.equal(t.entries.length,size);
 t.back();assert.equal(run('page'),'fretboard');
});
test('navigation: leaving a page through Back stops what it was playing',()=>{
 const t=navBoot(),{run}=t;
 t.do("go('guitarhub');go('gaccompany')");run("globalThis.stopped=0;noteVoices.add({stop(){stopped++}});gaState='playing'");
 t.back();assert.equal(run('page'),'guitarhub');assert.equal(run('gaState'),'stopped');assert.equal(run('stopped'),1);
});
test('navigation: the editor closes on Back and typed text is kept when the question is declined',()=>{
 const t=navBoot(),{run,ctx}=t;
 t.do("go('songs');editSong()");assert.match(t.hash(),/\/songs\/edit$/);
 t.back();assert.equal(run('songEditing'),false);
 t.do('editSong()');const field={value:'Draft',defaultValue:''};ctx.document.querySelectorAll=s=>s.includes('input')?[field]:[];
 run('globalThis.asked=0;uiConfirm=()=>{asked++;return false}');t.back();
 assert.equal(run('songEditing'),true);assert.equal(run('asked'),1);assert.match(t.hash(),/\/songs\/edit$/);
 run('uiConfirm=()=>true');t.back();assert.equal(run('songEditing'),false);assert.match(t.hash(),/\/songs$/);
});
test('navigation: invalid addresses, retired tools and deleted songs land somewhere safe',()=>{
 for(const [hash,page] of [['#/nowhere','today'],['#garbage','today'],['#/bass/__proto__','today'],['#/constructor/theory','theory'],['#/bass/songs/%E0%A4%A','today'],['#/guitar/solo','guitarhub'],['#/piano/fretboard','fretboard'],['#/guitar/songs/gone','songs']]){
  const t=navBoot({},hash);assert.equal(t.run('page'),page,hash);assert.equal(t.run('songSelectedId'),null,hash);
  assert.equal(t.hash(),t.run('flRoute()'),hash+' is corrected');assert.ok(t.app.innerHTML.length>100,hash);
 }
 assert.equal(navBoot({},'#/bass/theory').run('workspace+inst'),'bassbass');
});
test('navigation: reload restores the song, chord and practice choices without writing saved data',()=>{
 const session=new Map(),a=navBoot({},'',null,session);
 a.do("go('guitarhub');go('fretboard');setFret('root',0);setFret('scale','Major');setFret('view','shape')");
 a.do("go('songs');globalThis.song=songAll()[0].id;openSong(song);chooseSongChord(2)");a.run('flSaveSession()');
 const before=new Map(a.storage),b=navBoot({},a.hash(),a.storage,session);
 assert.equal(b.run('page+workspace+songActive'),'songsguitar2');assert.equal(b.run('songSelectedId'),a.run('song'));
 assert.equal(b.run('[root,scale,fretView].join()'),'0,Major,shape');assert.deepEqual([...b.storage],[...before],'reload writes nothing');
 // A new tab keeps the choices but opens the song list.
 const c=navBoot({},'',new Map(a.storage));assert.equal(c.run('page'),'today');assert.equal(c.run('[root,scale,fretView,songSelectedId].join()'),'0,Major,shape,');
});
test('navigation: typed accompaniment chords keep their key and chord after a reload',()=>{
 const session=new Map(),a=navBoot({},'',null,session);
 a.do("go('gaccompany')");a.run("gaPrefs.chart='| C | G | Am | F |';gaS.id='manual';gaSavePrefs();gaBuild();gaTranspose(2);gaJump(2);flSaveSession()");
 const b=navBoot({},a.hash(),a.storage,session);
 assert.equal(b.run('[gaS.id,gaS.transpose,gaS.sel,gaState].join()'),'manual,2,2,stopped');
});
test('navigation: damaged session data is ignored and one tab does not undo another tab',()=>{
 for(const raw of ['{bad','null','7','{"v":1,"pages":null}','{"v":1,"pages":{"fretboard":{"root":99,"scale":"__proto__","string":-3},"piano":7,"gchords":{"seq":"x","choices":{"__proto__":1}},"bassplay":{"id":{}},"theory":{"example":-1},"gaccompany":{"id":"song:gone","sel":-4}}}']){
  const {run}=boot({'fretlab-session-v1':raw},null,new Map([['fretlab-session-v1',raw]]));
  assert.equal(run("[root,scale,shapeString,gaS.id,thTab].join()"),'9,Minor pentatonic,0,,guide',raw);
  for(const fn of ['fretPage','pianoPage','gchordsPage','theoryPage','bsPage','gaccompanyPage'])assert.ok(run(fn+'()').length>100,raw+' '+fn);
 }
 const shared=new Map(),a=navBoot({},'',shared),b=navBoot({},'',shared,new Map());
 a.do("go('guitarhub');go('fretboard')");b.do("go('guitarhub');go('caged')");
 b.run("cgRoot=4;flSaveSession()");a.run("root=2;flSaveSession()");b.run('flSaveSession()');
 const pages=JSON.parse(shared.get('fretlab-session-v1')).pages;assert.equal(pages.fretboard.root,2);assert.equal(pages.caged.root,4);
 // An idle tab on the same page does not write its older choices back.
 const c=navBoot({},'#/guitar/fretboard',shared);a.run('root=5;flSaveSession()');c.run('flSaveSession()');
 assert.equal(JSON.parse(shared.get('fretlab-session-v1')).pages.fretboard.root,5);
});

// ---------- Phase 5A: chord input ----------
test('chord input: every unreadable symbol is named with a way to fix it, in English and Vietnamese',()=>{
 const {run}=boot();
 const why=(token,lang='en')=>run(`uiLang=${JSON.stringify(lang)};chordProblem(${JSON.stringify(token)})`);
 for(const [token,en,vi] of [['Bbmaj7#11',/not supported.*Bbm, Bb7/,/chưa được hỗ trợ/],['Hm',/type B/,/gõ B/],['am',/capital letter: Am/,/Viết hoa/],['maj7',/root note is missing.*Cmaj7/,/Thiếu nốt gốc/],['C,',/punctuation/,/dấu câu/],['C/H',/bass note from A to G/,/nốt bass/],['%',/sign is not read/,/không được đọc/],['xyz',/Not a chord name/,/không phải tên hợp âm/]]){
  assert.match(why(token),en,token);assert.match(why(token,'vi'),vi,token);
 }
 assert.equal(run("typedChordErrors('# Verse\\n[Chorus]\\nC  G | Hm | F\\nBbmaj7#11 Am').join()"),'Hm,Bbmaj7#11');
});
test('chord input: typed chords are refused with each mistake listed and nothing is saved or replaced',()=>{
 for(const [typed,save] of [['bsTyped','fretlab-bass-song-prefs-v1'],['paTyped','fretlab-accompany-v1'],['gaTyped','fretlab-guitar-accompany-v1']]){
  const {run,ctx,storage}=boot(),field={value:'C Am Hm Bbmaj7#11 G'},note={};
  ctx.document.querySelector=s=>s.endsWith('-chart')?field:s.endsWith('ChartError')?note:null;
  run(typed+'()');
  assert.match(note.textContent,/Hm: Notes are named A to G/,typed);assert.match(note.textContent,/Bbmaj7#11: This chord type is not supported/,typed);
  assert.equal(storage.get(save),undefined,typed);assert.equal(field.value,'C Am Hm Bbmaj7#11 G');
  field.value='   ';run(typed+'()');assert.match(note.textContent,/Type at least one chord/,typed);
 }
});
test('chord input: a mostly-chord line in a song is reported, and lyric lines are still lyrics',()=>{
 const {run}=boot();
 assert.equal(run("parseSongChart('C G Hm Am').warnings.join()"),'Hm');
 assert.equal(run("parseSongChart('| C | Qx |').warnings.join()"),'Qx');
 assert.equal(run("inspectSongSheet('C G Hm Am').issues.map(t=>t.raw).join()"),'Hm');
 for(const lyric of ['A cat ate A pie','Em ơi em đừng đi','Am I the one','A Bad Day','Đi em ơi','C is for cookie'])assert.equal(run(`parseSongChart(${JSON.stringify(lyric)}).warnings.length`),0,lyric);
 assert.match(run("bsRead('manual',{chart:'C Hm G',chartMeter:4,key:-1}).problem"),/Fix these chords first[^]*Hm:/);
 assert.equal(run("bsRead('manual',{chart:'C Hm G',chartMeter:4,key:-1}).chords.length"),0,'no chord is dropped or swapped');
});

// ---------- Phase 5A: ear training and small fixes ----------
test('ear training: answers open only after the question has sounded and score once',()=>{
 const {run}=boot();
 run("globalThis.timers=[];setTimeout=fn=>{timers.push(fn);return timers.length};clearTimeout=()=>{};audio=()=>({currentTime:0});playNote=()=>{};pianoStop=()=>{};page='ear';newEar()");
 const locked=()=>(run('earPage()').match(/class="answer [^"]*" onclick="earPick\(\d\)" disabled/g)||[]).length;
 assert.equal(locked(),4);run('earPick(earQ.answer)');assert.equal(run('earRun.total'),0);
 run('playEar()');assert.equal(locked(),4,'still locked while it sounds');
 run('timers.splice(0).forEach(f=>f())');assert.equal(locked(),0);
 run('earPick(earQ.answer);earPick(earQ.answer)');assert.equal(run('earRun.total'),1);assert.equal(run('data.ear.total'),1);
 run('timers.length=0;nextEar()');assert.equal(locked(),4,'the next question starts locked');
 // A timer left over from the previous question opens nothing.
 run('globalThis.old=timers.splice(0);newEar();old.forEach(f=>f())');assert.equal(locked(),4);
});
test('labels: bass positions say "fret", one-item steppers are hidden and counts are singular',()=>{
 const {run}=boot();
 const tiles=run("bsPage()");assert.match(tiles,/<small>[EADG] · fret \d+<\/small>/);assert.doesNotMatch(tiles,/<small>[EADG]\d+<\/small>/);
 assert.match(run("earMode='strings';newEar();earPage()"),/[EADG] string · [EADG]\d/);
 run("earMode='interval';newEar();earQ.step=1;earSelected=earQ.answer;earRun={correct:1,total:1}");
 const ear=run('earPage()');assert.match(ear,/Count 1 semitone up/);assert.match(ear,/out of 1 attempt</);
 const one=run("gcRoot=0;gcQuality='';gcLevel='beginner';gcBass='root';gcCurrent().list.length");
 assert.equal(run('gcChordView()').includes('Previous shape'),one>1);
 run("userSongs=[{id:'one',title:'One',artist:'',key:'C',bpm:80,beats:4,chart:'| C |'}];songSelectedId='one';songActive=0");
 assert.doesNotMatch(run('songDetailPage()'),/Previous chord/);
});

// ---------- Phase 5A: simpler fretboard, keyboard and tool pages ----------
test('fretboard: opens on one shape, and names, degrees and play order are chosen separately',()=>{
 const {run}=boot();
 assert.equal(run('[fretView,display,fretOrder].join()'),'shape,notes,true');
 let html=run('page="fretboard",fretPage()');assert.match(html,/order-badge/);assert.match(html,/Full neck/);assert.doesNotMatch(html,/fret-term/);
 run("setFret('degrees',true)");assert.equal(run('display'),'both');assert.match(run('fretPage()'),/fret-term/);
 run("setFret('names',false)");assert.equal(run('display'),'degrees');
 run("setFret('degrees',false)");assert.equal(run('display'),'dots');
 run("setFret('order',false);setFret('names',true)");assert.equal(run('display'),'notes');assert.doesNotMatch(run('fretPage()'),/order-badge/);
 // The full neck and every shape algorithm are unchanged.
 run("setFret('view','full')");assert.equal((run('fretboardHTML()').match(/class="shape-cell/g)||[]).length,21*run('tuning[inst].length'));
 const saved=new Map([['fretlab-session-v1','{"v":1,"pages":{"fretboard":{"view":"full","labels":"both","order":false}}}']]);
 assert.equal(boot({},saved).run('[fretView,display,fretOrder].join()'),'full,both,false');
});
test('piano: a phone keyboard holds the whole pattern in every key, and a chosen span still applies',()=>{
 const {run,ctx}=boot();ctx.window.innerWidth=360;
 for(let pc=0;pc<12;pc++)for(const mode of ['scale','chord']){
  run(`pianoMode=${JSON.stringify(mode)};pianoScale='Major';pianoQuality='maj7';pianoRoot=${60+pc};pianoInversion=0;pianoKeepRange()`);
  const [low,high]=run('pianoSpan()'),path=run('pianoPath()');
  assert.ok(path.every(m=>m>=low&&m<=high),mode+pc);assert.ok(high-low<=16,mode+pc+' stays about an octave');
  assert.ok(!run(`pianoBlack.has(pianoPC(${low}))||pianoBlack.has(pianoPC(${high}))`),'ends on white keys');
 }
 run('pianoSetRange(3)');assert.equal(run('pianoSpan().join()'),run('[pianoStart,pianoStart+36].join()'));
 run('pianoSetRange(0)');assert.equal(run('pianoFits()'),true);
 ctx.window.innerWidth=1366;assert.equal(run('pianoFits()'),false);
});
test('tool pages: at most three how-to steps in both languages under each title',()=>{
 const {run}=boot();
 for(const name of run('Object.keys(toolSteps)')){
  const steps=run(`toolSteps[${JSON.stringify(name)}]`);
  assert.ok(steps.length>=1&&steps.length<=3,name);
  assert.ok(steps.every(([en,vi])=>en&&vi&&en!==vi&&en.length<=70),name);
  assert.match(run(`page=${JSON.stringify(name)};heading('','Title','Long description')`),/<ol class="how-to">.*lang="en".*lang="vi"/,name);
 }
 assert.match(run("page='guitarhub';heading('','Guitar','Lead')"),/<p>Lead<\/p>/);
});
test('progressions: tempo and loop stay in view and the other sound settings are folded',()=>{
 const {run}=boot();run('builderAdd(0)');const html=run('builderPage()'),fold=html.indexOf('data-fold="builder-timing"');
 assert.ok(html.indexOf('id="builderBpm"')<fold);
 for(const id of ['builderMeter','builderInstrument','builderBeats'])assert.ok(html.indexOf('id="'+id+'"')>fold,id);
});
test('guitar accompaniment redraws in the chosen language and stops first',()=>{
 const {run,ctx}=boot();ctx.document.documentElement={};ctx.document.getElementById=()=>null;
 run("page='gaccompany';globalThis.calls=[];gaStop=()=>calls.push('stop');render=()=>calls.push('render');viApply=()=>{};setUiLanguage('vi')");
 assert.equal(run('calls.join()'),'stop,render');
});

// ---------- Phase 5A review fixes ----------
test('chord input: bare symbols beside bracketed ones are read or reported, never dropped',()=>{
 const {run}=boot();
 const read=text=>run(`(()=>{const c=bsTypedChords(${JSON.stringify(text)},4);return [c.chords.map(x=>x.raw).join(),c.unreadable.join()].join(';')})()`);
 assert.equal(read('[C] Am [G]'),'C,Am,G;');
 assert.equal(read('[C] Hm [G]').split(';')[1],'Hm');
 assert.equal(read('| [C] Am | [G] F |'),'C,Am,G,F;');
 assert.equal(read('[C] [Am] [G]'),'C,Am,G;');
 assert.equal(read('[Am G] F'),'Am,G,F;');
 assert.equal(read('[C maj7] Am'),'Cmaj7,Am;');
 assert.equal(read('# Verse\n[Verse]\n[C] Am'),'C,Am;');
 assert.equal(read('[C] hello [G]').split(';')[1],'hello');
 assert.match(run("bsTypedProblem(bsTypedChords('[C] Hm [G]',4),4,x=>x)"),/Hm:/);
 assert.equal(run("bsRead('manual',{chart:'[C] Am [G]',chartMeter:4,key:-1}).chords.map(c=>c.label).join()"),'C,Am,G');
 assert.match(run("bsRead('manual',{chart:'[C] Hm [G]',chartMeter:4,key:-1}).problem"),/Hm:/);
});
test('songs: practice tempo and beats per bar stay after a reload, without changing the song',()=>{
 const a=boot(),{run}=a;
 run("globalThis.song=songAll()[0];songSelect(song.id);document.querySelector=()=>({value:''});updateSongBpm(96);setSongBeat(3)");
 const id=run('song.id'),saved=[run('song.bpm'),run('song.beats')];
 const b=boot({},a.storage);b.run(`songSelect(${JSON.stringify(id)})`);
 assert.equal(b.run('[songBpm,songBeat].join()'),'96,3');
 assert.equal(b.run('[songCurrent().bpm,songCurrent().beats].join()'),saved.join());
 assert.equal(a.storage.has('fretlab-songbook-v1'),false,'the songbook is not rewritten');
 // A second tab that changes only the tempo keeps the beats chosen in the first.
 const c=boot({},a.storage);c.run(`songSelect(${JSON.stringify(id)});document.querySelector=()=>({value:''});updateSongBpm(70)`);
 b.run('songSelect(songSelectedId)');assert.equal(b.run('[songBpm,songBeat].join()'),'70,3');
 // Damaged values are ignored.
 const key='fretlab-song-practice-v1-'+id;
 for(const raw of ['{bad','null','{"bpm":9999,"beats":"x","base":1}']){const d=boot({[key]:raw});d.run(`songSelect(${JSON.stringify(id)})`);assert.equal(d.run('[songBpm,songBeat].join()'),saved.join(),raw);}
});
test('songs: an edited song uses its new saved tempo, not an older practice tempo',()=>{
 const song={id:'my-1',title:'T',chart:'| C | G |',bpm:80,beats:4},a=boot({'fretlab-songbook-v1':JSON.stringify([song])});
 a.run("songSelect('my-1');document.querySelector=()=>({value:''});updateSongBpm(96)");
 a.storage.set('fretlab-songbook-v1',JSON.stringify([{...song,bpm:120}]));
 const b=boot({},a.storage);b.run("songSelect('my-1')");assert.equal(b.run('songBpm'),120);
});
test('navigation: the chosen song chord comes back through Back and Forward, also after a reload',()=>{
 const session=new Map(),t=navBoot({},'',null,session),{run}=t;
 t.do("go('songs');globalThis.song=songAll()[0].id;openSong(song);chooseSongChord(3)");
 t.do('songHome()');t.forward();assert.equal(run('songSelectedId'),run('song'));assert.equal(run('songActive'),3,'after All songs and Forward');
 t.do("globalThis.other=songAll()[1].id;songHome();openSong(other);chooseSongChord(1)");
 const reloaded=navBoot({},t.hash(),t.storage,session);
 assert.equal(reloaded.run('songActive'),1);
 t.do('songHome()');t.back();
 t.do('openSong(song)');assert.equal(run('songActive'),0,'opening from the list still starts at the first chord');
});
test('navigation: the practice chord on the three play pages survives leaving and Back',()=>{
 for(const [p,prefix] of [['bassplay','bs'],['accompany','pa'],['gaccompany','ga']]){
  const t=navBoot(),{run}=t;
  t.do(`go('${p}')`);run(`${prefix}Build();${prefix}Jump(2)`);assert.equal(run(prefix+'S.sel'),2,p);
  t.do("go('theory')");t.back();assert.equal(run('page'),p);assert.equal(run(prefix+'S.sel'),2,p+' after Back');
  t.forward();t.back();assert.equal(run(prefix+'S.sel'),2,p+' after Forward and Back');
 }
});
test('navigation: Forward reopens the right song editor from saved text only',()=>{
 const song={id:'my-1',title:'Mine',chart:'| C | G |',bpm:80,beats:4},t=navBoot({'fretlab-songbook-v1':JSON.stringify([song])}),{run,ctx}=t;
 t.do("go('songs');openSong('my-1');editSong('my-1')");assert.match(t.hash(),/\/songs\/my-1\/edit$/);
 t.back();assert.equal(run('songEditing'),false);assert.equal(run('songSelectedId'),'my-1');
 t.forward();assert.equal(run('songEditing'),true);assert.equal(run('songEditId'),'my-1');assert.match(t.app.innerHTML,/\| C \| G \|/);
 // Discarding typed text and going Forward again shows the saved chart.
 const field={value:'| D |',defaultValue:'| C | G |'};ctx.document.querySelectorAll=s=>s.includes('input')?[field]:[];run('uiConfirm=()=>true');
 t.back();ctx.document.querySelectorAll=()=>[];t.forward();assert.equal(run('songEditId'),'my-1');assert.doesNotMatch(t.app.innerHTML,/\| D \|/);
 // A new song, also the import form, comes back as itself.
 t.back();t.do('songHome()');t.do('editSong()');t.back();t.forward();assert.equal(run('[songEditing,songEditId,songImportNew].join()'),'true,,false');
 t.back();t.do('openSongUrlImport()');t.back();t.forward();assert.equal(run('[songEditing,songEditId,songImportNew].join()'),'true,,true');
 // A reload stays in the editor; a deleted song falls back to the list.
 assert.equal(navBoot({'fretlab-songbook-v1':JSON.stringify([song])},'#/guitar/songs/my-1/edit').run('[songEditing,songEditId].join()'),'true,my-1');
 const gone=navBoot({},'#/guitar/songs/my-1/edit');assert.equal(gone.run('[page,songEditing,songSelectedId].join()'),'songs,false,');assert.equal(gone.hash(),'#/guitar/songs');
});
test('piano: an enabled octave button always moves the keyboard and a disabled one cannot, on phone and desktop',()=>{
 const {run,ctx}=boot();
 for(const width of [360,1366]){
  ctx.window.innerWidth=width;
  const stuck=run(`(()=>{const bad=[];pianoRender=()=>{};pianoStop=()=>{};
   const state=()=>[pianoSpan().join(),pianoRoot].join();
   for(const mode of ['scale','chord'])for(const quality of Object.keys(songQualities))for(let inversion=0;inversion<(mode==='chord'?songQualities[quality].ints.length:1);inversion++)
   for(let root=24;root<108;root++)for(const v of [-1,1]){
    pianoMode=mode;pianoScale='Major';pianoQuality=quality;pianoInversion=inversion;pianoRoot=root;pianoStart=48;pianoKeepRange();
    const before=state(),can=pianoCanShift(v);pianoShift(v);
    if(can===(before===state()))bad.push([mode,quality,inversion,root,v,can].join(' '));
   }return bad.slice(0,5)})()`);
  assert.equal(stuck.join(';'),'',String(width));
 }
 // C2 is the lowest octave: the lower button is off there.
 ctx.window.innerWidth=360;run("pianoMode='scale';pianoRoot=24;pianoStart=24;pianoKeepRange()");
 assert.match(run('pianoPage()'),/aria-label="Show lower octave" disabled/);
 run("pianoRoot=36;pianoKeepRange()");assert.doesNotMatch(run('pianoPage()'),/aria-label="Show lower octave" disabled/);
 run('pianoShift(-1)');assert.equal(run('pianoRoot'),24);
});
test('piano: a phone keyboard starts at the lowest note of an inversion, and says when to swipe',()=>{
 const {run,ctx}=boot();ctx.window.innerWidth=360;
 run("pianoMode='chord';pianoQuality='maj7';pianoRoot=60;pianoInversion=2;pianoKeepRange()");
 assert.equal(run('pianoSpan()[0]'),run('Math.min(...pianoPath())'));
 assert.match(run('pianoPage()'),/id="pianoSwipe" hidden>This pattern is wider than your screen/);
 const box={scrollWidth:400,clientWidth:300},hint={hidden:true};ctx.document.querySelector=s=>s==='#pianoScroll'?box:s==='#pianoSwipe'?hint:null;
 run('pianoScrollHint()');assert.equal(hint.hidden,false);
 box.scrollWidth=300;run('pianoScrollHint()');assert.equal(hint.hidden,true);
 assert.ok(run("viTranslate('This pattern is wider than your screen. Swipe the keyboard sideways to see every numbered key.')").startsWith('Mẫu'));
});

test('Home lists beginner problems whose suggestions open the right tool, instrument and tab',()=>{
 const {run}=boot();
 const count=run('helpProblems.length');assert.ok(count>=8);
 const home=run('home()');assert.match(home,/What are you stuck on\?/);assert.equal(run('helpProblems.filter(([id])=>helpArt[id]).length'),count);assert.equal(home.split('class="help-art" aria-hidden="true"').length-1,count);assert.doesNotMatch(home,/<details[^>]* open/);
 for(let i=0;i<count;i++)for(let n=0;n<run(`helpProblems[${i}][2].length`);n++){
  const [w,p,text,tab]=JSON.parse(run(`JSON.stringify(helpProblems[${i}][2][${n}])`));
  run(`go('today');helpGo(${i},${n})`);assert.equal(run('page'),p,i+':'+n);
  if(w)assert.equal(run('workspace'),w,i+':'+n);
  if(tab)assert.equal(run(p==='gchords'?'gcTab':'cpTab'),tab,i+':'+n);
  for(const s of [run(`helpProblems[${i}][1]`),text])assert.notEqual(run(`uiLang='vi',viTranslate(${JSON.stringify(s)})`),s,s);
  run("uiLang='en'");
 }
});

test('every Home shortcut to a Piano Companion tab is still there after a reload, keeping newer choices',()=>{
 const found=JSON.parse(boot().run("JSON.stringify(helpProblems.flatMap(([,,tools],i)=>tools.flatMap(([,p,,tab],n)=>p==='companion'?[[i,n,tab]]:[])))"));
 assert.equal(found.length,3);
 for(const [i,n,tab] of found){
  const old=tab==='voicing'?'finder':'voicing';
  const {shared,a,b}=twoTabs({'fretlab-companion-v1':JSON.stringify({tab:old})});
  b.run('cpRender=()=>{};cpSet(()=>{cpRoot=4})');
  a.run(`helpGo(${i},${n})`);
  assert.equal(a.run('page+" "+cpTab'),'companion '+tab);
  assert.equal(boot({},shared).run('cpTab+" "+cpRoot'),tab+' 4',tab+' after reload');
 }
});
test('the octave label on root and right-hand piano keys is readable',()=>{
 const read=f=>fs.readFileSync(path.join(root,f),'utf8');
 const lum=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=.03928?c/12.92:((c+.055)/1.055)**2.4).reduce((s,c,i)=>s+c*[.2126,.7152,.0722][i],0);
 const [ink,rootKey]=['--key-ink','--key-root'].map(v=>read('style.css').match(new RegExp(v+':(#[0-9a-f]{6})'))[1]);
 assert.ok((lum(rootKey)+.05)/(lum(ink)+.05)>=4.5);
 for(const [file,selector] of [['style.css','.piano-root-key .piano-octave'],['companion.css','.cp-content .piano-key.cp-rh .piano-octave,.cp-content .piano-key.cp-moved .piano-octave'],['accompaniment.css','.pa-content .piano-key.pa-rh .piano-octave']])
  assert.ok(read(file).includes(selector+'{color:var(--key-ink)}'),file);
});

test('the phone bar has a Home button that returns to the problem list from any page',()=>{
 const {run,app}=boot();
 const bar=()=>app.innerHTML.slice(app.innerHTML.indexOf('class="mobilebar"'));
 for(const p of ['basshub','piano','gchords','songs','theory','today']){
  run(`go('${p}')`);
  assert.match(bar(),/^class="mobilebar"[^>]*><button type="button" class="(on)?" onclick="go\('today'\)"[^>]*><svg[^]*?<span>Home<\/span><\/button>/,p);
  assert.equal(/^[^]*?<button type="button" class="on"[^>]*go\('today'\)[^>]*aria-current="page"/.test(bar()),p==='today',p);
 }
 assert.equal(run("uiLang='vi',viTranslate('Home')"),'Trang chủ');
});

test('piano settings sit above the keyboard, with keyboard shortcuts help below it',()=>{
 const {run}=boot();
 for(const mode of ['scale','chord','free']){
  run(`page='piano';pianoMode='${mode}'`);const html=run('pianoPage()'),at=text=>html.indexOf(text);
  assert.ok(at('data-fold="piano-more"')>-1&&at('data-fold="piano-more"')<at('id="pianoScroll"'),mode);
  assert.ok(at('id="pianoTempo"')<at('id="pianoScroll"')&&at('data-fold="piano-keys"')>at('id="pianoScroll"'),mode);
 }
});

test('the sidebar starts with a Home button too',()=>{
 const {run,app}=boot();
 for(const p of ['pianohub','gchords','today']){
  run(`go('${p}')`);
  const nav=app.innerHTML.match(/<nav class="nav"[^>]*>([^]*?)<\/nav>/)[1];
  assert.match(nav,/^<button type="button" class="(on)?" onclick="go\('today'\)"[^>]*><svg[^]*?<span>Home<\/span><\/button><button/,p);
  assert.equal(/^<button type="button" class="on"[^>]*aria-current="page"/.test(nav),p==='today',p);
 }
});

test('keys outside the chosen scale or chord are dimmed, and Free play dims nothing',()=>{
 const {run}=boot();
 const keys=()=>[...run('pianoKeys()').matchAll(/class="piano-key ([^"]*)"[^>]*data-piano-midi="(\d+)"/g)].map(m=>[m[1].split(' ').includes('piano-off-key'),Number(m[2])]);
 for(const mode of ['scale','chord'])for(let pc=0;pc<12;pc++){
  run(`page='piano';pianoMode='${mode}';pianoRoot=${60+pc}`);
  const inside=new Set(JSON.parse(run('JSON.stringify(pianoDef().ints.map(v=>(pianoRoot+v)%12))')));
  for(const [off,m] of keys())assert.equal(off,!inside.has(m%12),mode+' '+pc+' '+m);
 }
 run("pianoMode='free'");assert.ok(keys().every(([off])=>!off));
});

test('labels on dimmed piano keys keep at least 4.5:1 contrast',()=>{
 const css=fs.readFileSync(path.join(root,'style.css'),'utf8');
 assert.doesNotMatch(css,/piano-off-key[^{}]*\{[^}]*(filter|opacity:\.)/);
 const lum=hex=>[0,1,2].map(i=>parseInt(hex.length===4?hex[i+1]+hex[i+1]:hex.slice(1+i*2,3+i*2),16)/255).map(c=>c<=.03928?c/12.92:((c+.055)/1.055)**2.4).reduce((s,c,i)=>s+c*[.2126,.7152,.0722][i],0);
 const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 for(const key of ['white','black']){
  const rest='.piano-'+key+'.piano-off-key:not(.piano-sounding):not(:active)',rule=selector=>css.slice(css.indexOf(selector+'{')+selector.length+1).split('}')[0];
  const text=rule(rest).match(/(?:^|;)color:(#[0-9a-f]{3,6})/)[1];
  for(const selector of [rest,rest+':hover'])assert.ok(ratio(text,rule(selector).match(/background:(#[0-9a-f]{3,6})/)[1])>=4.5,selector);
 }
});
test('colour themes: only known names are applied or saved, and every theme has a button',()=>{
 assert.equal(boot({'fretlab-theme-v1':'__proto__'}).run('flTheme'),'violet');
 const {run,storage}=boot({'fretlab-theme-v1':'forest'});
 assert.equal(run('flTheme'),'forest');
 run("setTheme('constructor')");assert.equal(run('flTheme'),'forest');
 run("setTheme('rose')");assert.equal(storage.get('fretlab-theme-v1'),'rose');
 const html=run('themePicker()');for(const id of ['violet','rose','forest','amber'])assert.ok(html.includes(`data-theme-pick="${id}"`),id);
});
test('smooth changes shows every chord of the progression with its diagram at once',()=>{
 const {run}=boot();
 run("window.scrollTo=()=>{};gcSeq=[{pc:0,q:''},{pc:9,q:'m'},{pc:5,q:''},{pc:7,q:''},{pc:2,q:'m'}];page='gchords';gcTab='changes';gpSource='mine';gpStep=2");
 const html=run('gcChangesView()'),sheet=html.slice(html.indexOf('class="gp-sheet"'),html.indexOf('gs-stepper'));
 assert.equal((sheet.match(/class="gp-chord[ "]/g)||[]).length,5);
 assert.equal((sheet.match(/class="gs-diagram"/g)||[]).length,5);
 assert.equal((sheet.match(/aria-pressed="true"/g)||[]).length,1);
});
// A small cascade for class selectors, enough to know what colour a fretboard note is painted.
// Rules inside @media and rules with states or attributes are left out: they do not paint a resting note.
function fretStyles(theme){
 const index=fs.readFileSync(path.join(root,'index.html'),'utf8'),rules=[],vars={};
 for(const [,file] of index.matchAll(/<link rel="stylesheet" href="([^"?]+)/g)){
  const css=fs.readFileSync(path.join(root,file),'utf8').replace(/\/\*[\s\S]*?\*\//g,'').replace(/@[^{}]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g,'');
  for(const [,list,body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))for(const selector of list.split(',').map(s=>s.trim())){
   if(selector===':root'||selector===`:root[data-theme=${theme}]`)for(const [,k,v] of body.matchAll(/(--[\w-]+):([^;]+)/g))vars[k]=v.trim();
   else rules.push({selector,body,order:rules.length});
  }
 }
 const compound=/^(\*|(?:\.[\w-]+|:not\(\.[\w-]+\))+)$/;
 const fits=(part,classes)=>part==='*'||[...part.matchAll(/(:not\()?\.([\w-]+)\)?/g)].every(([,not,c])=>classes.includes(c)!==!!not);
 const matches=(parts,chain)=>{if(!fits(parts.at(-1),chain.at(-1)))return false;let i=chain.length-2;for(let p=parts.length-2;p>=0;p--,i--){while(i>=0&&!fits(parts[p],chain[i]))i--;if(i<0)return false}return true};
 const usable=rules.map(r=>({...r,parts:r.selector.split(/\s+/)})).filter(r=>r.parts.every(p=>compound.test(p))).map(r=>({...r,weight:(r.selector.match(/\.[\w-]+/g)||[]).length}));
 const value=v=>{const m=/^var\((--[\w-]+)\)/.exec(v);if(m)return value(vars[m[1]]);const hex=/^#([0-9a-f]{6}|[0-9a-f]{3})\b/i.exec(v);return hex?'#'+(hex[1].length===3?[...hex[1]].map(c=>c+c).join(''):hex[1]):v};
 const declared=(chain,name)=>{let found;for(const r of usable.filter(r=>matches(r.parts,chain)).sort((a,b)=>a.weight-b.weight||a.order-b.order))for(const d of r.body.split(';')){const i=d.indexOf(':'),k=d.slice(0,i).trim();if(k===name||name==='background'&&k==='background-color')found=d.slice(i+1).trim()}return found};
 return {value,declared,vars};
}
const contrast=(a,b)=>{const lum=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=.03928?c/12.92:((c+.055)/1.055)**2.4).reduce((s,c,i)=>s+c*[.2126,.7152,.0722][i],0);return (Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05)};
for(const theme of ['violet','rose','forest','amber'])test(`fretboard notes keep their role colour and 4.5:1 text in the ${theme} theme`,()=>{
 const {value,declared,vars}=fretStyles(theme);
 const paint=(page,fret,inner)=>{
  const chain=[['app'],[page],['bf-neck'],['bf-fret',...fret],[inner]],bg=value(declared(chain,'background'));
  const color=el=>{const own=declared(el,'color');return own&&own!=='inherit'?value(own):el.length>1?color(el.slice(0,-1)):value(vars['--txt'])};
  return {bg,texts:[color(chain),...['strong','small'].map(()=>color([...chain,[]]))]};
 };
 // Role, then the fill it must have. The editor marks notes without .on; the guides and Play Along add it.
 const roles=[['root','--accent'],['chord','--mint'],['scale','--scale'],['passing',null]];
 for(const on of [[],['on']])for(const [role,fill] of roles){
  const got=paint('bfe-work',[...on,role],'bf-dot'),what=`${theme} ${role} ${on}`;
  assert.equal(got.bg,fill?value(vars[fill]):'#c9cede',what);
  for(const text of got.texts)assert.ok(contrast(text,got.bg)>=4.5,`${what}: ${text} on ${got.bg}`);
 }
 for(const [page,cls] of [['bs-neck',['on','chord','bf-target']],['bfg-page',['on','chord','bfg-target']],['bfg-example',['on','root','bfg-sample-target']]]){
  const got=paint(page,cls,'bf-dot');assert.equal(got.bg,value(vars['--warn']),theme+' target '+page);
  for(const text of got.texts)assert.ok(contrast(text,got.bg)>=4.5,theme+' target '+page);
 }
 // A target ring with no note of its own stays in the warning colour.
 const ring=paint('bs-neck',['bs-target'],'bs-ring');
 for(const text of ring.texts){assert.equal(text,value(vars['--warn']),theme+' ring');assert.ok(contrast(text,value(vars['--card']))>=4.5,theme+' ring')}
 // Only unused frets are dimmed, and their names stay readable.
 for(const page of ['bfg-page','bfg-example']){
  const got=paint(page,[],'bf-ghost');assert.equal(got.texts[0],value(vars['--muted']),theme+' ghost');assert.ok(contrast(got.texts[0],got.bg)>=4.5,theme+' ghost');
 }
});
test('a resize before app.js has loaded does not throw',()=>{
 const listeners=[];
 const ctx=vm.createContext({console,window:{innerWidth:390,addEventListener:(type,fn)=>{if(type==='resize')listeners.push(fn)}},document:{querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},getElementById(){return null}},localStorage:{getItem:()=>null,setItem(){}},setTimeout,clearTimeout,structuredClone,URL});
 const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
 for(const [,file] of index.matchAll(/<script src="([^"?]+)/g)){
  if(file==='app.js')break;
  vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
 }
 assert.ok(listeners.length>=3);for(const fn of listeners)fn();
});
const gaParts=html=>({sheet:html.slice(html.indexOf('class="ga-sheet"'),html.indexOf('id="gaLyrics"')),words:html.slice(html.indexOf('id="gaLyrics"'),html.indexOf('id="gaStage"'))});
test('accompaniment shows each chord shape once, then the whole song with its chords and words',()=>{
 const {run}=gaBoot();
 run("window.scrollTo=()=>{};gaOpen('song:grace');gaBuild()");
 const {sheet,words}=gaParts(run('gaccompanyPage()'));
 const count=run('gaSong.chords.length'),shapes=run("new Set(gaShapes.chords.map((c,i)=>c.label+'|'+gaShapes.path[i]?.positions.join(','))).size");
 assert.ok(shapes<count);
 assert.equal((sheet.match(/data-ga-shape="/g)||[]).length,shapes);
 assert.equal((sheet.match(/class="gs-diagram"/g)||[]).length,shapes);
 // Every place in the song keeps its own chord button, in playing order, beside the words.
 assert.deepEqual([...words.matchAll(/data-ga-chord="(\d+)"/g)].map(m=>Number(m[1])),[...Array(count).keys()]);
 assert.match(words,/Amazing/);
 for(const part of [sheet,words]){
  assert.equal((part.match(/aria-current="true"/g)||[]).length,1);
  assert.equal((part.match(/ ga-next"/g)||[]).length,1);
 }
 assert.doesNotMatch(run('gaStage(0)'),/gs-diagram/);
});
test('accompaniment lists typed chords without words and escapes the words of a saved song',()=>{
 const {run}=gaBoot();
 run("window.scrollTo=()=>{};gaOpen('manual');gaPrefs.chart='| C | G | C | G |';gaBuild()");
 let parts=gaParts(run('gaccompanyPage()'));
 assert.equal((parts.sheet.match(/data-ga-shape="/g)||[]).length,2);
 assert.equal((parts.words.match(/data-ga-chord="/g)||[]).length,4);
 run("userSongs.push({id:'x',title:'X',artist:'',key:'C',bpm:80,beats:4,chart:'# <b>V</b>\\n[C]<img src=x onerror=1> words [G]more'});gaOpen('song:x');gaBuild()");
 parts=gaParts(run('gaccompanyPage()'));
 assert.doesNotMatch(parts.words,/<img|<b>V/);
 assert.match(parts.words,/&lt;img/);
});
test('tapping a chord card goes to its next place in the song, inside the practice range',()=>{
 const {run}=gaBoot();
 run("window.scrollTo=()=>{};gaOpen('manual');gaPrefs.chart='| C | G | C | G | C |';page='gaccompany';gaBuild();gaccompanyPage()");
 run('var jumped=[];gaJump=i=>{jumped.push(i);gaS.sel=i}');
 run('gaJumpCard(1);gaS.sel=2;gaJumpCard(1);gaS.sel=4;gaJumpCard(1);gaS.from=2;gaS.to=4;gaBuild();gaS.sel=4;gaJumpCard(1)');
 assert.equal(run("jumped.join()"),'1,3,1,3');
});
// Just enough of the page to see what Guitar Accompaniment patches and what it redraws.
function gaDom(t){
 const view={},cards=[],shapes=[],stage={dataset:{},innerHTML:''},other={textContent:'',focus(){}};let page='';
 Object.defineProperty(view,'innerHTML',{get:()=>page,set(html){
  page=html;cards.length=0;shapes.length=0;
  for(const [,cls,kind,i,current] of html.matchAll(/<button type="button" class="((?:gp-chord|song-chord-chip)[^"]*)" data-ga-(chord|shape)="(\d+)"( aria-current="true")?/g)){
   const classes=new Set(cls.split(' ')),attrs=current?{'aria-current':'true'}:{};
   (kind==='chord'?cards:shapes).push({classes,attrs,dataset:kind==='chord'?{gaChord:i}:{gaShape:i},classList:{toggle:(c,on)=>{classes[on?'add':'delete'](c)},add:c=>classes.add(c),remove:c=>classes.delete(c)},setAttribute:(k,v)=>{attrs[k]=v},removeAttribute:k=>{delete attrs[k]},scrollIntoView(){}});
  }
  const m=/id="gaStage" data-n="(\d+)">([\s\S]*)<\/section><div class="bs-bar">/.exec(html);stage.dataset.n=m[1];stage.innerHTML=m[2];
 }});
 t.ctx.document.querySelector=s=>s==='#view'?view:s==='#gaStage'?stage:s==='#app'?t.app:['#ga-play','#ga-stop','#gaStatus'].includes(s)?other:null;
 t.ctx.document.querySelectorAll=s=>s==='[data-ga-chord]'?cards:s==='[data-ga-shape]'?shapes:[];
 const marked=c=>cards.map((x,i)=>x.classes.has(c)?i:-1).filter(i=>i>=0);
 return {view,stage,shapes:()=>{const of=c=>shapes.map((x,i)=>x.classes.has(c)?i:-1).filter(i=>i>=0);return {active:of('active'),next:of('ga-next'),outside:of('bs-outside')}},seen:()=>({active:marked('active'),next:marked('ga-next'),outside:marked('bs-outside'),current:cards.map((x,i)=>x.attrs['aria-current']?i:-1).filter(i=>i>=0),grid:/<p class="small">([A-G][^ <]*) · /.exec(stage.innerHTML)?.[1]})};
}
for(const playing of [false,true])test(`accompaniment: tapping a chord outside the practice range redraws cards and rhythm grid while ${playing?'playing':'stopped'}`,()=>{
 // Each target is tried from a range that starts on the same segment number as the target lands on, and one that does not.
 for(const [from,to,target,next] of [[1,2,0,1],[1,2,3,0],[2,3,0,1],[2,3,1,2]]){
  const t=gaBoot(),dom=gaDom(t);gaFakeAudio(t.run);
  t.run("window.scrollTo=()=>{};toast=()=>{};gaOpen('manual');gaPrefs.chart='| C | G | Am | F |';gaPrefs.countIn=false;page='gaccompany';gaRender()");
  t.run(`gaSection('from',${from});gaSection('to',${to})`);
  assert.deepEqual(dom.seen().outside,[0,1,2,3].filter(i=>i<from||i>to));
  if(playing)t.run('gaStart()');
  t.run(`gaJump(${target})`);
  const what=`range ${from}-${to}, tap ${target}`,label=['C','G','Am','F'][target];
  assert.deepEqual(dom.seen(),{active:[target],next:[next],outside:[],current:[target],grid:label},what);
  assert.equal(t.run('gaState'),playing?'playing':'stopped',what);
  assert.deepEqual(dom.shapes(),{active:[target],next:[next],outside:[]},what);
  assert.equal(t.run('gaS.from+"/"+gaS.to'),'0/null',what);
  // What plays is what is drawn: the run starts on the tapped chord, with the shape on its card.
  if(playing)assert.equal(t.run('gaLine.segments[gaSegmentAt(gaRun.at)].chord'),target,what);
  assert.equal(t.run(`gaShapes.chords[${target}].label`),label,what);
  assert.ok(dom.view.innerHTML.includes(t.run(`gsDiagram(gaShapes.chords[${target}],gaShapes.path[${target}])`)),what);
 }
});
for(const playing of [false,true])test(`tapping one chord card again and again walks through its places, then wraps, while ${playing?'playing':'stopped'}`,()=>{
 const t=gaBoot(),dom=gaDom(t);gaFakeAudio(t.run);
 t.run("window.scrollTo=()=>{};toast=()=>{};gaOpen('manual');gaPrefs.chart='| C | G | C | G | C |';gaPrefs.countIn=false;page='gaccompany';gaRender()");
 if(playing)t.run('gaStart()');
 const tap=()=>{t.run('gaJumpCard(0)');return t.run('gaS.sel')};
 assert.deepEqual([tap(),tap(),tap(),tap()],[2,4,0,2]);
 assert.equal(t.run('gaState'),playing?'playing':'stopped');
 assert.deepEqual(dom.seen().active,[2]);
 // Inside a practice range only its places are visited.
 t.run("gaStop();gaSection('from',1);gaSection('to',4)");if(playing)t.run('gaStart()');
 assert.deepEqual([tap(),tap(),tap()],[2,4,2]);
});
test('power chords keep the written names in the words sheet and on separate cards',()=>{
 const {run}=gaBoot();
 run("window.scrollTo=()=>{};gaOpen('manual');gaPrefs.chart='| C | Cm | C5 | C |';gaPrefs.pattern=Object.keys(gaPatterns).find(k=>gaPatterns[k].power);gaPrefs.power=true;gaBuild()");
 const {sheet,words}=gaParts(run('gaccompanyPage()'));
 const names=(html,re)=>[...html.matchAll(re)].map(m=>m[1]);
 assert.deepEqual(names(words,/data-ga-chord="\d+"[^>]*>([^<]*)</g),['C → C5','Cm → C5','C5','C → C5']);
 assert.deepEqual(names(sheet,/<b>([^<]*)<\/b>/g),['C → C5','Cm → C5','C5']);
});
test('a song capo keeps guitar shapes, raises what sounds, and gives bass and piano the sounding chords',()=>{
 const {run,storage}=gaBoot();
 run("window.scrollTo=()=>{};userSongs.push({id:'cp',title:'Capo',artist:'',key:'C',bpm:80,beats:4,chart:'| C | Am | F | G |'});saveSongCapo('cp',3);gaOpen('song:cp');gaBuild()");
 assert.equal(storage['fretlab-song-capo-v1-cp']??run("localStorage.getItem('fretlab-song-capo-v1-cp')"),'3');
 const names=code=>run(code+".chords.map(x=>x.label).join(' ')");
 assert.equal(names('gaSong'),'C Am F G');
 assert.equal(names("bsRead('song:cp',{})"),'E♭ Cm A♭ B♭');
 run("var heard=[];playNote=m=>heard.push(m);gaVoice(gaLine.events[0],1,0)");
 assert.deepEqual(run('heard.slice()'),run('gaLine.events[0].notes.map(n=>n.midi+3)'));
 run("songSelect('cp');setSongInstrument('guitar')");
 assert.equal(run('songCurrentChord().label'),'C');
 run("songInstrument='piano'");
 assert.equal(run('songCurrentChord().label'),'E♭');
 run("saveSongCapo('cp',99);saveSongCapo('cp',-1)");assert.equal(run("loadSongCapo('cp')"),3);
 run("saveSongCapo('cp',0)");assert.equal(names("bsRead('song:cp',{})"),'C Am F G');
});
// Two tabs on one storage: `b` has the song open, `a` changes its capo.
function capoTabs(){
 const storage=new Map(),song="userSongs.push({id:'cp',title:'Capo',artist:'',key:'C',bpm:80,beats:4,chart:'| C | Am | F | G |'})";
 const a=boot({},storage),b=boot({},storage);
 a.run(song);b.run(song);
 b.run("render=()=>{globalThis.renders=(globalThis.renders||0)+1};cancelAnimationFrame=()=>{};toast=()=>{};window.scrollTo=()=>{}");
 gaFakeAudio(b.run);
 return {a,b,storage,hear:storageListener(b)};
}
const capoViews={
 gaccompany:{open:"gaOpen('song:cp');gaBuild();gaS.from=1;gaS.to=2;gaS.sel=2;gaBuild()",play:'gaToggle()',state:'gaState',kept:"[gaS.from,gaS.to,gaS.sel].join()",shown:"gaSong.capo+':'+gaSong.chords.map(x=>x.label).join(' ')",with:'3:C Am F G',without:'0:C Am F G'},
 bassplay:{open:"bsOpen('song:cp');bsBuild();bsS.from=1;bsS.to=2;bsS.sel=2;bsBuild()",play:'bsToggle()',state:'bsState',kept:"[bsS.from,bsS.to,bsS.sel].join()",shown:"bsSong.chords.map(x=>x.label).join(' ')",with:'E♭ Cm A♭ B♭',without:'C Am F G'},
 accompany:{open:"paOpen('song:cp');paBuild();paS.from=1;paS.to=2;paS.sel=2;paBuild()",play:'paToggle()',state:'paState',kept:"[paS.from,paS.to,paS.sel].join()",shown:"paSong.chords.map(x=>x.label).join(' ')",with:'E♭ Cm A♭ B♭',without:'C Am F G'},
};
for(const [name,v] of Object.entries(capoViews))test(`a capo changed or removed in another tab stops and refreshes ${name}, keeping range, selection and saved data`,()=>{
 const {a,b,storage,hear}=capoTabs(),key='fretlab-song-capo-v1-cp';
 b.run(`page='${name}';${v.open}`);
 assert.equal(b.run(v.shown),v.without);
 for(const [capo,want] of [[3,v.with],[0,v.without]]){
  b.run(v.play);assert.equal(b.run(v.state),'playing');
  a.run(`saveSongCapo('cp',${capo})`);
  const saved=JSON.stringify([...storage]);
  hear(key);
  assert.equal(b.run(v.state),'stopped');
  assert.equal(b.run(v.shown),want);
  assert.equal(b.run(v.kept),'1,2,2');
  assert.equal(JSON.stringify([...storage]),saved);
 }
 // A capo saved for a different song leaves this one playing.
 b.run(v.play);a.run("saveSongCapo('other',5)");hear('fretlab-song-capo-v1-other');
 assert.equal(b.run(v.state),'playing');
});
test('the open song page stops and redraws only for its own capo changed in another tab',()=>{
 const {a,b,hear}=capoTabs();
 b.run("page='songs';songSelect('cp');songSelectedId='cp';setSongInstrument('piano');songActive=2;renders=0;songPlaying=true");
 a.run("saveSongCapo('cp',3)");hear('fretlab-song-capo-v1-cp');
 assert.deepEqual([b.run('songPlaying'),b.run('renders'),b.run('songActive'),b.run('songCurrentChord().label')],[false,1,2,'A♭']);
 b.run('songPlaying=true');hear('fretlab-song-capo-v1-other');
 assert.deepEqual([b.run('songPlaying'),b.run('renders')],[true,1]);
});
