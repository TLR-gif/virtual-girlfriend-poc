(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.VGPaperDoll=api;})(globalThis,function(){
"use strict";
// Exact logical Character Engine v1.1.0 labels; rendering maps do not define new trait values.
const physicalCatalog=Object.freeze({"skinColor": ["very fair skin", "fair skin", "light skin", "light-medium skin", "medium skin", "olive skin", "tan skin", "brown skin", "dark brown skin", "deep skin tone"], "hairStyle": ["straight hair", "wavy hair", "curly hair", "coily hair", "short hair", "bob haircut", "long hair", "ponytail hairstyle", "hair in a bun", "braided hair"], "hairColor": ["black hair", "dark brown hair", "brown hair", "light brown hair", "blonde hair", "platinum blonde hair", "red hair", "auburn hair", "grey hair", "white hair"], "facialHair": ["clean-shaven face", "light stubble", "short stubble", "short beard", "full beard", "long beard", "goatee", "mustache", "mustache and beard"], "bodyType": ["very thin body", "thin body", "average body type", "curvy body", "fat body"], "height": ["short stature", "average height", "tall stature"], "breastSize": ["petite breasts", "perky breasts", "medium breasts", "big breasts", "huge breasts"]});
const palette={skin:Object.fromEntries(physicalCatalog.skinColor.map((k,i)=>[k,[["#f9e8d8","#f2dbc5","#e9c2a5","#ddb28e","#cfa27c","#b99b6f","#b68156","#9d6949","#80523b","#5e382d"][i],["#bd9b86","#b18b76","#a97d66","#9f7358","#92664d","#766044","#795438","#654130","#4b3027","#37231c"][i]]])),hair:Object.fromEntries(physicalCatalog.hairColor.map((k,i)=>[k,["#29272b","#493024","#694735","#a47b52","#d9b670","#eee0ac","#a34f36","#774331","#a5a3a3","#eee5dc"][i]]))};
const hairMap=Object.fromEntries(physicalCatalog.hairStyle.map((k,i)=>[k,["straight","long wavy","curly","coily","short","bob","long straight","ponytail","bun","braids"][i]]));
const beardMap=Object.fromEntries(physicalCatalog.facialHair.map((k,i)=>[k,["none","stubble","short stubble","short beard","full beard","long beard","goatee","moustache","combo"][i]]));
const builds=Object.fromEntries(physicalCatalog.bodyType.map((k,i)=>[k,[.79,.88,1,1.15,1.3][i]]));
const heights=Object.fromEntries(physicalCatalog.height.map((k,i)=>[k,[.78,.89,1][i]]));
const chestWidths=Object.fromEntries(physicalCatalog.breastSize.map((k,i)=>[k,[3,1.5,0,-2,-4][i]]));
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
 bob:"M69 51 Q60 28 68 15 Q80 4 97 8 Q117 9 115 36 L113 53 L105 51 L107 26 Q94 17 74 29 L76 51Z",
 "long straight":"M68 35 Q62 10 90 7 Q119 8 113 35 L108 69 L102 68 L107 25 Q90 19 74 28 L79 68 L72 69Z",
 "long wavy":"M69 35 Q61 9 90 7 Q119 9 113 35 Q108 48 115 58 L110 76 L103 70 Q109 47 106 26 Q89 17 74 28 Q70 51 77 69 L70 76 Q64 57 69 35Z",
 ponytail:"M70 34 Q64 11 89 8 Q114 11 111 34 L106 26 Q91 17 74 26Z",
 bun:"M70 34 Q64 12 90 8 Q113 12 111 34 L105 24 Q90 16 75 25Z",
 braids:"M70 34 Q64 12 90 8 Q113 12 111 34 L106 23 L90 19 L74 24Z"
};
const hairBack={
 bob:'<path d="M66 31 Q62 8 90 8 Q121 9 115 50 L114 62 H66Z"/>',
 "long straight":'<path d="M66 30 Q62 8 90 8 Q118 8 114 30 L120 107 Q90 116 60 107Z"/>',
 "long wavy":'<path d="M66 25 Q68 6 90 7 Q117 7 115 30 Q110 49 121 63 Q110 80 123 99 Q110 115 96 103 Q82 116 68 104 Q52 110 61 91 Q68 78 59 64 Q70 48 66 25Z"/>',
 ponytail:'<path d="M104 20 Q134 10 130 40 Q125 65 138 77 Q111 78 115 51 L104 29Z"/>',
 bun:'<ellipse cx="92" cy="12" rx="14" ry="11"/>',
 braids:'<path d="M69 34 Q61 45 68 52 Q57 61 66 69 Q56 77 66 89 L73 82 Q78 75 72 69 Q80 59 74 52 L78 36Z M111 34 Q119 45 112 52 Q123 61 114 69 Q124 77 114 89 L107 82 Q102 75 108 69 Q100 59 106 52 L102 36Z"/>'
};
const beardPaths={"short stubble":"M72 40 Q90 64 108 40 Q107 58 90 62 Q73 58 72 40Z","long beard":"M71 35 L77 44 Q90 40 103 44 L109 35 Q114 61 100 78 L90 90 L80 78 Q66 61 71 35Z",combo:"M71 38 L76 44 L82 48 Q90 39 98 48 L104 44 L109 38 Q109 61 90 66 Q71 61 71 38Z",stubble:'M72 40 Q90 64 108 40 Q107 58 90 62 Q73 58 72 40Z',moustache:'M90 45 Q84 42 79 48 Q85 48 90 47 Q95 48 101 48 Q96 42 90 45Z',goatee:'M84 49 Q90 53 96 49 L96 56 Q90 65 84 56Z',"short beard":'M71 38 L76 44 L82 48 Q90 43 98 48 L104 44 L109 38 Q109 60 90 65 Q71 60 71 38Z',"full beard":'M71 35 L77 44 Q90 40 103 44 L109 35 Q113 60 101 69 L90 74 L79 69 Q67 60 71 35Z'};
function bodySvg(appearance){
 const a=normalizeAppearance(appearance),[skin,shade]=palette.skin[a.skinColor],hair=palette.hair[a.hairColor];
 let body=bodyPaths[a.gender];if(a.gender==="female"&&a.breastSize!=="medium breasts"){let n=chestWidths[a.breastSize];body=body.replace("Q73 119 76 132", "Q"+(73+n)+" 119 76 132").replace("Q107 119 109 104","Q"+(107-n)+" 119 109 104");}
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 330"><defs><linearGradient id="skin"><stop stop-color="'+shade+'"/><stop offset=".37" stop-color="'+skin+'"/><stop offset=".7" stop-color="'+skin+'"/><stop offset="1" stop-color="'+shade+'"/></linearGradient></defs><ellipse cx="90" cy="311" rx="33" ry="5" fill="#171526" opacity=".27"/><g fill="'+hair+'">'+(hairBack[hairMap[a.hairStyle]]||"")+'</g><path d="'+body+'" fill="url(#skin)" stroke="'+shade+'" stroke-width="1.1"/><path d="M78 64 Q90 71 102 64 M90 177 V187" fill="none" stroke="'+shade+'" stroke-width="1"/><path d="M70 31 Q70 13 90 13 Q110 13 110 31 L108 43 Q106 54 96 60 Q90 63 84 60 Q74 54 72 43Z" fill="url(#skin)" stroke="'+shade+'"/>'+(hairFront[hairMap[a.hairStyle]]?'<path d="'+hairFront[hairMap[a.hairStyle]]+'" fill="'+hair+'"/>':"")+'<g fill="#494144"><ellipse cx="81" cy="37" rx="2" ry="2.5"/><ellipse cx="99" cy="37" rx="2" ry="2.5"/></g><path d="M85 50 Q90 52 95 50" fill="none" stroke="'+shade+'"/>'+(beardPaths[beardMap[a.facialHair]]?'<path d="'+beardPaths[beardMap[a.facialHair]]+'" fill="'+hair+'" opacity="'+(a.facialHair==="light stubble"?".28":a.facialHair==="short stubble"?".48":".92")+'"/>':"")+'</svg>';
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
  if(garment){const v=garment.visual;layer.dataset.condition=v.condition;layer.dataset.configuration=v.configuration;if(v.clip)layer.style.clipPath=v.clip;if(v.transform)layer.style.transform=v.transform;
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
return Object.freeze({layers,render,randomAppearance,normalizeAppearance,bodySvg,physicalCatalog,configurationOptions,visualState});
});
