-- Local mock, not a live-client test.
SlashCmdList={}
UIParent={}
local UI={}
local mt={__index=function(_, key) if key=="CreateFontString" then return function() return setmetatable({},mt) end end return function() end end}
-- Capture all UI method calls as no-ops; initialize mocked objects with the same metatable.
mt.__index=function(_,k)
    if k=="CreateFontString" then return function() return setmetatable({},mt) end end
    return function() end
end
CreateFrame=function() return setmetatable({},mt) end
UnitName=function() return "Pepper","Fran" end
GetCurrentRegion=function() return 3 end
UnitFactionGroup=function() return "Horde" end
date=os.date
C_Item={GetItemNameByID=function(id) return ({[100]="Dust \"of light\"",[101]="Essence\\Shard"})[id] end,RequestLoadItemDataByID=function() end}
C_TradeSkillUI={
 GetBaseProfessionInfo=function() return {professionID=333,skillLevel=300,maxSkillLevel=300} end,
 GetChildProfessionInfo=function() return {professionID=333,skillLevel=300,maxSkillLevel=300} end,
 GetAllRecipeIDs=function() return {11,12,13,11} end,
 GetRecipeInfo=function(id) return {recipeID=id,learned=id~=12,isDummyRecipe=id==13,name="Enchant Bracer - Test",categoryID=1,favorite=true,relativeDifficulty=1} end,
 GetCategoryInfo=function() return {name="Bracer"} end,
 GetRecipeDescription=function() return "Test\nSecond line" end,
 GetRecipeSchematic=function() return {reagentSlotSchematics={{reagentType=1,quantityRequired=3,reagents={{itemID=100},{itemID=101}}}}} end
}
dofile("addon/ForeverEnchantExport/ForeverEnchantExport.lua")
SlashCmdList.FOREVERENCHANTEXPORT()
assert(ForeverEnchantExportDB and ForeverEnchantExportDB.lastExport)
local f=assert(io.open("/tmp/forever-addon-mock.json","w"))
f:write(ForeverEnchantExportDB.lastExport)
f:close()
