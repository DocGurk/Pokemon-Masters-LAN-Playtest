function roadExit(road,id){
 const from=settlementPoint(road[0]),to=settlementPoint(road[1]);
 if(from===to)return null;
 if(from===id)return to;
 return to===id&&!roadRules(road).oneWay?from:null;
}
function exits(id){
 const result=new Map();
 for(const road of roads){
  const destination=roadExit(road,id);
  if(destination===null)continue;
  const minimum=roadRules(road).badgePoints??0;
  if(minimum<(result.get(destination)?.minimum??Infinity))result.set(destination,{minimum,road});
 }
 return result;
}
function badgePoints(){
 const count=[...state.cleared].filter(id=>locations[id]?.kind==='gym'||id.startsWith('town-gym:')).length;
 return count*(count+3)/2;
}
const here=()=>locations[state.location];
const layerOf=node=>node.layer||'Overworld';
const settlements=new Map();
const isSettlement=node=>['camp','town'].includes(node.kind);
const isSpecialSpace=kind=>kind==='special'||kind==='special-event';
const settlementPoint=id=>settlements.get(id)?.point??id;
function groupSettlements(){
 settlements.clear();
 const ungrouped=new Set(Object.keys(locations).filter(id=>isSettlement(locations[id])||locations[id].kind==='rival'));
 for(const start of ungrouped){
  const tiles=[start];
  ungrouped.delete(start);
  for(const id of tiles){
   for(const road of roads){
    const [from,to]=road,{oneWay,badgePoints}=roadRules(road);
    if(oneWay||badgePoints)continue;
    const adjacent=from===id?to:to===id?from:null;
    if(ungrouped.delete(adjacent))tiles.push(adjacent);
   }
  }
  const towns=tiles.filter(id=>isSettlement(locations[id]));
  if(!towns.length)continue;
  const celadon=towns.find(id=>/\bceladon\b/i.test([locations[id].name,locations[id].label].join(' ')));
  const point=towns.includes('camp')?'camp':celadon??towns.find(id=>locations[id].name)??towns[0];
  const facilities=new Set(towns.flatMap(id=>locations[id].facilities??(locations[id].kind==='town'?['heal','box','shop']:['heal','box'])));
  const encounters=tiles.flatMap(id=>['gym','rival'].flatMap(kind=>{
   const color=kind==='rival'&&rivalColor(locations[id]);
   if(color)return [{kind,color,key:'town-rival:'+id}];
   const team=locations[id][kind+'Team'];
   if(team===undefined)return [];
   const linkedGym=kind==='gym'&&roads.map(([from,to])=>from===id?to:to===id?from:null)
    .find(other=>locations[other]?.kind==='gym'&&trainerLineup(locations[other])===trainerLineup({team}));
   return [{kind,team,key:linkedGym||'town-'+kind+':'+id,label:trainerLineup({team})[0].trainer}];
  }));
  const hasCenter=facilities.has('heal')&&towns.some(id=>locations[id].kind==='town');
  const stopMovement=tiles.some(id=>locations[id].stopMovement);
  const specialEvents=tiles.filter(id=>locations[id].eventText?.trim());
  const settlement={point,name:locations[point].name??locations[point].label,facilities,encounters,specialEvents,hasCenter,stopMovement,celadon:Boolean(celadon)};
  for(const id of tiles)settlements.set(id,settlement);
 }
}
function spaceLabel(location){
 if(location.alpha)return 'Alpha encounter'+(location.name?' · '+location.name:'');
 return location.name??({portal:'Portal',camp:'Start',wild:'Wild',event:'Event',special:'Special','special-event':'Special event',trainer:'Trainer','rocket-grunt':'Rocket Grunt','special-trainer':'Special trainer',gym:'Gym',rival:'Rival',goal:'Goal'})[location.kind];
}
const canRoll=()=>['ready','done'].includes(state.phase);
const isTrainerSpace=kind=>['trainer','gym','rival','rocket-grunt','special-trainer'].includes(kind);
function stopsMovement(id){
 if(!mandatoryStops)return false;
 const node=locations[id];
 if(isTrainerSpace(node?.kind)){
  return node.stopMovement!==false&&!state.trainerVisits[id]&&!state.cleared.has(id);
 }
 return Boolean(settlements.get(id)?.stopMovement||node?.stopMovement);
}
const mustChallengeTrainer=()=>mandatoryStops&&state.trainerStop===state.location;
const interruptedHere=()=>mandatoryStops&&state.interruptedAt===state.location;
const portalDestination=id=>locations[id]?.kind==='portal'&&locations[locations[id].target]
 ?settlementPoint(locations[id].target):null;
function strandedPortalDestination(){
 const destination=portalDestination(state.location);
 if(destination===null||[...exits(state.location).values()].some(({minimum})=>minimum<=badgePoints()))return null;
 return destination;
}
function returnThroughPortal(){
 if(!canRoll()&&state.phase!=='moving')return;
 const destination=strandedPortalDestination();
 if(destination===null)return;
 const origin=state.location;
 state.location=destination;
 note('Returned through the portal to '+layerOf(here())+' · '+spaceLabel(here())+'.');
 if(state.phase==='moving'){
  state.movement.previous=origin;
  if(stopsMovement(destination))land(true);
  else render();
 }else arrive();
}
function movementRoutes(){
 const routes=new Map();
 if(state.phase!=='moving'||state.movement.remaining<=0)return routes;
 const origin=state.location,points=badgePoints();
 const queue=[{id:origin,steps:[]}];
 for(const {id,steps} of queue){
  if(steps.length>=state.movement.remaining||(id!==origin&&(stopsMovement(id)||portalDestination(id)!==null)))continue;
  for(const [destination,{minimum,road}] of exits(id)){
   if(destination===origin||routes.has(destination)||minimum>points)continue;
   const next=[...steps,{from:id,road}];
   routes.set(destination,next);
   queue.push({id:destination,steps:next});
  }
 }
 return routes;
}
function movementShortcuts(routes){
 const choices=Object.keys(locations).filter(id=>routes.has(id));
 choices.sort((a,b)=>routes.get(a).length-routes.get(b).length||
  Number(a===state.movement.previous)-Number(b===state.movement.previous));
 return new Map(choices.map((id,index)=>[id,actionKeys[index]]));
}
function rollMovement(){
 if(!canRoll()||mustChallengeTrainer())return;
 const rolled=roll(6);
 delete state.interruptedAt;
 state.movement={rolled,remaining:rolled};
 state.phase='moving';
 gameView='overworld';
 note('Movement d6 · '+rolled+'.');
 render();
}
function travel(id){
 const steps=movementRoutes().get(id);
 if(!steps)return;
 state.movement.previous=steps.at(-1).from;
 const destination=portalDestination(id);
 state.location=destination??id;
 state.movement.remaining-=steps.length;
 if(destination!==null){
  state.movement.previous=id;
  note('Used a portal to '+layerOf(here())+' · '+spaceLabel(here())+'.');
 }
 if(state.movement.remaining===0)land();
 else if(stopsMovement(id)||stopsMovement(state.location))land(true);
 else render();
}
const canStopMovement=()=>state.phase==='moving'&&(state.movement.remaining<state.movement.rolled||state.movement.previous!==undefined);
function land(interrupted=false){
 if(!canStopMovement())return;
 arrive(interrupted);
}
function arrive(interrupted=false){
 delete state.interruptedAt;
 if(interrupted){
  state.interruptedAt=state.location;
  note('Mandatory stop at '+spaceLabel(here())+' ended your movement.');
 }
 delete state.trainerStop;
 if(isTrainerSpace(here().kind)){
  if(stopsMovement(state.location)){
   const node=here();
   const available=node.kind==='rival'?(state.rival?rivalLineups.get(state.rival)?.has(node.poolColor):rivalOptions(node.poolColor).length):
    usesTrainerPool(node)?pooledTrainerEncounter(node):trainerLineup(node)?.length;
   if(available)state.trainerStop=state.location;
  }
  state.trainerVisits[state.location]=true;
 }
 state.movement=null;
 if(here().kind==='event'){
  state.cleared.delete(state.location);
  delete state.events[state.location];
 }
 state.phase=here().kind==='goal'?'won':state.cleared.has(state.location)?'done':'ready';
 state.result='';
 state.enemy=[];
 state.wild=null;
 gameView='overworld';
 if(settlements.get(state.location)?.hasCenter)state.lastCenter=state.location;
 if(here().kind==='wild'){
  const pool=here().poolColor
   ?Object.keys(data.pokemon).filter(name=>tokenForms[chipKey(name)]?.tier===here().poolColor&&data.pokemon[name][3]!==null)
   :here().pool;
  if(pool?.length){
   state.wild=state.revealedWild.get(state.location)??creature(pick(pool));
   state.revealedWild.set(state.location,state.wild);
   recordPokemon(state.wild);
   gameView='wild';
  }else{
   state.phase='done';
   state.result='The '+(here().poolColor??'wild')+' pool has no playable Pokémon yet.';
  }
 }
 note('Landed on '+spaceLabel(here())+'.');
 render();
 if(gameView==='wild')scrollToGameTabs();
}
const mapSize=[2048,1448];
let imageSizedLayers=new Set();
let layerTrainerPools={};
function mapDisplaySize(layer,art){
 const [width,height]=mapSize;
 if(!imageSizedLayers.has(layer)||art.hidden||!art.complete||!art.naturalWidth)return mapSize;
 const fit=Math.min(1,width/art.naturalWidth,height/art.naturalHeight);
 return [art.naturalWidth*fit,art.naturalHeight*fit];
}
function validateMap(value){
 const kinds=['camp','wild','event','trainer','town','gym','goal','portal','rival','rocket-grunt','special-trainer','special','special-event'];
 const inMap=point=>Array.isArray(point)&&point.length===2&&point.every((coordinate,index)=>Number.isInteger(coordinate)&&coordinate>=0&&coordinate<=mapSize[index]);
 const keysOfRoad=([a,b])=>[a,b].sort().join(':');
 if(value?.version!==1||JSON.stringify(value.size)!==JSON.stringify(mapSize)||!value.locations||Array.isArray(value.locations)||typeof value.locations!=='object'||!Array.isArray(value.roads)||!value.bends||Array.isArray(value.bends)||typeof value.bends!=='object')throw Error('Choose a version 1 layout for this map.');
 if(value.layerMaps!==undefined&&(!value.layerMaps||typeof value.layerMaps!=='object'||Array.isArray(value.layerMaps)||Object.entries(value.layerMaps).some(([name,file])=>!name.trim()||Object.hasOwn(Object.prototype,name)||typeof file!=='string'||!/^[^/\\]+\.(?:png|jpe?g|webp|gif|avif|bmp)$/i.test(file))))throw Error('Invalid map images in layout.');
 if(value.imageSizedLayers!==undefined&&(!Array.isArray(value.imageSizedLayers)||value.imageSizedLayers.some(name=>typeof name!=='string'||!name.trim())))throw Error('Invalid image-sized layers in layout.');
 if(value.trainerPools!==undefined&&(!value.trainerPools||typeof value.trainerPools!=='object'||Array.isArray(value.trainerPools)||
  Object.entries(value.trainerPools).some(([layer,keys])=>!layer.trim()||!Array.isArray(keys)||keys.some(key=>typeof key!=='string'||!key.trim()))))throw Error('Invalid layer trainer pools.');
 for(const [id,node] of Object.entries(value.locations)){
  if(!/^[a-z][a-z0-9-]*$/.test(id)||Object.hasOwn(Object.prototype,id)||!kinds.includes(node?.kind)||!inMap(node.point)||typeof node.label!=='string'||!node.label.trim()||(node.name!==undefined&&typeof node.name!=='string'))throw Error('Invalid node '+id+'.');
  if(node.layer!==undefined&&(typeof node.layer!=='string'||!node.layer.trim()))throw Error('Invalid map layer on '+id+'.');
  if(node.alpha!==undefined&&(typeof node.alpha!=='boolean'||(node.alpha&&node.kind!=='wild')))throw Error('Invalid Alpha encounter on '+id+'.');
  if(node.kind==='portal'&&node.target!==undefined&&(!Object.hasOwn(value.locations,node.target)||node.target===id))throw Error('Invalid portal destination on '+id+'.');
  if(node.facilities!==undefined&&(!isSettlement(node)||!Array.isArray(node.facilities)||node.facilities.some(facility=>!['heal','box','shop'].includes(facility))))throw Error('Invalid town facilities on '+id+'.');
  for(const field of ['gymTeam','rivalTeam']){
   if(node[field]!==undefined&&(!isSettlement(node)||!trainerLineup({team:node[field]})?.length))throw Error('Invalid '+field+' on '+id+'.');
  }
  if((node.rivalColor!==undefined&&(!isSettlement(node)||!rivalColors.has(node.rivalColor)))||
   (node.kind==='rival'&&!rivalColors.has(node.poolColor)))throw Error('Choose a compiled rival color on '+id+'.');
  if(node.stopMovement!==undefined&&typeof node.stopMovement!=='boolean')throw Error('Invalid Stop Movement flag on '+id+'.');
  if(node.eventText!==undefined&&typeof node.eventText!=='string')throw Error('Invalid special event text on '+id+'.');
  if(node.kind==='special-trainer'&&node.team!==undefined&&!trainerPool(node.kind).includes(node.team))throw Error('Invalid special trainer on '+id+'.');
  if(node.poolColor!==undefined&&!Object.hasOwn(tierColors,node.poolColor))throw Error('Unknown color pool on '+id+'.');
  if(node.kind==='wild'&&node.poolColor===undefined&&(!Array.isArray(node.pool)||!node.pool.length||node.pool.some(name=>!Object.hasOwn(data.pokemon,name))))throw Error('Choose a color pool or enter valid wild Pokémon on '+id+'.');
  if(['gym','trainer'].includes(node.kind)&&!trainerLineup(node)?.length)throw Error('Check the trainer lineup on '+id+'.');
 }
 if(value.locations.camp?.kind!=='camp')throw Error('The map needs a camp tile with ID camp.');
 const keys=new Set();
 for(const road of value.roads){
  if(!Array.isArray(road)||road.length<2||road.length>3||road[0]===road[1]||road.slice(0,2).some(id=>!Object.hasOwn(value.locations,id)))throw Error('A road must connect two existing nodes.');
  if(layerOf(value.locations[road[0]])!==layerOf(value.locations[road[1]]))throw Error('Use portal tiles to connect different layers.');
  const rules=road[2];
  if(road.length===3&&(!rules||typeof rules.oneWay!=='boolean'||!Number.isSafeInteger(rules.badgePoints)||rules.badgePoints<0))throw Error('Invalid road direction or badge requirement.');
  const key=keysOfRoad(road);
  if(keys.has(key))throw Error('Duplicate road '+key+'.');
  keys.add(key);
 }
 for(const [key,bends] of Object.entries(value.bends)){
  if(!keys.has(key)||!Array.isArray(bends)||!bends.every(inMap))throw Error('Invalid bends for '+key+'.');
 }
}

function applyMap(layout){
 validateMap(layout);
 imageSizedLayers=new Set(layout.imageSizedLayers??[]);
 layerTrainerPools=layout.trainerPools??{};
 for(const [target,source] of [[locations,layout.locations],[routeBends,layout.bends],[layerMaps,layout.layerMaps??{}]]){
  for(const key of Object.keys(target))delete target[key];
  Object.assign(target,source);
 }
 roads.length=0;
 for(const road of layout.roads)roads.push(road);
 groupSettlements();
}
const nodeColors={camp:'#edcc86',wild:'#eca4b8',event:'#a9ce8d',special:'#ebbbff','special-event':'#a9ce8d',trainer:'#ffc578','rocket-grunt':'#de8181','special-trainer':'#ffc578',town:'#a5d6d3',gym:'#9cbaf0',goal:'#edcc86',rival:'#ffc578'};
const mapMarkers={camp:'⌂',town:'✚',goal:'⚑',wild:'W',trainer:'T','rocket-grunt':'G','special-trainer':'★',event:'E',special:'✦','special-event':'!',gym:'◆',portal:'↕',rival:'R'};
let fullMap=false;
function previewMovement(board,destination,routes,segments){
 for(const part of board.querySelectorAll('.move-preview'))part.classList.remove('move-preview');
 const steps=routes.get(destination);
 if(!steps)return;
 for(const {road} of steps)for(const part of segments.get(road)??[])part.classList.add('move-preview');
 board.querySelector('.map-node[data-move-to="'+destination+'"]')?.classList.add('move-preview');
}
function renderMap(){
 const layer=layerOf(here());
 get('layer-status').textContent=layer;

 const board=get('board');
 const [width,height]=mapSize;
 const x=value=>value/width*100+'%';
 const y=value=>value/height*100+'%';
 get('map-viewport').classList.toggle('overview',fullMap);
 board.classList.toggle('full',fullMap);
 const toggle=get('map-toggle');
 toggle.textContent=fullMap?'Scrollable map':'Fit full map';
 toggle.setAttribute('aria-pressed',String(fullMap));
 const art=board.firstElementChild??document.createElement('img');
 art.className='map-art';
 art.alt='';
 art.draggable=false;
 const file=Object.hasOwn(layerMaps,layer)?layerMaps[layer]:layer==='Overworld'?'map.jpg':'';
 const source=file?'assets/maps/'+encodeURIComponent(file):'';
 if(art.dataset.source!==source){
  art.dataset.source=source;
  art.hidden=!source;
  art.onload=()=>{
   renderMap();
   revealTrainer(true);
  };
  art.onerror=()=>{
   art.onerror=null;
   if(layer==='Overworld')art.src=campaignMapFallback;
   else{
    art.hidden=true;
    board.classList.add('dungeon-layer');
   }
  };
  if(source)art.src=source;
  else art.removeAttribute('src');
 }
 const [displayWidth,displayHeight]=mapDisplaySize(layer,art);
 board.style.setProperty('--map-native-width',displayWidth+'px');
 board.style.setProperty('--map-aspect',displayWidth/displayHeight);
 board.classList.toggle('dungeon-layer',art.hidden);
 board.replaceChildren(art);
 const currentExits=exits(state.location);
 const routes=movementRoutes(),routeShortcuts=movementShortcuts(routes);
 const segments=new Map();
 const preview=destination=>previewMovement(board,destination,routes,segments);
 for(const connection of roads){
  const [from,to]=connection;
  const start=settlementPoint(from),end=settlementPoint(to);
  if(start===end)continue;
  if(layerOf(locations[from])!==layer||layerOf(locations[to])!==layer)continue;
  const {oneWay,badgePoints:minimum=0}=roadRules(connection);
  const parts=[];
  segments.set(connection,parts);
  const route=[locations[start].point,...(routeBends[[from,to].sort().join(':')]||[]),locations[end].point];
  for(let i=1;i<route.length;i++){
   const [startX,startY]=route[i-1],[endX,endY]=route[i];
   const dx=(endX-startX)*displayWidth/width,dy=(endY-startY)*displayHeight/height;
   const road=document.createElement('span');
   road.className='map-link'+(badgePoints()<minimum?' locked':'')+(oneWay?' one-way':'');
   road.style.left=x(startX);
   road.style.top=y(startY);
   road.style.width=Math.hypot(dx,dy)/displayWidth*100+'%';
   road.style.transform='translateY(-50%) rotate('+Math.atan2(dy,dx)+'rad)';
   road.setAttribute('aria-hidden','true');
   if(oneWay){
    const count=Math.max(1,Math.floor(Math.hypot(dx,dy)/135));
    for(let marker=1;marker<=count;marker++){
     const arrow=document.createElement('span');
     arrow.className='road-chevron';
     arrow.style.left=marker/(count+1)*100+'%';
     road.append(arrow);
    }
   }
   parts.push(road);
   board.append(road);
  }
 }
 for(const [id,location] of Object.entries(locations)){
  if(layerOf(location)!==layer||settlementPoint(id)!==id)continue;
  const [px,py]=location.point;
  const button=document.createElement('button');
  const current=id===state.location,available=routeShortcuts.has(id);
  const minimum=currentExits.get(id)?.minimum;
  const locked=!available&&minimum!==undefined&&badgePoints()<minimum;
  const revealed=state.revealedWild.get(id);
  const settlement=settlements.get(id);
  const distance=routes.get(id)?.length;
  const destination=portalDestination(id);
  const portalLabel=destination!==null?' · Automatically travels to '+layerOf(locations[destination])+' · '+spaceLabel(locations[destination]):'';
  const interrupted=current&&interruptedHere();
  const tier=location.poolColor&&(location.kind==='wild'||isTrainerSpace(location.kind))?' · '+tierLabel(location.poolColor):'';
  const label=(settlement?.name??spaceLabel(location))+tier+(distance?' · '+distance+' movement':locked?' · Requires '+minimum+' badge '+(minimum===1?'point':'points'):'')+(interrupted?' · Mandatory stop ended your movement':stopsMovement(id)?' · Stops movement':'')+(revealed?' · '+revealed.name:'')+portalLabel;
  button.className='map-node'+(trainers.some(trainer=>trainer?.location===id&&trainer.phase==='fight')?' battling':'')+(location.kind==='event'?' event-node':'')+(current?' current':available?' available':'');
  button.dataset.nodeKind=location.kind;
  button.style.left=x(px);
  button.style.top=y(py);
  button.style.setProperty('--node-color',tierColors[location.poolColor]??nodeColors[location.kind]);
  button.disabled=!available;
  button.dataset.guideTip=label;
  button.setAttribute('aria-label',label);
  if(current)button.setAttribute('aria-current','location');
  const statusMarker=state.cleared.has(id)?'✓':locked?'×':'';
  const marker=location.alpha?'α':statusMarker||mapMarkers[location.kind]||'';
  button.textContent=marker;
  button.dataset.guideSymbol=marker;
  if(location.alpha&&statusMarker){
   const status=document.createElement('span');
   status.className='map-node-status';
   status.setAttribute('aria-hidden','true');
   status.textContent=statusMarker;
   button.append(status);
  }
  if(interrupted){
   const alert=document.createElement('span');
   alert.className='map-interruption';
   alert.setAttribute('aria-hidden','true');
   alert.textContent='!';
   button.append(alert);
  }
  if(stopsMovement(id))button.classList.add('stop-movement');
  if(revealed){
   const form=memberForm(revealed);
   const portrait=form?chipPortrait(form):'';
   button.innerHTML+='<span class="wild-reveal" aria-hidden="true">'+portrait+'<span class="wild-name">'+escapeChip(revealed.name)+'</span></span>';
  }
  const mapName=settlement?(settlement.point===id?settlement.name:null):location.name;
  if(mapName)button.innerHTML+='<span class="map-name">'+escapeChip(mapName)+'</span>';
  const tokens=trainers.map((trainer,index)=>trainer?.location===id
   ?'<span class="token" style="--trainer:'+trainerColors[index]+'" aria-label="Trainer '+(index+1)+'">'+(index+1)+'</span>'
   :'').join('');
  if(tokens)button.innerHTML+='<span class="tokens">'+tokens+'</span>';
  if(available){
   button.dataset.moveTo=id;
   labelShortcut(button,routeShortcuts.get(id));
   button.onpointerenter=()=>preview(id);
   button.onpointerleave=()=>preview(document.activeElement?.dataset.moveTo);
   button.onfocus=()=>preview(id);
   button.onblur=()=>preview(board.querySelector('.map-node[data-move-to]:hover')?.dataset.moveTo);
   button.onclick=()=>{travel(id);focusGameAction()};
  }
  board.append(button);
 }
 get('map-hint').textContent=state.phase==='fight'?'Finish the encounter to travel.':
  mustChallengeTrainer()?'Challenge this trainer before continuing.':
  interruptedHere()?'A mandatory stop ended your movement.':
  state.phase==='choose'?'Choose a starter in Pallet Town.':
  (canRoll()||state.phase==='moving')&&strandedPortalDestination()!==null?'Use Return through portal to leave this tile.':
  state.phase==='moving'?'Hover or focus a reachable tile to preview the route. Click to travel there. '+state.movement.remaining+' movement remaining.':
  state.phase==='won'?'You reached the Mt. Moon entrance.':
  state.phase==='lost'?'Choose another trainer or retry the journey.':
  'Roll a d6 to travel. Badge points: '+badgePoints()+'.';
}
const mapViewport=get('map-viewport');
let lastMapPosition;
mapViewport.addEventListener('wheel',event=>{
 if(!state||!event.deltaY||mapDrag)return;
 event.preventDefault();
 const board=get('board'), bounds=board.getBoundingClientRect();
 if(!bounds.width||!bounds.height)return;
 const nativeWidth=parseFloat(board.style.getPropertyValue('--map-native-width'))||mapSize[0];
 const fitWidth=Math.min(mapViewport.clientWidth,mapViewport.clientHeight*bounds.width/bounds.height);
 const next=Math.min(Math.max(nativeWidth*4,fitWidth),bounds.width*(event.deltaY<0?1.14:1/1.14));
 if(next<=fitWidth){
  if(!fullMap){fullMap=true;renderMap()}
  return;
 }
 const x=(event.clientX-bounds.left)/bounds.width;
 const y=(event.clientY-bounds.top)/bounds.height;
 board.style.setProperty('--map-zoom',next/nativeWidth);
 if(fullMap){fullMap=false;renderMap()}
 const updated=board.getBoundingClientRect();
 mapViewport.scrollLeft+=updated.left+x*updated.width-event.clientX;
 mapViewport.scrollTop+=updated.top+y*updated.height-event.clientY;
},{passive:false});
function revealTrainer(force=false){
 if(fullMap||get('overworld-view').hidden)return;
 const [px,py]=here().point;
 const board=get('board');
 const x=px/mapSize[0]*board.clientWidth;
 const y=py/mapSize[1]*board.clientHeight;
 const {clientWidth,clientHeight,scrollLeft,scrollTop}=mapViewport;
 if(!clientWidth||!clientHeight)return;
 if(force||x<scrollLeft+90||x>scrollLeft+clientWidth-130)
  mapViewport.scrollLeft=x-clientWidth/2;
 if(force||y<scrollTop+90||y>scrollTop+clientHeight-90)
  mapViewport.scrollTop=y-clientHeight/2;
 lastMapPosition=state.location;
}
get('map-toggle').onclick=()=>{
 fullMap=!fullMap;
 renderMap();
 revealTrainer(true);
};
get('map-center').onclick=()=>{
 if(fullMap){
  fullMap=false;
  renderMap();
 }
 revealTrainer(true);
};
let mapDrag=null;
mapViewport.onpointerdown=event=>{
 if(fullMap||event.pointerType!=='mouse'||event.button!==0||event.target.closest('button')||!get('board').contains(event.target))return;
 mapDrag={id:event.pointerId,x:event.clientX,y:event.clientY,left:mapViewport.scrollLeft,top:mapViewport.scrollTop};
 mapViewport.setPointerCapture(event.pointerId);
 mapViewport.classList.add('dragging');
};
mapViewport.onpointermove=event=>{
 if(mapDrag?.id!==event.pointerId)return;
 mapViewport.scrollLeft=mapDrag.left+mapDrag.x-event.clientX;
 mapViewport.scrollTop=mapDrag.top+mapDrag.y-event.clientY;
};
mapViewport.onlostpointercapture=()=>{
 mapDrag=null;
 mapViewport.classList.remove('dragging');
};
