const test=require("node:test");
const assert=require("node:assert/strict");
const {normalize,normalizePublished,slotFor}=require("../app.js");

test("addon JSON preserves learned recipes, IDs, material quantities and UTF-8",()=>{
 const data=normalize({schema:1,profession:"Enchanting",character:"Pepper Fran",region:"EU",skill:300,maxSkill:300,recipes:[{id:12,name:"Enchant Bracer – Schutz",category:"Other",reagents:[{id:13,name:"Dust",quantity:5}]},{id:12,name:"duplicate"},{id:4,name:"unlearned",learned:false}]});
 assert.equal(data.recipes.length,1);assert.equal(data.recipes[0].category,"Bracer");assert.equal(data.recipes[0].id,"12");assert.equal(data.recipes[0].reagents[0].quantity,5);assert.equal(data.character,"Pepper Fran");
});
test("Blizzard profile supports a tiered known_recipes array",()=>{
 const data=normalize({character:{name:"Pepper Fran"},primaries:[{profession:{id:333,name:"Enchanting"},tiers:[{tier:{name:"Classic"},skill_points:300,max_skill_points:300,known_recipes:[{id:111,name:"Enchant Shield - Example"},{id:112,name:{en_US:"Enchant Boots - Example"}}]}]}]});
 assert.equal(data.recipes.length,2);assert.equal(data.recipes[0].category,"Shield");assert.equal(data.recipes[0].reagents,null);assert.equal(data.skill,300);
});
test("reject non-Enchanting import",()=>assert.throws(()=>normalize({schema:1,profession:"Engineering",recipes:[]})));
test("preserve unknown reagents instead of claiming zero",()=>assert.equal(normalize({schema:1,profession:"Enchanting",recipes:[{id:4,name:"Rod"}]}).recipes[0].reagents,null));
test("equipment-slot extraction",()=>assert.equal(slotFor("Enchant 2H Weapon - Example","Enchanting"),"Two-handed weapon"));
test("missing and duplicate data handling",()=>assert.throws(()=>normalize({schema:1,profession:"Enchanting",recipes:[{}]})));

test("public catalog only accepts Pepper Fran's published snapshot",()=>{
 const valid={schema:1,profession:"Enchanting",character:"Pepper Fran",source:"WoW Forever addon",recipes:[{id:12,name:"Enchant Bracer - Test"}]};
 assert.equal(normalizePublished(valid).character,"Pepper Fran");
 assert.throws(()=>normalizePublished({...valid,character:"Other Player"}));
 assert.throws(()=>normalizePublished({...valid,character:undefined}));
 assert.throws(()=>normalizePublished({...valid,source:"sample"}));
});
test("public HTML contains no snapshot editing, import, full export or addon download controls",()=>{
 const html=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","index.html"),"utf8");
 assert.doesNotMatch(html,/import-dialog|import-open|empty-import|preview-toggle|id="export"|ForeverEnchantExport\.zip|Download snapshot|Import recipes/i);
});
test("public JS does not read locally supplied snapshots or expose update handlers",()=>{
 const js=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","app.js"),"utf8");
 assert.doesNotMatch(js,/storageKey|importSnapshot|openImport|URL\.createObjectURL|new Blob|import-submit/);
 assert.match(js,/normalizePublished\(await response\.json\(\)\)/);
});

test("groups recipe names by meaningful in-game category in first-seen order",()=>{
 const {groupRecipes}=require("../app.js");
 const recipes=[
  {id:"1",name:"Test A",category:"Other",sourceCategory:"Reagents"},
  {id:"2",name:"Enchant Bracer - Test A",category:"Bracer",sourceCategory:"Bracer Enchants"},
  {id:"3",name:"Test B",category:"Other",sourceCategory:"Reagents"},
  {id:"4",name:"Enchant Boots - Test",category:"Boots",sourceCategory:"Classic"}
 ];
 const groups=groupRecipes(recipes);
 assert.deepEqual(groups.map(g=>g.label),["Reagents","Bracer Enchants","Boot Enchants"]);
 assert.deepEqual(groups[0].recipes.map(r=>r.id),["1","3"]);
});
test("searches recipe names, materials and categories; favorites filter intersects search",()=>{
 const {filterRecipes}=require("../app.js");
 const recipes=[
  {id:"1",name:"Enchant Bracer",category:"Bracer",reagents:[{name:"Dust"}]},
  {id:"2",name:"Enchant Boots",category:"Boots",reagents:[{name:"Shard",alternatives:["Dust"]}]}
 ];
 const isFav=r=>r.id==="2";
 assert.equal(filterRecipes(recipes,"dust",isFav,false).length,2);
 assert.deepEqual(filterRecipes(recipes,"dust",isFav,true).map(r=>r.id),["2"]);
 assert.deepEqual(filterRecipes(recipes,"bracer enchants",isFav,false).map(r=>r.id),["1"]);
});
test("minimal UI exposes only the profession title, skill and two recipe panes",()=>{
 const html=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","index.html"),"utf8");
 assert.doesNotMatch(html,/class="hero"|class="stats"|known-count|category-count|material-count|category-list/);
 assert.match(html,/id="recipe-list"/);assert.match(html,/id="details"/);
});
