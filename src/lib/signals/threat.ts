import { clamp } from '@/lib/signals/indicators'
import type { NewsItem, Reason, SignalReading } from '@/lib/signals/types'

export type ThreatFlag = {
  points: number
  label: string
  tone: 'good' | 'bad' | 'warn'
  detail: string
}

export type ThreatLevel = 'Clear' | 'Watch' | 'Elevated' | 'Critical'

export type ThreatReport = {
  score: number
  level: ThreatLevel
  flags: ThreatFlag[]
  scanned: number
  newsAvailable: boolean
}

const SECURITY =
  /\b(hack(?:ed|ing)?|exploit(?:ed)?|breach(?:ed)?|stolen|theft|drain(?:ed|er)?|compromis(?:ed|e)|withdrawals?\s+(?:paused|halted|suspended|frozen)|deposits?\s+(?:paused|halted|suspended|frozen)|hot\s*wallet|wallet\s+exploit|ransomware|malware|phishing|private\s+key|seed\s+phrase|security\s+incident|emergency\s+patch|critical\s+vulnerability|double\s+spend|51%\s*attack)\b/i

const EXCHANGE =
  /\b(exchange|binance|kraken|coinbase|kucoin|okx|gate\.io|htx|mexc|poloniex|bitfinex|bybit|withdrawals?|deposits?|hot\s*wallet)\b/i

function levelFor(score: number): ThreatLevel {
  if (score >= 75) return 'Critical'
  if (score >= 50) return 'Elevated'
  if (score >= 25) return 'Watch'
  return 'Clear'
}

export function buildThreat(input: {
  reading: Pick<SignalReading, 'vol' | 'volumeRank' | 'change24h' | 'change7d'> | null
  news: NewsItem[]
  /** pending: the feed has not returned yet, so do not treat silence as a failure. */
  newsState: 'pending' | 'ready' | 'down'
  stale: boolean
}): ThreatReport {
  const flags: ThreatFlag[] = []
  const add = (points: number, label: string, tone: ThreatFlag['tone'], detail: string) => {
    flags.push({ points: clamp(points, 0, 40), label, tone, detail })
  }

  const reading = input.reading
  if (reading) {
    if (reading.vol > 10) add(18, 'Volatility is unusually wide', 'warn', `30-bar sigma is ${reading.vol.toFixed(2)}%.`)
    else if (reading.vol > 7) add(8, 'Volatility is elevated', 'warn', `30-bar sigma is ${reading.vol.toFixed(2)}%.`)
    if (reading.volumeRank !== null && reading.volumeRank > 88 && Math.abs(reading.change24h) > 4) {
      add(16, 'Volume and price jumped together', 'warn', `Volume percentile ${reading.volumeRank.toFixed(0)} with a 24h move of ${reading.change24h.toFixed(2)}%.`)
    }
    if (reading.change24h < -8) add(20, 'Sharp one-day drop', 'bad', `24h move is ${reading.change24h.toFixed(2)}%.`)
    else if (reading.change24h < -5) add(10, 'One-day drop', 'warn', `24h move is ${reading.change24h.toFixed(2)}%.`)
    if (reading.change7d < -18) add(16, 'Deep week', 'bad', `7-day move is ${reading.change7d.toFixed(2)}%.`)
    if (input.stale) add(10, 'Market reading is stale', 'warn', 'The price source did not refresh, so this watch is looking at an older save.')
  }

  const items = input.news.slice(0, 40).map(item => ({
    ...item,
    text: `${item.title} ${item.summary} ${item.source}`.replace(/\s+/g, ' ').slice(0, 600)
  }))
  const matches = items.filter(item => SECURITY.test(item.text))
  const severe = matches.filter(item => EXCHANGE.test(item.text))
  if (severe.length) {
    add(38, 'Headline names an exchange or a wallet incident', 'bad', severe[0]?.title || 'A security headline matched.')
  } else if (matches.length) {
    add(24, 'Headline uses security-incident language', 'warn', matches[0]?.title || 'A security headline matched.')
  }

  if (input.newsState === 'down') {
    add(8, 'News feeds did not load', 'warn', 'No headlines were scanned. A clear level would be a guess, so this stays a caution.')
  }

  const score = clamp(
    Math.round(flags.reduce((sum, flag) => sum + flag.points, 0)),
    0,
    100
  )
  return {
    score,
    level: levelFor(score),
    flags: flags.sort((a, b) => b.points - a.points).slice(0, 6),
    scanned: input.newsState === 'ready' ? items.length : 0,
    newsAvailable: input.newsState === 'ready'
  }
}

/** A threat can block a buy or lower confidence. It does not rewrite the market score. */
export function applyThreat(reading: SignalReading, threat: ThreatReport): SignalReading {
  if (threat.score >= 75 && reading.signal === 'BUY') {
    const reason: Reason = {
      points: 0,
      tone: 'bad',
      label: 'Threat watch blocks a buy',
      detail: 'Headlines or the market stats are in the critical band, so the call stays hold. The market score is unchanged.'
    }
    return { ...reading, signal: 'HOLD', confidence: clamp(reading.confidence - 22, 8, 90), reasons: [reason, ...reading.reasons] }
  }
  if (threat.score >= 50) {
    const reason: Reason = {
      points: 0,
      tone: 'warn',
      label: 'Threat watch lowers confidence',
      detail: 'An elevated headline or market flag is active. Confidence drops. The market score is unchanged.'
    }
    return { ...reading, confidence: clamp(reading.confidence - 12, 8, 90), reasons: [reason, ...reading.reasons] }
  }
  return reading
}
