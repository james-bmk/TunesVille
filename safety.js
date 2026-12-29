'use strict';
// Shared defensive helpers. All inputs, including browser-local storage, are untrusted.
function flOwn(o,k){return typeof k==='string'&&Object.prototype.hasOwnProperty.call(o,k);}
function flNumber(value,min,max,fallback,integer=false){
 if(typeof value!=='number'&&typeof value!=='string')return fallback;
 if(typeof value==='string'&&!value.trim())return fallback;
 const n=Number(value);return Number.isFinite(n)?Math.max(min,Math.min(max,integer?Math.round(n):n)):fallback;
}
function flString(value,max,fallback=''){return typeof value==='string'?value.slice(0,max):fallback;}
function flBool(value,fallback=false){return typeof value==='boolean'?value:fallback;}
// Keeps an older tab from writing its in-memory copy over a newer save from another tab.
// sync() loads a value this tab has not seen; write() refuses to replace one, so the edit can be redone on top of it.
function flTabStore(key,load){
 const read=()=>{try{return localStorage.getItem(key)}catch{return null}};
 let seen=read();
 const sync=()=>{const raw=read();if(raw===null||raw===seen)return false;seen=raw;return load(raw)===true;};
 return {sync,write(value){if(sync())return false;localStorage.setItem(key,value);seen=value;return true;}};
}
async function flReadResponse(response,maxBytes){
 const size=Number(response.headers.get('content-length'));
 if(Number.isFinite(size)&&size>maxBytes)throw Error('Response too large.');
 if(!response.body?.getReader){const text=await response.text();if(text.length>maxBytes)throw Error('Response too large.');return text;}
 const reader=response.body.getReader(),decoder=new TextDecoder();let count=0,text='';
 try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>maxBytes)throw Error('Response too large.');text+=decoder.decode(value,{stream:true});}return text+decoder.decode();}
 catch(error){try{await reader.cancel()}catch{}throw error;}
 finally{try{reader.releaseLock()}catch{}}
}
