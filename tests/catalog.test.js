const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const path=require("node:path");
const js=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");

// Minimal DOM harness for exercising the actual browser-side event handlers.
class Element {
 constructor(tag="div"){this.tagName=tag;this.children=[];this.dataset={};this.style={};this.attrs={};this.events={};this.value="";this.className="";this.textContent="";this.hidden=false;this.classList={toggle:(c,on)=>{let cs=new Set(this.className.split(/\s+/).filter(Boolean));if(on??!cs.has(c))cs.add(c);else cs.delete(c);this.className=[...cs].join(" ");},add:c=>this.classList.toggle(c,true),remove:c=>this.classList.toggle(c,false)};}
 append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}}
 replaceChildren(...nodes){this.children=[];this.append(...nodes);}
 setAttribute(key,v){this.attrs[key]=String(v);}
 addEventListener(event,fn){this.events[event]=fn;}
 querySelectorAll(selector){const result=[];for(const c of this.children){if(selector.startsWith(".")&&c.className.split(/\s+/).includes(selector.slice(1)))result.push(c);result.push(...c.querySelectorAll(selector));}return result;}
 click(){this.events.click?.();}
 focus(){}
 scrollIntoView(){}
}
function allText(e){return [e.textContent,...e.children.map(allText)].join(" ");}
async function boot(snapshot,metadata={}){
 const elements=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
 elements["skill-bar"].parentElement=new Element();
 const stored=new Map();
 let refreshes=0;const requests=[];
 const sandbox={WH:{Tooltips:{refreshLinks:()=>{refreshes++;}}},document:{getElementById:id=>elements[id]??null,createElement:tag=>new Element(tag),body:new Element("body")},localStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)},fetch:async url=>{requests.push(url);return {ok:true,json:async()=>url.startsWith('./')?snapshot:metadata[url]??{}}},matchMedia:()=>({matches:false}),navigator:{clipboard:{writeText:async()=>{}}},setTimeout,clearTimeout,console};
 vm.runInNewContext(js,sandbox);
 await new Promise(resolve=>setImmediate(resolve));elements.refreshCount=()=>refreshes;elements.requests=requests;return elements;
}
const fixture={schema:1,profession:"Enchanting",character:"Pepper Fran",skill:42,maxSkill:75,recipes:[
 {id:11,name:"Enchant Bracer - Test A",category:"Bracer Enchants",description:"A defensive enchant.",reagents:[{id:7,name:"Dust",quantity:2}]},
 {id:12,name:"Enchant Bracer - Test B",category:"Bracer Enchants",reagents:[{id:8,name:"Shard",quantity:3}]},
 {id:13,name:"Rod - Test",category:"Runed Enchanting Rods",reagents:[{id:9,name:"Rod",quantity:1}]}
]};
test("browser UI renders grouped rows, selects details, collapses and searches",async()=>{
 const ids=await boot(fixture),list=ids["recipe-list"];
 assert.equal(ids["skill-label"].textContent,"42 / 75");
 assert.equal(list.querySelectorAll(".group-header").length,2);
 assert.equal(list.querySelectorAll(".recipe").length,3);
 assert.match(allText(ids.details),/Test A/);
 assert.match(allText(ids.details),/×2/);
 list.querySelectorAll(".recipe")[1].click();
 assert.match(allText(ids.details),/Test B/);
 assert.match(allText(ids.details),/×3/);
 list.querySelectorAll(".group-header")[0].click();
 assert.equal(list.querySelectorAll(".group-items")[0].hidden,true);
 ids.search.value="dust";ids.search.events.input();
 assert.equal(list.querySelectorAll(".recipe").length,1);
 assert.equal(list.querySelectorAll(".group-items")[0].hidden,false);
 assert.match(allText(ids.details),/Test A/);
 ids.details.querySelectorAll(".fav-button")[0].click();
 ids["favorites-filter"].click();
 assert.equal(list.querySelectorAll(".recipe").length,1);
 assert.equal(ids["favorites-filter"].attrs["aria-pressed"],"true");
});
test("empty catalog stays honest without adding sample recipes",async()=>{
 const ids=await boot({...fixture,skill:null,maxSkill:null,recipes:[]});
 assert.match(allText(ids["recipe-list"]),/No recipes published yet/);
 assert.match(allText(ids.details),/No recipes published yet/);
 assert.equal(ids["skill-label"].textContent,"Skill not published");
});

test("official Wowhead links match each selected spell and reagent by Forever ID",async()=>{
 const ids=await boot(fixture);
 const links=ids.details.querySelectorAll(".wowhead-link");
 assert.equal(links[0].href,"https://www.wowhead.com/forever/spell=11");
 assert.equal(links[0].attrs["data-wowhead"],"spell=11&domain=forever");
 assert.equal(links[0].attrs["data-wh-icon-size"],"large");
 assert.equal(links[1].href,"https://www.wowhead.com/forever/item=7");
 assert.equal(links[1].attrs["data-wh-icon-size"],"medium");
 assert.ok(ids.refreshCount()>0);
 const oldRefreshes=ids.refreshCount();
 ids["recipe-list"].querySelectorAll(".recipe")[1].click();
 assert.equal(ids.details.querySelectorAll(".wowhead-link")[1].href,"https://www.wowhead.com/forever/item=8");
 assert.ok(ids.refreshCount()>oldRefreshes);
});
test("item IDs with uncached names can be renamed by Wowhead, while missing IDs use a plain fallback",async()=>{
 const snap={...fixture,recipes:[{...fixture.recipes[0],reagents:[{id:4470,name:"Item #4470",quantity:1},{name:"Unknown material",quantity:2}]}]};
 const ids=await boot(snap);
 const links=ids.details.querySelectorAll(".wowhead-link");
 assert.equal(links[1].attrs["data-wh-rename-link"],"true");
 assert.equal(links[2].tagName,"span");
 assert.equal(links[2].href,undefined);
});
test("the public page uses the official Wowhead embed and Forever profession spell",()=>{
 assert.match(html,/https:\/\/wow\.zamimg\.com\/js\/tooltips\.js/);
 assert.match(html,/spell=7411/);
});

test("all five published recipes and their distinct reagents use direct CDN image URLs",async()=>{
 const live={...fixture,recipes:[
  {id:1245320,name:"Dust to Motes",category:"Reagents",reagents:[{id:10940,name:"Strange Dust",quantity:1}]},
  {id:7421,name:"Runed Copper Rod",category:"Runed Enchanting Rods",reagents:[{id:6217,name:"Copper Rod",quantity:1},{id:247786,name:"Mote of Magic",quantity:1}]},
  {id:7428,name:"Enchant Bracer - Minor Deflect",category:"Bracer Enchants",reagents:[{id:10938,name:"Lesser Magic Essence",quantity:1}]},
  {id:7418,name:"Enchant Bracer - Inferior Stamina",category:"Bracer Enchants",reagents:[{id:247786,name:"Mote of Magic",quantity:1}]},
  {id:1245321,name:"Novice's Practice Wand",category:"Wands",reagents:[{id:4470,name:"Item #4470",quantity:1},{id:247786,name:"Mote of Magic",quantity:1}]}
 ]};
 const expected=[
  ["inv_elemental_mote_mana","inv_enchant_duststrange"],
  ["inv_staff_goldfeathered_01","inv_misc_flute_01","inv_elemental_mote_mana"],
  ["spell_holy_greaterheal","inv_enchant_essencemagicsmall"],
  ["spell_holy_greaterheal","inv_elemental_mote_mana"],
  ["inv_weapon_shortblade_09","inv_tradeskillitem_01","inv_elemental_mote_mana"]
 ];
 const ids=await boot(live);
 for(const [i,row] of ids["recipe-list"].querySelectorAll(".recipe").entries()){
  row.click();
  const images=ids.details.querySelectorAll(".wowhead-direct-icon");
  assert.deepEqual(images.map(img=>img.src),expected[i].map((icon,j)=>"https://wow.zamimg.com/images/wow/icons/"+(j?"medium":"large")+"/"+icon+".jpg"));
  for(const image of images){assert.equal(image.hidden,true);image.events.load();assert.equal(image.hidden,false);image.events.error();assert.equal(image.hidden,true);}
 }
 assert.match(allText(ids.details),/Simple Wood/);
 assert.equal(ids.requests.length,1,"known graphics require no tooltip metadata requests");
});
test("new IDs use cached Forever metadata and safe direct CDN links",async()=>{
 const spell="https://nether.wowhead.com/forever/tooltip/spell/11",item="https://nether.wowhead.com/forever/tooltip/item/7";
 const ids=await boot(fixture,{[spell]:{icon:"Spell_Arcane_Test"},[item]:{icon:"inv_misc_test"}});
 const images=ids.details.querySelectorAll(".wowhead-direct-icon");
 assert.deepEqual(images.map(img=>img.src),["https://wow.zamimg.com/images/wow/icons/large/spell_arcane_test.jpg","https://wow.zamimg.com/images/wow/icons/medium/inv_misc_test.jpg"]);
 ids["recipe-list"].querySelectorAll(".recipe")[0].click();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(ids.requests.filter(url=>url===spell).length,1);
 assert.equal(ids.requests.filter(url=>url===item).length,1);
});
test("unavailable or invalid icon metadata preserves fallback tiles and ID links",async()=>{
 const spell="https://nether.wowhead.com/forever/tooltip/spell/11";
 const ids=await boot(fixture,{[spell]:{icon:"https://bad.example"}}); 
 assert.equal(ids.details.querySelectorAll(".wowhead-direct-icon").length,0);
 assert.equal(ids.details.querySelectorAll(".icon-fallback").length,2);
 assert.equal(ids.details.querySelectorAll(".wowhead-link").length,2);
});

test("footer shows the published export timestamp in Vienna local time",async()=>{
 const ids=await boot({...fixture,exportedAt:"2026-12-30T08:01:07Z"});
 assert.match(html,/<footer>[\s\S]*id="last-updated"/);
 assert.equal(ids["last-update-time"].hidden,false);
 assert.equal(ids["last-update-status"].hidden,true);
 assert.equal(ids["last-update-time"].attrs.datetime,"2026-12-30T08:01:07.000Z");
 assert.match(ids["last-update-time"].textContent,/30 Dec 2026.*09:01/);
 const summer=await boot({...fixture,exportedAt:"2026-07-01T08:01:07Z"});
 assert.match(summer["last-update-time"].textContent,/01 Jul 2026.*10:01/);
});
test("footer does not invent an update time when there is no export",async()=>{
 for(const stamp of [null,"invalid"]){
  const ids=await boot({...fixture,exportedAt:stamp});
  assert.equal(ids["last-update-time"].hidden,true);
  assert.equal(ids["last-update-status"].hidden,false);
  assert.equal(ids["last-update-status"].textContent,"Not yet exported");
 }
});
