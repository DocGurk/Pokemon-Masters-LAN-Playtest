// Color order and Gym ranks follow the Team Progression worksheet.
const encounterTierNames=Object.freeze(['Pink','Green','Blue','Yellow','Red','Purple','Orange']);
const gymTierByRank=Object.freeze(['Pink','Green','Blue','Yellow','Yellow','Red','Purple','Purple']);
const tierColors=Object.freeze({
 Pink:'#ea829b',Green:'#73b78a',Blue:'#6486ed',Yellow:'#ebc558',Red:'#e55d65',
 Purple:'#a477cd',Orange:'#e89840',Mega:'#b799ed',Legendary:'#e1bd6b'
});
const tierOrder=new Map([...encounterTierNames,'Mega','Legendary'].map((tier,index)=>[tier,index]));

function compareTiers(a,b){
 return (tierOrder.get(a)??tierOrder.size)-(tierOrder.get(b)??tierOrder.size)||
  String(a??'').localeCompare(String(b??''));
}

function tierLabel(tier){
 const rank=encounterTierNames.indexOf(tier)+1;
 if(rank)return 'Tier '+rank+' · '+tier;
 return tierOrder.has(tier)?tier:'Unranked';
}

function trainerEncounterTier(card){
 if(encounterTierNames.includes(card.category))return card.category;
 if(card.sheet==='Gym Leaders')return gymTierByRank[card.gym_rank-1]??null;
 if(card.sheet==='Elite 4'||card.sheet==='Champion')return 'Orange';
 return null;
}
