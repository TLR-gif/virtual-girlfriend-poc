(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.VGPaperDoll=api;})(globalThis,function(){
"use strict";
// Exact logical Character Engine v1.1.0 labels; rendering maps do not define new trait values.
const physicalCatalog=Object.freeze({"skinColor": ["very fair skin", "fair skin", "light skin", "light-medium skin", "medium skin", "olive skin", "tan skin", "brown skin", "dark brown skin", "deep skin tone"], "hairStyle": ["straight hair", "wavy hair", "curly hair", "coily hair", "short hair", "bob haircut", "long hair", "ponytail hairstyle", "hair in a bun", "braided hair"], "hairColor": ["black hair", "dark brown hair", "brown hair", "light brown hair", "blonde hair", "platinum blonde hair", "red hair", "auburn hair", "grey hair", "white hair"], "facialHair": ["clean-shaven face", "light stubble", "short stubble", "short beard", "full beard", "long beard", "goatee", "mustache", "mustache and beard"], "bodyType": ["very thin body", "thin body", "average body type", "curvy body", "fat body"], "height": ["short stature", "average height", "tall stature"], "breastSize": ["petite breasts", "perky breasts", "medium breasts", "big breasts", "huge breasts"]});
const palette={skin:Object.fromEntries(physicalCatalog.skinColor.map((k,i)=>[k,[["#f9e8d8","#f2dbc5","#e9c2a5","#ddb28e","#cfa27c","#b99b6f","#b68156","#9d6949","#80523b","#5e382d"][i],["#bd9b86","#b18b76","#a97d66","#9f7358","#92664d","#766044","#795438","#654130","#4b3027","#37231c"][i]]])),hair:Object.fromEntries(physicalCatalog.hairColor.map((k,i)=>[k,["#29272b","#493024","#694735","#a47b52","#d9b670","#eee0ac","#a34f36","#774331","#a5a3a3","#eee5dc"][i]]))};
const hairMap=Object.fromEntries(physicalCatalog.hairStyle.map((k,i)=>[k,["straight","long wavy","curly","coily","short","bob","long straight","ponytail","bun","braids"][i]]));
const beardMap=Object.fromEntries(physicalCatalog.facialHair.map((k,i)=>[k,["none","stubble","short stubble","short beard","full beard","long beard","goatee","moustache","combo"][i]]));
const builds=Object.fromEntries(physicalCatalog.bodyType.map((k,i)=>[k,[.79,.88,1,1.15,1.3][i]]));
const heights=Object.fromEntries(physicalCatalog.height.map((k,i)=>[k,[.78,.89,1][i]]));
// Shared 180 × 330 rig; female head/accessories share one scale and pivot.
const adultHead={scale:.79,x:90,y:61};
const chestProfiles=Object.fromEntries(physicalCatalog.breastSize.map((key,i)=>[key,{volume:[2,4,6,8,10][i],width:[12,13,14,15,16][i]}]));
function headTransform(gender,type){return gender==="female"&&["hat","glasses","mask"].includes(type)?{origin:"50% "+(adultHead.y/330*100)+"%",scale:"scale("+adultHead.scale+")"}:null;}
function femaleOutline(profile){
 const b=profile.volume/5;
 return "M84 53 L83 61 Q79 64 68 67 Q59 70 57 81 L49 118 L45 147 Q42 152 43 158 L45 163 Q47 168 49 166 L51 159 Q52 164 54 161 L57 150 L61 143 L70 104 Q"+(70-b)+" 110 74 119 Q78 128 78 139 Q76 148 71 159 Q67 172 72 188 Q76 206 79 229 Q76 247 78 266 L80 287 Q78 293 70 299 Q67 304 72 305 H84 Q88 305 88 301 L88 286 Q90 266 87 247 Q87 237 88 230 Q87 210 90 186 Q93 210 92 230 Q93 237 93 247 Q90 266 92 286 L92 301 Q92 305 96 305 H108 Q113 304 110 299 L102 287 L102 266 Q104 247 101 229 Q104 206 108 188 Q113 172 109 159 Q104 148 102 139 Q102 128 106 119 Q"+(110+b)+" 110 110 104 L119 143 L123 150 L126 161 Q128 164 129 159 L131 166 Q133 168 135 163 L137 158 Q138 152 135 147 L131 118 L123 81 Q121 70 112 67 Q101 64 97 61 L96 53Z";
}
function bustSurface(profile){
 // One continuous, softly shaded sculptural volume; no anatomical markings.
 const w=profile.width,v=profile.volume,y=101+v*.45;
 return '<path data-part="chest-volume" d="M'+(90-w-3)+' 84 Q'+(90-w-2)+' 77 84 80 Q90 83 96 80 Q'+(90+w+2)+' 77 '+(90+w+3)+' 84 Q'+(90+w+5)+' 98 '+(90+w-1)+' '+y+' Q98 '+(y+5)+' 90 '+(y-2)+' Q82 '+(y+5)+' '+(90-w+1)+' '+y+' Q'+(90-w-5)+' 98 '+(90-w-3)+' 84Z" fill="url(#chest-shadow)" opacity=".72"/>';
}
const bodyPaths={"male": "M82 51 L80 62 Q69 64 59 70 Q54 74 51 84 L44 141 Q42 152 43 159 Q43 166 48 167 Q54 169 57 161 L63 140 L71 105 Q74 123 73 143 L71 163 Q70 175 73 188 L75 220 L77 290 Q72 294 67 300 Q64 306 71 306 H87 Q89 306 89 302 L89 224 L90 187 L92 224 L92 302 Q92 306 96 306 H110 Q117 306 113 300 L104 290 L106 220 L107 188 Q110 175 109 163 L107 143 Q106 123 109 105 L117 140 L123 161 Q126 169 132 167 Q137 166 137 159 Q138 152 136 141 L129 84 Q126 74 121 70 Q111 64 100 62 L98 51Z", "female": "M82 51 L81 62 Q63 65 58 79 L47 143 Q45 150 44 156 Q43 165 49 167 Q53 169 56 162 L62 143 L71 104 Q73 119 76 132 Q69 148 69 162 Q68 174 72 187 L75 220 L77 290 Q72 294 68 299 Q65 306 72 306 H87 Q89 306 89 302 L89 224 L90 187 L92 224 L92 302 Q92 306 96 306 H110 Q115 306 112 300 L104 290 L106 220 L109 187 Q113 174 111 162 Q111 148 104 132 Q107 119 109 104 L118 143 L124 162 Q127 169 131 167 Q137 165 136 156 L133 143 L122 79 Q117 65 99 62 L98 51Z"};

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
function bodySvg(appearance){
 const a=normalizeAppearance(appearance),[skin,shade]=palette.skin[a.skinColor],hair=palette.hair[a.hairColor];
 if(a.gender==="female"){
  const profile=chestProfiles[a.breastSize],head="translate("+adultHead.x+" "+adultHead.y+") scale("+adultHead.scale+") translate(-"+adultHead.x+" -"+adultHead.y+")";
  const hairstyle=hairMap[a.hairStyle],back=hairBack[hairstyle]||"",front=hairFront[hairstyle]||"";
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 330"><title>Adult fashion mannequin</title><defs><linearGradient id="skin" x1="0" x2="1" y1="0" y2=".16"><stop stop-color="'+shade+'"/><stop offset=".24" stop-color="'+skin+'"/><stop offset=".55" stop-color="'+skin+'"/><stop offset=".87" stop-color="'+skin+'"/><stop offset="1" stop-color="'+shade+'"/></linearGradient><linearGradient id="chest-shadow" x1="0" y1="0" x2="0" y2="1"><stop stop-color="'+skin+'" stop-opacity="0"/><stop offset=".62" stop-color="'+skin+'" stop-opacity=".12"/><stop offset=".94" stop-color="'+shade+'" stop-opacity=".65"/><stop offset="1" stop-color="'+shade+'" stop-opacity=".05"/></linearGradient><linearGradient id="hair" x1="0" x2="1" y1="0" y2=".5"><stop stop-color="'+hair+'"/><stop offset=".45" stop-color="'+hair+'"/><stop offset=".65" stop-color="'+hair+'"/><stop offset="1" stop-color="'+hair+'"/></linearGradient></defs><ellipse cx="90" cy="311" rx="33" ry="5" fill="#171526" opacity=".27"/><g transform="'+head+'" fill="url(#hair)" stroke="'+hair+'" stroke-width=".5">'+back+'</g><path data-part="adult-female-outline" d="'+femaleOutline(profile)+'" fill="url(#skin)" stroke="'+shade+'" stroke-width=".95" stroke-linejoin="round"/><path d="M83 64 Q90 70 97 64 M70 76 Q78 70 85 74 M95 74 Q102 70 110 76" fill="none" stroke="'+shade+'" stroke-width=".85" stroke-opacity=".53" stroke-linecap="round"/>'+bustSurface(profile)+'<path d="M78 135 Q76 145 73 153 M102 135 Q104 145 107 153 M79 221 Q81 227 85 232 M101 221 Q99 227 95 232" fill="none" stroke="'+shade+'" stroke-width=".75" stroke-opacity=".32" stroke-linecap="round"/><g transform="'+head+'" data-part="adult-head"><path d="M70 31 Q69 15 85 13 Q105 10 110 28 L108 42 Q106 49 98 55 L93 59 Q90 61 87 59 L82 55 Q74 49 72 42Z" fill="url(#skin)" stroke="'+shade+'" stroke-width=".85"/>'+(front?'<path d="'+front+'" fill="url(#hair)" stroke="'+hair+'" stroke-width=".45"/><path d="M75 20 Q86 11 99 15" stroke="#ffffff" stroke-opacity=".20" stroke-width="1.5" stroke-linecap="round" fill="none"/>':"")+'<g stroke="#51434a" stroke-linecap="round" fill="none"><path d="M76 33 Q80 30 85 32 M95 32 Q100 30 104 33" stroke-width="1"/><path d="M76 37 Q80 34.8 85 37 M95 37 Q100 34.8 104 37" stroke-width="1.15"/></g><g fill="#51434a"><ellipse cx="81" cy="36.5" rx="1.35" ry="1.15"/><ellipse cx="99" cy="36.5" rx="1.35" ry="1.15"/></g><path d="M90 38 L88 44 L91 44 M85 50 Q90 51.4 95 50" fill="none" stroke="'+shade+'" stroke-width=".9" stroke-linecap="round"/></g></svg>';
 }
 const body=bodyPaths.male;
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 330"><defs><linearGradient id="skin"><stop stop-color="'+shade+'"/><stop offset=".37" stop-color="'+skin+'"/><stop offset=".7" stop-color="'+skin+'"/><stop offset="1" stop-color="'+shade+'"/></linearGradient></defs><ellipse cx="90" cy="311" rx="33" ry="5" fill="#171526" opacity=".27"/><g fill="'+hair+'">'+(hairBack[hairMap[a.hairStyle]]||"")+'</g><path d="'+body+'" fill="url(#skin)" stroke="'+shade+'" stroke-width="1.1"/><path d="M78 64 Q90 71 102 64" fill="none" stroke="'+shade+'" stroke-width="1"/><path d="M70 31 Q70 13 90 13 Q110 13 110 31 L108 43 Q106 54 96 60 Q90 63 84 60 Q74 54 72 43Z" fill="url(#skin)" stroke="'+shade+'"/>'+(hairFront[hairMap[a.hairStyle]]?'<path d="'+hairFront[hairMap[a.hairStyle]]+'" fill="'+hair+'"/>':"")+'<g fill="#494144"><ellipse cx="81" cy="37" rx="2" ry="2.5"/><ellipse cx="99" cy="37" rx="2" ry="2.5"/></g><path d="M85 50 Q90 52 95 50" fill="none" stroke="'+shade+'"/>'+(beardPaths[beardMap[a.facialHair]]?'<path d="'+beardPaths[beardMap[a.facialHair]]+'" fill="'+hair+'" opacity="'+(a.facialHair==="light stubble"?".28":a.facialHair==="short stubble"?".48":".92")+'"/>':"")+'</svg>';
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
 if(!options.garmentOnly)image(dataSvg(bodySvg(appearance)),"body",0);model.garments.filter(g=>g.visibility!=="hidden").forEach((g,i)=>image(g.asset,g.id,i+1,g));
 container.replaceChildren(stage);
 const summary=doc.createElement("p");summary.className="pd-summary";summary.textContent=!model.initialized?"Wardrobe not initialized":model.garments.length+" mapped ("+model.garments.filter(g=>g.visibility==="hidden").length+" hidden) • "+model.unknown.length+" unknown • "+model.omitted.length+" not worn";container.append(summary);
 if(model.unknown.length){const warning=doc.createElement("p");warning.className="pd-warning";warning.textContent="Unmapped: "+model.unknown.map(i=>i.type).join(", ");container.append(warning);}
 return model;
}
return Object.freeze({layers,render,randomAppearance,normalizeAppearance,bodySvg,physicalCatalog,configurationOptions,visualState,headTransform});
});
