import { useEffect, useState } from 'react'
import type { Settings } from '@rmk/protocol'
import type { Account } from './account.ts'
import { PlayerIcon } from './icons.tsx'
import { Choice } from './pages.tsx'
import { RankLogo } from './RankLogo.tsx'
import { rankName, rankOf } from './ranks.ts'
import { translate } from './text.ts'
import type { Lang } from './text.ts'

export interface Standing { id: string; name: string; icon: string; points: number; matches: number }

/** The best 50 players on each ladder. */
export function Leaderboard({ account, lang, onPlayer }: { account: Account; lang: Lang; onPlayer: (id: string) => void }) {
  const t = translate(lang)
  const [mode, setMode] = useState<Settings['mode']>('rune')
  const [list, setList] = useState<Standing[] | null | 'loading'>('loading')
  const { standings } = account
  useEffect(() => {
    let current = true
    setList('loading')
    void standings(mode).then((found) => { if (current) setList(found) })
    return () => { current = false }
  }, [mode, standings])
  return (
    <>
      <h2>{t('leaderboard')}</h2>
      <Choice label={t('gameType')} value={mode} onChange={setMode} options={[['rune', t('runeMode')], ['normal', t('classic')]]} />
      {list === 'loading' ? <p className="tagline">{t('connecting')}</p> : list === null ? <p className="problem">{t('offline')}</p> : list.length === 0 ? <p className="tagline">{t('noRanked')}</p> : (
        <ol className="standings">{list.map((p, i) => (
          <li key={p.id} className={p.id === account.profile?.id ? 'me' : ''}>
            <button onClick={() => onPlayer(p.id)}><i>{i + 1}</i><PlayerIcon id={p.icon} /><b>{p.name}</b><span>{rankName(p.points, lang)}<small>{rankOf(p.points).lp} LP · {t('playedMatches').replace('{n}', String(p.matches))}</small></span><RankLogo points={p.points} size={44} /></button>
          </li>
        ))}</ol>
      )}
    </>
  )
}
