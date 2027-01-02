/* Image options use the validated L&F photographic framing and the authoritative
   Character/Appearance/Wardrobe projection. No additional text-AI call. */
(function(g){
"use strict";
const STYLE="Photorealistic natural camera photograph, lifelike skin texture, realistic anatomy, natural light, photographic detail.";
const NEGATIVE="illustration, cartoon, anime, comic, drawing, painting, 3D render, CGI, doll, plastic skin, oversaturated, text, watermark, distorted anatomy, nudity, explicit content";
function options(snap,bridge,device){
  const scene=snap.scene,p=snap.characters[scene.participants[1]],appearance=bridge.appearanceFor(snap,p.id);
  const pov=scene.channel==="in_person",wide=device==="desktop";
  const framing=pov?"Photorealistic first-person human-eye view, exactly what the protagonist sees in the current physical scene. Natural eye-level perspective. Show only visible people and surroundings.": "Natural candid webcam still, eye-level fixed camera.";
  const physical=Object.values(appearance.identity.physical).filter(x=>typeof x==="string").join(", ");
  const clothing=appearance.ai.clothing.map(x=>[x.color,x.description||x.type,x.configuration,x.condition].filter(Boolean).join(" ")).join("; ");
  const time=new Date(Date.parse(snap.clock.startAt+":00Z")+(snap.clock.elapsedSeconds??snap.clock.elapsedMinutes*60)*1000).toISOString().slice(11,16);
  const prompt=[framing,wide?"Wide landscape framing.":"Square framing.", "Current scene: "+scene.situation, "Location: "+scene.location,
    "When visible, "+p.name+" is an adult "+p.age+"-year-old "+p.gender+" with "+physical+".",
    "Current clothing: "+(clothing||"no confirmed garment description; avoid inventing details, keep the composition non-explicit")+".",
    "Posture: "+appearance.ai.posture+"; expression: "+appearance.ai.expression+"; gaze: "+appearance.ai.gaze+".",
    "In-game time: "+time+"; plausible lighting.",STYLE].join(" ");
  return {prompt,negativePrompt:NEGATIVE+(pov?", selfie, third-person view of the protagonist, video call interface, screen overlay, visible camera apparatus":""),seed:Number.isInteger(p.permanent_seed)&&p.permanent_seed>0?p.permanent_seed:bridge.seedOf(p)%999999999+1,guidanceScale:9,resolution:wide?"768x512":"512x512"};
}
function avatarOptions(p,bridge){
 const physical=Object.values(p.physical||{}).filter(x=>typeof x==="string").join(", ");
 return {prompt:["Natural dating profile photograph of one adult "+p.age+"-year-old "+p.gender+".",physical,"Head and shoulders portrait, facing camera, natural candid expression. Clothing style: "+(p.general_outfit_style?.style||"casual"),STYLE].join(" "),negativePrompt:NEGATIVE,seed:Number.isInteger(p.permanent_seed)&&p.permanent_seed>0?p.permanent_seed:bridge.seedOf(p)%999999999+1,guidanceScale:9,resolution:"512x512"};
}
function nextSeed(seed){return (seed+9)%999999999+1;}
async function toBlob(response){
 const url=typeof response==="string"?response:response?.dataUrl;
 if(typeof url!=="string"||!/^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(url))throw Error("Perchance returned no valid image data.");
 const blob=await (await fetch(url)).blob();if(!blob.size)throw Error("Empty image");
 // The browser must actually decode the picture before the saved frame is shown.
 if(typeof createImageBitmap==="function"){const bitmap=await createImageBitmap(blob);bitmap.close();}
 return blob;
}
const api=Object.freeze({options,avatarOptions,nextSeed,toBlob});if(typeof module==="object"&&module.exports)module.exports=api;else g.VGSceneImages=api;
})(globalThis);
