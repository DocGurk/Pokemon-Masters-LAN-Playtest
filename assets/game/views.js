const actionKeys='1234567890qeyuadfghjkzxvn';
function labelShortcut(button,key){
 if(!key)return;
 button.dataset.shortcut=key;
 button.setAttribute('aria-keyshortcuts',key.toUpperCase());
 const hint=document.createElement('kbd');
 hint.className='shortcut-key';
 hint.setAttribute('aria-hidden','true');
 hint.textContent=key.toUpperCase();
 button.append(hint);
}
function renderTrainers(){
 const roster=get('trainers');
 roster.replaceChildren();
 trainers.forEach((trainer,index)=>{
  const button=document.createElement('button');
  button.className='secondary';
  button.style.setProperty('--trainer',trainerColors[index]);
  button.setAttribute('aria-pressed',String(index===currentTrainer));
  const status=trainer.phase==='won'?' · Badge earned':trainer.phase==='lost'?' · Fainted':trainer.phase==='fight'?' · In battle':'';
  button.textContent='Trainer '+(index+1);
  const detail=document.createElement('small');
  detail.textContent=spaceLabel(locations[trainer.location])+status+(trainer.phase==='moving'?' · '+trainer.movement.remaining+' moves left':'')+(roomAfk.has(index)?' · AFK':'');
  button.append(detail);
  button.disabled=index!==currentTrainer;
  roster.append(button);
 });
}
function starterPool(){
 return Object.keys(data.pokemon).filter(name=>{
  const form=tokenForms[chipKey(name)];
  return data.pokemon[name][2]===1&&form?.tier==='Pink'&&form.stage===1&&form.stars===3&&!form.mega;
 });
}
function start(name){
 if(state.phase!=='choose'||!starterPool().includes(name))return;
 state.team.push(creature(name));
 note(name+' joined your team.');
 state.phase='ready';
 render();
}
function event(){
 const name=pick(Object.keys(data.events));
 state.events[state.location]=name;
 if(name==='Intense Training'){
  const member=state.team.reduce((a,b)=>a.level<=b.level?a:b);
  levelUp(member);
 }else if(name==='Lucky Find'){
  state.bag.Potion++;
  note('Found a Potion.');
 }else{
  heal();
  note('Traveling Nurse healed the party.');
 }
 state.cleared.add(state.location);
 state.phase='done';
 render();
}
function encounterView(){
 if(state.phase==='battle-result')return state.battleResult.view;
 if(here().kind==='wild'&&['ready','fight'].includes(state.phase)&&state.wild)return 'wild';
 if(state.phase==='fight')return 'battle';
 return null;
}
function updateGameView(){
 const encounter=encounterView();
 if(['battle','wild'].includes(gameView)&&gameView!==encounter)gameView=encounter??'overworld';
 const scene=get('scene');
 const sceneParent=get(encounter?encounter+'-view':'encounter-slot');
 if(scene.parentElement!==sceneParent)sceneParent.append(scene);
 get('encounter-slot').hidden=Boolean(encounter);
 get('battle-map-alert').hidden=!encounter;
 if(encounter){
  get('battle-map-message').textContent=state.battleResult?.title??(state.phase==='fight'?'Battle in progress · '+state.enemy[0].name:'Wild encounter · '+state.wild.name);
  get('map-return-battle').textContent=state.phase==='battle-result'?'View result':'Open encounter';
 }
 for(const view of ['overworld','battle','wild','log','team']){
  get(view+'-view').hidden=gameView!==view;
  get(view+'-tab').setAttribute('aria-pressed',String(gameView===view));
 }
 get('battle-tab').disabled=encounter!=='battle';
 get('wild-tab').disabled=encounter!=='wild';
}
function showGameView(view){
 gameView=view;
 updateGameView();
 if(gameView===encounterView()){
  get('title').focus({preventScroll:true});
  scrollToGameTabs();
 }else if(gameView==='overworld'){
  if(lastMapPosition!==state.location)revealTrainer();
  scrollToGameTabs();
 }
}
function scrollToGameTabs(actionOffset){
 const view=gameView;
 requestAnimationFrame(()=>{
  if(gameView!==view)return;
  if(typeof actionOffset==='number'&&state.phase==='fight'&&view===encounterView()){
   const offset=get('actions').getBoundingClientRect().top-actionOffset;
   window.scrollBy({top:offset,behavior:'instant'});
  }else get('game-tabs').scrollIntoView({block:'start',behavior:'instant'});
 });
}
function openTrainerPreview(encounter,challenge){
 const lineup=trainerLineup(encounter);
 if(!lineup?.length)return;
 const dialog=get('trainer-lineup-preview');
 const kind=encounter.kind==='gym'?'Gym':encounter.kind==='rival'?'Rival':'Trainer';
 get('trainer-lineup-title').textContent=kind+' · '+lineup[0].trainer;
 get('trainer-lineup-cards').innerHTML=lineup.map((card,slot)=>
  '<figure>'+renderTrainerCard(encounter,trainerCreature(card),slot,lineup.length)+
  '<figcaption>'+escapeChip(card.pokemon)+' · Lv. '+card.level+'</figcaption></figure>').join('');
 get('confirm-trainer-battle').onclick=()=>{
  dialog.close();
  fight(challenge);
  focusGameAction();
  scrollToGameTabs();
 };
 dialog.showModal();
}
function focusGameAction(){
 if(document.querySelector('dialog[open]'))return;
 get(state.phase==='moving'?'map-viewport':'title').focus({preventScroll:true});
}
function render(){
 const {phase,team,bag}=state;
 const location=state.townBattle??here(),kind=location.kind,settlement=settlements.get(state.location);
 const growth=pendingGrowth.splice(0);
 visibleGrowth=new Map();
 for(const event of growth){
  if(!visibleGrowth.has(event.member))visibleGrowth.set(event.member,[]);
  visibleGrowth.get(event.member).push(event);
 }
 get('growth-notices').innerHTML=growth.map(event=>'<span class="'+event.kind+'">'+escapeChip(event.message)+'</span>').join('');
 updateGameView();
 renderMap();
 if(lastMapPosition!==state.location)revealTrainer(lastMapPosition===undefined);
 renderTrainers();
 get('team-title').textContent='Trainer '+(currentTrainer+1)+' · Team';
 get('log-title').textContent='Trainer '+(currentTrainer+1)+' · Roll & event log';
 get('bag').textContent=bag.Potion+' Potion · '+bag['Great Ball']+' Great Ball';
 get('inventory-items').innerHTML=Object.entries(bag).map(([name,count])=>'<div><dt>'+escapeChip(name)+'</dt><dd>'+count+'</dd></div>').join('');
 get('inventory-title').textContent='Trainer '+(currentTrainer+1)+' · Inventory';
 renderParties();
 renderRound();
 get('log').innerHTML=state.log.map(line=>'<li>'+escapeChip(line)+'</li>').join('')||'<li>Your rolls will appear here.</li>';
 const scene=get('scene');
 scene.innerHTML='<div class="eyebrow">'+escapeChip(spaceLabel(location))+'</div><h2 id="title" tabindex="-1">'+escapeChip(location.label)+'</h2><div id="body"></div><div id="actions" class="actions"></div>';
 const body=get('body');
 let actionIndex=0;
 function action(label,fn,{detail='',secondary=false,disabled=false,key}={}){
  const button=document.createElement('button');
  button.textContent=label;
  if(detail){const hint=document.createElement('small');hint.textContent=detail;button.append(hint)}
  if(secondary)button.className='secondary';
  button.disabled=disabled;
  if(!disabled)labelShortcut(button,key??actionKeys[actionIndex++]);
  button.onclick=()=>{
   const view=gameView,wasFighting=state.phase==='fight';
   const bounds=wasFighting?get('actions').getBoundingClientRect():null;
   fn();
   focusGameAction();
   if(gameView===encounterView()){
    const keepMoves=view===gameView&&bounds&&bounds.bottom>0&&bounds.top<window.innerHeight;
    scrollToGameTabs(keepMoves?bounds.top:undefined);
   }else if(gameView==='overworld'&&view!==gameView){
    scrollToGameTabs();
   }
  };
  get('actions').append(button);
 }
 function offerRival(color){
  if(state.rival)return;
  for(const name of rivalOptions(color)){
   action('Choose '+name+' as rival',()=>{
    state.rival=name;
    note(name+' is your rival.');
    render();
   },{detail:[...rivalLineups.get(name).keys()].join(' · ')});
  }
 }
 if(settlement&&canRoll()){
  get('title').textContent=settlement.name;
  body.textContent=[state.result,'Party '+team.length+'/'+partyLimit+' · '+state.box.length+' Pokémon in the Box'].filter(Boolean).join(' ');
  if(settlement.facilities.has('heal'))action('Heal party',()=>{
   heal();
   if(settlement.hasCenter)state.lastCenter=state.location;
   const first=settlement.facilities.has('shop')&&!state.centerVisited;
   if(first){
    state.centerVisited=true;
    bag.Potion++;
   }
   state.result='Party healed at '+settlement.name+'.'+(first?' Received one Potion.':'');
   note(state.result);
   render();
  });
  if(settlement.facilities.has('box'))action('Open Pokémon Box',openBox);
  if(settlement.facilities.has('shop'))action('Shop',()=>openShop(settlement),{detail:state.credits+' credits'});
  const shown=new Set();
  const firstRival=!state.rival&&settlement.encounters.find(encounter=>encounter.color&&!state.cleared.has(encounter.key)&&rivalOptions(encounter.color).length);
  if(firstRival)offerRival(firstRival.color);
  for(const assignment of settlement.encounters){
   const encounter=resolveRival(assignment);
   if(!encounter)continue;
   if(shown.has(encounter.key))continue;
   shown.add(encounter.key);
   const cleared=state.cleared.has(encounter.key);
   action((encounter.kind==='gym'?'Gym':'Rival')+' · '+encounter.label,()=>openTrainerPreview(encounter,encounter),{disabled:cleared,detail:cleared?'Defeated':encounter.color??'Preview lineup'});
  }
 }else if(phase==='moving'){
  get('title').textContent='Movement';
  const {rolled,remaining}=state.movement;
  body.textContent='Rolled '+rolled+' · '+remaining+' movement remaining.';
  if(kind==='portal'){
   const target=locations[location.target];
   action('Use portal',transferPortal,{disabled:!target,detail:target?'To '+layerOf(target)+' · Keep '+remaining+' movement':''});
  }
  action(settlement?'Stop at '+settlement.name:'Stop here',land,{disabled:!canStopMovement(),key:'s'});
 }else if(phase==='choose'){
  body.innerHTML='<p>Pick a partner and set out for Mt. Moon.</p>';
  for(const name of starterPool()){
   action(name,()=>start(name),{detail:data.pokemon[name][0]+' · '+data.pokemon[name][4].join(' / ')});
  }
 }else if(phase==='won'){
  get('title').textContent='Mt. Moon reached';
  body.textContent='You earned the badge at Pewter Gym and reached the Mt. Moon entrance.';
 }else if(phase==='battle-result'){
  get('title').textContent=state.battleResult.title;
  body.textContent=state.battleResult.message;
  action('Continue to overworld',continueBattleResult);
 }else if(phase==='done'){
  if(kind==='event'){
   const name=state.events[state.location];
   body.innerHTML='<div class="card"><h3>'+escapeChip(name)+'</h3><p>'+escapeChip(data.events[name])+'</p></div>';
  }else if(kind==='special-event')body.textContent=location.eventText||'Special event resolved.';
  else body.textContent=state.result||'You have already cleared this stop.';
 }else if(kind==='wild'&&phase==='ready'){
  body.innerHTML=wildMatchup(team[state.active],state.wild)+(state.wild.catchTarget===null?'':'<p>Roll '+state.wild.catchTarget+' or higher to catch this Pokémon, or start a battle.</p>');
  if(state.wild.catchTarget!==null){
   action('Catch · roll d6',()=>catchWild(false));
   action('Use Great Ball',()=>catchWild(true),{detail:'+2 to the catch roll',disabled:bag['Great Ball']===0});
  }
  action('Fight '+state.wild.name,fight);
  action('Pass',()=>leaveWild('You left the wild Pokémon alone.'),{secondary:true});
 }else if(kind==='event'){
  body.innerHTML='<p>Draw a card and resolve its effect.</p>';
  action('Draw event',event);
 }else if(kind==='special-event'){
  body.textContent=location.eventText||'Resolve the special event for this space.';
  action('Mark event resolved',()=>{
   state.cleared.add(state.location);
   state.phase='done';
   note(location.label+' resolved.');
   render();
  });
 }else if(kind==='portal'){
  const target=locations[here().target];
  body.textContent=target?'Destination: '+layerOf(target)+' · '+(target.name||target.label):'This portal has no destination.';
  action('Use portal',transferPortal,{disabled:!target});
 }else if(kind==='rival'&&phase==='ready'){
  const encounter=resolveRival({kind,color:location.poolColor,key:state.location});
  body.textContent=encounter?encounter.label+' is here for a '+encounter.color+' tier battle.':
   state.rival?'Your rival has no lineup for this color.':'Choose your rival for this run.';
  offerRival(location.poolColor);
  if(encounter)action('Preview '+encounter.label,()=>openTrainerPreview(encounter,encounter));
 }else if(['rocket-grunt','special-trainer'].includes(kind)&&phase==='ready'){
  const encounter=pooledTrainerEncounter(location);
  body.textContent=encounter?encounter.label+' is ready to battle.':'No compiled trainers match this color.';
  if(encounter)action('Preview lineup',()=>openTrainerPreview(encounter,encounter));
 }else if(phase==='ready'){
  const lineup=trainerLineup(location);
  body.innerHTML='<div class="trainer-preview">'+renderTrainerCard(location,trainerCreature(lineup[0]),0,lineup.length)+
   '<p>'+lineup.map(card=>escapeChip(card.pokemon)).join(' → ')+'</p></div>';
  action('Preview lineup',()=>openTrainerPreview(location));
 }else if(needsReplacement()){
  body.innerHTML=kind==='wild'?wildMatchup(team[state.active],state.enemy[0]):
   trainerMatchup(location,team[state.active],state.enemy[0],state.enemy.length);
  const prompt=document.createElement('p');
  prompt.textContent=team[state.active]?.name+' fainted. Choose the next Pokémon.';
  body.append(prompt);
  for(const [index,member] of team.entries()){
   if(member.hp>0)action('Send out '+member.name,()=>switchParty(index),{detail:member.hp+'/'+member.max+' HP'});
  }
 }else{
  const ally=team[state.active],enemy=state.enemy[0];
  if(kind==='wild')get('title').textContent='Wild '+enemy.name;
  body.innerHTML=(kind==='wild'?wildMatchup(ally,enemy):
   trainerMatchup(location,ally,enemy,state.enemy.length))+'<h3>Choose a move</h3>';
  for(const name of ally.moves){
   const [type,power,dice,bonuses]=move(name,ally);
   const mod=effectiveness(type,enemy);
   action(name,()=>duel(name),{detail:type+' · '+dice+' '+signed(power)+' power '+signed(ally.level)+' level '+signed(mod)+' type'+(bonuses.length?' · '+bonuses.join(', '):'')});
  }
  if(kind==='wild'){
   if(enemy.catchTarget!==null){
    action('Catch · roll d6',()=>catchWild(false),{detail:enemy.catchTarget+'+ to catch',disabled:isTrapped()});
    action('Use Great Ball',()=>catchWild(true),{detail:'+2 to the catch roll',disabled:bag['Great Ball']===0||isTrapped()});
   }
   action('Run away',()=>leaveWild('You ran away from wild '+enemy.name+'.'),{secondary:true,disabled:isTrapped()});
  }
  action('Potion',()=>{bag.Potion--;ally.hp++;note(ally.name+' recovered 1 HP with a Potion.');render()},{secondary:true,disabled:!bag.Potion||ally.hp===ally.max});
  for(const [index,member] of team.entries()){
   if(index!==state.active&&member.hp>0)action('Switch to '+member.name,()=>switchParty(index),{secondary:true,disabled:isTrapped()});
  }
 }
 if(canRoll())action('Roll movement d6',rollMovement,{secondary:get('actions').children.length>0,key:'r'});
}
get('overworld-tab').onclick=()=>showGameView('overworld');
get('battle-tab').onclick=()=>showGameView('battle');
get('wild-tab').onclick=()=>showGameView('wild');
get('log-tab').onclick=()=>showGameView('log');
get('team-tab').onclick=()=>showGameView('team');
get('map-return-battle').onclick=()=>showGameView(encounterView());
get('open-shortcuts').onclick=()=>get('shortcuts').showModal();
document.addEventListener('keydown',event=>{
 if(!state||event.defaultPrevented||event.repeat||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||
  event.target.closest('input,select,textarea,[contenteditable]'))return;
 const key=event.shiftKey&&/^Digit[1-6]$/.test(event.code)?'shift+'+event.code.slice(-1):event.key.toLowerCase();
 const dialog=document.querySelector('dialog[open]');
 const sections=dialog?[dialog]:[get('scene'),get('overworld-view'),get('team-view')];
 const shortcut=sections.flatMap(section=>[...section.querySelectorAll('button[data-shortcut]')])
  .find(button=>button.dataset.shortcut===key&&!button.disabled&&!button.closest('[hidden]'));
 const global={b:'battle-tab',c:'map-center',i:'open-inventory',l:'log-tab',m:'map-toggle',o:'overworld-tab',p:'open-snapshots',t:'team-tab',w:'wild-tab','?':'open-shortcuts'}[key];
 const button=shortcut??(!dialog&&global?get(global):null);
 if(!button||button.disabled||button.closest('[hidden]'))return;
 event.preventDefault();
 button.click();
});
let artworkPointer=null;
function previewHoveredArtwork(active){
 const overlay=get('asset-preview'),preview=get('asset-preview-image');
 const target=active&&artworkPointer?document.elementFromPoint(...artworkPointer):null;
 const asset=target?.closest('[data-preview-src]');
 const image=target?.closest('img')??(target===get('board')?get('board').querySelector('.map-art:not([hidden])'):null);
 const source=asset?.dataset.previewSrc??(image?.naturalWidth?image.currentSrc:'');
 overlay.hidden=!source;
 if(source){
  const parent=target.closest('dialog[open]')??document.body;
  if(overlay.parentElement!==parent)parent.append(overlay);
  if(preview.getAttribute('src')!==source)preview.src=source;
 }
}
document.addEventListener('pointermove',event=>{
 artworkPointer=[event.clientX,event.clientY];
 if(event.altKey||!get('asset-preview').hidden)previewHoveredArtwork(event.altKey);
 });
document.documentElement.addEventListener('pointerleave',()=>{
 artworkPointer=null;
 previewHoveredArtwork(false);
});
document.addEventListener('keydown',event=>{
 if(event.key!=='Alt'||event.ctrlKey||event.metaKey)return;
 previewHoveredArtwork(true);
 if(!get('asset-preview').hidden)event.preventDefault();
});
document.addEventListener('keyup',event=>{
 if(event.key==='Alt')previewHoveredArtwork(false);
});
window.addEventListener('blur',()=>previewHoveredArtwork(false));
