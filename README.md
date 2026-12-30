# Enchanting Grimoire — Pepper Fran

An unofficial, original fantasy-themed browser for **learned Enchanting recipes** in WoW Forever. No Blizzard credentials are needed when using the addon. The site is static and can be deployed to GitHub Pages.

The repository initially contains an **empty, explicitly marked snapshot**, not fabricated recipes. The sample grimoire is for testing the interface only.

## Publish the website

1. In GitHub, go to this repository's Settings → Pages.
2. Select **Deploy from a branch**, branch **main**, folder **/ (root)**, and Save.
3. Visit the URL displayed by Pages once the deployment succeeds. For `pepperfran/forever-entchanting` the expected URL is `https://pepperfran.github.io/forever-entchanting/`.

## Export your in-game Enchanting recipes

1. Download `downloads/ForeverEnchantExport.zip`.
2. Unzip it so the folder `ForeverEnchantExport` is directly inside `World of Warcraft/_forever_/Interface/AddOns/`. It must contain the TOC and Lua files (no extra folder level).
3. Restart the client or /reload, and enable the addon on the character selection screen. If the interface version changed, enable "Load out of date AddOns" if necessary.
4. Log in to **Pepper Fran**, open your own Enchanting profession, wait for the recipe list to populate, then type **`/enchant-export`** (alias **`/eeexport`**).
5. Copy the selected JSON using Ctrl+C (Cmd+C on macOS, if supported by your client).
6. Open the website, click **Import recipes**, paste and press **Import snapshot**.

The exporter uses the Forever-specific `C_TradeSkillUI.GetAllRecipeIDs`, `GetRecipeInfo`, and `GetRecipeSchematic` APIs. It reads all learned, non-dummy recipes rather than relying on current recipe filters. It exports recipe IDs, actual localized names, category, recipe description when available, difficulty, favorite status, basic reagent IDs/names and quantities, plus character name and skill. No bag or bank inventory, authentication credentials, or account details are collected. If item names are not cached, reopen the export after a few seconds. A copy remains in `ForeverEnchantExportDB.lastExport` in the addon's SavedVariables after logout or /reload.

**Testing status:** the addon is written against the documented Forever API (1.60.x). Its logic and JSON format can be tested locally with mocks, but it does not claim live client testing.

## Update the public recipe list

An import is private to the importing browser (local storage). To show the same recipes to all visitors, click **Download snapshot** after import and replace **`data/character.json`** in this repository with the downloaded file. Commit the change. GitHub Pages rebuilds the public archive. Alternatively, send the export JSON to your assistant to update the repository.

Only intentionally publish data you want visitors to see: character name, skill, recipes, and materials. The website has no backend and no account login.

## Optional Blizzard API sync

Third-party research confirms the Forever endpoint `GET /profile/wow/character/{first}-{surname}/professions?namespace=profile-forever-eu` serves known recipes. The API requires a Blizzard developer application and client-credentials access token. No public credentials are included here and the public snapshot from early December did not yet list Pepper Fran as an enchanter.

If you have your own Blizzard developer application, set environment variables **BLIZZARD_CLIENT_ID** and **BLIZZARD_CLIENT_SECRET** privately in your shell. Optionally set **WOW_CHARACTER** and **WOW_REGION** (defaults: Pepper Fran, eu), then run:

```sh
python3 scripts/sync_blizzard.py
```

The script verifies the Enchanting profession, retrieves learned recipes, and attempts to enrich the list with static recipe reagent details. It preserves any existing public snapshot if Enchanting or learned recipes are absent. Review the resulting `data/character.json` before committing. Do not store credentials in the repository or paste credentials into the browser importer. The website also accepts raw Blizzard professions JSON, but recipes without reagent details will be flagged as such.

## Local development and tests

```sh
python3 -m http.server 8000
# Open http://localhost:8000
node --test tests/import.test.js
```

### Data sources

- Forever API documentation: https://wowaddons.gg/forever-api/C_TradeSkillUI
- Profession data types: https://braden1996.github.io/wow-forever-luau-types/
- Community research on the Forever character endpoint: https://github.com/cageymage/fuzion/issues/101
- Static API coverage: https://wowdb.dev/forever-api

The app does not reproduce Blizzard's game UI assets, icons, or artwork. The design is independently drawn using CSS. World of Warcraft and related names belong to their respective owners; this is a fan-made, unaffiliated tool.
