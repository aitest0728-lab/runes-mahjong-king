import { useEffect, useRef, useState } from 'react'
import { CAROUSEL_PASS } from '@rmk/engine'
import { hitNote, RIDE_NOTES, RIDE_SECONDS, rideScore } from './ride.ts'
import type { Lang } from './text.ts'

/** Seconds a horse takes to cross to the ring. */
const TRAVEL = 1.7

/** `startedAt` is when the song began (from performance.now()), or null while it is still loading. */
export function Carousel({ lang, startedAt, onDone }: { lang: Lang; startedAt: number | null; onDone: (score: number) => void }) {
  const [now, setNow] = useState(-1)
  const [score, setScore] = useState<number | null>(null)
  const [spark, setSpark] = useState<{ good: boolean; id: number } | null>(null)
  const start = useRef(0)
  const taps = useRef<number[]>([])
  const taken = useRef(new Set<number>())
  const zh = lang === 'zh'

  useEffect(() => {
    if (startedAt === null) return
    start.current = startedAt
    let frame = 0
    const tick = () => {
      const seconds = (performance.now() - start.current) / 1000
      setNow(seconds)
      if (seconds >= RIDE_SECONDS) setScore(rideScore(taps.current))
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [startedAt])

  const tap = () => {
    if (score !== null || startedAt === null) return
    const at = (performance.now() - start.current) / 1000
    if (at < 0.8) return
    taps.current.push(at)
    const note = hitNote(at, taken.current)
    if (note >= 0) taken.current.add(note)
    setSpark({ good: note >= 0, id: at })
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); tap() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const passed = score !== null && score >= CAROUSEL_PASS
  return (
    <div className="overlay inner carousel" onPointerDown={tap}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label={zh ? '旋轉木馬挑戰' : 'Merry-go-round challenge'}>
        <h2>{zh ? '旋轉木馬挑戰' : 'Merry-go-round challenge'}</h2>
        <p>{zh ? `木馬入圈嗰下撳畫面或者空白鍵，${CAROUSEL_PASS}分過關` : `Tap or press space as each horse reaches the ring. ${CAROUSEL_PASS} to pass`}</p>
        <div className="rail">
          <span key={spark?.id ?? 0} className={`ring ${spark ? (spark.good ? 'good' : 'bad') : ''}`} />
          {startedAt === null && <strong className="soon">{zh ? '音樂準備中…' : 'Getting the music ready…'}</strong>}
          {score === null && RIDE_NOTES.map((note, i) => {
            const left = (note - now) / TRAVEL
            if (left > 1 || left < -0.12 || taken.current.has(i)) return null
            return <span key={i} className="horse" style={{ left: `${14 + left * 84}%`, top: `${50 + Math.sin(note * 5 + now * 6) * 9}%` }}><Horse hue={i * 47} /></span>
          })}
        </div>
        {score === null
          ? <div className="bar"><i style={{ width: `${Math.max(0, Math.min(1, now / RIDE_SECONDS)) * 100}%` }} /></div>
          : <><p className={`big ${passed ? '' : 'failed'}`}>{score}<small>{zh ? '分' : ' pts'}</small></p>
            <button className="primary" autoFocus onClick={() => onDone(score)}>{passed ? (zh ? '過關！抽東' : 'Passed! Draw East') : (zh ? '差少少，繼續' : 'Not quite, carry on')}</button></>}
      </section>
    </div>
  )
}

const Horse = ({ hue }: { hue: number }) => (
  <svg viewBox="0 0 64 72" aria-hidden="true">
    <path d="M32 0V72" stroke="#ffc552" strokeWidth="3" />
    <path d="M10 44C12 30 24 30 34 30C38 20 44 14 52 14L58 22L50 26C50 36 48 42 44 46L50 58L45 60L36 48H24L18 60L13 58L17 46C13 48 10 52 8 56C6 52 8 47 10 44Z" fill="#fff6ea" />
    <path d="M24 30H38L36 40H26Z" fill={`hsl(${hue} 85% 58%)`} />
    <path d="M40 16C36 20 35 26 36 30L44 18Z" fill={`hsl(${hue + 60} 80% 55%)`} />
  </svg>
)
