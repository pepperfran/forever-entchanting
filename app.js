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
if(typeof module!=="undefined")module.exports={normalize,normalizePublished,slotFor,fromBlizzard,normalizeMaterial};
if(typeof document!=="undefined"){
let data=base,failed=false,activeCat="All recipes",selected=null,qty=1,onlyFav=false,favs={};
let toastTimer;
function loadJSON(k){try{return JSON.parse(localStorage.getItem(k)||"null")}catch{return null;}}
function saveJSON(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true;}catch{return false;}}
function toast(message){$("toast").textContent=message;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),3000);}
function text(tag,value,className){const el=document.createElement(tag);el.textContent=value??"";if(className)el.className=className;return el;}
function button(value,handler,className="button secondary"){const el=text("button",value,className);el.type="button";el.addEventListener("click",handler);return el;}
function glyph(category){if(/weapon|shield|rod/i.test(category))return ["✦","weapon"];if(/cloak|chest|bracer|glove|boot|head|leg|shoulder|waist/i.test(category))return ["✧","cloth"];return ["◇","arcane"];}
function tile(category,large=false){const [g,s]=glyph(category);const el=text("span",g,"tile"+(large?" large":""));el.dataset.style=s;el.setAttribute("aria-hidden","true");return el;}
function activeData(){return data;}
function starKey(id){return activeData().character+"::"+id;}
function isFav(r){return Object.hasOwn(favs,starKey(r.id))?favs[starKey(r.id)]===true:r.favorite===true;}
function toggleFav(r){favs[starKey(r.id)]=!isFav(r);saveJSON(favKey,favs);render();}
function getCategories(d){const m=new Map();for(const r of d.recipes)m.set(r.category,(m.get(r.category)||0)+1);return [...m].sort((a,b)=>a[0].localeCompare(b[0]));}
function status(){const d=activeData(),n=d.recipes.length;
 $("character").textContent=d.character;
 $("region").textContent=[d.faction,d.region+(d.gameType?" "+d.gameType:"")].filter(Boolean).join(" · ");
 $("status").textContent=failed?"Catalog unavailable":n?"Recipe snapshot · "+d.source:"No recipe snapshot yet";
 $("updated").textContent=d.exportedAt?"Exported "+new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short"}).format(new Date(d.exportedAt)):failed?"Please try again later":"Awaiting update from Pepper Fran";
 $("skill-label").textContent=d.skill===null?"Not published yet":d.skill+" / "+(d.maxSkill??"?");
 const p=d.maxSkill>0&&d.skill!==null?Math.min(100,d.skill/d.maxSkill*100):0;
 $("skill-bar").style.width=p+"%";const bar=$("skill-bar").parentElement;bar.setAttribute("aria-valuemax",d.maxSkill||100);bar.setAttribute("aria-valuenow",d.skill||0);
 $("known-count").textContent=n||"—";
 $("category-count").textContent=n?getCategories(d).length:"—";
 $("favorite-count").textContent=d.recipes.filter(isFav).length;
 $("material-count").textContent=n?new Set(d.recipes.flatMap(r=>(r.reagents||[]).map(x=>x.id||x.name))).size:"—";
 $("notice").hidden=!!n&&!failed;
 $("notice-title").textContent=failed?"Recipe catalog temporarily unavailable.":"Recipes coming soon.";
 $("notice-text").textContent=failed?"The published recipe snapshot could not be loaded. Please try again later.":"Pepper Fran has not yet published an enchanting snapshot.";
}
function renderCategories(){const d=activeData();const cats=[["All recipes",d.recipes.length],...getCategories(d)];if(!cats.some(([n])=>n===activeCat))activeCat="All recipes";
 $("category-list").replaceChildren(...cats.map(([n,count])=>{const b=button("",()=>{activeCat=n;selected=null;qty=1;render();},"category"+(n===activeCat?" selected":""));b.setAttribute("aria-pressed",String(n===activeCat));b.append(text("span",n==="All recipes"?"✧":glyph(n)[0]),text("span",n),text("span",String(count)));return b;}));
 $("favorites-filter").textContent=onlyFav?"★ Favorites only · on":"☆ Favorites only";$("favorites-filter").setAttribute("aria-pressed",String(onlyFav));
}
function filtered(){const q=$("search").value.trim().toLowerCase(),sort=$("sort").value;let rs=activeData().recipes.filter(r=>(activeCat==="All recipes"||r.category===activeCat)&&(!onlyFav||isFav(r))&&(!q||[r.name,r.category,r.sourceCategory,r.description,...(r.reagents||[]).flatMap(x=>[x.name,...(x.alternatives||[])])].some(x=>String(x??"").toLowerCase().includes(q))));
 if(sort==="name")rs.sort((a,b)=>a.name.localeCompare(b.name));else if(sort==="category")rs.sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name));return rs;}
function renderList(){const rs=filtered();if(!rs.some(r=>r.id===selected)){selected=rs[0]?.id??null;qty=1;}
 $("list-title").textContent=onlyFav?"Favorites":activeCat;
 $("visible-count").textContent=rs.length+" shown";
 $("recipe-list").replaceChildren();
 if(!rs.length){$("recipe-list").append(text("p",activeData().recipes.length?"No recipes match these filters.":failed?"Could not load published recipes.":"No recipes published yet.","empty-list"));return;}
 for(const r of rs){const row=document.createElement("div");row.setAttribute("role","listitem");const b=button("",()=>{selected=r.id;qty=1;renderList();renderDetails();if(matchMedia("(max-width:560px)").matches)$("details").scrollIntoView({block:"start",behavior:"smooth"});},"recipe"+(r.id===selected?" active":""));b.setAttribute("aria-pressed",String(r.id===selected));const area=text("span","","text-area");area.append(text("span",r.name,"recipe-name"),text("span",r.category+(r.reagents!==null?" · "+r.reagents.length+" material"+(r.reagents.length===1?"":"s"):" · Materials unavailable"),"recipe-sub"));b.append(tile(r.category),area,text("span",isFav(r)?"★":"", "favorite-mark"));row.append(b);$("recipe-list").append(row);}
}
const boundedQty=v=>Math.max(1,Math.min(999,Math.round(Number(v)||1)));
async function copyValue(v){try{await navigator.clipboard.writeText(v);toast("Copied to clipboard.");}catch{const t=document.createElement("textarea");t.value=v;document.body.append(t);t.select();try{if(!document.execCommand("copy"))throw Error();toast("Copied to clipboard.");}catch{toast("Copy failed. Please select the text manually.");}t.remove();}}
function renderDetails(){const d=activeData(),r=d.recipes.find(x=>x.id===selected);const box=$("details");box.replaceChildren();
 if(!r){const empty=text("div","","empty-detail");empty.append(text("div","✧","empty-icon"),text("h2","No recipe selected"),text("p",d.recipes.length?"Choose a recipe from the list.":failed?"Please try again later.":"The recipe list will appear when Pepper Fran publishes it."));box.append(empty);return;}
 const top=text("div","","details-top"),info=text("div","");const badge=text("span","LEARNED","badge");info.append(badge,text("h2",r.name),text("small",r.category,"recipe-sub"));
 const star=button(isFav(r)?"★":"☆",()=>toggleFav(r),"fav-button");star.setAttribute("aria-label",isFav(r)?"Remove from favorites":"Add to favorites");top.append(tile(r.category,true),info,star);box.append(top,text("p",r.description||"Recipe details from the published snapshot.","detail-description"),text("div","","detail-divider"));
 const mh=text("div","","detail-heading");mh.append(text("h3","Required materials"),text("small","Per "+qty+" craft"+(qty===1?"":"s")));box.append(mh);
 const materials=text("div","","materials");
 if(r.reagents===null)materials.append(text("p","Reagent information is not available in the published snapshot.","recipe-sub"));else if(!r.reagents.length)materials.append(text("p","No basic reagents listed in the snapshot.","recipe-sub"));
 else for(const m of r.reagents){const row=text("div","","material");const label=text("span",m.name,"label-text");if(m.alternatives?.length)label.append(text("small","Alternatives: "+m.alternatives.join(", "),"alt"));row.append(tile("material"),label,text("strong","×"+(m.quantity*qty)));materials.append(row);}
 box.append(materials);
 const qrow=text("div","","qty-row");const label=text("label","Number of crafts");label.htmlFor="craft-qty";const stepper=text("div","","stepper");const input=document.createElement("input");input.id="craft-qty";input.type="number";input.min=1;input.max=999;input.value=qty;input.addEventListener("change",()=>{qty=boundedQty(input.value);renderDetails();$("craft-qty")?.focus();});const minus=button("−",()=>{qty=boundedQty(qty-1);renderDetails();});minus.setAttribute("aria-label","Decrease number of crafts");const plus=button("+",()=>{qty=boundedQty(qty+1);renderDetails();});plus.setAttribute("aria-label","Increase number of crafts");stepper.append(minus,input,plus);qrow.append(label,stepper);box.append(qrow);
 const actions=text("div","","detail-actions");const copyMats=button("Copy materials",()=>copyValue(r.reagents.map(m=>m.quantity*qty+" × "+m.name).join("\n")),"button");copyMats.disabled=!r.reagents?.length;
 actions.append(copyMats,button("Copy recipe name",()=>copyValue(r.name)));box.append(actions);
 if(/^\d+$/.test(r.id)){const link=text("a","Look up on Wowhead ↗","detail-link");link.target="_blank";link.rel="noopener";link.href="https://www.wowhead.com/forever/search?q="+encodeURIComponent(r.name);box.append(link);}
}
function render(){status();renderCategories();renderList();renderDetails();}
$("favorites-filter").addEventListener("click",()=>{onlyFav=!onlyFav;selected=null;qty=1;render();});
$("search").addEventListener("input",()=>{renderList();renderDetails();});
$("sort").addEventListener("change",()=>{renderList();renderDetails();});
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
