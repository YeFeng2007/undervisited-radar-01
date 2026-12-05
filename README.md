# Undervisited Radar

[![bounty](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![rank](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/YeFeng2007/undervisited-radar-01/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![reward](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/YeFeng2007/undervisited-radar-01/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)

Offline program that reads one snapshot of Roblox game records and writes a
ranked shortlist (at most 10 ids) of the games under 25,000 total visits most
likely to pass 100,000 visits within the following 30 days.

Bounty: https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4

## How it works

`main.ts` (Node 22, stdlib only, deterministic) scores every eligible game
with a small logistic regression fitted on the kit's 12 public practice
snapshots. Every feature is spike-robust: daily counts are winsorized at 3x
their nonzero median and slopes are computed on the nonzero-day subsequence,
so one spike day cannot carry a game and a fresh launch gets no fake slope
from its leading zeros. Signals: sustained log growth (full-window and
median-based slopes), week-over-week median ratio, last-5-day slope, recent
level, capped 30-day compound projection, favorites share, session length,
spike ratio and peak position. Games with fewer than 4 days of history face a
stricter bar, and a platform-level gate outputs an empty list on a
nothing-week, where only an empty list scores.

## Run it

```sh
node main.ts <snapshot.json> [answer.json]   # explicit paths
node main.ts < snapshot.json                 # stdin -> stdout
# server mode: /input/<id>.in -> /output/<id>.out
```

`MAKEFUN_VERIFY=1` re-reads the written answer and prints its sha256.

## Practice results

On the kit's 13 public examples the entry passes 11 (ex1 plus p02–p12
except p01 and p04 at the 0.4 bar). The two misses are quiet weeks where a
breakout was flat at the snapshot and is undetectable from the data.

---

Built with [make.fun](https://make.fun) — play code `t5hyqnkt`.
