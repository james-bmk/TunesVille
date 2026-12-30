'use strict';
// Where you are, kept in the address so Back, Forward and reload work, and the practice choices worth
// keeping after a reload. Nothing here starts sound. The address and stored values are untrusted.
const flSessionKey='fretlab-session-v1';
const flInt=(v,min,max,fallback)=>Number.isInteger(v)&&v>=min&&v<=max?v:fallback;
const flOne=(v,list,fallback)=>list.includes(v)?v:fallback;

// ---------- Practice choices, one section per page ----------
// Pages that already save their own state (Progressions, Piano Companion, Bass Fill, patterns) are not repeated.
function flPlayerChoices(s,extra){
 return {
  get:()=>({id:s().id,transpose:s().transpose,meter:s().meter,from:s().from,to:s().to,sel:s().sel,...(extra?{side:s().side}:{})}),
  set(v){
   const t=s(),id=typeof v.id==='string'&&v.id.length<=140?v.id:'';
   // A song that has been deleted since is not asked for again; the page falls back to its usual source.
   if(id==='builder'||id==='manual'||id==='picked'||(id.startsWith('song:')&&songAll().some(x=>'song:'+x.id===id)))t.id=id;else return;
   t.transpose=flInt(v.transpose,-11,11,0);t.meter=bsMeters.includes(v.meter)?v.meter:null;
   t.from=flInt(v.from,0,999,0);t.to=flInt(v.to,0,999,null);t.sel=flInt(v.sel,0,999,0);
   if(extra)t.side=flOne(v.side,['a','b'],'a');
   t.fresh=true;
  }
 };
}
const flSections={
 fretboard:{
  get:()=>({root,scale,view:fretView,string:shapeString,variant:shapeVariant,start:shapeStart,labels:display,order:fretOrder,bpm:shapeBpm}),
  set(v){
   root=flInt(v.root,0,11,root);if(flOwn(scales,v.scale))scale=v.scale;
   fretView=flOne(v.view,['shape','full'],fretView);shapeString=flInt(v.string,0,tuning[inst].length-1,shapeString);
   shapeVariant=v.variant==='3nps'&&scales[scale].length===7?'3nps':'compact';shapeStart=flInt(v.start,0,20,null);
   display=flOne(v.labels,['both','notes','degrees','dots'],display);fretOrder=flBool(v.order,fretOrder);shapeBpm=flOne(v.bpm,[40,50,60,70,80,90,100,120],shapeBpm);
  }
 },
 piano:{
  get:()=>({mode:pianoMode,root:pianoRoot,scale:pianoScale,quality:pianoQuality,inversion:pianoInversion,bpm:pianoBpm,octaves:pianoOctaves,start:pianoStart,labels:pianoLabels,fit:pianoFit}),
  set(v){
   pianoMode=flOne(v.mode,['scale','chord','free'],pianoMode);pianoRoot=flInt(v.root,24,107,pianoRoot);
   if(flOwn(scales,v.scale))pianoScale=v.scale;if(flOwn(songQualities,v.quality))pianoQuality=v.quality;
   pianoInversion=flInt(v.inversion,0,6,0);pianoBpm=flInt(v.bpm,30,240,pianoBpm);pianoOctaves=flOne(v.octaves,[2,3,4],pianoOctaves);
   pianoStart=flOne(v.start,[24,36,48,60,72,84],pianoStart);pianoLabels=flOne(v.labels,['both','name','degree','none'],pianoLabels);pianoFit=flBool(v.fit,pianoFit);
  }
 },
 gchords:{
  get:()=>({tab:gcTab,root:gcRoot,quality:gcQuality,level:gcLevel,bass:gcBass,index:gcIndex,seq:gcSeq.map(c=>[c.pc,c.q]),picked:gcPicked,finderFrom:gcFinderFrom,
   source:gpSource==='sent'?'mine':gpSource,step:gpStep,choices:gpSource==='sent'?{}:gpChoices}),
  set(v){
   gcTab=flOne(v.tab,['chord','changes','finder'],gcTab);gcRoot=flInt(v.root,0,11,gcRoot);if(flOwn(cpQualities,v.quality))gcQuality=v.quality;
   gcLevel=flOne(v.level,gsLevels,gcLevel);gcBass=flOne(v.bass,['all','root','inversions'],gcBass);gcIndex=flInt(v.index,0,20,0);
   if(Array.isArray(v.seq))gcSeq=v.seq.slice(0,32).filter(c=>Array.isArray(c)&&flInt(c[0],0,11,null)!==null&&flOwn(cpQualities,c[1])).map(([pc,q])=>({pc,q}));
   if(Array.isArray(v.picked)&&v.picked.length===6)gcPicked=v.picked.map(f=>flInt(f,-1,24,-1));
   gcFinderFrom=flInt(v.finderFrom,0,20,0);
   const source=typeof v.source==='string'&&v.source.length<=140?v.source:'mine';
   gpSource=source==='builder'||songAll().some(x=>'song:'+x.id===source)?source:'mine';
   gpStep=flInt(v.step,0,999,0);gpChoices={};
   if(v.choices&&typeof v.choices==='object')for(const [k,id] of Object.entries(v.choices).slice(0,64))
    if(k.length<=60&&k!=='__proto__'&&typeof id==='string'&&id.length<=80)gpChoices[k]=id;
  }
 },
 caged:{
  get:()=>({root:cgRoot,quality:cgQuality,form:cgForm,view:cgView,layer:cgLayer}),
  set(v){
   cgRoot=flInt(v.root,0,11,cgRoot);cgQuality=flOne(v.quality,['major','minor'],cgQuality);cgForm=flInt(v.form,0,4,0);
   cgView=flOne(v.view,['shape','neck'],cgView);if(flOwn(cagedLayers,v.layer))cgLayer=v.layer;
  }
 },
 theory:{
  get:()=>({tab:thTab,mode:thMode,root:thRoot,index:thIndex,minor:thIsMinor,seven:thSeven,lesson:tgLesson,instrument:tgInstrument,example:tgCase}),
  set(v){
   thTab=flOne(v.tab,['guide','modes','circle'],thTab);thMode=flInt(v.mode,0,theoryModes.length-1,thMode);thRoot=flInt(v.root,0,11,thRoot);
   thIndex=flInt(v.index,0,11,thIndex);thIsMinor=flBool(v.minor,thIsMinor);thSeven=flBool(v.seven,thSeven);
   tgLesson=flInt(v.lesson,0,4,tgLesson);tgInstrument=flOne(v.instrument,['guitar','bass','piano'],tgInstrument);tgCase=flInt(v.example,0,tgCaseData.length-1,tgCase);
  }
 },
 ear:{get:()=>({mode:earMode}),set(v){earMode=flOne(v.mode,['interval','strings'],earMode)}},
 bassfill:{get:()=>({chord:bfSelected}),set(v){bfSelected=flInt(v.chord,0,31,0)}},
 songs:{
  get:()=>({id:songSelectedId,chord:songActive,loop:songLoop,chords:[...songChordMemory].slice(-32)}),
  set(v){
   songLoop=flBool(v.loop,songLoop);
   if(Array.isArray(v.chords))for(const c of v.chords.slice(0,32))if(Array.isArray(c)&&typeof c[0]==='string'&&c[0].length<=140&&flInt(c[1],0,9999,null)!==null)songChordMemory.set(c[0],c[1]);
   if(songAll().some(s=>s.id===v.id)){songSelect(v.id);flSongChord(v.chord)}
  }
 },
 bassplay:flPlayerChoices(()=>bsS),
 accompany:flPlayerChoices(()=>paS,true),
 gaccompany:flPlayerChoices(()=>gaS)
};
function flSongChord(i){const s=songCurrent();if(s)songActive=flInt(i,0,Math.max(0,parseSongChart(s.chart).count-1),0);}

// The tab's own copy wins after a reload. A new tab starts from the last choices made on this device.
// Only a page whose choices changed here is written back, so an idle tab cannot undo another tab's.
const flSeen={};
function flStored(store){try{const v=JSON.parse(store().getItem(flSessionKey));return v?.v===1&&v.pages&&typeof v.pages==='object'?v.pages:{}}catch{return {}}}
function flStore(store,name,value){try{store().setItem(flSessionKey,JSON.stringify({v:1,pages:{...flStored(store),[name]:value}}))}catch{}}
function flSaveSession(){
 if(!flOwn(flSections,page))return;
 const value=flSections[page].get(),json=JSON.stringify(value);
 flStore(()=>sessionStorage,page,value);
 if(flSeen[page]!==json){flStore(()=>localStorage,page,value);flSeen[page]=json;}
}
function flRestoreSettings(){
 const tab=flStored(()=>sessionStorage),last=flStored(()=>localStorage);
 for(const [name,section] of Object.entries(flSections)){
  // A new tab opens the song list, not the last song.
  const value=flOwn(tab,name)?tab[name]:name!=='songs'&&flOwn(last,name)?last[name]:null;
  if(value&&typeof value==='object')try{section.set(value)}catch{}
  flSeen[name]=JSON.stringify(section.get());
 }
}

// ---------- Address and history ----------
// '#/home', or '#/<instrument>/<page>'. Under Songs: '/<song id>', '/<song id>/edit' or '/edit' for a new song.
let flApplying=false,flReturning=false;
const flAddress=()=>location.hash||'#/home';
const flPageIn=(w,p)=>flOwn(workspaces,w)&&(workspaces[w].hub===p||workspaces[w].tools.includes(p));
function flRoute(){
 if(page==='today')return '#/home';
 let route='#/'+(pageWorkspace(page)||inst)+'/'+page;
 if(page==='songs'){if(songEditing)route+=(songEditId?'/'+encodeURIComponent(songEditId):'')+'/edit';else if(songSelectedId&&songCurrent())route+='/'+encodeURIComponent(songSelectedId);}
 return route;
}
// Returns null for an address that names nothing.
function flParseRoute(hash){
 if(['','#','#/','#/home'].includes(hash))return {page:'today'};
 const m=/^#\/([a-z]+)\/([a-z]+)(?:\/([^/]{1,400}))?(\/edit)?\/?$/.exec(hash);
 if(!m)return null;
 const p=flOwn(retiredPages,m[2])?retiredPages[m[2]]:m[2];
 if(p==='today'||!navs.some(n=>n[0]===p))return null;
 const route={page:p,w:flPageIn(m[1],p)?m[1]:null};
 if(p==='songs'&&m[3]){
  if(m[3]==='edit'&&!m[4])route.edit=true;
  else try{route.song=decodeURIComponent(m[3]);route.edit=!!m[4]}catch{return null}
 }
 return route;
}
// Called after every render: a new place gets its own history entry.
function flSyncRoute(){
 if(flApplying||flReturning||typeof location==='undefined'||typeof history==='undefined'||!history.pushState)return;
 const next=flRoute(),from=flAddress();
 if(next===from)return;
 // Closing a song or the editor steps back to where it was opened from instead of stacking another entry.
 if((from.endsWith('/edit')||from.startsWith(next+'/'))&&history.state?.from===next){flReturning=true;history.back();return;}
 if(from.endsWith('/edit'))history.replaceState(history.state,'',next);
 else history.pushState(flEntry(from),'',next);
}
// The import form and a blank new song share an address; the entry remembers which one it was.
const flEntry=from=>({from,importUrl:page==='songs'&&songEditing&&songImportNew});
const flEditorIs=route=>!!route?.edit&&(route.song??null)===songEditId;
function flOpenRoute(route){
 flApplying=true;
 try{
  if(page==='songs'&&songEditing&&!flEditorIs(route))cancelSongEdit();
  if(!route)go('today');
  else if(route.page==='songs'&&route.edit&&(!route.song||userSongs.some(s=>s.id===route.song))){
   const open=page==='songs'&&songEditing;go('songs',route.w);
   // The form is filled from saved data, never from text that was typed and then left.
   if(!open){if(route.song)songSelect(route.song);editSong(route.song??null,!route.song&&history.state?.importUrl===true);}
  }else if(route.page==='songs'){
   const found=route.song&&songAll().some(s=>s.id===route.song);if(songEditing)cancelSongEdit();
   if(route.song&&!found)toast('That song is no longer in this browser.');
   if(found&&songSelectedId!==route.song){
    songSelect(route.song);
    flSongChord(songChordMemory.get(route.song));
   }else if(!found){stopSong();songSelectedId=null;}
   const here=page==='songs';go('songs',route.w);if(here){render();window.scrollTo(0,0);}
  }else go(route.page,route.w);
 }finally{flApplying=false}
}
// Typed but unsaved text in the song editor.
function flUnsaved(){
 return [...document.querySelectorAll('#view input:not([type=file]):not([type=checkbox]), #view textarea')].some(e=>e.value!==e.defaultValue)
  ||[...document.querySelectorAll('#view select')].some(e=>e.selectedIndex!==Math.max(0,[...e.options].findIndex(o=>o.defaultSelected)));
}
function flPopState(){
 if(flReturning){flReturning=false;if(flAddress()===flRoute())return;}
 const route=flParseRoute(location.hash);
 if(page==='songs'&&songEditing&&!flEditorIs(route)&&flUnsaved()&&!uiConfirm('Leave without saving your changes to this song?')){
  history.pushState(flEntry(flAddress()),'',flRoute());return;
 }
 flSaveSession();
 flOpenRoute(route);
 // The address is corrected when what it named is gone or was never valid.
 if(flAddress()!==flRoute())history.replaceState(history.state,'',flRoute());
}
// Restores the saved choices and the place named in the address. app.js calls it before the first render.
function flStart(){
 flRestoreSettings();
 window.addEventListener?.('popstate',flPopState);
 window.addEventListener?.('pagehide',flSaveSession);
 document.addEventListener?.('visibilitychange',()=>{if(document.hidden)flSaveSession()});
 if(typeof location==='undefined'||!location.hash)return;
 flOpenRoute(flParseRoute(location.hash));
 if(flAddress()!==flRoute())history.replaceState(history.state,'',flRoute());
}
