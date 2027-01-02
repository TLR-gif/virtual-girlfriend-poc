import {createWorld,activeCity,ensureHome,serialize,deserialize,CATALOG,generateCity} from './engine.mjs';
import {GROUP_COLORS,DEFAULT_VENUE_RULES,GROUP_RULES,TYPE_RULES} from './catalogs/establishments.mjs';
import {NAME_POOL,NAMES_BY_TYPE} from './catalogs/names.mjs';
import {FURNITURE_BY_ROOM} from './catalogs/furniture.mjs';
import {GROUND_FLOORS,SIZE_BY_TYPE,DEFAULT_SIZE,HOTEL_UPPER_FLOORS,LARGE_HOME_UPPER_FLOORS,OUTDOOR_TYPES} from './catalogs/architecture.mjs';
function assert(condition,message){if(!condition)throw Error(message)}
export function runChecks(){
 const out=[],pass=(label)=>out.push('PASS · '+label);
 const typeIds=new Set(CATALOG.map(c=>c.id));
 assert(typeIds.size===CATALOG.length,'Duplicate venue type IDs');
 assert(NAME_POOL.length>0&&NAME_POOL.every(n=>typeof n==='string'&&n.trim()),'Invalid general name pool');
 for(const [type,pool] of Object.entries(NAMES_BY_TYPE))assert(typeIds.has(type)&&Array.isArray(pool)&&pool.length>0&&pool.every(n=>typeof n==='string'&&n.trim()),'Invalid name pool '+type);
 let coastalCount=0;
 for(const c of CATALOG){
  assert(typeof c.label==='string'&&c.label.trim()&&Number.isInteger(c.count)&&c.count>=0&&Object.hasOwn(GROUP_COLORS,c.group),'Invalid venue type '+c.id);
  assert(Object.hasOwn(GROUND_FLOORS,c.id),'Missing floor template '+c.id);
  const rules={...DEFAULT_VENUE_RULES,...GROUP_RULES[c.group],...TYPE_RULES[c.id]};
  assert(['shuffled','eastmost','coast'].includes(rules.placement)&&rules.roles.length>0&&rules.hours.length===2,'Invalid rules '+c.id);
  if(rules.placement==='coast')coastalCount+=c.count;
 }
 assert(coastalCount===1,'The current geometry requires one coastal venue');
 assert(Object.hasOwn(GROUND_FLOORS,'home'),'Missing home template');
 for(const template of [...Object.values(GROUND_FLOORS),...HOTEL_UPPER_FLOORS,...LARGE_HOME_UPPER_FLOORS]){
  assert(Array.isArray(template)&&template.length===4,'Floor generator requires four zones');
  for(const room of template)assert(Object.hasOwn(FURNITURE_BY_ROOM,room)&&Array.isArray(FURNITURE_BY_ROOM[room]),'Missing furniture template '+room);
 }
 for(const size of [DEFAULT_SIZE,...Object.values(SIZE_BY_TYPE)])assert(size.length===2&&size.every(v=>Number.isFinite(v)&&v>0),'Invalid dimensions');
 for(const type of OUTDOOR_TYPES)assert(typeIds.has(type),'Unknown outdoor type '+type);
 pass('Catalogue integrity: names, types, policies, rooms, furniture and dimensions');
 const a=createWorld('test-alpha'),b=createWorld('test-alpha'),c=createWorld('test-beta'),city=activeCity(a);
 assert(serialize(a)===serialize(b),'Same seed differs');assert(serialize(a)!==serialize(c),'Different seed identical');assert(city.places.some((p,i)=>p.parcelId!==activeCity(c).places[i].parcelId),'No location variation');pass('Seed reproducibility and variation');
 for(let seed=0;seed<30;seed++){
  const w=createWorld(seed),ct=activeCity(w),ids=new Set(),parcels=new Set();
  assert(ct.potentialPopulation>=2000,'Population too low');assert(ct.places.every(p=>p.type!=='home'),'Premature home');
  for(const category of CATALOG)assert(ct.places.filter(p=>p.type===category.id).length===category.count,'Wrong count '+category.id);
  for(const p of ct.places){assert(!ids.has(p.id)&&!parcels.has(p.parcelId),'Duplicate venue');ids.add(p.id);parcels.add(p.parcelId);const parcel=ct.parcels.find(q=>q.id===p.parcelId);assert(parcel.kind==='venue','Venue on non-venue parcel');
   for(const f of p.map.floors){
    assert(f.rooms.length===5,'Missing spaces');assert(f.rooms.every(r=>r.x>=0&&r.y>=0&&r.x+r.width<=f.width+.001&&r.y+r.height<=f.height+.001),'Out of bounds room');
    for(const r of f.rooms)for(const o of r.objects)assert(o.x>=r.x&&o.y>=r.y&&o.x+o.width<=r.x+r.width+.001&&o.y+o.height<=r.y+r.height+.001,'Out of bounds furniture: '+o.label);
    for(const r of f.rooms)for(const d of r.doors)assert(f.rooms.some(q=>q.id===d.connectsTo),'Missing door destination');
   }
  }
  assert(serialize(deserialize(serialize(w)))===serialize(w),'Save round trip differs')
 }
 pass('30 cities: complete catalogue, unique parcels, room geometry, furniture, doors and JSON round trip');
 const char={name:'Alex',general_outfit_style:{style:'Rock'},preferences:{interests:[{label:'music'},{label:'reading'}],hates:['reading']},occupation:'Teacher'};
 const home=ensureHome(a,'id-1',char);assert(home.profile.objects.includes('record shelf')&&!home.profile.objects.includes('bookshelf'),'Preference handling');
 const old=JSON.stringify(home);assert(JSON.stringify(ensureHome(a,'id-1',{name:'Changed'}))===old,'Home rerolled');
 const restored=deserialize(serialize(a));assert(JSON.stringify(ensureHome(restored,'id-1',char))===old,'Home lost on reload');
 for(let i=2;i<=100;i++)ensureHome(a,'id-'+i,{name:'Character '+i,preferences:{interests:['art','music','sports','reading','gaming']},economic_level:i%2?'low':'high'});
 assert(city.places.filter(p=>p.type==='home').length===100,'Expected 100 homes');assert(new Set(city.places.map(p=>p.id)).size===city.places.length,'Duplicate home ID');serialize(a);
 pass('Lazy homes, character preferences, stable identity, 100 characters and persistence');
 a.cities.push(generateCity('other',{cityId:'city-2',name:'Other city'}));assert(a.cities.length===2&&new Set(a.cities.flatMap(x=>x.places.map(p=>p.id))).size===a.cities.flatMap(x=>x.places).length,'Multi-city IDs collide');serialize(a);pass('Future multi-city schema and unique IDs');
 let rejected=false;try{deserialize('{"version":"invalid"}')}catch{rejected=true}assert(rejected,'Invalid import accepted');pass('Unsupported save rejected');
 return out;
}
