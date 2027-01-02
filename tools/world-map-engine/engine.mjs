import {CATALOG,GROUP_COLORS,DEFAULT_VENUE_RULES,GROUP_RULES,TYPE_RULES} from './catalogs/establishments.mjs';
import {NAME_POOL,NAMES_BY_TYPE} from './catalogs/names.mjs';
import {FURNITURE_BY_ROOM,PREFERENCE_FURNITURE} from './catalogs/furniture.mjs';
import {GROUND_FLOORS,SIZE_BY_TYPE,DEFAULT_SIZE,OUTDOOR_TYPES,HOTEL_UPPER_FLOORS,LARGE_HOME_UPPER_FLOORS,DEFAULT_STYLES,STYLE_BY_TYPE,STYLE_PALETTES,DEFAULT_PALETTE,MATERIALS,OUTDOOR_MATERIAL,OUTDOOR_COLORS,OUTDOOR_DEFAULT_COLOR,CIRCULATION_COLORS} from './catalogs/architecture.mjs';
// Retain the original public exports for the Lab and other engines.
export {CATALOG,GROUP_COLORS};
export const VERSION='0.1.0';
const rand=seed=>{let h=2166136261;for(const c of String(seed)){h=Math.imul(h^c.charCodeAt(0),16777619)}return ()=>{h=(h+0x6D2B79F5)|0;let t=Math.imul(h^h>>>15,1|h);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296}};
const pick=(r,a)=>a[Math.floor(r()*a.length)];
const shuffle=(r,a)=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
function makeFloor(id,index,types,w,h,r,outdoor,extras=[],colors=DEFAULT_PALETTE){
 const corridor=outdoor?3:Math.max(1.2,h*.14),top=(h-corridor)/2, split=w*(.5+(r()-.5)*.12);
 const bounds=[[0,0,split,top],[split,0,w-split,top],[0,top+corridor,split,top],[split,top+corridor,w-split,top]];
 const rooms=types.map((type,i)=>{
  const [x,y,width,height]=bounds[i], side=i<2?'bottom':'top',rid=id+'/f'+index+'/r'+i;
  const furniture=[...(FURNITURE_BY_ROOM[type]??[]),...(i===0?extras:[])];
  const objects=furniture.map((label,j)=>{const n=furniture.length, cols=Math.min(3,n),rows=Math.ceil(n/cols),cw=width/cols,ch=height/(rows+1);return {id:rid+'/o'+j,label,x:x+(j%cols)*cw+cw*.12,y:y+1+Math.floor(j/cols)*ch,width:cw*.76,height:Math.max(.25,ch*.65)}});
  return {id:rid,type,x,y,width,height,color:outdoor?(OUTDOOR_COLORS[type]??OUTDOOR_DEFAULT_COLOR):pick(r,colors),objects,doors:outdoor?[]:[{x:x+width*.5,y:side==='bottom'?y+height:y,width:Math.min(.9,width*.25),side,connectsTo:id+'/f'+index+'/hall'}],windows:outdoor?[]:[{x:x+width*.24,y:i<2?0:h,width:width*.38,side:i<2?'top':'bottom'}]};
 });
 rooms.push({id:id+'/f'+index+'/hall',type:outdoor?'Path':'Corridor',x:0,y:top,width:w,height:corridor,color:outdoor?CIRCULATION_COLORS.outdoor:CIRCULATION_COLORS.indoor,objects:[],doors:[],windows:[]});
 return {id:id+'/f'+index,index,width:w,height:h,outdoor,rooms,entrance:{x:0,y:top+corridor/2,width:Math.min(1,corridor*.7)},stairs:index>0?{connectsTo:id+'/f'+(index-1)+'/hall'}:null};
}
function generateMap(id,type,seed,profile){
 const r=rand(seed+'|'+id),outdoor=OUTDOOR_TYPES.includes(type),[bw,bh]=SIZE_BY_TYPE[type]??DEFAULT_SIZE;
 let w=+(bw*(.86+r()*.28)).toFixed(1),h=+(bh*(.86+r()*.28)).toFixed(1);
 if(type==='home'&&profile?.size==='large'){w*=1.35;h*=1.25}
 const types=[...GROUND_FLOORS[type]],extras=profile?.objects??[];
 const style=profile?.style??(STYLE_BY_TYPE[type]??pick(r,DEFAULT_STYLES));
 const colors=STYLE_PALETTES.find(({pattern})=>pattern.test(style))?.colors??DEFAULT_PALETTE;
 if(type==='home'&&profile?.size==='small'){w*=.87;h*=.9}
 const floors=[makeFloor(id,0,types,w,h,r,outdoor,extras,colors)];
 if(type==='hotel')for(const template of HOTEL_UPPER_FLOORS)floors.push(makeFloor(id,floors.length,template,w,h,r,false,[],colors));
 if(type==='home'&&profile?.size==='large')for(const template of LARGE_HOME_UPPER_FLOORS)floors.push(makeFloor(id,floors.length,template,w,h,r,false,[],colors));
 for(let i=0;i<floors.length;i++)floors[i].stairs=floors.length>1?{connections:[...(i>0?[floors[i-1].id+'/hall']:[]),...(i+1<floors.length?[floors[i+1].id+'/hall']:[])]}:null;
 return {version:VERSION,style,materials:outdoor?OUTDOOR_MATERIAL:pick(r,MATERIALS),floors};
}
export function generateCity(seed,{cityId='city-1',name='Porta Mar'}={}){
 const r=rand(seed+'|'+cityId),cols=18,rows=12,cell=150, width=cols*cell,height=(rows+2)*cell, diagStart=1+r()*2,diagSlope=.24+r()*.12;
 const parcels=[];
 for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
  const cx=col+.5,cy=row+.5,diagonal=Math.abs(cy-(diagStart+cx*diagSlope))<.85;
  const hill=row===0&&col<3+Math.floor(r()*3);const x=col*cell+9,y=row*cell+9;
  parcels.push({id:cityId+'/p'+row+'-'+col,x,y,width:cell-18,height:cell-18,row,col,kind:diagonal?'avenue':hill?'green':'residential',capacity:0,units:0});
 }
 const beach={id:cityId+'/beach-parcel',x:20,y:rows*cell+32,width:width-40,height:cell-48,kind:'venue',capacity:0,units:0};
 parcels.push(beach);
 const candidates=shuffle(r,parcels.filter(p=>p.kind==='residential')),places=[];
 for(const category of CATALOG)for(let i=0;i<category.count;i++){
  const rules={...DEFAULT_VENUE_RULES,...GROUP_RULES[category.group],...TYPE_RULES[category.id]};
  const p=rules.placement==='coast'?beach:candidates.splice(rules.placement==='eastmost'?candidates.reduce((best,v,j)=>v.col>candidates[best].col?j:best,0):0,1)[0];
  if(!p)throw Error('Insufficient city parcels');p.kind='venue';
  const id=cityId+'/'+category.id+'-'+(i+1);
  const names=NAMES_BY_TYPE[category.id]??NAME_POOL;
  places.push({id,cityId,parcelId:p.id,type:category.id,group:category.group,name:category.label+' '+names[(i+Math.floor(r()*names.length))%names.length]+' '+(i+1),address:'Carrer '+(p.col===undefined?'Marítim':p.col+1)+', '+(p.row===undefined?1:p.row+1),x:p.x+p.width/2,y:p.y+p.height/2,roles:[...rules.roles],hours:[...rules.hours],map:generateMap(id,category.id,seed)});
 }
 for(const p of parcels.filter(p=>p.kind==='residential')){p.capacity=24+Math.floor(r()*29);p.units=8+Math.floor(r()*9)}
 return {id:cityId,seed:String(seed),name,version:VERSION,width,height,cell,cols,rows,diagStart,diagSlope,parcels,places,homeByCharacter:{},potentialPopulation:parcels.reduce((a,p)=>a+p.capacity,0)};
}
export function createWorld(seed=String(Date.now())){
 const city=generateCity(seed);
 return {version:VERSION,seed:String(seed),activeCityId:city.id,cities:[city]};
}
export function activeCity(world){const city=world.cities.find(c=>c.id===world.activeCityId);if(!city)throw Error('Missing active city');return city}
function profile(character){
 const style=character.general_outfit_style?.style??character.style??'Contemporary';
 const labels=items=>items.flat().map(x=>typeof x==='string'?x:x?.label??'').join(' ').toLowerCase();
 const entries=Object.entries(character.preferences??{});
 const prefs=labels(entries.filter(([k])=>/interest|love|hobb/i.test(k)).map(([,v])=>v));
 const hates=labels(entries.filter(([k])=>/hate|dislike/i.test(k)).map(([,v])=>v));
 const relevant=(pattern)=>pattern.test(prefs)&&!pattern.test(hates);
 const objects=PREFERENCE_FURNITURE.filter(({pattern})=>relevant(pattern)).map(({label})=>label);







 const economic=String(character.economic_level??character.income_level??'').toLowerCase();
 return {style:String(style),objects:objects.slice(0,4),size:/high|wealth|rich|alto/.test(economic)?'large':/low|bajo/.test(economic)?'small':'standard',occupation:String(character.occupation??''),age:character.age??null};
}
export function ensureHome(world,characterId,character,cityId=world.activeCityId){
 if(typeof characterId!=='string'||!characterId.trim()||!character||typeof character!=='object')throw Error('Character ID and profile required');
 const c=world.cities.find(x=>x.id===cityId);if(!c)throw Error('Unknown city');
 const old=c.places.find(p=>p.type==='home'&&p.residents.includes(characterId));if(old)return old;
 const rng=rand(c.seed+'|'+characterId),parcels=c.parcels.filter(p=>p.kind==='residential'&&c.places.filter(q=>q.type==='home'&&q.parcelId===p.id).length<p.units);
 if(!parcels.length)throw Error('No residential capacity');
 const p=pick(rng,parcels),unit=1+c.places.filter(q=>q.type==='home'&&q.parcelId===p.id).length,id=c.id+'/home/'+encodeURIComponent(characterId),pr=profile(character);
 const home={id,cityId:c.id,parcelId:p.id,type:'home',group:'home',name:(character.name??'Character')+' — Home',address:'Carrer '+(p.col+1)+', '+(p.row+1)+' · Unit '+unit,x:p.x+p.width/2+(unit%4-1.5)*15,y:p.y+p.height/2+(Math.floor((unit-1)/4)-1.5)*15,roles:['residence'],residents:[characterId],profile:pr,map:generateMap(id,'home',c.seed,pr)};
 c.places.push(home);Object.defineProperty(c.homeByCharacter,characterId,{value:id,enumerable:true,writable:true,configurable:true});return home;
}
export function validateWorld(world){
 if(!world||world.version!==VERSION||!Array.isArray(world.cities)||!world.cities.length)throw Error('Unsupported world format');
 const cityIds=new Set();
 for(const c of world.cities){
  if(typeof c.id!=='string'||cityIds.has(c.id)||!Number.isFinite(c.width)||!Number.isFinite(c.height)||!Array.isArray(c.parcels)||!Array.isArray(c.places)||!c.homeByCharacter)throw Error('Invalid city');cityIds.add(c.id);
  const parcelIds=new Set(c.parcels.map(p=>p.id)),ids=new Set();
  for(const p of c.places){
   if(ids.has(p.id)||p.cityId!==c.id||!parcelIds.has(p.parcelId)||!Number.isFinite(p.x)||!Number.isFinite(p.y)||!p.map?.floors?.length)throw Error('Invalid place: '+p.id);ids.add(p.id);
   for(const f of p.map.floors){if(!Number.isFinite(f.width)||!Number.isFinite(f.height)||f.width<=0||f.height<=0||!Array.isArray(f.rooms))throw Error('Invalid floor');for(const room of f.rooms){if(![room.x,room.y,room.width,room.height].every(Number.isFinite)||room.x<0||room.y<0||room.x+room.width>f.width+.001||room.y+room.height>f.height+.001||!Array.isArray(room.objects)||!Array.isArray(room.doors)||!Array.isArray(room.windows))throw Error('Invalid room')}}
  }
 }
 if(!cityIds.has(world.activeCityId))throw Error('Missing active city');return world;
}
export const serialize=world=>JSON.stringify(validateWorld(world));
export const deserialize=json=>validateWorld(JSON.parse(json));
