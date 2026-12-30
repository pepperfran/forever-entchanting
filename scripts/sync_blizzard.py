#!/usr/bin/env python3
"""Pull a public Forever profession snapshot using your own Blizzard API application.
Credentials stay in environment variables; never commit them.
"""
import base64
import concurrent.futures
import datetime
import json
import os
import pathlib
import sys
import urllib.parse
import urllib.request

REGION = os.environ.get("WOW_REGION", "eu").lower()
CHARACTER = os.environ.get("WOW_CHARACTER", "Pepper Fran")
SLUG = CHARACTER.strip().lower().replace(" ", "-")
ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "character.json"

def read_json(url, headers=None, data=None):
    req = urllib.request.Request(url, data=data, headers=headers or {})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)

def local(v):
    if isinstance(v, str): return v
    if isinstance(v, dict): return v.get("en_US") or v.get("en_GB") or next((x for x in v.values() if isinstance(x,str)), "")
    return ""

def api(token, path, namespace):
    url = f"https://{REGION}.api.blizzard.com{path}?" + urllib.parse.urlencode({"namespace": namespace, "locale": "en_US"})
    return read_json(url, {"Authorization": f"Bearer {token}"})

def recipe(token, entry):
    id_ = int(entry["id"])
    obj = {"id": id_, "name": local(entry.get("name")) or f"Recipe #{id_}", "category": "Other", "reagents": None}
    try:
        detail = api(token, f"/data/wow/recipe/{id_}", f"static-forever-{REGION}")
        obj["name"] = local(detail.get("name")) or obj["name"]
        obj["description"] = local(detail.get("description"))
        if isinstance(detail.get("reagents"), list):
            obj["reagents"] = [
                {"id": reagent.get("reagent",{}).get("id"),
                 "name": local(reagent.get("reagent",{}).get("name")),
                 "quantity": reagent["quantity"]}
                for reagent in detail["reagents"] if reagent.get("quantity")
            ]
    except Exception as exc:
        # Keep the verified learned recipe even when details are unavailable.
        print(f"Recipe {id_}: details unavailable ({type(exc).__name__})", file=sys.stderr)
    return obj

def main():
    if REGION not in {"eu","us","kr","tw"}:
        raise SystemExit("Set WOW_REGION to eu, us, kr, or tw.")
    client_id=os.environ.get("BLIZZARD_CLIENT_ID")
    secret=os.environ.get("BLIZZARD_CLIENT_SECRET")
    if not client_id or not secret:
        raise SystemExit("Set BLIZZARD_CLIENT_ID and BLIZZARD_CLIENT_SECRET in your environment.")
    auth=base64.b64encode(f"{client_id}:{secret}".encode()).decode()
    token=read_json("https://oauth.battle.net/token", {"Authorization":f"Basic {auth}","Content-Type":"application/x-www-form-urlencoded"}, b"grant_type=client_credentials")["access_token"]
    profile=api(token, "/profile/wow/character/"+urllib.parse.quote(SLUG,safe="-")+"/professions", f"profile-forever-{REGION}")
    profession=next((x for x in profile.get("primaries",[])+profile.get("secondaries",[]) if x.get("profession",{}).get("id")==333 or local(x.get("profession",{}).get("name")).lower()=="enchanting"),None)
    if profession is None:
        raise SystemExit("Blizzard's profile does not list Enchanting yet. Existing snapshot preserved.")
    tiers=profession.get("tiers") or [profession]
    entries={r["id"]:r for t in tiers for r in t.get("known_recipes",[]) if r.get("id")}
    if not entries:
        raise SystemExit("No known recipes returned; existing snapshot preserved. Use the addon instead.")
    tier=max(tiers,key=lambda x:x.get("max_skill_points",0))
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        recipes=list(pool.map(lambda entry: recipe(token,entry), entries.values()))
    snapshot={"schema":1,"character":local(profile.get("character",{}).get("name")) or CHARACTER,"region":REGION.upper(),"faction":"Horde" if SLUG=="pepper-fran" else "","gameType":"Normal" if SLUG=="pepper-fran" else "","profession":"Enchanting","source":"Blizzard professions API","exportedAt":datetime.datetime.now(datetime.timezone.utc).isoformat(),"skill":tier.get("skill_points"),"maxSkill":tier.get("max_skill_points"),"recipes":recipes}
    temp=OUT.with_suffix(".tmp")
    temp.write_text(json.dumps(snapshot,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    temp.replace(OUT)
    print(f"Wrote {len(recipes)} learned recipes to {OUT.relative_to(ROOT)}.")

if __name__=="__main__":
    main()
