const optionsStorageKey='pokemon-masters-options-v1';
let gameOptions={};
try{
 const saved=JSON.parse(localStorage.getItem(optionsStorageKey));
 if(saved&&typeof saved==='object'&&!Array.isArray(saved))gameOptions=saved;
}catch{}

function applyGameOptions(){
 for(const [name,value] of Object.entries(gameOptions)){
  if(typeof value==='boolean')document.documentElement.setAttribute('data-option-'+name,String(value));
 }
 document.dispatchEvent(new Event('gameoptionschange'));
}

async function loadGameOptions(){
 const view=document.getElementById('options-view');
 if(!view)return;
 if(view.dataset.optionsSrc){
  try{
   const response=await fetch(view.dataset.optionsSrc,{cache:'no-cache'});
   if(!response.ok)throw Error('Options request failed');
   const page=new DOMParser().parseFromString(await response.text(),'text/html');
   const content=page.getElementById('options-view');
   if(!content?.querySelector('form'))throw Error('Options form missing');
   view.replaceChildren(...content.childNodes);
  }catch{
   view.querySelector('[role="status"]').textContent='Options could not be loaded.';
   return;
  }
 }
 const form=view.querySelector('form');
 if(!view.dataset.optionsSrc){
  for(const label of form.querySelectorAll('[data-guide-tip]'))label.title=label.dataset.guideTip;
 }
 const fields=[...form.querySelectorAll('input[type="checkbox"][name]')];
 const defaults=Object.fromEntries(fields.map(field=>[field.name,field.defaultChecked]));
 gameOptions=Object.fromEntries(fields.map(field=>[
  field.name,typeof gameOptions[field.name]==='boolean'?gameOptions[field.name]:defaults[field.name]
 ]));
 function update(){
  for(const field of fields)field.checked=gameOptions[field.name];
  applyGameOptions();
  try{localStorage.setItem(optionsStorageKey,JSON.stringify(gameOptions))}catch{}
 }
 form.addEventListener('change',event=>{
  if(!fields.includes(event.target))return;
  gameOptions[event.target.name]=event.target.checked;
  update();
 });
 form.addEventListener('reset',event=>{
  event.preventDefault();
  gameOptions={...defaults};
  update();
 });
 update();
}

void loadGameOptions();
