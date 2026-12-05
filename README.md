# Undervisited Radar

[![Undervisited Radar](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![Rank](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/YeFeng2007/undervisited-radar-01/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![Reward](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/YeFeng2007/undervisited-radar-01/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)

An offline forecaster that reads one snapshot of Roblox game records and
ranks the small games (under 25,000 total visits) most likely to pass
100,000 visits within the following 30 days — the likeliest first, at most
10 picks, or an empty list on a week where nothing looks like a breakout.

The ranking is a small logistic model fitted on the competition kit's 12
public practice snapshots. It scores sustained growth (winsorized log
slope over the game's history and the week-over-week median ratio),
recency (slope over the last 5 days, so a one-day spike that fades
within days scores low even when its overall slope is high), current
level (median daily visits over the last 3 days), projected 30-day reach,
and staying power (favorites per visit and session length). Games with
fewer than 3 days of history are held to a higher bar, because two
points of history cannot show sustained growth.

## Run

```sh
node main.ts <snapshot.json> [answer.json]
```

With no arguments it reads the snapshot from `/input/<id>.in` when that
directory exists (the way the grader mounts a case) and writes the
answer to `/output/<id>.out`; otherwise it reads the snapshot from
stdin and writes `{"ranked": [...]}` to stdout.

```sh
MAKEFUN_VERIFY=1 node main.ts <snapshot.json> [answer.json]
```

re-reads the written answer, checks it parses back to the same ranked
list, and prints its sha256 to stderr.

Node.js 22, standard library only, no dependencies, no network. The
same input always writes the same bytes.

## Files

- `main.ts` — the forecaster (entrypoint)
- `test-snapshot.json` — a small synthetic snapshot used to sanity-check
  the ranking: a steady climber should come first, a one-day spike and
  a fading game should not, and a game already over 25,000 visits must
  never appear
- `LICENSE` — MIT

Bounty: https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4

Optional: earn referral rewards, a second way to make money — https://make.fun/r/t5hyqnkt
