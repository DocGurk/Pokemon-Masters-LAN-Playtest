const dexPageSize=24;
const dexPages={pokedex:0,trainerdex:0};

function recordPokemon(member,owned=false){
 const id=member.formId??chipKey(member.name);
 if(!Object.hasOwn(tokenForms,id))return;
 if(owned||!Object.hasOwn(state.pokemonDex,id))state.pokemonDex[id]=owned?'owned':'seen';
}

function recordTrainerLineup(lineup){
 state.trainerDex[trainerLineupKey(lineup[0])]=true;
 for(const card of lineup)recordPokemon({name:card.pokemon});
}

function pokemonDexEntries(revealAll){
 const owned=new Set([...state.team,...state.box].map(member=>member.formId??chipKey(member.name)));
 const revealed=new Set([...state.revealedWild.values()].map(member=>member.formId??chipKey(member.name)));
 return Object.entries(tokenForms).flatMap(([id,form])=>{
  const status=owned.has(id)?'owned':state.pokemonDex[id]??(revealed.has(id)?'seen':null);
  if(!revealAll&&!status)return [];
  const filters={
   type:form.types,
   attack:form.moves.map(move=>move.type),
   tier:[tierOrder.has(form.tier)?form.tier:'Unranked'],
   discovery:[status==='owned'?'Caught':status==='seen'?'Seen only':'Undiscovered']
  };
  return [{form,status,filters,search:[form.name,form.id,tierLabel(form.tier),...form.types].join(' ')}];
 }).sort((a,b)=>a.form.id-b.form.id||a.form.name.localeCompare(b.form.name));
}

function trainerDexEntries(revealAll){
 const known=new Set([...Object.keys(state.trainerDex),...Object.values(state.trainerAssignments)]);
 for(const id of state.cleared){
  const node=locations[id];
  if(!node||!isTrainerSpace(node.kind))continue;
  const encounter=node.kind==='rival'?resolveRival({color:node.poolColor}):node;
  const lineup=encounter&&trainerLineup(encounter);
  if(lineup?.length)known.add(trainerLineupKey(lineup[0]));
 }
 return [...trainerCatalog].flatMap(([key,lineup])=>{
  if(!revealAll&&!known.has(key))return [];
  const {trainer,category,sheet}=lineup[0],tier=trainerEncounterTier(lineup[0]);
  const filters={
   type:lineup.flatMap(card=>card.types),
   attack:lineup.flatMap(card=>card.moves.map(entry=>entry.type??move(entry.name)?.[0])),
   tier:[tier??'Unranked'],
   group:[sheet]
  };
  return [{lineup,tier,filters,search:[trainer,category,sheet,tierLabel(tier),...lineup.map(card=>card.pokemon)].join(' ')}];
 }).sort((a,b)=>compareTiers(a.tier,b.tier)||a.lineup[0].trainer.localeCompare(b.lineup[0].trainer));
}

function dexTierBadge(tier){
 const color=Object.hasOwn(tierColors,tier)?tierColors[tier]:'#b4c3b9';
 return '<span class="dex-tier"><span aria-hidden="true" style="--tier-color:'+color+'"></span>'+escapeChip(tierLabel(tier))+'</span>';
}
function pokemonDexCard({form,status}){
 const source=form.file?'assets/chips/'+encodeURIComponent(form.file):'';
 const art=source?'<img loading="lazy" decoding="async" src="'+source+'" alt="'+escapeChip(form.name)+' chip">':'';
 return '<li class="card dex-card"><div class="dex-art">'+art+'</div><h3>'+
  escapeChip('#'+form.id+' '+form.name)+'</h3><div class="dex-types">'+typeBadges(form.types,true)+'</div><small>'+
  dexTierBadge(form.tier)+(status?' · '+(status==='owned'?'Caught':'Seen'):'')+'</small></li>';
}

function trainerDexCard({lineup,tier}){
 const {trainer,gym_rank,sheet,file,pokemon}=lineup[0];
 const source=file?'assets/trainers/'+file.split('/').map(encodeURIComponent).join('/'):'';
 const art=source?'<img loading="lazy" decoding="async" src="'+source+'" alt="'+escapeChip(trainer+' / '+pokemon+' card')+'">':'';
 const members=lineup.map(card=>'<li>'+escapeChip(card.pokemon)+' <small>Lv. '+escapeChip(card.level)+'</small></li>').join('');
 return '<li class="card dex-card"><div class="dex-art">'+art+'</div><h3>'+escapeChip(trainer)+'</h3><small>'+
  dexTierBadge(tier)+'</small><small>'+escapeChip(sheet+(gym_rank?' · Rank '+gym_rank:''))+
  '</small><ol class="dex-lineup">'+members+'</ol></li>';
}

function renderDex(view){
 const pokemon=view==='pokedex';
 const revealAll=gameOptions['reveal-dex']===true;
 const query=get(view+'-search').value.trim().toLowerCase();
 const available=pokemon?pokemonDexEntries(revealAll):trainerDexEntries(revealAll);
 if(pokemon&&get('pokedex-sort').value==='tier')available.sort((a,b)=>compareTiers(a.filters.tier[0],b.filters.tier[0]));
 const selected=[];
 for(const field of get(view+'-filters').querySelectorAll('select[name]')){
  const tierFilter=field.name==='tier';
  const values=[...new Set(available.flatMap(entry=>entry.filters[field.name]))]
   .filter(value=>value&&value!=='-').sort(tierFilter?compareTiers:(a,b)=>a.localeCompare(b));
  const value=field.value;
  const signature=JSON.stringify(values);
  if(field.dataset.choices!==signature){
   field.replaceChildren(new Option('All',''),...values.map(option=>new Option(tierFilter?tierLabel(option):option,option)));
   field.dataset.choices=signature;
   field.value=values.includes(value)?value:'';
  }
  if(field.value)selected.push([field.name,field.value]);
 }
 const entries=available.filter(entry=>entry.search.toLowerCase().includes(query)&&
  selected.every(([name,value])=>entry.filters[name].includes(value)));
 const pageCount=Math.max(1,Math.ceil(entries.length/dexPageSize));
 const page=dexPages[view]=Math.min(pageCount-1,dexPages[view]);
 const start=page*dexPageSize;
 get(view+'-entries').innerHTML=entries.slice(start,start+dexPageSize).map(pokemon?pokemonDexCard:trainerDexCard).join('');
 get(view+'-status').textContent=entries.length
  ?(start+1)+'–'+Math.min(start+dexPageSize,entries.length)+' of '+entries.length
  :query||selected.length?'No matching entries.':pokemon?'Encounter Pokémon to add them to the Pokédex.':'Preview trainer lineups to add them to the Trainerdex.';
 get(view+'-prev').disabled=page===0;
 get(view+'-next').disabled=page===pageCount-1;
}

for(const view of ['pokedex','trainerdex']){
 const filters=get(view+'-filters');
 const update=()=>{
  dexPages[view]=0;
  renderDex(view);
 };
 get(view+'-search').oninput=update;
 filters.onchange=update;
 filters.onsubmit=event=>event.preventDefault();
 filters.onreset=event=>{
  event.preventDefault();
  for(const field of filters.querySelectorAll('input,select'))field.value='';
  update();
 };
 for(const [suffix,delta] of [['-prev',-1],['-next',1]]){
  const button=get(view+suffix);
  button.onclick=()=>{
   dexPages[view]+=delta;
   renderDex(view);
   if(button.disabled)get(view+'-search').focus();
  };
 }
}
document.addEventListener('gameoptionschange',()=>{
 if(state&&(gameView==='pokedex'||gameView==='trainerdex'))renderDex(gameView);
});
