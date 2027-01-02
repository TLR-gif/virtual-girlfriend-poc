import {createWorld,activeCity,ensureHome,serialize,deserialize,CATALOG,GROUP_COLORS} from './engine.mjs';
import {runChecks} from './checks.mjs';
const $=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg',KEY='vg-world-map-lab-v1';
let world,selected=null,floor=0,character=null,worker=null,view=null,drag=null;
const el=(tag,attrs={},parent)=>{const a=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))a.setAttribute(k,String(v));if(parent)parent.append(a);return a};
const txt=(parent,x,y,value,attrs={})=>{const a=el('text',{x,y,...attrs},parent);a.textContent=value;return a};
const status=t=>{$('status').textContent=t};
const save=()=>{try{localStorage.setItem(KEY,serialize(world));status('Saved in this browser')}catch(e){status('Browser storage unavailable. Export JSON to retain this world.')}};
function city(){return activeCity(world)}
function fresh(seed){
 if(world && !confirm('Replace the current lab world? Export it first to keep its maps.'))return;
 $('generate').disabled=$('random').disabled=true;status('Generating in background…');
 const finish=w=>{world=w;selected=null;view=null;floor=0;render();save();$('generate').disabled=$('random').disabled=false};
 const fallback=()=>{try{finish(createWorld(seed))}catch(e){status(e.message);$('generate').disabled=$('random').disabled=false}};
 try{worker?.terminate();worker=new Worker('./worker.mjs',{type:'module'});worker.onmessage=e=>{worker.terminate();if(e.data.error){status(e.data.error);$('generate').disabled=$('random').disabled=false}else finish(e.data.world)};worker.onerror=()=>{worker.terminate();fallback()};worker.postMessage({seed})}catch{fallback()}
}
function filt(){const group=$('group').value,q=$('search').value.toLowerCase();return city().places.filter(p=>(!group||p.group===group)&&(!q||(p.name+' '+p.type+' '+p.address).toLowerCase().includes(q)))}
function render(){
 const c=city();$('seed').value=world.seed;$('city-name').textContent=c.name;
 $('stats').replaceChildren();for(const [value,name] of [[c.potentialPopulation,'Potential inhabitants'],[Object.keys(c.homeByCharacter).length,'Real characters with homes'],[c.places.filter(p=>p.type!=='home').length,'Services & workplaces'],[c.places.filter(p=>p.type==='home').length,'Generated homes']]){const a=document.createElement('div');a.className='stat';const b=document.createElement('strong');b.textContent=value;const s=document.createElement('span');s.textContent=name;a.append(b,s);$('stats').append(a)}
 drawCity();drawList();drawPlan();
}
function drawCity(){
 const c=city();if(!view)view=[0,0,c.width,c.height];const root=el('svg',{viewBox:view.join(' '),role:'img','aria-label':'Generated coastal city'});$('map').replaceChildren(root);
 el('rect',{width:c.width,height:c.height,fill:'#a4d5e4'},root);el('rect',{width:c.width,height:c.rows*c.cell+15,fill:'#faf7ed'},root);
 el('rect',{y:c.rows*c.cell+15,width:c.width,height:c.cell,fill:'#e8d1a0'},root);
 el('rect',{y:c.rows*c.cell-12,width:c.width,height:26,fill:'#e5d7c3'},root);
 for(const p of c.parcels.filter(x=>x.kind!=='avenue'&&x.id!==c.id+'/beach-parcel')){
  const isVenue=p.kind==='venue',place=c.places.find(x=>x.parcelId===p.id&&x.type!=='home');
  el('rect',{x:p.x,y:p.y,width:p.width,height:p.height,rx:9,fill:p.kind==='green'?'#9fbf91':place?.group==='outdoor'?'#b4d2a3':'#d9d3c7'},root);
  if(p.kind==='residential')for(const [dx,dy] of [[0,0],[1,0],[0,1],[1,1]])el('rect',{x:p.x+9+dx*(p.width/2-3),y:p.y+9+dy*(p.height/2-3),width:p.width/2-15,height:p.height/2-15,rx:4,fill:'#b9b5ad',stroke:'#9d9a91','stroke-width':1},root);
  else if(isVenue&&place?.group!=='outdoor')el('rect',{x:p.x+10,y:p.y+10,width:p.width-20,height:p.height-20,rx:5,fill:GROUP_COLORS[place?.group]??'#bbb',opacity:.45},root);
  if(p.kind==='green'||place?.group==='outdoor')for(let i=0;i<4;i++)el('circle',{cx:p.x+22+(i%2)*(p.width-44),cy:p.y+22+Math.floor(i/2)*(p.height-44),r:10,fill:'#5c9867'},root)
 }
 el('path',{d:'M0 '+(c.diagStart*c.cell)+' L'+c.width+' '+((c.diagStart+c.cols*c.diagSlope)*c.cell),stroke:'#d6c6b0','stroke-width':52},root);
 el('path',{d:'M0 '+(c.diagStart*c.cell)+' L'+c.width+' '+((c.diagStart+c.cols*c.diagSlope)*c.cell),stroke:'#fffcf3','stroke-width':38},root);
 txt(root,c.width/2,c.height-55,'MEDITERRANEAN SEA',{'font-size':31,'text-anchor':'middle',fill:'#477d90','letter-spacing':8});
 const visible=filt(),visibleIds=new Set(visible.map(p=>p.id));
 for(const p of c.places){if(!visibleIds.has(p.id))continue;const g=el('g',{'data-place':p.id,role:'button',tabindex:0,'aria-label':p.name},root);const title=el('title',{},g);title.textContent=p.name;el('circle',{cx:p.x,cy:p.y,r:p.id===selected?31:23,fill:GROUP_COLORS[p.group]??'#aaa',stroke:p.id===selected?'#17233b':'#fff','stroke-width':p.id===selected?6:3},g);txt(g,p.x,p.y+6,p.type==='home'?'H':p.type.split('_').map(s=>s[0]).join('').toUpperCase(),{'font-size':17,'font-weight':700,'text-anchor':'middle',fill:'#fff'});g.addEventListener('click',()=>select(p.id));g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(p.id)}})}
 root.addEventListener('pointerdown',e=>{if(e.target.closest('[data-place]'))return;drag={x:e.clientX,y:e.clientY,view:[...view]};root.setPointerCapture(e.pointerId)});
 root.addEventListener('pointermove',e=>{if(!drag)return;const rect=root.getBoundingClientRect();view[0]=drag.view[0]-(e.clientX-drag.x)*view[2]/rect.width;view[1]=drag.view[1]-(e.clientY-drag.y)*view[3]/rect.height;clampView();root.setAttribute('viewBox',view.join(' '))});root.addEventListener('pointerup',()=>drag=null);root.addEventListener('pointercancel',()=>drag=null);
}
function clampView(){const c=city();view[0]=Math.max(0,Math.min(c.width-view[2],view[0]));view[1]=Math.max(0,Math.min(c.height-view[3],view[1]))}
function zoom(f){if(!world||!view)return;const c=city(),width=Math.min(c.width,Math.max(c.width/5,view[2]*f)),height=width*c.height/c.width;view=[view[0]+(view[2]-width)/2,view[1]+(view[3]-height)/2,width,height];clampView();drawCity()}
function select(id){selected=id;floor=0;drawCity();drawList();drawPlan()}
function drawList(){const list=$('places');list.replaceChildren();for(const p of filt()){const b=document.createElement('button');b.className='place'+(p.id===selected?' active':'');const dot=document.createElement('span');dot.className='dot';dot.style.background=GROUP_COLORS[p.group];const entry=document.createElement('span');entry.textContent=p.name;const info=document.createElement('small');info.textContent=p.address;entry.append(info);b.append(dot,entry);b.onclick=()=>select(p.id);list.append(b)}if(!list.childElementCount)list.textContent='No matching places'}
function drawPlan(){
 const p=city().places.find(x=>x.id===selected);$('plan').replaceChildren();$('floor').replaceChildren();$('room-info').textContent='';$('place-info').textContent='';$('data').textContent='';$('place-name').textContent=p?.name??'Select a place';if(!p)return;
 for(const f of p.map.floors){const o=document.createElement('option');o.value=f.index;o.textContent=f.index===0?'Ground floor':'Floor '+f.index;$('floor').append(o)}$('floor').value=floor;
 const f=p.map.floors[floor],margin=Math.max(f.width,f.height)*.065,root=el('svg',{viewBox:[-margin,-margin,f.width+2*margin,f.height+2*margin].join(' '),role:'img','aria-label':p.name+' floor plan'});$('plan').append(root);
 const sw=Math.min(.14,f.width/100),font=f.width/34;
 for(const room of f.rooms){const g=el('g',{class:'room',tabindex:0,role:'button','aria-label':room.type},root);el('rect',{x:room.x,y:room.y,width:room.width,height:room.height,fill:room.color,stroke:f.outdoor?'#87a47a':'#5d6161','stroke-width':sw},g);
 for(const o of room.objects){el('rect',{x:o.x,y:o.y,width:o.width,height:o.height,rx:Math.min(.2,o.height/6),fill:'#a99b89',stroke:'#756e64','stroke-width':sw/2},g);const t=el('title',{},g);t.textContent=o.label;txt(g,o.x+o.width/2,o.y+o.height/2+.1,o.label,{'font-size':Math.min(font*.55,o.width/Math.max(4,o.label.length)*1.6),'text-anchor':'middle',fill:'#292b29'})}
 txt(g,room.x+room.width/2,room.y+room.height-font*.25,room.type,{'font-size':font,'font-weight':650,'text-anchor':'middle',fill:'#333a36'});
 for(const d of room.doors)el('line',{x1:d.x-d.width/2,y1:d.y,x2:d.x+d.width/2,y2:d.y,stroke:'#faf9ef','stroke-width':sw*2.7,'stroke-linecap':'butt'},g);
 for(const w of room.windows)el('line',{x1:w.x,y1:w.y,x2:w.x+w.width,y2:w.y,stroke:'#5babbf','stroke-width':sw*2},g);
 const show=()=>{$('room-info').textContent=room.type+' · '+(room.width*room.height).toFixed(1)+' m² · '+(room.objects.map(o=>o.label).join(', ')||'No furniture')};g.onclick=show;g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show()}};
 }
 // Open the door gaps after all adjoining room/corridor outlines have been drawn.
 for(const room of f.rooms)for(const d of room.doors)el('line',{x1:d.x-d.width/2,y1:d.y,x2:d.x+d.width/2,y2:d.y,stroke:'#faf9ef','stroke-width':sw*2.7},root);
 el('line',{x1:0,y1:f.entrance.y-f.entrance.width/2,x2:0,y2:f.entrance.y+f.entrance.width/2,stroke:'#588e64','stroke-width':sw*3},root);
 if(f.stairs||p.map.floors.length>1)txt(root,f.width*.85,f.height/2+font*.25,'↕ Stairs',{'font-size':font*.7,fill:'#554d42'});
 $('place-info').textContent=p.address+' · '+p.map.style+' · '+p.map.materials+(p.hours?' · '+p.hours.join('–'):'');$('data').textContent=JSON.stringify(p,null,2);
}
for(const [key,color] of Object.entries(GROUP_COLORS)){const o=document.createElement('option');o.value=key;o.textContent=key[0].toUpperCase()+key.slice(1);$('group').append(o);const s=document.createElement('span'),i=document.createElement('i');i.style.background=color;s.append(i,document.createTextNode(o.textContent));$('legend').append(s)}
$('generate').onclick=()=>fresh($('seed').value.trim()||String(Date.now()));$('random').onclick=()=>fresh(String(crypto.getRandomValues(new Uint32Array(1))[0]));$('zoom-in').onclick=()=>zoom(.75);$('zoom-out').onclick=()=>zoom(1.33);$('reset-view').onclick=()=>{if(world){view=null;drawCity()}};$('floor').onchange=()=>{floor=Number($('floor').value);drawPlan()};$('group').onchange=$('search').oninput=()=>{if(world){drawCity();drawList()}};
$('save').onclick=()=>{if(!world)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([serialize(world)],{type:'application/json'}));a.download='vg-world-'+world.seed.replace(/[^\w-]/g,'_')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
$('import').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;const w=deserialize(await file.text());if(world&&!confirm('Replace the current lab world?'))return;world=w;selected=null;view=null;render();save()}catch(err){status('Import: '+err.message)}finally{e.target.value=''}};
$('character-file').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;const data=JSON.parse(await file.text()),c=data.character??data;if(!c.name||!c.preferences)throw Error('Expected Character Lab profile');character=c;$('character-id').value=String(c.id??(data.seed!==undefined?'character-'+data.seed+'-'+c.name:'character-'+c.name));$('character-name').value=c.name;$('character-status').textContent='Imported '+c.name+' · '+(c.occupation??'');}catch(err){status(err.message)}finally{e.target.value=''}};
$('clear-character').onclick=()=>{character=null;$('character-status').textContent='Using sample fields'};
$('home').onclick=()=>{try{if(!world)throw Error('Generate a city first');const id=$('character-id').value.trim(),c=character??{name:$('character-name').value.trim()||'Character',style:$('style').value,preferences:{interests:$('interests').value.split(',').map(s=>s.trim())},economic_level:$('economic').value};const home=ensureHome(world,id,c);selected=home.id;floor=0;$('group').value='';$('search').value='';render();save()}catch(e){status(e.message)}};
$('test').onclick=()=>{try{$('test-result').textContent=runChecks().join('\n')}catch(e){$('test-result').textContent='FAIL: '+e.message}};
try{const stored=localStorage.getItem(KEY);if(stored){world=deserialize(stored);render();status('Restored saved world')}else fresh(String(crypto.getRandomValues(new Uint32Array(1))[0]))}catch(e){status('Cannot restore cached world: '+e.message);fresh(String(Date.now()))}
