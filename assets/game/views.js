const actionKeys='1234567890qeyuadfghjkzxn';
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
 recordPokemon(state.team.at(-1),true);
 state.result=name+' joined your team.';
 note(state.result);
 state.phase='ready';
 render();
 get('actions').querySelector('[data-shortcut="r"]')?.scrollIntoView({block:'nearest',behavior:'instant'});
}
// Floor names match the map layers. Floors without a card list use the standard event pool.
const floorEventCards={};
function event(){
 if(state.phase!=='ready'||here().kind!=='event')return;
 const layer=layerOf(here());
 const remaining=Object.hasOwn(state.eventDecks,layer)?state.eventDecks[layer]:[];
 const pile=remaining.length?remaining:
  (Object.hasOwn(floorEventCards,layer)?floorEventCards[layer]:Object.keys(data.events)).slice();
 if(!pile.length)return;
 const [name]=pile.splice(roll(pile.length)-1,1);
 if(pile!==remaining)state.eventDecks={...state.eventDecks,[layer]:pile};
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
  get('battle-map-message').textContent=state.battleResult?.title??(state.phase==='fight'?'Battle in progress · '+state.enemy[0].name:(here().alpha?'Alpha encounter':'Wild encounter')+' · '+state.wild.name);
  get('map-return-battle').textContent=state.phase==='battle-result'?'View result':'Open encounter';
 }
 for(const view of ['overworld','battle','wild','log','team','inventory','pokedex','trainerdex','guide','options','credits']){
  get(view+'-view').hidden=gameView!==view;
  get(view+'-tab').setAttribute('aria-pressed',String(gameView===view));
 }
 get('battle-tab').disabled=encounter!=='battle';
 get('wild-tab').disabled=encounter!=='wild';
}
function showGameView(view){
 gameView=view;
 updateGameView();
 if(view==='pokedex'||view==='trainerdex')renderDex(view);
 if(gameView===encounterView()){
  get('title').focus({preventScroll:true});
  scrollToGameTabs();
 }else if(gameView==='overworld'){
  if(lastMapPosition!==state.location)revealTrainer();
  scrollToGameTabs();
 }else if(['inventory','pokedex','trainerdex','guide','options','credits'].includes(gameView))scrollToGameTabs();
}
function scrollToGameTabs(actionOffset){
 const view=gameView;
 requestAnimationFrame(()=>{
  if(gameView!==view)return;
  if(typeof actionOffset==='number'&&state.phase==='fight'&&view===encounterView()){
   const offset=battleActionAnchor().getBoundingClientRect().top-actionOffset;
   window.scrollBy({top:offset,behavior:'instant'});
  }else{
   const target=view===encounterView()?'scene':'game-tabs';
   get(target).scrollIntoView({block:'start',behavior:'instant'});
  }
 });
}
function battleActionAnchor(){
 return get('scene').querySelector('.player-moves button')??get('actions');
}
function combatMoveDetails(name,member,target){
 const stats=moveRollStats(member,name,target);
 if(!stats)return null;
 return {...stats,level:member.level,mod:stats.matchup};
}
function combatMoveBreakdown(stats,focusable=false){
 const effects=stats.effects.map(text=>moveEffectSymbols(text,focusable)).join(' ');
 return '<small class="combat-move-detail">'+rollMathSymbols(stats,focusable)+
  (effects?' <span class="combat-move-effects">'+effects+'</span>':'')+'</small>';
}
function setCombatMoveTooltip(element,{expected,minimum,maximum}){
 element.dataset.guideTip='Attack roll against the current target';
 element.dataset.rollEv=expected;
 element.dataset.rollRange=minimum+'–'+maximum;
}
function combatMoveLabel(name,{type,expected,minimum,maximum},focusable=false){
 return '<span class="combat-move-head"><span class="combat-move-label">'+
  chipIcon('type-'+iconKey(type),type)+escapeChip(name)+'</span>'+
  '<span class="combat-move-stats">'+infoBadge('ev','EV',expected,{focusable})+' '+
  infoBadge('roll-range','Roll Range',minimum+'–'+maximum,{focusable})+'</span></span>';
}
function battleMoves(member,target,{player=false,buttons=[]}={}){
 const panel=document.createElement('section');
 panel.className='chip-moves-panel'+(player?' player-moves':' opponent-moves');
 const title=document.createElement('h4');
 title.textContent=player?'Your moves':'Opponent moves';
 const list=document.createElement('ul');
 list.className='chip-battle-move-list';
 if(buttons.length){
  for(const button of buttons){
   const row=document.createElement('li');
   row.append(button);
   list.append(row);
  }
 }else{
  for(const name of member.moves){
   const info=combatMoveDetails(name,member,target);
   if(!info)continue;
   const row=document.createElement('li');
   row.className='combat-move combat-move-preview';
   row.tabIndex=0;
   setCombatMoveTooltip(row,info);
   row.style.setProperty('--move-type',typeColors[info.type]??'#e5ddcb');
   row.innerHTML=combatMoveLabel(name,info,true)+combatMoveBreakdown(info,true);
   list.append(row);
  }
 }
 if(!list.children.length)return;
 panel.append(title,list);
 return panel;
}
function openTrainerPreview(encounter,challenge){
 const lineup=trainerLineup(encounter);
 if(!lineup?.length)return;
 recordTrainerLineup(lineup);
 const dialog=get('trainer-lineup-preview');
 const kind=encounter.kind==='gym'?'Gym':encounter.kind==='rival'?'Rival':'Trainer';
 const tier=trainerEncounterTier(lineup[0]);
 get('trainer-lineup-title').textContent=kind+' · '+lineup[0].trainer+(tier?' · '+tierLabel(tier):'');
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
 const {bag}=state;
 const growth=pendingGrowth.splice(0);
 visibleGrowth=new Map();
 for(const event of growth){
  if(!visibleGrowth.has(event.member))visibleGrowth.set(event.member,[]);
  visibleGrowth.get(event.member).push(event);
 }
 get('growth-notices').innerHTML=growth.map(event=>'<span class="'+event.kind+'">'+escapeChip(event.message)+'</span>').join('');
 updateGameView();
 renderEncounter();
 renderMap();
 if(lastMapPosition!==state.location)revealTrainer(lastMapPosition===undefined);
 renderTrainers();
 get('team-title').textContent='Trainer '+(currentTrainer+1)+' · Team';
 get('log-title').textContent='Trainer '+(currentTrainer+1)+' · Roll & event log';
 get('bag').textContent=bag.Potion+' Potion · '+bag['Great Ball']+' Great Ball';
 renderInventory();
 renderRound();
 get('log').innerHTML=state.log.map(line=>'<li>'+escapeChip(line)+'</li>').join('')||'<li>Your rolls will appear here.</li>';
 try{renderParties()}
 catch(error){
  console.error('Could not render team details',error);
  for(const id of ['party','managed-party'])get(id).textContent='Team details could not be displayed.';
 }
}
function renderEncounter(){
 const {phase,team,bag}=state;
 const location=state.townBattle??here(),kind=location.kind,settlement=settlements.get(state.location);
 const scene=get('scene');
 const showRoll=Boolean(encounterView())&&phase!=='ready';
 const round=phase==='ready'?null:state.lastRound;
 const animateClash=Boolean(round&&round===pendingClashAnimation);
 const rolls=showRoll?'<div class="combat-roll'+(phase==='battle-result'?' roll-final':'')+'" role="status" aria-label="Last combat roll" tabindex="0">'+roundSummary(round,animateClash)+'</div>':'';
 pendingClashAnimation=null;
 scene.innerHTML='<div class="eyebrow">'+escapeChip(spaceLabel(location))+'</div><h2 id="title" tabindex="-1">'+escapeChip(location.label)+'</h2><div id="body"></div>'+rolls+'<div id="actions" class="actions"></div>';
 const body=get('body');
 let actionIndex=0;
 function action(label,fn,{detail='',secondary=false,disabled=false,key,moveStats,icon,types=[]}={}){
  const button=document.createElement('button');
  button.textContent=label;
  if(icon)button.dataset.uiIcon=icon;
  if(types.length){
   const badges=document.createElement('span');
   badges.className='action-types';
   badges.innerHTML=typeBadges(types);
   button.prepend(badges);
  }
  if(moveStats){
   const {type}=moveStats;
   button.classList.add('combat-move');
   button.style.setProperty('--move-type',typeColors[type]??'#e5ddcb');
   button.innerHTML=combatMoveLabel(label,moveStats)+combatMoveBreakdown(moveStats);
   setCombatMoveTooltip(button,moveStats);
  }
  if(detail){const hint=document.createElement('small');hint.textContent=detail;button.append(hint)}
  if(secondary)button.className='secondary';
  button.disabled=disabled;
  if(!disabled)labelShortcut(button,key??actionKeys[actionIndex++]);
  button.onclick=()=>{
   const view=gameView,wasFighting=state.phase==='fight';
   const bounds=wasFighting?battleActionAnchor().getBoundingClientRect():null;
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
   },{icon:'rival',detail:[...rivalLineups.get(name).keys()].join(' · ')});
  }
 }
 if(settlement&&canRoll()){
  get('title').textContent=settlement.name;
  get('title').dataset.uiIcon=settlement.hasCenter?'heal':'town';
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
  },{icon:'heal'});
  if(settlement.facilities.has('box'))action('Open Pokémon Box',openBox,{icon:'box'});
  if(settlement.facilities.has('shop'))action('Shop',()=>openShop(settlement),{icon:'shop',detail:state.credits+' credits'});
  const shown=new Set();
  const firstRival=!state.rival&&settlement.encounters.find(encounter=>encounter.color&&!state.cleared.has(encounter.key)&&rivalOptions(encounter.color).length);
  if(firstRival)offerRival(firstRival.color);
  for(const assignment of settlement.encounters){
   const encounter=resolveRival(assignment);
   if(!encounter)continue;
   if(shown.has(encounter.key))continue;
   shown.add(encounter.key);
   const cleared=state.cleared.has(encounter.key);
   action((encounter.kind==='gym'?'Gym':'Rival')+' · '+encounter.label,()=>openTrainerPreview(encounter,encounter),{icon:encounter.kind,detail:cleared?'Optional rematch':encounter.color?tierLabel(encounter.color):'Preview lineup'});
  }
 }else if(phase==='moving'){
  get('title').textContent='Movement';
  const {rolled,remaining}=state.movement;
  body.textContent='Rolled '+rolled+' · '+remaining+' movement remaining.';
  action(settlement?'Stop at '+settlement.name:'Stop here',land,{icon:'stop',disabled:!canStopMovement(),key:'s'});
 }else if(phase==='choose'){
  body.innerHTML='<p>Pick a partner and set out for Mt. Moon.</p>';
  for(const name of starterPool()){
   const [primary,secondary,,,moves]=data.pokemon[name];
   action(name,()=>start(name),{types:[primary,secondary],detail:moves.join(' / ')});
  }
 }else if(phase==='won'){
  get('title').textContent='Mt. Moon reached';
  body.textContent='You earned the badge at Pewter Gym and reached the Mt. Moon entrance.';
 }else if(phase==='battle-result'){
  get('title').textContent=state.battleResult.title;
  body.textContent=state.battleResult.message;
  const caught=pendingCatch();
  if(caught){
   const prompt=document.createElement('p');
   prompt.textContent='Choose a party member to send to the Box and make room for '+caught.name+'.';
   body.append(prompt);
   for(const [index,member] of team.entries()){
    const details=['Slot '+(index+1),'Lv. '+member.level,member.hp+'/'+member.max+' HP'];
    if(index===state.active)details.push('Active');
    if(member.favorite)details.push('★ Favorite');
    action('Replace '+member.name,()=>replacePartyWithCatch(index),{icon:'switch',detail:details.join(' · ')});
   }
   action('Keep '+caught.name+' in the Box',continueBattleResult,{icon:'box',secondary:true});
  }else action('Continue to overworld',continueBattleResult,{icon:'map'});
 }else if(phase==='done'&&!isTrainerSpace(kind)){
  if(kind==='event'){
   const name=state.events[state.location];
   body.innerHTML='<div class="card"><h3>'+escapeChip(name)+'</h3><p>'+escapeChip(data.events[name])+'</p></div>';
  }else if(isSpecialSpace(kind))body.textContent=location.eventText||'Special event resolved.';
  else body.textContent=state.result||'You have already cleared this stop.';
 }else if(kind==='wild'&&phase==='ready'){
  body.innerHTML=wildMatchup(team[state.active],state.wild)+(state.wild.catchTarget===null?'':'<p>Roll '+state.wild.catchTarget+' or higher to catch this Pokémon, or start a battle.</p>');
  if(state.wild.catchTarget!==null){
   action('Catch · roll d6',()=>catchWild(false),{icon:'catch',detail:catchRollHint(false)});
   action('Use Great Ball',()=>catchWild(true),{icon:'catch',detail:catchRollHint(true),disabled:bag['Great Ball']===0});
  }
  action('Fight '+state.wild.name,fight,{icon:'battle'});
  action('Pass',()=>leaveWild('You left the wild Pokémon alone.'),{icon:'run',secondary:true});
 }else if(kind==='event'){
  body.innerHTML='<p>Draw a card and resolve its effect.</p>';
  action('Draw event',event,{icon:'event'});
 }else if(isSpecialSpace(kind)){
  body.textContent=location.eventText||'Resolve the special event for this space.';
  action('Mark event resolved',()=>{
   state.cleared.add(state.location);
   state.phase='done';
   note(location.label+' resolved.');
   render();
  },{icon:'confirm'});
 }else if(kind==='portal'){
  const target=locations[here().target];
  body.textContent=target?'Steps onto this portal lead to '+layerOf(target)+' · '+(target.name||target.label):'This portal has no destination.';
 }else if(kind==='rival'&&canRoll()){
  const encounter=resolveRival({kind,color:location.poolColor,key:state.location});
  body.textContent=encounter?encounter.label+' is here for a '+tierLabel(encounter.color)+' battle.':
   state.rival?'Your rival has no lineup for this color.':'Choose your rival for this run.';
  offerRival(location.poolColor);
  if(encounter)action(phase==='done'?'Preview rematch':'Preview '+encounter.label,()=>openTrainerPreview(encounter,encounter),{icon:'preview'});
 }else if(canRoll()&&usesTrainerPool(location)){
  const encounter=pooledTrainerEncounter(location);
  body.textContent=encounter?encounter.label+' is ready to battle.':'No compiled trainers match this color.';
  if(encounter)action(phase==='done'?'Preview rematch':'Preview lineup',()=>openTrainerPreview(encounter,encounter),{icon:'preview'});
 }else if(canRoll()){
  const lineup=trainerLineup(location);
  body.innerHTML='<div class="trainer-preview">'+renderTrainerCard(location,trainerCreature(lineup[0]),0,lineup.length)+
   '<p>'+lineup.map(card=>escapeChip(card.pokemon)).join(' → ')+'</p></div>';
  action(phase==='done'?'Preview rematch':'Preview lineup',()=>openTrainerPreview(location),{icon:'preview'});
 }else if(needsReplacement()){
  body.innerHTML=kind==='wild'?wildMatchup(team[state.active],state.enemy[0]):
   trainerMatchup(location,team[state.active],state.enemy[0],state.enemy.length);
  const prompt=document.createElement('p');
  prompt.textContent=team[state.active]?.name+' fainted. Choose the next Pokémon.';
  body.append(prompt);
  for(const [index,member] of team.entries()){
   if(member.hp>0)action('Send out '+member.name,()=>switchParty(index),{icon:'switch',detail:member.hp+'/'+member.max+' HP'});
  }
 }else{
  const ally=team[state.active],enemy=state.enemy[0];
  if(kind==='wild')get('title').textContent=(location.alpha?'Alpha ':'Wild ')+enemy.name;
  body.innerHTML=(kind==='wild'?wildMatchup(ally,enemy):
   trainerMatchup(location,ally,enemy,state.enemy.length))+'<h3>Choose a move</h3>';
  for(const name of ally.moves){
   const info=combatMoveDetails(name,ally,enemy);
   if(info)action(name,()=>duel(name),{moveStats:info});
  }
  if(kind==='wild'){
   if(enemy.catchTarget!==null){
    action('Catch · roll d6',()=>catchWild(false),{icon:'catch',detail:catchRollHint(false),disabled:isTrapped()});
    action('Use Great Ball',()=>catchWild(true),{icon:'catch',detail:catchRollHint(true),disabled:bag['Great Ball']===0||isTrapped()});
   }
   action('Run away',()=>leaveWild('You ran away from wild '+enemy.name+'.'),{icon:'run',secondary:true,disabled:isTrapped()});
  }
  action('Potion',()=>{bag.Potion--;ally.hp++;note(ally.name+' recovered 1 HP with a Potion.');render()},{icon:'heal',secondary:true,disabled:!bag.Potion||ally.hp===ally.max});
  for(const [index,member] of team.entries()){
   if(index!==state.active&&member.hp>0)action('Switch to '+member.name,()=>switchParty(index),{icon:'switch',secondary:true,disabled:isTrapped()});
  }
 }
 if((canRoll()||phase==='won')&&!isSpecialSpace(kind)){
  const eventNodes=settlement?.specialEvents??(location.eventText?.trim()?[state.location]:[]);
  for(const id of eventNodes){
   const node=locations[id],key='special-event:'+id;
   const card=document.createElement('section');
   card.className='card';
   const heading=document.createElement('h3');
   heading.textContent=eventNodes.length>1?'Special Event · '+(node.name||node.label):'Special Event';
   const instructions=document.createElement('p');
   instructions.textContent=node.eventText;
   instructions.style.whiteSpace='pre-wrap';
   card.append(heading,instructions);
   body.append(card);
   const resolved=state.cleared.has(key);
   action(resolved?'Event resolved':'Mark event resolved',()=>{
    state.cleared.add(key);
    note('Special event resolved at '+(node.name||node.label)+'.');
    render();
   },{icon:'confirm',secondary:true,disabled:resolved,detail:eventNodes.length>1?node.name||node.label:''});
  }
 }
 if((canRoll()||phase==='moving')&&strandedPortalDestination()!==null){
  action('Return through portal',returnThroughPortal,{icon:'portal'});
 }else if(canRoll()&&!mustChallengeTrainer())action('Roll movement d6',rollMovement,{icon:'dice',secondary:get('actions').children.length>0,key:'r'});
 const matchup=body.querySelector('.battle-matchup');
 if(matchup){
  const [ally,opponent]=matchup.children;
  const layout=document.createElement('div');
  layout.className='battle-layout';
  const controls=document.createElement('div');
  controls.className='battle-controls';
  matchup.remove();
  const rollPanel=scene.querySelector('.combat-roll'),actions=get('actions');
  if(rollPanel)controls.append(rollPanel);
  controls.append(body,actions);
  const active=team[state.active],enemy=state.enemy[0]??state.wild;
  const opponentMoves=battleMoves(enemy,active);
  const moveButtons=[...actions.querySelectorAll('button.combat-move')];
  if(moveButtons.length)body.querySelector('h3')?.remove();
  if(moveButtons.length||!opponent.querySelector('.compiled-trainer-card')){
   const playerMoves=battleMoves(active,enemy,{player:true,buttons:moveButtons});
   if(playerMoves)ally.querySelector('.battle-side-content').append(playerMoves);
  }
  if(opponentMoves)opponent.querySelector('.battle-side-content').append(opponentMoves);
  layout.append(ally,opponent,controls);
  scene.append(layout);
  bindPartyPortrait(ally,state.active);
 }
}
get('overworld-tab').onclick=()=>showGameView('overworld');
get('battle-tab').onclick=()=>showGameView('battle');
get('wild-tab').onclick=()=>showGameView('wild');
get('log-tab').onclick=()=>showGameView('log');
get('team-tab').onclick=()=>showGameView('team');
get('inventory-tab').onclick=()=>showGameView('inventory');
get('pokedex-tab').onclick=()=>showGameView('pokedex');
get('trainerdex-tab').onclick=()=>showGameView('trainerdex');
get('guide-tab').onclick=()=>showGameView('guide');
get('options-tab').onclick=()=>showGameView('options');
get('credits-tab').onclick=()=>showGameView('credits');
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
 const global={b:'battle-tab',c:'map-center',g:'guide-tab',i:'inventory-tab',l:'log-tab',m:'map-toggle',o:'overworld-tab',p:'open-snapshots',t:'team-tab',w:'wild-tab','?':'open-shortcuts'}[key];
 const button=shortcut??(!dialog&&global?get(global):null);
 if(!button||button.disabled||button.closest('[hidden]'))return;
 event.preventDefault();
 button.click();
});
let artworkPointer=null,artworkPreviewHeld=false;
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
 if(artworkPreviewHeld)previewHoveredArtwork(true);
});
document.documentElement.addEventListener('pointerleave',()=>{
 artworkPointer=null;
 previewHoveredArtwork(false);
});
document.addEventListener('keydown',event=>{
 if(event.key.toLowerCase()!=='v'||event.altKey||event.ctrlKey||event.metaKey||event.isComposing||
  event.target.closest('input,select,textarea,[contenteditable]'))return;
 artworkPreviewHeld=true;
 previewHoveredArtwork(true);
 if(!get('asset-preview').hidden)event.preventDefault();
});
function releaseArtworkPreview(){
 artworkPreviewHeld=false;
 previewHoveredArtwork(false);
}
document.addEventListener('keyup',event=>{
 if(event.key.toLowerCase()==='v')releaseArtworkPreview();
});
window.addEventListener('blur',releaseArtworkPreview);
