/* global document */
import {createRequire} from "node:module";
import fs from "node:fs";
import assert from "node:assert/strict";
import {presentParts, bindTraining} from "../scripts/sheets/presentation.mjs";
import {getKaihouCharacterSheetClass} from "../scripts/sheets/kaihou-character-sheet.mjs";
const require = createRequire(import.meta.url);
const {JSDOM} = require("jsdom");
const h = require("handlebars");
const {window} = new JSDOM("<body/>");
globalThis.document = window.document;
globalThis.Option = window.Option;
const read = path => fs.readFileSync(path, "utf8");
const render = (file, ctx) => h.compile(read(file.replace("modules/naruto-d20-kaihou/","")))(ctx);
h.registerHelper({eq:(a,b)=>a===b,localize:k=>k,concat:(...x)=>x.slice(0,-1).join(""),disabled:x=>x?"disabled":"",checked:x=>x?"checked":"",not:x=>!x,and:(a,b)=>a&&b,or:(a,b)=>a||b,gte:(a,b)=>a>=b,numberFormat:x=>x});
for (const file of fs.readdirSync("templates/actor")) h.precompile(read("templates/actor/"+file));
globalThis.game={i18n:{localize:k=>k}};
globalThis.foundry={applications:{handlebars:{renderTemplate:render}}};
globalThis.pf1={applications:{actor:{CharacterSheetPF:class {
  async _renderFrame(){
    const frame=document.createElement("div");
    frame.innerHTML='<button class="toggle-mode play"><span class="play-mode" data-action="toggleMode">Play</span><span class="edit-mode" data-action="toggleMode">Edit</span></button>';
    return frame;
  }
}}}};
const Sheet=getKaihouCharacterSheetClass();
const sheet=new Sheet();
sheet.isEditable=true;
const frame=await sheet._renderFrame();
const button=frame.firstChild;
let count=0;
frame.addEventListener("click",e=>{
  if(e.target.closest("[data-action]")) {
    count++;
    button.classList.toggle("play");
    button.classList.toggle("edit");
  }
});
for(let i=0;i<12;i++) {
  (i%3 ? button : button.querySelector(button.classList.contains("play")?".play-mode":".edit-mode")).click();
  assert.equal(count,i+1);
}
for(const hasChakra of [false,true]) for(const editable of [false,true]){
  const combat=document.createElement("section");
  combat.innerHTML='<header></header><section class="attacks-body"></section><div class="defenses"></div>';
  const attacks=[{id:"weapon",items:[]},{path:"combat.weaponLike",items:[],interface:{create:true},create:{type:"attack"}}];
  await presentParts({combat},{attacks,editable,kaihou:{hasChakra},items:[]});
  assert.equal(combat.querySelectorAll("[data-action=createItem]").length,Number(editable));
  assert.equal(combat.querySelectorAll("details").length,4);
}
const groups=[1,2].map(rank=>({rank,rows:[true,false].map(favorite=>({id:rank+String(favorite),favorite,rank,name:"Test "+rank,activation:"Std",disc:"nin",learning:{effectivelyLearned:favorite}}))}));
const state={search:"",training:"all",discipline:"all"};
for(let i=0;i<2;i++){
 document.body.innerHTML=render("templates/actor/chakra.hbs",{editable:true,kaihou:{catalogue:{groups}}});
 const root=document.body;
 bindTraining(root,state);
 const get=s=>root.querySelector(s);
 if(!i){
   get("[data-filter=favorite]").click();
   get("[data-filter=rank]").value="2";
   get("[data-filter=rank]").dispatchEvent(new window.Event("change"));
 }
 assert.equal(get("[data-count]").textContent,"1/4");
 if(i) {
   get("[data-clear]").click();
   assert.equal(get("[data-count]").textContent,"4/4");
 }
}
console.log("Mode dispatch, empty attacks, combat folds, template compilation and combined filters passed");
