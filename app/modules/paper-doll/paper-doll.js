(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.VGPaperDoll=api;})(globalThis,function(){
"use strict";
function layers(state,catalog,{gender="female"}={}){
 const by=new Map(catalog.assets.map(a=>[a.id,a])),unknown=[],garments=[],omitted=[];
 for(const item of state.items||[]){if(item.status!=="worn"){omitted.push(item);continue;}const a=by.get(item.type);if(!a){unknown.push(item);continue;}const variant=(["jacket","coat","cardigan","robe"].includes(item.type)&&item.configuration==="closed")?"closed":(item.type==="shirt"&&["open","unfastened"].includes(item.configuration))?"open":null;garments.push({id:item.id,type:item.type,asset:variant?a.asset.replace(/\.svg$/,"-"+variant+".svg"):a.asset,z:a.z+({tights:-1,sweater:2,hoodie:2,jacket:2,coat:3,robe:4}[item.type]||0),visibility:item.visibility||"visible",configuration:item.configuration,condition:item.condition});}
 garments.sort((a,b)=>a.z-b.z);
 return {body:"assets/bodies/"+(gender==="male"?"male":"female")+".svg",garments,unknown,omitted,initialized:state.initialized===true};
}
function render(container,state,catalog,options={}){
 const model=layers(state,catalog,options),doc=container.ownerDocument,base=options.baseUrl||"./",stage=doc.createElement("div");stage.className="pd-stage";stage.setAttribute("role","img");stage.setAttribute("aria-label",options.label||"Wardrobe schematic");
 function image(asset,name,index,garment){const img=doc.createElement("img");img.src=options.assetResolver?options.assetResolver(asset,garment):new URL(asset,new URL(base,doc.baseURI)).href;img.alt="";img.className="pd-layer";img.style.zIndex=String(index);img.dataset.garment=name;if(garment){img.dataset.condition=garment.condition;img.dataset.configuration=garment.configuration;}img.addEventListener("error",()=>{img.remove();const warning=doc.createElement("p");warning.className="pd-warning";warning.textContent="Missing SVG: "+name;container.append(warning);});stage.append(img);}
 image(model.body,"body",0);model.garments.filter(g=>g.visibility!=="hidden").forEach((g,i)=>image(g.asset,g.id,i+1,g));
 container.replaceChildren(stage);
 const summary=doc.createElement("p");summary.className="pd-summary";summary.textContent=!model.initialized?"Wardrobe not initialized":model.garments.length+" mapped ("+model.garments.filter(g=>g.visibility==="hidden").length+" hidden) • "+model.unknown.length+" unknown • "+model.omitted.length+" not worn";container.append(summary);
 if(model.unknown.length){const warning=doc.createElement("p");warning.className="pd-warning";warning.textContent="Unmapped: "+model.unknown.map(i=>i.type).join(", ");container.append(warning);}
 return model;
}
return Object.freeze({layers,render});
});
