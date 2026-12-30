'use strict';
// Colour themes. A theme changes surfaces and the accent only; the note colours that carry musical
// meaning (--mint, --scale, --key-note, --key-root) stay the same. Colours are in tunesville.css.
const flThemeKey='fretlab-theme-v1';
const flThemes={violet:['Violet','#090b14'],rose:['Rose','#140b12'],forest:['Forest','#08120e'],amber:['Amber','#130f0a']};
let flTheme='violet';
try{const saved=localStorage.getItem(flThemeKey);if(flOwn(flThemes,saved))flTheme=saved}catch{}
function flApplyTheme(){
 if(document.documentElement?.dataset)document.documentElement.dataset.theme=flTheme;
 document.querySelector('meta[name="theme-color"]')?.setAttribute?.('content',flThemes[flTheme][1]);
 for(const b of document.querySelectorAll('[data-theme-pick]'))b.setAttribute('aria-pressed',String(b.dataset.themePick===flTheme));
}
// Changing the theme repaints in place, so nothing that is playing or typed is lost.
function setTheme(name){
 if(!flOwn(flThemes,name))return;flTheme=name;
 try{localStorage.setItem(flThemeKey,name)}catch{}
 flApplyTheme();
}
function themePicker(){
 return '<details class="theme-menu"><summary aria-label="Color theme" title="Color theme"><span class="theme-dot" aria-hidden="true"></span></summary><div class="theme-list" role="group" aria-label="Color theme">'+
  Object.entries(flThemes).map(([id,[name]])=>`<button type="button" data-theme-pick="${id}" aria-pressed="${id===flTheme}" onclick="setTheme('${id}')"><span class="theme-dot theme-dot-${id}" aria-hidden="true"></span><span>${name}</span></button>`).join('')+'</div></details>';
}
window.addEventListener?.('storage',e=>{if(e.key===flThemeKey&&flOwn(flThemes,e.newValue)){flTheme=e.newValue;flApplyTheme()}});
flApplyTheme();
