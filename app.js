"use strict";
const $=id=>document.getElementById(id);
const base={schema:1,character:"Pepper Fran",region:"EU",faction:"Horde",gameType:"Normal",profession:"Enchanting",source:"awaiting export",exportedAt:null,skill:null,maxSkill:null,recipes:[]};
const storageKey="forever-enchanting-v1",favKey="forever-enchanting-favorites-v1";
const sample={...base,character:"Example grimoire",source:"sample",skill:250,maxSkill:300,recipes:[
{id:"demo-1",name:"Enchant Weapon — Emberlight",category:"Weapon",description:"Illustrative enchant. This is sample data, not a real learned recipe.",reagents:[{name:"Ember dust",quantity:6},{name:"Azure essence",quantity:2},{name:"Radiant shard",quantity:1}]},
{id:"demo-2",name:"Enchant Bracer — Steadfastness",category:"Bracer",description:"An example defensive enchant for the detail browser.",reagents:[{name:"Ember dust",quantity:4},{name:"Radiant shard",quantity:1}]},
{id:"demo-3",name:"Enchant Cloak — Windward",category:"Cloak",description:"An example cloak enchant for browsing and material calculations.",reagents:[{name:"Azure essence",quantity:3}]},
{id:"demo-4",name:"Enchant Gloves — Spellweave",category:"Gloves",description:"An example glove enchant.",reagents:[{name:"Radiant shard",quantity:2},{name:"Ember dust",quantity:5}]},
{id:"demo-5",name:"Enchant Chest — Guardian",category:"Chest",description:"An example chest enchant.",reagents:[{name:"Azure essence",quantity:2},{name:"Ember dust",quantity:3}]},
{id:"demo-6",name:"Runed Crystal Rod",category:"Rods & tools",description:"An example recipe for a profession tool.",reagents:[{name:"Crystal rod",quantity:1},{name:"Radiant shard",quantity:2}]}
]};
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
if(typeof module!=="undefined")module.exports={normalize,slotFor,fromBlizzard,normalizeMaterial};
if(typeof document!=="undefined"){
let published=base,data=base,preview=false,activeCat="All recipes",selected=null,qty=1,onlyFav=false,favs={};
let toastTimer;
function loadJSON(k){try{return JSON.parse(localStorage.getItem(k)||"null")}catch{return null;}}
function saveJSON(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true;}catch{return false;}}
function toast(message){$("toast").textContent=message;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),3000);}
function text(tag,value,className){const el=document.createElement(tag);el.textContent=value??"";if(className)el.className=className;return el;}
function button(value,handler,className="button secondary"){const el=text("button",value,className);el.type="button";el.addEventListener("click",handler);return el;}
function glyph(category){if(/weapon|shield|rod/i.test(category))return ["✦","weapon"];if(/cloak|chest|bracer|glove|boot|head|leg|shoulder|waist/i.test(category))return ["✧","cloth"];return ["◇","arcane"];}
function tile(category,large=false){const [g,s]=glyph(category);const el=text("span",g,"tile"+(large?" large":""));el.dataset.style=s;el.setAttribute("aria-hidden","true");return el;}
function activeData(){return preview?sample:data;}
function starKey(id){return activeData().character+"::"+id;}
function isFav(r){return Object.hasOwn(favs,starKey(r.id))?favs[starKey(r.id)]===true:r.favorite===true;}
function toggleFav(r){favs[starKey(r.id)]=!isFav(r);saveJSON(favKey,favs);render();}
function getCategories(d){const m=new Map();for(const r of d.recipes)m.set(r.category,(m.get(r.category)||0)+1);return [...m].sort((a,b)=>a[0].localeCompare(b[0]));}
function status(){const d=activeData(),n=d.recipes.length;
 $("character").textContent=d.character;
 $("region").textContent=[d.faction,d.region+(d.gameType?" "+d.gameType:"")].filter(Boolean).join(" · ");
 $("status").textContent=preview?"Sample data · not your character":n?"Recipe snapshot · "+d.source:"No recipe snapshot yet";
 $("updated").textContent=d.exportedAt?"Exported "+new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short"}).format(new Date(d.exportedAt)):preview?"Illustrative recipes only":"Import an export to begin";
 $("skill-label").textContent=d.skill===null?"Awaiting export":d.skill+" / "+(d.maxSkill??"?");
 const p=d.maxSkill>0&&d.skill!==null?Math.min(100,d.skill/d.maxSkill*100):0;
 $("skill-bar").style.width=p+"%";const bar=$("skill-bar").parentElement;bar.setAttribute("aria-valuemax",d.maxSkill||100);bar.setAttribute("aria-valuenow",d.skill||0);
 $("known-count").textContent=n|| (preview?"0":"—");
 $("category-count").textContent=n?getCategories(d).length:"—";
 $("favorite-count").textContent=d.recipes.filter(isFav).length;
 $("material-count").textContent=n?new Set(d.recipes.flatMap(r=>(r.reagents||[]).map(x=>x.id||x.name))).size:"—";
 $("export").disabled=preview||!data.recipes.length;
 $("notice").hidden=!!n&&!preview;
 $("notice-title").textContent=preview?"Sample grimoire — these are not Pepper Fran's recipes.":"Your grimoire awaits its first export.";
 $("notice-text").textContent=preview?"Test the search, slot filters, favorites and material calculator before importing your actual learned recipes.":"Open Enchanting in WoW Forever and run /enchant-export, then paste the copied JSON here.";
 $("preview-toggle").textContent=preview?"Back to my grimoire":"Explore sample recipes";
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
 if(!rs.length){$("recipe-list").append(text("p",activeData().recipes.length?"No recipes match these filters.":"No recipes imported yet.","empty-list"));return;}
 for(const r of rs){const row=document.createElement("div");row.setAttribute("role","listitem");const b=button("",()=>{selected=r.id;qty=1;renderList();renderDetails();if(matchMedia("(max-width:560px)").matches)$("details").scrollIntoView({block:"start",behavior:"smooth"});},"recipe"+(r.id===selected?" active":""));b.setAttribute("aria-pressed",String(r.id===selected));const area=text("span","","text-area");area.append(text("span",r.name,"recipe-name"),text("span",r.category+(r.reagents!==null?" · "+r.reagents.length+" material"+(r.reagents.length===1?"":"s"):" · Materials unavailable"),"recipe-sub"));b.append(tile(r.category),area,text("span",isFav(r)?"★":"", "favorite-mark"));row.append(b);$("recipe-list").append(row);}
}
const boundedQty=v=>Math.max(1,Math.min(999,Math.round(Number(v)||1)));
async function copyValue(v){try{await navigator.clipboard.writeText(v);toast("Copied to clipboard.");}catch{const t=document.createElement("textarea");t.value=v;document.body.append(t);t.select();try{if(!document.execCommand("copy"))throw Error();toast("Copied to clipboard.");}catch{toast("Copy failed. Please select the text manually.");}t.remove();}}
function renderDetails(){const d=activeData(),r=d.recipes.find(x=>x.id===selected);const box=$("details");box.replaceChildren();
 if(!r){const empty=text("div","","empty-detail");empty.append(text("div","✧","empty-icon"),text("h2","No recipe selected"),text("p",d.recipes.length?"Choose a recipe from the list.":"Import your recipes or explore the sample grimoire."),button("Import recipes",openImport,"button"));box.append(empty);return;}
 const top=text("div","","details-top"),info=text("div","");const badge=text("span",preview?"EXAMPLE":"LEARNED","badge"+(preview?" preview":""));info.append(badge,text("h2",r.name),text("small",r.category,"recipe-sub"));
 const star=button(isFav(r)?"★":"☆",()=>toggleFav(r),"fav-button");star.setAttribute("aria-label",isFav(r)?"Remove from favorites":"Add to favorites");top.append(tile(r.category,true),info,star);box.append(top,text("p",r.description||"Recipe details from the imported snapshot.","detail-description"),text("div","","detail-divider"));
 const mh=text("div","","detail-heading");mh.append(text("h3","Required materials"),text("small","Per "+qty+" craft"+(qty===1?"":"s")));box.append(mh);
 const materials=text("div","","materials");
 if(r.reagents===null)materials.append(text("p","Reagent information is not present in this export. Use the in-game addon for detailed materials.","recipe-sub"));else if(!r.reagents.length)materials.append(text("p","No basic reagents listed in the snapshot.","recipe-sub"));
 else for(const m of r.reagents){const row=text("div","","material");const label=text("span",m.name,"label-text");if(m.alternatives?.length)label.append(text("small","Alternatives: "+m.alternatives.join(", "),"alt"));row.append(tile("material"),label,text("strong","×"+(m.quantity*qty)));materials.append(row);}
 box.append(materials);
 const qrow=text("div","","qty-row");const label=text("label","Number of crafts");label.htmlFor="craft-qty";const stepper=text("div","","stepper");const input=document.createElement("input");input.id="craft-qty";input.type="number";input.min=1;input.max=999;input.value=qty;input.addEventListener("change",()=>{qty=boundedQty(input.value);renderDetails();$("craft-qty")?.focus();});const minus=button("−",()=>{qty=boundedQty(qty-1);renderDetails();});minus.setAttribute("aria-label","Decrease number of crafts");const plus=button("+",()=>{qty=boundedQty(qty+1);renderDetails();});plus.setAttribute("aria-label","Increase number of crafts");stepper.append(minus,input,plus);qrow.append(label,stepper);box.append(qrow);
 const actions=text("div","","detail-actions");const copyMats=button("Copy materials",()=>copyValue(r.reagents.map(m=>m.quantity*qty+" × "+m.name).join("\n")),"button");copyMats.disabled=!r.reagents?.length;
 actions.append(copyMats,button("Copy recipe name",()=>copyValue(r.name)));box.append(actions);
 if(!preview&&/^\d+$/.test(r.id)){const link=text("a","Look up on Wowhead ↗","detail-link");link.target="_blank";link.rel="noopener";link.href="https://www.wowhead.com/forever/search?q="+encodeURIComponent(r.name);box.append(link);}
}
function render(){status();renderCategories();renderList();renderDetails();}
function resetFilters(){activeCat="All recipes";selected=null;qty=1;onlyFav=false;$("search").value="";$("sort").value="game";}
function openImport(){$("import-error").textContent="";$("import-dialog").showModal();$("import-text").focus();}
function importSnapshot(raw){const parsed=normalize(JSON.parse(raw));if(parsed.source==="sample")throw Error("Sample data cannot be imported as a real character snapshot.");if(!parsed.recipes.length)throw Error("The snapshot contains no learned recipes. Open your own Enchanting window and export again.");data=parsed;preview=false;resetFilters();const saved=saveJSON(storageKey,data);$("import-dialog").close();$("import-text").value="";render();toast(saved?"Imported "+data.recipes.length+" learned recipes.":"Imported for this session; browser storage is unavailable.");}
$("import-open").addEventListener("click",openImport);
$("preview-toggle").addEventListener("click",()=>{preview=!preview;resetFilters();render();});
$("favorites-filter").addEventListener("click",()=>{onlyFav=!onlyFav;selected=null;qty=1;render();});
$("search").addEventListener("input",()=>{renderList();renderDetails();});
$("sort").addEventListener("change",()=>{renderList();renderDetails();});
$("file").addEventListener("change",async e=>{const file=e.target.files[0];if(!file)return;if(file.size>5*1024*1024){$("import-error").textContent="Choose a JSON file smaller than 5 MB.";return;}try{$("import-text").value=await file.text();$("import-error").textContent="";}catch{$("import-error").textContent="Unable to read that file.";}e.target.value="";});
$("import-submit").addEventListener("click",()=>{try{importSnapshot($("import-text").value)}catch(e){$("import-error").textContent=e instanceof SyntaxError?"Invalid JSON. Copy the complete exporter text, including the opening and closing braces.":e.message;}});
$("clear-local").addEventListener("click",()=>{try{localStorage.removeItem(storageKey);}catch{}data=published;preview=false;resetFilters();$("import-dialog").close();render();toast("Restored published snapshot.");});
$("export").addEventListener("click",()=>{if(preview||!data.recipes.length)return;const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+"\n"],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download="character.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);toast("Snapshot downloaded. Commit it to data/character.json to publish.");});
async function init(){favs=Object.assign(Object.create(null),loadJSON(favKey)||{});const local=loadJSON(storageKey);try{const response=await fetch("./data/character.json",{cache:"no-cache"});if(response.ok)published=normalize(await response.json());}catch{}data=published;if(local){try{const candidate=normalize(local);if(candidate.recipes.length){const localTime=Date.parse(candidate.exportedAt||0),pubTime=Date.parse(published.exportedAt||0);if(!published.recipes.length||localTime>=pubTime)data=candidate;}}catch{}}render();}
init();
}
