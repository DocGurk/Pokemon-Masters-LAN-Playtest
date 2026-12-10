const effectiveness=(type,target)=>[target.type,target.secondary].reduce((total,defense)=>total+(data.mods[type]?.[defense]??0),0);
const maxHP=3;
function creature(name,level,moves){
 const [type,secondary,base,catchTarget,natural]=data.pokemon[name];
 level??=base;
 const form=tokenForms[chipKey(name)];
 return {name:form?.name??name,formId:chipKey(name),type,secondary,level,catchTarget,moves:moves??natural,hp:maxHP,max:maxHP,xp:0};
}
const memberForm=member=>tokenForms[member.formId??chipKey(member.name)];
function trainerCreature(card){
 const [type,secondary]=card.types;
 const moveData=Object.fromEntries(card.moves.filter(validMove).map(({name,type,power,dice,effects})=>[moveKey(name),[type,power,dice,effects]]));
 return {name:card.pokemon,type,secondary,level:card.level,catchTarget:null,moves:card.moves.filter(entry=>move(entry.name,{moveData})).map(entry=>entry.name),
  moveData,trainerCard:card.file,hp:maxHP,max:maxHP,xp:0};
}
function finishEncounter(message,title){
 const view=here().kind==='wild'?'wild':'battle';
 if(state.phase==='fight'){
  heal({revive:false});
  if(!state.team[state.active]?.hp){
   const next=state.team.findIndex(member=>member.hp>0);
   if(next!==-1)state.active=next;
  }
 }
 for(const member of [...state.team,...state.enemy])delete member.trapped;
 state.enemy=[];
 delete state.townBattle;
 delete state.trainerStop;
 state.phase=title?'battle-result':'done';
 if(title){
  state.battleResult={title,message,view};
  gameView=view;
 }
 state.result=message;
 note(message);
}
function whiteout(){
 const destination=settlementPoint(state.lastCenter);
 const center=settlements.get(destination)?.hasCenter?destination:'camp';
 const name=settlements.get(center)?.name??spaceLabel(locations[center]);
 if(here().kind==='wild')state.revealedWild.delete(state.location);
 finishEncounter('Your party fainted and recovered at '+name+'.','Whiteout');
 heal();
 state.battleResult.returnPhase='ready';
 state.location=center;
 state.wild=null;
 state.movement=null;
}
function pendingCatch(){
 const boxIndex=state.battleResult?.caughtBoxIndex;
 return state.phase==='battle-result'&&Number.isInteger(boxIndex)?state.box[boxIndex]:null;
}
function replacePartyWithCatch(partyIndex){
 const caught=pendingCatch(),replaced=state.team[partyIndex];
 if(!caught||!replaced)return;
 const result=state.battleResult;
 state.team[partyIndex]=caught;
 state.box[result.caughtBoxIndex]=replaced;
 delete result.caughtBoxIndex;
 const message=caught.name+' joined your party. '+replaced.name+' was sent to the Pokémon Box.';
 result.message=state.result=message;
 note(message);
 render();
}
function continueBattleResult(){
 const caught=pendingCatch();
 if(caught){
  recordPokemon(wild,true);
  state.result=caught.name+' stayed in the Pokémon Box.';
  note(state.result);
 }
 state.phase=state.battleResult.returnPhase??'done';
 delete state.battleResult;
 gameView='overworld';
 render();
}
function catchBonuses(wild,ball){
 return {missingHP:Math.max(0,wild.max-wild.hp),statuses:Number(Boolean(wild.condition)),bonus:ball?2:0};
}
function catchRollHint(ball){
 const {missingHP,statuses,bonus}=catchBonuses(state.wild,ball);
 return state.wild.catchTarget+'+ to catch · '+signed(missingHP+statuses+bonus)+' to the d6';
}
function catchWild(ball){
 if(here().kind!=='wild'||!['ready','fight'].includes(state.phase)||isTrapped()||needsReplacement())return;
 const wild=state.wild;
 if(!wild?.hp||wild.catchTarget===null||(ball&&state.bag['Great Ball']===0))return;
 if(ball)state.bag['Great Ball']--;
 const {missingHP,statuses,bonus}=catchBonuses(wild,ball);
 const die=roll(6),total=die+missingHP+statuses+bonus;
 const caught=total>=wild.catchTarget;
 state.lastRound={sides:[],catchRoll:{die,bonus,missingHP,statuses,total,target:wild.catchTarget},outcome:caught?'Caught '+wild.name+'.':wild.name+' escaped.'};
 const boxed=state.team.length>=partyLimit;
 if(caught){
  wild.hp=wild.max;
  delete wild.condition;
  delete wild.trapped;
  (boxed?state.box:state.team).push(wild);
 }
 state.revealedWild.delete(state.location);
 finishEncounter((ball?'Great Ball':'Catch roll')+' · '+die+' + '+(missingHP+statuses+bonus)+' = '+total+' vs '+wild.catchTarget+'+ · '+wild.name+(caught?(boxed?' was caught. Your party is full.':' joined your team.'):' escaped.'),caught?'Pokémon caught':'Pokémon escaped');
 if(caught&&boxed)state.battleResult.caughtBoxIndex=state.box.length-1;
 render();
}
function leaveWild(message){
 if(isTrapped()||needsReplacement())return;
 finishEncounter(message,state.phase==='fight'?'Escaped battle':undefined);
 render();
}
const xpToLevel=member=>Math.max(1,Math.min(member.level,5));
const pendingGrowth=[];
let visibleGrowth=new Map();
function reportGrowth(member,kind,message,xpFrom){
 pendingGrowth.push({member,kind,message,xpFrom});
 note(message);
}
function levelUp(member){
 member.level++;
 reportGrowth(member,'level-up',member.name+' reached level '+member.level+'.');
 const form=memberForm(member);
 const requirement=/^EVOLVE (\d+)$/.exec(form?.evolutionLabel??'');
 const target=tokenForms[form?.next];
 if(!requirement||!target||!data.pokemon[target.pokemonKey]||form.evolution.split(/\s{2,}/,1)[0].includes('/')||
  member.level<form.level+Number(requirement[1]))return;
 const previous=member.name;
 recordPokemon(member,true);
 const {name,formId,type,secondary,moves,catchTarget}=creature(target.pokemonKey,member.level);
 Object.assign(member,{name,formId,type,secondary,moves,catchTarget});
 recordPokemon(member,true);
 reportGrowth(member,'evolved',previous+' evolved into '+name+'!');
}
function gainKnockoutXP(winner,opponent){
 if(opponent.level<winner.level)return;
 const cost=xpToLevel(winner);
 const before=winner.xp??0;
 winner.xp=before+1;
 reportGrowth(winner,'xp-gain',winner.name+' gained 1 XP.',before/cost);
 if(winner.xp>=cost){
  winner.xp-=cost;
  levelUp(winner);
 }
}
function heal({revive=true}={}){
 for(const member of state.team){
  if(!revive&&!member.hp)continue;
  member.hp=member.max;
  delete member.condition;
  delete member.trapped;
 }
}
function fight(townBattle){
 if(!canRoll())return;
 if(townBattle){
  state.townBattle=townBattle;
 }
 const encounter=state.townBattle??here();
 state.enemy=encounter.kind==='wild'
  ?[state.wild]
  :trainerLineup(encounter).map(trainerCreature);
 if(!state.team[state.active]?.hp)state.active=state.team.findIndex(member=>member.hp>0);
 state.phase='fight';
 gameView=encounter.kind==='wild'?'wild':'battle';
 state.lastRound=null;
 note(encounter.kind==='wild'?'Battling wild '+state.wild.name+'.':encounter.label+' sent out '+state.enemy[0].name+'.');
 render();
}
const conditionNames={burn:'Burn',poison:'Poison',sleep:'Sleep',freeze:'Freeze',frozen:'Freeze',par:'Paralysis',paralyze:'Paralysis',paralysis:'Paralysis',confuse:'Confusion',confusion:'Confusion',flinch:'Flinch',trap:'Trap'};
const poisonDamageInterval=2;
function normalizeCombatEffects(member){
 if(member.condition?.kind==='Trap'){member.trapped=member.condition.duration||1;delete member.condition}
 if(member.poisoned&&!member.condition)member.condition={kind:'Poison',turnsUntilDamage:poisonDamageInterval};
 delete member.poisoned;
 delete member.flinch;
}
const activeEffects=member=>[member.condition?.kind,member.trapped?'Trap':null].filter(Boolean);
function tickPoison(member,battleName){
 const status=member.condition;
 if(!member.hp||status?.kind!=='Poison')return;
 status.turnsUntilDamage=(status.turnsUntilDamage??poisonDamageInterval)-1;
 if(status.turnsUntilDamage>0)return;
 status.turnsUntilDamage=poisonDamageInterval;
 member.hp--;
 note(battleName(member)+' lost 1 HP to Poison.');
}
const needsReplacement=()=>state.phase==='fight'&&!state.team[state.active]?.hp;
function isTrapped(){
 return state.phase==='fight'&&!needsReplacement()&&Boolean(state.team[state.active]?.trapped);
}
function switchParty(index){
 if(index===state.active||!state.team[index]?.hp||isTrapped())return;
 state.active=index;
 note(state.team[index].name+' is now active.');
 render();
}
function parseEffect(text){
 const match=/^(?:self\s+)?(burn|poison|sleep|freeze|frozen|par|paralyze|paralysis|confuse|confusion|flinch|trap)\b/i.exec(text);
 return {text,kind:match?conditionNames[match[1].toLowerCase()]:null,
  threshold:Number(/(\d+)\+/.exec(text)?.[1])||null,
  duration:Number(/\((\d+)\)/.exec(text)?.[1])||null,self:/\bself\b/i.test(text)};
}
function prepareTurn(member,checks,battleName){
 const condition=member.condition;
 if(member.trapped&&--member.trapped<=0){
  delete member.trapped;
  note(battleName(member)+' escaped Trap.');
 }
 if(!condition)return '';
 const {kind}=condition;
 const waking=kind==='Sleep'||kind==='Freeze';
 if(waking||kind==='Paralysis'||kind==='Confusion'){
  const die=roll(6),threshold=waking?4:3;
  const passed=die>=threshold;
  checks.push({kind,die,threshold,passed});
  if(kind==='Confusion'&&--condition.duration<=0){
   delete member.condition;
   note(battleName(member)+' recovered from Confusion.');
  }
  if(!passed){
   if(kind==='Confusion'){member.hp--;return 'lost 1 HP to Confusion and could not attack'}
   return {Sleep:'is asleep',Freeze:'is frozen',Paralysis:'is fully paralyzed'}[kind];
  }
 }
 if(waking){
  delete member.condition;
  note(battleName(member)+(kind==='Sleep'?' woke up.':' thawed out.'));
 }
 return '';
}
function applyConditions(result,attacker,defender,battleName){
 for(const effect of result.effects){
  if(!effect.hit||!effect.kind||effect.kind==='Flinch')continue;
  const target=effect.self?attacker:defender;
  if(effect.kind==='Trap'){
   if(target.trapped){effect.resolution=battleName(target)+' is already trapped.';continue}
   target.trapped=effect.duration??1;
  }else{
   if(target.condition){effect.resolution=battleName(target)+' already has '+target.condition.kind+'.';continue}
   target.condition=effect.kind==='Poison'
    ?{kind:'Poison',turnsUntilDamage:poisonDamageInterval}
    :{kind:effect.kind,duration:effect.duration??2};
  }
  effect.resolution=battleName(target)+' gained '+effect.kind+'.';
  note(effect.resolution);
 }
}
function attack(name,attacker,target,battleName){
 const [type,power,dice,bonuses]=move(name,attacker);
 const checks=[];
 const blocked=prepareTurn(attacker,checks,battleName);
 if(blocked)return {name,pokemon:attacker.name,blocked,score:-Infinity,effects:[],checks};
 const diceRolls=dice.split(/;\s*/).flatMap(group=>{
  const [count,sides]=group.split('D').map(Number);
  return Array.from({length:count},()=>roll(sides));
 });
 const diceTotal=diceRolls.reduce((a,b)=>a+b,0);
 const mod=effectiveness(type,target);
 const parsed=bonuses.map(parseEffect);
 const red=parsed.some(effect=>effect.threshold!==null)?roll(6):null;
 const effects=parsed.map(effect=>({...effect,target:effect.threshold,
  hit:effect.threshold===null||red>=effect.threshold,supported:Boolean(effect.kind)||/^Recover\s+(?:on\b|\d+\b)/i.test(effect.text)}));
 const burn=attacker.condition?.kind==='Burn'?1:0;
 return {name,pokemon:attacker.name,dice,diceRolls,diceTotal,power,burn,level:attacker.level,mod,red,effects,checks,
  score:diceTotal+power-burn+attacker.level+mod};
}
const signed=value=>value<0?'− '+Math.abs(value):'+ '+value;
function rollBreakdown(result){
 if(result.blocked)return result.blocked;
 return rollTerms(result).map(([,label])=>label).join(' ');
}
function rollTerms(result){
 return [
  ['dice',result.dice+' ['+result.diceRolls.join(', ')+']'],
  ['power',signed(result.power)+' power'],
  ['level',signed(result.level)+' level'],
  ['type',signed(result.mod)+' type'],
  ...(result.burn?[['condition','− '+result.burn+' Burn']]:[]),
  ['total','= '+result.score]
 ];
}
function rollMathSymbols({dice,diceRolls,power,level,mod,burn},focusable=false){
 const options={focusable};
 const diceText=dice+(diceRolls?' ['+diceRolls.join(', ')+']':'');
 return '<span class="roll-dice">'+infoBadge('dice','Move dice',diceText,options)+'</span> '+
  '<span class="roll-power">'+infoBadge('power','Power',signed(power),options)+'</span> '+
  '<span class="roll-level">'+infoBadge('level','Level',signed(level),options)+'</span> '+
  '<span class="roll-type">'+infoBadge('type-modifier','Type modifier',signed(mod),options)+'</span>'+
  (burn?' <span class="roll-condition">'+chipIcon('burn','Burn status','','',focusable)+' − '+escapeChip(burn)+'</span>':'');
}
function moveEffectSymbols(text,focusable=false){
 const effect=parseEffect(text);
 const [key]=chipEffects[text]??[combatEffectIcons[effect.kind]];
 if(!key||key==='special'||(text.match(/\d+\+/g)?.length??0)>1)return escapeChip(text);
 return '<span class="move-effect-symbol">'+chipIcon(key,text,'','',focusable)+
  (effect.threshold===null?'':'<span class="roll-red">'+infoBadge('dice','Red d6',effect.threshold+'+',{
   focusable,tip:'The Red d6 must roll '+effect.threshold+' or higher for '+text+'.'
  })+'</span>')+'</span>';
}
let pendingClashAnimation=null;
function roundSummary(round,animate=false){
 if(!round)return '<p class="roll-line roll-result muted">No roll yet</p>';
 const outcome='<p class="roll-line roll-result">'+escapeChip(round.outcome)+'</p>';
 if(round.catchRoll){
  const {die,bonus,missingHP=0,statuses=0,total,target}=round.catchRoll;
  return '<p class="roll-line roll-result">'+infoBadge('dice','Catch Roll','['+die+']',{focusable:true})+
   (missingHP?' '+infoBadge('catch','Missing HP',signed(missingHP),{focusable:true}):'')+
   (statuses?' '+infoBadge('catch','Status',signed(statuses),{focusable:true}):'')+
   (bonus?' '+infoBadge('catch','Great Ball',signed(bonus),{focusable:true}):'')+' = '+total+' vs '+target+'+</p>'+outcome;
 }
 const sides=round.sides.map((result,index)=>{
  const terms=result.blocked?'<span class="roll-condition">'+escapeChip(result.blocked)+'</span>':rollMathSymbols(result,true)+' <span class="roll-total">=</span>';
  const checks=(result.checks??[]).map(check=>'<span class="roll-condition">'+effectBadge(check.kind)+' '+
   infoBadge('dice','Status check',check.die+' / '+check.threshold+'+',{
    focusable:true,tip:check.kind+' check. Rolled '+check.die+' and needed '+check.threshold+' or higher.'
   })+'</span>').join(' ')+(result.red!=null?' <span class="roll-red">'+infoBadge('dice','Red d6',result.red,{focusable:true})+'</span>':'');
  return '<div class="roll-side'+(index?' roll-opponent':'')+'">'+
   '<p class="roll-line roll-name">'+escapeChip((index?'Opponent':'You')+' · '+result.pokemon+' · '+result.name)+'</p>'+
   '<div class="roll-equation"><p class="roll-line roll-terms">'+terms+'</p>'+
   '<strong class="roll-total roll-score"'+(result.blocked?' aria-label="No attack roll"':'')+'>'+escapeChip(result.blocked?'—':result.score)+'</strong></div>'+
   '<p class="roll-line roll-checks">'+checks+'</p></div>';
 });
 const [ally,opponent]=round.sides;
 if(!ally||!opponent)return '<div class="roll-clash">'+sides.join('')+'</div>'+outcome;
 const allyScore=ally.blocked?-Infinity:ally.score, opponentScore=opponent.blocked?-Infinity:opponent.score;
 const [symbol,result,description]=allyScore>opponentScore?['>','won','You won the attack roll']:
  allyScore<opponentScore?['<','lost','The opponent won the attack roll']:
  ['=','tied',ally.blocked&&opponent.blocked?'Neither side rolled an attack':'The attack rolls tied'];
 const indicator='<span class="roll-comparison '+result+(animate?' animated':'')+
  '" role="img" tabindex="0" aria-label="'+description+'" data-guide-tip="'+description+'">'+escapeChip(symbol)+'</span>';
 const health=round.health?.map(({name,hp,after,max,effects},index)=>
  '<p><strong>'+escapeChip(name)+'</strong> · '+uiSymbol('♥','HP','hp-symbol')+' '+hp+' → '+after+'/'+max+
  (after===0?' '+uiSymbol('×','Fainted'):effects.map(effect=>effectBadge(effect)).join(''))+'</p>').join('')??'';
 const effects=round.sides.flatMap((side,index)=>side.effects.filter(effect=>effect.hit||effect.target!=null).map(effect=>{
  const {text,target,hit,supported,resolution}=effect;
  const detail=resolution??(!hit?'Threshold missed.':supported?'Threshold met.':target==null?'Reference only.':'Threshold met. Effect is preview-only.');
  const tip=(target==null?'':('Red d6 '+side.red+' against '+target+'+. '))+detail;
  const resultIcon=target==null?'':infoBadge(hit?'confirm':'close',hit?'Threshold met':'Threshold missed','',{focusable:true,tip});
  return '<li tabindex="0" data-guide-tip="'+escapeChip(tip)+'">'+
   uiSymbol(index?'▶':'◀',(index?'Opponent':'You'),'roll-effect-side')+' '+
   moveEffectSymbols(text,true)+' <span class="'+(hit?'roll-check-passed':'roll-red')+'">'+resultIcon+'</span>'+
   (hit?' · '+escapeChip(detail):'')+'</li>';
 })).join('');
 const events=(round.events??[]).map(message=>'<li>'+escapeChip(message)+'</li>').join('');
 return '<div class="roll-clash">'+sides[0]+indicator+sides[1]+'</div>'+outcome+
  (health?'<div class="roll-health">'+health+'</div>':'')+
  (effects||events?'<ul class="roll-events" aria-label="Round effects and events">'+effects+events+'</ul>':'');
}
function renderRound(){
 const round=state.lastRound;
 get('last-round').innerHTML=round
  ?'<h3>Last battle roll</h3>'+roundSummary(round)+(round.sides.length?'<div class="round-grid">'+round.sides.map((result,index)=>{
   const effects=result.effects.map(effect=>'<small>'+escapeChip(effect.text)+' · '+(effect.target===null&&!effect.supported?'reference':effect.hit?(effect.supported?'passed':'passed · preview'):'missed')+'</small>').join('<br>');
   return '<div class="card round-card"><h3>'+escapeChip((index?'Opponent':'You')+' · '+result.pokemon+' · '+result.name)+'</h3><p>'+
    (result.blocked?escapeChip(result.blocked):rollMathSymbols(result,true)+' = '+escapeChip(result.score))+'</p>'+
    (result.red==null?'':'<p class="red-die">'+infoBadge('dice','Red d6',result.red,{focusable:true})+'</p>')+effects+'</div>';
  }).join('')+'</div>':'')
  :'';
}

function duel(name){
 if(state.phase!=='fight'||needsReplacement())return;
 const ally=state.team[state.active],enemy=state.enemy[0],reply=pick(enemy.moves);
 const logStart=state.log.length;
 const participants=[ally,enemy];
 const sameName=ally.name===enemy.name;
 const battleName=member=>sameName?(member===ally?'Your ':'Opposing ')+member.name:member.name;
 const start=participants.map(member=>({name:battleName(member),hp:member.hp}));
 const a=attack(name,ally,enemy,battleName),b=attack(reply,enemy,ally,battleName);
 const loser=a.score>b.score?enemy:b.score>a.score?ally:null;
 const winner=loser===ally?enemy:loser===enemy?ally:null;
 const exchanges=[[ally,enemy,a],[enemy,ally,b]];
 let damagePrevented=false;
 for(const [attacker,defender,result] of exchanges){
  for(const effect of result.effects){
   if(!effect.hit||effect.kind!=='Flinch')continue;
   const target=effect.self?attacker:defender;
   const preventsDamage=target===winner&&loser?.hp>0;
   effect.resolution=preventsDamage?battleName(target)+'’s attack damage was prevented.':battleName(target)+' had no attack damage to prevent.';
   damagePrevented||=preventsDamage;
  }
 }
 const outcome=damagePrevented?'Flinch prevented '+battleName(winner)+'’s attack damage.':
  loser?.hp>0?battleName(loser)+' lost 1 HP to '+battleName(winner)+'’s attack.':loser?'No HP lost from the attack.':'Tie. No HP lost from attacks.';
 if(loser?.hp>0&&!damagePrevented)loser.hp--;
 for(const [member,,result] of exchanges){
  let recovered=false;
  for(const effect of result.effects){
   if(!effect.hit||!effect.supported||effect.kind)continue;
   if(recovered)effect.resolution='This move already restored 1 HP.';
   else if(!member.hp)effect.resolution=battleName(member)+' fainted before it could recover.';
   else if(member.hp>=member.max)effect.resolution=battleName(member)+' was already at full HP.';
   else{
    member.hp++;
    recovered=true;
    effect.resolution=battleName(member)+' recovered 1 HP.';
    note(effect.resolution);
   }
  }
 }
 for(const member of participants)tickPoison(member,battleName);
 for(const [attacker,defender,result] of exchanges)applyConditions(result,attacker,defender,battleName);
 const health=participants.map((member,index)=>({...start[index],after:member.hp,max:member.max,effects:activeEffects(member)}));
 if(!ally.hp&&!state.team.some(member=>member.hp>0)){
  whiteout();
 }else if(!enemy.hp){
  const encounter=state.townBattle??here();
  const clearKey=state.townBattle?.key??state.location;
  gainKnockoutXP(ally,enemy);
  state.enemy.shift();
  if(!state.enemy.length){
   state.credits++;
   note('Earned 1 shop credit.');
  }
  if(state.enemy.length){
   const next=state.enemy[0];
   note(encounter.label+' sent out '+next.name+' ('+next.hp+'/'+next.max+' HP).');
  }
  else if(encounter.kind==='gym'){
   const rematch=state.cleared.has(clearKey);
   state.cleared.add(clearKey);
   finishEncounter((rematch?'Gym rematch won.':'Gym cleared.')+' Badge points: '+badgePoints()+'.','Battle won');
  }else if(encounter.kind==='wild'){
   state.revealedWild.delete(state.location);
   finishEncounter('Wild '+enemy.name+' defeated.','Battle won');
  }else{
   state.cleared.add(clearKey);
   finishEncounter(encounter.label+' defeated.','Battle won');
  }
 }
 const resolutions=new Set([a,b].flatMap(result=>result.effects.map(effect=>effect.resolution)));
 const events=state.log.slice(0,state.log.length-logStart).reverse().filter(message=>!resolutions.has(message));
 state.lastRound={sides:[a,b],outcome,health,events};
 pendingClashAnimation=state.lastRound;
 const describe=result=>result.name+' ('+rollBreakdown(result)+(result.red==null?'':'; red d6 '+result.red)+')';
 note(describe(a)+' vs '+describe(b)+'. '+outcome);
 render();
}
function compiledChip(member){
 const file=memberForm(member)?.file;
 return file?'<img class="compiled-chip-image" src="assets/chips/'+encodeURIComponent(file)+'" alt="'+escapeChip(member.name)+' chip" loading="lazy">':'';
}
function hp(member,showXP=false,card=null,sidebar=false,moves=''){
 const form=memberForm(member);
 const visuals=sidebar?compiledChip(member):card??(form?renderChip(form,member):'');
 const progress=showXP?visibleGrowth.get(member)??[]:[];
 const classes=progress.map(event=>event.kind).join(' ');
 const xp=member.xp??0,cost=xpToLevel(member),fraction=Math.min(1,xp/cost);
 const from=progress.find(event=>event.kind==='xp-gain')?.xpFrom??fraction;
 const xpBar=showXP?'<div class="xp-bar" role="progressbar" aria-label="'+escapeChip(member.name)+' XP" aria-valuemin="0" aria-valuemax="'+cost+'" aria-valuenow="'+Math.min(cost,xp)+'"><span class="xp-fill" style="--xp-from:'+from+';--xp-to:'+fraction+'"></span></div><small>'+uiSymbol('✧','XP','xp-symbol')+' '+xp+' / '+cost+'</small>':'';
 const condition=activeEffects(member).map(effectBadge).join('');
 const item=[member.equipment?.attach??member.heldItem,member.equipment?.berry].filter(Boolean)
  .map(name=>'<span class="card">'+escapeChip(name)+'</span>').join('');
 const status=condition||(moves?(member.hp>0?uiSymbol('—','No active status or effects','muted'):uiSymbol('×','Fainted')):'');
 const extras='<div class="party-card-extras">'+item+status+'</div>';
 const layout=sidebar?'<div class="party-card-layout"><div>'+visuals+(moves?extras:'')+'</div>'+(moves||extras)+'</div>':visuals;
 const name='<span class="pokemon-name"><strong>'+escapeChip(member.name)+'</strong>'+typeBadges([member.type,member.secondary],true)+'</span>';
 return '<div class="card monster-status '+classes+'">'+layout+'<div class="monster-detail"><div class="spread">'+name+'<small>Lv. '+member.level+'</small></div><meter aria-label="'+escapeChip(member.name)+' HP" min="0" max="'+member.max+'" value="'+member.hp+'"></meter><small>'+uiSymbol('♥','HP','hp-symbol')+' '+member.hp+' / '+member.max+'</small>'+xpBar+(sidebar?'':condition)+'</div></div>';
}
function battleSide(member,heading,isAlly,card=compiledChip(member)){
 const abilities=memberForm(member)?.abilities??[];
 return '<section class="battle-side'+(isAlly?' ally':'')+'"><h3>'+heading+'</h3><div class="battle-side-content"><div class="battle-chip-panel">'+hp(member,isAlly,card)+
  '<div class="battle-abilities"'+(abilities.length?' aria-label="Abilities"':' aria-hidden="true"')+'>'+abilities.map(ability=>chipIcon('ability-'+iconKey(ability),ability)).join('')+'</div>'+
  '</div></div></section>';
}
function wildMatchup(ally,wild){
 return '<div class="battle-matchup">'+battleSide(ally,'Your active Pokémon',true)+
  battleSide(wild,here().alpha?'α · Alpha Pokémon':'Wild Pokémon',false)+'</div>';
}
function trainerMatchup(location,ally,enemy,remaining){
 const total=trainerLineup(location).length;
 const card=renderTrainerCard(location,enemy,total-remaining,total);
 return '<div class="battle-matchup">'+battleSide(ally,'Your active Pokémon',true)+
  battleSide(enemy,'Opponent · '+remaining+' remaining',false,card)+'</div>';
}
