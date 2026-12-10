const lanRevisions=new Map();
const lastRoomKey='pokemon-masters-lan:last-room';
let lanRoom,lanToken,sentSnapshot,syncing=null;
let syncTimer,roomDisconnected=false;
let roomAfk=new Set(),pendingChallenge=null,challengeTargets='',presenceBusy=false;

async function roomPost(path,payload){
 const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(payload),signal:AbortSignal.timeout(6000)});
 if(response.ok)return response.json();
 const result=await response.json().catch(()=>null);
 if(response.status===404&&result?.error==='Unknown endpoint.'&&['/create-room','/load-room'].includes(path)){
  throw Error('This game server does not support creating or loading rooms. Deploy the current playtest_server.py and restart the game server.');
 }
 throw Object.assign(Error(result?.error||'Room request failed.'),{status:response.status});
}
function restoreTrainer(snapshot){
 const trainer={...newTrainer(),...snapshot};
 trainer.location=settlementPoint(trainer.location);
 trainer.lastCenter=settlementPoint(trainer.lastCenter);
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
 if(trainer.phase==='choose'&&trainer.team.length)trainer.phase='ready';
 const result=trainer.battleResult;
 const lastBoxIndex=trainer.box.length-1;
 const lastBoxMember=trainer.box[lastBoxIndex];
 if(trainer.phase==='battle-result'&&result?.view==='wild'&&result.caughtBoxIndex===undefined&&
  trainer.team.length===partyLimit&&lastBoxMember&&trainer.wild?.name===lastBoxMember.name&&
  trainer.lastRound?.catchRoll&&trainer.lastRound.outcome==='Caught '+lastBoxMember.name+'.'&&
  /^(Catch roll|Great Ball) · /.test(result.message)&&
  result.message.endsWith(' · '+lastBoxMember.name+' was sent to the Pokémon Box.')){
  trainer.battleResult={...result,caughtBoxIndex:lastBoxIndex};
 }
 if(trainer.phase==='fight'&&locations[trainer.location]?.kind==='wild'){
  trainer.wild=trainer.enemy[0];
  trainer.revealedWild.set(trainer.location,trainer.wild);
 }else if(trainer.wild&&trainer.revealedWild.has(trainer.location)){
  trainer.wild=trainer.revealedWild.get(trainer.location);
 }
 const members=new Set([...trainer.team,...trainer.box,...trainer.enemy,...trainer.revealedWild.values(),trainer.wild]);
 members.delete(null);
 members.delete(undefined);
 members.forEach(normalizeCombatEffects);
 return trainer;
}
function updateRoom(result){
 const changedStops=mandatoryStops!==(result.mandatoryStops===true);
 mandatoryStops=result.mandatoryStops===true;
 if(!mandatoryStops){
  delete state.trainerStop;
  delete state.interruptedAt;
 }
 let changed=false;
 const connected=new Set(result.players.map(player=>player.slot));
 for(const slot of lanRevisions.keys()){
  if(connected.has(slot))continue;
  delete trainers[slot];
  lanRevisions.delete(slot);
  changed=true;
 }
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
 const previousAfk=roomAfk;
 roomAfk=new Set(result.players.filter(player=>player.afk).map(player=>player.slot));
 if(changed||previousAfk.size!==roomAfk.size||[...roomAfk].some(slot=>!previousAfk.has(slot)))renderTrainers();
 if(changedStops)render();
 else if(changed)renderMap();
 updateRoomOptions();
 updatePresence(result);
 const roomStatus=result.players.length===1?'Solo · 1 connected':result.players.length+'/'+result.seats+' connected';
 get('lan-status').textContent='Room '+lanRoom+' · Trainer '+(currentTrainer+1)+' · '+roomStatus;
}
function updatePresence(result){
 const connected=new Set(result.players.map(player=>player.slot));
 const challenge=result.challenge;
 pendingChallenge=challenge&&connected.has(challenge.sender)&&connected.has(challenge.recipient)?challenge:null;
 const afk=roomAfk.has(currentTrainer),toggle=get('toggle-afk');
 toggle.hidden=connected.size<2;
 toggle.textContent=afk?'Back from AFK':'Mark AFK';
 toggle.setAttribute('aria-pressed',String(afk));
 get('room-challenge-controls').hidden=connected.size<2;
 const available=result.players.filter(player=>player.slot!==currentTrainer&&!player.afk);
 const target=get('challenge-target'),signature=available.map(player=>player.slot).join(',');
 if(signature!==challengeTargets){
  const selected=target.value;
  target.replaceChildren(...available.map(player=>new Option('Trainer '+(player.slot+1),player.slot)));
  if(available.some(player=>String(player.slot)===selected))target.value=selected;
  challengeTargets=signature;
 }
 target.disabled=get('send-challenge').disabled=afk||!available.length||Boolean(pendingChallenge);
 const incoming=pendingChallenge?.recipient===currentTrainer;
 get('incoming-challenge').hidden=!incoming;
 if(incoming){
  get('incoming-challenge-title').textContent='Challenge from Trainer '+(pendingChallenge.sender+1);
  get('incoming-challenge-time').textContent=pendingChallenge.seconds+' seconds left';
 }
 const notice=get('room-challenge-notice');
 const message=pendingChallenge&&!incoming?'Waiting for Trainer '+(pendingChallenge.recipient+1)+' to respond.':result.notice??'';
 if(notice.textContent!==message)notice.textContent=message;
}
function updateRoomOptions(){
 const field=get('room-mandatory-stops');
 if(!field)return;
 get('room-testing-options').hidden=!lanRoom||roomDisconnected;
 field.checked=mandatoryStops;
 field.disabled=roomDisconnected||currentTrainer!==0||presenceBusy;
 field.onchange=async()=>{
  get('room-options-status').textContent='';
  const pending=sendRoomAction('/room-options',{mandatoryStops:field.checked},'room-options-status');
  field.disabled=true;
  await pending;
  updateRoomOptions();
 };
}
document.addEventListener('gameoptionschange',updateRoomOptions);
async function sendRoomAction(path,data,statusId='room-challenge-notice'){
 if(presenceBusy||roomDisconnected)return;
 presenceBusy=true;
 try{
  updateRoom(await roomPost(path,{room:lanRoom,token:lanToken,...data}));
 }catch(error){get(statusId).textContent=error.message}
 finally{
  presenceBusy=false;
  updateRoomOptions();
 }
}
function trainerSnapshot(){
 return {...state,log:state.log.slice(0,100),cleared:[...state.cleared],revealedWild:[...state.revealedWild]};
}
function continueOffline(){
 clearInterval(syncTimer);
 roomDisconnected=true;
 updateRoomOptions();
 trainers=trainers.map((trainer,slot)=>slot===currentTrainer?trainer:undefined);
 lanRevisions.clear();
 roomAfk.clear();
 updatePresence({players:[{slot:currentTrainer}]});
 get('save-room-controls').hidden=false;
 get('lan-status').textContent='Room disconnected. Playing locally. Download a room save to keep your progress.';
 renderTrainers();
 renderMap();
}
function syncRoom(){
 if(syncing||presenceBusy||roomDisconnected)return;
 syncing=syncTrainer().finally(()=>{syncing=null});
}
async function syncTrainer(){
 try{
  const snapshot=trainerSnapshot();
  const serialized=JSON.stringify(snapshot);
  const payload={room:lanRoom,token:lanToken};
  if(serialized!==sentSnapshot)payload.state=snapshot;
  const result=await roomPost('/sync',payload);
  sentSnapshot=serialized;
  updateRoom(result);
 }catch(error){
  if(error.status===404||error.status===403)continueOffline();
  else get('lan-status').textContent='Sync paused · '+error.message;
 }
}
async function backToRoomMenu(){
 const button=get('room-menu'),status=get('lan-status');
 button.disabled=true;
 clearInterval(syncTimer);
 try{
  await syncing;
  if(roomDisconnected){
   if(!window.confirm('Return to the room menu? Download a room save first if you want to keep offline progress.'))return;
  }else{
   await roomPost('/sync',{room:lanRoom,token:lanToken,state:trainerSnapshot()});
  }
  const url=new URL(location.href);
  url.searchParams.set('rooms','1');
  location.replace(url);
 }catch(error){
  status.textContent='Could not return to the room menu. '+error.message;
  if(!roomDisconnected)syncTimer=setInterval(syncRoom,750);
 }finally{button.disabled=false}
}
async function downloadRoomSave(){
 const button=get('save-room'),status=get('room-save-status');
 button.disabled=true;
 status.textContent='Saving room…';
 try{
  const snapshot=trainerSnapshot();
  const save=roomDisconnected?{version:1,seats:1,players:[snapshot]}:
   await roomPost('/save-room',{room:lanRoom,token:lanToken,state:snapshot});
  const blob=new Blob([JSON.stringify(save)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download='pokemon-masters-room-'+lanRoom+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  status.textContent=roomDisconnected?'Local save downloaded. Load it to resume in a new room.':
   'Room save downloaded. Share the room code to invite players.';
 }catch(error){status.textContent=error.message}
 finally{button.disabled=false}
}
async function startGame(){
 const status=get('lan-status');
 const join=get('join-room');
 const shared=get('join-shared-room');
 const create=get('create-room');
 const solo=get('play-solo');
 const load=get('load-room'),fileInput=get('room-save-file');
 const code=get('room-code');
 if([typeof uiSymbol,typeof effectBadge,typeof typeBadges,typeof normalizeCombatEffects,typeof renderEncounter,typeof renderDex,typeof tierLabel]
  .some(helper=>helper!=='function')){
  status.textContent='The game files are out of sync. Hard-refresh the page. If this keeps happening, upload the latest game files together.';
  return;
 }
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
 join.disabled=shared.disabled=create.disabled=load.disabled=solo.disabled=false;
 status.textContent='Join the shared room or choose another session.';
 async function enterRoom(path,payload){
  if(join.disabled||create.disabled)return;
  join.disabled=shared.disabled=create.disabled=load.disabled=solo.disabled=true;
  if(path==='/sync')status.textContent='Reconnecting to room '+payload.room+'...';
  try{
   const result=await roomPost(path,payload);
   lanRoom=result.room;
   lanToken=result.token;
   try{
    sessionStorage.setItem('pokemon-masters-lan:'+lanRoom,lanToken);
    sessionStorage.setItem(lastRoomKey,lanRoom);
   }catch{}
   trainers=new Array(result.seats);
   const own=result.players.find(player=>player.slot===result.slot);
   trainers[result.slot]=own.state?restoreTrainer(own.state):newTrainer();
   get('lan-form').hidden=true;
   get('create-room-form').hidden=true;
   shared.hidden=true;
   solo.hidden=true;
   get('room-capacity-help').hidden=true;
   get('load-room-controls').hidden=true;
   get('save-room-controls').hidden=result.slot!==0;
   get('room-menu').hidden=false;
   get('lan-game').hidden=false;
   selectTrainer(result.slot);
   updateRoom(result);
   syncTimer=setInterval(syncRoom,750);
   void syncRoom();
   const url=new URL(location.href);
   if(url.searchParams.has('rooms')){
    url.searchParams.delete('rooms');
    history.replaceState(null,'',url);
   }
  }catch(error){
   get('lan-game').hidden=true;
   get('save-room-controls').hidden=true;
   get('room-menu').hidden=true;
   get('lan-form').hidden=false;
   get('create-room-form').hidden=false;
   get('room-capacity-help').hidden=false;
   get('load-room-controls').hidden=false;
   shared.hidden=false;
   solo.hidden=false;
   if(lanRoom)code.value=lanRoom;
   if(path==='/sync'&&[403,404].includes(error.status)){
    try{
     sessionStorage.removeItem(lastRoomKey);
     sessionStorage.removeItem('pokemon-masters-lan:'+payload.room);
    }catch{}
   }
   status.textContent=error.message;
   join.disabled=shared.disabled=create.disabled=load.disabled=solo.disabled=false;
  }
 }
 shared.onclick=()=>void enterRoom('/join',{});
 get('lan-form').onsubmit=event=>{
  event.preventDefault();
  const room=code.value.trim().toUpperCase();
  let token;
  try{token=sessionStorage.getItem('pokemon-masters-lan:'+room)}catch{}
  void enterRoom('/join',{room,token});
 };
 get('create-room-form').onsubmit=event=>{
  event.preventDefault();
  void enterRoom('/create-room',{seats:Number(get('room-size').value)});
 };
 solo.onclick=()=>void enterRoom('/create-room',{seats:1});
 load.onclick=()=>fileInput.click();
 fileInput.onchange=async()=>{
  const file=fileInput.files[0];
  fileInput.value='';
  if(!file)return;
  try{
   if(file.size>4*1024*1024+64*1024)throw Error('The room save is too large.');
   const save=JSON.parse(await file.text());
   if(Array.isArray(save?.players)&&save.players.some(player=>player&&!Object.hasOwn(locations,player.location))){
    throw Error('This room save references a location missing from the current map.');
   }
   await enterRoom('/load-room',{save});
  }catch(error){status.textContent=error.message}
 };
 get('save-room').onclick=downloadRoomSave;
 get('room-menu').onclick=backToRoomMenu;
 get('toggle-afk').onclick=()=>sendRoomAction('/presence',{afk:!roomAfk.has(currentTrainer)});
 get('send-challenge').onclick=()=>sendRoomAction('/challenge',{action:'send',target:Number(get('challenge-target').value)});
 for(const action of ['accept','decline'])get(action+'-challenge').onclick=()=>{
  if(pendingChallenge?.recipient===currentTrainer)void sendRoomAction('/challenge',{action,challenge:pendingChallenge.id});
 };
 let room,token;
 try{
  room=sessionStorage.getItem(lastRoomKey);
  if(room)token=sessionStorage.getItem('pokemon-masters-lan:'+room);
 }catch{}
 if(room&&token){
  code.value=room;
  if(!new URLSearchParams(location.search).has('rooms'))await enterRoom('/sync',{room,token});
 }
}
startGame();
