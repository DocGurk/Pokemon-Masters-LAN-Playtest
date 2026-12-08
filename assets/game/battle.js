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
 if(state.phase==='fight')heal();
 for(const member of [...state.team,...state.enemy]){
  delete member.flinch;
  if(member.condition?.kind==='Trap')delete member.condition;
 }
 state.enemy=[];
 delete state.townBattle;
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
function continueBattleResult(){
 state.phase=state.battleResult.returnPhase??'done';
 delete state.battleResult;
 gameView='overworld';
 render();
}
function catchWild(ball){
 if(here().kind!=='wild'||!['ready','fight'].includes(state.phase)||isTrapped()||needsReplacement())return;
 if(ball&&state.bag['Great Ball']===0)return;
 if(ball)state.bag['Great Ball']--;
 const die=roll(6),total=die+(ball?2:0),wild=state.wild;
 const caught=wild.catchTarget!==null&&total>=wild.catchTarget;
 const boxed=state.team.length>=partyLimit;
 if(caught){
  wild.hp=wild.max;
  delete wild.condition;
  delete wild.flinch;
  (boxed?state.box:state.team).push(wild);
 }
 state.revealedWild.delete(state.location);
 finishEncounter((ball?'Great Ball':'Catch roll')+' · '+die+(ball?' + 2':'')+' vs '+wild.catchTarget+'+ · '+wild.name+(caught?(boxed?' was sent to the Pokémon Box.':' joined your team.'):' escaped.'),caught?'Pokémon caught':'Pokémon escaped');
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
 const {name,formId,type,secondary,moves,catchTarget}=creature(target.pokemonKey,member.level);
 Object.assign(member,{name,formId,type,secondary,moves,catchTarget});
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
function heal(){for(const member of state.team){member.hp=member.max;delete member.condition;delete member.flinch}}
function fight(townBattle){
 if(townBattle){
  if(!canRoll()||state.cleared.has(townBattle.key))return;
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
const conditionNames={burn:'Burn',poison:'Poison',sleep:'Sleep',freeze:'Freeze',paralyze:'Paralysis',confuse:'Confusion',flinch:'Flinch',trap:'Trap'};
const needsReplacement=()=>state.phase==='fight'&&!state.team[state.active]?.hp;
function isTrapped(){
 return state.phase==='fight'&&!needsReplacement()&&state.team[state.active]?.condition?.kind==='Trap';
}
function switchParty(index){
 if(index===state.active||!state.team[index]?.hp||isTrapped())return;
 state.active=index;
 note(state.team[index].name+' is now active.');
 render();
}
function parseEffect(text){
 const match=/^(burn|poison|sleep|freeze|paralyze|confuse|flinch|trap)\b/i.exec(text);
 return {text,kind:match?conditionNames[match[1].toLowerCase()]:null,
  threshold:Number(/(\d+)\+/.exec(text)?.[1])||null,
  duration:Number(/\((\d+)\)/.exec(text)?.[1])||null,self:/\bself\b/i.test(text)};
}
function prepareTurn(member){
 const flinch=member.flinch;
 delete member.flinch;
 const condition=member.condition;
 if(flinch)return 'flinched';
 if(!condition)return '';
 const {kind}=condition;
 if((kind==='Sleep'||kind==='Freeze')&&roll(6)<4)return kind==='Sleep'?'is asleep':'is frozen';
 if(kind==='Sleep'||kind==='Freeze'){
  delete member.condition;
  note(member.name+(kind==='Sleep'?' woke up.':' thawed out.'));
 }
 if(kind==='Paralysis'&&roll(6)<=2)return 'is fully paralyzed';
 if(kind==='Confusion'){
  if(--condition.duration<=0)delete member.condition;
  if(roll(6)<=2){member.hp--;return 'hurt itself in confusion'}
 }
 if(kind==='Trap'&&--condition.duration<=0)delete member.condition;
 return '';
}
function applyConditions(result,attacker,defender){
 for(const effect of result.effects){
  if(!effect.hit||!effect.kind)continue;
  const target=effect.self?attacker:defender;
  if(!target.hp)continue;
  if(effect.kind==='Flinch')target.flinch=true;
  else if(!target.condition)target.condition={kind:effect.kind,duration:effect.duration??(effect.kind==='Trap'?1:2)};
  else continue;
  note(target.name+' gained '+effect.kind+'.');
 }
}
function attack(name,attacker,target){
 const [type,power,dice,bonuses]=move(name,attacker);
 const blocked=prepareTurn(attacker);
 if(blocked)return {name,pokemon:attacker.name,blocked,score:-Infinity,effects:[]};
 const diceRolls=dice.split(/;\s*/).flatMap(group=>{
  const [count,sides]=group.split('D').map(Number);
  return Array.from({length:count},()=>roll(sides));
 });
 const diceTotal=diceRolls.reduce((a,b)=>a+b,0);
 const mod=effectiveness(type,target);
 const parsed=bonuses.map(parseEffect);
 const red=parsed.some(effect=>effect.threshold!==null)?roll(6):null;
 const effects=parsed.map(effect=>({...effect,target:effect.threshold,
  hit:effect.threshold===null||red>=effect.threshold,supported:Boolean(effect.kind)||/^Recover on /i.test(effect.text)}));
 const burn=attacker.condition?.kind==='Burn'?1:0;
 return {name,pokemon:attacker.name,dice,diceRolls,diceTotal,power:power-burn,level:attacker.level,mod,red,effects,
  score:diceTotal+power-burn+attacker.level+mod,recover:effects.some(effect=>/^Recover on /i.test(effect.text)&&effect.hit)};
}
const signed=value=>value<0?'− '+Math.abs(value):'+ '+value;
function rollBreakdown(result){
 if(result.blocked)return result.blocked;
 return result.dice+' ['+result.diceRolls.join(', ')+'] '+signed(result.power)+' power '+signed(result.level)+' level '+signed(result.mod)+' type = '+result.score;
}
function renderRound(){
 const round=state.lastRound;
 get('last-round').innerHTML=round
  ?'<h3>Last battle roll</h3><div class="round-grid">'+round.sides.map(result=>{
   const effects=result.effects.map(effect=>'<small>'+escapeChip(effect.text)+' · '+(effect.target===null&&!effect.supported?'reference':effect.hit?(effect.supported?'passed':'passed · preview'):'missed')+'</small>').join('<br>');
   return '<div class="card round-card"><h3>'+escapeChip(result.pokemon)+' · '+escapeChip(result.name)+'</h3><p>'+escapeChip(rollBreakdown(result))+'</p><p class="red-die">Red d6 · '+escapeChip(result.red??'—')+'</p>'+effects+'</div>';
  }).join('')+'</div><p class="round-outcome">'+escapeChip(round.outcome)+'</p>'
  :'';
}

function duel(name){
 if(state.phase!=='fight'||needsReplacement())return;
 const ally=state.team[state.active],enemy=state.enemy[0],reply=pick(enemy.moves);
 const a=attack(name,ally,enemy),b=attack(reply,enemy,ally);
 const outcome=a.score>b.score?enemy.name+' loses 1 HP.':b.score>a.score?ally.name+' loses 1 HP.':'Tie. No damage.';
 if(a.score>b.score&&enemy.hp>0)enemy.hp--;
 if(b.score>a.score&&ally.hp>0)ally.hp--;
 state.lastRound={sides:[a,b],outcome};
 const describe=result=>result.name+' ('+rollBreakdown(result)+(result.red===null?'':'; red d6 '+result.red)+')';
 note(describe(a)+' vs '+describe(b)+'. '+outcome);
 for(const [member,result] of [[ally,a],[enemy,b]]){
  if(result.recover&&member.hp>0&&member.hp<member.max){member.hp++;note(member.name+' recovered 1 HP.')}
 }
 for(const member of [ally,enemy]){
  if(member.hp>0&&member.condition?.kind==='Poison'){
   member.hp--;
   note(member.name+' lost 1 HP to Poison.');
  }
 }
 if(ally.hp&&enemy.hp){
  applyConditions(a,ally,enemy);
  applyConditions(b,enemy,ally);
 }
 if(!ally.hp&&!state.team.some(member=>member.hp>0)){
  whiteout();
  render();
  return;
 }
 if(!enemy.hp){
  const encounter=state.townBattle??here();
  const clearKey=state.townBattle?.key??state.location;
  gainKnockoutXP(ally,enemy);
  state.enemy.shift();
  if(!state.enemy.length){
   state.credits++;
   note('Earned 1 shop credit.');
  }
  if(state.enemy.length)note(encounter.label+' sent out '+state.enemy[0].name+'.');
  else if(encounter.kind==='gym'){
   state.cleared.add(clearKey);
   finishEncounter('Gym cleared. Badge points: '+badgePoints()+'.','Battle won');
  }else if(encounter.kind==='wild'){
   state.revealedWild.delete(state.location);
   finishEncounter('Wild '+enemy.name+' defeated.','Battle won');
  }else{
   state.cleared.add(clearKey);
   finishEncounter(encounter.label+' defeated.','Battle won');
  }
 }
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
 const xpBar=showXP?'<div class="xp-bar" role="progressbar" aria-label="'+escapeChip(member.name)+' XP" aria-valuemin="0" aria-valuemax="'+cost+'" aria-valuenow="'+Math.min(cost,xp)+'"><span class="xp-fill" style="--xp-from:'+from+';--xp-to:'+fraction+'"></span></div><small>'+xp+' / '+cost+' XP</small>':'';
 const condition=[member.condition?.kind,member.flinch?'Flinch':null].filter(Boolean)
  .map(label=>'<span class="condition">'+escapeChip(label)+'</span>').join('');
 const item=[member.equipment?.attach??member.heldItem,member.equipment?.berry].filter(Boolean)
  .map(name=>'<span class="card">'+escapeChip(name)+'</span>').join('');
 const extras='<div class="party-card-extras">'+item+condition+'</div>';
 const layout=sidebar?'<div class="party-card-layout"><div>'+visuals+(moves?extras:'')+'</div>'+(moves||extras)+'</div>':visuals;
 return '<div class="card monster-status '+classes+'">'+layout+'<div class="monster-detail"><div class="spread"><strong>'+escapeChip(member.name)+'</strong><small>Lv. '+member.level+'</small></div><meter aria-label="'+escapeChip(member.name)+' HP" min="0" max="'+member.max+'" value="'+member.hp+'"></meter><small>'+member.hp+' / '+member.max+' HP</small>'+xpBar+(sidebar?'':condition)+'</div></div>';
}
function battleSide(member,heading,isAlly,card=compiledChip(member)){
 const abilities=memberForm(member)?.abilities??[];
 return '<section class="battle-side'+(isAlly?' ally':'')+'"><h3>'+heading+'</h3>'+hp(member,isAlly,card)+
  (abilities.length?'<div class="battle-abilities" aria-label="Abilities">'+abilities.map(ability=>'<span>'+escapeChip(ability)+'</span>').join('')+'</div>':'')+
  '</section>';
}
function wildMatchup(ally,wild){
 return '<div class="battle-matchup">'+battleSide(ally,'Your active Pokémon',true)+
  battleSide(wild,'Wild Pokémon',false)+'</div>';
}
function trainerMatchup(location,ally,enemy,remaining){
 const total=trainerLineup(location).length;
 const card=renderTrainerCard(location,enemy,total-remaining,total);
 return '<div class="battle-matchup">'+battleSide(ally,'Your active Pokémon',true)+
  battleSide(enemy,'Opponent · '+remaining+' remaining',false,card)+'</div>';
}
