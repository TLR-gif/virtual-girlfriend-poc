const test=require("node:test");
const assert=require("node:assert/strict");
const image=require("../ui/scene-images.js");
const core=require("../core/game-state.js");
test("image options use actual visual state, wardrobe, seed and channel; avatar remains distinct",()=>{
 const p={id:"c",name:"Jamie",gender:"female",age:30,permanent_seed:913,physical:{hairColor:"brown hair"},general_outfit_style:{style:"casual"}};
 const g=core.createGame({player:{id:"p",name:"Alex",age:35,gender:"male"},mode:"quick"});
 g.addCharacter(p);g.startScene({characterId:"c",channel:"in_person",situation:"Meeting",location:"Park"});
 const bridge={seedOf:()=>123,appearanceFor:()=>({identity:{physical:p.physical},ai:{clothing:[{description:"jacket",color:"blue",configuration:"closed",condition:"intact"}],posture:"standing",expression:"smiling",gaze:"away"}})};
 const options=image.options(g.getSnapshot(),bridge,"desktop");assert.match(options.prompt,/first-person/);assert.match(options.prompt,/blue jacket closed intact/);assert.match(options.prompt,/brown hair/);assert.equal(options.seed,913);assert.equal(options.resolution,"768x512");assert.equal(image.nextSeed(913),923);assert.equal(image.nextSeed(999999999),10);
 assert.match(image.avatarOptions(p,bridge).prompt,/profile photograph/);assert.equal(image.avatarOptions(p,bridge).resolution,"512x512");
});
test("image bytes stay external; invalid results fail without invented data",async()=>{
 const b=await image.toBlob({dataUrl:"data:image/png;base64,iVBORw0KGgo="});assert.equal(b.type,"image/png");assert.ok(b.size);
 await assert.rejects(image.toBlob({url:"https://example.com/image.jpg"}),/no valid image data/);
 const g=core.createGame({player:{id:"p",name:"Alex",age:35,gender:"male"},mode:"quick"});g.addCharacter({id:"c",name:"Jamie",age:30});
 const before=g.getClock().elapsedSeconds;g.setProfileAvatar("c","sha256:"+"a".repeat(64));assert.equal(g.getSnapshot().characters.c.avatarRef,"sha256:"+"a".repeat(64));assert.equal(g.getClock().elapsedSeconds,before);
 assert.throws(()=>g.setProfileAvatar("c","data:image/png;base64,xxxxx"),/Invalid saved image reference/);
});
