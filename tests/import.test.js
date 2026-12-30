const test=require("node:test");
const assert=require("node:assert/strict");
const {normalize,slotFor}=require("../app.js");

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
