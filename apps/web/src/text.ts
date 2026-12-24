import type { Pattern, PatternId, RuneId } from '@rmk/engine'
import { RUNE_TEXT } from './runeText.ts'

export type Lang = 'zh' | 'en'
type Pair = readonly [zh: string, en: string]

const TEXT = {
  title: ['符文麻雀王', 'Runes Mahjong King'],
  tagline: ['港式麻雀 · 三番起糊 · 十番封頂', 'Hong Kong mahjong · 3番 to win · 10番 cap'],
  classic: ['傳統', 'Classic'], classicNote: ['港式規則', 'Hong Kong rules'], runeMode: ['符文麻雀王', 'Rune King'], runeNote: ['27個符文', '27 runes'],
  runeBook: ['符文圖鑑', 'Rune book'], synergies: ['羈絆', 'Synergies'], noSynergy: ['冇羈絆', 'No synergy'],
  pickRune: ['揀符文', 'Pick a rune'], reroll: ['換過三個', 'Reroll'], pickTarget: ['指邊個做老虎？', 'Who is your tiger?'], back: ['返去', 'Back'],
  privateGame: ['私人麻雀枱 · 憑邀請碼入場', 'A private table · invitation only'], signIn: ['用 Google 登入', 'Sign in with Google'], signOut: ['登出', 'Sign out'], offline: ['連唔到線，等陣再試', 'Could not connect. Please try again.'],
  connecting: ['連線中…', 'Connecting…'], reconnecting: ['斷咗線，重新連接緊…', 'Connection lost. Reconnecting…'],
  inviteTitle: ['輸入邀請碼', 'Enter your invite code'], inviteCode: ['邀請碼', 'Invite code'], nickname: ['花名', 'Nickname'], chooseIcon: ['揀頭像', 'Icon'], join: ['入場', 'Join'],
  badCode: ['邀請碼唔啱、用咗或者過咗期', 'That code is wrong, used or expired.'], badName: ['花名要2至12個字，唔可以用特別符號', 'Use 2 to 12 characters, without special symbols.'],
  editProfile: ['改花名同頭像', 'Edit profile'], save: ['儲存', 'Save'], quickMatch: ['快速配對', 'Quick match'], finding: ['搵緊枱友…', 'Finding players…'], botsIn: ['{n}秒後由電腦補位', 'Bots join in {n}s'],
  makeRoom: ['開房同朋友玩', 'Room with friends'], roomCode: ['房間碼', 'Room code'], enter: ['入房', 'Enter'], badRoom: ['房間碼有6個字', 'Room codes have 6 characters.'],
  makeInvite: ['整邀請碼', 'Make an invite code'], inviteReady: ['30日內有效，只可以用一次：', 'Works once, for 30 days:'], copy: ['複製', 'Copy'], copyLink: ['複製連結', 'Copy link'], copied: ['複製咗！', 'Copied!'],
  friendsRoom: ['朋友房', 'Friends room'], table: ['麻雀枱', 'Table'], host: ['房主', 'Host'], away: ['離線', 'Away'], botSeat: ['電腦補位', 'Bot'], emptySeat: ['等人入座…', 'Waiting…'], waitHost: ['等房主開檯…', 'Waiting for the host…'],
  minFaan: ['起糊番數', 'Minimum 番'], min1: ['1番起', 'Min 1番'], min3: ['3番起', 'Min 3番'], min5: ['5番起', 'Min 5番'], payment: ['出銃', 'Payment'], fullPay: ['全銃', 'Discarder pays all'], halfPay: ['半銃', 'Shared payment'],
  turnTime: ['每回合時間', 'Turn time'], bots: ['電腦', 'Bots'], withBots: ['電腦補位', 'Fill with bots'], noBots: ['真人先開', 'People only'],
  roomFull: ['呢間房滿咗', 'This room is full'], roomStarted: ['呢間房已經開咗波', 'This match has already started'], roomGone: ['搵唔到呢間房', 'Room not found'], roomElsewhere: ['你喺第二個視窗開咗呢間房', 'You opened this room somewhere else'],
  myStats: ['我嘅戰績', 'My stats'], unranked: ['未定級', 'Unranked'], winRate: ['食糊率', 'Win rate'], firstRate: ['第一率', '1st place'], selfDrawRate: ['自摸率', 'Self-draw'], dealInRate: ['出銃率', 'Deal-in'],
  averagePlace: ['平均名次', 'Average place'], bestFaan: ['最高番數', 'Best hand'], matches: ['場數', 'Matches'], ofHands: ['{b}鋪食{a}鋪', '{a} of {b} hands'], ofMatches: ['{b}場贏{a}場', '{a} of {b} matches'], ofWins: ['佔食糊次數', 'of wins'], times: ['{n}次', '{n}×'],
  places: ['名次', 'Finishing places'], first: ['第一', '1st'], second: ['第二', '2nd'], third: ['第三', '3rd'], fourth: ['第四', '4th'], winTypes: ['食過嘅糊', 'Types of 糊 won'], favouriteWins: ['最常食', 'Most frequent wins'], favouriteRunes: ['最常揀嘅符文', 'Favourite runes'], recentMatches: ['最近對局', 'Recent matches'],
  noMatches: ['未有對局紀錄，開返檯先啦！', 'No matches yet. Time to play!'], noWins: ['未食過糊', 'No wins yet'], profileOf: ['睇戰績：', 'Profile:'], botProfile: ['電腦玩家，冇戰績紀錄。', 'A bot. No record is kept.'],
  extraNote: ['隻糊本身要夠起糊番數。日本麻雀、二四六、為食貓、仙女座事故同小野六花加嘅番係額外，唔計入起糊；柒少陣係一種糊，照計。', 'The hand itself must reach the minimum. 番 from Japanese Mahjong, Two Four Six, Greedy Cat, Andromeda Crush and Six Flowers are extra and do not count towards it. Small Formation is a hand type, so it does.'], handOnly: ['牌型', 'Hand'], runeExtra: ['符文額外', 'Rune extra'],
  tabPlay: ['開檯', 'Play'], tabMore: ['資料', 'More'], joinRoom: ['入朋友間房', 'Join a room'], inviteFriend: ['請朋友入會', 'Invite a friend'], gameType: ['玩法', 'Game type'], gameLength: ['長度', 'Length'],
  quickNote: ['同其他會員玩，唔夠人就電腦補位', 'Play other members. Bots fill any empty seats.'], roomNote: ['開咗房就可以將連結傳畀朋友', 'Open a room, then send the link to your friends.'], practiceNote: ['同三個電腦玩，唔計戰績', 'Three bots. It does not count in your stats.'], joinNote: ['輸入朋友畀你嘅6個字', 'Type the 6 characters your friend sent you.'],
  inviteNote: ['每個朋友要一個邀請碼先入到嚟', 'Each friend needs their own code to join.'], findPlayers: ['搵枱友', 'Find players'], openRoom: ['開房', 'Open room'], anotherInvite: ['再整一個', 'Make another'],
  songsOn: ['開啟歌曲', 'Turn on songs'], tapVideo: ['撳影片嘅播放掣一次，之後啲歌就會自動播', 'Tap the play button on the video once. After that, songs start by themselves.'],
  myMusic: ['我嘅音樂', 'My music'], musicVolume: ['音樂音量', 'Music volume'], addMusic: ['加歌', 'Add songs'], adding: ['加緊…', 'Adding…'], playSong: ['播放', 'Play'], pauseSong: ['暫停', 'Pause'], removeSong: ['移除', 'Remove'],
  musicNote: ['喺呢部機揀歌，打牌嗰陣播。淨係存喺呢部機，得你自己聽到。', 'Pick songs from this device to play during matches. They stay on this device, and only you hear them.'],
  musicBadFile: ['呢個檔案播唔到。請用MP3、M4A或者WAV。', 'That file cannot be played. Use MP3, M4A or WAV.'], musicTooBig: ['檔案太大，每首最多40MB', 'That file is too big. The limit is 40 MB a song.'], musicFull: ['最多20首', 'The limit is 20 songs.'], musicNoRoom: ['呢部機唔夠位，或者瀏覽器唔畀儲存', 'This device has no room, or the browser does not allow saving.'],
  chat: ['講嘢', 'Say something'], chatJfft: ['JFFT口吻', 'JFFT style'], mute: ['唔想聽佢講嘢', 'Mute this player'], unmute: ['聽返佢講嘢', 'Unmute this player'],
  ranked: ['排位賽', 'Ranked'], leaderboard: ['排行榜', 'Leaderboard'], noRanked: ['未有人打過排位賽', 'Nobody has played ranked yet.'], playedMatches: ['{n}場', '{n} matches'],
  rankedNote: ['四個真人先開檯，東風，贏輸都計LP', 'Four real players, East only. Every match counts for LP.'], needFour: ['等齊四個真人就開檯', 'Starts when four real players are here.'], rankedDone: ['呢場排位賽已經打完', 'This ranked match is over.'],
  noShow: ['有人冇入座，呢張檯取消咗。冇人扣分，請再配對', 'Someone did not sit down, so the table was cancelled. Nobody lost LP. Please queue again.'], countingLp: ['計緊LP…', 'Working out LP…'], promoted: ['升級喇！', 'New tier!'], movedUp: ['升咗段', 'Division up'], movedDown: ['跌咗段', 'Division down'],
  leaveRanked: ['電腦會幫你打住先。完場嗰陣你仲未返嚟，就當第四名計LP。', 'A bot plays for you. If you are still away at the end, you get last-place LP.'],
  umbrella: ['花姐出手頂住！', '花姐 steps in!'], settings: ['設定', 'Settings'], discarding: ['打牌方式', 'Discarding'], sound: ['聲音', 'Sound'], display: ['顯示', 'Display'],
  tapTwice: ['撳兩下', 'Tap twice'], tapTwiceNote: ['第一下揀牌，第二下打出', 'First tap picks, second discards'], tapOnce: ['撳一下', 'Tap once'], tapOnceNote: ['一撳即刻打出', 'Discards at once'],
  tapTable: ['撳枱面打出摸到嘅牌', 'Tap the table to discard the drawn tile'], tapTableNote: ['食得糊或者槓得嗰陣唔會打出', 'Never when you could win or kong'],
  songVolume: ['符文歌曲', 'Rune songs'], clipVolume: ['符文短片', 'Rune clips'], effectVolume: ['音效', 'Sound effects'], off: ['熄', 'Off'],
  voice: ['讀出「上、碰、槓、食糊」', 'Say 上, 碰, 槓 and 食糊 aloud'], noVoice: ['呢部機未有廣東話語音', 'This device has no Cantonese voice'],
  language: ['語言', 'Language'], reset: ['還原預設', 'Reset'], done: ['搞掂', 'Done'], hintOnce: ['撳一下即刻打出', 'One tap discards'],
  backToRoom: ['返房間', 'Back to room'], use: ['發動', 'Use'], skip: ['跳過', 'Skip'], cancel: ['取消', 'Cancel'], confirm: ['確定', 'Confirm'], ask: ['有得用時問我', 'Ask me when it can be used'], chooseTiles: ['揀牌', 'Choose tiles'],
  firm: ['咁撚FIRM！', 'So FIRM!'], refuse: ['唔好！', 'No!'], undo: ['遲了悔改', 'Take it back'], steal: ['搶莊', 'Steal the deal'], stealAsk: ['今鋪搶莊？', 'Deal this hand yourself?'],
  peek: ['花心蘿蔔', 'Peek'], take: ['攞走', 'Take'], leaveIt: ['唔要', 'Leave it'], snatch: ['阿修攞', 'Grab it'], takeFlower: ['採花', 'Take flower'],
  give3: ['俾3隻牌對家', 'Give 3 tiles to the dealer opposite'], give1: ['還一隻牌去牌尾', 'Return 1 tile to the wall'],
  swapHint: ['揀3隻牌同對家換', 'Choose 3 tiles to swap'], revealHint: ['揀2隻牌打開', 'Choose 2 tiles to show'], emigrateHint: ['順序揀3隻：下家、對家、上家', 'Choose 3 in order: next, opposite, previous'], snatchHint: ['揀1隻牌頂替', 'Choose 1 tile to leave'],
  banned: ['禁', 'No'], frozen: ['停', 'Frozen'], paid: ['實收', 'Paid as'], comeback: ['連敗節奏：每家俾42分', 'Losing Streak: everyone pays 42'], waiting: ['等緊其他人…', 'Waiting for the others…'],
  practice: ['同電腦開檯', 'Play against bots'],
  east: ['東風', 'East only'], half: ['半莊', 'East + South'],
  eastNote: ['四個莊', '4 dealers'], halfNote: ['八個莊', '8 dealers'],
  start: ['開檯', 'Start'], faanTable: ['番數表', 'Scoring table'], close: ['閂', 'Close'],
  numbers: ['筒子細字', 'Dot numbers'],
  chow: ['上', 'Chow'], pong: ['碰', 'Pong'], kong: ['槓', 'Kong'], win: ['食糊', 'Win'], selfWin: ['自摸', 'Win'],
  flowerWin: ['花糊', 'Flower win'], pass: ['過', 'Pass'], discard: ['打出', 'Discard'],
  you: ['你', 'You'], dealer: ['莊', 'D'], wall: ['剩', 'Left'],
  drawn: ['流局', 'Drawn hand'], drawnNote: ['摸晒都冇人食糊，過莊。', 'The wall ran out. The deal passes.'],
  discardedBy: ['出銃', 'discarded'], allPay: ['三家俾', 'all three pay'],
  next: ['下一鋪', 'Next hand'], result: ['睇結果', 'See result'], again: ['再嚟一場', 'Play again'], home: ['返主頁', 'Home'],
  finalTitle: ['完場', 'Final result'], rotate: ['打橫部電話先打到牌', 'Turn your phone sideways to play'],
  leave: ['離開', 'Leave'], leaveAsk: ['離開呢場？進度唔會保留。', 'Leave this match? Progress is not kept.'],
  yourTurn: ['到你打', 'Your turn'], choose: ['要唔要？', 'Claim it?'], faan: ['番', '番'], points: ['分', 'pts'],
  hint: ['撳一下揀牌，再撳一下打出', 'Tap a tile to pick it, tap again to discard'],
} satisfies Record<string, Pair>

export type TextKey = keyof typeof TEXT
export const translate = (lang: Lang) => (key: TextKey): string => TEXT[key][lang === 'zh' ? 0 : 1]

export const PATTERNS: Record<PatternId, Pair> = {
  allChows: ['平糊', 'All chows'], selfDraw: ['自摸', 'Self-draw'], concealed: ['門前清', 'Concealed hand'], noFlowers: ['無花', 'No flowers'],
  seatFlower: ['正花', 'Seat flower'], flowerSet: ['一台花', 'Flower set'], dragon: ['番子（中發白）', 'Dragon triplet'],
  seatWind: ['位風', 'Seat wind'], roundWind: ['場風', 'Round wind'], robKong: ['搶槓', 'Robbing a kong'], lastTile: ['海底撈月', 'Last tile'],
  kongDraw: ['槓上開花', 'Win after a kong'], mixedTerminals: ['花么九', 'Terminals and honours'], allPongs: ['對對糊', 'All pongs'],
  halfFlush: ['混一色', 'Half flush'], fullFlush: ['清一色', 'Full flush'], smallDragons: ['小三元', 'Small three dragons'], bigDragons: ['大三元', 'Big three dragons'],
  smallWinds: ['小四喜', 'Small four winds'], bigWinds: ['大四喜', 'Big four winds'], allHonours: ['字一色', 'All honours'], allTerminals: ['清么九', 'All terminals'],
  nineGates: ['九子連環', 'Nine gates'], thirteenOrphans: ['十三么', 'Thirteen orphans'], fourConcealedPongs: ['四暗刻', 'Four concealed pongs'],
  fourKongs: ['十八羅漢', 'Four kongs'], heavenly: ['天糊', 'Heavenly hand'], earthly: ['地糊', 'Earthly hand'],
  sevenFlowers: ['花糊', 'Seven flowers'], eightFlowers: ['八仙過海', 'Eight flowers'],
}
export const patternName = (id: Pattern['id'], lang: Lang): string => pick(id in PATTERNS ? PATTERNS[id as PatternId] : RUNE_TEXT[id as RuneId].name, lang)
export const FAAN_ROWS: { faan: number; ids: PatternId[] }[] = [
  { faan: 1, ids: ['allChows', 'selfDraw', 'concealed', 'noFlowers', 'seatFlower', 'dragon', 'seatWind', 'roundWind', 'robKong', 'lastTile', 'kongDraw', 'mixedTerminals'] },
  { faan: 2, ids: ['flowerSet'] },
  { faan: 3, ids: ['allPongs', 'halfFlush', 'sevenFlowers'] },
  { faan: 5, ids: ['smallDragons'] }, { faan: 6, ids: ['smallWinds'] }, { faan: 7, ids: ['fullFlush'] }, { faan: 8, ids: ['bigDragons'] },
  { faan: 10, ids: ['bigWinds', 'allHonours', 'allTerminals', 'nineGates', 'thirteenOrphans', 'fourConcealedPongs', 'fourKongs', 'heavenly', 'earthly', 'eightFlowers'] },
]
export const pick = (pair: Pair, lang: Lang) => pair[lang === 'zh' ? 0 : 1]

export const WINDS: Pair[] = [['東', 'E'], ['南', 'S'], ['西', 'W'], ['北', 'N']]
const NUM = [...'一二三四五六七八九']
const HONOUR_NAMES: Pair[] = [['東', 'East'], ['南', 'South'], ['西', 'West'], ['北', 'North'], ['紅中', 'Red dragon'], ['發財', 'Green dragon'], ['白板', 'White dragon']]
const FLOWER_NAMES = [...'春夏秋冬梅蘭菊竹']
export function tileName(kind: number, lang: Lang): string {
  if (kind >= 34) return FLOWER_NAMES[kind - 34]
  if (kind >= 27) return pick(HONOUR_NAMES[kind - 27], lang)
  const suit = Math.floor(kind / 9)
  return lang === 'zh' ? NUM[kind % 9] + '筒索萬'[suit] : `${(kind % 9) + 1} ${['dots', 'bamboo', 'characters'][suit]}`
}
export const BOT_NAMES: Pair[] = [['你', 'You'], ['阿檸', 'Lemon'], ['奶茶仔', 'Milk Tea'], ['叉燒包', 'Char Siu Bao']]
