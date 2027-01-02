export const VERSION='0.1.0';
export const CATALOG = [
 ['restaurant','Restaurant',12,'dining'],['cafe','Café',8,'dining'],['bar','Bar',8,'dining'],['metal_bar','Heavy metal bar',3,'nightlife'],['nightclub','Nightclub',3,'nightlife'],
 ['park','Park',5,'outdoor'],['pool','Swimming pool',2,'sport'],['beach','Beach',1,'outdoor'],['hotel','Hotel',4,'hospitality'],['cinema','Cinema',2,'leisure'],['gym','Gym',3,'sport'],['museum','Museum / gallery',3,'leisure'],['library','Library',2,'leisure'],['sports_center','Sports centre',2,'sport'],
 ['office','Office',8,'work'],['factory','Factory',4,'work'],['clothing_shop','Clothing shop',6,'shopping'],['supermarket','Supermarket',5,'shopping'],['clinic','Clinic',3,'services'],['salon','Hair salon',3,'services'],['workshop','Workshop',3,'work'],['school','School',4,'services'],['shop','Shop',6,'shopping']
].map(([id,label,count,group])=>({id,label,count,group}));
export const GROUP_COLORS={dining:'#c97b48',nightlife:'#9879ba',outdoor:'#559a62',sport:'#438eb3',hospitality:'#b78a54',leisure:'#ba7194',work:'#687e9c',shopping:'#c4a348',services:'#7c9a9d',home:'#d492b7'};
const names=['Marina','Aurora','Mirador','Llevant','Palmera','Brisa','Llum','Diagonal','Nácar','Vent','Estrella','Faro','Coral','Olivo','Mistral','Sol'];
const rand=seed=>{let h=2166136261;for(const c of String(seed)){h=Math.imul(h^c.charCodeAt(0),16777619)}return ()=>{h=(h+0x6D2B79F5)|0;let t=Math.imul(h^h>>>15,1|h);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296}};
const pick=(r,a)=>a[Math.floor(r()*a.length)];
const shuffle=(r,a)=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const objectMap={
 'Dining room':['table','chairs','counter'],'Kitchen':['counter','stove','fridge'],'Restroom':['toilet','sink'],'Storage':['shelves','boxes'],'Bar':['bar counter','stools','tables'],'Dance floor':['dance area','DJ booth'],'Stage':['stage','speakers'],'Terrace':['tables','planters'],'Reception':['desk','chairs'],'Hotel room':['bed','wardrobe','desk'],'Lounge':['sofa','coffee table','armchair'],'Screening room':['screen','seating'],'Lobby':['sofa','desk'],'Gym floor':['treadmill','weights','bench'],'Changing room':['lockers','bench'],'Pool hall':['pool','loungers'],'Exhibition':['display cases','bench'],'Reading room':['bookshelves','tables'],'Sports hall':['court','bench'],'Office':['desks','chairs','cabinet'],'Meeting room':['table','chairs'],'Break room':['sofa','table'],'Production hall':['machines','workbench'],'Loading bay':['pallets','shelves'],'Sales floor':['display racks','counter'],'Fitting room':['mirror','bench'],'Checkout':['checkout counter','queue area'],'Grocery floor':['shelves','fridges'],'Consultation':['desk','exam couch'],'Waiting room':['chairs','desk'],'Salon floor':['mirror','salon chair','counter'],'Workshop':['workbench','tools'],'Classroom':['desks','board'],'Staff room':['table','chairs'],'Living room':['sofa','coffee table','TV stand'],'Bedroom':['bed','wardrobe','nightstand'],'Bathroom':['bathtub','toilet','sink'],'Study':['desk','chair','bookshelf'],'Garden':['trees','bench','flowerbed'],'Path':['path','bench'],'Play area':['playground','bench'],'Picnic area':['picnic table','trees'],'Sand':['umbrellas','loungers'],'Water':['swim zone'],'Promenade':['bench','palms'],'Lifeguard':['lifeguard hut'],'Entrance':['door mat','coat rack']
};
const specs={
 restaurant:['Dining room','Kitchen','Restroom','Storage'],cafe:['Dining room','Bar','Restroom','Storage'],bar:['Bar','Lounge','Restroom','Storage'],metal_bar:['Bar','Stage','Restroom','Storage'],nightclub:['Dance floor','Bar','Restroom','Storage'],
 hotel:['Reception','Lounge','Restroom','Storage'],cinema:['Screening room','Lobby','Restroom','Storage'],gym:['Gym floor','Changing room','Restroom','Storage'],pool:['Pool hall','Changing room','Restroom','Reception'],museum:['Exhibition','Exhibition','Restroom','Storage'],library:['Reading room','Reading room','Restroom','Storage'],sports_center:['Sports hall','Changing room','Restroom','Storage'],
 office:['Office','Meeting room','Break room','Restroom'],factory:['Production hall','Loading bay','Break room','Restroom'],clothing_shop:['Sales floor','Fitting room','Restroom','Storage'],supermarket:['Grocery floor','Checkout','Restroom','Storage'],clinic:['Consultation','Waiting room','Restroom','Storage'],salon:['Salon floor','Reception','Restroom','Storage'],workshop:['Workshop','Storage','Break room','Restroom'],school:['Classroom','Classroom','Staff room','Restroom'],shop:['Sales floor','Checkout','Restroom','Storage'],
 park:['Garden','Play area','Picnic area','Garden'],beach:['Sand','Water','Promenade','Lifeguard'],home:['Living room','Bedroom','Kitchen','Bathroom']
};
const palette=['#e8d9c0','#d3ddd2','#dbdbe8','#ded0c4','#d8e3e7'];
const sizeByType={factory:[42,28],supermarket:[36,24],pool:[38,24],sports_center:[42,28],office:[28,18],nightclub:[30,20],hotel:[28,20],cinema:[32,22],park:[70,50],beach:[100,65],home:[11,9]};
function makeFloor(id,index,types,w,h,r,outdoor,extras=[],colors=palette){
 const corridor=outdoor?3:Math.max(1.2,h*.14),top=(h-corridor)/2, split=w*(.5+(r()-.5)*.12);
 const bounds=[[0,0,split,top],[split,0,w-split,top],[0,top+corridor,split,top],[split,top+corridor,w-split,top]];
 const rooms=types.map((type,i)=>{
  const [x,y,width,height]=bounds[i], side=i<2?'bottom':'top',rid=id+'/f'+index+'/r'+i;
  const furniture=[...(objectMap[type]??[]),...(i===0?extras:[])];
  const objects=furniture.map((label,j)=>{const n=furniture.length, cols=Math.min(3,n),rows=Math.ceil(n/cols),cw=width/cols,ch=height/(rows+1);return {id:rid+'/o'+j,label,x:x+(j%cols)*cw+cw*.12,y:y+1+Math.floor(j/cols)*ch,width:cw*.76,height:Math.max(.25,ch*.65)}});
  return {id:rid,type,x,y,width,height,color:outdoor?(type==='Water'?'#9ccfe4':type==='Sand'?'#e7d19c':'#b8d5a5'):pick(r,colors),objects,doors:outdoor?[]:[{x:x+width*.5,y:side==='bottom'?y+height:y,width:Math.min(.9,width*.25),side,connectsTo:id+'/f'+index+'/hall'}],windows:outdoor?[]:[{x:x+width*.24,y:i<2?0:h,width:width*.38,side:i<2?'top':'bottom'}]};
 });
 rooms.push({id:id+'/f'+index+'/hall',type:outdoor?'Path':'Corridor',x:0,y:top,width:w,height:corridor,color:outdoor?'#d9c7a6':'#f1e9db',objects:[],doors:[],windows:[]});
 return {id:id+'/f'+index,index,width:w,height:h,outdoor,rooms,entrance:{x:0,y:top+corridor/2,width:Math.min(1,corridor*.7)},stairs:index>0?{connectsTo:id+'/f'+(index-1)+'/hall'}:null};
}
function generateMap(id,type,seed,profile){
 const r=rand(seed+'|'+id),outdoor=['park','beach'].includes(type),[bw,bh]=sizeByType[type]??[18,12];
 let w=+(bw*(.86+r()*.28)).toFixed(1),h=+(bh*(.86+r()*.28)).toFixed(1);
 if(type==='home'&&profile?.size==='large'){w*=1.35;h*=1.25}
 const types=[...specs[type]],extras=profile?.objects??[];
 const style=profile?.style??(type==='metal_bar'?'Industrial / rock':pick(r,['Contemporary','Classic','Mediterranean','Industrial']));
 const colors=/rock|metal|industrial|alternative/i.test(style)?['#bcb7bd','#c7b9b1','#b7c1c6']:/minimal|sport/i.test(style)?['#e9e9e2','#d3e2e0','#e2e3e7']:/bohem|art/i.test(style)?['#e1c4aa','#d9d4a9','#c9d6b7']:/classic/i.test(style)?['#e5d5b9','#d9c6b5','#dfded0']:palette;
 if(type==='home'&&profile?.size==='small'){w*=.87;h*=.9}
 const floors=[makeFloor(id,0,types,w,h,r,outdoor,extras,colors)];
 if(type==='hotel')for(let i=1;i<=2;i++)floors.push(makeFloor(id,i,['Hotel room','Hotel room','Hotel room','Hotel room'],w,h,r,false,[],colors));
 if(type==='home'&&profile?.size==='large')floors.push(makeFloor(id,1,['Bedroom','Study','Bathroom','Bedroom'],w,h,r,false,[],colors));
 for(let i=0;i<floors.length;i++)floors[i].stairs=floors.length>1?{connections:[...(i>0?[floors[i-1].id+'/hall']:[]),...(i+1<floors.length?[floors[i+1].id+'/hall']:[])]}:null;
 return {version:VERSION,style,materials:outdoor?'Landscaped outdoors':pick(r,['Wood and plaster','Tile and painted walls','Concrete and wood']),floors};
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
  const p=category.id==='beach'?beach:candidates.splice(category.id==='factory'?candidates.reduce((best,v,j)=>v.col>candidates[best].col?j:best,0):0,1)[0];
  if(!p)throw Error('Insufficient city parcels');p.kind='venue';
  const id=cityId+'/'+category.id+'-'+(i+1);
  places.push({id,cityId,parcelId:p.id,type:category.id,group:category.group,name:category.label+' '+names[(i+Math.floor(r()*names.length))%names.length]+' '+(i+1),address:'Carrer '+(p.col===undefined?'Marítim':p.col+1)+', '+(p.row===undefined?1:p.row+1),x:p.x+p.width/2,y:p.y+p.height/2,roles:category.group==='outdoor'?['leisure']:['work',...(['work','services'].includes(category.group)?[]:['leisure'])],hours:category.group==='nightlife'?['20:00','04:00']:category.id==='hotel'?['00:00','24:00']:category.group==='outdoor'?['00:00','24:00']:['08:00','22:00'],map:generateMap(id,category.id,seed)});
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
 const objects=[];
 if(relevant(/music|rock|metal|guitar|música/))objects.push('record shelf');
 if(relevant(/art|paint|draw|photograph/))objects.push('art supplies');
 if(relevant(/sport|fitness|exercise|yoga/))objects.push('exercise mat');
 if(relevant(/read|book|literature/))objects.push('bookshelf');
 if(relevant(/plant|garden|nature/))objects.push('plants');
 if(relevant(/game|gaming|computer/))objects.push('gaming desk');
 if(relevant(/cook|food|baking/))objects.push('cookbook shelf');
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
