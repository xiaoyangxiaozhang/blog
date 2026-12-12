import type { RecruitmentItem } from '@/api/recruitment'

export interface Deadline {
  at: number
  label: string
  source: string
  hasTime: boolean
  uncertainZone: boolean
}

const hour = 3600000
const chinaOffset = 8 * hour
const deadlineIntent = /截止|失效|有效期|最迟|latest by|deadline|complete.{0,40}by|前\s*(?:完成|作答|参加|提交|进行|反馈|选择|点击|确认|回复|更新|完善|补充)/i
const schedule = /(?:作答|考试|测评|笔试|面试)(?:时间|日期)/
const relative = /(?:收到|收信|接收)(?:本|此|该)?(?:邮件|链接|通知)?(?:后(?:的)?|起|之内)?\s*(\d{1,3})\s*(小时|天|日)内/
const localDate = /(?<!\d)(?<!\d[:：])(?:(20\d{2})\s*(?:年|[-/.])\s*)?(\d{1,2})\s*(月|[-/.])\s*(\d{1,2})(?!\d)\s*日?(?:\s*[（(]?(?:周|星期)[一二三四五六日天][）)]?)?(?:[\s,，]*(\d{1,2})[:：](\d{2})(?::\d{2})?)?/g
const englishDate = /(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})(?:\s*\([^)]*\))?(?:[\s,，]*(\d{1,2}):(\d{2}))?/gi
const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

function chinaTime(year: number, month: number, day: number, h = 23, minute = 59) {
  const date = new Date(Date.UTC(year, month - 1, day, h, minute))
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || h > 23 || minute > 59) return null
  return date.getTime() - chinaOffset
}

// Resolve yearless dates against receipt, including December invitations for January.
function yearNear(received: number, month: number) {
  const receipt = new Date(received + chinaOffset)
  const delta = month - (receipt.getUTCMonth() + 1)
  return receipt.getUTCFullYear() + (delta < -6 ? 1 : delta > 6 ? -1 : 0)
}

function datesInLine(line: string, received: number) {
  const dates: { at: number, hasTime: boolean, english: boolean }[] = []
  for (const match of line.matchAll(localDate)) {
    const [, yyyy, mm, separator, dd, h, min] = match
    const month = Number(mm)
    const year = yyyy ? Number(yyyy) : yearNear(received, month)
    const rest = line.slice(match.index + match[0].length)
    if (!yyyy && separator !== '月' && !h && /^(?:天|个|小时|分钟|年)/.test(rest)) continue
    const at = chinaTime(year, month, Number(dd), Number(h ?? 23), Number(min ?? 59))
    if (at === null) continue
    dates.push({ at, hasTime: !!h, english: false })
    const end = h && rest.match(/^\s*(?:至|到|[~～—–-])\s*(\d{1,2})[:：](\d{2})/)
    if (end) {
      const until = chinaTime(year, month, Number(dd), Number(end[1]), Number(end[2]))
      if (until !== null && until > at) dates.push({ at: until, hasTime: true, english: false })
    }
  }
  for (const match of line.matchAll(englishDate)) {
    const at = chinaTime(Number(match[3]), months.indexOf(match[2]!.toLowerCase()) + 1, Number(match[1]), Number(match[4] ?? 23), Number(match[5] ?? 59))
    if (at !== null) dates.push({ at, hasTime: !!match[4], english: true })
  }
  return dates
}

export function findDeadline(item: RecruitmentItem, now = -Infinity): Deadline | null {
  const profile = item.category === '简历' || item.category === '网申'
  if (!profile && !['测评', '笔试', '面试'].includes(item.category)) return null
  const received = Date.parse(item.received_at)
  const lines = (item.highlights ?? []).flatMap(line => line.split(/[。；;]|，(?=请|最迟)/)).filter(Boolean)
  let appointment: Deadline | null = null
  let estimate: Deadline | null = null
  const deadlines: Deadline[] = []
  for (const [index, line] of lines.entries()) {
    const offset = line.match(relative)
    if (offset && Number.isFinite(received)) {
      const hours = Number(offset[1]) * (offset[2] === '小时' ? 1 : 24)
      estimate = { at: received + hours * hour, label: '按收信时间推算', source: line, hasTime: true, uncertainZone: false }
    }
    if (!deadlineIntent.test(line) && (profile || !schedule.test(line))) continue
    let source = line
    let dates = datesInLine(line, received)
    const next = lines[index + 1]
    if (!dates.length && !offset && next && /(?:时间|日期|有效期|截止|最迟|deadline)[】\s:：]*$/i.test(line) && !schedule.test(next)) {
      source = `${line} ${next}`
      dates = datesInLine(next, received)
    }
    if (!dates.length) continue
    const first = dates[0]!
    const last = dates[dates.length - 1]!
    const interview = item.category === '面试'
    const spansDays = Math.floor((last.at + chinaOffset) / 86400000) !== Math.floor((first.at + chinaOffset) / 86400000)
    const isDeadline = deadlineIntent.test(source) || (interview && spansDays)
    const chosen = interview && !isDeadline ? first : last
    const label = isDeadline ? '邮件截止时间' : interview ? '面试时间' : '邮件所列时间'
    const result = { at: chosen.at, label, source, hasTime: chosen.hasTime,
      uncertainZone: chosen.english && !/UTC|GMT|北京时间|China Standard Time/i.test(source) }
    if (!isDeadline) appointment ??= result
    else deadlines.push(result)
  }
  // Keep the actual interview visible after its RSVP closes.
  const times = deadlines.length ? deadlines : estimate ? [estimate] : []
  times.sort((a, b) => a.at - b.at)
  if (appointment && item.category === '面试') {
    const start = appointment.at
    return times.find(time => time.at <= start && time.at >= now) ?? appointment
  }
  return times.find(time => time.at >= now) ?? times.at(-1) ?? appointment
}

export function getDurationMinutes(item: RecruitmentItem): number | null {
  for (const line of item.highlights ?? []) {
    const duration = line.match(/(?:时长|预计用时|作答限时|考试限时)\s*(?:为|约为)?\s*[:：]?\s*约?\s*(\d{1,3})\s*(分钟|小时)/)
    if (duration && Number(duration[1]) > 0) return Number(duration[1]) * (duration[2] === '小时' ? 60 : 1)
  }
  return null
}
