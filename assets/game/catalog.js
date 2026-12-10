const data =
{"pokemon":{},"moves":{},"mods":{"Bug":{"Bug":null,"Dark":2.0,"Dragon":null,"Electric":null,"Fairy":-2.0,"Fighting":-2.0,"Fire":-2.0,"Flying":-2.0,"Ghost":-2.0,"Grass":2.0,"Ground":null,"Ice":null,"Normal":null,"Poison":-2.0,"Psychic":2.0,"Rock":null,"Steel":-2.0,"Water":null},"Dark":{"Bug":null,"Dark":-2.0,"Dragon":null,"Electric":null,"Fairy":-2.0,"Fighting":-2.0,"Fire":null,"Flying":null,"Ghost":2.0,"Grass":null,"Ground":null,"Ice":null,"Normal":null,"Poison":null,"Psychic":2.0,"Rock":null,"Steel":null,"Water":null},"Dragon":{"Bug":null,"Dark":null,"Dragon":2.0,"Electric":null,"Fairy":-4.0,"Fighting":null,"Fire":null,"Flying":null,"Ghost":null,"Grass":null,"Ground":null,"Ice":null,"Normal":null,"Poison":null,"Psychic":null,"Rock":null,"Steel":-2.0,"Water":null},"Electric":{"Bug":null,"Dark":null,"Dragon":-2.0,"Electric":-2.0,"Fairy":null,"Fighting":null,"Fire":null,"Flying":2.0,"Ghost":null,"Grass":-2.0,"Ground":-4.0,"Ice":null,"Normal":null,"Poison":null,"Psychic":null,"Rock":null,"Steel":2.0,"Water":2.0},"Fairy":{"Bug":null,"Dark":2.0,"Dragon":2.0,"Electric":null,"Fairy":null,"Fighting":2.0,"Fire":-2.0,"Flying":null,"Ghost":null,"Grass":null,"Ground":null,"Ice":null,"Normal":null,"Poison":-2.0,"Psychic":null,"Rock":null,"Steel":-2.0,"Water":null},"Fighting":{"Bug":-2.0,"Dark":2.0,"Dragon":null,"Electric":null,"Fairy":-2.0,"Fighting":null,"Fire":null,"Flying":-2.0,"Ghost":-4.0,"Grass":null,"Ground":null,"Ice":2.0,"Normal":2.0,"Poison":-2.0,"Psychic":-2.0,"Rock":2.0,"Steel":2.0,"Water":null},"Fire":{"Bug":2.0,"Dark":null,"Dragon":-2.0,"Electric":null,"Fairy":null,"Fighting":null,"Fire":-2.0,"Flying":null,"Ghost":null,"Grass":2.0,"Ground":null,"Ice":2.0,"Normal":null,"Poison":null,"Psychic":null,"Rock":-2.0,"Steel":2.0,"Water":-2.0},"Flying":{"Bug":2.0,"Dark":null,"Dragon":null,"Electric":-2.0,"Fairy":null,"Fighting":2.0,"Fire":null,"Flying":null,"Ghost":null,"Grass":2.0,"Ground":null,"Ice":null,"Normal":null,"Poison":null,"Psychic":null,"Rock":-2.0,"Steel":-2.0,"Water":null},"Ghost":{"Bug":null,"Dark":-2.0,"Dragon":null,"Electric":null,"Fairy":null,"Fighting":null,"Fire":null,"Flying":null,"Ghost":2.0,"Grass":null,"Ground":null,"Ice":null,"Normal":-4.0,"Poison":null,"Psychic":2.0,"Rock":null,"Steel":null,"Water":null},"Grass":{"Bug":-2.0,"Dark":null,"Dragon":-2.0,"Electric":null,"Fairy":null,"Fighting":null,"Fire":-2.0,"Flying":-2.0,"Ghost":null,"Grass":-2.0,"Ground":2.0,"Ice":null,"Normal":null,"Poison":-2.0,"Psychic":null,"Rock":2.0,"Steel":-2.0,"Water":2.0},"Ground":{"Bug":-2.0,"Dark":null,"Dragon":null,"Electric":2.0,"Fairy":null,"Fighting":null,"Fire":2.0,"Flying":-4.0,"Ghost":null,"Grass":-2.0,"Ground":null,"Ice":null,"Normal":null,"Poison":2.0,"Psychic":null,"Rock":2.0,"Steel":2.0,"Water":null},"Ice":{"Bug":null,"Dark":null,"Dragon":2.0,"Electric":null,"Fairy":null,"Fighting":null,"Fire":-2.0,"Flying":2.0,"Ghost":null,"Grass":2.0,"Ground":2.0,"Ice":-2.0,"Normal":null,"Poison":null,"Psychic":null,"Rock":null,"Steel":-2.0,"Water":-2.0},"Normal":{"Bug":null,"Dark":null,"Dragon":null,"Electric":null,"Fairy":null,"Fighting":null,"Fire":null,"Flying":null,"Ghost":-4.0,"Grass":null,"Ground":null,"Ice":null,"Normal":null,"Poison":null,"Psychic":null,"Rock":-2.0,"Steel":-2.0,"Water":null},"Poison":{"Bug":null,"Dark":null,"Dragon":null,"Electric":null,"Fairy":2.0,"Fighting":null,"Fire":null,"Flying":null,"Ghost":-2.0,"Grass":2.0,"Ground":-2.0,"Ice":null,"Normal":null,"Poison":-2.0,"Psychic":null,"Rock":-2.0,"Steel":-4.0,"Water":null},"Psychic":{"Bug":null,"Dark":-4.0,"Dragon":null,"Electric":null,"Fairy":null,"Fighting":2.0,"Fire":null,"Flying":null,"Ghost":null,"Grass":null,"Ground":null,"Ice":null,"Normal":null,"Poison":2.0,"Psychic":-2.0,"Rock":null,"Steel":null,"Water":null},"Rock":{"Bug":2.0,"Dark":null,"Dragon":null,"Electric":null,"Fairy":null,"Fighting":-2.0,"Fire":2.0,"Flying":2.0,"Ghost":null,"Grass":null,"Ground":-2.0,"Ice":2.0,"Normal":null,"Poison":null,"Psychic":null,"Rock":null,"Steel":-2.0,"Water":null},"Steel":{"Bug":null,"Dark":null,"Dragon":null,"Electric":-2.0,"Fairy":2.0,"Fighting":null,"Fire":-2.0,"Flying":null,"Ghost":null,"Grass":null,"Ground":null,"Ice":2.0,"Normal":null,"Poison":null,"Psychic":null,"Rock":2.0,"Steel":-2.0,"Water":-2.0},"Water":{"Bug":null,"Dark":null,"Dragon":-2.0,"Electric":null,"Fairy":null,"Fighting":null,"Fire":2.0,"Flying":null,"Ghost":null,"Grass":-2.0,"Ground":2.0,"Ice":null,"Normal":null,"Poison":null,"Psychic":null,"Rock":2.0,"Steel":null,"Water":-2.0}},"events":{"Intense Training":"Increase the level of one of your Pokémon with the lowest level in your team by 1.","Lucky Find":"Draw 1 card from the Found Item deck.","Traveling Nurse":"Any time during your turn, outside of battle, you can discard this card to take a Pokemon Center Action."},"gear":{"Potion":"Heal the active Pokemon by 1 HP.","Great Ball":"Before rolling to catch a Pokémon, play this card to add 2 to your catch roll."}}
;
const rivalColor=node=>node.kind==='rival'?node.poolColor:node.rivalColor;
function rivalOptions(color){
 const colors=new Set(Object.values(locations).map(rivalColor).filter(Boolean));
 const coverage=tiers=>[...colors].filter(color=>tiers.has(color)).length;
 const candidates=[...rivalLineups].filter(([,tiers])=>tiers.has(color));
 return candidates.sort(([,a],[,b])=>coverage(b)-coverage(a)).map(([name])=>name);
}
function resolveRival(encounter){
 if(!encounter.color)return encounter;
 const team=rivalLineups.get(state.rival)?.get(encounter.color);
 return team?{...encounter,team,label:state.rival}:null;
}
const moveKey=name=>name.toLowerCase().replaceAll(' ','');
function move(name,member){
 const key=moveKey(name);
 return (member?.moveData??(member&&memberForm(member)?.moveData))?.[key]??data.moves[key];
}
let moveReference={};
const tokenForms=Object.create(null);
const chipKey=value=>String(value??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const trainerCatalog=new Map();
const rivalLineups=new Map();
const rivalColors=new Set();
const validMove=({power,dice})=>Number.isFinite(power)&&/^\d+D\d+(?:;\s*\d+D\d+)*$/.test(dice);
function trainerLineup(location){
 const team=typeof location.team==='number'?['Generic Trainers / Pink / Bugcatcher','Gym Leaders / Gym Leaders / Falkner'][location.team]:location.team;
 return trainerCatalog.get(team);
}
const trainerLineupKey=card=>[card.sheet,card.category,card.trainer].join(' / ');
function trainerPool(kind,color){
 const sheet=kind==='trainer'?'Generic Trainers':kind==='rocket-grunt'?'Evil Team':'VIP Trainers';
 return [...trainerCatalog].filter(([,lineup])=>{
  const card=lineup[0];
  return card.sheet===sheet&&(!color||card.category===color)&&
   (kind!=='rocket-grunt'||/^Rocket Grunt\b/i.test(card.trainer));
 }).map(([key])=>key);
}
function trainerPoolForSpot(node){
 const pool=trainerPool(node.kind,node.poolColor);
 const layer=layerOf(node);
 const configured=Object.hasOwn(layerTrainerPools,layer)?layerTrainerPools[layer]:[];
 const local=pool.filter(key=>configured.includes(key));
 return local.length?local:pool;
}
const usesTrainerPool=node=>['rocket-grunt','special-trainer'].includes(node.kind)||
 (node.kind==='trainer'&&node.team===0&&Boolean(node.poolColor));
function pooledTrainerEncounter(location){
 const assignments=state.trainerAssignments;
 let team=assignments[state.location];
 if(team===undefined&&location.kind==='trainer'){
  const legacy='Generic Trainers / Pink / Bugcatcher';
  const pool=trainerPoolForSpot(location);
  team=state.cleared.has(state.location)||!pool.length?legacy:pick(pool);
 }else if(team===undefined)team=location.team;
 if(team===undefined){
  const pool=trainerPoolForSpot(location);
  if(pool.length)team=pick(pool);
 }
 const lineup=trainerLineup({team});
 if(!lineup?.length)return null;
 assignments[state.location]=team;
 return {kind:'trainer',team,label:lineup[0].trainer,key:state.location};
}
function loadCompiledCatalog(chips,trainers){
 function registerMove(entry){
  if(validMove(entry))data.moves[moveKey(entry.name)]=[entry.type,entry.power,entry.dice,entry.effects];
 }
 const forms=Object.entries(chips).map(([key,chip])=>({
  key,chip,moves:chip.moves.map(([name,type,power,dice,effects])=>({name,type,power,dice,effects}))
 }));
 for(const {moves} of forms)for(const entry of moves)registerMove(entry);
 for(const card of Object.values(trainers))for(const entry of card.moves){
  if(!data.moves[moveKey(entry.name)])registerMove(entry);
 }
 for(const key of Object.keys(data.pokemon))delete data.pokemon[key];
 const seen=new Set();
 for(const {key,chip,moves} of forms){
  const canonical=chipKey(chip.name);
  const duplicate=seen.has(canonical);
  seen.add(canonical);
  const name=duplicate?chip.name+' ['+key+']':chip.name;
  const id=chipKey(name);
  const [type,secondary='-']=chip.types;
  const catchTarget=/^\d+\+$/.test(chip.catch)?parseInt(chip.catch,10):null;
  const playable=moves.filter(entry=>validMove(entry)||move(entry.name));
  const moveData=Object.fromEntries(playable.filter(validMove).map(entry=>[moveKey(entry.name),[entry.type,entry.power,entry.dice,entry.effects]]));
  const [stage,stars]=chip.stars??[];
  tokenForms[id]={id:chip.number,name:chip.name,variant:duplicate?key:null,types:chip.types,tier:chip.tier,
   pokemonKey:name,
   level:chip.level,catch:chip.catch,stage,stars,mega:chip.tier==='Mega',abilities:chip.abilities,
   moves,moveData,slug:chip.portrait,file:chip.file,evolution:chip.evolution,evolutionLabel:chip.evolution_label,
   heldMove:chip.held_item?.move,heldItem:chip.held_item?.name};
  const evolutionTarget=/^(?:Evolves to|Mega Evolves to)\s+([^/]+?)(?:\s{2,}|\/|$)/i.exec(chip.evolution??'')?.[1];
  if(evolutionTarget)tokenForms[id].next=chipKey(evolutionTarget);
  if(type&&Number.isFinite(chip.level)&&playable.length){
   data.pokemon[name]=[type,secondary,chip.level,catchTarget,playable.map(entry=>entry.name)];
  }
 }
 for(const form of Object.values(tokenForms)){
  if(!Object.hasOwn(tokenForms,form.next))delete form.next;
 }
 const lineups=new Map();
 for(const card of Object.values(trainers)){
  if(!card.moves.some(entry=>validMove(entry)||move(entry.name)))continue;
  const key=trainerLineupKey(card);
  if(!lineups.has(key))lineups.set(key,new Map());
  const slots=lineups.get(key);
  if(!slots.has(card.slot))slots.set(card.slot,card);
 }
 trainerCatalog.clear();
 rivalLineups.clear();
 rivalColors.clear();
 for(const [key,slots] of lineups){
  const lineup=[...slots].sort(([a],[b])=>a-b).map(([,card])=>card);
  trainerCatalog.set(key,lineup);
  const {trainer,category,sheet}=lineup[0];
  if(sheet==='Rivals'){
   if(!rivalLineups.has(trainer))rivalLineups.set(trainer,new Map());
   rivalLineups.get(trainer).set(category,key);
   rivalColors.add(category);
  }
 }
}
