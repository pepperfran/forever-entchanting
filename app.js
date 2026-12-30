"use strict";
const $=id=>document.getElementById(id);
const base={schema:1,character:"Pepper Fran",region:"EU",faction:"Horde",gameType:"Normal",profession:"Enchanting",source:"awaiting export",exportedAt:null,skill:null,maxSkill:null,recipes:[]};
const favKey="forever-enchanting-favorites-v1";
const nameOf=v=>typeof v==="string"?v:typeof v?.en_US==="string"?v.en_US:typeof v?.en_GB==="string"?v.en_GB:(v&&typeof v==="object"?Object.values(v).find(x=>typeof x==="string")||"":"");
const clean=v=>nameOf(v).replace(/\|c[0-9a-f]{8}|\|r/gi,"").replace(/\|H[^|]*\|h([^|]*)\|h/g,"$1").replace(/\|T[^|]*\|t/g,"").trim().slice(0,2000);
const asCount=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v))&&Number(v)>=0?Math.trunc(Number(v)):null;
const slotPatterns=[[/two.hand|2.hand|2h weapon/i,"Two-handed weapon"],[/\bweapon(s)?\b|one.hand/i,"Weapon"],[/bracers?|wrist/i,"Bracer"],[/cloak|back/i,"Cloak"],[/gloves?|hands/i,"Gloves"],[/chest|robe/i,"Chest"],[/boots?|feet/i,"Boots"],[/shield/i,"Shield"],[/shoulder/i,"Shoulders"],[/head|helm/i,"Head"],[/legs?|pants/i,"Legs"],[/\brings?\b/i,"Ring"],[/belt|waist/i,"Waist"],[/\brods?\b|\bwands?\b/i,"Rods & tools"],[/\boils?\b/i,"Oils"],[/disenchant/i,"Disenchanting"]];
function slotFor(name,category){const original=clean(category)||"";const generic=/^(enchanting|enchantments?|enchant|unknown|other|classic|recipes?)$/i;
  // Prefer the actual equipment target in an English recipe name over broad in-game categories.
  for(const [re,c] of slotPatterns){if(re.test(name))return c;}
  for(const [re,c] of slotPatterns){if(re.test(original))return c;}
  return original&&!generic.test(original)?original:"Other";}
function normalizeMaterial(m){if(!m||typeof m!=="object")return null;
 const id=asCount(m.id??m.itemID??m.item?.id??m.reagent?.id);
 const name=clean(m.name??m.item?.name??m.reagent?.name)||(id?"Item #"+id:"");
 const quantity=asCount(m.quantity??m.quantityRequired??m.count);
 if(!name||!quantity)return null;
 const alternatives=Array.isArray(m.alternatives)?m.alternatives.map(a=>clean(a?.name??a)).filter(Boolean).slice(0,20):[];
 return {id,name,quantity,alternatives};
}
function fromBlizzard(obj){const entry=[...(obj.primaries||[]),...(obj.secondaries||[])].find(p=>Number(p.profession?.id)===333||/enchanting/i.test(nameOf(p.profession?.name)));
 if(!entry)throw new Error("No Enchanting profession was found in the Blizzard profile.");
 const tiers=Array.isArray(entry.tiers)?entry.tiers:[entry];const recipes=[];
 for(const tier of tiers){for(const recipe of (tier.known_recipes||tier.knownRecipes||[])){recipes.push({id:recipe.id,name:nameOf(recipe.name)||("Recipe #"+recipe.id),category:slotFor(nameOf(recipe.name),nameOf(tier.tier?.name)),reagents:null});}}
 const tier=tiers.reduce((a,b)=>(b.max_skill_points||0)>(a.max_skill_points||0)?b:a,tiers[0]||{});
 return {...base,character:clean(obj.character?.name)||base.character,source:"Blizzard professions API",skill:tier.skill_points??entry.skill_points,maxSkill:tier.max_skill_points??entry.max_skill_points,exportedAt:new Date().toISOString(),recipes};
}
function normalize(input){if(!input||typeof input!=="object"||Array.isArray(input))throw new Error("Expected a JSON object.");
 if(Array.isArray(input.primaries)||Array.isArray(input.secondaries))input=fromBlizzard(input);
 if(!Array.isArray(input.recipes)||input.recipes.length>3000)throw new Error("No valid recipe list found (maximum 3,000 recipes).");
 if(input.schema!==1)throw new Error("Unsupported snapshot schema. Use the exporter or Blizzard professions JSON.");
 if(clean(input.profession).toLowerCase()!=="enchanting")throw new Error("This is not an Enchanting snapshot.");
 const seen=new Set(),recipes=[];
 for(const x of input.recipes){if(!x||typeof x!=="object")continue;let name=clean(x.name);if(!name||x.learned===false)continue;
 const id=clean(String(x.id??x.recipeID??""))||name;
 if(seen.has(id))continue;seen.add(id);
 const reagents=Array.isArray(x.reagents)?x.reagents.map(normalizeMaterial).filter(Boolean):null;
 recipes.push({id,name,category:slotFor(name,x.category),description:clean(x.description),difficulty:asCount(x.difficulty),reagents,sourceCategory:clean(x.sourceCategory??x.category),favorite:x.favorite===true});
 }
 if(input.recipes.length&&!recipes.length)throw new Error("The snapshot has no usable learned recipes.");
 const skill=asCount(input.skill),maxSkill=asCount(input.maxSkill);
 const sameCharacter=(clean(input.character)||base.character).toLowerCase()===base.character.toLowerCase();
 const exportedAt=typeof input.exportedAt==="string"&&Number.isFinite(Date.parse(input.exportedAt))?new Date(input.exportedAt).toISOString():null;
 return {schema:1,character:clean(input.character)||base.character,region:clean(input.region)||"EU",faction:clean(input.faction)||(sameCharacter?base.faction:""),gameType:clean(input.gameType)||(sameCharacter?base.gameType:""),profession:"Enchanting",source:clean(input.source)||"Addon export",exportedAt,skill,maxSkill,recipes};
}
// The public catalog only accepts the current Pepper Fran snapshot from the repository.
function normalizePublished(input){
 const identity=clean(input?.character?.name??input?.character);
 if(identity.toLowerCase()!==base.character.toLowerCase())throw new Error("The published snapshot must belong to Pepper Fran.");
 if(clean(input?.source).toLowerCase()==="sample")throw new Error("Sample recipes cannot be published.");
 const data=normalize(input);
 return {...data,character:base.character};
}
// Keep meaningful game categories, while falling back to the equipment slot for
// summaries without an in-game category name (for example, Blizzard profiles).
function recipeGroup(r){
 const source=clean(r.sourceCategory);
 const generic=/^(enchanting|enchantments?|enchant|unknown|other|classic|recipes?)$/i;
 if(source&&!generic.test(source)&&source.toLowerCase()!==String(r.category).toLowerCase())return source;
 const slot=clean(r.category)||"Other";
 const labels={"Two-handed weapon":"Two-Handed Weapon Enchants",Weapon:"Weapon Enchants",Bracer:"Bracer Enchants",Cloak:"Cloak Enchants",Gloves:"Glove Enchants",Chest:"Chest Enchants",Boots:"Boot Enchants",Shield:"Shield Enchants",Shoulders:"Shoulder Enchants",Head:"Head Enchants",Legs:"Leg Enchants",Ring:"Ring Enchants",Waist:"Waist Enchants","Rods & tools":"Rods & Tools"};
 return labels[slot]||slot;
}
function groupRecipes(recipes){
 const groups=new Map();
 for(const r of recipes){const label=recipeGroup(r);if(!groups.has(label))groups.set(label,[]);groups.get(label).push(r);}
 return [...groups].map(([label,recipes])=>({label,recipes}));
}
function filterRecipes(recipes,query,isFavorite,onlyFavorite){
 const q=String(query||"").trim().toLowerCase();
 return recipes.filter(r=>(!onlyFavorite||isFavorite(r))&&(!q||[r.name,r.category,recipeGroup(r),r.description,...(r.reagents||[]).flatMap(x=>[x.name,...(x.alternatives||[])])].some(x=>String(x??"").toLowerCase().includes(q))));
}
// Wowhead's documented links resolve the version-specific icons and tooltip.
function wowheadReference(kind,id){
 const value=String(id??"");
 if(!["item","spell"].includes(kind)||!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value))||Number(value)<=0)return null;
 return {url:"https://www.wowhead.com/forever/"+kind+"="+value,query:kind+"="+value+"&domain=forever"};
}
// Verified Wowhead icon names for the published Forever recipes and reagents.
// The CDN image does not depend on the tooltip script discovering dynamic DOM nodes.
const wowheadIcons={
 spell:{7411:"trade_engraving",1245320:"inv_elemental_mote_mana",7421:"inv_staff_goldfeathered_01",7428:"spell_holy_greaterheal",7418:"spell_holy_greaterheal",1245321:"inv_weapon_shortblade_09"},
 item:{10940:"inv_enchant_duststrange",6217:"inv_misc_flute_01",247786:"inv_elemental_mote_mana",10938:"inv_enchant_essencemagicsmall",4470:"inv_tradeskillitem_01"}
};
const knownItemNames={4470:"Simple Wood"};
function wowheadIconURL(icon,large=false){
 if(typeof icon!=="string"||! /^(?:[a-z0-9_]+)$/i.test(icon))return null;
 return "https://wow.zamimg.com/images/wow/icons/"+(large?"large":"medium")+"/"+icon.toLowerCase()+".jpg";
}
const wowheadIconCache=new Map();
async function wowheadIcon(kind,id,fetcher=globalThis.fetch){
 const reference=wowheadReference(kind,id);
 if(!reference)return null;
 const known=wowheadIcons[kind]?.[String(id)];
 if(known)return {icon:known,name:kind==="item"?knownItemNames[String(id)]:undefined};
 const key=kind+":"+id;
 if(!wowheadIconCache.has(key)){
  // Newly learned spells/items: ask the Forever tooltip service for metadata.
  // Some browser/network configurations may block cross-origin access; the
  // official tooltip embed and symbolic icon remain as independent fallbacks.
  wowheadIconCache.set(key,(async()=>{
   try{
    const response=await fetcher("https://nether.wowhead.com/forever/tooltip/"+kind+"/"+id,{mode:"cors",credentials:"omit"});
    if(!response.ok)return null;
    const metadata=await response.json();
    if(!wowheadIconURL(metadata?.icon))return null;
    return {icon:metadata.icon,name:typeof metadata.name==="string"?clean(metadata.name):undefined};
   }catch{return null;}
  })());
 }
 return wowheadIconCache.get(key);
}
if(typeof module!=="undefined")module.exports={normalize,normalizePublished,slotFor,fromBlizzard,normalizeMaterial,recipeGroup,groupRecipes,filterRecipes,wowheadReference,wowheadIconURL,wowheadIcon};
if(typeof document!=="undefined"){
let data=base,failed=false,selected=null,qty=1,onlyFav=false,favs={};
const collapsed=new Set();
let toastTimer;
function loadJSON(k){try{return JSON.parse(localStorage.getItem(k)||"null")}catch{return null;}}
function saveJSON(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true;}catch{return false;}}
function toast(message){$("toast").textContent=message;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),2500);}
function text(tag,value,className){const el=document.createElement(tag);el.textContent=value??"";if(className)el.className=className;return el;}
function button(value,handler,className="button"){const el=text("button",value,className);el.type="button";el.addEventListener("click",handler);return el;}
function glyph(category){if(category==="material")return ["◇","material"];if(/weapon|shield|rod/i.test(category))return ["✦","weapon"];if(/cloak|chest|bracer|glove|boot|head|leg|shoulder|waist/i.test(category))return ["✧","cloth"];return ["◇","arcane"];}
function tile(category,large=false){const [g,s]=glyph(category);const el=text("span",g,"tile"+(large?" large":""));el.dataset.style=s;el.setAttribute("aria-hidden","true");return el;}
// Render actual CDN image elements independently of the tooltip script.
function attachWowheadImage(wrap,icon,large){
 const src=wowheadIconURL(icon,large);if(!src)return;
 const img=document.createElement("img");
 img.className="wowhead-direct-icon"+(large?" large":"");
 img.alt="";img.width=large?54:34;img.height=large?54:34;
 img.hidden=true;img.decoding="async";img.referrerPolicy="no-referrer";
 img.addEventListener("load",()=>{img.hidden=false;});
 img.addEventListener("error",()=>{img.hidden=true;});
 // Append first: cached images may load before a later DOM insertion.
 wrap.append(img);img.src=src;
}
function wowheadEntity(kind,id,name,category,large=false){
 const wrap=text("span","","wowhead-entity"+(large?" wowhead-recipe":" wowhead-material"));
 const fallback=tile(category,large);fallback.classList.add("icon-fallback");wrap.append(fallback);
 const reference=wowheadReference(kind,id);
 const unresolved=kind==="item"&&/^Item #\d+$/.test(name);
 const label=text(reference?"a":"span",unresolved?(knownItemNames[String(id)]||name):name,"wowhead-link"+(large?" recipe-title":" material-name"));
 if(reference){
  label.href=reference.url;label.target="_blank";label.rel="noopener";
  label.setAttribute("data-wowhead",reference.query);
  label.setAttribute("data-wh-icon-size",large?"large":"medium");
  if(unresolved)label.setAttribute("data-wh-rename-link","true");
  const known=wowheadIcons[kind]?.[String(id)];
  if(known)attachWowheadImage(wrap,known,large);
  else wowheadIcon(kind,id).then(meta=>{
   if(!meta)return;
   attachWowheadImage(wrap,meta.icon,large);
   if(unresolved&&meta.name)label.textContent=meta.name;
  });
 }
 wrap.append(label);
 return {wrap,label};
}
function refreshWowhead(){
 try{
  if(typeof globalThis.WH?.Tooltips?.refreshLinks==="function")globalThis.WH.Tooltips.refreshLinks();
  else if(typeof globalThis.$WowheadPower?.refreshLinks==="function")globalThis.$WowheadPower.refreshLinks();
 }catch{} // A third-party service must never break the catalog.
}
$("wowhead-tooltips")?.addEventListener("load",refreshWowhead);
function starKey(id){return data.character+"::"+id;}
function isFav(r){return Object.hasOwn(favs,starKey(r.id))?favs[starKey(r.id)]===true:r.favorite===true;}
function toggleFav(r){favs[starKey(r.id)]=!isFav(r);saveJSON(favKey,favs);render();}
const exportDateFormat=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Vienna",year:"numeric",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23",timeZoneName:"short"});
function status(){
 const stamp=$("last-update-time"),placeholder=$("last-update-status");
 stamp.hidden=!data.exportedAt;placeholder.hidden=!!data.exportedAt;
 if(data.exportedAt){
  stamp.setAttribute("datetime",data.exportedAt);
  stamp.textContent=exportDateFormat.format(new Date(data.exportedAt));
 }else{
  placeholder.textContent=failed?"Unavailable":"Not yet exported";
 }
 $("character").textContent=data.character;
 $("skill-label").textContent=data.skill===null?"Skill not published":data.skill+" / "+(data.maxSkill??"?");
 const p=data.maxSkill>0&&data.skill!==null?Math.min(100,data.skill/data.maxSkill*100):0;
 $("skill-bar").style.width=p+"%";const bar=$("skill-bar").parentElement;bar.setAttribute("aria-valuemax",data.maxSkill||100);bar.setAttribute("aria-valuenow",data.skill||0);
 const fav=$("favorites-filter");fav.textContent=onlyFav?"★":"☆";fav.title=onlyFav?"Show all recipes":"Show favorites only";fav.setAttribute("aria-label",fav.title);fav.setAttribute("aria-pressed",String(onlyFav));
}
function filtered(){return filterRecipes(data.recipes,$("search").value,isFav,onlyFav);}
function selectRecipe(r){
 selected=r.id;qty=1;
 for(const el of $("recipe-list").querySelectorAll(".recipe")){const active=el.dataset.recipeId===selected;el.classList.toggle("active",active);el.setAttribute("aria-pressed",String(active));}
 renderDetails();
 if(matchMedia("(max-width:680px)").matches)$("details").scrollIntoView({block:"start",behavior:"smooth"});
}
function renderList(){
 const rs=filtered();if(!rs.some(r=>r.id===selected)){selected=rs[0]?.id??null;qty=1;}
 const list=$("recipe-list");list.replaceChildren();
 if(!rs.length){list.append(text("p",failed?"Could not load recipes.":data.recipes.length?(onlyFav?"No matching favorites.":"No matching recipes."):"No recipes published yet.","empty-list"));return;}
 groupRecipes(rs).forEach(({label,recipes},i)=>{
  const group=text("section","","recipe-group");
  const items=text("div","","group-items");items.id="recipe-group-"+i;items.setAttribute("role","list");
  const arrow=text("span",collapsed.has(label)?"+":"−","chevron");arrow.setAttribute("aria-hidden","true");
  const header=button("",()=>{
   if(collapsed.has(label))collapsed.delete(label);else collapsed.add(label);
   const expanded=!collapsed.has(label);items.hidden=!expanded;header.setAttribute("aria-expanded",String(expanded));arrow.textContent=expanded?"−":"+";
  },"group-header");
  header.append(text("span",label),arrow);header.setAttribute("aria-expanded",String(!collapsed.has(label)));header.setAttribute("aria-controls",items.id);items.hidden=collapsed.has(label);
  for(const r of recipes){
   const row=document.createElement("div");row.setAttribute("role","listitem");
   const b=button("",()=>selectRecipe(r),"recipe"+(r.id===selected?" active":""));b.dataset.recipeId=r.id;b.setAttribute("aria-pressed",String(r.id===selected));
   const star=text("span",isFav(r)?"★":"","favorite-mark");star.setAttribute("aria-hidden","true");
   b.append(text("span",r.name,"recipe-name"),star);row.append(b);items.append(row);
  }
  group.append(header,items);list.append(group);
 });
}
const boundedQty=v=>Math.max(1,Math.min(999,Math.round(Number(v)||1)));
async function copyValue(v){try{await navigator.clipboard.writeText(v);toast("Copied to clipboard.");}catch{const t=document.createElement("textarea");t.value=v;document.body.append(t);t.select();try{if(!document.execCommand("copy"))throw Error();toast("Copied to clipboard.");}catch{toast("Copy failed.");}t.remove();}}
function renderDetails(){
 const r=data.recipes.find(x=>x.id===selected),box=$("details");box.replaceChildren();
 if(!r){
  const empty=text("div","","empty-detail");
  empty.append(text("span","✧","empty-icon"),text("h2",failed?"Catalog unavailable":data.recipes.length?"Select a recipe":"No recipes published yet"));
  box.append(empty);return;
 }
 const top=text("div","","details-top");
 const recipe=wowheadEntity("spell",r.id,r.name,r.category,true);

 const info=text("h2","","recipe-heading");info.append(recipe.wrap);
 const star=button(isFav(r)?"★":"☆",()=>toggleFav(r),"fav-button");star.setAttribute("aria-label",isFav(r)?"Remove from favorites":"Add to favorites");
 star.setAttribute("aria-pressed",String(isFav(r)));top.append(info,star);box.append(top);
 if(r.description)box.append(text("p",r.description,"detail-description"));
 box.append(text("div","","detail-divider"));
 const mh=text("div","","detail-heading");mh.append(text("h3","Reagents"),text("small",qty===1?"Per craft":"For "+qty+" crafts"));box.append(mh);
 const materials=text("div","","materials"),displayedMaterials=[];
 if(r.reagents===null)materials.append(text("p","Reagent information unavailable.","recipe-sub"));else if(!r.reagents.length)materials.append(text("p","No basic reagents listed.","recipe-sub"));
 else for(const m of r.reagents){
  const row=text("div","","material");
  const {wrap,label}=wowheadEntity("item",m.id,m.name,"material");
  const labelBlock=text("div","","material-label");labelBlock.append(wrap);
  if(m.alternatives?.length)labelBlock.append(text("small","Alternatives: "+m.alternatives.join(", "),"alt"));
  displayedMaterials.push({material:m,label});row.append(labelBlock,text("strong","×"+(m.quantity*qty)));materials.append(row);
 }
 box.append(materials);

 const controls=text("div","","detail-controls"),qrow=text("div","","qty-row"),label=text("label","Crafts");label.htmlFor="craft-qty";
 const stepper=text("div","","stepper");const input=document.createElement("input");input.id="craft-qty";input.type="number";input.min=1;input.max=999;input.value=qty;
 input.addEventListener("change",()=>{qty=boundedQty(input.value);renderDetails();$("craft-qty")?.focus();});
 const minus=button("−",()=>{qty=boundedQty(qty-1);renderDetails();});minus.setAttribute("aria-label","Decrease number of crafts");
 const plus=button("+",()=>{qty=boundedQty(qty+1);renderDetails();});plus.setAttribute("aria-label","Increase number of crafts");stepper.append(minus,input,plus);qrow.append(label,stepper);
 const copyMats=button("Copy materials",()=>copyValue(displayedMaterials.map(({material:m,label})=>m.quantity*qty+" × "+(label.textContent.trim()||m.name)).join("\n")));copyMats.disabled=!r.reagents?.length;
 controls.append(qrow,copyMats);box.append(controls);refreshWowhead();
}
function render(){status();renderList();renderDetails();}
$("favorites-filter").addEventListener("click",()=>{onlyFav=!onlyFav;collapsed.clear();render();});
$("search").addEventListener("input",()=>{collapsed.clear();renderList();renderDetails();});
async function init(){
 favs=Object.assign(Object.create(null),loadJSON(favKey)||{});
 // Deliberately ignore any old imported local snapshot; only visitor favorites are local.
 try{
  const response=await fetch("./data/character.json",{cache:"no-cache"});
  if(!response.ok)throw new Error("Snapshot unavailable");
  data=normalizePublished(await response.json());
 }catch{failed=true;}
 render();
}
init();
}
