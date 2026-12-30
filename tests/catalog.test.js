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
async function boot(snapshot){
 const elements=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
 elements["skill-bar"].parentElement=new Element();
 const stored=new Map();
 const sandbox={document:{getElementById:id=>elements[id]??null,createElement:tag=>new Element(tag),body:new Element("body")},localStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)},fetch:async()=>({ok:true,json:async()=>snapshot}),matchMedia:()=>({matches:false}),navigator:{clipboard:{writeText:async()=>{}}},setTimeout,clearTimeout,console};
 vm.runInNewContext(js,sandbox);
 await new Promise(resolve=>setImmediate(resolve));return elements;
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
