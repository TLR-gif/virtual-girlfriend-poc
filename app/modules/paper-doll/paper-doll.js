(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.VGPaperDoll=api;})(globalThis,function(){
"use strict";
// Exact logical Character Engine v1.1.0 labels; rendering maps do not define new trait values.
const physicalCatalog=Object.freeze({"skinColor": ["very fair skin", "fair skin", "light skin", "light-medium skin", "medium skin", "olive skin", "tan skin", "brown skin", "dark brown skin", "deep skin tone"], "hairStyle": ["straight hair", "wavy hair", "curly hair", "coily hair", "short hair", "bob haircut", "long hair", "ponytail hairstyle", "hair in a bun", "braided hair"], "hairColor": ["black hair", "dark brown hair", "brown hair", "light brown hair", "blonde hair", "platinum blonde hair", "red hair", "auburn hair", "grey hair", "white hair"], "facialHair": ["clean-shaven face", "light stubble", "short stubble", "short beard", "full beard", "long beard", "goatee", "mustache", "mustache and beard"], "bodyType": ["very thin body", "thin body", "average body type", "curvy body", "fat body"], "height": ["short stature", "average height", "tall stature"], "breastSize": ["petite breasts", "perky breasts", "medium breasts", "big breasts", "huge breasts"]});
const palette={skin:Object.fromEntries(physicalCatalog.skinColor.map((k,i)=>[k,[["#f9e8d8","#f2dbc5","#e9c2a5","#ddb28e","#cfa27c","#b99b6f","#b68156","#9d6949","#80523b","#5e382d"][i],["#bd9b86","#b18b76","#a97d66","#9f7358","#92664d","#766044","#795438","#654130","#4b3027","#37231c"][i]]])),hair:Object.fromEntries(physicalCatalog.hairColor.map((k,i)=>[k,["#29272b","#493024","#694735","#a47b52","#d9b670","#eee0ac","#a34f36","#774331","#a5a3a3","#eee5dc"][i]]))};
const hairMap=Object.fromEntries(physicalCatalog.hairStyle.map((k,i)=>[k,["straight","long wavy","curly","coily","short","bob","long straight","ponytail","bun","braids"][i]]));
const beardMap=Object.fromEntries(physicalCatalog.facialHair.map((k,i)=>[k,["none","stubble","short stubble","short beard","full beard","long beard","goatee","moustache","combo"][i]]));
const builds=Object.fromEntries(physicalCatalog.bodyType.map((k,i)=>[k,[.79,.88,1,1.15,1.3][i]]));
const heights=Object.fromEntries(physicalCatalog.height.map((k,i)=>[k,[.78,.89,1][i]]));
// A single frontal pose: shoulders at y=69, wrists y=148, waist y=137,
 // hip y=159, knee y=228, ankle y=288. Every garment shares this rig.
const adultHead={scale:.79,x:90,y:61};
const chestProfiles=Object.fromEntries(physicalCatalog.breastSize.map((key,i)=>[key,{volume:[2,4,6,8,10][i],width:[11,12.5,14,15.5,17][i]}]));
function headTransform(gender,type){return ["hat","glasses","mask"].includes(type)?{origin:"50% "+(adultHead.y/330*100)+"%",scale:"scale("+adultHead.scale+")"}:null;}
const mirror='transform="translate(180 0) scale(-1 1)"';
const armShape="M65 70 C55 68 51 77 50 89 L42 125 Q39 138 43 148 L40 155 Q40 161 44 165 L47 166 L49 160 L50 166 Q53 169 55 163 L58 152 L61 142 L70 102 Q73 79 65 70Z";
const slimArm="M65 70 C57 69 54 77 53 89 L45 125 Q42 139 45 148 L42 155 Q41 161 45 165 L48 166 L49 160 L50 166 Q53 169 55 163 L58 152 L61 142 L70 102 Q73 79 65 70Z";
const legShape="M73 151 C67 154 64 174 67 193 Q73 211 74 226 C72 240 72 257 75 274 L76 286 Q75 292 69 297 Q63 303 67 306 Q74 309 85 306 L88 301 L87 284 Q85 268 88 250 Q90 236 86 224 Q86 207 89 188 L90 164Z";
function torsoShape(male,profile){
 const shoulder=male?58:62,waist=male?69:75,hip=male?69:66,side=male?67:70-profile.volume*.15;
 return 'M83 51 L82 60 Q77 64 '+shoulder+' 69 Q55 72 61 87 Q'+side+' 97 70 111 Q'+waist+' 125 '+waist+' 137 C'+waist+' 147 '+hip+' 149 '+hip+' 160 Q'+hip+' 174 77 181 Q85 185 90 181 Q95 185 103 181 Q'+(180-hip)+' 174 '+(180-hip)+' 160 C'+(180-hip)+' 149 '+(180-waist)+' 147 '+(180-waist)+' 137 Q'+(180-waist)+' 125 110 111 Q'+(180-side)+' 97 119 87 Q126 75 '+(180-shoulder)+' 69 Q103 64 98 60 L97 51Z';
}
const mix=(hex,target,t)=>"#"+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*(1-t)+target*t).toString(16).padStart(2,"0")).join("");
function sculptureDefs(skin,shade,hair){
 const light=mix(skin,255,.35),mid=skin,dark=mix(shade,0,.18),warm=mix(skin,0,.13),glow=mix(skin,255,.56);
 return '<defs><linearGradient id="torso" x1="0" x2="1" y1=".1" y2=".22"><stop stop-color="'+dark+'"/><stop offset=".18" stop-color="'+warm+'"/><stop offset=".45" stop-color="'+light+'"/><stop offset=".64" stop-color="'+mid+'"/><stop offset=".86" stop-color="'+shade+'"/><stop offset="1" stop-color="'+dark+'"/></linearGradient><linearGradient id="limb" x1="0" x2="1" y1="0" y2=".12"><stop stop-color="'+dark+'"/><stop offset=".24" stop-color="'+warm+'"/><stop offset=".56" stop-color="'+light+'"/><stop offset=".82" stop-color="'+mid+'"/><stop offset="1" stop-color="'+shade+'"/></linearGradient><radialGradient id="head" cx=".62" cy=".35" r=".72"><stop stop-color="'+light+'"/><stop offset=".62" stop-color="'+mid+'"/><stop offset="1" stop-color="'+dark+'"/></radialGradient><radialGradient id="light"><stop stop-color="'+glow+'" stop-opacity=".85"/><stop offset="1" stop-color="'+glow+'" stop-opacity="0"/></radialGradient><radialGradient id="shadow"><stop stop-color="'+dark+'" stop-opacity=".62"/><stop offset="1" stop-color="'+dark+'" stop-opacity="0"/></radialGradient><linearGradient id="hair"><stop stop-color="'+mix(hair,0,.22)+'"/><stop offset=".48" stop-color="'+mix(hair,255,.24)+'"/><stop offset=".72" stop-color="'+hair+'"/><stop offset="1" stop-color="'+mix(hair,0,.27)+'"/></linearGradient></defs>';
}
function breastVolume(profile){
 const {width:w,volume:v}=profile,y=96+v*.45;
 // Molded mannequin surfaces only: broad light and shadow, no anatomical surface detail.
 return '<g data-part="chest-volume"><ellipse cx="80" cy="'+(y+5)+'" rx="'+(w*.78)+'" ry="'+(12+v*.5)+'" fill="url(#shadow)" opacity=".55"/><ellipse cx="100" cy="'+(y+5)+'" rx="'+(w*.78)+'" ry="'+(12+v*.5)+'" fill="url(#shadow)" opacity=".55"/><ellipse cx="79" cy="'+(y-3)+'" rx="'+(w*.72)+'" ry="'+(11+v*.47)+'" fill="url(#light)" opacity=".8"/><ellipse cx="100" cy="'+(y-3)+'" rx="'+(w*.72)+'" ry="'+(11+v*.47)+'" fill="url(#light)" opacity=".8"/></g>';
}
function randomAppearance(gender="female",rng=Math.random){
 const male=gender==="male",out={gender:male?"male":"female"};
 for(const [key,values] of Object.entries(physicalCatalog)){if(key==="facialHair"&&!male||key==="breastSize"&&male)continue;out[key]=values[Math.floor(rng()*values.length)];}
 return out;
}
function normalizeAppearance(a={},gender="female"){
 const male=(a.gender||gender)==="male",out={gender:male?"male":"female"};
 const defaults={skinColor:"light skin",hairStyle:"short hair",hairColor:"brown hair",facialHair:"clean-shaven face",bodyType:"average body type",height:"average height",breastSize:"medium breasts"};
 for(const [key,values] of Object.entries(physicalCatalog)){if(key==="facialHair"&&!male||key==="breastSize"&&male)continue;out[key]=values.includes(a[key])?a[key]:defaults[key];}
 return out;
}
const hairFront={
 straight:"M70 34 Q64 9 90 8 Q116 8 111 35 L106 33 L106 24 H74 L74 33Z",
 coily:"M69 34 Q59 31 64 23 Q54 19 64 11 Q63 2 74 5 Q78 -1 85 5 Q91 -2 98 5 Q108 0 111 9 Q122 10 119 19 Q125 28 111 34 L106 25 Q99 31 91 23 Q80 30 74 24Z",
 buzz:"M70 31 Q66 8 90 8 Q114 8 110 31 L107 22 Q90 12 73 22Z",
 short:"M70 34 Q62 10 82 9 Q99 3 112 18 L111 34 L105 23 Q88 27 75 22Z",
 "side part":"M70 34 Q63 12 82 7 Q111 4 113 31 L106 33 L102 18 Q90 29 73 25Z",
 curly:"M70 35 Q59 31 65 23 Q59 13 70 12 Q72 2 83 7 Q93 -1 100 8 Q118 4 115 18 Q123 27 110 36 L105 23 Q95 29 85 23 Q78 29 73 24Z",
 bob:"M69 51 Q60 28 68 15 Q80 4 97 8 Q117 9 115 36 Q116 54 108 57 L105 51 L107 26 Q94 17 74 29 L76 51 Q74 57 70 55Z",
 "long straight":"M68 35 Q62 10 90 7 Q119 8 113 35 L108 69 L102 68 L107 25 Q90 19 74 28 L79 68 L72 69Z",
 "long wavy":"M69 35 Q61 9 90 7 Q119 9 113 35 Q108 48 115 58 L110 76 L103 70 Q109 47 106 26 Q89 17 74 28 Q70 51 77 69 L70 76 Q64 57 69 35Z",
 ponytail:"M70 34 Q64 11 89 8 Q114 11 111 34 L106 26 Q91 17 74 26Z",
 bun:"M70 34 Q64 12 90 8 Q113 12 111 34 L105 24 Q90 16 75 25Z",
 braids:"M70 34 Q64 12 90 8 Q113 12 111 34 L106 23 L90 19 L74 24Z"
};
const hairBack={
 bob:'<path d="M66 31 Q62 8 90 8 Q121 9 115 50 Q116 59 109 62 Q104 63 96 58 Q83 63 72 61 Q64 59 66 31Z"/>',
 "long straight":'<path d="M66 30 Q62 8 90 8 Q118 8 114 30 L120 107 Q90 116 60 107Z"/>',
 "long wavy":'<path d="M66 25 Q68 6 90 7 Q117 7 115 30 Q110 49 121 63 Q110 80 123 99 Q110 115 96 103 Q82 116 68 104 Q52 110 61 91 Q68 78 59 64 Q70 48 66 25Z"/>',
 ponytail:'<path d="M104 20 Q134 10 130 40 Q125 65 138 77 Q111 78 115 51 L104 29Z"/>',
 bun:'<ellipse cx="92" cy="12" rx="14" ry="11"/>',
 braids:'<path d="M69 34 Q61 45 68 52 Q57 61 66 69 Q56 77 66 89 L73 82 Q78 75 72 69 Q80 59 74 52 L78 36Z M111 34 Q119 45 112 52 Q123 61 114 69 Q124 77 114 89 L107 82 Q102 75 108 69 Q100 59 106 52 L102 36Z"/>'
};
const beardPaths={"short stubble":"M72 40 Q90 64 108 40 Q107 58 90 62 Q73 58 72 40Z","long beard":"M71 35 L77 44 Q90 40 103 44 L109 35 Q114 61 100 78 L90 90 L80 78 Q66 61 71 35Z",combo:"M71 38 L76 44 L82 48 Q90 39 98 48 L104 44 L109 38 Q109 61 90 66 Q71 61 71 38Z",stubble:'M72 40 Q90 64 108 40 Q107 58 90 62 Q73 58 72 40Z',moustache:'M90 45 Q84 42 79 48 Q85 48 90 47 Q95 48 101 48 Q96 42 90 45Z',goatee:'M84 49 Q90 53 96 49 L96 56 Q90 65 84 56Z',"short beard":'M71 38 L76 44 L82 48 Q90 43 98 48 L104 44 L109 38 Q109 60 90 65 Q71 60 71 38Z',"full beard":'M71 35 L77 44 Q90 40 103 44 L109 35 Q113 60 101 69 L90 74 L79 69 Q67 60 71 35Z'};
function bodySvg(appearance,{neutral=false}={}){
 const a=normalizeAppearance(appearance),[skin,shade]=neutral?["#c8cbca","#737b80"]:palette.skin[a.skinColor],hair=neutral?"#747b7c":palette.hair[a.hairColor],male=a.gender==="male",profile=chestProfiles[a.breastSize]||chestProfiles["medium breasts"];
 const head="translate(90 61) scale("+adultHead.scale+") translate(-90 -61)",hairstyle=hairMap[a.hairStyle],back=hairBack[hairstyle]||"",front=hairFront[hairstyle]||"";
 const headPath=male?'M70 31 Q66 17 75 10 Q90 3 105 10 Q114 17 110 31 L109 43 Q106 54 98 59 L82 59 Q74 54 71 43Z':'M70 31 Q66 17 77 10 Q89 4 103 10 Q114 17 110 31 L108 43 Q103 53 94 59 Q90 62 86 59 Q77 53 72 43Z';
 const arm=male?armShape:slimArm,body=torsoShape(male,profile),geometry='<path d="'+legShape+'"/><path '+mirror+' d="'+legShape+'"/><path d="'+arm+'"/><path '+mirror+' d="'+arm+'"/><path d="'+body+'"/>';
 const bodyDefs='<defs><clipPath id="body-outline">'+geometry+'</clipPath><linearGradient id="arm-fade" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="70" y2="99"><stop stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient><linearGradient id="leg-fade" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="155" y2="190"><stop stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="arm-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="180" height="330"><rect width="180" height="330" fill="url(#arm-fade)"/></mask><mask id="leg-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="180" height="330"><rect width="180" height="330" fill="url(#leg-fade)"/></mask></defs>';
 const limbs='<g data-part="fixed-frontal-limbs" clip-path="url(#body-outline)"><rect width="180" height="330" fill="url(#torso)"/><g fill="url(#limb)" mask="url(#leg-mask)"><path d="'+legShape+'"/><path '+mirror+' d="'+legShape+'"/></g><g fill="url(#limb)" mask="url(#arm-mask)"><path d="'+arm+'"/><path '+mirror+' d="'+arm+'"/></g></g>';
 const torso='<g data-part="adult-'+a.gender+'-outline" clip-path="url(#body-outline)"><ellipse cx="89" cy="127" rx="14" ry="25" fill="url(#light)" opacity=".28"/><ellipse cx="90" cy="66" rx="9" ry="7" fill="url(#shadow)" opacity=".45"/><path d="M65 73 Q76 69 84 73 M96 73 Q105 69 115 73" fill="none" stroke="'+shade+'" stroke-opacity=".28" stroke-width=".8" stroke-linecap="round"/>'+(male?'<g opacity=".55"><ellipse cx="77" cy="91" rx="13" ry="12" fill="url(#light)"/><ellipse cx="103" cy="91" rx="13" ry="12" fill="url(#light)"/></g>':breastVolume(profile))+'</g>';
 const face='<g transform="'+head+'" data-part="adult-head"><ellipse cx="70" cy="35" rx="3" ry="7" fill="url(#head)"/><ellipse cx="110" cy="35" rx="3" ry="7" fill="url(#head)"/><path d="'+headPath+'" fill="url(#head)" stroke="'+shade+'" stroke-width=".55"/><ellipse cx="81" cy="36" rx="6" ry="4" fill="url(#shadow)" opacity=".35"/><ellipse cx="99" cy="36" rx="6" ry="4" fill="url(#shadow)" opacity=".35"/><path d="M75 32 Q80 30 85 32 M95 32 Q100 30 105 32 M76 36 Q80 35 85 36 M95 36 Q100 35 104 36" stroke="'+shade+'" stroke-width="1.25" fill="none" stroke-linecap="round"/><path d="M90 35 L87 43 Q90 45 93 43 M84 49 Q90 49.5 96 49" stroke="'+shade+'" stroke-width=".9" fill="none" stroke-linecap="round"/><ellipse cx="91" cy="40" rx="2.5" ry="5" fill="url(#light)" opacity=".5"/>'+(front?'<path d="'+front+'" fill="url(#hair)" stroke="'+hair+'" stroke-width=".3"/>':"")+(male&&beardPaths[beardMap[a.facialHair]]?'<path d="'+beardPaths[beardMap[a.facialHair]]+'" fill="url(#hair)" opacity="'+(a.facialHair==="light stubble"?".28":a.facialHair==="short stubble"?".48":".92")+'"/>':"")+'</g>';
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 330"><title>Adult fashion mannequin</title>'+sculptureDefs(skin,shade,hair)+bodyDefs+'<ellipse cx="90" cy="312" rx="39" ry="6" fill="#171526" opacity=".23"/><g transform="'+head+'" fill="url(#hair)">'+back+'</g>'+limbs+torso+face+'</svg>';
}
const openable=["shirt","jacket","coat","cardigan","robe"],rollSleeves=["shirt","tshirt","sweater","hoodie","jacket","coat","cardigan","robe","top_generic"],rollLegs=["trousers","shorts","socks"];
function configurationOptions(type){return ["normal",...(openable.includes(type)?["open","closed","unfastened"]:[]),...(rollSleeves.includes(type)||rollLegs.includes(type)?["rolled"]:[]),"adjusted"];}
const clips={sleeves:"polygon(0 0,100% 0,100% 34%,63% 34%,63% 100%,37% 100%,37% 34%,0 34%)",shortSleeves:"polygon(0 0,100% 0,100% 29%,63% 29%,63% 100%,37% 100%,37% 29%,0 29%)",trousers:"inset(0 0 15% 0)",shorts:"inset(0 0 40% 0)",socks:"inset(85% 0 0 0)",open:"polygon(0 0,42% 0,42% 100%,0 100%,0 0,100% 0,100% 100%,58% 100%,58% 0)",unfastened:"polygon(0 0,46% 0,46% 100%,0 100%,0 0,100% 0,100% 100%,54% 100%,54% 0)"};
function visualState(type,configuration,condition){
 const supported=configurationOptions(type).includes(configuration),c=supported?configuration:"normal";
 return {configuration:c,supported,condition:["wet","dirty","damaged"].includes(condition)?condition:"intact",clip:c==="rolled"?(clips[type]||clips[["tshirt","top_generic"].includes(type)?"shortSleeves":"sleeves"]):c==="open"||c==="unfastened"?clips[c]:"",transform:c==="adjusted"?"translate(1.5%, -1%) rotate(-2deg)":"",fastened:c==="closed"};
}
const dataSvg=s=>"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(s);

function layers(state,catalog,{gender="female"}={}){
 const by=new Map(catalog.assets.map(a=>[a.id,a])),unknown=[],garments=[],omitted=[];
 for(const item of state.items||[]){if(item.status!=="worn"){omitted.push(item);continue;}const a=by.get(item.type);if(!a){unknown.push(item);continue;}const variant=(["jacket","coat","cardigan","robe"].includes(item.type)&&item.configuration==="closed")?"closed":(item.type==="shirt"&&["open","unfastened"].includes(item.configuration))?"open":null;garments.push({id:item.id,type:item.type,asset:variant?a.asset.replace(/\.svg$/,"-"+variant+".svg"):a.asset,z:a.z+({tights:-1,sweater:2,hoodie:2,jacket:2,coat:3,robe:4}[item.type]||0),visibility:item.visibility||"visible",configuration:item.configuration,condition:item.condition,visual:visualState(item.type,item.configuration,item.condition)});}
 garments.sort((a,b)=>a.z-b.z);
 return {body:"assets/bodies/"+(gender==="male"?"male":"female")+".svg",garments,unknown,omitted,initialized:state.initialized===true};
}
function render(container,state,catalog,options={}){
 const model=layers(state,catalog,options),doc=container.ownerDocument,base=options.baseUrl||"./",stage=doc.createElement("div");stage.className="pd-stage";stage.setAttribute("role","img");stage.setAttribute("aria-label",options.label||"Wardrobe schematic");
 const appearance=normalizeAppearance(options.appearance,options.gender),rig=doc.createElement("div");rig.className="pd-rig";rig.style.transform="scale("+builds[appearance.bodyType]+","+heights[appearance.height]+")";if(options.garmentOnly){const t=model.garments[0]?.type,crops={shoes:[3.8,295],sneakers:[3.8,295],boots:[2.8,275],sandals:[3.8,295],slippers:[3.8,295],socks:[3,286],tights:[1.65,225],briefs:[3.5,159],boxers:[3.5,160],bra:[3.5,94],trousers:[1.8,222],shorts:[2.8,175],skirt:[2.6,185],swim_bottom:[3.5,159],glasses:[4,36],hat:[2.3,20],scarf:[2.6,86],belt:[4,145],tie:[2.6,105],jewelry:[3.4,68],gloves:[1.7,148],mask:[4,43],pocket_square:[4,98],apron:[1.7,142],towel:[1.5,158]};const [scale,y]=crops[t]||(["dress","jumpsuit","nightgown","coat","robe"].includes(t)?[1.45,150]:[2,107]);rig.style.transformOrigin="50% 50%";rig.style.transform="scale("+scale+") translateY("+((165-y)/330*100)+"%)";}stage.append(rig);
 function image(asset,name,index,garment){
  const layer=doc.createElement("div"),img=doc.createElement("img");layer.className="pd-layer";layer.style.zIndex=String(index);layer.dataset.garment=name;img.alt="";img.className="pd-image";
  img.src=asset.startsWith("data:")?asset:options.assetResolver?options.assetResolver(asset,garment):new URL(asset,new URL(base,doc.baseURI)).href;
  if(garment){const v=garment.visual;layer.dataset.condition=v.condition;layer.dataset.configuration=v.configuration;if(v.clip)layer.style.clipPath=v.clip;const fit=options.garmentOnly?null:headTransform(appearance.gender,garment.type);if(fit)layer.style.transformOrigin=fit.origin;if(v.transform||fit)layer.style.transform=[v.transform,fit?.scale].filter(Boolean).join(" ");
   if(v.condition!=="intact"||v.fastened){const fx=doc.createElement("span");fx.className="pd-effect";fx.dataset.condition=v.condition;fx.dataset.fastened=String(v.fastened);fx.style.maskImage='url("'+img.src+'")';fx.style.webkitMaskImage=fx.style.maskImage;layer.append(img,fx);}else layer.append(img);
  }else layer.append(img);
  img.addEventListener("error",()=>{img.remove();const warning=doc.createElement("p");warning.className="pd-warning";warning.textContent="Missing SVG: "+name;container.append(warning);});rig.append(layer);
 }
 if(!options.garmentOnly)image(dataSvg(bodySvg(appearance,{neutral:options.neutralSurface===true})),"body",0);model.garments.filter(g=>g.visibility!=="hidden").forEach((g,i)=>image(g.asset,g.id,i+1,g));
 container.replaceChildren(stage);
 const summary=doc.createElement("p");summary.className="pd-summary";summary.textContent=!model.initialized?"Wardrobe not initialized":model.garments.length+" mapped ("+model.garments.filter(g=>g.visibility==="hidden").length+" hidden) • "+model.unknown.length+" unknown • "+model.omitted.length+" not worn";container.append(summary);
 if(model.unknown.length){const warning=doc.createElement("p");warning.className="pd-warning";warning.textContent="Unmapped: "+model.unknown.map(i=>i.type).join(", ");container.append(warning);}
 return model;
}
return Object.freeze({layers,render,randomAppearance,normalizeAppearance,bodySvg,physicalCatalog,configurationOptions,visualState,headTransform});
});
