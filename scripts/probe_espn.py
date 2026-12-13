"""One-off: look for playoff-odds fields in ESPN's league data. Prints field names and those values only."""
import json, os, re
from espn_api.football import League
cfg = json.load(open("league.json"))
lg = League(league_id=int(cfg["leagueId"]), year=int(cfg["season"]), espn_s2=os.environ["ESPN_S2"], swid=os.environ["ESPN_SWID"])
pat = re.compile(r"playoff|odds|pct|percent|chance|prob|clinch|elimin|magic", re.I)
seen = {}
def walk(x, path):
    if isinstance(x, dict):
        for k, v in x.items():
            p = f"{path}.{k}"
            if pat.search(k) and not isinstance(v, (dict, list)):
                seen.setdefault(re.sub(r"\[\d+\]", "[]", p), []).append(v)
            walk(v, p)
    elif isinstance(x, list):
        for i, v in enumerate(x[:40]):
            walk(v, f"{path}[{i}]")
for view in ["mTeam", "mStandings", "mStatus", "mSettings", "mNav", "mPendingTransactions", "mMatchupScore", "kona_playercard"]:
    try:
        data = lg.espn_request.league_get(params={"view": view})
    except Exception as e:
        print(view, "error", e); continue
    seen.clear(); walk(data, view)
    print(f"== {view}: top keys {sorted(data.keys())[:30]}")
    for k, v in seen.items():
        print(f"   {k}: {v[:12]}")
