// Runs in the page's head, before anything is painted, so neither the light nor the language flashes.
import { LANGUAGES } from "./languages";

export const LIGHT_KEY = "taal.light";
export const LANGUAGE_KEY = "taal.language";

const others = LANGUAGES.filter((l) => l.ready && l.id !== "en").map((l) => l.id);

/** The light chosen last time, or the phone's own. And if another language was chosen, the words wait for it. */
export const HEAD_SCRIPT = `(function(){
var d=document.documentElement,get=function(k){try{return localStorage.getItem(k)}catch(e){return null}};
d.dataset.js="";
d.dataset.light=get("${LIGHT_KEY}")||(matchMedia("(prefers-color-scheme: light)").matches?"day":"night");
var l=get("${LANGUAGE_KEY}");
if(${JSON.stringify(others)}.indexOf(l)>-1){d.lang=l==="od"?"or":l;d.dataset.words="waiting"}
})()`.replaceAll("\n", "");
