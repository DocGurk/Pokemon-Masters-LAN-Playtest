async function loadGuide(){
 const view=document.getElementById('guide-view');
 if(!view)return;
 if(view.dataset.guideSrc){
  try{
   const response=await fetch(view.dataset.guideSrc,{cache:'no-cache'});
   if(!response.ok)throw Error('Guide request failed');
   const page=new DOMParser().parseFromString(await response.text(),'text/html');
   const content=page.getElementById('guide-view');
   if(!content?.querySelector('#guide-glossary'))throw Error('Guide content missing');
   view.replaceChildren(...content.childNodes);
  }catch{
   const status=view.querySelector('[role="status"]');
   status.textContent='The guide could not be loaded. ';
   const link=document.createElement('a');
   link.href=view.dataset.guideSrc;
   link.textContent='Open the guide directly';
   status.append(link);
   return;
  }
 }
 initializeGuide(view.querySelector('#guide-glossary'));
}

function initializeGuide(glossary){
 const guideDefinitions=new Map();
 const guideSymbols=new Map();
 for(const label of glossary.querySelectorAll('dt')){
  const description=label.nextElementSibling;
  if(description?.tagName!=='DD')continue;
  const keys=[label.textContent,...(label.dataset.aliases??'').split('|')];
  for(const key of keys.map(value=>value.trim().toLowerCase()).filter(Boolean)){
   guideDefinitions.set(key,description.textContent.trim());
   if(label.dataset.symbol||label.dataset.icon||label.dataset.uiIcon){
    guideSymbols.set(key,{glyph:label.dataset.symbol,icon:label.dataset.icon,uiIcon:label.dataset.uiIcon});
   }
  }
  if(label.dataset.symbol||(label.dataset.icon&&typeof chipIcon==='function')){
   const badge=document.createElement('span');
   badge.className='guide-tooltip-symbol';
   badge.setAttribute('aria-hidden','true');
   if(label.dataset.icon&&typeof chipIcon==='function')badge.innerHTML=chipIcon(label.dataset.icon,label.textContent);
   else badge.textContent=label.dataset.symbol;
   label.prepend(badge,' ');
  }
 }
 for(const image of document.querySelectorAll('.guide-anatomy-art img')){
  const hideMissingArtwork=()=>{image.closest('figure').hidden=true};
  image.addEventListener('error',hideMissingArtwork);
  if(image.complete&&!image.naturalWidth)hideMissingArtwork();
 }
 for(const pin of document.querySelectorAll('.guide-anatomy-pin')){
  const entry=document.getElementById(pin.hash.slice(1));
  const explanation=entry?.querySelector('p');
  if(explanation){
   pin.dataset.guideTip=explanation.textContent.trim();
   pin.dataset.guideSymbol=pin.textContent.trim();
  }
 }
 for(const icon of document.querySelectorAll('.guide-icon-key dt')){
  const label=icon.nextElementSibling;
  if(!label)continue;
  icon.dataset.guideTerm=label.textContent.trim();
  if(!icon.dataset.uiIcon)icon.dataset.guideSymbol=icon.textContent.trim();
  icon.tabIndex=0;
 }
 const guidePattern = new RegExp(
  '(?<![\\p{L}\\p{N}])(?:'+[...guideDefinitions.keys()].sort((a,b)=>b.length-a.length)
   .map(term=>term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+'|\\d*d\\d+|\\d+\\+)(?![\\p{L}\\p{N}])','giu'
 );
 function guideDefinitionFor(term){
  const dice=/^(\d*)d(\d+)$/i.exec(term);
  if(dice){
   const count=Number(dice[1]||1);
   return 'Roll '+count+' '+dice[2]+'-sided '+(count===1?'die.':'dice and add the results.');
  }
  if(/^\d+\+$/.test(term))return 'The roll must be '+term.slice(0,-1)+' or higher.';
  return guideDefinitions.get(term.toLowerCase());
 }
 const guideSkip = '[data-guide-skip],.guide-keyword,.chip-icon,.ui-symbol,.info-badge,kbd,script,style,input,textarea,select,option,svg,[contenteditable]';
 function annotateGuideTerms(root){
  function mark(text){
   const parent=text.parentElement;
   if(!parent?.closest('main,dialog')||parent.closest(guideSkip))return;
   const matches=[...text.data.matchAll(guidePattern)];
   if(!matches.length)return;
   const fragment=document.createDocumentFragment();
   let end=0;
   for(const match of matches){
    fragment.append(text.data.slice(end,match.index));
    const keyword=document.createElement('strong');
    keyword.className='guide-keyword';
    keyword.textContent=match[0];
    if(!parent.closest('button,a,summary,label'))keyword.tabIndex=0;
    fragment.append(keyword);
    end=match.index+match[0].length;
   }
   fragment.append(text.data.slice(end));
   text.replaceWith(fragment);
  }
  if(root.nodeType===Node.TEXT_NODE){mark(root);return}
  if(root.nodeType!==Node.ELEMENT_NODE||root.closest(guideSkip))return;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const nodes=[];
  while(walker.nextNode())nodes.push(walker.currentNode);
  nodes.forEach(mark);
 }

 const guideTooltip=document.createElement('div');
 guideTooltip.id='guide-tooltip';
 guideTooltip.className='guide-tooltip';
 guideTooltip.dataset.guideSkip='';
 guideTooltip.setAttribute('role','tooltip');
 guideTooltip.hidden=true;
 document.body.append(guideTooltip);
 let hoverKeyword=null, focusKeyword=null, described=null;
 function positionGuideTooltip(){
  if(!described?.isConnected||!described.getClientRects().length){
   guideTooltip.hidden=true;
   return;
  }
  const anchor=described.getBoundingClientRect(), box=guideTooltip.getBoundingClientRect();
  const left=Math.max(8,Math.min(anchor.left,window.innerWidth-box.width-8));
  const top=anchor.bottom+8+box.height<=window.innerHeight?anchor.bottom+8:Math.max(8,anchor.top-box.height-8);
  guideTooltip.style.left=left+'px';
  guideTooltip.style.top=top+'px';
 }
 function showGuideTooltip(){
  if(described){
   const ids=(described.getAttribute('aria-describedby')??'').split(' ').filter(id=>id&&id!==guideTooltip.id);
   if(ids.length)described.setAttribute('aria-describedby',ids.join(' '));
   else described.removeAttribute('aria-describedby');
  }
  described=hoverKeyword??focusKeyword;
  guideTooltip.hidden=!described?.isConnected||document.documentElement.dataset.optionTooltips==='false';
  if(guideTooltip.hidden)return;
  const host=described.closest('dialog[open]')??document.body;
  if(guideTooltip.parentElement!==host)host.append(guideTooltip);
  const term=described.dataset.guideTerm??described.textContent;
  const reference=described.matches('.chip-icon')?term.match(guidePattern)?.[0]:null;
  const definition=described.dataset.guideTip??guideDefinitionFor(term)??(reference?term+' · '+guideDefinitionFor(reference):term);
  const symbol=guideSymbols.get(term.trim().toLowerCase());
  const badge=document.createElement('span');
  badge.className='guide-tooltip-symbol';
  if(term==='Red d6'||described.closest('.roll-red'))badge.classList.add('roll-red');
  badge.setAttribute('aria-hidden','true');
  const original=described.matches('.chip-icon')?described.firstElementChild:null;
  if(original)badge.append(original.cloneNode(true));
  else if(symbol?.icon&&typeof chipIcon==='function')badge.innerHTML=chipIcon(symbol.icon,term);
  else if(described.dataset.uiIcon||symbol?.uiIcon)badge.dataset.uiIcon=described.dataset.uiIcon??symbol.uiIcon;
  else badge.textContent=described.dataset.guideSymbol??symbol?.glyph??(described.matches('.ui-symbol')?described.textContent:'');
  const text=document.createElement('span');
  text.textContent=definition;
  const heading=badge.hasChildNodes()||badge.dataset.uiIcon?[badge,text]:[text];
  const move=described.closest('[data-roll-ev]');
  if(move){
   const stats=document.createElement('dl');
   stats.className='guide-roll-stats';
   for(const [icon,label,value] of [
    ['ev','Expected value',move.dataset.rollEv],
    ['roll-range','Roll range',move.dataset.rollRange]
   ]){
    const name=document.createElement('dt'),number=document.createElement('dd');
    name.dataset.uiIcon=icon;
    name.textContent=label;
    number.textContent=value;
    stats.append(name,number);
   }
   const content=document.createElement('div');
   const caption=document.createElement('div');
   caption.className='guide-roll-caption';
   caption.append(...heading);
   content.append(caption,stats);
   guideTooltip.replaceChildren(content);
  }else guideTooltip.replaceChildren(...heading);
  described.setAttribute('aria-describedby',[described.getAttribute('aria-describedby'),guideTooltip.id].filter(Boolean).join(' '));
  positionGuideTooltip();
 }
 const guideTrigger='.guide-keyword,[data-guide-tip],[data-guide-term]';
 const closestGuideKeyword=element=>element?.closest?.(guideTrigger)??null;
 document.addEventListener('pointerover',event=>{
  const keyword=closestGuideKeyword(event.target);
  if(keyword===hoverKeyword)return;
  hoverKeyword=keyword;
  showGuideTooltip();
 });
 document.addEventListener('pointerout',event=>{
  if(!hoverKeyword||closestGuideKeyword(event.relatedTarget)===hoverKeyword)return;
  hoverKeyword=null;
  showGuideTooltip();
 });
 document.addEventListener('focusin',event=>{
  focusKeyword=closestGuideKeyword(event.target)??event.target.closest('button,a,summary')?.querySelector(guideTrigger)??null;
  showGuideTooltip();
 });
 document.addEventListener('focusout',()=>{
  focusKeyword=null;
  showGuideTooltip();
 });
 document.addEventListener('gameoptionschange',showGuideTooltip);
 document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||guideTooltip.hidden)return;
  hoverKeyword=focusKeyword=null;
  showGuideTooltip();
  if(!document.querySelector('dialog[open]'))event.preventDefault();
 });
 window.addEventListener('resize',positionGuideTooltip);
 document.addEventListener('scroll',positionGuideTooltip,true);

 document.querySelectorAll('main,dialog').forEach(annotateGuideTerms);
 new MutationObserver(records=>{
  for(const record of records){
   if(record.target===guideTooltip)continue;
   if(record.type==='characterData')annotateGuideTerms(record.target);
   else for(const node of record.addedNodes)annotateGuideTerms(node);
  }
  if(described&&!described.isConnected){
   if(!hoverKeyword?.isConnected)hoverKeyword=null;
   if(!focusKeyword?.isConnected)focusKeyword=null;
   showGuideTooltip();
  }
 }).observe(document.body,{childList:true,subtree:true,characterData:true});
}

void loadGuide();
