'use strict';
// Phase 2: a blank, monophonic editor. Only explicit user selections become notes.
const bfeKey='fretlab-bass-editor-v1',bfeLimit=40,bfeHistoryLimit=60;
const bfeT=(en,vi)=>bfT(en,vi);
const bfeCopy=v=>JSON.parse(JSON.stringify(v));
function bfeEmpty(beats,division){return Array(beats*division+1).fill(null)}
function bfeValidNote(v){return v&&v.kind==='note'&&Number.isInteger(v.s)&&v.s>=0&&v.s<4&&Number.isInteger(v.f)&&v.f>=0&&v.f<=20}
// Optional duration in sixteenth-note units; older records imply one grid cell.
function bfeCell(v,division){return bfeValidNote(v)?{kind:'note',s:v.s,f:v.f,...([1,2,4].includes(v.ticks)&&v.ticks!==4/division?{ticks:v.ticks}:{})}:v?.kind==='rest'?{kind:'rest'}:null}
function bfeTicks(v,division){return [1,2,4].includes(v?.ticks)?v.ticks:4/division}
function bfeDurationTicks(d,i){
 const v=d.slots[i];if(!bfeValidNote(v))return 0;
 let ticks=bfeTicks(v,d.division);for(let j=i+1;j<d.slots.length&&(j-i)*4/d.division<ticks;j++)if(d.slots[j]){ticks=(j-i)*4/d.division;break}
 return ticks;
}
function bfeHeld(d,i){if(d.slots[i])return false;for(let j=i-1;j>=0;j--)if(d.slots[j])return bfeDurationTicks(d,j)>(i-j)*4/d.division;return false}
function bfeName(v){return typeof v==='string'?v.trim().slice(0,80):''}
function bfeSource(i){
 const cs=bfParse(bf.chart).chords||[],index=Math.max(0,Math.min(Number.isInteger(i)?i:0,cs.length-1));
 const c=cs[index],next=cs[(index+1)%cs.length];
 return {current:c?.label||'C',next:next?.label||'G',key:bf.key,mode:bf.mode,tonic:bfg.tonic,genre:bfg.genre};
}
function bfeDefault(){
 const beats=bf.beats===3?3:4,division=bf.division===2?2:1;
 return {name:'',...bfeSource(bfSelected),beats,division,bpm:bf.bpm,position:Math.max(0,Math.min(14,bf.position-2)),slots:bfeEmpty(beats,division)};
}
function bfeSanitize(v,fallback=bfeDefault()){
 const beats=[3,4].includes(v?.beats)?v.beats:fallback.beats,division=[1,2,4].includes(v?.division)?v.division:fallback.division;
 const key=flNumber(v?.key,0,11,fallback.key,true),mode=flOwn(bfScaleModes,v?.mode)?v.mode:fallback.mode;
 const tonic=bfgTonicAliases[key].includes(v?.tonic)?v.tonic:'auto';
 const current=parseSongChord(v?.current),next=parseSongChord(v?.next);
 const slots=bfeEmpty(beats,division).map((_,i)=>bfeCell(Array.isArray(v?.slots)?v.slots[i]:null,division));
 return {name:bfeName(v?.name),current:current?.label||fallback.current,next:next?.label||fallback.next,key,mode,tonic,genre:flOwn(bfgGenres,v?.genre)?v.genre:fallback.genre,beats,division,bpm:flNumber(v?.bpm,40,220,fallback.bpm,true),position:flNumber(v?.position,0,14,fallback.position,true),slots};
}
function bfeRead(raw){
 const draftDefault=bfeSanitize(bfeDefault());
 if(typeof raw!=='string'||raw.length>180000)return {draft:draftDefault,saved:[],activeId:null};
 try{
  const v=JSON.parse(raw),seen=new Set(),saved=[];
  if(Array.isArray(v?.saved))for(const item of v.saved.slice(0,bfeLimit)){
   if(!item||!Number.isInteger(item.id)||item.id<1||item.id>1000000000||seen.has(item.id)||!item.draft||typeof item.draft!=='object'||!bfeName(item.draft.name))continue;
   if(!parseSongChord(item.draft.current)||!parseSongChord(item.draft.next))continue;
   const d=bfeSanitize(item.draft,draftDefault);
   if(!d.slots.some(bfeValidNote))continue;
   seen.add(item.id);saved.push({id:item.id,draft:d});
  }
  return {draft:v?.draft&&typeof v.draft==='object'?bfeSanitize(v.draft,draftDefault):draftDefault,saved,activeId:seen.has(v?.activeId)?v.activeId:null};
 }catch{return {draft:draftDefault,saved:[],activeId:null}}
}
// Storage never overwrites another tab's data, with or without Web Locks:
//  - each saved fill version has its own immutable key; an update writes a new key, then removes
//    only the version it was based on, so concurrent updates both survive;
//  - each page load autosaves its draft under its own key, and only removes the previous key of
//    this same tab once that page has said it is closing (never another tab's);
//  - Discard only hides the exact draft version that was shown; another tab's key is never touched;
//  - a partly damaged entry is copied to a recovery key before anything removes it;
//  - the earlier single-key library (bfeKey) is imported once and never modified.
// Unreadable entries are left untouched in the browser.
const bfeFillPrefix='fretlab-bass-editor-fill-',bfeDraftPrefix='fretlab-bass-editor-draft-';
const bfeMigratedKey='fretlab-bass-editor-migrated-v1',bfeTabKey='fretlab-bass-editor-tab';
const bfeClosedKey='fretlab-bass-editor-closed',bfeRecoveryPrefix='fretlab-bass-editor-recovery-';
const bfeHiddenPrefix='fretlab-bass-editor-hidden-';
const bfeHiddenKey=key=>bfeHiddenPrefix+key.slice(bfeDraftPrefix.length);
const bfeUid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
let bfeState=null,bfeCursor=0,bfeUndoStack=[],bfeRedoStack=[],bfeMessage='',bfeStorageError=false;
let bfeTab='',bfeDraftWritten=false,bfeUnreadable=0,bfeOtherDrafts=[],bfeConflict=false,bfeDisplayedSaved=null,bfeDisplayedDrafts=null,bfeLegacyDamaged=false,bfeRecovered=false;
const bfeRecord=(state,id)=>state.saved.find(x=>x.id===id);
function bfeKeys(prefix){const out=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith(prefix))out.push(k)}return out.sort()}
function bfeParse(key,raw=localStorage.getItem(key)){
 if(typeof raw!=='string'||raw.length>20000)return null;
 try{const v=JSON.parse(raw);return v&&typeof v==='object'?v:null}catch{return null}
}
function bfeValidDraft(v){return !!v&&typeof v==='object'&&!!parseSongChord(v.current)&&!!parseSongChord(v.next)}
// Sanitizing must not silently drop or change anything that was stored.
function bfeLossless(v){
 const clean=bfeSanitize(v,bfeSanitize(bfeDefault()));
 return Object.keys(v).every(k=>{
  if(k!=='slots')return flOwn(clean,k)&&v[k]===clean[k];
  return Array.isArray(v.slots)&&v.slots.length<=clean.slots.length&&v.slots.every(cell=>{
   if(cell===null)return true;
   const out=bfeCell(cell,clean.division);
   return !!out&&Object.keys(cell).every(c=>cell[c]===out[c]||(c==='ticks'&&out.kind==='note'&&cell[c]===4/clean.division));
  });
 });
}
// The only way a stored fill or draft is removed. Damaged raw data is copied and verified first.
function bfeRemoveStored(key){
 try{
  const raw=localStorage.getItem(key);if(raw===null)return true;
  const v=bfeParse(key);
  if(!bfeValidDraft(v?.draft)||!bfeLossless(v.draft)){
   const copy=bfeRecoveryPrefix+bfeUid();localStorage.setItem(copy,raw);
   if(localStorage.getItem(copy)!==raw)throw Error('Recovery copy not saved');
   bfeRecovered=true;
  }
  localStorage.removeItem(key);
  if(key.startsWith(bfeDraftPrefix))localStorage.removeItem(bfeHiddenKey(key));
  return true;
 }catch{bfeStorageError=true;return false}
}
function bfeReadSaved(){
 const fallback=bfeSanitize(bfeDefault()),list=[],used=new Set();bfeUnreadable=0;
 for(const key of bfeKeys(bfeFillPrefix)){
  const v=bfeParse(key),draft=bfeValidDraft(v?.draft)?bfeSanitize(v.draft,fallback):null;
  if(!draft||!draft.name||!draft.slots.some(bfeValidNote)||!Number.isInteger(v.id)||v.id<1||v.id>1000000000){bfeUnreadable++;continue}
  if(!bfeLossless(v.draft))bfeUnreadable++;
  list.push({id:v.id,key,draft});
 }
 list.sort((a,b)=>a.id-b.id||(a.key<b.key?-1:1));
 // Two tabs may pick the same number at once. Both stay; the later one gets a free number.
 let free=1;const taken=new Set(list.map(x=>x.id));
 for(const x of list){if(used.has(x.id)){while(taken.has(free))free++;x.id=free;taken.add(free)}used.add(x.id)}
 return list;
}
function bfeReadDrafts(){
 const fallback=bfeSanitize(bfeDefault()),list=[];
 for(const key of bfeKeys(bfeDraftPrefix)){
  const raw=localStorage.getItem(key),v=bfeParse(key,raw);if(!bfeValidDraft(v?.draft))continue;
  list.push({key,raw,hidden:localStorage.getItem(bfeHiddenKey(key))===raw,draft:bfeSanitize(v.draft,fallback),activeKey:typeof v.activeKey==='string'?v.activeKey:null,at:flNumber(v.at,0,1e15,0,true)});
 }
 return list.sort((a,b)=>b.at-a.at);
}
// Copy the earlier single-key library into per-fill keys. The original stays as it was.
function bfeMigrate(){
 const raw=localStorage.getItem(bfeKey);if(raw===null)return null;
 let intact=true;try{const v=JSON.parse(raw);intact=raw.length<=180000&&(!v?.draft||bfeLossless(v.draft))&&(!v?.saved||(v.saved.length===bfeRead(raw).saved.length&&v.saved.every(x=>bfeLossless(x.draft))))}catch{intact=false}
 const old=bfeRead(raw);
 if(localStorage.getItem(bfeMigratedKey)===null){
  try{
   for(const item of old.saved){const key=bfeFillPrefix+item.id+'-v1';if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(item))}
   localStorage.setItem(bfeMigratedKey,'1');
  }catch{bfeStorageError=true}
 }
 bfeLegacyDamaged=!intact;
 return old;
}
function bfeInit(){
 if(bfeState)return;
 const state={draft:bfeSanitize(bfeDefault()),saved:[],activeId:null,activeKey:null};
 bfeTab=bfeUid();
 try{
  const old=bfeMigrate();
  state.saved=bfeReadSaved();
  let previous=null,closed=null;try{previous=sessionStorage.getItem(bfeTabKey);closed=sessionStorage.getItem(bfeClosedKey)}catch{}
  const drafts=bfeReadDrafts(),own=drafts.find(x=>x.key===bfeDraftPrefix+previous),start=own||drafts.find(x=>!x.hidden);
  if(start){state.draft=start.draft;state.activeKey=start.activeKey}
  else if(old&&!drafts.length){state.draft=old.draft;state.activeKey=state.saved.find(x=>x.key===bfeFillPrefix+old.activeId+'-v1')?.key||null}
  bfeState=state;
  // A reload moves its draft to a new key. A duplicated tab shares sessionStorage, not the key.
  try{sessionStorage.setItem(bfeTabKey,bfeTab)}catch{}
  // A new tab only viewing another draft writes nothing; a first import keeps its own copy.
  if((own||(!drafts.length&&old))&&bfeStoreDraft()&&own&&previous===closed)bfeRemoveStored(own.key);
 }catch{bfeStorageError=true;bfeState=state}
 bfeSync();
}
// Re-read the library and other drafts. The open draft itself is never replaced here.
function bfeSync(){
 try{
  bfeState.saved=bfeReadSaved();
  bfeState.activeId=bfeState.saved.find(x=>x.key===bfeState.activeKey)?.id??null;
  bfeConflict=bfeState.activeKey!==null&&bfeState.activeId===null;
  const known=new Set([bfeState.draft,...bfeState.saved.map(x=>x.draft)].map(d=>JSON.stringify(d)));
  bfeOtherDrafts=bfeReadDrafts().filter(x=>{
   if(x.hidden)return false;
   const text=JSON.stringify(x.draft);
   if(x.key===bfeDraftPrefix+bfeTab||known.has(text)||!(x.draft.name||x.draft.slots.some(Boolean)))return false;
   known.add(text);return true;
  });
  return true;
 }catch{bfeStorageError=true;return false}
}
function bfeStoreDraft(){
 try{
  localStorage.setItem(bfeDraftPrefix+bfeTab,JSON.stringify({draft:bfeState.draft,activeKey:bfeState.activeKey,at:Date.now()}));
  bfeDraftWritten=true;bfeStorageError=false;return true;
 }catch{bfeStorageError=true;return false}
}
function bfeStore(){
 const ok=bfeStoreDraft();
 const el=document.querySelector('#bfeStorageStatus');if(el)el.textContent=bfeStatusText();
 return ok;
}
// Write one new version and verify it before the caller removes the version it replaces.
function bfeWriteFill(id,draft){
 const key=bfeFillPrefix+id+'-'+bfeUid(),raw=JSON.stringify({id,draft});
 try{localStorage.setItem(key,raw);if(localStorage.getItem(key)!==raw)throw Error('Fill not saved');return key}catch{bfeStorageError=true;return null}
}
function bfeFocusSelector(){
 const a=document.activeElement;if(!a)return null;
 if(/^bfe-[a-zA-Z0-9-]+$|^bfeUndo$|^bfeRedo$/.test(a.id||''))return '#'+a.id;
 if(/^\d+$/.test(a.dataset?.bfeStep||''))return '[data-bfe-step="'+a.dataset.bfeStep+'"]';
 if(/^\d-\d+$/.test(a.dataset?.bfeFret||''))return '[data-bfe-fret="'+a.dataset.bfeFret+'"]';
 return null;
}
function bfeStorageChanged(event){
 if(!bfeState||(event.key!==null&&!event.key.startsWith('fretlab-bass-editor-')))return;
 // Restore this tab's draft if its key was removed elsewhere.
 if(bfeDraftWritten&&localStorage.getItem(bfeDraftPrefix+bfeTab)===null)bfeStoreDraft();
 const view=()=>JSON.stringify([bfeState.saved,bfeOtherDrafts.map(x=>x.draft),bfeConflict]),before=view();
 if(!bfeSync())return;
 if(before!==view()&&page==='bassfill'&&bfg.view==='editor'&&!bfPlaying&&!['INPUT','SELECT'].includes(document.activeElement?.tagName))bfeRender(bfeFocusSelector())
}
// Recorded per tab (sessionStorage), so a duplicate of a live tab never sees it as closed.
function bfePageHide(){if(bfeTab)try{sessionStorage.setItem(bfeClosedKey,bfeTab)}catch{}}
// Restored from the back/forward cache: this page and its draft are live again.
function bfePageShow(){
 if(!bfeState)return;
 try{sessionStorage.setItem(bfeClosedKey,'')}catch{}
 if(bfeDraftWritten)bfeStoreDraft();
}
window.addEventListener?.('storage',bfeStorageChanged);
window.addEventListener?.('pagehide',bfePageHide);
window.addEventListener?.('pageshow',e=>{if(e.persisted)bfePageShow()});
function bfeStatusText(){return bfeMessage+(bfeUnreadable||bfeLegacyDamaged?' '+bfeT('Some saved data could not be read. It is left untouched in this browser; do not clear site storage.','Có dữ liệu đã lưu không đọc được. Dữ liệu vẫn được giữ nguyên trong trình duyệt; không xóa dữ liệu trang.'):'')+(bfeRecovered?' '+bfeT('A copy of the damaged data was kept in this browser.','Đã giữ một bản sao dữ liệu lỗi trong trình duyệt.'):'')+(bfeConflict?' '+bfeT('The open saved fill changed in another tab. Save as new to keep this draft.','Fill đã lưu thay đổi ở tab khác. Chọn Lưu thành bản mới để giữ bản nháp.'):'')+(bfeStorageError?' '+bfeT('Storage unavailable; current changes may be lost on reload.','Không thể ghi bộ nhớ; thay đổi hiện tại có thể mất khi tải lại.'):'')}
function bfeRender(focus){
 const scroll=document.querySelector('#bfeNeck')?.scrollLeft||0,slotScroll=document.querySelector('.bfe-slots')?.scrollLeft||0;bfRender();
 const neck=document.querySelector('#bfeNeck');if(neck)neck.scrollLeft=scroll;const slots=document.querySelector('.bfe-slots');if(slots)slots.scrollLeft=slotScroll;
 if(focus){
  const target=document.querySelector(focus);
  const fallback=focus==='#bfeUndo'?'#bfeRedo':focus==='#bfeRedo'?'#bfeUndo':'#bfe-library-title';
  const other=document.querySelector(fallback);
  const el=target&&!target.disabled?target:other&&!other.disabled?other:document.querySelector(bfeCursorFocus());
  el?.focus({preventScroll:true});
  if(el?.dataset?.bfeStep!==undefined&&slots){const r=el.getBoundingClientRect(),outer=slots.getBoundingClientRect();if(r.left<outer.left)slots.scrollLeft+=r.left-outer.left;else if(r.right>outer.right)slots.scrollLeft+=r.right-outer.right}
 }
}
function bfeStatus(message,focus){bfeMessage=message;bfeRender(focus)}
function bfeCommit(d,focus){
 bfeInit();const next=bfeSanitize(d);
 if(JSON.stringify(next)===JSON.stringify(bfeState.draft)){bfeRender(focus);return false}
 bfStop(false);bfeUndoStack.push(bfeCopy(bfeState.draft));if(bfeUndoStack.length>bfeHistoryLimit)bfeUndoStack.shift();bfeRedoStack=[];
 bfeState.draft=next;bfeCursor=Math.min(bfeCursor,next.slots.length-1);bfeMessage='';bfeStore();bfeRender(focus);return true;
}
function bfeCursorFocus(){return '[data-bfe-step="'+bfeCursor+'"]'}
function bfeSelect(i){bfeInit();if(!Number.isInteger(i)||i<0||i>=bfeState.draft.slots.length)return;bfStop(false);bfeCursor=i;bfeMessage='';bfeRender(bfeCursorFocus())}
function bfePut(s,f){
 bfeInit();const cell={kind:'note',s,f};if(!bfeValidNote(cell))return;
 const d=bfeCopy(bfeState.draft);d.slots[bfeCursor]=cell;bfeCommit(d,'[data-bfe-fret="'+s+'-'+f+'"]');
}
function bfeSetCell(kind){
 bfeInit();if(!['rest','empty'].includes(kind))return;
 const d=bfeCopy(bfeState.draft);d.slots[bfeCursor]=kind==='rest'?{kind:'rest'}:null;bfeCommit(d,bfeCursorFocus())
}
function bfeMove(delta){
 bfeInit();if(![-1,1].includes(delta))return;const d=bfeCopy(bfeState.draft),j=bfeCursor+delta;
 if(j<0||j>=d.slots.length||!d.slots[bfeCursor])return;
 [d.slots[bfeCursor],d.slots[j]]=[d.slots[j],d.slots[bfeCursor]];bfeCursor=j;bfeCommit(d,bfeCursorFocus())
}
function bfeDuplicate(){
 bfeInit();const d=bfeCopy(bfeState.draft),cell=d.slots[bfeCursor];if(!cell)return;
 const j=d.slots.findIndex((v,i)=>i>bfeCursor&&v===null);
 if(j<0){bfeStatus(bfeT('No later empty slot. Remove a slot first.','Không còn ô trống phía sau. Hãy xóa một ô trước.'));return}
 d.slots[j]=bfeCopy(cell);bfeCursor=j;bfeCommit(d,bfeCursorFocus())
}
function bfeUndo(redo=false){
 bfeInit();const from=redo?bfeRedoStack:bfeUndoStack,to=redo?bfeUndoStack:bfeRedoStack;if(!from.length)return;
 bfStop(false);to.push(bfeCopy(bfeState.draft));bfeState.draft={...from.pop(),name:bfeState.draft.name};bfeCursor=Math.min(bfeCursor,bfeState.draft.slots.length-1);bfeMessage='';bfeStore();bfeRender(redo?'#bfeRedo':'#bfeUndo')
}
// Exact beat conversion only. Reject edits that would discard or quantize authored notes/rests.
function bfeResize(d,beats,division){
 const slots=bfeEmpty(beats,division),oldEnd=d.slots.length-1,newEnd=slots.length-1;
 for(let i=0;i<=oldEnd;i++){
  if(!d.slots[i])continue;
  const j=i===oldEnd?newEnd:i*division/d.division;
  if(!Number.isInteger(j)||j<0||j>newEnd||(i!==oldEnd&&j===newEnd)||slots[j])return null;
  const cell=d.slots[i];slots[j]=bfeValidNote(cell)?bfeCell({...cell,ticks:bfeTicks(cell,d.division)},division):bfeCopy(cell);
 }
 return {...d,beats,division,slots};
}
function bfeSetting(k,value){
 bfeInit();let d=bfeCopy(bfeState.draft);
 if(k==='beats'||k==='division'){
  const v=Number(value);if(!(k==='beats'?[3,4]:[1,2,4]).includes(v))return;
  const changed=bfeResize(d,k==='beats'?v:d.beats,k==='division'?v:d.division);
  if(!changed){bfeStatus(bfeT('Grid change would move or remove authored slots. Clear conflicting slots first.','Đổi lưới sẽ làm lệch hoặc mất ô đã nhập. Hãy xóa các ô xung đột trước.'),'#bfe-'+k);return}d=changed;
 }else if(k==='bpm')d.bpm=flNumber(value,40,220,d.bpm,true);
 else if(k==='position')d.position=flNumber(value,0,14,d.position,true);
 else if(k==='genre'&&flOwn(bfgGenres,value))d.genre=value;
 else if(k==='key'){d.key=flNumber(value,0,11,d.key,true);d.tonic='auto'}
 else if(k==='mode'&&flOwn(bfScaleModes,value))d.mode=value;
 else if(k==='name'){bfeDraftName(value);return}
 else return;
 bfeCommit(d,'#bfe-'+k)
}
// Avoid replacing the DOM during text entry: a blur before Save must not swallow its click.
function bfeDraftName(value){
 bfeInit();bfeState.draft.name=bfeName(value);bfeStore();
}
function bfeUseTransition(value){
 bfeInit();const i=Number(value),cs=bfParse(bf.chart).chords||[];if(!Number.isInteger(i)||i<0||i>=cs.length)return;
 // Keep the Genre Guide and Full Fill Practice on the same chord change.
 bfSelected=i;bfgSelectedPc=null;bfgSelectedFret=null;
 bfeCommit({...bfeState.draft,...bfeSource(i)},'#bfe-transition');
}
function bfeFromGuide(){
 bfeInit();const next={...bfeState.draft,...bfeSource(bfSelected)};
 if(JSON.stringify(next)!==JSON.stringify(bfeState.draft))bfeCommit(next);
 bfgSet('view','editor');
}
function bfeEntryButton(){return '<button type="button" id="bfeEntry" class="btn secondary bfe-entry" onclick="bfeFromGuide()">'+bfeT('Use in editor','Dùng trong editor')+'</button>'}
function bfeClear(){
 bfeInit();const d=bfeCopy(bfeState.draft);d.slots=bfeEmpty(d.beats,d.division);bfeCursor=0;bfeCommit(d,bfeCursorFocus())
}
function bfeNew(){
 bfeInit();if(bfeDirty()&&!confirm(bfeT('Start a blank draft? Save the current fill first if needed.','Tạo bản nháp trống? Hãy lưu fill hiện tại trước nếu cần.')))return;
 bfStop(false);bfeMessage='';bfeAdopt(bfeSanitize(bfeDefault()),null);bfeRender('#bfe-name')
}
function bfeLibraryConflict(){
 bfeStatus(bfeT('This saved fill changed in another tab. Open the latest copy or save your draft as new.','Fill đã thay đổi ở tab khác. Mở bản mới nhất hoặc lưu bản nháp thành bản mới.'),'#bfe-save-new');
}
const bfeWriteFailed=focus=>bfeStatus(bfeT('Storage unavailable. Library not changed.','Bộ nhớ không khả dụng. Thư viện chưa được ghi.'),focus);
function bfeSave(asNew=false){
 bfeInit();const draft=bfeCopy(bfeState.draft),name=bfeName(draft.name);
 if(!name||!draft.slots.some(bfeValidNote)){bfeStatus(bfeT('Enter a name and at least one note before saving.','Nhập tên và ít nhất một nốt trước khi lưu.'),'#bfe-name');return}
 if(!bfeSync()){bfeStatus(bfeT('Storage unavailable.','Không thể đọc bộ nhớ.'),'#bfe-save');return}
 if(!asNew&&bfeConflict){bfeLibraryConflict();return}
 const base=asNew?null:bfeRecord(bfeState,bfeState.activeId);
 if(!base&&bfeState.saved.length>=bfeLimit){bfeStatus(bfeT('Library full (40 fills). Delete one first.','Thư viện đầy (40 fill). Hãy xóa một fill trước.'),'#bfe-library-title');return}
 let id=base?.id;if(!id){id=1;while(bfeRecord(bfeState,id))id++}
 const key=bfeWriteFill(id,draft);if(!key){bfeWriteFailed('#bfe-save');return}
 if(base)bfeRemoveStored(base.key);
 bfeState.activeKey=key;bfeStoreDraft();bfeSync();bfeStatus(bfeT('Fill saved on this device.','Đã lưu fill trên thiết bị này.'),'#bfe-save')
}
// Replace the open draft only after the person has confirmed losing unsaved work.
function bfeAdopt(draft,activeKey){
 bfStop(false);bfeState.draft=bfeCopy(draft);bfeState.activeKey=activeKey;bfeCursor=0;bfeUndoStack=[];bfeRedoStack=[];bfeStoreDraft();bfeSync()
}
function bfeLoad(id){
 bfeInit();const item=bfeShown(id);if(!item||!bfeSync())return;
 if(!bfeState.saved.some(x=>x.key===item.key)){bfeLibraryConflict();return}
 if(bfeDirty()&&!confirm(bfeT('Replace the current draft with this saved fill?','Thay bản nháp hiện tại bằng fill đã lưu?')))return;
 if(!bfeSync()||!bfeState.saved.some(x=>x.key===item.key)){bfeLibraryConflict();return}
 bfeAdopt(item.draft,item.key);bfeStatus(bfeT('Loaded saved fill.','Đã mở fill đã lưu.'),'#bfe-name')
}
function bfeDirty(){
 const saved=bfeRecord(bfeState,bfeState.activeId);
 return saved?JSON.stringify(saved.draft)!==JSON.stringify(bfeState.draft):bfeState.draft.slots.some(Boolean)||!!bfeState.draft.name
}
// Library buttons act on the version that was on screen, not whatever replaced it since.
function bfeShown(id){return bfeRecord({saved:bfeDisplayedSaved||bfeState.saved},id)}
function bfeDelete(id){
 bfeInit();const item=bfeShown(id);
 if(!item||!confirm(bfeT('Delete this saved fill? The open draft stays intact.','Xóa fill đã lưu này? Bản nháp đang mở sẽ được giữ.')))return;
 if(!bfeSync()||!bfeState.saved.some(x=>x.key===item.key)){bfeLibraryConflict();return}
 if(!bfeRemoveStored(item.key)){bfeWriteFailed('#bfe-library-title');return}
 if(bfeState.activeKey===item.key){bfeState.activeKey=null;bfeStoreDraft()}
 bfeSync();bfeStatus(bfeT('Deleted saved fill.','Đã xóa fill đã lưu.'),'#bfe-library-title')
}
function bfeRename(id){
 bfeInit();const item=bfeShown(id);if(!item)return;
 const name=bfeName(prompt(bfeT('Rename saved fill','Đổi tên fill đã lưu'),item.draft.name));if(!name)return;
 if(!bfeSync()||!bfeState.saved.some(x=>x.key===item.key)){bfeLibraryConflict();return}
 const key=bfeWriteFill(item.id,{...item.draft,name});if(!key){bfeWriteFailed('#bfe-rename-'+id);return}
 bfeRemoveStored(item.key);
 if(bfeState.activeKey===item.key){bfeState.activeKey=key;bfeState.draft.name=name;bfeStoreDraft()}
 bfeSync();bfeStatus(bfeT('Renamed saved fill.','Đã đổi tên fill.'),'#bfe-rename-'+id)
}
function bfeOpenDraft(i){
 bfeInit();const item=(bfeDisplayedDrafts||bfeOtherDrafts)[i];if(!item)return;
 if(bfeDirty()&&!confirm(bfeT('Replace the current draft with this unsaved draft?','Thay bản nháp hiện tại bằng bản nháp chưa lưu này?')))return;
 // The source key is left in place: its tab may still be open.
 bfeAdopt(item.draft,item.activeKey);bfeStatus(bfeT('Opened unsaved draft.','Đã mở bản nháp chưa lưu.'),'#bfe-name')
}
function bfeDiscardDraft(i){
 bfeInit();const item=(bfeDisplayedDrafts||bfeOtherDrafts)[i];if(!item||!confirm(bfeT('Remove this unsaved draft from the list? If its tab changes it, it will appear again.','Bỏ bản nháp chưa lưu này khỏi danh sách? Nếu tab của nó thay đổi, bản nháp sẽ hiện lại.')))return;
 const text=JSON.stringify(item.draft);
 // Record the hidden versions instead of deleting: their tabs may still be writing.
 try{
  for(const x of [item,...bfeReadDrafts()])if(x.key!==bfeDraftPrefix+bfeTab&&JSON.stringify(x.draft)===text)localStorage.setItem(bfeHiddenKey(x.key),x.raw);
 }catch{bfeStorageError=true;bfeStatus(bfeT('Storage unavailable. Draft not discarded.','Bộ nhớ không khả dụng. Chưa bỏ được bản nháp.'),'#bfe-library-title');return}
 bfeSync();bfeStatus(bfeT('Discarded unsaved draft.','Đã bỏ bản nháp chưa lưu.'),'#bfe-library-title')
}
function bfeMidi(v){return tuning.bass[v.s]+v.f}
function bfeContext(d,i){
 const current=parseSongChord(d.current),next=parseSongChord(d.next),landing=i===d.slots.length-1;
 return {c:landing?next:current,next,landing,spelling:bfgScaleInfo(d.key,d.mode,d.tonic)};
}
function bfeAnalyze(v,d,i,ctx=bfeContext(d,i)){
 if(!bfeValidNote(v))return null;
 const midi=bfeMidi(v),pc=bfMod(midi),{c,next,landing,spelling}=ctx;
 const a=bfgAnalyze(c,next,d.key,d.mode,{genre:d.genre,level:'advanced',tonic:d.tonic}),guide=a.candidates.find(n=>n.pc===pc);
 const bass=pc===c.bass,chord=c.pcs.includes(pc),scale=spelling.scale.includes(pc),target=pc===next.bass;
 const role=bass?'bass':chord?'chord':scale?'scale':'tension';
 const name=bass?c.bassName:chord?songSpell(c,pc):target?next.bassName:guide?.blue?bfgName(c,next,guide):spelling.byPc[pc]||songNames[pc];
 return {midi,pc,name:name+(Math.floor(midi/12)-1),role,target,landing,common:!landing&&chord&&next.pcs.includes(pc),focus:!!guide?.focus,blue:guide?.blueDegree||'',near:!landing&&[1,11].includes(bfMod(pc-next.bass)),degree:chord?c.labels[c.pcs.indexOf(pc)]:'',out:!chord&&!scale&&!bass};
}
function bfeExplain(n,ctx){
 const t=bfeT;if(!n)return '';
 const parts=[];
 if(n.role==='bass')parts.push(ctx.c.bass===ctx.c.pc?t('Root of the active chord.','Nốt gốc của hợp âm hiện tại.'):t('Specified slash-chord bass.','Nốt bass được chỉ định của hợp âm slash.'));
 if(n.role==='chord')parts.push(t('Chord degree ','Bậc hợp âm ')+n.degree+'.');
 if(n.role==='scale')parts.push(t('In the selected scale but not the active chord; check how it sounds against the harmony.','Thuộc âm giai nhưng không thuộc hợp âm đang xét; hãy nghe mức độ phù hợp.'));
 if(n.out)parts.push(t('Outside the active chord and selected scale. A possible tension, not automatically wrong.','Ngoài hợp âm và âm giai đang xét. Có thể tạo căng thẳng, không mặc nhiên là sai.'));
 if(n.blue)parts.push(t('Blues colour: ','Màu blues: ')+n.blue+'.');
 if(n.near)parts.push(t('One semitone from the target; potential chromatic approach.','Cách nốt đích nửa cung; có thể dùng để tiếp cận.'));
 if(n.common)parts.push(t('Shared by both chords.','Nốt chung của hai hợp âm.'));
 if(n.target)parts.push(ctx.landing?t('Matches the next chord bass on its downbeat.','Đúng nốt bass của hợp âm mới ở phách đầu.'):t('Matches the upcoming bass pitch; you may anticipate the change.','Trùng cao độ bass kế tiếp; có thể dùng để báo trước chuyển hợp âm.'));
 if(ctx.landing&&!n.target)parts.push(t('On the next downbeat, compare this choice with the specified target bass.','Ở phách đầu tiếp theo, hãy so với nốt bass đích được chỉ định.'));
 if(n.focus)parts.push(t('Emphasized by the genre guide.','Nốt được ưu tiên theo hướng dẫn thể loại.'));
 return parts.join(' ');
}
function bfeBeat(d,i){
 if(i===d.slots.length-1)return bfeT('Next bar · beat 1','Ô sau · phách 1');
 const beat=Math.floor(i/d.division)+1,sub=i%d.division;
 return d.division===1?String(beat):d.division===2?beat+(sub?' &':''):beat+['',' e',' &',' a'][sub];
}
function bfeBeatLabel(d,i){return i===d.slots.length-1?bfeBeat(d,i):bfeT('Beat ','Phách ')+bfeBeat(d,i)}
function bfePlay(){
 bfeInit();const d=bfeCopy(bfeState.draft);if(!d.slots.some(bfeValidNote))return;
 bfStop(false);stopSequence();bfPlaying=true;let i=0;const ms=60000/d.bpm/d.division,now=()=>typeof performance!=='undefined'?performance.now():Date.now(),start=now();let soundEnd=start;
 // Playback is strictly of user-entered fret positions. Empty slots/rests remain silent.
 function tick(){
  if(!bfPlaying||page!=='bassfill'||bfg.view!=='editor'){bfStop(false);return}
  document.querySelectorAll('.bfe-playing').forEach(el=>el.classList.remove('bfe-playing'));
  if(i>=d.slots.length){bfStop(false);const status=document.querySelector('#bfePlayStatus');if(status)status.textContent=bfeT('Finished.','Hoàn thành.');return}
  const v=d.slots[i];document.querySelector('[data-bfe-step="'+i+'"]')?.classList.add('bfe-playing');
  if(bfeValidNote(v)){const length=Math.max(.04,60/d.bpm*bfeDurationTicks(d,i)/4*.82);bfSound(bfeMidi(v),length);soundEnd=Math.max(soundEnd,now()+length*1000+40)}
  const status=document.querySelector('#bfePlayStatus');if(status)status.textContent=bfeT('Playing slot ','Đang phát ô ')+bfeBeat(d,i);
  i++;const due=i===d.slots.length?Math.max(start+i*ms,soundEnd):start+i*ms;bfTimer=setTimeout(tick,Math.max(0,due-now()));
 }
 tick()
}
function bfeStop(){bfStop(false);bfeRender('#bfe-stop')}
function bfePage(){
 bfeInit();bfeSync();bfeDisplayedSaved=bfeCopy(bfeState.saved);bfeDisplayedDrafts=bfeCopy(bfeOtherDrafts);const t=bfeT,d=bfeState.draft,ctx=bfeContext(d,bfeCursor),selected=d.slots[bfeCursor],n=bfeAnalyze(selected,d,bfeCursor,ctx),cs=bfParse(bf.chart).chords||[];
 const field=(k,label,values,v)=>'<div class="field"><label for="bfe-'+k+'">'+label+'</label><select id="bfe-'+k+'" onchange="bfeSetting(\''+k+'\',this.value)">'+opts(values,v)+'</select></div>';
 const btn=(label,action,disabled=false,id='')=>'<button type="button" class="btn secondary" '+(id?'id="'+id+'" ':'')+'onclick="'+action+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
 const transition='<div class="field"><label for="bfe-transition">'+t('Use a transition from the current progression','Dùng đoạn chuyển từ vòng hợp âm hiện tại')+'</label><select id="bfe-transition" onchange="if(this.value!==\'\')bfeUseTransition(this.value)">'+opts([['',t('Choose a transition…','Chọn đoạn chuyển…')],...cs.map((c,i)=>[i,c.label+' → '+cs[(i+1)%cs.length].label])],'')+'</select></div>';
 const missing=ctx.c.pcs.filter(pc=>!ctx.spelling.scale.includes(pc));
 const warning=missing.length?'<p class="bfg-warning">'+t('The key omits active chord tones: ','Tông đã chọn thiếu nốt hợp âm hiện tại: ')+bfEsc(missing.map(pc=>songSpell(ctx.c,pc)).join(', '))+'. '+t('Prioritize the actual chord.','Ưu tiên hợp âm thực tế.')+'</p>':'';
 const roleClass=r=>({bass:'root',chord:'chord',scale:'scale',tension:'passing'})[r]||'';
 const slots=d.slots.map((v,i)=>{const p=bfeAnalyze(v,d,i),label=p?p.name:v?.kind==='rest'?t('Rest','Nghỉ'):bfeHeld(d,i)?t('Hold','Giữ nốt'):t('Empty','Trống');return '<button type="button" class="bfe-slot '+roleClass(p?.role)+(i===bfeCursor?' selected':'')+(i===d.slots.length-1?' landing':'')+'" data-bfe-step="'+i+'" aria-pressed="'+(i===bfeCursor)+'" onclick="bfeSelect('+i+')"><small>'+bfeBeatLabel(d,i)+'</small><strong>'+bfEsc(label)+'</strong><small>'+(p?bfEsc(names.bass[v.s]+' · '+v.f+(v.ticks?' · '+bfeTicks(v,d.division)+'/4 '+t('beat','phách'):'')):'—')+'</small></button>'}).join('');
 let neck='<div class="bf-fret-head">'+t('Fret','Ngăn')+'</div>';for(let f=d.position;f<=d.position+6;f++)neck+='<div class="bf-fret-head">'+f+'</div>';
 for(let s=3;s>=0;s--){neck+='<div class="bf-string">'+names.bass[s]+'</div>';for(let f=d.position;f<=d.position+6;f++){
  const p=bfeAnalyze({kind:'note',s,f},d,bfeCursor,ctx),active=bfeValidNote(selected)&&selected.s===s&&selected.f===f;
  neck+='<button type="button" class="bf-fret '+roleClass(p.role)+(active?' active':'')+'" data-bfe-fret="'+s+'-'+f+'" aria-pressed="'+active+'" aria-label="'+bfEsc(names.bass[s]+' '+f+' '+p.name+' '+bfgRole(p))+'" onclick="bfePut('+s+','+f+')"><span class="bf-dot"><strong>'+bfEsc(p.name)+'</strong><small>'+bfEsc(p.target?'→':p.degree||'')+'</small></span></button>';
 }}
 return heading('',t('Bass Fill Builder','Tạo câu bass fill'),t('Create your own fills, one fret and beat at a time.','Tự tạo câu fill bằng cách chọn ngăn đàn và phách.'))+bfgSwitch()+
 '<div class="bfe-content">'+'<section class="card bfe-work"><div class="section-title"><h2>'+t('Your fill','Câu fill của bạn')+'</h2><span class="small">'+d.slots.filter(bfeValidNote).length+' '+t('notes','nốt')+'</span></div><p>'+t('Pick a beat, then tap a fret.','Chọn ô phách, rồi bấm ngăn đàn.')+'</p>'+fold('bfe-how',t('How the slots work','Cách dùng các ô phách'),'<p>'+t('Select a beat slot, then tap a fret to place or replace its note. The last slot is the next chord’s downbeat. A held slot continues the previous note; truly empty slots and rests are silent.','Chọn ô phách rồi bấm ngăn đàn để thêm hoặc thay nốt. Ô cuối là phách đầu của hợp âm kế tiếp. Ô giữ nốt tiếp tục nốt trước; ô trống và ô nghỉ im lặng.')+'</p>')+'<div class="bfe-slots">'+slots+'</div><div class="bfe-fret-top"><strong>'+t('Editing: ','Đang sửa: ')+bfeBeatLabel(d,bfeCursor)+'</strong>'+field('position',t('First fret','Ngăn đầu'),Array.from({length:15},(_,i)=>i),d.position)+'</div><p class="small">'+t('All frets are selectable, including notes outside the scale. Scroll sideways on phones.','Có thể chọn mọi ngăn, kể cả nốt ngoài âm giai. Vuốt ngang trên điện thoại.')+'</p><div id="bfeNeck" class="bf-neck-scroll" tabindex="0" aria-label="'+t('Bass fretboard','Cần đàn bass')+'"><div class="bf-neck" style="--bf-frets:7">'+neck+'</div></div><div class="bfe-actions"><button type="button" class="btn" onclick="bfePlay()" '+(!d.slots.some(bfeValidNote)?'disabled':'')+'>'+t('Play my fill','Nghe fill của tôi')+'</button>'+btn(t('Stop','Dừng'),'bfeStop()',false,'bfe-stop')+'</div><p id="bfePlayStatus" class="small" role="status">'+t('Playback uses only the notes you enter.','Chỉ phát các nốt do bạn nhập.')+'</p><div class="bfe-actions">'+btn(t('Rest','Thêm nghỉ'),"bfeSetCell('rest')")+btn(t('Remove','Xóa nốt'),"bfeSetCell('empty')",!selected)+btn(t('← Move','← Chuyển'),"bfeMove(-1)",!selected||bfeCursor===0)+btn(t('Move →','Chuyển →'),"bfeMove(1)",!selected||bfeCursor===d.slots.length-1)+btn(t('Duplicate','Nhân đôi'),'bfeDuplicate()',!selected||!d.slots.some((v,i)=>i>bfeCursor&&v===null))+btn(t('Undo','Hoàn tác'),'bfeUndo()',!bfeUndoStack.length,'bfeUndo')+btn(t('Redo','Làm lại'),'bfeUndo(true)',!bfeRedoStack.length,'bfeRedo')+btn(t('Clear all','Xóa tất cả'),'bfeClear()',!d.slots.some(Boolean))+'</div><div class="bf-legend"><span><i class="root"></i>'+t('Bass','Bass')+'</span><span><i class="chord"></i>'+t('Chord tone','Nốt hợp âm')+'</span><span><i class="scale"></i>'+t('Scale tone','Nốt âm giai')+'</span><span><i class="passing"></i>'+t('Tension','Nốt căng')+'</span><span>→ '+t('Next bass','Bass kế tiếp')+'</span></div>'+
 warning+'<div class="bfe-analysis" role="status"><strong>'+bfEsc(n?n.name+' · '+bfgRole(n):selected?.kind==='rest'?t('Rest','Nghỉ'):bfeHeld(d,bfeCursor)?t('Held note','Giữ nốt trước'):t('Empty slot','Ô trống'))+'</strong><p>'+bfEsc(n?bfeExplain(n,ctx):t('Tap a fret to see why its note may work with the active chord.','Bấm ngăn đàn để hiểu vì sao nốt có thể phù hợp với hợp âm đang xét.'))+'</p><small>'+t(...bfgGenres[d.genre].tip)+'</small></div></section>'+
 '<section class="card section bfe-context"><div class="section-title"><h2>'+t('Custom Fill Editor','Tự tạo bass fill')+'</h2>'+btn(t('New draft','Bản nháp mới'),'bfeNew()')+'</div><div class="bfe-route"><strong>'+bfEsc(d.current)+'</strong><span>→</span><strong>'+bfEsc(d.next)+'</strong><small>'+t('Target bass','Bass đích')+': '+bfEsc(ctx.next.bassName)+'</small></div>'+
 transition+'<p class="small">'+t('Changing the transition keeps your entered notes; only the harmonic analysis changes.','Đổi đoạn chuyển vẫn giữ các nốt đã nhập; chỉ thay đổi phân tích hòa âm.')+'</p>'+fold('bfe-setup',t('Genre, key and timing','Thể loại, tông và nhịp'),'<div class="bfe-controls">'+field('genre',t('Genre','Thể loại'),Object.entries(bfgGenres).map(([k,g])=>[k,t(...g.label)]),d.genre)+field('key',t('Key','Tông'),songNames.map((v,i)=>[i,bfgScaleInfo(i,d.mode,i===d.key?d.tonic:'auto').tonic]),d.key)+field('mode',t('Scale','Âm giai'),Object.keys(bfScaleModes).map(m=>[m,t(...bfgModeLabels[m])]),d.mode)+field('beats',t('Beats per bar','Phách mỗi ô nhịp'),[3,4],d.beats)+field('division',t('Subdivisions','Chia phách'),[[1,t('Quarter','Nốt đen')],[2,t('Eighth','Móc đơn')],[4,t('Sixteenth','Móc kép')]],d.division)+'<div class="field"><label for="bfe-bpm">BPM</label><input id="bfe-bpm" type="number" min="40" max="220" value="'+d.bpm+'" onchange="bfeSetting(\'bpm\',this.value)"></div></div><p class="small">'+bfEsc(ctx.spelling.tonic+' '+t(...bfgModeLabels[d.mode])+' · '+ctx.spelling.names.join(' · '))+'</p>')+'</section>'+
 '<section class="card section bfe-library"><div class="section-title"><h2 id="bfe-library-title" tabindex="-1">'+t('My saved fills','Fill đã lưu')+'</h2><span class="small">'+bfeState.saved.length+'/'+bfeLimit+'</span></div><div class="field"><label for="bfe-name">'+t('Fill name','Tên fill')+'</label><input id="bfe-name" maxlength="80" value="'+bfEsc(d.name)+'" oninput="bfeDraftName(this.value)" placeholder="'+t('Name your fill','Đặt tên cho fill')+'"></div><div class="bfe-actions">'+btn(t('Save','Lưu'),'bfeSave()',false,'bfe-save')+btn(t('Save as new','Lưu thành bản mới'),'bfeSave(true)',false,'bfe-save-new')+'</div><p class="small">'+t('Fills and the draft are stored in this browser, not synced. Rename and delete affect saved copies only.','Fill và bản nháp lưu trong trình duyệt, không đồng bộ. Đổi tên và xóa áp dụng cho bản đã lưu.')+'</p><p id="bfeStorageStatus" class="small" role="status">'+bfEsc(bfeStatusText())+'</p>'+
 (bfeState.saved.length?'<div class="bfe-saved">'+bfeState.saved.map(x=>'<div class="bfe-item"><div><strong>'+bfEsc(x.draft.name)+'</strong><small>'+bfEsc(x.draft.current+' → '+x.draft.next)+(x.id===bfeState.activeId?' · '+t('Open','Đang mở'):'')+'</small></div><div class="bfe-actions">'+btn(t('Open','Mở'),'bfeLoad('+x.id+')')+btn(t('Rename','Đổi tên'),'bfeRename('+x.id+')',false,'bfe-rename-'+x.id)+btn(t('Delete','Xóa'),'bfeDelete('+x.id+')')+'</div></div>').join('')+'</div>':'<p class="small">'+t('No saved fills yet.','Chưa có fill đã lưu.')+'</p>')+
 (bfeOtherDrafts.length?'<h3>'+t('Unsaved drafts from other tabs or visits','Bản nháp chưa lưu từ tab hoặc lần mở khác')+'</h3><div class="bfe-saved bfe-drafts">'+bfeOtherDrafts.map((x,i)=>{const notes=x.draft.slots.filter(bfeValidNote).length;return '<div class="bfe-item"><div><strong>'+bfEsc(x.draft.name||t('Untitled draft','Bản nháp chưa đặt tên'))+'</strong><small>'+bfEsc(x.draft.current+' → '+x.draft.next)+' · '+notes+' '+t('notes','nốt')+'</small></div><div class="bfe-actions">'+btn(t('Open draft','Mở bản nháp'),'bfeOpenDraft('+i+')')+btn(t('Discard','Bỏ'),'bfeDiscardDraft('+i+')')+'</div></div>'}).join('')+'</div>':'')+'</section></div>';
}
