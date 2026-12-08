const lanRevisions=new Map();
let lanRoom,lanToken,sentSnapshot,syncing=false;

async function roomPost(path,payload){
 const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(payload),signal:AbortSignal.timeout(6000)});
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'Room request failed.');
 return result;
}
function restoreTrainer(snapshot){
 const trainer={...newTrainer(),...snapshot};
 trainer.location=settlementPoint(trainer.location);
 trainer.lastCenter=settlementPoint(trainer.lastCenter);
 if(trainer.team.length)assignRival(trainer);
 if(trainer.movement?.previous)trainer.movement.previous=settlementPoint(trainer.movement.previous);
 trainer.cleared=new Set(snapshot.cleared);
 trainer.revealedWild=new Map(snapshot.revealedWild);
 if(trainer.team.length>partyLimit){
  if(trainer.active>=partyLimit){
   [trainer.team[partyLimit-1],trainer.team[trainer.active]]=[trainer.team[trainer.active],trainer.team[partyLimit-1]];
   trainer.active=partyLimit-1;
  }
  trainer.box.push(...trainer.team.splice(partyLimit));
 }
 if(trainer.phase==='fight'&&locations[trainer.location]?.kind==='wild'){
  trainer.wild=trainer.enemy[0];
  trainer.revealedWild.set(trainer.location,trainer.wild);
 }else if(trainer.wild&&trainer.revealedWild.has(trainer.location)){
  trainer.wild=trainer.revealedWild.get(trainer.location);
 }
 return trainer;
}
function updateRoom(result){
 let changed=false;
 for(const player of result.players){
  if(player.slot===currentTrainer||lanRevisions.get(player.slot)===player.revision)continue;
  const snapshot=player.state;
  const location=snapshot?.location;
  trainers[player.slot]={...newTrainer(),
   location:typeof location==='string'&&Object.hasOwn(locations,location)?settlementPoint(location):'camp',
   phase:['choose','ready','moving','fight','battle-result','won','done'].includes(snapshot?.phase)?snapshot.phase:'choose',
   movement:{remaining:Number.isInteger(snapshot?.movement?.remaining)?snapshot.movement.remaining:0}};
  lanRevisions.set(player.slot,player.revision);
  changed=true;
 }
 if(changed){renderTrainers();renderMap()}
 get('lan-status').textContent='Trainer '+(currentTrainer+1)+' · '+result.players.length+'/'+result.seats+' joined';
}
async function syncRoom(){
 if(syncing)return;
 syncing=true;
 try{
  const snapshot={...state,log:state.log.slice(0,100),cleared:[...state.cleared],revealedWild:[...state.revealedWild]};
  const serialized=JSON.stringify(snapshot);
  const payload={room:lanRoom,token:lanToken};
  if(serialized!==sentSnapshot)payload.state=snapshot;
  const result=await roomPost('/sync',payload);
  sentSnapshot=serialized;
  updateRoom(result);
 }catch(error){
  get('lan-status').textContent='Sync paused · '+error.message;
 }finally{syncing=false}
}
async function startGame(){
 const status=get('lan-status');
 const join=get('join-room');
 const code=get('room-code');
 try{
  const files=['/assets/chips/chips.json','/assets/trainers/trainers.json','/map-layout.json','/assets/moves/moves.json'];
  const [chips,trainers,layout,moves]=await Promise.all(files.map(async file=>{
   const response=await fetch(file,{cache:'no-store'});
   if(!response.ok)throw Error('Could not load '+file+'.');
   return response.json();
  }));
  moveReference=moves;
  loadCompiledCatalog(chips,trainers);
  applyMap(layout);
 }catch(error){status.textContent=error.message;return}
 join.disabled=false;
 get('lan-form').onsubmit=async event=>{
  event.preventDefault();
  join.disabled=true;
  const room=code.value.trim().toUpperCase();
  const storageKey='pokemon-masters-lan:'+room;
  let previousToken;
  try{previousToken=sessionStorage.getItem(storageKey)}catch{}
  try{
   const result=await roomPost('/join',{room,token:previousToken});
   lanRoom=room;
   lanToken=result.token;
   try{sessionStorage.setItem(storageKey,lanToken)}catch{}
   trainers=new Array(result.seats);
   const own=result.players.find(player=>player.slot===result.slot);
   trainers[result.slot]=own.state?restoreTrainer(own.state):newTrainer();
   get('lan-form').hidden=true;
   get('lan-game').hidden=false;
   selectTrainer(result.slot);
   updateRoom(result);
   void syncRoom();
   setInterval(syncRoom,750);
  }catch(error){status.textContent=error.message;join.disabled=false}
 };
}
startGame();
