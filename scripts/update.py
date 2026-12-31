#!/usr/bin/env python3
"""Pulls the current season from ESPN and saves it to data/<season>.json for the site.

Runs on GitHub Actions every day. Needs two secrets for a private league:
ESPN_S2 and ESPN_SWID. ANTHROPIC_API_KEY is optional: with it, recaps are
written by Claude; without it, the script writes its own short recaps.
Saved Claude recaps are reused, so daily runs only call Claude for newly
finished games or games whose score changed (ESPN stat corrections).
Each finished week also gets power rankings and a Claude-written roundup article
in data/articles/<season>.json. Those are written once, and redone only when the article style changes.
It also saves the league settings (for the Rules page) and the draft with each pick's
points so far; Claude's draft-grade blurbs are rewritten at most once per NFL week.
Each finished week gets its weekly awards (high score, lucky win and so on) for the manager
pages, and each season keeps its roster straight out of the draft and its final roster.
Every league player's weekly NFL stats go in data/players/<season>.json for the app's player pages.
"""
import datetime
import hashlib
import io
import urllib.parse
import json
import os
import pathlib
import re
import sys
import time

import requests
from espn_api.football import League

ROOT = pathlib.Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "league.json").read_text())

# Manager id -> (first name, last name if known). Used to match ESPN owners.
MANAGERS = {
    "josh": ("Josh", "Muska"),
    "brett": ("Brett", "Reuter"),
    "kyle": ("Kyle", None),
    "brandon": ("Brandon", "Chojnacki"),
    "keith": ("Keith", "Sheridan"),
    "brad": ("Brad", "Trott"),
    "reis": ("Reis", "Bailey"),
    "noah": ("Noah", "Florias"),
    "tyler": ("Tyler", "Call"),
    "cody": ("Cody", "Jackson"),
}
BENCH_SLOTS = {"BE", "IR"}


def match_manager(team):
    override = CFG.get("managers", {}).get(str(team.team_id))
    if override:
        return override
    for owner in team.owners or []:
        first = (owner.get("firstName") or "").strip().lower()
        last = (owner.get("lastName") or "").strip().lower()
        for mid, (f, l) in MANAGERS.items():
            if first == f.lower() or (l and last == l.lower()):
                return mid
    return None


def team_logo(team):
    """The picture the manager set in ESPN Fantasy, or None if it's still ESPN's stock one."""
    url = str(getattr(team, "logo_url", "") or "").strip()
    if url.startswith("//"):
        url = "https:" + url
    elif url.startswith("http://"):
        url = "https://" + url[7:]
    return url if url.startswith("https://") and "default_logos" not in url else None


def save_logo(team_id, url, cookies):
    """ESPN only shows uploaded pictures to people who are logged in, so keep a small copy the app can
    load. Returns its path, or None. A picture is only downloaded again when its link changes."""
    host = urllib.parse.urlparse(url).hostname or ""
    folder = ROOT / "data" / "logos"
    path = folder / f"{team_id}-{hashlib.md5(url.encode()).hexdigest()[:10]}.webp"
    if not path.exists():
        try:
            from PIL import Image, ImageOps
            # The login only ever goes to ESPN itself; a picture's link can point anywhere.
            login = cookies if host == "espn.com" or host.endswith(".espn.com") else None
            r = requests.get(url, cookies=login, timeout=20)
            if not r.ok:
                raise ValueError(f"ESPN answered {r.status_code}")
            img = ImageOps.exif_transpose(Image.open(io.BytesIO(r.content))).convert("RGBA")
            img = ImageOps.fit(img, (400, 400))
            out = io.BytesIO()
            img.save(out, "WEBP", quality=85)
        except Exception as e:
            print(f"::warning::Couldn't save the picture for ESPN team {team_id} ({type(e).__name__}: {e}).")
            return None
        folder.mkdir(parents=True, exist_ok=True)
        path.write_bytes(out.getvalue())
        print(f"Saved a new picture for ESPN team {team_id}.")
    for old in folder.glob(f"{team_id}-*.webp"):
        if old != path:
            old.unlink()
    return path.relative_to(ROOT).as_posix()


def owner_name(team):
    for owner in team.owners or []:
        name = " ".join(x for x in (owner.get("firstName"), owner.get("lastName")) if x)
        return name or owner.get("displayName") or ""
    return ""


def pick(key, options):
    """Stable choice so a recap doesn't change wording every run."""
    h = int(hashlib.md5(key.encode()).hexdigest(), 16)
    return options[h % len(options)]


def who(side):
    mid = side.get("manager")
    return MANAGERS[mid][0] if mid in MANAGERS else (side.get("name") or "Someone")


def pts(x):
    return f"{x:.2f}"


def best_bench_swap(side):
    """Biggest gain from swapping a bench player in for a starter at the same position."""
    best = None
    for b in side["bench"]:
        for s in side["starters"]:
            if b["pos"] == s["pos"] and b["pts"] > s["pts"]:
                gain = b["pts"] - s["pts"]
                if not best or gain > best[0]:
                    best = (gain, b, s)
    return best


def auto_recap(m, week_hi, week_lo):
    h, a = m["home"], m["away"]
    if h["score"] == a["score"]:
        return f"{who(h)} and {who(a)} tied at {pts(h['score'])}. Nobody's happy."
    W, L = (h, a) if h["score"] > a["score"] else (a, h)
    margin = W["score"] - L["score"]
    ws, ls, k = pts(W["score"]), pts(L["score"]), m["key"]
    w, l = who(W), who(L)

    if margin < 2:
        lead = pick(k, [f"{w} survived {l} by {pts(margin)}, {ws}-{ls}.",
                        f"{w} got past {l} by a hair, {ws}-{ls}. A {pts(margin)}-point game."])
    elif margin < 8:
        lead = pick(k, [f"{w} edged {l}, {ws}-{ls}.", f"{w} held off {l}, {ws}-{ls}."])
    elif margin < 25:
        lead = pick(k, [f"{w} beat {l}, {ws}-{ls}.", f"{w} took care of {l}, {ws}-{ls}."])
    elif margin < 45:
        lead = pick(k, [f"{w} handled {l} with room to spare, {ws}-{ls}.",
                        f"{w} never let {l} get close, winning {ws}-{ls}."])
    else:
        lead = pick(k, [f"{w} ran {l} out of the building, {ws}-{ls}. That's a {pts(margin)}-point beating.",
                        f"{w} buried {l}, {ws}-{ls}, winning by {pts(margin)}."])

    parts = [lead]
    if W["starters"]:
        top = max(W["starters"], key=lambda p: p["pts"])
        parts.append(f"{top['name']} led the way with {pts(top['pts'])}.")
    if W["score"] == week_hi:
        parts.append("It was the highest score of the week.")
    if L["score"] == week_lo:
        parts.append(f"{l} also posted the lowest score of the week.")

    swap = best_bench_swap(L)
    if swap and swap[0] > margin:
        gain, b, s = swap
        parts.append(f"The painful part: {b['name']} scored {pts(b['pts'])} on {l}'s bench while "
                     f"{s['name']} put up {pts(s['pts'])} in the lineup. That swap alone wins it.")
    elif swap and swap[0] >= 8:
        gain, b, s = swap
        parts.append(f"{l} also left {b['name']} ({pts(b['pts'])}) on the bench.")
    return " ".join(parts)


# Josh, December 31: cut the filler. Shared by everything Claude writes, so editing it changes every style ID.
NO_FILLER = (
    "Cut the filler. Every sentence has to tell the reader something new that happened or is coming. State a fact and "
    "move on: never follow it with a comment on how big, close, costly or surprising it was. Those comments usually "
    "hang on the end of a sentence (\"Henry scored 0.4, which is a deep hole to dig out of\", \"he lost by less than a "
    "point, which is a long way to travel for a finish like that\", \"more than enough to flip the game\"), so end "
    "the sentence at the fact. Don't say the same thing twice in different words, don't announce that something was the "
    "story, the difference or the whole game, and don't use a figure of speech where the plain fact does the job (\"had "
    "his own hole to climb out of\", \"had their own swings\", \"led the way\"). Never write a line that would be true "
    "in any week (\"Kyle will have a full week to set his lineup\"), and stop when the facts run out: there's no need "
    "for a closing line. Say who advanced or who plays next only once. Short doesn't mean a stat sheet, though: "
    "connect the facts the way a person would tell it, so each one leads to the next. When "
    "you're done, read it again and delete every sentence and clause a reader wouldn't miss. Shorter is better than "
    "padded to length.\n"
)


RECAP_STYLE = (
    "You write game recaps for this friends' fantasy football league's website. Your readers are the ten managers: "
    "they know football and the players, and they've already seen the score and the lineups, which are printed "
    "right above your recap. Tell them how the game was won. Write one paragraph of 3 or 4 sentences, 45 to 75 "
    "words, plain text, no headline.\n"
    + NO_FILLER +
    "Before writing, decide what this game will be remembered for, and open with that: one player's huge or awful day, "
    "a bench call that decided it, a favorite going down, a blowout, a season ending. Don't open with "
    "\"X beat Y\" and the score. openings_already_used has the first sentences of other recent recaps; open in a "
    "different way from all of them, with a different kind of sentence.\n"
    "Work the final score in once, wherever it reads naturally. Say how close it was only when that's the story, and "
    "never write \"a margin of\" or give a point margin beside the score.\n"
    "Name two to four players in all, the ones who decided it. Give a player's points when they matter, and don't "
    "string players together in a list with points after each name. Compare to a projection at most once. "
    "Bring up a bench or lineup call only if it would have changed the result or was the most interesting thing in the "
    "game; most recaps don't need one, and never point out a call that wouldn't have mattered.\n"
    "End on something from the game or on what's next. Give the teams' records only if the result changed something "
    "worth saying, like a streak, first place or a playoff spot. In a playoff game, say who advances or goes home. "
    "In a consolation game, don't point out that nothing was at stake.\n"
    "Sound like a good beat writer talking to people who watched: plain words, normal verbs, sentences of different "
    "lengths. Leave out stock recap phrases (\"led the way\", \"led the "
    "winners\", \"chipped in\", \"the lineup call that stands out\", \"left points on the bench\", \"wasn't enough\", "
    "\"moves to\", \"falls to\", \"in the end\"), long dashes, not-this-but-that contrasts, and a last line that sums up "
    "or draws a lesson. Never mention the data, the facts you were given or anything that's missing from them.\n"
    "This is coverage, not a roast: don't mock or pile on anyone, and treat every manager the same. Refer to people by "
    "manager name. Team names are only names, never material for jokes, and usually not needed. "
    "Use only the facts below; don't invent injuries, trades, quotes, history or how a play happened. You only see "
    "this one game, so don't call anything the best or worst of the week unless notes says so. "
    "Player availability: a player may have a status. \"bye\" means his NFL team didn't play that week; "
    "\"out\" means he wasn't expected to play (injured, suspended or inactive); anything else is his ESPN "
    "injury designation. Never criticize a manager for benching a player who was on bye, out, suspended or "
    "injured. Only call something a bad lineup decision when the benched player was available and outscored "
    "the starter he could have replaced. If a starter was out, mention it plainly, without blame."
)
RECAP_CHECK = (
    "Fact-check this fantasy football recap against the data below, one claim at a time: every number, who played for "
    "which manager, starter or bench, who was out, who advanced. Check any claim about a group (\"every other "
    "starter\", \"the only one above 12\", \"most of his lineup\") against every player it covers, one by one. If a "
    "claim is wrong, misleading or not in the data, fix it or cut it. Also cut any comment hung on the end of a fact. "
    "Change nothing else, and keep both final scores. Reply with only the final recap: no notes, no list of changes."
)
# Saved Claude recaps are only reused when they were written with this exact style,
# so editing the prompt above rewrites every recap on the next run...
RECAP_STYLE_ID = hashlib.md5((RECAP_STYLE + RECAP_CHECK).encode()).hexdigest()[:10]
# ...except the ones written with these older styles, which stay as they are. Empty this to redo them.
KEEP_RECAP_STYLES = {"fa939edeea"}  # weeks 1-15 of 2026, before the December 28 rewrite


def ask_claude(prompt, label, max_tokens=1500):
    """Claude's reply as text, or None if there's no key or it fails (it retries when busy)."""
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        return None
    for attempt in range(5):
        try:
            r = requests.post(
                "https://api.anthropic.com/v1/messages",
                headers={"x-api-key": key, "anthropic-version": "2023-06-01",
                         "content-type": "application/json"},
                json={"model": CFG.get("recapModel", "claude-sonnet-5-5"), "max_tokens": max_tokens,
                      "messages": [{"role": "user", "content": prompt}]},
                timeout=180,
            )
            if r.status_code in (429, 500, 502, 503, 529):
                # Rate limited or busy: wait and try again.
                wait = float(r.headers.get("retry-after") or 0) or 10 * (attempt + 1)
                print(f"Claude busy for {label} ({r.status_code}), retrying in {wait:.0f}s")
                time.sleep(min(wait, 90))
                continue
            r.raise_for_status()
            body = r.json()
            if body.get("stop_reason") == "max_tokens":
                print(f"::warning::Claude's {label} was cut off; it will try again next run.")
                return None
            text = "".join(b.get("text", "") for b in body.get("content", []) if b.get("type") == "text")
            time.sleep(2)  # stay well under new-account rate limits
            return text.strip() or None
        except Exception as e:  # never let Claude break the update
            print(f"::warning::Claude failed on {label}: {e}")
            return None
    print(f"::warning::Claude was too busy to write {label}; it will try again next run.")
    return None


# The comment hung on the end of a fact, which is most of the filler.
FILLER = re.compile(r", which (?:is|was) (?:a|an|the|one|about|enough|more|too|not|never)\b|\bmore than enough to\b"
                    r"|\bturned out to be the (?:whole|difference)\b|\bwith room to spare\b", re.I)


def recap_problem(text, m):
    """What a recap got wrong that's easy to check, or None."""
    nums = {round(float(n), 2) for n in re.findall(r"\d+(?:\.\d+)?", text)}
    if not {round(m["home"]["score"], 2), round(m["away"]["score"], 2)} <= nums:
        return "it has to include both teams' final scores, exactly as given"
    if re.search(r"\b(?:the|this) data\b|\bmargin of\b", text, re.I):
        return 'it can\'t mention the data or say "margin of"'
    if FILLER.search(text):
        return ("a sentence ends with a comment on the fact it just gave (\", which is...\", \"more than enough to...\"). "
                "End the sentence at the fact")
    return None


def first_sentence(text):
    return re.split(r"(?<![A-Z])(?<!No)(?<!Jr)(?<!Sr)(?<!St)(?<!vs)\. ", text, maxsplit=1)[0]


def ai_recap(m, week, fallback, records=None, stakes=None, used=()):
    if not os.environ.get("ANTHROPIC_API_KEY"):
        return None
    records = records or {}

    def rec(s):
        r = records.get(s["espnId"])
        return r and f"{r['w']}-{r['l']}" + (f"-{r['t']}" if r["t"] else "")

    facts = {
        "week": week,
        "playoff_game": m.get("type") == "WINNERS_BRACKET",
        **(stakes or {}),
        "teams": [
            {"manager": who(s), "team_name": s["name"], "score": s["score"],
             "record_after_this_game": None if m["playoff"] else rec(s),
             "starters": s["starters"], "bench": s["bench"]}
            for s in (m["home"], m["away"])
        ],
        "notes": fallback,
        "openings_already_used": list(used),
    }
    prompt = RECAP_STYLE + "\n\n" + json.dumps(facts)
    text = ask_claude(prompt, f"recap for {m['key']}", max_tokens=2500)
    problem = text and recap_problem(text, m)
    if problem:
        # One more try. Whatever comes back is kept, so a stubborn one can't cost a call every run.
        fixed = ask_claude(f"{prompt}\n\nYour last draft:\n{text}\n\nRewrite it: {problem}. Reply with only the recap.",
                           f"recap for {m['key']}, second try", max_tokens=2500)
        text = fixed or text
    if text:
        # A second look against the facts, like previews get. Kept only if it still reads like a recap.
        checked = ask_claude(f"{RECAP_CHECK}\n\nThe recap:\n{text}\n\nThe data:\n{json.dumps(facts)}",
                             f"recap check for {m['key']}", max_tokens=4000)
        if checked and len(checked.split()) >= 25 and "\n" not in checked and not recap_problem(checked, m):
            text = checked
    return text


# How previews, roundups, rankings and draft blurbs should sound, on top of each one's own rules
# (RECAP_STYLE has its own version). Editing this changes the style ID of all of them.
SOUND_HUMAN = (
    "Sound like a person who watched the games, talking to friends who did too: plain words, normal verbs, sentences "
    "of different lengths. State the point; don't announce it first or sum it up after. No long dashes, no "
    "not-this-but-that contrasts, no lists of three made to sound complete, and no \"-ing\" phrase tacked on the end "
    "to explain what a fact means (\"highlighting\", \"underscoring\", \"showing why\"). Skip inflated or stock words "
    "(\"dominant\", \"statement win\", \"testament\", \"pivotal\", \"solidify\", \"cement\", \"narrative\", \"boasts\", "
    "\"serves as\"). Don't start sentence after sentence the same way. Never mention the data, the facts you were "
    "given or anything that's missing from them. "
    + NO_FILLER
)


PREVIEW_STYLE = (
    "You write matchup previews for this friends' fantasy football league's app. Preview the game below, which "
    "hasn't been played: four short paragraphs separated by blank lines, 120 words at most in total, plain text, "
    "no headline.\n"
    "Paragraph 1, the game: what's at stake if it's a playoff game or a tight race, and the real difference between "
    "the two teams. For a consolation or placement game, say so plainly and never treat it as a title game.\n"
    "Paragraph 2, the first manager's players, and paragraph 3, the second manager's: one or two players each, the "
    "ones with the most interesting weeks. Name the manager once, at the start of the paragraph (\"For Sam, ...\" or "
    "\"Sam has ...\"), and after that use only the players' names.\n"
    "Paragraph 4, the closer: one or two sentences, the way a sportswriter signs off, naming one player on each team "
    "to watch and why. Pick players you haven't covered yet, and prefer an under-the-radar one: a bench or flex "
    "player heating up, a great matchup, a big game against this opponent before. An injury can be the reason only "
    "if it's the biggest question in the game, and then say what makes it big. Never tell a manager to check a "
    "status or tag. It has to add something new: no summing up, no hype, no prediction. Vary the wording, for "
    "example: \"Two to watch: Cy Dunn, who has carried 20 times a game since Week 13, and Sam's Lee Cole, who "
    "burned Chicago for 140 yards last season.\" or \"Dunn is the sleeper here. He has scored in double figures "
    "three weeks running, and Houston allows the second-most points to running backs.\"\n"
    "For each player, make one clear point in a full sentence and say why it's good or bad news for this week: his "
    "NFL matchup, his scoring or workload going up or down, how he did against the same NFL team, or an injury. "
    "Someone who hasn't seen the data has to follow every sentence on the first read. Finish with one player before "
    "starting the next. An example of the style, with made-up names: \"Sam has two receivers going in opposite "
    "directions. Al Reed has averaged 24 points over his last three games, up from 16 on the season, and Denver "
    "allows the third-most points to receivers. Bo Hill is questionable, and he had only two catches against Miami "
    "last season.\"\n"
    "Write like a good beat reporter: plain, specific, natural sentences, no filler. Read each one aloud in your "
    "head. Never put a possessive in front of a player's full name after a pronoun (\"His Trevor Lawrence\"), and "
    "don't start sentence after sentence with \"Keith's\" or \"Josh's\". Don't write \"the same defense\" or \"those "
    "same Giants\": name the NFL team. Say \"over his last three games\", not \"lately\". Workload is targets for "
    "receivers and tight ends and carries for running backs (\"he's up to 12 targets a game over his last three\"); "
    "never say chances, usage or opportunities. Use at most eight numbers. Don't open with both managers' records, "
    "don't restate the projected score unless it's unusually close or lopsided, and don't call a player the hottest, best or "
    "most anything unless the data shows it. "
    "Never write things like \"look to\", \"all eyes on\", \"sets the stage\", \"will need to\", \"swing\", \"on "
    "paper\", \"bragging rights\", \"pride on the line\" or \"in what promises to be\". Don't mention a kicker or a "
    "defense unless one is out with nobody to replace him. Don't predict a winner. "
    "No roasts, and treat both managers the same. Refer to people by manager name, never by team name. "
    "Use only facts in the data; don't invent injuries, trades, quotes or history. "
    "Lineups can still change, so talk about players as being on a manager's team, not as locked-in starters.\n"
    + SOUND_HUMAN + "\n"
    "The data: status is a player's ESPN injury tag, or \"bye\" or \"out\" if he isn't playing; no status means he's "
    "healthy. recent_points are his last games, oldest first. season_average and last_3_average are fantasy points "
    "per game played; targets and carries are per game. nfl_opponent is this week's NFL opponent (@ means away). "
    "matchup says how many fantasy points that NFL defense allows to his position compared with the other 31; copy "
    "its wording exactly, and no matchup means the defense is about average, so don't mention it. earlier_vs_this_opponent is only "
    "this season's games. past_seasons_vs_this_opponent is his NFL regular season games against that team over the "
    "last three seasons, as real stats, not fantasy points: when a player you're covering has a standout game or a "
    "clear pattern there, include it, and always say it was last season or give the year. Cover at least one in the "
    "preview if there is one. Never mention past seasons for a player without it, or say he hasn't faced a team "
    "before. One big or bad game isn't a trend. Records and points cover the regular season; last_three_scores are "
    "the team's own scores, oldest first, and may include playoff games: only mention them if there's a clear "
    "pattern, and make clear whose scores you're comparing."
)
PREVIEW_CHECK = (
    "Fact-check this fantasy football matchup preview against the data below, one claim at a time: every number, "
    "rank, week, \"last game\", \"week before\", streak, trend, home or away, injury tag, and which manager's team "
    "each player is on. Work out averages, gaps and orders yourself. If a claim is wrong, misleading or not in the "
    "data, fix it or cut it. Also fix any sentence a reader couldn't follow on the first read or that sounds unnatural out "
    "loud, and take out any long dash, not-this-but-that contrast or line that only sums up. Keep the four paragraphs "
    "and change nothing else. In the data, "
    "matchup compares that NFL defense with the other 31 and its wording must be copied exactly; @ means the "
    "player's NFL team is away; targets and carries are per game; "
    "past_seasons_vs_this_opponent is real NFL stats from the last three seasons, and any mention of one must say the year or last season. "
    "Reply with only the final preview text: no notes, no list of changes."
)
# Raise the number when the facts previews are given change enough to rewrite the current week's.
PREVIEW_STYLE_ID = hashlib.md5((PREVIEW_STYLE + PREVIEW_CHECK + "8").encode()).hexdigest()[:10]


def not_playing(p):
    s = p.get("status") or ""
    return s in ("bye", "out", "doubtful") or "reserve" in s or "suspen" in s


def preview_names(text, m):
    """The game's players the preview mentions, and whether each was unavailable when it was written."""
    squad = [p for s in (m["home"], m["away"]) for p in s["starters"] + s["bench"]]
    # Claude often drops the suffix ("Deebo Samuel") or uses just the last name once it's clear.
    short = {p["name"]: re.sub(r" (Jr\.?|Sr\.?|II|III|IV|V)$", "", p["name"]) for p in squad}
    last = [n.split()[-1] for n in short.values()]

    def named(n):
        tail = short[n].split()[-1]
        return short[n] in text or (last.count(tail) == 1 and re.search(rf"\b{re.escape(tail)}\b", text))
    return {p["name"]: not_playing(p) for p in squad if named(p["name"])}


def preview_is_stale(prev, m):
    """True when someone the preview mentions has since left both teams or been ruled out."""
    now = preview_names(" ".join(prev.get("previewNames") or {}), m)
    return any(name not in now or (now[name] and not was) for name, was in (prev.get("previewNames") or {}).items())


def matchup_ranks(league, week):
    """{position: {NFL team: rank}} by fantasy points each defense allows to it: 1 allows the most."""
    from espn_api.football.constant import PRO_TEAM_MAP
    got = league.espn_request.league_get(params={"view": "mPositionalRatings", "scoringPeriodId": week})
    out = {}
    for pos, r in ((got.get("positionAgainstOpponent") or {}).get("positionalRatings") or {}).items():
        allowed = {PRO_TEAM_MAP.get(int(t)): v["average"] for t, v in r["ratingsByOpponent"].items() if int(t)}
        out[DEFAULT_POS.get(int(pos))] = {t: i + 1 for i, t in enumerate(sorted(allowed, key=lambda t: -allowed[t]))}
    return out


PAST_STATS = {"QB": ("passingYards", "passingTouchdowns", "interceptions", "rushingYards", "rushingTouchdowns"),
              "RB": ("rushingYards", "rushingTouchdowns", "receptions", "receivingYards", "receivingTouchdowns"),
              "WR": ("receptions", "receivingYards", "receivingTouchdowns"),
              "TE": ("receptions", "receivingYards", "receivingTouchdowns")}


def past_games(player_id, pos, team, year):
    """His regular-season games against an NFL team (by ESPN id) in one past season, from ESPN's public game log."""
    r = requests.get(f"https://site.web.api.espn.com/apis/common/v3/sports/football/nfl/athletes/{player_id}/gamelog",
                     params={"season": year}, headers={"User-Agent": "Mozilla/5.0"}, timeout=20)
    if r.status_code in (400, 404):  # no games that season
        return []
    r.raise_for_status()
    log = r.json()
    names, events, out = log.get("names") or [], log.get("events") or {}, []
    for part in log.get("seasonTypes") or []:
        # ESPN lists every season he has when he missed the one asked for, so check the name.
        if part.get("displayName") != f"{year} Regular Season":
            continue
        for row in (e for c in part.get("categories") or [] for e in c.get("events") or []):
            game = events.get(row.get("eventId")) or {}
            if str((game.get("opponent") or {}).get("id")) != str(team):
                continue
            line = dict(zip(names, row.get("stats") or []))
            got = {k: int(line[k].replace(",", "")) for k in PAST_STATS[pos]
                   if re.fullmatch(r"-?[\d,]+", str(line.get(k, "")))}
            if got:
                out.append({"season": year, "week": game.get("week"),
                            "where": "away" if game.get("atVs") == "@" else "home", **got})
    return sorted(out, key=lambda g: g["week"] or 0)


def past_meetings(m, wk, stats, season):
    """{player id: games against this week's NFL opponent in the last three seasons} for both lineups."""
    from concurrent.futures import ThreadPoolExecutor
    from espn_api.football.constant import PRO_TEAM_MAP
    ids = {v: k for k, v in PRO_TEAM_MAP.items() if k}
    jobs = []
    for p in m["home"]["starters"] + m["away"]["starters"]:
        week = ((stats.get(str(p["id"])) or {}).get("weeks") or {}).get(str(wk)) or {}
        team = ids.get((week.get("opp") or "").lstrip("@"))
        if team and p["pos"] in PAST_STATS:
            jobs += [(p["id"], p["pos"], team, y) for y in range(season - 3, season)]

    def one(job):
        try:
            return past_games(*job)
        except Exception as e:
            return e
    out, failed = {}, []
    with ThreadPoolExecutor(6) as pool:
        for job, got in zip(jobs, pool.map(one, jobs)):
            if isinstance(got, Exception):
                failed.append(got)
            elif got:
                out.setdefault(job[0], []).extend(got)
    if failed:
        print(f"::warning::Couldn't read {len(failed)} of {len(jobs)} past NFL game logs ({failed[0]}).")
    print(f"Past NFL games for {m['key']}: {sum(map(len, out.values()))} across {len(out)} players.")
    for p in m["home"]["starters"] + m["away"]["starters"]:
        for g in out.get(p["id"], []):
            print("  ", p["name"], json.dumps(g))
    return out


NTH = ("", "second-", "third-", "fourth-", "fifth-", "sixth-", "seventh-", "eighth-")
POS_WORDS = {"QB": "quarterbacks", "RB": "running backs", "WR": "receivers", "TE": "tight ends", "K": "kickers",
             "D/ST": "defenses"}


def matchup_words(rank, of, pos):
    """Written out here because Claude sometimes read rank 31 of 32 as second-most, not second-fewest."""
    if rank <= 8:
        return f"allows the {NTH[rank - 1]}most points to {POS_WORDS[pos]} (good matchup)"
    if rank > of - 8:
        return f"allows the {NTH[of - rank]}fewest points to {POS_WORDS[pos]} (tough matchup)"
    return None


def preview_errors(text, facts):
    """Things in a preview that can be checked exactly: defense ranks, past seasons without a year, and wording Josh asked to avoid."""
    players = [p for t in facts["teams"] for p in t["players"]]
    said = {"".join(x).lower() for x in re.findall(r"allow\w* the (\w+-)?(most|fewest)", text)}
    true = {"".join(x) for p in players for x in re.findall(r"the (\w+-)?(most|fewest)", p.get("matchup") or "")}
    out = [f"no defense in the data allows the {x}" for x in sorted(said - true)]
    if len([x for x in text.split("\n") if x.strip()]) != 4:
        out.append("it must be four paragraphs: the game, one for each manager's players, then a short closer")
    for x in re.findall(r"\b[Hh]is [A-Z][\w'.]+ [A-Z][\w'-]+", text):
        out.append(f'"{x}" sounds wrong: just use the player\'s name')
    for x in set(re.findall(r"\b(?:chances|usage|opportunities|lately|(?:that|the|those) same)\b", text, re.I)):
        out.append(f'reword the sentence with "{x}"')
    if re.search(r"\b(?:check|monitor)\b|\btag\b|about average", text, re.I):
        out.append('take out any advice to check or monitor someone, the word "tag", and "about average"')
    for p in players:
        for g in p.get("past_seasons_vs_this_opponent") or []:
            for k in ("rushingYards", "receivingYards", "passingYards"):
                if g.get(k, 0) >= 20 and re.search(rf"\b{g[k]}\b[^.]*yards|\b{g[k]} (yards|on)", text):
                    parts = re.split(r"(?<=[a-z\d]\.)(?<!St\.)(?<!Jr\.)(?<!Sr\.)\s+", text)
                    at = next(i for i, x in enumerate(parts) if re.search(rf"\b{g[k]}\b", x))
                    near = " ".join(parts[max(at - 1, 0):at + 1])  # the year can be in the sentence before
                    if str(g["season"]) not in near and not (
                            g["season"] == facts["season"] - 1 and re.search("last (season|year)", near)):
                        out.append(f"the {g[k]}-yard game was in {g['season']}, and the preview has to say so")
    return out


def player_outlook(p, wk, stats, ranks):
    """This week's NFL opponent, how that defense does against his position, and how he's trending."""
    weeks = (stats.get(str(p["id"])) or {}).get("weeks") or {}
    opp = (weeks.get(str(wk)) or {}).get("opp")
    played = [(int(k), g) for k, g in sorted(weeks.items(), key=lambda x: int(x[0])) if int(k) < wk and g.get("stats")]
    out, team = {}, (opp or "").lstrip("@")
    if opp:
        out["nfl_opponent"] = opp
        if (ranks.get(p["pos"]) or {}).get(team):
            words = matchup_words(ranks[p["pos"]][team], len(ranks[p["pos"]]), p["pos"])
            if words:  # left out when it's about average
                out["matchup"] = words
        before = [{"week": k, "where": "away" if g["opp"].startswith("@") else "home", "points": g.get("pts")} for k, g in played if (g.get("opp") or "").lstrip("@") == team]
        if before:
            out["earlier_vs_this_opponent"] = before
    if played:
        # Every NFL game he played, not just weeks he was on a team in this league.
        out["recent_points"] = [{"week": k, "points": g.get("pts")} for k, g in played[-4:]]
    if len(played) >= 4:
        def per(games, *keys):
            return round(sum(g["stats"].get(k, 0) for _, g in games for k in keys) / len(games), 1)
        out["season_average"] = round(sum(g.get("pts") or 0 for _, g in played) / len(played), 1)
        out["last_3_average"] = round(sum(g.get("pts") or 0 for _, g in played[-3:]) / 3, 1)
        if p["pos"] in ("RB", "WR", "TE"):
            for name, key in (("targets", "tgt"), ("carries", "car"))[:2 if p["pos"] == "RB" else 1]:
                out[name] = {"season": per(played, key), "last_3": per(played[-3:], key)}
    return out


def preview_facts(m, wk, weeks, teams, stakes, reg, playoff_teams, stats, ranks, past, season_year):
    done = [w for w in weeks if w["final"]]
    season = {t["espnId"]: t for t in teams}
    by_pf = sorted(teams, key=lambda t: -t["pf"])
    recent = {}
    for w in done:
        for g in w["matchups"]:
            for p in [p for s in (g["home"], g["away"]) for p in s["starters"] + s["bench"]]:
                if p.get("status") not in ("bye", "out") and (p["proj"] or p["pts"]):
                    recent.setdefault(p["id"], []).append(p["pts"])

    def team(s):
        t = season.get(s["espnId"], {})
        scores = [{"week": w["week"], "score": x["score"]} for w in done for g in w["matchups"] for x in (g["home"], g["away"])
                  if x["espnId"] == s["espnId"]]
        games = t.get("w", 0) + t.get("l", 0) + t.get("t", 0)
        return {"manager": who(s), "place" if wk <= reg else "seed": t.get("seed"),
                "record": f"{t.get('w', 0)}-{t.get('l', 0)}" + (f"-{t['t']}" if t.get("t") else ""),
                "points_per_game": round(t.get("pf", 0) / games, 1) if games else None,
                "points_rank": by_pf.index(t) + 1 if t in by_pf else None,
                "last_three_scores": scores[-3:],
                "projected": round(sum(p["proj"] for p in s["starters"]), 1),
                "players": [{"name": p["name"], "pos": p["pos"], "projected": p["proj"],
                             "in_lineup_now": p in s["starters"], "recent_points": recent.get(p["id"], [])[-4:],
                             **player_outlook(p, wk, stats, ranks),
                             **({"past_seasons_vs_this_opponent": past[p["id"]]} if past.get(p["id"]) else {}),
                             **({"status": p["status"]} if p.get("status") else {})}
                            for p in s["starters"] + s["bench"]]}

    ids = {m["home"]["espnId"], m["away"]["espnId"]}
    met = [{"week": w["week"], who(g["home"]): g["home"]["score"], who(g["away"]): g["away"]["score"]}
           for w in done for g in w["matchups"] if {g["home"]["espnId"], g["away"]["espnId"]} == ids]
    out = {"season": season_year, "week": wk, **stakes, "meetings_this_season": met or "none", "teams": [team(m["home"]), team(m["away"])]}
    if wk <= reg:
        out["regular_season_weeks_left_including_this_one"] = reg - wk + 1
        out["playoff_spots"] = playoff_teams
    return out


def write_previews(week, weeks, old, teams, reg, playoff_teams, round_weeks, now, name_of, stats, get_ranks, season):
    """A short preview for each of this week's games: written when the week opens, then left alone unless
    it mentions someone who has since been ruled out or left. Frozen at the week's first kickoff."""
    lock = week.get("kickoff")
    locked = bool(lock) and now >= datetime.datetime.fromisoformat(lock.replace("Z", "+00:00"))
    rounds, ranks = [], None
    if reg and week["week"] > reg:
        rounds = playoff_bracket(weeks, {t["espnId"]: t["seed"] for t in teams if t.get("seed")}, reg,
                                 playoff_teams, round_weeks)
    for m in week["matchups"]:
        prev = old.get(m["key"]) or {}
        keep = prev.get("preview")
        others = [g["preview"].split("\n\n") for g in week["matchups"] if g is not m and g.get("preview")]
        used = [{"opening": first_sentence(o[0]), "closer": first_sentence(o[-1])} for o in others]
        if not locked and lock and (not keep or prev.get("previewStyle") != PREVIEW_STYLE_ID or preview_is_stale(prev, m)):
            if ranks is None:  # one extra ESPN request, only when something needs writing
                try:
                    ranks = get_ranks()
                except Exception as e:
                    ranks = {}
                    print(f"::warning::Couldn't read the NFL matchup ranks ({e}); previews go without them.")
            facts = preview_facts(m, week["week"], weeks, teams, game_stakes(m, week["week"], rounds, name_of),
                                  reg, playoff_teams, stats, ranks,
                                  past_meetings(m, week["week"], stats, season), season)
            vary = ("\n\nThis week's other previews start and close like this. Word yours differently, with a "
                    f"different kind of sentence in both places:\n{json.dumps(used)}") if used else ""
            text = ask_claude(PREVIEW_STYLE + vary + "\n\n" + json.dumps(facts), f"preview for {m['key']}", max_tokens=8000)
            if text:  # a second look catches the odd wrong week or mixed-up stat; unchecked drafts aren't used
                draft, wrong = text, preview_errors(text, facts)
                for _ in range(2):
                    note = f"\n\nKnown mistakes to fix: {'; '.join(wrong)}." if wrong else ""
                    text = ask_claude(f"{PREVIEW_CHECK}{note}\n\nPreview:\n{draft}\n\nData:\n{json.dumps(facts)}",
                                      f"preview check for {m['key']}", max_tokens=12000)
                    wrong = preview_errors(text, facts) if text else []
                    if not wrong:
                        break
                    draft = text
                if wrong:
                    print(f"::warning::Preview for {m['key']} still had mistakes ({'; '.join(wrong)}); not used.")
                    text = None
            if text:
                text = re.sub(r" \((good|tough) matchup\)", "", text)  # a note to Claude, not for readers
                m["preview"], m["previewStyle"], m["previewNames"] = text, PREVIEW_STYLE_ID, preview_names(text, m)
                continue
        if keep:
            keep = re.sub(r" \((good|tough) matchup\)", "", keep)
            m["preview"], m["previewStyle"] = keep, prev.get("previewStyle")
            m["previewNames"] = {**preview_names(keep, m), **(prev.get("previewNames") or {})}


def records_through(weeks, upto):
    """Regular-season W-L-T and points for each team (by ESPN id) through week `upto`."""
    rec = {}
    for wk in weeks:
        if wk["week"] > upto or not wk["final"]:
            continue
        for m in wk["matchups"]:
            for s, o in ((m["home"], m["away"]), (m["away"], m["home"])):
                r = rec.setdefault(s["espnId"], {"w": 0, "l": 0, "t": 0, "pf": 0.0})
                if m["playoff"]:
                    continue
                r["pf"] = round(r["pf"] + s["score"], 2)
                r["w" if s["score"] > o["score"] else "l" if s["score"] < o["score"] else "t"] += 1
    return rec


def standings_order(rec):
    """ESPN ids ranked by wins, then points for."""
    return sorted(rec, key=lambda t: (-(rec[t]["w"] + rec[t]["t"] / 2), -rec[t]["pf"]))


def power_rankings(weeks, upto, prev):
    """Power rankings after week `upto`, from every final week so far: 40% all-play win %
    (each week's score against every other team's), 35% points per game and 25% average
    over the last three weeks. Points are scaled 0-1 across the league before weighting."""
    scores, allplay, info = {}, {}, {}
    for wk in weeks:
        if wk["week"] > upto or not wk["final"]:
            continue
        sides = [s for m in wk["matchups"] for s in (m["home"], m["away"])]
        everyone = [s["score"] for s in sides]
        for s in sides:
            tid = s["espnId"]
            info[tid] = s
            scores.setdefault(tid, []).append(s["score"])
            ap = allplay.setdefault(tid, [0, 0, 0])
            ap[0] += sum(x < s["score"] for x in everyone)
            ap[1] += sum(x > s["score"] for x in everyone)
            ap[2] += sum(x == s["score"] for x in everyone) - 1
    if not scores:
        return []
    rec = records_through(weeks, upto)
    ppg = {t: sum(v) / len(v) for t, v in scores.items()}
    last3 = {t: sum(v[-3:]) / len(v[-3:]) for t, v in scores.items()}

    def scaled(d):
        lo, hi = min(d.values()), max(d.values())
        return {t: (x - lo) / (hi - lo) if hi > lo else 0.5 for t, x in d.items()}

    sp, sl = scaled(ppg), scaled(last3)
    rows = []
    for t in scores:
        w, l, ti = allplay[t]
        ap_pct = (w + ti / 2) / (w + l + ti) if w + l + ti else 0
        r = rec.get(t, {"w": 0, "l": 0, "t": 0})
        rows.append({"espnId": t, "manager": info[t].get("manager"), "name": info[t].get("name"),
                     "raw": 0.40 * ap_pct + 0.35 * sp[t] + 0.25 * sl[t],
                     "w": r["w"], "l": r["l"], "t": r["t"], "pf": round(sum(scores[t]), 2),
                     "ppg": round(ppg[t], 2), "last3": round(last3[t], 2), "allPlay": [w, l, ti]})
    rows.sort(key=lambda r: (-r["raw"], -r["pf"]))
    for i, r in enumerate(rows, 1):
        r["rank"], r["prev"], r["score"] = i, prev.get(r["espnId"]), round(100 * r.pop("raw"), 1)
    return rows


# Each blurb is printed on its own manager's card, so it has to be about that manager.
BLURB_RULES = (
    "Each blurb is printed on that manager's own card, under his name, so it's about him: his result this week "
    "(this_week says who he played and whether he won), his move, his players. Don't use his own name in it, and "
    "don't open with another manager's name. Records are regular season only: a playoff or consolation game never "
    "changes one, so don't tie a record to this week's result once the regular season is over. best_starters "
    "leaves out bench players, so never call a player the week's top scorer. Only call a team's score the highest or "
    "lowest of the week if score_rank says so."
)
# Weeks whose blurbs get written again once, and the mark that says it's done. Their articles stay as they are.
REDO_BLURBS = {16: "records-1"}


ARTICLE_STYLE = (
    "You write the weekly front-page roundup for this friends' fantasy football league's website, which "
    "covers the league the way ESPN or The Athletic covers the NFL. Using the data below, write a "
    "league-wide article about this week: the biggest stories, standout performances, blowouts and close "
    "games, lineup decisions that cost someone a win, and how the standings, playoff picture and power "
    "rankings moved. Then write a one-sentence power-rankings blurb for every team: why it sits where it "
    "does and what to watch next. "
    "Write like a real sports reporter: clear, specific and confident, with numbers behind every claim.\n"
    "Pick the week's one or two biggest stories, open with the biggest, and give them most of the space. The other "
    "games can take a sentence or two each, and they don't need the same details in the same order. Each game has its "
    "own recap on the site, so tell readers what the week meant for the league instead of retelling every game. "
    "Give a score once. Don't add the point margin beside it, and don't string players together in a list with "
    "points after each name. Bring up a lineup call only if it changed a result or is a story by itself; skip the "
    "ones that wouldn't have mattered. Don't put seeds, records or injury tags in parentheses after names; work in "
    "the ones that matter. In the playoffs, mention consolation games briefly and don't point out that nothing was at "
    "stake. End on something from the week or on a game that's coming, not on a summary.\n"
    "The headline is about the biggest story and reads like one a person would write. The subtitle adds something "
    "the headline doesn't say. recent_roundups has the headlines, subtitles and opening sentences of the last few weeks: "
    "use a different kind of headline and a different kind of opening.\n"
    "In the power-rankings blurbs, one thought each. The record, average and all-play record are printed beside the "
    "blurb, so use one only when it's the point, and don't write all the blurbs to the same pattern.\n"
    + SOUND_HUMAN +
    "This is coverage, not a roast: don't mock or pile on anyone, and treat "
    "every manager the same. Refer to people by manager name, and use team names only as names, never "
    "as material for jokes. Use only facts in the data; don't invent injuries, trades, quotes or history. "
    "Player availability: a player may have a status. \"bye\" means his NFL team didn't play that week; "
    "\"out\" means he wasn't expected to play (injured, suspended or inactive); anything else is his ESPN "
    "injury designation. Never criticize a manager for benching a player who was on bye, out, suspended or "
    "injured. Only call something a bad lineup decision when the benched player was available and outscored "
    "the starter he could have replaced. If a starter was out, mention it plainly, without blame. "
    "\n\nReply with only a JSON object, no other text:\n"
    '{"headline": "short and sharp, under 12 words", "subtitle": "one line", '
    '"paragraphs": ["3 to 5 short paragraphs of plain text, 220 to 320 words in all"], "roasts": {"<manager>": "one sentence"}}\n'
    "Include a blurb in \"roasts\" for every manager in power_rankings, under that manager's own name. " + BLURB_RULES
)
# Weekly articles written with an older style are rewritten once on the next run...
ARTICLE_STYLE_ID = hashlib.md5(ARTICLE_STYLE.encode()).hexdigest()[:10]
# ...except these older styles, which stay as they are. Empty this to redo them.
KEEP_ARTICLE_STYLES = {"6dd0dae4fa"}  # weeks 1-15 of 2026, before the December 28 rewrite


# Bumped when the facts given to the roundup change in a way the last regular-season week and the
# playoff weeks need: those roundups are rewritten once (earlier weeks are left alone).
ARTICLE_FACTS = "season-context-1"


# ---- Playoff bracket facts for the recap and roundup writers ----
# A fixed bracket (no reseeding), the same one the site and app draw: seeds from ESPN, byes for the
# top seeds, and each round's winner from the final WINNERS_BRACKET games.
ROUND_NAMES = {0: "championship", 1: "semifinals", 2: "quarterfinals"}


def bracket_order(size):
    """Seed order down the bracket: 8 -> [1, 8, 4, 5, 2, 7, 3, 6]."""
    order = [1]
    while len(order) < size:
        n = len(order) * 2
        order = [x for seed in order for x in (seed, n + 1 - seed)]
    return order


def playoff_bracket(weeks, seeds, reg, playoff_teams, round_weeks=1):
    """Rounds of games. Each game: round, name, weeks, a, b (an entrant {"id", "seed"}, None for a bye,
    or {"from": game} while still undecided) and winner once its weeks are final."""
    if not reg or not seeds:
        return []
    P = min(playoff_teams or 6, len(seeds))
    size = 1
    while size < P:
        size *= 2
    total = size.bit_length() - 1
    by_seed = {n: t for t, n in seeds.items()}
    ents = [{"id": by_seed[n], "seed": n} if n <= P and n in by_seed else None for n in bracket_order(size)]
    rounds, r = [], 1
    while len(ents) > 1:
        wks = [reg + (r - 1) * round_weeks + i + 1 for i in range(round_weeks)]
        games, nxt = [], []
        for i in range(0, len(ents), 2):
            a, b = ents[i], ents[i + 1]
            g = {"round": r, "name": ROUND_NAMES.get(total - r, f"round {r}"), "weeks": wks,
                 "a": a, "b": b, "winner": None, "bye": not a or not b}
            if g["bye"]:
                g["winner"] = a or b
            elif "id" in a and "id" in b:
                tot, found, final = {a["id"]: 0.0, b["id"]: 0.0}, 0, True
                for w in weeks:
                    if w["week"] not in wks:
                        continue
                    for m in w["matchups"]:
                        if m.get("type") == "WINNERS_BRACKET" and {m["home"]["espnId"], m["away"]["espnId"]} == set(tot):
                            found += 1
                            final = final and bool(m.get("final"))
                            for sd in (m["home"], m["away"]):
                                tot[sd["espnId"]] += sd["score"]
                if found == len(wks) and final and tot[a["id"]] != tot[b["id"]]:
                    g["winner"] = a if tot[a["id"]] > tot[b["id"]] else b
            games.append(g)
            nxt.append(g["winner"] or {"from": g})
        rounds.append(games)
        ents, r = nxt, r + 1
    return rounds


def describe_entrant(e, name_of):
    if not e:
        return None
    if "id" in e:
        return f"{name_of(e['id'])} (seed {e['seed']})"
    g = e["from"]
    if g["winner"]:
        return describe_entrant(g["winner"], name_of)
    if g["a"] and g["b"] and "id" in g["a"] and "id" in g["b"]:
        return f"the winner of {describe_entrant(g['a'], name_of)} vs {describe_entrant(g['b'], name_of)}"
    return "an opponent still to be decided"


def game_stakes(m, week, rounds, name_of):
    """What a game decides, so a recap never treats a consolation game as the playoffs or misses
    that the loser of a playoff game is out."""
    t = m.get("type") or "NONE"
    if not m.get("playoff") or t == "NONE":
        return {"game_type": "regular season"}
    if t == "WINNERS_BRACKET":
        ids = {m["home"]["espnId"], m["away"]["espnId"]}
        for ri, games in enumerate(rounds):
            for j, g in enumerate(games):
                if week not in g["weeks"] or g["bye"] or "id" not in g["a"] or "id" not in g["b"]:
                    continue
                if {g["a"]["id"], g["b"]["id"]} != ids:
                    continue
                out = {"game_type": "playoffs (winners bracket)", "round": g["name"],
                       "seeds": {name_of(g["a"]["id"]): g["a"]["seed"], name_of(g["b"]["id"]): g["b"]["seed"]}}
                if len(g["weeks"]) > 1:
                    out["round_length"] = f"{len(g['weeks'])} weeks, scores added up; this is week {g['weeks'].index(week) + 1}"
                if ri == len(rounds) - 1:
                    out["stakes"] = "the league championship: the winner is the league champion, the loser finishes second"
                else:
                    nxt = rounds[ri + 1][j // 2]["name"]
                    other = games[j ^ 1]
                    opp = describe_entrant(other["winner"] or {"from": other}, name_of)
                    out["stakes"] = (f"the winner advances to the {nxt}" + (f" to face {opp}" if opp else "")
                                     + "; the loser is eliminated from title contention")
                return out
        return {"game_type": "playoffs (winners bracket)",
                "stakes": "the winner advances; the loser is eliminated from title contention"}
    if "WINNERS" in t:
        return {"game_type": "playoff placement game (such as third place) between playoff teams already "
                             "out of title contention; no title at stake"}
    return {"game_type": "consolation game between teams that missed the playoffs; "
                         "no title or playoff spot at stake"}


def playoff_picture(n, rounds, name_of):
    """The bracket as of the end of week n: this round, byes, who went out, who's left, what's next."""
    cur = [g for games in rounds for g in games if n in g["weeks"]]
    if not cur:
        return {}
    out = {"round": cur[0]["name"]}
    byes = [describe_entrant(g["winner"], name_of) for g in cur if g["bye"] and g["winner"]]
    if byes:
        out["teams_on_bye_this_round"] = byes
    played = [g for g in cur if not g["bye"]]
    out["eliminated_this_round"] = [describe_entrant(g["b"] if g["winner"] is g["a"] else g["a"], name_of)
                                    for g in played if g["winner"]]
    alive = [g["winner"] for g in cur if g["winner"]] + [e for g in played if not g["winner"] for e in (g["a"], g["b"])]
    out["still_alive_for_the_title"] = [describe_entrant(e, name_of) for e in alive]
    ri = next(i for i, games in enumerate(rounds) if cur[0] in games)
    if ri == len(rounds) - 1:
        if cur[0]["winner"]:
            out["champion"] = describe_entrant(cur[0]["winner"], name_of)
    else:
        out["next_round"] = {"name": rounds[ri + 1][0]["name"],
                             "games": [f"{describe_entrant(g['a'], name_of)} vs {describe_entrant(g['b'], name_of)}"
                                       for g in rounds[ri + 1]]}
    out["standings_note"] = ("regular-season standings and seeds are final; cover the bracket, "
                             "not a standings race")
    return out


def season_context(n, reg, playoff_teams, order_after, names, rounds=None, name_of=None):
    """Where week n sits in the season, so the roundup never guesses how many weeks are left:
    regular-season weeks remaining, the playoff format, and once the regular season is over the
    seeds, byes and first-round games (from the final standings, which settle the seeds)."""
    if not reg:
        return None
    P = min(playoff_teams or 6, len(order_after))
    size = 1
    while size < P:
        size *= 2
    byes = size - P
    ctx = {"regular_season_weeks": reg, "playoff_teams": P, "first_round_byes": byes}
    if n < reg:
        ctx["phase"] = "regular season"
        ctx["regular_season_weeks_left"] = reg - n
        ctx["playoff_line"] = (f"places 1-{P} make the playoffs; place {P} right now: {names.get(order_after[P - 1])}, "
                               f"place {P + 1}: {names.get(order_after[P])}") if len(order_after) > P else None
        return ctx
    ctx["regular_season_weeks_left"] = 0
    if n == reg:
        ctx["phase"] = "final week of the regular season; the playoffs start next week"
        seeds = order_after[:P]
        ctx["playoff_seeds"] = [{"seed": i + 1, "manager": names.get(t), "first_round_bye": i < byes}
                                for i, t in enumerate(seeds)]
        ctx["first_round_games"] = [f"{i + 1} {names.get(seeds[i])} vs {P - (i - byes)} {names.get(seeds[P - 1 - (i - byes)])}"
                                    for i in range(byes, byes + (P - byes) // 2)]
        ctx["out_of_the_playoffs"] = [names.get(t) for t in order_after[P:]]
    else:
        ctx["phase"] = f"playoffs, round {n - reg}"
        if rounds and name_of:
            ctx.update(playoff_picture(n, rounds, name_of))
    return ctx


def week_result(wk, tid):
    """One team's week in words, such as "lost to Brad, 113.90 to 120.18"."""
    for m in wk["matchups"]:
        for me, opp in ((m["home"], m["away"]), (m["away"], m["home"])):
            if me["espnId"] == tid:
                verb = "beat" if me["score"] > opp["score"] else "lost to" if me["score"] < opp["score"] else "tied"
                return f"{verb} {who(opp)}, {pts(me['score'])} to {pts(opp['score'])}"
    return "had a bye"


def rank_move(r):
    if not r["prev"] or r["prev"] == r["rank"]:
        return "no change"
    return f"{'up' if r['rank'] < r['prev'] else 'down'} from {r['prev']} to {r['rank']}"


def blurbs_by_id(rankings, roasts):
    """Claude's blurbs, filed by manager name (or team id), as {team id: blurb}."""
    got = {str(k).strip().lower(): str(v).strip() for k, v in (roasts or {}).items() if v}
    out = {}
    for r in rankings:
        text = got.get(who(r).lower()) or got.get(str(r["espnId"]))
        if text:
            out[str(r["espnId"])] = text
    return out


def blurb_opener(text, rankings):
    """Team id of the manager a blurb opens with, or None. "Josh Allen" is a player, not Josh."""
    for r in rankings:
        if re.match(rf"{re.escape(who(r))}\b(?!\s+[A-Z])", text):
            return str(r["espnId"])
    return None


def wrong_blurbs(rankings, roasts):
    """Team ids whose blurb is about someone else: it opens with another manager, or talks about
    its own manager as if he were somebody else ("after beating Tyler" on Tyler's card)."""
    bad = []
    for r in rankings:
        tid, text = str(r["espnId"]), roasts.get(str(r["espnId"])) or ""
        opener = blurb_opener(text, rankings)
        own_later = re.search(rf"(?<!^)\b{re.escape(who(r))}\b(?!\s+[A-Z])", text)
        if (opener and opener != tid) or (own_later and opener != tid):
            bad.append(tid)
    return bad


def score_rank(wk, tid):
    """Where a team's score ranks among this week's, such as "2 of 10"."""
    scores = {s["espnId"]: s["score"] for m in wk["matchups"] for s in (m["home"], m["away"])}
    if tid not in scores:
        return None
    return f"{1 + sum(x > scores[tid] for x in scores.values())} of {len(scores)}"


def fix_blurbs(wk, rankings, roasts, reg=None, redo=False):
    """Blurbs with any that landed on the wrong card put right. If every blurb names its manager, they
    only need moving. Otherwise Claude writes that week's blurbs again, once, and one that's still
    about someone else is left out. `redo` has Claude write them again even if they're on the right cards."""
    if not redo and not wrong_blurbs(rankings, roasts):
        return roasts
    openers = {blurb_opener(t, rankings): t for t in roasts.values()}
    if not redo and None not in openers and len(openers) == len(rankings):
        return {str(r["espnId"]): openers[str(r["espnId"])] for r in rankings}
    if not os.environ.get("ANTHROPIC_API_KEY"):
        return roasts
    sides = {s["espnId"]: s for m in wk["matchups"] for s in (m["home"], m["away"])}
    teams = []
    for r in rankings:
        side = sides.get(r["espnId"]) or {"starters": []}
        top = sorted(side["starters"], key=lambda p: -p["pts"])[:2]
        teams.append({"manager": who(r), "rank": r["rank"], "move": rank_move(r),
                      "this_week": week_result(wk, r["espnId"]), "score_rank": score_rank(wk, r["espnId"]),
                      "best_starters": [f"{p['name']} {p['pts']}" for p in top],
                      "regular_season_record": f"{r['w']}-{r['l']}" + (f"-{r['t']}" if r["t"] else ""),
                      "points_per_game": r["ppg"], "last_3_weeks_avg": r["last3"],
                      "all_play_record": "-".join(map(str, r["allPlay"]))})
    text = ask_claude(
        f"Write a one-sentence power-rankings blurb for every team in this friends' fantasy football league after "
        f"week {wk['week']}{' (the playoffs)' if reg and wk['week'] > reg else ''}: why it sits where it does. One thought each, not all to the same pattern. The record, "
        "average and all-play record are printed beside the blurb, so use one only when it's the point. "
        + BLURB_RULES + " " + SOUND_HUMAN +
        "This is coverage, not a roast. Use only facts in the data.\n\nReply with only a JSON object, no other text: "
        '{"<manager>": "one sentence"}, with every manager in it.\n\n' + json.dumps(teams),
        f"week {wk['week']} blurbs", max_tokens=2500)
    try:
        new = blurbs_by_id(rankings, json.loads(text[text.index("{"):text.rindex("}") + 1])) if text else {}
    except (ValueError, AttributeError, TypeError):
        new = {}
    if len(new) < len(rankings):
        print(f"::warning::Claude's week {wk['week']} blurbs couldn't be used; it will try again next run.")
        return roasts
    for tid in wrong_blurbs(rankings, new):
        del new[tid]
    return new


def ai_article(wk, weeks, rankings, reg=None, playoff_teams=None, seeds=None, round_weeks=1, recent=()):
    """Claude's roundup and power-ranking roasts for a finished week, or None."""
    if not os.environ.get("ANTHROPIC_API_KEY") or not rankings:
        return None
    n = wk["week"]
    before, after = records_through(weeks, n - 1), records_through(weeks, n)
    order_before, order_after = standings_order(before), standings_order(after)
    names = {r["espnId"]: who(r) for r in rankings}
    name_of = lambda t: names.get(t, "Someone")
    rounds = playoff_bracket(weeks, seeds, reg, playoff_teams, round_weeks) if n > (reg or n) else []

    def side(s):
        top = sorted(s["starters"], key=lambda p: -p["pts"])
        swap = best_bench_swap(s)
        return {"id": s["espnId"], "manager": who(s), "team_name": s["name"], "score": s["score"],
                "best_starters": [f"{p['name']} ({p['pos']}) {p['pts']}" for p in top[:2]],
                "worst_starter": f"{top[-1]['name']} ({top[-1]['pos']}) {top[-1]['pts']}" if top else None,
                "bench_points": round(sum(p["pts"] for p in s["bench"] if p["slot"] != "IR"), 2),
                "starters_who_were_out": [f"{p['name']} ({p['status']})" for p in s["starters"]
                                          if p.get("status")] or None,
                "worst_lineup_call": swap and {
                    "benched": f"{swap[1]['name']} {swap[1]['pts']}",
                    "started_instead": f"{swap[2]['name']} {swap[2]['pts']}",
                    "points_lost": round(swap[0], 2)}}

    games = []
    for m in wk["matchups"]:
        h, a = m["home"], m["away"]
        W, L = (h, a) if h["score"] >= a["score"] else (a, h)
        games.append({"winner": side(W), "loser": side(L), "margin": round(W["score"] - L["score"], 2),
                      "tie": h["score"] == a["score"], "playoff_game": m.get("type") == "WINNERS_BRACKET",
                      **game_stakes(m, n, rounds, name_of)})

    def rec_str(r):
        return f"{r['w']}-{r['l']}" + (f"-{r['t']}" if r["t"] else "")

    facts = {
        "week": n,
        "season_context": season_context(n, reg, playoff_teams, order_after, names, rounds, name_of),
        "note": "season_context is the source for how many weeks are left and the playoff picture; "
                "don't count weeks or project a race the season no longer has.",
        "games": games,
        "standings": [{"id": t, "manager": names.get(t), "place_now": i + 1,
                       "place_last_week": order_before.index(t) + 1 if t in before else None,
                       "record_now": rec_str(after[t]), "points_for": after[t]["pf"]}
                      for i, t in enumerate(order_after)],
        "power_rankings": [{"manager": names[r["espnId"]], "team_name": r["name"],
                            "rank": r["rank"], "last_week_rank": r["prev"],
                            "regular_season_record": rec_str(r), "score_rank": score_rank(wk, r["espnId"]),
                            "this_week": week_result(wk, r["espnId"]), "move": rank_move(r),
                            "points_per_game": r["ppg"], "last_3_weeks_avg": r["last3"],
                            "all_play_record": "-".join(map(str, r["allPlay"]))} for r in rankings],
        "recent_roundups": list(recent),
    }
    prompt = ARTICLE_STYLE + "\n\n" + json.dumps(facts)
    text = ask_claude(prompt, f"week {n} article", max_tokens=6000)
    if not text:
        return None
    try:
        got = json.loads(text[text.index("{"):text.rindex("}") + 1])
        paragraphs = [p.strip() for p in got.get("paragraphs") or [] if isinstance(p, str) and p.strip()]
        roasts = blurbs_by_id(rankings, got.get("roasts"))
        missing = [r["espnId"] for r in rankings if str(r["espnId"]) not in roasts]
        if not str(got.get("headline") or "").strip() or len(paragraphs) < 3 or missing:
            raise ValueError(f"incomplete article (missing roasts for {missing})" if missing else "incomplete article")
    except (ValueError, AttributeError, TypeError) as e:
        print(f"::warning::Claude's week {n} article couldn't be used ({e}); it will try again next run.")
        return None
    return {"headline": str(got["headline"]).strip(), "subtitle": str(got.get("subtitle") or "").strip(),
            "paragraphs": paragraphs, "roasts": roasts, "by": "claude", "style": ARTICLE_STYLE_ID,
            "facts": ARTICLE_FACTS,
            "written": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes")}


def update_articles(season, weeks, reg=None, playoff_teams=None, seeds=None, round_weeks=1):
    """Power rankings and Claude's roundup for each finished week, saved to data/articles/.
    Both are written once per week and redone only when ARTICLE_STYLE changes, so reruns don't
    spend API credits."""
    path = ROOT / "data" / "articles" / f"{season}.json"
    saved = {}
    if path.exists():
        try:
            saved = {e["week"]: e for e in json.loads(path.read_text(encoding="utf-8")).get("weeks", [])}
        except Exception as e:
            print(f"::warning::Couldn't read {path.name} ({e}); leaving articles alone this run.")
            return
    prev, wrote = {}, 0

    def save():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"season": season, "weeks": [saved[k] for k in sorted(saved)]}, indent=1),
                        encoding="utf-8")

    for wk in weeks:
        if not wk["final"]:
            continue
        entry = saved.get(wk["week"])
        if not entry:
            entry = saved[wk["week"]] = {"week": wk["week"], "rankings": power_rankings(weeks, wk["week"], prev)}
            save()
        stale_facts = bool(reg) and wk["week"] >= reg and entry.get("facts") != ARTICLE_FACTS
        if not entry.get("headline") or entry.get("style") not in {ARTICLE_STYLE_ID, *KEEP_ARTICLE_STYLES} or stale_facts:
            # Old-style articles stay up until a rewrite succeeds.
            recent = [{"headline": e["headline"], "subtitle": e.get("subtitle"), "opening": first_sentence(e["paragraphs"][0])}
                      for k, e in sorted(saved.items()) if k < wk["week"] and e.get("headline") and e.get("paragraphs")][-4:]
            got = ai_article(wk, weeks, entry["rankings"], reg, playoff_teams, seeds, round_weeks, recent)
            if got:
                entry.update(got)
                wrote += 1
                save()
        if entry.get("roasts"):
            mark = REDO_BLURBS.get(wk["week"]) if season == 2026 else None
            redo = bool(mark) and entry.get("blurbs") != mark
            fixed = fix_blurbs(wk, entry["rankings"], entry["roasts"], reg, redo)
            if fixed != entry["roasts"]:
                if redo:
                    entry["blurbs"] = mark
                entry["roasts"] = fixed
                print(f"Put week {wk['week']}'s power-rankings blurbs right.")
                save()
        prev = {r["espnId"]: r["rank"] for r in entry["rankings"]}
    if wrote:
        print(f"Wrote {wrote} new weekly {'article' if wrote == 1 else 'articles'}.")


INJURY_OK = {None, "", "ACTIVE", "NORMAL"}


def nfl_team(p):
    team = getattr(p, "proTeam", None)
    return team if team and team != "None" else "FA"


def player_quality(p, week):
    """Per-game numbers the app's team-needs tool uses: season average, ESPN's rest-of-season
    projected average, games played, and this week's projection (0 usually means a bye)."""
    total = p.total_points or 0
    avg = getattr(p, "avg_points", 0) or 0
    proj_week = (getattr(p, "stats", {}) or {}).get(week, {}).get("projected_points")
    if proj_week is None:
        proj_week = getattr(p, "projected_points", None)
    return {"avg": round(avg, 2), "projAvg": round(getattr(p, "projected_avg_points", 0) or 0, 2),
            "gp": round(total / avg) if avg else 0,
            "projWeek": None if proj_week is None else round(proj_week, 2)}


def roster_rows(league):
    """Each team's current roster: lineup slot, NFL team, injury, season points and per-game numbers."""
    out = []
    for t in league.teams:
        players = []
        for p in t.roster:
            injury = getattr(p, "injuryStatus", None)
            players.append({"id": p.playerId, "name": p.name, "pos": p.position, "slot": p.lineupSlot,
                            "nfl": nfl_team(p), "injury": None if injury in INJURY_OK else injury,
                            "pts": round(p.total_points or 0, 2), **player_quality(p, league.current_week)})
        out.append({"espnId": t.team_id, "players": players})
    return out


FA_POSITIONS = ["QB", "RB", "WR", "TE", "D/ST", "K"]
# ESPN's lineup-slot ids (for the request filter) and default-position ids (in the response).
FA_SLOT_IDS = {"QB": 0, "RB": 2, "WR": 4, "TE": 6, "D/ST": 16, "K": 17}
DEFAULT_POS = {1: "QB", 2: "RB", 3: "WR", 4: "TE", 5: "K", 16: "D/ST"}


def upcoming_rows(league, current):
    """Matchups ESPN has already scheduled after the current week (regular season, and playoff
    rounds once they're set). Byes and not-yet-seeded playoff games are left out."""
    data = league.espn_request.league_get(params={"view": "mMatchupScore"})
    rows = []
    for m in data.get("schedule", []):
        wk = m.get("matchupPeriodId") or 0
        home = (m.get("home") or {}).get("teamId")
        away = (m.get("away") or {}).get("teamId")
        if wk <= current or not home or not away:
            continue
        rows.append({"week": wk, "home": home, "away": away,
                     "playoff": m.get("playoffTierType", "NONE") != "NONE"})
    return sorted(rows, key=lambda r: (r["week"], r["home"]))


def espn_odds(league):
    """ESPN's own playoff simulation, per team: the chance to make the playoffs and whether a team has
    clinched (PLAYOFFS, TOP_SEED_BYE ...) or been ELIMINATED. ESPN doesn't publish bye or title odds."""
    data = league.espn_request.league_get(params={"view": "mStandings"})
    out = {}
    for t in data.get("teams", []):
        sim = t.get("currentSimulationResults") or {}
        if "playoffPct" in sim:
            out[str(t["id"])] = {"playoffPct": round(sim["playoffPct"], 4),
                                 "clinch": t.get("playoffClinchType") or sim.get("playoffClinchType") or "UNKNOWN",
                                 "projRank": sim.get("rank")}
    return out


def free_agent_rows(league, per_position=15):
    """The best available free agents and waiver players at each position, for the app's
    upgrade suggestions, most-rostered first. Reads ESPN's player feed directly: espn_api's own
    free_agents() fails on the current response format."""
    from espn_api.football.constant import PRO_TEAM_MAP
    week, year = league.current_week, league.year
    out = []
    for pos in FA_POSITIONS:
        filters = {"players": {"filterStatus": {"value": ["FREEAGENT", "WAIVERS"]},
                               "filterSlotIds": {"value": [FA_SLOT_IDS[pos]]}, "limit": per_position,
                               "sortPercOwned": {"sortPriority": 1, "sortAsc": False}}}
        data = league.espn_request.league_get(params={"view": "kona_player_info", "scoringPeriodId": week},
                                              headers={"x-fantasy-filter": json.dumps(filters)})
        for entry in data.get("players", []):
            try:
                p = entry.get("player") or {}
                total = avg = proj_avg = 0.0
                proj_week = None
                games = 0
                for st in p.get("stats", []) or []:
                    if st.get("seasonId") != year or st.get("statSplitTypeId") == 2:
                        continue
                    period, source = st.get("scoringPeriodId"), st.get("statSourceId")
                    if period == 0 and source == 0:
                        total, avg = st.get("appliedTotal") or 0, st.get("appliedAverage") or 0
                    elif period == 0 and source == 1:
                        proj_avg = st.get("appliedAverage") or 0
                    elif period == week and source == 1:
                        proj_week = st.get("appliedTotal") or 0
                    elif source == 0 and period and period < week and (st.get("stats") or {}):
                        games += 1
                injury = p.get("injuryStatus")
                team = PRO_TEAM_MAP.get(p.get("proTeamId"), "FA")
                row = {"id": p.get("id"), "name": p.get("fullName"), "pos": DEFAULT_POS.get(p.get("defaultPositionId"), pos),
                       "nfl": team if team and team != "None" else "FA",
                       "injury": None if injury in INJURY_OK else injury, "pts": round(total, 2),
                       "avg": round(avg, 2), "projAvg": round(proj_avg, 2),
                       "gp": games or (round(total / avg) if avg else 0),
                       "projWeek": None if proj_week is None else round(proj_week, 2),
                       "owned": round((p.get("ownership") or {}).get("percentOwned", -1), 1),
                       "bye": proj_week == 0 and injury in INJURY_OK}
                if row["id"] and row["name"] and (row["pts"] > 0 or row["projAvg"] > 0):
                    out.append(row)
            except Exception as e:  # one odd player shouldn't drop the whole list
                print(f"::warning::Skipped a free agent ({e}).")
    return out


# ESPN activity message types: 178 free agent add, 180 waiver add, 179/181/239 drop, 244 trade.
ADD_TYPES = {178: "fa", 180: "waiver"}
DROP_TYPES = {179, 181, 239}
TRADE_TYPE = 244


def fetch_activity(league, page=50, max_pages=40):
    """Every transaction topic this season, newest first. Reads ESPN's feed directly because
    league.recent_activity() makes a separate request for each player no longer on a roster."""
    topics, seen = [], set()
    for n in range(max_pages):
        filters = {"topics": {
            "filterType": {"value": ["ACTIVITY_TRANSACTIONS"]},
            "limit": page, "limitPerMessageSet": {"value": 25}, "offset": n * page,
            "sortMessageDate": {"sortPriority": 1, "sortAsc": False},
            "sortFor": {"sortPriority": 2, "sortAsc": False},
            "filterIncludeMessageTypeIds": {"value": [*ADD_TYPES, *DROP_TYPES, TRADE_TYPE]},
        }}
        data = league.espn_request.league_get(extend="/communication/",
                                              params={"view": "kona_league_communication"},
                                              headers={"x-fantasy-filter": json.dumps(filters)})
        batch = data.get("topics", [])
        for topic in batch:
            if topic.get("id") not in seen:
                seen.add(topic.get("id"))
                topics.append(topic)
        if len(batch) < page:
            break
    return topics


def player_cards(league, ids):
    """Full ESPN player cards (weekly stats and NFL schedule), 50 players per request."""
    ids, cards = list(ids), {}
    for i in range(0, len(ids), 50):
        got = league.player_info(playerId=ids[i:i + 50])
        for p in got if isinstance(got, list) else [got] if got else []:
            cards[p.playerId] = p
    return cards


def points_since(card, when_ms, last_week):
    """Fantasy points from the player's games that kicked off after when_ms."""
    when = datetime.datetime.fromtimestamp(when_ms / 1000)  # naive local time, like card.schedule
    schedule = getattr(card, "schedule", None) or {}
    if not schedule:
        return None
    total = 0.0
    for wk in range(1, last_week + 1):
        game = schedule.get(str(wk)) or schedule.get(wk)
        if game and game["date"] > when:
            total += (card.stats.get(wk) or {}).get("points") or 0
    return round(total, 2)


def transaction_rows(league, team_ids, last_week):
    faab = bool(getattr(league.settings, "faab", False))
    rows = []
    for topic in fetch_activity(league):
        moves, kinds = [], set()
        for msg in topic.get("messages", []):
            mt, pid = msg.get("messageTypeId"), msg.get("targetId")
            if pid is None:
                continue
            move = {"player": pid}
            if mt == TRADE_TYPE:
                move.update(action="trade", **{"from": msg.get("from"), "to": msg.get("to")})
                kinds.add("trade")
            elif mt in ADD_TYPES:
                move.update(action="add", team=msg.get("to"))
                kinds.add(ADD_TYPES[mt])
                if mt == 180 and faab:
                    move["bid"] = msg.get("from") or 0
            elif mt in DROP_TYPES:
                team = msg.get("for") if mt == 239 else msg.get("to")
                move.update(action="drop", team=team if team in team_ids else msg.get("from"))
                kinds.add("drop")
            else:
                continue
            moves.append(move)
        if moves:
            rows.append({"id": str(topic.get("id")), "date": topic.get("date"),
                         "types": sorted(kinds), "moves": moves})

    cards = player_cards(league, {m["player"] for r in rows for m in r["moves"]})
    for r in rows:
        for m in r["moves"]:
            card = cards.get(m["player"])
            m["name"] = (card.name if card else None) or league.player_map.get(m["player"]) or f"Player {m['player']}"
            m["pos"], m["nfl"] = (card.position, nfl_team(card)) if card else ("", "")
            if m["action"] == "drop" and card and r["date"]:
                m["since"] = points_since(card, r["date"], last_week)
    rows.sort(key=lambda r: r["date"] or 0, reverse=True)
    return faab, rows


# ESPN lineup slot ids, in the order the Rules page lists them.
SLOTS = [(0, "QB"), (2, "RB"), (4, "WR"), (6, "TE"), (23, "FLEX"), (3, "RB/WR"), (5, "WR/TE"), (7, "OP"),
         (1, "TQB"), (16, "D/ST"), (17, "K"), (18, "P"), (19, "HC"), (8, "DT"), (9, "DE"), (10, "LB"),
         (11, "DL"), (12, "CB"), (13, "S"), (14, "DB"), (15, "DP"), (24, "ER"), (25, "Rookie"),
         (20, "BE"), (21, "IR")]
SLOT_NAME = dict(SLOTS)

# ESPN stat ids used in league scoring: (group, label).
STATS = {
    0: ("Passing", "Pass attempts"), 1: ("Passing", "Completions"), 2: ("Passing", "Incompletions"),
    3: ("Passing", "Passing yards"), 4: ("Passing", "Passing TD"), 15: ("Passing", "40+ yard passing TD bonus"),
    16: ("Passing", "50+ yard passing TD bonus"), 17: ("Passing", "300-399 yard passing game"),
    18: ("Passing", "400+ yard passing game"), 19: ("Passing", "2-pt passing conversion"),
    20: ("Passing", "Interception thrown"), 64: ("Passing", "Sacked"),
    23: ("Rushing", "Rush attempts"), 24: ("Rushing", "Rushing yards"), 25: ("Rushing", "Rushing TD"),
    26: ("Rushing", "2-pt rushing conversion"), 35: ("Rushing", "40+ yard rushing TD bonus"),
    36: ("Rushing", "50+ yard rushing TD bonus"), 37: ("Rushing", "100-199 yard rushing game"),
    38: ("Rushing", "200+ yard rushing game"),
    41: ("Receiving", "Receptions"), 42: ("Receiving", "Receiving yards"), 43: ("Receiving", "Receiving TD"),
    44: ("Receiving", "2-pt receiving conversion"), 45: ("Receiving", "40+ yard receiving TD bonus"),
    46: ("Receiving", "50+ yard receiving TD bonus"), 53: ("Receiving", "Receptions"),
    56: ("Receiving", "100-199 yard receiving game"), 57: ("Receiving", "200+ yard receiving game"),
    58: ("Receiving", "Targets"),
    63: ("Turnovers and misc", "Fumble recovered for TD"), 68: ("Turnovers and misc", "Fumble"),
    72: ("Turnovers and misc", "Fumble lost"), 73: ("Turnovers and misc", "Turnover"),
    74: ("Kicking", "FG made, 50+ yards"), 76: ("Kicking", "FG missed, 50+ yards"),
    77: ("Kicking", "FG made, 40-49 yards"), 79: ("Kicking", "FG missed, 40-49 yards"),
    80: ("Kicking", "FG made, under 40 yards"), 82: ("Kicking", "FG missed, under 40 yards"),
    83: ("Kicking", "FG made"), 84: ("Kicking", "FG attempted"), 85: ("Kicking", "FG missed"),
    86: ("Kicking", "Extra point made"), 87: ("Kicking", "Extra point attempted"),
    88: ("Kicking", "Extra point missed"), 198: ("Kicking", "FG made, 50-59 yards"),
    201: ("Kicking", "FG made, 60+ yards"),
    89: ("Defense", "0 points allowed"), 90: ("Defense", "1-6 points allowed"),
    91: ("Defense", "7-13 points allowed"), 92: ("Defense", "14-17 points allowed"),
    93: ("Defense", "Blocked kick return TD"), 94: ("Defense", "Defensive TD"), 95: ("Defense", "Interception"),
    96: ("Defense", "Fumble recovery"), 97: ("Defense", "Blocked kick"), 98: ("Defense", "Safety"),
    99: ("Defense", "Sack"), 101: ("Defense", "Kickoff return TD"), 102: ("Defense", "Punt return TD"),
    103: ("Defense", "Interception return TD"), 104: ("Defense", "Fumble return TD"),
    106: ("Defense", "Forced fumble"), 107: ("Defense", "Assisted tackle"), 108: ("Defense", "Solo tackle"),
    113: ("Defense", "Pass defended"), 114: ("Defense", "Kickoff return yards"),
    115: ("Defense", "Punt return yards"), 120: ("Defense", "Points allowed"),
    121: ("Defense", "18-21 points allowed"), 122: ("Defense", "22-27 points allowed"),
    123: ("Defense", "28-34 points allowed"), 124: ("Defense", "35-45 points allowed"),
    125: ("Defense", "46+ points allowed"), 127: ("Defense", "Yards allowed"),
    128: ("Defense", "Under 100 yards allowed"), 129: ("Defense", "100-199 yards allowed"),
    130: ("Defense", "200-299 yards allowed"), 131: ("Defense", "300-349 yards allowed"),
    132: ("Defense", "350-399 yards allowed"), 133: ("Defense", "400-449 yards allowed"),
    134: ("Defense", "450-499 yards allowed"), 135: ("Defense", "500-549 yards allowed"),
    136: ("Defense", "550+ yards allowed"),
}


def stat_label(sid):
    if sid in STATS:
        return STATS[sid]
    try:  # fall back to espn_api's own stat names, e.g. "receivingYardsAfterCatch"
        from espn_api.football.constant import PLAYER_STATS_MAP
        name = PLAYER_STATS_MAP.get(sid)
        if name:
            words = "".join(" " + c.lower() if c.isupper() else c for c in str(name)).strip()
            return "Other", words[:1].upper() + words[1:]
    except Exception:
        pass
    return "Other", f"ESPN stat {sid}"


def league_settings(league):
    """Scoring, roster slots, playoff format, trade and waiver rules, straight from ESPN."""
    s = league.espn_request.league_get(params={"view": "mSettings"}).get("settings") or {}
    sched, acq, trade, draft, scoring, roster = (s.get(k) or {} for k in (
        "scheduleSettings", "acquisitionSettings", "tradeSettings", "draftSettings", "scoringSettings",
        "rosterSettings"))
    items = []
    for it in scoring.get("scoringItems") or []:
        sid = it.get("statId")
        group, label = stat_label(sid)
        row = {"id": sid, "group": group, "label": label, "points": it.get("points")}
        overrides = {SLOT_NAME.get(int(k), k): v for k, v in (it.get("pointsOverrides") or {}).items()}
        if overrides:
            row["overrides"] = overrides
        items.append(row)
    counts = {int(k): v for k, v in (roster.get("lineupSlotCounts") or {}).items() if v}
    return {
        "name": s.get("name"),
        "teams": s.get("size"),
        "scoringType": scoring.get("scoringType"),
        "scoring": items,
        "slots": [{"slot": name, "count": counts[sid]} for sid, name in SLOTS if sid in counts],
        "regularSeasonWeeks": sched.get("matchupPeriodCount"),
        "playoffTeams": sched.get("playoffTeamCount"),
        "playoffRoundWeeks": sched.get("playoffMatchupPeriodLength") or 1,
        "playoffSeeding": sched.get("playoffSeedingRule"),
        "tieRule": scoring.get("matchupTieRule"),
        "playoffTieRule": scoring.get("playoffMatchupTieRule"),
        "tradeDeadline": trade.get("deadlineDate"),
        "tradeReviewHours": trade.get("revisionHours"),
        "vetoVotes": trade.get("vetoVotesRequired"),
        "waiverType": acq.get("acquisitionType"),
        "waiverHours": acq.get("waiverHours"),
        "waiverDays": acq.get("waiverProcessDays"),
        "waiverReset": acq.get("waiverOrderReset"),
        "faab": bool(acq.get("isUsingAcquisitionBudget")),
        "faabBudget": acq.get("acquisitionBudget"),
        "faabMinBid": acq.get("minimumBid"),
        "moveLimit": acq.get("acquisitionLimit"),
        "draftType": draft.get("type"),
        "draftDate": draft.get("date"),
        "keepers": draft.get("keeperCount"),
    }


GRADES = [(1.2, "A+"), (0.8, "A"), (0.45, "A-"), (0.15, "B+"), (-0.15, "B"), (-0.45, "B-"),
          (-0.8, "C+"), (-1.2, "C"), (-1.6, "D")]


def draft_rows(league, by_id, last_week):
    """Every pick with the player's season points so far, plus value picks, busts and team grades."""
    raw = sorted(getattr(league, "draft", None) or [], key=lambda p: (p.round_num, p.round_pick))
    if not raw:
        return None
    on_roster = {p.playerId: t.team_id for t in league.teams for p in t.roster}
    cards = player_cards(league, {p.playerId for p in raw})
    picks = []
    for n, p in enumerate(raw, 1):
        card, team = cards.get(p.playerId), getattr(p, "team", None)
        tid = getattr(team, "team_id", team)
        pts = 0.0
        if card:
            stats = getattr(card, "stats", None) or {}
            pts = getattr(card, "total_points", 0) or sum((stats.get(w) or {}).get("points") or 0
                                                          for w in range(1, last_week + 1))
        picks.append({"overall": n, "round": p.round_num, "pick": p.round_pick, "espnId": tid,
                      "manager": by_id.get(tid, {}).get("manager"), "player": p.playerName,
                      "playerId": p.playerId, "pos": card.position if card else "",
                      "nfl": nfl_team(card) if card else "", "pts": round(pts or 0, 2),
                      "kept": on_roster.get(p.playerId) == tid,
                      "keeper": bool(getattr(p, "keeper_status", False)),
                      "bid": getattr(p, "bid_amount", 0) or None})

    # Value: where a player was drafted at his position vs. where he ranks there in points.
    by_pos = {}
    for p in picks:
        by_pos.setdefault(p["pos"], []).append(p)
    for group in by_pos.values():
        for i, p in enumerate(group, 1):
            p["posDraft"] = i
        for i, p in enumerate(sorted(group, key=lambda p: -p["pts"]), 1):
            p["posFinish"] = i
            p["value"] = p["posDraft"] - i
    rounds = max(p["round"] for p in picks)
    # Keepers count toward each team's grade (keeping them was a decision too), but they weren't
    # available to anyone else, so they're never steals, busts, or a team's best or worst pick.
    drafted = [p for p in picks if not p["keeper"]]
    values = sorted((p for p in drafted if p["value"] > 0 and p["round"] > 2 and p["pts"] > 0),
                    key=lambda p: (-p["value"], -p["pts"]))[:5]
    busts = sorted((p for p in drafted if p["value"] < 0 and p["round"] <= max(1, rounds // 2)),
                   key=lambda p: (p["value"], p["overall"]))[:5]

    totals = {}
    for p in picks:
        totals[p["espnId"]] = totals.get(p["espnId"], 0) + p["pts"]
    mean = sum(totals.values()) / len(totals)
    sd = (sum((v - mean) ** 2 for v in totals.values()) / len(totals)) ** 0.5
    teams = []
    for rank, (tid, total) in enumerate(sorted(totals.items(), key=lambda kv: -kv[1]), 1):
        z = (total - mean) / sd if sd else 0
        mine = [p for p in picks if p["espnId"] == tid]
        picked = [p for p in mine if not p["keeper"]] or mine
        teams.append({"espnId": tid, "manager": by_id.get(tid, {}).get("manager"), "rank": rank,
                      "total": round(total, 2), "grade": next((g for cut, g in GRADES if z >= cut), "F"),
                      "best": max(picked, key=lambda p: (p["value"], p["pts"]))["overall"],
                      "worst": min((p for p in picked if p["round"] <= max(1, rounds // 2)),
                                   key=lambda p: (p["value"], p["overall"]), default=picked[0])["overall"],
                      "keepers": [p["overall"] for p in mine if p["keeper"]]})
    return {"rounds": rounds, "picks": picks, "teams": teams,
            "values": [p["overall"] for p in values], "busts": [p["overall"] for p in busts]}


DRAFT_STYLE = (
    "You write the draft report card for this friends' fantasy football league's website, which covers the "
    "league the way ESPN or The Athletic covers the NFL. Each team's draft has a letter grade based on the "
    "fantasy points its picks have scored so far this season (week {week}). Write a one-sentence analysis "
    "of every team's draft, using its grade, its best and worst picks, and players it already moved on from "
    "(kept: false means the player is no longer on that team). "
    "Lead with the team's biggest steal when it has one: a pick from the middle or late rounds who became one "
    "of the top players at his position deserves real excitement, with the numbers behind it (where he went, "
    "how many at his position went before him, where he ranks now). "
    "Keepers (keeper: true) are different: the team kept them from last season in that round's slot, so no "
    "other team could have drafted them. They count toward the grade, and keeping a player who produced is "
    "a good decision worth crediting as a keeper, but never call a keeper a draft pick, a steal, a reach or "
    "a bust, and never suggest other teams passed on him. "
    "Write like a real sports reporter: clear, specific and confident, with numbers behind every claim. "
    "The grade is printed beside the sentence, so don't restate it. One thought per team, two or three numbers at most, "
    "and don't write them all to the same pattern. "
    + SOUND_HUMAN +
    "This is coverage, not a roast: don't mock or pile on anyone, and treat "
    "every manager the same. Refer to people by manager name, and use team names only as names, never "
    "as material for jokes. Use only facts in the data; don't invent injuries, trades, quotes or history. "
    "\n\nReply with only a JSON object, no other text: {{\"<team id>\": \"one sentence\"}}, with an entry "
    "for every team id."
)
DRAFT_STYLE_ID = hashlib.md5(DRAFT_STYLE.encode()).hexdigest()[:10]


def draft_roasts(draft, by_id, week):
    """Claude's one-line roast of each team's draft, or None."""
    if not os.environ.get("ANTHROPIC_API_KEY"):
        return None
    pick = {p["overall"]: p for p in draft["picks"]}

    def line(p):
        return {"round": p["round"], "overall_pick": p["overall"], "player": p["player"], "pos": p["pos"],
                "points_so_far": p["pts"], "position_drafted": f"{p['pos']}{p['posDraft']}",
                "position_rank_now": f"{p['pos']}{p['posFinish']}", "kept": p["kept"],
                "keeper": p["keeper"]}

    facts = [{"id": t["espnId"], "manager": who(by_id.get(t["espnId"], {})),
              "team_name": by_id.get(t["espnId"], {}).get("name"), "grade": t["grade"],
              "rank_by_points": t["rank"], "drafted_points_total": t["total"],
              "best_pick": line(pick[t["best"]]), "worst_early_pick": line(pick[t["worst"]]),
              "keepers": [line(pick[n]) for n in t.get("keepers", [])],
              "picks": [line(p) for p in draft["picks"] if p["espnId"] == t["espnId"]]}
             for t in draft["teams"]]
    text = ask_claude(DRAFT_STYLE.format(week=week) + "\n\n" + json.dumps(facts),
                      "draft roasts", max_tokens=6000)
    if not text:
        return None
    try:
        # Read the first JSON object and ignore anything Claude added after it.
        got, _ = json.JSONDecoder().raw_decode(text[text.index("{"):])
        roasts = {str(k): str(v).strip() for k, v in got.items() if v}
        missing = [t["espnId"] for t in draft["teams"] if str(t["espnId"]) not in roasts]
        if missing:
            raise ValueError(f"missing roasts for {missing}")
    except (ValueError, AttributeError, TypeError) as e:
        print(f"::warning::Claude's draft roasts couldn't be used ({e}); they'll be tried again next run.")
        return None
    return roasts


# Positions each lineup slot takes. Any other slot (QB, RB, D/ST ...) takes only its own position.
FLEX_SLOTS = {"FLEX": {"RB", "WR", "TE"}, "RB/WR/TE": {"RB", "WR", "TE"}, "RB/WR": {"RB", "WR"},
              "WR/TE": {"WR", "TE"}, "OP": {"QB", "RB", "WR", "TE"}}
DEFAULT_SLOTS = [("QB", 1), ("RB", 2), ("WR", 2), ("TE", 1), ("FLEX", 1), ("D/ST", 1), ("K", 1)]


def fits(slot, pos):
    return pos in FLEX_SLOTS.get(slot, {slot})


def by_strictness(slots):
    """Single-position slots first, then the flex slots from narrowest to widest."""
    return sorted(slots, key=lambda s: len(FLEX_SLOTS.get(s, {s})))


def best_lineup(side):
    """Most points the team could have scored with the same starting slots, picking from its
    starters and bench (not IR). Filling the narrow slots first makes the greedy pick optimal."""
    pool = sorted((p for p in side["starters"] + side["bench"] if p["slot"] != "IR"), key=lambda p: -p["pts"])
    used, total = set(), 0.0
    for slot in by_strictness([p["slot"] for p in side["starters"]]):
        i = next((i for i, p in enumerate(pool) if i not in used and fits(slot, p["pos"])), None)
        if i is not None:
            used.add(i)
            total += pool[i]["pts"]
    return round(total, 2)


def week_awards(wk):
    """A finished week's awards as {award: [ESPN team ids]}. Ties share an award.
    high/low: top and bottom score. blowout/close: winner of the biggest and smallest margin.
    lucky: won while scoring below the league median; unlucky: lost while scoring above it.
    over/under: furthest above and below the starters' projection.
    best/worst: highest and lowest share of the best lineup the team could have started."""
    rows = []
    for m in wk["matchups"]:
        for s, o in ((m["home"], m["away"]), (m["away"], m["home"])):
            best = best_lineup(s)
            rows.append({"id": s["espnId"], "score": s["score"], "margin": s["score"] - o["score"],
                         "vsProj": s["score"] - sum(p.get("proj") or 0 for p in s["starters"]),
                         "share": s["score"] / best if best else 1})
    if not rows:
        return {}
    scores = sorted(r["score"] for r in rows)
    median = (scores[(len(scores) - 1) // 2] + scores[len(scores) // 2]) / 2
    wins = [r for r in rows if r["margin"] > 0]

    def extreme(key, among=rows, high=True):
        vals = [round(r[key], 4) for r in among]
        if not vals:
            return []
        want = max(vals) if high else min(vals)
        return sorted({r["id"] for r, v in zip(among, vals) if v == want})

    return {
        "high": extreme("score"), "low": extreme("score", high=False),
        "blowout": extreme("margin", wins), "close": extreme("margin", wins, high=False),
        "lucky": sorted(r["id"] for r in wins if r["score"] < median),
        "unlucky": sorted(r["id"] for r in rows if r["margin"] < 0 and r["score"] > median),
        "over": extreme("vsProj"), "under": extreme("vsProj", high=False),
        "best": extreme("share"), "worst": extreme("share", high=False),
    }


def draft_rosters(draft, settings, team_count):
    """Each team's roster straight out of the draft, with round and pick. Picks fill the starting
    lineup in draft order (his own position's slot first, then a flex slot); the rest sit on the
    bench. None until the draft is complete."""
    picks = (draft or {}).get("picks") or []
    if not picks or len(picks) < (draft.get("rounds") or 0) * team_count:
        return None
    slots = [(s["slot"], s["count"]) for s in (settings or {}).get("slots") or []
             if s["slot"] not in BENCH_SLOTS] or DEFAULT_SLOTS
    out = []
    for tid in dict.fromkeys(p["espnId"] for p in picks):
        empty, players = [s for s, n in slots for _ in range(n)], []
        for p in sorted((p for p in picks if p["espnId"] == tid), key=lambda p: p["overall"]):
            slot = next((s for s in by_strictness(empty) if fits(s, p["pos"])), "BE")
            if slot != "BE":
                empty.remove(slot)
            players.append({"id": p["playerId"], "name": p["player"], "pos": p["pos"], "nfl": p["nfl"],
                            "slot": slot, "round": p["round"], "pick": p["pick"]})
        out.append({"espnId": tid, "players": players})
    return out


def final_rosters(rosters, transactions, draft):
    """Current rosters (the final roster once the season is over), with how each player got
    there: draft, waiver, fa (free agent) or trade, from the newest move that brought him in."""
    drafted = {(p["playerId"], p["espnId"]): p for p in (draft or {}).get("picks") or []}

    def how(pid, tid):
        for x in transactions:  # newest first
            for m in x["moves"]:
                if m["player"] != pid:
                    continue
                if m["action"] == "add" and m.get("team") == tid:
                    return "waiver" if "waiver" in x["types"] else "fa"
                if m["action"] == "trade" and m.get("to") == tid:
                    return "trade"
        return "draft" if (pid, tid) in drafted else None

    out = []
    for r in rosters:
        players = []
        for p in r["players"]:
            row = {**p, "how": how(p["id"], r["espnId"])}
            pk = drafted.get((p["id"], r["espnId"]))
            if pk:
                row["round"], row["pick"] = pk["round"], pk["pick"]
            players.append(row)
        out.append({"espnId": r["espnId"], "players": players})
    return out


# Weekly NFL stats kept for the app's player pages: short name -> ESPN stat id. Read by id because
# espn_api gives several ids the same name.
OFFENSE = {"cmp": 1, "att": 0, "payd": 3, "patd": 4, "int": 20, "car": 23, "ruyd": 24, "rutd": 25,
           "tgt": 58, "rec": 53, "reyd": 42, "retd": 43, "fum": 72}
WEEK_STATS = {"K": {"fgm": 83, "fga": 84, "xpm": 86, "xpa": 87},
              "D/ST": {"sack": 99, "dint": 95, "fr": 96, "dtd": 105, "pa": 120, "ya": 127}}


def player_week_stats(league, ids, last_week):
    """Each player's weeks this season, whether or not he was on a team: fantasy points, ESPN's
    projection, NFL opponent and the stats behind the points. Zeros are left out except for a
    defense's points and yards allowed. A week he didn't play and wasn't projected isn't listed."""
    from espn_api.football.constant import PRO_TEAM_MAP
    ids, out, year = sorted(ids), {}, league.year
    schedule = league._get_all_pro_schedule()
    # Player cards only include a projection for the current week, and only when asked for by ESPN's
    # own id ("11", the season, the week). fill_projections() handles the weeks before it.
    projections = [f"11{year}{last_week}"]

    def opponent(team, wk):
        games = (schedule.get(team) or {}).get(str(wk)) or (schedule.get(team) or {}).get(wk)
        if not games:
            return None
        home = games[0]["homeProTeamId"] == team
        other = PRO_TEAM_MAP.get(games[0]["awayProTeamId" if home else "homeProTeamId"])
        return other and ("" if home else "@") + other

    for i in range(0, len(ids), 50):
        data = league.espn_request.get_player_card(ids[i:i + 50], league.finalScoringPeriod, projections)
        for entry in data.get("players", []):
            p = entry.get("player") or (entry.get("playerPoolEntry") or {}).get("player") or {}
            pos = DEFAULT_POS.get(p.get("defaultPositionId"))
            if not p.get("id") or not pos:
                continue
            keep, weeks = WEEK_STATS.get(pos, OFFENSE), {}
            for st in p.get("stats") or []:
                wk = st.get("scoringPeriodId") or 0
                if st.get("seasonId") != year or st.get("statSplitTypeId") == 2 or not 1 <= wk <= last_week:
                    continue
                row = weeks.setdefault(wk, {})
                if st.get("statSourceId") == 1:
                    row["proj"] = round(st.get("appliedTotal") or 0, 2)
                elif st.get("statSourceId") == 0 and st.get("stats"):
                    raw = st["stats"]
                    row["pts"] = round(st.get("appliedTotal") or 0, 2)
                    row["stats"] = {k: round(raw[str(n)]) for k, n in keep.items()
                                    if str(n) in raw and (raw[str(n)] or k in ("pa", "ya"))}
                    row["team"] = st.get("proTeamId")
            shown = {}
            for wk, row in sorted(weeks.items()):
                team = row.pop("team", None) or p.get("proTeamId")
                if "pts" not in row and not row.get("proj"):
                    continue
                opp = opponent(team, wk)
                shown[str(wk)] = {**row, **({"opp": opp} if opp else {})}
            if shown:
                out[str(p["id"])] = {"name": p.get("fullName"), "pos": pos, "weeks": shown}
    return out


def fill_projections(league, players, saved):
    """Past weeks' projections: the ones already saved, and for anyone new to the file, one request per
    week (50 players each) to ESPN's player feed. Players already in the file aren't asked about again."""
    year, ask = league.year, {}
    old = saved.get("players") or {}
    for pid, p in players.items():
        for wk, row in p["weeks"].items():
            if "proj" in row:
                continue
            before = ((old.get(pid) or {}).get("weeks") or {}).get(wk) or {}
            if "proj" in before:
                row["proj"] = before["proj"]
            elif pid not in old or not saved.get("filled"):
                ask.setdefault(int(wk), []).append(int(pid))
    for wk, ids in sorted(ask.items()):
        for i in range(0, len(ids), 50):
            # ESPN turns down a limit without a sort.
            filters = {"players": {"filterIds": {"value": ids[i:i + 50]}, "limit": 50,
                                   "sortPercOwned": {"sortPriority": 1, "sortAsc": False}}}
            got = league.espn_request.league_get(params={"view": "kona_player_info", "scoringPeriodId": wk},
                                                 headers={"x-fantasy-filter": json.dumps(filters)})
            for entry in got.get("players", []):
                p = entry.get("player") or {}
                for st in p.get("stats") or []:
                    if (st.get("seasonId") == year and st.get("scoringPeriodId") == wk
                            and st.get("statSourceId") == 1 and st.get("statSplitTypeId") != 2):
                        players[str(p["id"])]["weeks"][str(wk)].setdefault("proj", round(st.get("appliedTotal") or 0, 2))


def update_player_stats(league, data, last_week):
    """Saves data/players/<season>.json, one player per line so each run changes little."""
    ids = {p["id"] for r in data["rosters"] for p in r["players"]} | {p["id"] for p in data["freeAgents"]}
    ids |= {p["playerId"] for p in (data["draft"] or {}).get("picks") or []}
    ids |= {m["player"] for t in data["transactions"] for m in t["moves"]}
    ids |= {p["id"] for w in data["weeks"] for m in w["matchups"] for s in (m["home"], m["away"])
            for p in s["starters"] + s["bench"]}
    players = player_week_stats(league, ids - {None}, last_week)
    if not players:
        raise ValueError("ESPN sent no player stats")
    path = ROOT / "data" / "players" / f"{data['season']}.json"
    try:
        saved = json.loads(path.read_text())
    except (OSError, ValueError):
        saved = {}
    filled = True
    try:
        fill_projections(league, players, saved)
    except Exception as e:
        filled = bool(saved.get("filled"))
        print(f"::warning::Couldn't read past projections ({e}); trying again next run.")
    path.parent.mkdir(parents=True, exist_ok=True)
    rows = ",\n".join(f"{json.dumps(k)}:{json.dumps(v, separators=(',', ':'))}" for k, v in players.items())
    path.write_text(f'{{"season":{data["season"]},"filled":{json.dumps(filled)},"players":{{\n{rows}\n}}}}\n')
    print(f"Saved weekly stats for {len(players)} players.")


def keep_week_details(weeks, old):
    """ESPN only gives today's injury tags, and previews are only written for the current week, so both
    are carried over from the last saved copy once a game is final. Nothing saved is dropped."""
    for wk in weeks:
        for m in wk["matchups"]:
            prev = old.get(m["key"]) or {}
            if not m["final"]:
                continue  # write_previews and side() handle the week being played
            for k in ("preview", "previewStyle", "previewNames"):
                if prev.get(k) and not m.get(k):
                    m[k] = prev[k]
            for s in ("home", "away"):
                before = prev.get(s) or {}
                tags = {p["id"]: p["tag"] for p in (before.get("starters") or []) + (before.get("bench") or []) if p.get("tag")}
                for p in m[s]["starters"] + m[s]["bench"]:
                    if p["id"] in tags:
                        p["tag"] = tags[p["id"]]


def main():
    s2, swid = os.environ.get("ESPN_S2"), os.environ.get("ESPN_SWID")
    if not s2 or not swid:
        sys.exit("Missing the ESPN_S2 or ESPN_SWID secret. Add both under Settings > Secrets and variables > Actions.")

    season = int(CFG["season"])
    try:
        league = League(league_id=int(CFG["leagueId"]), year=season, espn_s2=s2, swid=swid)
    except Exception as e:
        sys.exit(f"ESPN refused the request ({e}). If this used to work, the ESPN cookies have "
                 "probably expired: copy fresh espn_s2 and SWID values into the repository secrets.")

    teams, by_id = [], {}
    for t in league.teams:
        rec = {"espnId": t.team_id, "manager": match_manager(t), "owner": owner_name(t),
               "name": t.team_name, "w": t.wins, "l": t.losses, "t": t.ties,
               "pf": round(t.points_for, 2), "pa": round(t.points_against, 2),
               "seed": t.standing, "final": t.final_standing or 0}
        logo = team_logo(t) and save_logo(t.team_id, team_logo(t), {"espn_s2": s2, "SWID": swid})
        if logo:
            rec["logo"] = logo
        teams.append(rec)
        by_id[t.team_id] = rec
    missing = [f"{t['name']} (ESPN team {t['espnId']}, owner {t['owner'] or 'unknown'})"
               for t in teams if not t["manager"]]
    if missing:
        print("::warning::Couldn't match these teams to a manager. Add them to \"managers\" in "
              "league.json: " + "; ".join(missing))

    season_over = bool(teams) and all(t["final"] for t in teams)
    current = league.current_week
    last = min(current, league.finalScoringPeriod)

    # Reuse Claude-written recaps for games whose scores and recap style haven't changed.
    out_path = ROOT / "data" / f"{season}.json"
    old, saved = {}, {}
    if out_path.exists():
        try:
            saved = json.loads(out_path.read_text())
            for wk in saved.get("weeks", []):
                for m in wk["matchups"]:
                    old[m["key"]] = m
        except Exception:
            pass

    def status(p, latest, done):
        """Why a player didn't play: bye, out (ESPN projected him for 0), or his injury tag.
        ESPN only gives today's injury tag, so it's used only for the most recent week. Once a week is final,
        today's tag is about the next game: a player who scored, or was projected to, wasn't out for this one."""
        injury = getattr(p, "injuryStatus", None)
        tag = None if injury in INJURY_OK else str(injury).replace("_", " ").lower()
        if getattr(p, "on_bye_week", False):
            return "bye"
        idle = not (p.projected_points or 0) and not (p.points or 0)
        if done:
            long_term = latest and tag and ("reserve" in tag or "suspen" in tag)
            return (tag if long_term else "out") if idle else None
        if idle:
            return tag if latest and tag else "out"
        return tag if latest else None

    now_utc = datetime.datetime.now(datetime.timezone.utc)

    def live_proj(p, pts, proj, done):
        """ESPN-style live projection: points scored plus whatever is left of the projection.
        Before kickoff it's the projection; after the game it's the points. In between, the
        projection still to come shrinks as the game clock runs (about 3 hours 15 minutes)."""
        gd = getattr(p, "game_date", None)
        if done or not gd or getattr(p, "on_bye_week", False):
            return pts if (done or pts) else proj
        start = gd.astimezone(datetime.timezone.utc)  # naive local time (UTC on GitHub's runners)
        elapsed = (now_utc - start).total_seconds() / 3600
        if elapsed <= 0:
            return proj
        if elapsed >= 3.5:
            return pts
        return pts + proj * max(0.0, 1 - elapsed / 3.25)

    def side(team, score, lineup, latest=False, done=True, espn_proj=-1):
        tid = getattr(team, "team_id", team)
        info = by_id.get(tid, {})
        starters, bench = [], []
        for p in lineup:
            row = {"id": p.playerId, "name": p.name, "pos": p.position, "nfl": nfl_team(p),
                   "slot": p.slot_position, "pts": round(p.points or 0, 2),
                   "proj": round(p.projected_points or 0, 2)}
            st = status(p, latest, done)
            if st:
                row["status"] = st
            injury = getattr(p, "injuryStatus", None)
            if not done and injury not in INJURY_OK:
                row["tag"] = str(injury).replace("_", " ").lower()  # kept for good by keep_week_details()
            if not done:
                row["projLive"] = round(live_proj(p, row["pts"], row["proj"], False), 2)
            (bench if p.slot_position in BENCH_SLOTS else starters).append(row)
        out = {"espnId": tid, "manager": info.get("manager"), "name": info.get("name"),
               "score": round(score or 0, 2), "starters": starters, "bench": bench}
        if not done:
            # ESPN's own live projected total when it has one; otherwise the same sum ESPN uses.
            out["projLive"] = round(espn_proj if espn_proj and espn_proj > 0 else sum(r["projLive"] for r in starters), 2)
        return out

    weeks, cache = [], {}
    for wk in range(1, last + 1):
        done = season_over or wk < current
        matchups = []
        kickoff = None  # the week's first NFL game among league lineups (closes pick'em)
        starts = set()  # every NFL kickoff this week with a league player in it
        for b in league.box_scores(wk, player_team_cache=cache):
            for p in list(b.home_lineup or []) + list(b.away_lineup or []):
                gd = getattr(p, "game_date", None)
                if gd:
                    starts.add(gd)
                if gd and (kickoff is None or gd < kickoff):
                    kickoff = gd
            if not b.home_team or not b.away_team:
                continue  # bye week
            latest = wk >= current - 1
            h = side(b.home_team, b.home_score, b.home_lineup, latest, done, getattr(b, "home_projected", -1))
            a = side(b.away_team, b.away_score, b.away_lineup, latest, done, getattr(b, "away_projected", -1))
            ids = sorted([h["espnId"], a["espnId"]])
            matchups.append({"key": f"{season}-{wk}-{ids[0]}-{ids[1]}", "home": h, "away": a,
                             "playoff": b.is_playoff, "type": b.matchup_type, "final": done})
        if not matchups:
            continue
        scores = [s["score"] for m in matchups for s in (m["home"], m["away"])]
        hi, lo = max(scores), min(scores)
        records = records_through(weeks + [{"week": wk, "final": True, "matchups": matchups}], wk)
        reg_weeks = league.settings.reg_season_count
        rounds = (playoff_bracket(weeks + [{"week": wk, "final": done, "matchups": matchups}],
                                  {t["espnId"]: t["seed"] for t in teams if t.get("seed")}, reg_weeks,
                                  league.settings.playoff_team_count,
                                  (saved.get("settings") or {}).get("playoffRoundWeeks") or 1)
                  if done and reg_weeks and wk > reg_weeks else [])
        name_of = lambda t: who(by_id.get(t, {}))
        for m in matchups:
            if not done:
                m["recap"] = None
                continue
            base = auto_recap(m, hi, lo)
            prev = old.get(m["key"])
            if (prev and prev.get("recapBy") == "claude"
                    and prev.get("recapStyle") in {RECAP_STYLE_ID, *KEEP_RECAP_STYLES}
                    and (prev.get("recap") or "").rstrip()[-1:] in ".!?\"')"
                    and prev["home"]["score"] == m["home"]["score"]
                    and prev["away"]["score"] == m["away"]["score"]):
                m["recap"], m["recapBy"], m["recapStyle"] = prev["recap"], "claude", prev["recapStyle"]
                continue
            # Openings from this week's other recaps and last week's, so they don't all start alike.
            near = [x for x in matchups if x is not m] + (weeks[-1]["matchups"] if weeks else [])
            used = [first_sentence(x["recap"]) for x in near if x.get("recapBy") == "claude" and x.get("recap")]
            text = ai_recap(m, wk, base, records, game_stakes(m, wk, rounds, name_of), used)
            if text:
                m["recap"], m["recapBy"], m["recapStyle"] = text, "claude", RECAP_STYLE_ID
            elif (prev and prev.get("recapBy") == "claude"
                    and prev["home"]["score"] == m["home"]["score"]
                    and prev["away"]["score"] == m["away"]["score"]):
                # Rewrite failed: keep the old-style recap (unstamped) and retry next run.
                m["recap"], m["recapBy"] = prev["recap"], "claude"
            else:
                m["recap"], m["recapBy"] = base, "auto"
        week = {"week": wk, "final": done, "playoff": any(m["playoff"] for m in matchups), "matchups": matchups}
        utc = lambda d: d.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        if kickoff:
            # espn_api gives naive local times (UTC on GitHub's runners); store UTC ISO.
            week["kickoff"] = utc(kickoff)
        if not done and starts:
            # The workflow checks these to run every 10 minutes around games (scripts/game_time.py).
            week["gameTimes"] = sorted(utc(d) for d in starts)
        if done:
            week["awards"] = week_awards(week)
        weeks.append(week)
    keep_week_details(weeks, old)

    finals = lambda ws: sum(1 for w in ws if w.get("final"))
    if finals(weeks) < finals(saved.get("weeks", [])):
        # ESPN has thrown out old seasons' details before. Never let that empty ours.
        sys.exit(f"ESPN sent {finals(weeks)} finished weeks and {finals(saved['weeks'])} are already saved. Nothing was changed.")

    # Rosters and transactions are extras: if ESPN balks, keep the last saved copy.
    rosters, transactions = saved.get("rosters", []), saved.get("transactions", [])
    faab = saved.get("faab", False)
    try:
        rosters = roster_rows(league)
    except Exception as e:
        print(f"::warning::Couldn't read rosters ({e}); keeping the last saved ones.")
    upcoming = []
    try:
        upcoming = [] if season_over else upcoming_rows(league, current)
    except Exception as e:
        print(f"::warning::Couldn't read upcoming matchups ({e}).")
    odds = saved.get("espnOdds", {})
    try:
        odds = {} if season_over else espn_odds(league)
    except Exception as e:
        print(f"::warning::Couldn't read ESPN's playoff odds ({e}); keeping the last saved ones.")
    free_agents = saved.get("freeAgents", [])
    try:
        free_agents = free_agent_rows(league)
    except Exception as e:
        print(f"::warning::Couldn't read free agents ({e}); keeping the last saved ones.")
    try:
        faab, transactions = transaction_rows(league, set(by_id), last)
    except Exception as e:
        print(f"::warning::Couldn't read transactions ({e}); keeping the last saved ones.")
    have = {x["id"] for x in transactions}
    gone = [x for x in saved.get("transactions", []) if x["id"] not in have]  # moves ESPN no longer lists
    if gone:
        transactions = sorted(transactions + gone, key=lambda x: x["date"] or 0, reverse=True)
    settings = saved.get("settings")
    try:
        settings = league_settings(league)
    except Exception as e:
        print(f"::warning::Couldn't read league settings ({e}); keeping the last saved ones.")

    # Draft recap. Claude's roasts are rewritten at most once per NFL week, so daily runs
    # don't spend API credits; until then (or if Claude fails) the last ones are kept.
    old_draft = saved.get("draft") or {}
    draft = old_draft or None
    try:
        draft = draft_rows(league, by_id, last) or draft
    except Exception as e:
        print(f"::warning::Couldn't read the draft ({e}); keeping the last saved one.")
    if draft and draft is not old_draft:
        draft["roasts"] = old_draft.get("roasts") or {}
        draft["roastWeek"], draft["roastStyle"] = old_draft.get("roastWeek"), old_draft.get("roastStyle")
        if draft["roastWeek"] != current or draft["roastStyle"] != DRAFT_STYLE_ID or not draft["roasts"]:
            got = draft_roasts(draft, by_id, last)
            if got:
                draft["roasts"], draft["roastWeek"], draft["roastStyle"] = got, current, DRAFT_STYLE_ID
                print("Wrote this week's draft roasts.")

    # Manager pages show how each season started and ended. The post-draft roster is saved once
    # the draft is complete and never redone; the final roster follows the current one, so it
    # stops changing when the season ends (and this file stops updating once league.json moves on).
    start_rosters, end_rosters = saved.get("draftRosters"), saved.get("finalRosters")
    try:
        start_rosters = start_rosters or draft_rosters(draft, settings, len(teams))
    except Exception as e:
        print(f"::warning::Couldn't build the post-draft rosters ({e}); trying again next run.")
    if saved.get("seasonOver") and saved.get("rosters"):
        rosters = saved["rosters"]  # the season's last rosters, whatever ESPN does with them afterwards
    try:
        end_rosters = final_rosters(rosters, transactions, draft)
    except Exception as e:
        print(f"::warning::Couldn't work out how each player was acquired ({e}); keeping the last saved rosters.")

    data = {
        "season": season,
        "updated": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"),
        "regularSeasonWeeks": league.settings.reg_season_count,
        "playoffTeams": league.settings.playoff_team_count,
        "currentWeek": current,
        "seasonOver": season_over,
        "teams": teams,
        "weeks": weeks,
        "upcoming": upcoming,
        "espnOdds": odds,
        "faab": faab,
        "rosters": rosters,
        "freeAgents": free_agents,
        "transactions": transactions,
        "settings": settings,
        "draft": draft,
        "draftRosters": start_rosters,
        "finalRosters": end_rosters,
    }
    out_path.parent.mkdir(exist_ok=True)
    out_path.write_text(json.dumps(data, indent=1))
    try:
        update_articles(season, weeks, league.settings.reg_season_count, league.settings.playoff_team_count,
                        {t["espnId"]: t["seed"] for t in teams if t.get("seed")},
                        (settings or {}).get("playoffRoundWeeks") or 1)
    except Exception as e:  # articles are extras: never let them break the update
        print(f"::warning::Couldn't update the weekly articles ({e}).")
    try:
        update_player_stats(league, data, last)
    except Exception as e:  # extras too: the last saved copy stays
        print(f"::warning::Couldn't update the players' weekly stats ({e}).")
    if weeks and not weeks[-1]["final"]:
        # After the players' stats, so previews use this week's NFL opponents and last week's games.
        try:
            stats = json.loads((ROOT / "data" / "players" / f"{season}.json").read_text())["players"]
        except (OSError, ValueError, KeyError):
            stats = {}
        try:
            write_previews(weeks[-1], weeks, old, teams, league.settings.reg_season_count or 0,
                           league.settings.playoff_team_count, (settings or {}).get("playoffRoundWeeks") or 1,
                           now_utc, lambda t: who(by_id.get(t, {})), stats,
                           lambda: matchup_ranks(league, last), season)
        except Exception as e:  # previews are extras: never let them break the update
            print(f"::warning::Couldn't write the matchup previews ({e}).")
        out_path.write_text(json.dumps(data, indent=1))
    seasons = sorted(int(f.stem) for f in out_path.parent.glob("*.json") if f.stem.isdigit())
    (out_path.parent / "index.json").write_text(json.dumps({"seasons": seasons}))
    print(f"Saved {out_path.name}: {len(teams)} teams, {len(weeks)} weeks, {len(transactions)} transactions, "
          f"season over: {season_over}")


if __name__ == "__main__":
    main()
