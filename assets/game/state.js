const partyLimit=6;
const get=id=>document.getElementById(id);
const roll=sides=>1+Math.floor(Math.random()*sides);
const pick=list=>list[roll(list.length)-1];
const trainerColors=['#edcc86','#a0d8dd','#f5a6bf','#b2d993'];
let trainers=[],currentTrainer=0,state,gameView="overworld";
let mandatoryStops=false;
function newTrainer(){
 return {location:'camp',cleared:new Set(),events:{},eventDecks:{},revealedWild:new Map(),trainerVisits:{},trainerAssignments:{},pokemonDex:{},trainerDex:{},team:[],box:[],credits:3,active:0,enemy:[],bag:{Potion:2,'Great Ball':1},log:[],phase:'choose',movement:null};
}
function selectTrainer(index){
 currentTrainer=index;
 state=trainers[index];
 lastMapPosition=undefined;
 if(state.phase==='lost')whiteout();
 gameView=encounterView()??'overworld';
 render();
}
function note(message){state.log.unshift(message)}
