// Deterministic map adapter. Map drawing coordinates are not logical units.
export const DEFAULT_CONFIG=Object.freeze({kmPerMapUnit:1,travelSpeedKmh:15,interiorMetersPerUnit:1,interiorSpeedKmh:5,stairMeters:4});
const need=(ok,msg)=>{if(!ok)throw Error(msg)};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const point=(x,y)=>({x,y});
const center=r=>point(r.x+r.width/2,r.y+r.height/2);
const safeId=x=>typeof x==='string'&&x.length>0&&!['__proto__','constructor','prototype'].includes(x);
const copy=structuredClone;
export function config(overrides={}){
 const c={...DEFAULT_CONFIG,...overrides};
 for(const k of Object.keys(DEFAULT_CONFIG))need(Number.isFinite(c[k])&&c[k]>0,'Invalid movement config: '+k);
 return c;
}
function graph(){
 const nodes=new Map(),edges=new Map();
 return {nodes,edges,add(id,p){nodes.set(id,p);if(!edges.has(id))edges.set(id,[])},
 link(a,b,length){need(nodes.has(a)&&nodes.has(b),'Invalid graph connection');const d=length??distance(nodes.get(a),nodes.get(b));need(Number.isFinite(d)&&d>=0,'Invalid graph length');edges.get(a).push([b,d]);edges.get(b).push([a,d])}};
}
function shortest(g,start,end){
 const best=new Map([[start,0]]),previous=new Map(),queue=new Set(g.nodes.keys());
 while(queue.size){
  let u=null,m=Infinity;for(const k of queue){const d=best.get(k)??Infinity;if(d<m){u=k;m=d}}
  if(u===null)break;if(u===end){const path=[];for(let k=end;k!==undefined;k=previous.get(k))path.unshift(k);return {length:m,path:path.map(k=>({id:k,...g.nodes.get(k)}))}}
  queue.delete(u);
  for(const [v,d] of g.edges.get(u)){const n=m+d;if(queue.has(v)&&n<(best.get(v)??Infinity)){best.set(v,n);previous.set(v,u)}}
 }
 return null;
}
function placeAt(world,loc){
 const city=world?.cities?.find(c=>c.id===loc?.cityId),place=city?.places.find(p=>p.id===loc?.placeId);
 need(place,'Unknown or unavailable map destination');return {city,place};
}
export function normalizeLocation(world,loc){
 const {city,place}=placeAt(world,loc);
 const roomId=loc.roomId??null;
 if(roomId)need(place.map?.floors.some(f=>f.rooms.some(r=>r.id===roomId)),'Unknown room');
 return {cityId:city.id,placeId:place.id,roomId};
}
function urban(city,from,to){
 const {cell,cols,rows}=city;
 need(Number.isFinite(cell)&&cell>0&&Number.isInteger(cols)&&cols>0&&Number.isInteger(rows)&&rows>0,'Missing street grid');
 const g=graph(),key=(x,y)=>'street:'+x+':'+y;
 for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
  const k=key(x,y);g.add(k,point(x*cell,y*cell));
  if(x)g.link(key(x-1,y),k,cell);
  if(y)g.link(key(x,y-1),k,cell);
 }
 // The map also draws a diagonal boulevard. Connect its true intersections
 // to the grid roads instead of inventing a direct line between destinations.
 if(Number.isFinite(city.diagStart)&&Number.isFinite(city.diagSlope)&&city.diagSlope>0){
  const crossings=[];
  function crossing(x,y,ends){
   if(x<0||x>cols||y<0||y>rows)return;
   const k='boulevard:'+crossings.length;g.add(k,point(x*cell,y*cell));crossings.push({k,x});
   for(const [a,b] of ends)if(a>=0&&a<=cols&&b>=0&&b<=rows)g.link(k,key(a,b));
  }
  for(let x=0;x<=cols;x++){const y=city.diagStart+x*city.diagSlope;crossing(x,y,[[x,Math.floor(y)],[x,Math.ceil(y)]])}
  for(let y=0;y<=rows;y++){const x=(y-city.diagStart)/city.diagSlope;crossing(x,y,[[Math.floor(x),y],[Math.ceil(x),y]])}
  crossings.sort((a,b)=>a.x-b.x);for(let i=1;i<crossings.length;i++)g.link(crossings[i-1].k,crossings[i].k);
 }
 // Access is explicitly a path to the parcel boundary, then along a street to
 // its intersection. No straight-line travel across city blocks.
 for(const [id,p] of [['origin',from],['destination',to]]){
  const parcel=city.parcels.find(q=>q.id===p.parcelId);need(parcel,'Place has no accessible parcel');
  g.add(id,point(p.x,p.y));
  const row=parcel.row,col=parcel.col;
  if(Number.isInteger(row)&&Number.isInteger(col)&&row>=0&&row<rows&&col>=0&&col<cols){
   const sides=[['left',point(col*cell,p.y),[[col,row],[col,row+1]]],['right',point((col+1)*cell,p.y),[[col+1,row],[col+1,row+1]]],['top',point(p.x,row*cell),[[col,row],[col+1,row]]],['bottom',point(p.x,(row+1)*cell),[[col,row+1],[col+1,row+1]]]];
   for(const [side,v,ends] of sides){const k=id+':'+side;g.add(k,v);g.link(id,k);for(const [x,y] of ends)g.link(k,key(x,y))}
  }else if(p.type==='beach'){
   const k=id+':promenade';g.add(k,point(p.x,rows*cell));g.link(id,k);
   for(const x of [Math.floor(p.x/cell),Math.ceil(p.x/cell)])if(x>=0&&x<=cols)g.link(k,key(x,rows));
  }else return null;
 }
 return shortest(g,'origin','destination');
}
function indoors(place,from,to,c){
 if(from===to)return {length:0,path:[]};
 const g=graph(),floors=place.map?.floors??[];
 for(const f of floors)for(const r of f.rooms)g.add(r.id,{...center(r),floor:f.index});
 for(const f of floors){
  const hall=f.rooms.find(r=>r.id===f.id+'/hall');if(!hall)continue;
  const h=center(hall);
  for(const r of f.rooms){
   for(const door of r.doors??[])if(g.nodes.has(door.connectsTo)){
    const target=g.nodes.get(door.connectsTo);
    g.link(r.id,door.connectsTo,distance(center(r),door)+Math.abs(door.x-target.x)+Math.abs(door.y-target.y));
   }
   if(f.outdoor&&r!==hall)g.link(r.id,hall.id,Math.abs(center(r).x-h.x)+Math.abs(center(r).y-h.y));
  }
  for(const target of f.stairs?.connections??[])if(g.nodes.has(target))g.link(hall.id,target,c.stairMeters/c.interiorMetersPerUnit);
  if(f.index===0&&f.entrance){g.add('entrance',{x:f.entrance.x,y:f.entrance.y,floor:0});g.link('entrance',hall.id,distance(f.entrance,h))}
 }
 return shortest(g,from??'entrance',to??'entrance');
}
export function estimateRoute(world,origin,destination,overrides={}){
 const c=config(overrides),from=normalizeLocation(world,origin),to=normalizeLocation(world,destination);
 need(from.cityId===to.cityId,'Intercity travel not supported');
 const {city,place:a}=placeAt(world,from),{place:b}=placeAt(world,to);
 let segments=[];
 function add(kind,r,scale,speed){need(r,'No accessible route');if(r.length){const km=r.length*scale;segments.push({kind,path:r.path,km,seconds:km/speed*3600})}}
 const interior=(p,x,y)=>add('interior',indoors(p,x,y,c),c.interiorMetersPerUnit/1000,c.interiorSpeedKmh);
 if(a.id===b.id)interior(a,from.roomId,to.roomId);
 else {if(from.roomId)interior(a,from.roomId,null);add('street',urban(city,a,b),c.kmPerMapUnit/city.cell,c.travelSpeedKmh);if(to.roomId)interior(b,null,to.roomId)}
 const seconds=Math.ceil(segments.reduce((n,s)=>n+s.seconds,0));
 return {from,to,segments,distanceKm:segments.reduce((n,s)=>n+s.km,0),seconds,minutes:Math.ceil(seconds/60)};
}
export const createMovementState=()=>({version:1,config:config(),actors:{}});
export function setPosition(state,world,id,loc){
 need(safeId(id),'Invalid actor');need(!state.actors[id]?.journey,'Actor is travelling');
 state.actors[id]={position:normalizeLocation(world,loc),journey:null};
}
export function startJourneys(state,world,ids,destination,at,{mode='ellipsis',context=null}={}){
 need(Array.isArray(ids)&&ids.length&&new Set(ids).size===ids.length&&ids.every(safeId),'Invalid travellers');
 need(Number.isSafeInteger(at)&&at>=0&&['ellipsis','narrated'].includes(mode),'Invalid journey');
 const plans=ids.map(id=>{const a=Object.hasOwn(state.actors,id)&&state.actors[id];need(a?.position&&!a.journey,'Actor position unavailable or already travelling');return [id,estimateRoute(world,a.position,destination,state.config)]});
 for(const [id,route] of plans)state.actors[id].journey={route,startedAt:at,arriveAt:at+route.seconds,mode,context:copy(context)};
 return {seconds:Math.max(...plans.map(([,r])=>r.seconds)),routes:Object.fromEntries(plans)};
}
export function nextArrival(state){const times=Object.values(state?.actors??{}).flatMap(a=>a.journey?[a.journey.arriveAt]:[]);return times.length?Math.min(...times):null}
export function advanceJourneys(state,at){
 const arrived=[];
 for(const [id,a] of Object.entries(state.actors)){
  if(a.journey&&a.journey.arriveAt<=at){const j=a.journey;a.position=j.route.to;a.journey=null;arrived.push({id,...copy(j)})}
 }
 return arrived;
}
export function actorPosition(state,id,at){
 const a=Object.hasOwn(state.actors,id)&&state.actors[id];if(!a)return null;
 if(!a.journey)return {location:copy(a.position),travelling:false};
 const j=a.journey;
 return {location:null,travelling:true,origin:copy(a.position),destination:copy(j.route.to),progress:j.route.seconds?Math.max(0,Math.min(1,(at-j.startedAt)/j.route.seconds)):1,remainingSeconds:Math.max(0,j.arriveAt-at),route:copy(j.route)};
}
