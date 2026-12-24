import type { RuneId, SynergyId } from '@rmk/engine'

type Pair = readonly [zh: string, en: string]
interface RuneInfo { name: Pair; rule: Pair }
const r = (zh: string, en: string, ruleZh: string, ruleEn: string): RuneInfo => ({ name: [zh, en], rule: [ruleZh, ruleEn] })

export const RUNE_TEXT: Record<RuneId, RuneInfo> = {
  A1: r('跟尾狗', 'Tail Dog', '跟上家打同一隻牌，上家即俾你1番（2分）。每局2次。', 'Discard the same tile as the player before you, and they pay you 2 points. Twice a hand.'),
  A2: r('花心蘿蔔', 'Flower Peeker', '任何人摸牌前，打出一隻花睇下一隻牌。啱就攞走再打一隻，唔啱就留返。', 'Before anyone draws, spend a flower to see the next tile. Take it and discard, or leave it.'),
  A3: r('日本麻雀', 'Japanese Mahjong', '食糊牌型冇一九，+1番。', 'Win without any 1s or 9s for +1番.'),
  A4: r('上和你', 'Chow With You', '每局可以上對家嘅牌1次。', 'Once a hand, chow from the player opposite.'),
  A5: r('二四六', 'Two Four Six', '食糊牌入面每有一組2、4、6（筒索萬都計），+1番。', '+1番 for each set of 2, 4 and 6 in a winning hand, in any suits.'),
  A6: r('FB愛', 'FB Love', '碰完5秒內嗌「咁撚FIRM」，打完牌可以再摸再打多一次。', 'After a pong, shout within 5 seconds. After discarding, draw and discard again.'),
  A7: r('柒少陣', 'Small Formation', '可以食1順子＋4對＋1刻子。門清4番，唔門清3番。', 'You may win with 1 chow, 4 pairs and 1 triplet: 4番 concealed, 3番 open.'),
  B1: r('為食貓', 'Greedy Cat', '連續食糊，今鋪+2番。', '+2番 if you also won the previous hand.'),
  B2: r('河北採花', 'Flower Thief', '打出北，可以攞其他人一隻花。', 'Discard a North to take one flower from an opponent.'),
  B3: r('美國麻雀俠', 'American Swap', '做莊未打牌前，同對家互換3隻牌，最多3次。', 'As dealer, before discarding, swap 3 tiles with the player opposite, up to 3 times.'),
  B4: r('遲了悔改', 'Take It Back', '每場1次，收返啱啱打出或者上／碰嘅牌。出咗銃就唔得。', 'Once a match, take back your last discard, chow or pong. Not once someone wins on it.'),
  B5: r('連敗節奏', 'Losing Streak', '一圈內出銃3次，每家俾你42分。', 'After dealing in 3 times in a round, each opponent pays you 42.'),
  B6: r('仙女座事故', 'Andromeda Crush', '未打牌前打開兩隻牌，呢兩隻唔可以打出，食糊+1番。', 'Before discarding, show two tiles. They are locked, and winning gives +1番.'),
  C1: r('指老虎', 'Point at the Tiger', '指定一位玩家，你出銃俾佢，番數減半。', 'Choose an opponent. When you deal into them, the 番 is halved.'),
  C2: r('花遮', 'Flower Umbrella', '出銃時，手上每有一隻花減1番，最少1番。', 'When you deal in, each flower you hold cuts 1番, to a minimum of 1.'),
  C3: r('印度麻雀', 'Indian Refusal', '每局第一次被人上／碰，可以嗌「唔好」取消。', 'The first time each hand someone chows or pongs your discard, you may cancel it.'),
  C4: r('阿修攞', 'The Grabber', '每局1次，攞走啱啱打出嘅牌，用自己一隻牌頂替。', 'Once a hand, take the latest discard and leave one of your tiles in its place.'),
  C5: r('不了', 'No Thanks', '每局1次，將啱摸嘅牌放返牌尾，再摸過。', 'Once a hand, put the tile you drew at the end of the wall and draw again.'),
  C6: r('甕中之鱉', 'Turtle in a Jar', '做莊未打牌前，禁筒、索或萬其中一款。其他三家有嗰款牌就食唔到糊。', 'As dealer, before discarding, ban a suit. Opponents cannot win holding any tile of it.'),
  C7: r('SIUUUUU', 'SIUUUUU', '每場1次，摸牌後直接當自摸4番，即刻完局。', 'Once a match, after drawing, end the hand at once as a 4番 self-draw.'),
  D1: r('超陰鼠', 'Sneaky Mouse', '第二個食糊時，喺牌尾開兩隻牌，有食糊牌嘅隔籬牌就減1番。', 'When another player wins, two tiles are shown from the wall. A neighbour of the winning tile costs them 1番.'),
  D2: r('小野六花', 'Six Flowers', '有6隻花食糊，+7番。', 'Win with 6 flowers for +7番.'),
  D3: r('歐洲麻雀', 'Emigration', '做莊時1次，派3隻牌俾3家，佢哋各還一隻去牌尾，你再摸3隻。', 'Once a hand as dealer, give one tile to each opponent. Each returns one to the wall and you draw 3.'),
  D4: r('Market停', 'Market Freeze', '冚牌5回合，淨係可以食糊，唔使俾自摸錢，其他效果都唔關你事。', 'Skip 5 turns. You can only win, and you do not pay for self-draws or rune effects.'),
  D5: r('白搭牌', 'Wild Dragon', '做莊時，紅中當百搭。', 'As dealer, Red Dragons are wild.'),
  D6: r('旋轉木馬', 'Merry-go-round', '每場1次，過到木馬挑戰，抽中東嘅一家俾你6番（32分）。', 'Once a match, pass the rhythm challenge and the opponent who draws East pays you 32.'),
  D7: r('我要挑你機', 'I Challenge You', '同莊家之間輸贏都計雙倍；自己做莊食糊計3倍。', 'Points won from or lost to the dealer double. As dealer, your wins pay triple.'),
}

interface SynergyInfo { glyph: string; name: Pair; three: Pair; four: Pair }
export const SYNERGY_TEXT: Record<SynergyId, SynergyInfo> = {
  animals: { glyph: '獸', name: ['動物大都會', 'Zootropolis'], three: ['跟尾狗由收1番變2番', 'Tail Dog collects 4 points'], four: ['百獸之王：指老虎對三家都有效', 'Point at the Tiger covers all opponents'] },
  flowers: { glyph: '花', name: ['花花世界', 'Flower World'], three: ['後補花當2隻花，打橫放', 'Flowers drawn after the deal count as 2'], four: ['百花齊放：花心蘿蔔睇2隻牌', 'Flower Peeker shows 2 tiles'] },
  world: { glyph: '旅', name: ['世界巡迴', 'World Tour'], three: ['日本麻雀多1番', 'Japanese Mahjong gives +2番'], four: ['環球護照：美國同歐洲麻雀唔做莊都用得', 'American Swap and Emigration work without dealing'] },
  trio: { glyph: '人', name: ['The man the boy and him', 'The man the boy and him'], three: ['上和你、遲了悔改各多1次', 'Chow With You and Take It Back get 1 more use'], four: ['全員集合：阿修攞每局2次', 'The Grabber works twice a hand'] },
  songs: { glyph: '歌', name: ['歌謠祭', 'Song Festival'], three: ['每場可以搶一次莊', 'Once a match, take the dealer seat for a hand'], four: ['安歌：一個歌曲符文可以用多次', 'Encore: reuse one song rune'] },
}
