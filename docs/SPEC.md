# 符文麻雀王 Runes Mahjong King: Game Spec

**Status:** approved 2026-12-23. Stages 1 and 2 are built.

Items marked **[default]** were not discussed. They are my choices to fill a gap, and all of them are listed in section 15 for a quick check.

---

## 1. Overview

A private, invite-only Hong Kong mahjong web game for four players, with an optional Rune mode inspired by JFFLive's 符文麻雀王.

| Topic | Decision |
|---|---|
| Rule sets | Normal (HK rules) and Rune Mahjong King |
| Rooms | Normal, Ranked, Friends, plus solo practice against bots |
| Match length | 東風 (one 圈), or 半莊 (東 + 南) in Normal and Friends rooms. Ranked is 東風 only |
| Bots | Fill empty seats everywhere except Ranked. In Ranked, a bot only takes over for a disconnected player |
| Language | Traditional Chinese first, English toggle |
| Devices | Desktop and mobile. Phones play in landscape |
| Cost | Free plans only, no ads of our own, no payments |

### Terms used in this spec

| Term | Meaning |
|---|---|
| Hand (局 / 舖) | One deal, ending in a win or 流局 |
| Dealer term | All consecutive hands with the same dealer |
| 圈 | Four dealer terms, one per seat |
| Match (場 / game) | 東風 = 1 圈, 半莊 = 2 圈 |
| 出銃 | Discarding the tile another player wins on |

---

## 2. Base Hong Kong rules

### 2.1 Tiles and deal
- 144 tiles: 筒, 索 and 萬 1–9 (four each), four winds, three dragons (four each), and 8 flowers.
- Dealer starts with 14 tiles, others with 13. Flowers are revealed and replaced from the end of the wall.
- Play continues until the wall is empty. There is no reserved dead wall. **[default]**

### 2.2 Turns and claims
- Turn order is 東 → 南 → 西 → 北 by seat.
- 上 is from 上家 only. 碰, 槓 and 食糊 are from anyone.
- Priority is 食糊 > 碰/槓 > 上.
- If several players can win on one discard, the first in turn order from the discarder wins (截糊). **[default]**
- 搶槓 applies to a 加槓. 十三么 may also rob a 暗槓. **[default]**
- 詐糊 cannot happen, because the win button only appears for a valid hand of at least 3番, not counting rune extras.

### 2.3 Dealer
- Dealer wins: dealer stays (連莊), with no limit on repeats.
- Another player wins, or 流局: dealer passes.
- The match ends when the last dealer term ends. Scores may go negative.

### 2.4 番 table

Minimum to win is **3番**. Maximum is **10番**.

| 番 | Pattern | Notes |
|---|---|---|
| 1 | 平糊 | Four 順子 and any pair |
| 1 | 自摸 | |
| 1 | 門前清 | No exposed melds. A 暗槓 and flowers do not break it |
| 1 | 無花 | No flower received during the hand, even if later spent or stolen |
| 1 each | 正花 | Flower matching your seat |
| 1 each | 番子 | 場風, 位風, 中, 發, 白. A wind that is both 場風 and 位風 scores 2 |
| 1 | 搶槓 | |
| 1 | 海底撈月 | Win on the last wall tile or the last discard |
| 1 | 槓上開花 | In addition to 自摸 |
| 1 | 花么九 | Only 1s, 9s and honours. Stacks with 對對糊 |
| 2 | 一台花 | A full set of four. Includes that set's 正花 |
| 3 | 對對糊 | |
| 3 | 混一色 | |
| 3 | 花糊 | Optional immediate win with 7 flowers. No other pattern is added, but rune 番 such as 小野六花 still are |
| 5 | 小三元 | Includes its two dragon triplets |
| 6 | 小四喜 | Includes its wind triplets |
| 7 | 清一色 | |
| 8 | 大三元 | Includes its dragon triplets |
| 10 | 大四喜, 字一色, 清么九, 九子連環, 十三么, 四暗刻, 十八羅漢, 天糊, 地糊, 8 flowers | |

- Everything not marked as "includes" stacks, up to 10番.
- When a hand can be read several ways, the highest-scoring reading is used.
- 七對子 is not a winning hand.
- 地糊 is a non-dealer win on the dealer's first discard.
- 包牌 is not used, because 全銃 already makes the discarder pay everything. **[default]**

### 2.5 Points (半辣上, 全銃)

Everyone starts with 500 points.

| 番 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Discard win: discarder pays | 2 | 4 | 8 | 16 | 24 | 32 | 48 | 64 | 96 | 128 |
| 自摸: each opponent pays | 1 | 2 | 4 | 8 | 12 | 16 | 24 | 32 | 48 | 64 |

1番 and 2番 appear only through rune payments and reductions.

Final places are by points. Ties go to the player who sat earlier as dealer. **[default]**

Friends rooms can change the minimum 番 (1, 3 or 5), the payment style (全銃 or 半銃), and the turn timer. In 半銃, the discarder pays half and the other two pay a quarter each. **[default]**

---

## 3. Rune mode

### 3.1 When runes are picked

Every player ends a match with four runes, one of each type.

| Type | 東風 | 半莊 |
|---|---|---|
| A | Dealer term 1 | Dealer terms 1–2 |
| B | Dealer term 2 | Dealer terms 3–4 |
| C | Dealer term 3 | Dealer terms 5–6 |
| D | Dealer term 4 | Dealer terms 7–8 |

Picks happen before the first hand of the period. 連莊 never triggers a pick.

### 3.2 Pick screen
- Each player sees 3 random runes of the current type and has 20 seconds.
- One reroll replaces all three. Runes already shown are avoided when enough others remain.
- Different players may pick the same rune.
- Runes from the player's saved build are highlighted.
- Picks are revealed together and last until the match ends.
- On timeout, a highlighted rune is chosen, otherwise the first one.
- C1 also asks for its target.

### 3.3 No dead runes

B3, C6, D3 and D5 need the dealer seat. They are offered only if the player still has a dealer term to play, including the current one, or one of these applies:

| Rune | Also offered when |
|---|---|
| C6 | The player holds A6 and B6, so it completes 歌謠祭 |
| D3 | The player holds A3, B3 and C3, so it completes 環球護照 |
| D5 | The player has 歌謠祭 with an unused 搶莊 |

### 3.4 The 27 runes

Rune 番 (A3, A5, B1, B6, D2) are extra: the hand itself must reach the 3番 minimum first. 柒少陣 (A7) is a hand type of its own, so its 番 do count. "Button" means the player triggers it.

**Type A**

| ID | Name | Rule |
|---|---|---|
| A1 | 跟尾狗 | If you discard the same tile as the discard immediately before yours, and it came from 上家, 上家 pays you 1番 (2 points). Up to 2 times a hand |
| A2 | 花心蘿蔔 | Button, before any player's normal draw. Spend one of your revealed flowers to see the next tile. Take it: you discard, then your 下家 draws. Leave it: the original player draws it |
| A3 | 日本麻雀 | +1番 if the winning hand has no 1s or 9s. Honours are allowed |
| A4 | 上和你 | Once a hand, 上 from 對家. A 上 by the discarder's 下家 has priority |
| A5 | 二四六 | The hand must already be a valid win. +1番 for each separate set of 2, 4 and 6 in it, in any mix of suits. The number of sets is the smallest of (how many 2s, how many 4s, how many 6s). 2-4-6 is not a 順子 |
| A6 | 「咁撚FIRM」 action and voice, on each use | [YouTube](https://www.youtube.com/watch?v=RTJ2hfPg9dY&t=550) (built) | 9:10–9:13 |
| A7 | 柒少陣 | You may win with 1 順子 + 4 pairs + 1 triplet. 4番 if concealed (門前清 included), 3番 if not. Other add-ons stack. Lowered from 7/5 after the balance check |

**Type B**

| ID | Name | Rule |
|---|---|---|
| B1 | 為食貓 | +2番 if you also won the previous hand |
| B2 | 河北採花 | When you discard 北, you may take one flower from any opponent |
| B3 | 美國麻雀俠 | Button. As dealer, before your first discard, swap 3 tiles with 對家, who cannot refuse. Each side chooses its own 3. Up to 3 swaps a hand |
| B4 | 遲了悔改 | Button. Once a match, undo your last discard, 上 or 碰 before another player acts on it. Not available once an opponent has declared 食糊 on your discard |
| B5 | 連敗節奏 | On your third 出銃 in the same 圈, each opponent pays you 42. Once per 圈. 出銃 made before you picked the rune count, but payment needs a new 出銃 after the pick |
| B6 | 仙女座事故 | Button. Before your first discard, reveal two of your tiles. They cannot be discarded, swapped or given away this hand. +1番 if you win. They may be used in melds. Lowered from +3 after the balance check |

**Type C**

| ID | Name | Rule |
|---|---|---|
| C1 | 指老虎 | Choose one opponent when you pick this. For the rest of the match, your 出銃 to them counts half the 番, rounded up |
| C2 | 花遮 | Each unspent flower you hold cuts your 出銃 by 1番, to a minimum of 1番 |
| C3 | 印度麻雀 | The first time each hand someone 上 or 碰 your discard, a「唔好」button shows for 5 seconds and cancels it. It cannot cancel 槓 or 食糊 |
| C4 | 阿修攞 | Button. Once a hand, take the latest discard into your hand and put one of your tiles in its place. The new tile counts as your discard and can be claimed. 食糊 on the original tile has priority |
| C5 | 不了 | Button. Once a hand, put the tile you just drew at the end of the wall and draw another from the front |
| C6 | 甕中之鱉 | As dealer, before your first discard, ban one of 筒, 索 or 萬. This hand, all three opponents can only win with a hand containing **no tile of that suit**, including exposed melds |
| C7 | SIUUUUU | Button. **Once per match**, on your own turn after drawing, with any hand. The hand ends at once as your 自摸 at a flat 4番, so each opponent pays 8. No other 番 is added. The dealer stays if you are dealer, otherwise it passes |

**Type D**

| ID | Name | Rule |
|---|---|---|
| D1 | 超陰鼠 | When another player wins, reveal two tiles from the wall's end. If either is next to the winning tile, the win loses 1番. Needs at least 2 wall tiles. Neighbours wrap around: 1–9 in each suit, 東南西北, and 中發白 |
| D2 | 小野六花 | +7番 if you win holding 6 or more flowers |
| D3 | 歐洲麻雀 | Button. Once in each hand you deal, on your turn before discarding, give one tile to each opponent. Each puts one tile of their choice at the wall's end, then you draw 3 |
| D4 | Market停 | Button. Once a hand, freeze for your next 5 turns. You skip draws and discards and can only 食糊 on a discard. You do not pay for others' 自摸 and rune effects do not touch you |
| D5 | 白搭牌 | As dealer, 紅中 is wild for you when winning. It never scores as 番子 and cannot be used as a wild in exposed melds |
| D6 | 旋轉木馬 | Button. Once a match, play a 15-second rhythm game to the chorus. Score 60% or more and the opponents draw from 東, 南 and 西. Whoever gets 東 pays you 6番 (32 points) |
| D7 | 我要挑你機 | Points you win from the dealer or lose to the dealer are doubled. When you are dealer, points you win are tripled and your 出銃 is normal |

B7 is removed, because the game has no audience.

### 3.5 Synergies

Three different runes from a group activate the first effect, and all four add the second.

| Synergy | Runes | 3 runes | 4 runes |
|---|---|---|---|
| 動物大都會 | A1, B1, C1, D1 | 跟尾狗 collects 2番 (4 points) | **百獸之王**: 指老虎 covers all three opponents |
| 花花世界 | A2, B2, C2, D2 | Flowers received after the deal are laid sideways and count as 2 for 花遮 and 小野六花 | **百花齊放**: 花心蘿蔔 shows the next 2 tiles and you may take either |
| 世界巡迴 | A3, B3, C3, D3 | 日本麻雀 gives +2番 instead of +1 | **環球護照**: 美國麻雀俠 and 歐洲麻雀 also work when you are not dealer, once a hand each |
| The man the boy and him | A4, B4, C4, D4 | 上和你 is twice a hand and 遲了悔改 is twice a match | **全員集合**: 阿修攞 is twice a hand |
| 歌謠祭 | A6, B6, C6, D6 | **搶莊**: once a match, take the dealer seat for one hand | **安歌 Encore**: once a match, reuse one song rune |

- If a 3-rune bonus improves a rune the player does not own, it does nothing until they own it.
- A5, A7, B5, C5, C7, D5 and D7 have no synergy.
- In 東風, a 3-rune synergy can start in dealer term 3 and a 4-rune synergy only in dealer term 4.

**搶莊 details**
- Declared in a 10-second window before the deal.
- You deal that one hand. Afterwards the original dealer resumes, even if you won.
- The extra hand does not count as a dealer term and triggers no rune pick.
- If two players declare, the first in turn order from the current dealer gets it, and the other keeps theirs.

**Encore: choose one**
- A6: one 碰 gives two extra draw-and-discard actions.
- B6: reveal two more tiles for another +1番.
- C6: ban a suit in one hand where you are not dealer.
- D6: perform a second time.

### 3.6 Scoring order

1. Find the hand's best base 番.
2. Check the 3番 minimum against the base 番.
3. Add the winner's rune 番 (A3, A5, B1, B6, D2).
4. Cap at 10番.
5. Apply 超陰鼠: −1番 for each holder who hits, to a minimum of 1番.
6. For a discard win, apply the discarder's 指老虎 (half, rounded up), then 花遮. Minimum 1番.
7. Convert 番 to points.
8. Apply 我要挑你機. If both winner and payer have a multiplier, only the larger one applies.
9. Remove payments from frozen players (D4).
10. Pay 連敗節奏 (B5), if triggered.

SIUUUUU skips steps 1–6 and uses 4番. 自摸 with SIUUUUU is worth 4番 in total, not 4 on top of 1.

Example: a 7番 discard win, where 超陰鼠 hits and the discarder has 指老虎 on the winner plus one flower with 花遮. 7 → 6 → 3 → 2番, so the discarder pays 4 points instead of 48.

### 3.7 Order after a discard

1. 跟尾狗 and 河北採花 resolve at once.
2. A single 5-second window collects 食糊, 阿修攞, 碰, 槓, 上 and 上和你.
3. 食糊 wins. Otherwise 阿修攞 replaces the tile and a new window opens.
4. Otherwise 碰/槓, then 上 from 下家, then 上和你.
5. If a 上 or 碰 goes through, the discarder may use「唔好」. If cancelled, play continues with the normal draw.
6. If nothing was claimed, 花心蘿蔔 may be used before the draw. The first in turn order goes first.

The window closes early when everyone who can act has answered. Online, a window opens after every discard, whether or not anyone can claim, so players are never told that somebody could. A pause for thought can still be noticed, as at a real table.

遲了悔改 on a discard is available until step 3 resolves. The server rejects it if 食糊 was declared.

### 3.8 Interactions
- 歐洲麻雀 and 美國麻雀俠 cannot be used while a needed opponent is frozen by Market停.
- 旋轉木馬 draws only among opponents who are not frozen. With fewer than three, 東 is always in the draw.
- 小野六花 counts flowers, including doubled ones. Doubled flowers do not double 正花 or 一台花.
- Flowers spent on 花心蘿蔔 or stolen by 河北採花 stop counting for their old owner.
- A 十三么 is impossible for an opponent under 甕中之鱉, because it needs all three suits.

---

## 4. Rooms and matchmaking

| | Normal | Ranked | Friends |
|---|---|---|---|
| Joining | Queue | Queue | 6-character code or link |
| Rules | Normal or Rune | Normal or Rune | Host chooses |
| Length | 東風 or 半莊 | 東風 | 東風 or 半莊 |
| Bots | After 30 seconds | Never at start | Host chooses |
| Affects rank | No | Yes | No |
| Counts in stats | Human players only | Yes | Human players only |

- **Turn timer:** at most 20 seconds a turn, plus 5 spare seconds per hand that are used only when a turn runs over. Friends rooms can choose 10, 15 or 20. Practice keeps the same time, but stops while a window or clip is open. On timeout, the drawn tile is discarded.
- **Disconnects:** a bot plays until the player returns. In Ranked, a player still absent at the end takes last-place LP. **[default]**

---

## 5. Ranked

| Tier | Divisions | Logo (original art, a mahjong tile of its own material) |
|---|---|---|
| 鐵 | IV–I | Cracked iron |
| 銅 | IV–I | Bronze with a coin |
| 銀 | IV–I | Silver with bamboo sticks |
| 金 | IV–I | Gold with an ingot |
| 白金 | IV–I | Pale frame with a star |
| 翡翠 | IV–I | Jade with a leaf |
| 鑽石 | IV–I | Cut gem |
| 大師 | LP only | Red with a crown and star |
| 宗師 | LP only, 200+ | Purple compass of the four winds |
| 菁英 | LP only, 500+ | A glowing fan of tiles under a crown |

- Normal and Rune have separate ladders. New players start at 鐵 IV, 0 LP.
- 100 LP moves up a division and carries over the extra. No promotion series.
- Losing LP at 0 drops a division to 75 LP. 鐵 IV is the floor.
- After entering a new tier, a player cannot drop out of it for 3 matches.
- LP by place is +30 / +12 / −10 / −25, adjusted by up to ±8 for opponent strength (hidden MMR).
- A loss first stops at 0 LP. Only a loss that starts at 0 LP costs a division.
- Hidden strength starts at 1000. Every 25 points between a player and the average of the other three moves their LP by 1.
- LP is worked out inside the database, in the same step that saves the match, so it cannot be faked or counted twice.
- The table starts when four real players are seated. If someone has not sat down within 20 seconds, it is cancelled and nobody loses LP.
- The leaderboard shows the best 50 members on each ladder.
- 宗師 and 菁英 use LP thresholds rather than League's limited seats, which suit large player bases. **[default]**

---

## 6. Accounts, builds and stats

- **Sign-up:** Google login plus a single-use invite code created by the owner. Without a valid invite, an account can see only the invite page.
- **Portfolio:** display name (2–12 characters), icon, rank, win rate (hands won ÷ hands played), 1st-place rate, 自摸 rate, 出銃 rate, average place, best hand, how many times each type of 糊 was won, favourite runes and the last 10 matches. Practice games do not count. Rank shows as "unranked" on a ladder until the first ranked match.
- **Mini profile:** at an online table, tapping a player's icon shows a short card: rank, win rate, 1st-place rate, matches and three most frequent types of 糊.
- **Icons:** 24 original icons: tiles, animals, 點心 and neon signs. 7 unlock by rank (not built yet). No photo uploads.
- **Saved builds:** up to 5 named builds, each with one A, B, C and D rune, showing the synergy they make.
- **Rune stats:** pick rate (picked ÷ offered), match win rate, average place, and most popular pairs and full sets. Filter by room, length and date. Below 20 picks, a "small sample" label shows.
- **Rune ideas:** players submit a name, type and description, and others vote once each. Ideas are not playable. The owner can hide them.
- **Account deletion:** available in settings. Past matches keep an anonymous "已離開玩家" entry.

---

## 7. Chat sentences

Preset sentences only, no free text. Players can send one every 3 seconds and can mute anyone. Draft lines, to be edited by the owner:

| # | Line | # | Line |
|---|---|---|---|
| 1 | 快啲啦，天光喇！ | 11 | 上家你識做㗎啦 |
| 2 | 唔好！ | 12 | 呢隻你都敢打？ |
| 3 | 多謝晒！ | 13 | 我差一隻咋！ |
| 4 | 又係我出銃？ | 14 | 摸極都唔嚟 |
| 5 | 食得好細啫 | 15 | 今鋪我包尾 |
| 6 | 爆棚喇！ | 16 | 等我諗諗先 |
| 7 | 你做緊咩色呀？ | 17 | 手風嚟喇！ |
| 8 | 冇花就係福 | 18 | 睇開啲啦 |
| 9 | 呢副牌點打呀？ | 19 | 再嚟一鋪！ |
| 10 | 連莊！連莊！ | 20 | 打得好！ |

**JFFT-style lines**, shown first. They play on the rune names and are not quotations from JFFT: 咁撚FIRM！, SIUUUUU！, 我要挑你機！, 遲了悔改呀你！, 花姐救我！, 個市停咗呀！, 你係老虎嚟㗎！, 你走唔甩㗎喇！, 連敗節奏嚟喇, 為食到咁樣？, 上和你好冇？ and 成個仙女座事故.

**Built:** online tables have a speech button. The server accepts only the number of a preset line. Lines show beside the seat for 4.5 seconds and are read aloud by the device's Cantonese voice when 「讀出」 is on. Muting is on the player's mini profile and is remembered on that device. The recordings below are not built.

**Sound:** recordings by the owner and friends, with the device's Cantonese text-to-speech as a fallback. No cloned voices.

---

## 8. Music, video and real-person media

### 8.1 Rules
- No audio or video is copied from YouTube.
- Nothing in `private-media/` is committed, because the repo and every GitHub Pages file are public.
- Files supplied by the owner go to a private Supabase bucket. Signed-in members get links that expire.
- A login limits who can reach a file, but does not give a licence to it. The owner supplies only files they bought or may use.

### 8.2 Rune media

| Rune | Media | Source until files are supplied | Start time |
|---|---|---|---|
| A4 | 想和你, chorus | [YouTube](https://www.youtube.com/watch?v=FM3JBhWyKVg&t=148) (built) | 2:28–3:01 |
| A6 | 「咁撚FIRM」 action and voice, on each use | [YouTube](https://www.youtube.com/watch?v=RTJ2hfPg9dY&t=551) | 9:11, end to be set |
| A6 | FB愛不完, chorus, after the shout | [YouTube](https://www.youtube.com/watch?v=xigp_04qQtY&t=23) (built) | 0:23–0:46 |
| B4 | 遲了悔改, chorus | [YouTube](https://www.youtube.com/watch?v=TnC9SodBq-8&t=70) (built) | 1:10–1:39 |
| B6 | 仙女座事故, chorus | [YouTube](https://www.youtube.com/watch?v=KIII4bQLVh4&t=94) (built) | 1:34–1:58 |
| C4 | Photo of 游學修 | Owner's screenshot, cropped to the first person from the left with the reaching hand. Not altered in any other way | n/a |
| C2 | Silent name card of 花姐 when 花遮 cuts a payment | [花姐's TEDxHSUHK talk](https://www.youtube.com/watch?v=jDv5lMrSq7s&t=28), embedded and not copied (built) | 0:28–0:32 |
| C4 | 阿修羅, chorus | [YouTube](https://www.youtube.com/watch?v=jaq4PAAKNUM&t=40) (built) | 0:40–1:04 |
| C6 | 甕中之鱉, chorus | [YouTube](https://www.youtube.com/watch?v=EtRvnD60fDA&t=39) (built) | 0:39–0:58 |
| C7 | Siuuu moment, chosen by the owner | [JFFLive highlights by 隆巴仔](https://www.youtube.com/watch?v=uVRp2NftiS4&t=150) (built) | 2:30–2:35.75, ending on "shi~" |
| D6 | 旋轉木馬, chorus, in time with the rhythm game | [YouTube](https://www.youtube.com/watch?v=YjKifCk-RU0&t=56) (built) | 0:56–1:23 |

- Picking a rune is silent. Songs and clips play only when a rune is used.
- Songs play their whole chorus, about 20–34 seconds, in a small card while the game goes on. A new song replaces the one playing. The FIRM (3 seconds) and Siuuu (6 seconds) clips are not songs: they play large in the middle and hold up the table until they end or are skipped. They pause a song, which then carries on.
- The game plays the owner's own files directly when they are supplied (see [CLIPS.md](CLIPS.md)). YouTube is only the stand-in. Song files play in the background with a small label and a stop button; YouTube must stay visible, so it gets a card.
- All YouTube songs and clips share one player, so a phone needs at most one tap per visit before they start by themselves. The tap card tests with a quiet sound, not silence, because phones allow silent videos. A blocked player is switched back to its picture and play button, because a black one ignores taps.
- YouTube clips play in a visible card of at least 200 × 200 pixels, started together for the whole table. Ads and short loading delays are possible.
- Play never waits for a song, except that the 旋轉木馬 rhythm game starts with its music.
- If a clip fails to load, an original animation and sound play instead.
- Start times live in one settings file, so they can change without touching game code.

### 8.3 Background music
- Five original or CC0 tracks: 茶餐廳, 霓虹夜, 新年, 對決 and 雨夜 lo-fi.
- **My music (built):** in settings, players can add up to 20 of their own audio files of up to 40 MB each. The files stay in that browser on that device, are never uploaded, and are heard only by them. They play one after another during a match, and pause for rune songs, clips and the 旋轉木馬 ride. Pasting a YouTube link is not built.
- Separate volumes for rune songs, rune clips and sound effects (built), and later for background music.
- Sound effects for discards, draws, 上, 碰, 槓, 食糊, 自摸, 出銃, 流局, flowers and runes are made in the browser, so there are no files to license. Calls are spoken with the device's Cantonese voice if it has one (built).

---

## 9. Look and feel

Hong Kong neon at night around a green felt table. All tiles, rank logos and icons are original art, except the logo on the 筒 tiles (section 9.1). A mockup is approved before the full interface is built.

- **Rune cards** are tiles with an original animated picture for each rune, with a border colour for each type: A jade, B blue, C purple, D gold.
- **Synergy tracker** sits at the side as in TFT, showing 0/3, 3/3 and 4/4 progress for each player.

| Synergy | Table effect |
|---|---|
| 動物大都會 | Paw prints across the felt |
| 花花世界 | Falling petals, sideways flower tiles |
| 世界巡迴 | Passport stamps |
| The man the boy and him | Group-photo flash |
| 歌謠祭 | Stage lights and light sticks |

### 9.1 筒 tiles
- Each circle on 1筒 to 9筒 is replaced by the JFFT logo the owner supplied (the version without the Santa hat). 1筒 shows one large logo and 9筒 shows nine small ones, in the usual circle layout.
- The logo keeps its shape and colours. Only the grey background is removed.
- A small number in the tile corner keeps 6筒 to 9筒 readable on phones. It can be turned off in settings.
- The logo belongs to JFFT, so the file is kept in private storage like the other supplied media and never committed. Signed-in members see it.
- Original circle art is the fallback when the logo is unavailable, including on the public practice page before login exists (stages 1 and 2).

### 9.2 Accessibility and pages

**Accessibility:** a reduced-motion setting, suits that do not rely on colour alone, and full keyboard play on desktop.

**Player settings (built):** tap twice or once to discard, tap the table to discard the drawn tile (never when a win or 槓 is possible), the volumes above, spoken calls, 筒 numbers and language. They are saved on the device.

**Lobby:** a felt table where each function is a mahjong tile that opens a pop-out. On phones it has two pages, 開檯 and 資料; a computer shows both at once.

**Pages:** login/invite, lobby, room, table, rune pick, result, profile, builds, rune stats, rune ideas, leaderboard, settings, rules, credits.

---

## 10. Technical design

```
Browser (GitHub Pages)
  ├── Supabase: Google login, profiles, ranks, matches, stats, private media
  └── Cloudflare Worker
        ├── Matchmaker (Durable Object)
        └── Table (one Durable Object per match): rules engine, timers, bots
```

| Part | Choice |
|---|---|
| Language | TypeScript everywhere |
| Web | React + Vite, static build |
| Live server | Cloudflare Workers + SQLite Durable Objects with hibernating WebSockets |
| Data | Supabase Postgres with row-level security |
| Tests | Vitest for rules, Playwright for full games |

```
apps/web        website
apps/server     Cloudflare Worker
packages/engine rules, scoring, runes, bots (no network or browser code)
supabase/       database migrations and policies
docs/           this spec
private-media/  local only, never committed
```

### 10.1 Rules engine
- One pure function takes the current state and an action, and returns the new state and events. The same inputs always give the same result.
- Runes are separate modules that attach to fixed points: before draw, after draw, before discard, after discard, claim, scoring and payment.
- Every match can be replayed from its seed and action list, which makes bugs reproducible.

### 10.2 Fair play
- The server shuffles with secure randomness and checks every action.
- Each player receives only what they may see. Other hands, the wall and unrevealed picks are never sent.
- Only the server writes match results and rank.

### 10.3 Main data

| Table | Holds |
|---|---|
| `invites` | Code hash, creator, who used it |
| `profiles` | Name, icon, settings |
| `ranks` | Per ladder: tier, division, LP, MMR, shield |
| `matches`, `match_players` | Rules, room, length, points, place, LP change |
| `rune_offers` | Runes offered, rerolled and picked |
| `builds` | Saved builds |
| `rune_ideas`, `rune_votes` | Ideas and votes |

### 10.4 Free-plan limits
- **Cloudflare:** 100,000 Durable Object requests a day. Going over may cause errors until the next day (UTC).
- **Supabase:** 500 MB database and 1 GB files. The project pauses after about 7 idle days, and the owner then resumes it from the dashboard.
- Live play uses Cloudflare only, so Supabase's 200-connection limit does not apply to tables.

---

### 10.5 Moving the project
No project file contains an absolute path, so the folder can be moved to another computer. `start.cmd` runs the game from wherever the folder is, using the portable Node.js in `.tools/node` if it is there.

---

## 11. Bots
- One standard level: aims for a reachable 3番 hand, avoids dangerous discards late, and picks runes that suit its synergies.
- Bots see only what a human in that seat would see.
- Bots act after 0.6–1.8 seconds and pass 旋轉木馬 50% of the time.

---

## 12. Build stages

| Stage | Contents | Done when |
|---|---|---|
| 1. Rules and bots | Engine, scoring, table, mockup, practice mode, GitHub Pages | Every 番 pattern has tests, and 10,000 bot matches finish without errors and with points always totalling 2,000 |
| 2. Runes | 27 runes, 5 synergies, pick screen, balance run | Each rune, synergy tier and section 3.8 interaction has tests, and 10,000 Rune bot matches pass the same checks |
| 3. Online | Accounts, invites, Normal and Friends rooms, reconnect | Four devices finish a match, and network traffic shows no hidden tiles |
| 4. Community | Ranked, leaderboard, builds, stats, ideas, chat | LP tests pass, and stats match a hand-checked sample |
| 5. Polish | Music, clips, effects, English, credits | Runs smoothly on a mid-range phone, and every asset appears in the credits |

**Balance check in stage 2:** any rune whose bot win rate is above 32% or below 19% (25% is even) is flagged to the owner with a suggested change. Rules are not changed without approval.

---

## 13. Credits page
- States that this is an unofficial, non-commercial fan project, not endorsed by JFFT, any artist, club or person shown.
- Credits 符文麻雀王 by JFFLive/JFFT ([season 1](https://www.youtube.com/watch?v=eW2xlRiI71k), [season 2](https://www.youtube.com/watch?v=t-lxszh-n_Y)) for the rune ideas.
- Lists each song with artists and link: 想和你, 遲了悔改 and 阿修羅 (周殷廷), FB愛不完 (床哥 × Novel Fergus), 仙女座事故 (陳健安, 良少), 甕中之鱉 (Endy Chow) and 旋轉木馬 (ICHIBAN GIRLS; 黃淑蔓 and JFFT).
- Credits the logo on the 筒 tiles to JFFT.
- Lists the video sources, including 隆巴仔's highlight video for FIRM, and the [stream](https://www.youtube.com/live/gZbCY1qRJn4) behind the C4 photo.
- Lists rule sources, fonts, sounds, music and open-source software with their licences.
- Gives a contact for removal requests. The media settings file lets any item be switched off quickly.

---

## 14. Needed from the owner

| Item | Needed by |
|---|---|
| GitHub username: `aitest0728-lab` (checked 2026-12-23) | Stage 1 publishing |
| Permission to install Node.js (already given) | Stage 1 |
| Cloudflare and Supabase accounts, and Google login setup | Done, see [SETUP.md](SETUP.md) |
| Edited chat lines and voice recordings | Stage 4 |
| Five song files, if replacing YouTube clips | Stage 5 |
| 游學修's OK to use the photo | Stage 5 |
| 花姐's OK to appear in the game | Stage 3 |
| JFFT's OK to use their logo on the 筒 tiles | Stage 3 |

---

## 15. Defaults to check

These were not discussed. Silence means they stay.

1. Play to the last wall tile, with no reserved dead wall.
2. 截糊: only one winner per discard.
3. 十三么 may rob a 暗槓.
4. No 包牌.
5. Points ties go to the earlier dealer.
6. Friends-room options, including 半銃.
7. 20-second turns with 5 spare seconds a hand.
8. An absent Ranked player takes last-place LP.
9. 宗師 at 200 LP and 菁英 at 500 LP.
10. D6 is lost if the player scores under 60%, and the use is spent.
11. 我要挑你機 also applies to SIUUUUU, 跟尾狗, 旋轉木馬 and 連敗節奏 payments.
