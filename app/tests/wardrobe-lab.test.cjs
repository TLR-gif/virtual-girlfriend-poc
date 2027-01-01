const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const G=require("../core/game-state"),W=require("../core/wardrobe-engine"),P=require("../modules/paper-doll/paper-doll"),catalog=require("../data/wardrobe-catalog.json");
test("lab loads, applies a simulated turn, inspects state and runs independent checks in DOM harness",async()=>{
 const nodes=new Map();
 class El{constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.style={};this.classList={toggle(){}};this.value="";this.textContent="";this.ownerDocument=doc;}get options(){return this.children;}append(...xs){this.children.push(...xs);}replaceChildren(...xs){this.children=xs;}setAttribute(){}addEventListener(){}}
 const doc={baseURI:"http://localhost/app/tools/wardrobe-lab/",createElement:t=>new El(t),getElementById:id=>{if(!nodes.has(id))nodes.set(id,new El("div"));return nodes.get(id);}};
 const get=id=>doc.getElementById(id);get("actor").value="player";get("changes").value='[{"action":"remove","id":"item-1","placement":"chair"}]';
 const context=vm.createContext({document:doc,URL,console,VGLabRules:require("../data/wardrobe-rules.json")});for(const file of ["../core/game-state.js","../core/wardrobe-engine.js","../modules/paper-doll/paper-doll.js","../tools/wardrobe-lab/import.js"])vm.runInContext(fs.readFileSync(path.join(__dirname,file),"utf8"),context);vm.runInContext("globalThis.fetch=async()=>({ok:true,json:async()=>JSON.parse("+JSON.stringify(JSON.stringify(catalog))+")})",context);
 await vm.runInContext(fs.readFileSync(path.join(__dirname,"../tools/wardrobe-lab/lab.js"),"utf8"),context);
 assert.match(get("status").textContent,/Ready/);assert.equal(get("actors").children.length,2);
 const initial=JSON.parse(get("snapshot").textContent);
 const all=(node)=>[node,...node.children.flatMap(all)], find=(node,txt)=>all(node).find(n=>n.textContent===txt);
 assert.match(get("source-count").textContent,/85 presets · 200 situations · 1918 alternatives/);
 assert.equal(get("historical-situation").children.length,200);
 assert.equal(get("historical-options").children.length,catalog.historical_situations.situations[0].options.length);
 assert.ok(find(get("actors"),"Current wardrobe state"));
 const traits=(card)=>all(card).filter(n=>n.tagName==="dd").map(n=>n.textContent);
 const physicalBefore=traits(get("actors").children[0]);assert.equal(physicalBefore.length,7);
 assert.ok(find(get("actors"),"Randomize physical traits"));
 assert.ok(all(get("actors")).filter(n=>n.tagName==="select").every(n=>!n.children.some(o=>o.value==="destroyed")));
 assert.ok(all(get("actors")).some(n=>n.className==="garment-thumb"));

 assert.ok(find(get("actors"),"Status: WORN / PUESTA"));
 get("apply").onclick();const updated=JSON.parse(get("snapshot").textContent);assert.equal(updated.wardrobe.player.items[0].status,"removed");assert.deepEqual(updated.wardrobe.character,initial.wardrobe.character);
 assert.ok(find(get("actors").children[0],"Status: REMOVED / RETIRADA"));assert.deepEqual(traits(get("actors").children[0]),physicalBefore);
 assert.ok(all(get("actors").children[0]).some(n=>n.textContent.includes("Camisa/blusa [item-1] (chair)")));
 const playerCard=get("actors").children[0],preset=all(playerCard).find(n=>n.tagName==="select"&&n.children.length===85);
 preset.value="9";preset.onchange();assert.equal(find(playerCard,"Apply original outfit").disabled,true);
 preset.value="0";preset.onchange();assert.equal(find(playerCard,"Apply original outfit").disabled,false);
 find(playerCard,"Apply original outfit").onclick();
 const presetState=JSON.parse(get("snapshot").textContent);assert.ok(["tshirt","trousers","shoes"].every(t=>presetState.wardrobe.player.items.some(i=>i.type===t&&i.status==="worn")));assert.ok(presetState.wardrobe.player.items.every(i=>i.status==="worn"));
 assert.deepEqual(presetState.wardrobe.character,initial.wardrobe.character);
 const newPlayerCard=get("actors").children[0];assert.ok(find(newPlayerCard,"Generation log / Registro de tiradas"));const mode=all(newPlayerCard).find(n=>n.tagName==="select"&&n.children.some(o=>o.value==="change"));mode.value="change";mode.onchange();find(newPlayerCard,"Apply original outfit").onclick();const changed=JSON.parse(get("snapshot").textContent).wardrobe.player;assert.ok(changed.items.some(i=>i.status==="removed"));assert.equal(new Set(changed.items.map(i=>i.id)).size,changed.items.length);assert.equal(changed.items.filter(i=>i.type==="shoes"&&i.status==="worn").length,1);
 get("historical-situation").value="in_person_nsfw_002";get("historical-situation").onchange();get("historical-choice").value="0";get("historical-actor").value="character";get("historical-apply").onclick();const historical=JSON.parse(get("snapshot").textContent);assert.ok(historical.wardrobe.character.items.some(i=>i.type==="sneakers"));assert.deepEqual(historical.wardrobe.player,changed);
 get("selftest").onclick();assert.match(get("report").textContent,/PASS Actor isolation/);assert.doesNotMatch(get("report").textContent,/FAIL/);
 get("import-json").value=JSON.stringify({name:"Imported Alex",age:32,gender:"female",outfit:"Casual T-shirt and jeans"});get("parse-import").onclick();get("import-character").value="import-0";get("load-import").onclick();const loaded=JSON.parse(get("snapshot").textContent);assert.equal(loaded.characters.character.name,"Imported Alex");assert.ok(loaded.wardrobe.character.initialized);assert.equal(loaded.player.name,"Dummy Player");get("reset").onclick();assert.equal(JSON.parse(get("snapshot").textContent).wardrobe.player.items[0].status,"worn");assert.equal(JSON.parse(get("snapshot").textContent).characters.character.name,"Dummy Character");
});
