const equipmentCards={
 attach:['Amulet Coin','Air Balloon','Black Sludge','Exp. Share','Expert Belt','HP Up','Leftovers','Flame Orb','Toxic Orb','Binding Band','Life Orb','Assault Vest','Berry Juice','Eject Button','Protein','Metronome','Quick Claw','Choice Band','Covert Cloak',"King's Rock",'Big Root','Eviolite','Lagging Tail','Focus Sash'],
 berry:['Oran Berry','Sitrus Berry','Salac Berry','Lum Berry','Enigma Berry','Aguav Berry','Ganlon Berry','Liechi Berry','Leppa Berry','Pinap Berry','Razz Berry','Type Berries']
};
const equipmentLabels={attach:'Attach card',berry:'Berry card'};
let equipmentSlot='attach',equipmentMember=null;
function openFacility(title,build){
 const dialog=get('facility'),content=get('facility-content');
 get('facility-title').textContent=title;
 function refresh(){
  content.replaceChildren();
  let actionIndex=0;
  const text=(tag,value)=>{
   const element=document.createElement(tag);
   element.textContent=value;
   content.append(element);
  };
  const button=(label,run,disabled=false,icon)=>{
   const element=document.createElement('button');
   element.type='button';
   element.className='secondary';
   element.textContent=label;
   if(icon)element.dataset.uiIcon=icon;
   element.disabled=disabled;
   if(!disabled)labelShortcut(element,actionKeys[actionIndex++]);
   element.onclick=()=>{run();render();refresh();get('facility-title').focus()};
   content.append(element);
  };
  build(text,button);
 }
 refresh();
 dialog.showModal();
}
function openBox(){
 get('facility-title').dataset.uiIcon='box';
 openFacility('Pokémon Box',(text,button)=>{
  const {team,box}=state;
  text('h3','Party · '+team.length+'/'+partyLimit);
  for(const [index,member] of team.entries()){
   button('Deposit '+member.name,()=>{
    box.push(...team.splice(index,1));
    if(index===state.active)state.active=0;
    else if(index<state.active)state.active--;
   },team.length<=1,'download');
  }
  text('h3','Box · '+box.length+' stored');
  if(team.length===partyLimit&&box.length)text('p','Deposit a Pokémon to make room.');
  for(const [index,member] of box.entries()){
   button('Withdraw '+member.name,()=>team.push(...box.splice(index,1)),team.length>=partyLimit,'upload');
  }
 });
}
function openShop(settlement){
 get('facility-title').dataset.uiIcon='shop';
 const stock=settlement.celadon
  ?[['Potion',1,1,0],['Great Ball',1,2,0],['Potion',3,2,0],['Great Ball',3,3,0]]
  :[['Potion',1,1,0],['Great Ball',1,2,1],['Great Ball',3,5,2]];
 stock.push(['Oran Berry',1,1,0],['Air Balloon',1,2,0],['Sitrus Berry',1,2,1],['Leftovers',1,3,1]);
 openFacility(settlement.celadon?'Celadon Department Store':settlement.name+' Poké Mart',(text,button)=>{
  const points=badgePoints();
  text('p',state.credits+' shop credits · '+points+' badge points. Earn 1 credit per battle win.');
  for(const [item,count,price,required] of stock){
   const locked=points<required;
   button(count+' × '+item+' · '+price+' credits'+(locked?' · Requires '+required+' badge '+(required===1?'point':'points'):''),
    ()=>{
     state.credits-=price;
     state.bag[item]=(state.bag[item]??0)+count;
     note('Bought '+count+' × '+item+'.');
    },locked||state.credits<price,'shop');
  }
 });
}
function setEquipment(index,slot,item){
 const member=state.team[index];
 if(state.phase==='fight'||!member||!Object.hasOwn(equipmentCards,slot))return;
 const previous=member.equipment?.[slot];
 if(item===previous||(!item&&!previous))return;
 if(item&&(!equipmentCards[slot].includes(item)||!(state.bag[item]>0)))return;
 member.equipment??={};
 if(previous)state.bag[previous]=(state.bag[previous]??0)+1;
 if(item){
  state.bag[item]--;
  member.equipment[slot]=item;
 }else delete member.equipment[slot];
 note(item?member.name+' equipped '+item+'.':member.name+' returned '+previous+' to the bag.');
 render();
 get('equipment-card-choice')?.focus();
}
function renderTeamEquipment(){
 const {team,active,bag,phase}=state;
 for(const slot of Object.keys(equipmentLabels))get(slot+'-cards-tab').setAttribute('aria-pressed',String(slot===equipmentSlot));
 const panel=get('team-equipment');
 const index=team[equipmentMember??active]?equipmentMember??active:0;
 const member=team[index];
 if(!member){
  panel.textContent='Choose a starter to equip cards.';
  return;
 }
 const equipped=member.equipment?.[equipmentSlot];
 const targets=team.map((target,i)=>'<option value="'+i+'"'+(i===index?' selected':'')+'>'+escapeChip(target.name)+' · Slot '+(i+1)+'</option>').join('');
 const cards=equipmentCards[equipmentSlot].filter(item=>item===equipped||bag[item]>0);
 const choices=cards.map(item=>'<option value="'+escapeChip(item)+'"'+(item===equipped?' selected':'')+'>'+escapeChip(item)+(item===equipped?' · Equipped':' · '+bag[item]+' in bag')+'</option>').join('');
 panel.innerHTML='<label>Pokémon<select id="equipment-member-choice">'+targets+'</select></label>'+
  '<label>'+equipmentLabels[equipmentSlot]+'<select id="equipment-card-choice"'+(phase==='fight'||!cards.length?' disabled':'')+'><option value="">None</option>'+choices+'</select></label>'+
  (phase==='fight'?'<p class="muted">Equipment can be changed outside battle.</p>':!cards.length?'<p class="muted">No '+equipmentLabels[equipmentSlot].toLowerCase()+'s in the bag.</p>':'');
 get('equipment-member-choice').onchange=event=>{
  equipmentMember=Number(event.target.value);
  renderTeamEquipment();
  get('equipment-member-choice').focus();
 };
 get('equipment-card-choice').onchange=event=>setEquipment(index,equipmentSlot,event.target.value);
}
function moveRollStats(member,name,target){
 const entry=move(name,member);
 if(!entry)return null;
 const [type,power,dice,effects=[]]=entry;
 if(!validMove({power,dice}))return null;
 const reference=moveReference[moveKey(name)];
 const matches=reference?.dice===dice&&reference.power===power&&
  [reference.expected,reference.minimum,reference.maximum].every(Number.isFinite);
 const groups=matches?[]:dice.split(/;\s*/).map(group=>group.split('D').map(Number));
 const minimum=matches?reference.minimum:power+groups.reduce((sum,[count])=>sum+count,0);
 const maximum=matches?reference.maximum:power+groups.reduce((sum,[count,sides])=>sum+count*sides,0);
 const burn=member.condition?.kind==='Burn'?1:0;
 const matchup=target?effectiveness(type,target):0;
 const modifier=member.level-burn+matchup;
 const expected=(matches?reference.expected:(minimum+maximum)/2)+modifier;
 return {type,power,dice,effects,burn,matchup,minimum:minimum+modifier,maximum:maximum+modifier,expected};
}
function renderMemberMoves(member){
 const rows=member.moves.map(name=>{
  const stats=moveRollStats(member,name);
  if(!stats)return '<tr><th scope="row">'+escapeChip(name)+'</th><td colspan="3">Move data unavailable</td></tr>';
  const {type,power,dice,effects,minimum,maximum,expected}=stats;
  const explanation='<span class="move-roll-label">'+escapeChip(dice)+' · '+chipIcon('power','Power','','',true)+' '+escapeChip(power)+'</span>'+
   effects.map(effect=>{
    const [key]=chipEffects[effect]??[];
    return '<span class="move-effect-label">'+(key?chipIcon(key,effect):'')+escapeChip(effect)+'</span>';
   }).join('');
  return '<tr><th scope="row"><span class="move-name-label">'+chipIcon('type-'+iconKey(type),type,'','',true)+escapeChip(name)+'</span></th>'+
   '<td class="roll-number">'+escapeChip(expected)+'</td><td class="roll-number">'+escapeChip(minimum)+'–'+escapeChip(maximum)+'</td><td>'+explanation+'</td></tr>';
 }).join('');
 return '<details class="move-details" open><summary>Moves</summary>'+
  '<p class="muted">Neutral attack rolls include level and current Burn. Range is the lowest to highest roll.</p>'+
  '<table class="move-table"><thead><tr><th scope="col">Move</th><th scope="col" data-ui-icon="ev">EV</th><th scope="col" data-ui-icon="roll-range">Roll range</th><th scope="col">Explanation</th></tr></thead><tbody>'+rows+'</tbody></table></details>';
}
function renderParties(){
 const members=state.team.map((member,index)=>({member,index}));
 const active=members[state.active];
 const ordered=active?[active,...members.filter(entry=>entry!==active)]:members;
 for(const [container,manage] of [[get('party'),false],[get('managed-party'),true]]){
  container.innerHTML=ordered.map(({member,index})=>{
   const current=index===state.active;
   const disabled=current||!member.hp||isTrapped();
   const switchIcon=!member.hp?'close':current?'confirm':'switch';
   const switchButton='<button class="secondary" type="button" data-ui-icon="'+switchIcon+'" data-party-index="'+index+'"'+(disabled?' disabled':'')+'>'+(current&&member.hp?'Active':member.hp?'Set active':'Fainted')+'</button>';
   const moves=manage?renderMemberMoves(member):'';
   return '<div class="party-entry'+(!manage&&!current?' bench':'')+'">'+hp(member,true,null,true,moves)+switchButton+'</div>';
  }).join('')||'<p class="muted">Pick a starter to fill your first team slot.</p>';
  for(const button of container.querySelectorAll('[data-party-index]')){
   const index=Number(button.dataset.partyIndex);
   button.onclick=()=>switchParty(index);
   if(!button.disabled)labelShortcut(button,'shift+'+(index+1));
  }
 }
 renderTeamEquipment();
 get('team-box').hidden=!canRoll()||!settlements.get(state.location)?.facilities.has('box');
}
get('team-box').onclick=openBox;
for(const slot of Object.keys(equipmentLabels))get(slot+'-cards-tab').onclick=()=>{
 equipmentSlot=slot;
 renderTeamEquipment();
};
get('open-inventory').onclick=()=>get('inventory').showModal();
const teamSnapshotPrefix='pokemon-masters-team-v1:';
const unsavedTeamSnapshots=new Map();
function readTeamSnapshots(){
 const snapshots=new Map(unsavedTeamSnapshots);
 try{
  for(let i=0;i<localStorage.length;i++){
   const key=localStorage.key(i);
   if(!key?.startsWith(teamSnapshotPrefix))continue;
   try{
    const snapshot=JSON.parse(localStorage.getItem(key));
    if(snapshot?.version===1&&typeof snapshot.savedAt==='string'&&snapshot.location&&Array.isArray(snapshot.team)){
     snapshots.set(key,snapshot);
    }
   }catch{}
  }
 }catch{}
 return [...snapshots.values()].sort((a,b)=>b.savedAt.localeCompare(a.savedAt));
}
function downloadTeamSnapshot(snapshot){
 const blob=new Blob([JSON.stringify(snapshot,null,2)+'\n'],{type:'application/json'});
 const url=URL.createObjectURL(blob);
 const link=document.createElement('a');
 link.href=url;
 link.download='pokemon-masters-trainer-'+snapshot.trainer+'-'+snapshot.savedAt.replace(/[:.]/g,'-')+'.json';
 link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function renderTeamSnapshots(){
 const list=get('snapshot-list');
 const teamSnapshots=readTeamSnapshots();
 list.replaceChildren();
 for(const [index,snapshot] of teamSnapshots.entries()){
  const item=document.createElement('li');
  const summary=document.createElement('span');
  const location=snapshot.location;
  const members=snapshot.team.map((member,i)=>member.name+' Lv. '+member.level+(i===snapshot.active?' (active)':''));
  summary.textContent='Trainer '+snapshot.trainer+' · '+new Date(snapshot.savedAt).toLocaleString()+
   ' · '+location.name+' ('+location.layer+') · '+members.join(', ')+' ';
  const download=document.createElement('button');
  download.type='button';
  download.className='secondary';
  download.textContent='Download JSON';
  download.onclick=()=>downloadTeamSnapshot(snapshot);
  labelShortcut(download,actionKeys[index]);
  item.append(summary,download);
  list.append(item);
 }
 if(!teamSnapshots.length){
  const empty=document.createElement('li');
  empty.textContent='No team snapshots saved yet.';
  list.append(empty);
 }
}
get('open-snapshots').onclick=()=>{
 renderTeamSnapshots();
 get('snapshots').showModal();
};
function saveTeamSnapshot(){
 if(!state.team.length)return;
 const snapshot={
  version:1,savedAt:new Date().toISOString(),trainer:currentTrainer+1,
  location:{id:state.location,name:settlements.get(state.location)?.name??spaceLabel(here()),layer:layerOf(here())},
  active:state.active,team:structuredClone(state.team)
 };
 const key=teamSnapshotPrefix+snapshot.savedAt+':'+crypto.getRandomValues(new Uint32Array(2)).join('-');
 try{
  localStorage.setItem(key,JSON.stringify(snapshot));
 }catch{
  unsavedTeamSnapshots.set(key,snapshot);
  get('snapshot-status').textContent='Browser storage is unavailable or full. Download the snapshot to keep a copy.';
 }
 if(get('snapshots').open)renderTeamSnapshots();
}
