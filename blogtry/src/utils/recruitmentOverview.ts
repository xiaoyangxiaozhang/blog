import type { RecruitmentItem } from '@/api/recruitment'
import { findDeadline, getDurationMinutes, type Deadline } from './recruitmentTime'

export { findDeadline, type Deadline } from './recruitmentTime'

type Stage = '测评' | '笔试' | '面试' | '简历' | '网申' | '进展'

export interface OverviewItem {
  mail: RecruitmentItem
  company: string
  role: string
  stage: Stage
  action: string
  deadline: Deadline | null
  duration: number | null
  related: RecruitmentItem[]
}

const genericSender = /招聘助手|招聘小秘书|italent|maptq|support|noreply|no.reply|通知|前程无忧|智联招聘|牛客网|^系统$|^Assessment$|^日历提醒$|@/i
const cleanCompany = (value: string) => value.replace(/(?:[-－ ]?20\d{2}届?)?(?:年度)?(?:校园招聘|校招|招聘)(?:团队|小组|组)?$/i, '').trim()

function companyName({ subject, from }: RecruitmentItem): string {
  const sender = (from || '').split('<')[0]!.trim().replace(/^["']|["']$/g, '')
  const brand = subject.match(/^【([^】]{2,30})】/)?.[1]
  if (brand && !/面试|笔试|测评|通知|邀[请约]|提醒|简历|反馈|岗位|推荐|^校招$|^招聘$/.test(brand)) {
    const company = cleanCompany(brand)
    if (company) return company
  }
  const named = subject.match(/^来自(.{2,32}?)的(?:AI|在线|线上)?(?:面试|笔试|测评|应聘)/i)
    || subject.match(/^请(?:尽快)?(?:参加|完成)(.{2,32}?)(?:发起的|的在线|的AI)/)
    || subject.match(/^应聘邀约[-— ]+(.{2,32})$/)
    || subject.match(/申请的\s*(.{2,32}?)\s+20\d\d|\bat\s+([a-z][a-z .&-]{1,30})$/i)
  if (named) return (named[1] || named[2]!).trim()
  if (sender && !genericSender.test(sender)) return cleanCompany(sender) || sender
  const company = subject.match(/(?:^|[：:])\s*([^，,：:【】\s]{2,28}?)(?:邀请|在线测评|校园招聘|招聘)/)?.[1]
  if (company) return company
  if (/\bOCBC\b/i.test(subject)) return 'OCBC'
  return sender && !sender.includes('@') ? sender : '招聘通知'
}

function roleName(mail: RecruitmentItem) {
  for (const line of [mail.subject, ...(mail.highlights ?? [])]) {
    const match = line.match(/(?:应聘岗位|投递岗位|职位名称|应聘职位|申请职位|面试岗位|岗位名称)\s*[:：]\s*([^，。；,|【】]{2,40})/)
      || line.match(/(?:邀请[你您]参加|应聘|投递)(?:[（(][^）)]+[）)])?([^，。；,|【】]{2,40}?(?:工程师|开发岗|开发实习生)(?:[-－][\u4e00-\u9fa5]{2,6})?)的/)
      || line.match(/(?:^|[【「】\s])([^【】「」，。；\s]{1,18}(?:工程师|开发岗|开发实习生))(?=[】」\s-]|一面|二面|三面|面试|笔试|$)/)
    if (match) return match[1]!.trim()
  }
  return mail.subject.match(/(?:前端|全栈|软件|后端)开发(?:一面|二面|三面|终面)?|[一二三终]面(?!试)/)?.[0] ?? ''
}

const negative = /(?:未能|未|没有)通过(?:本次|此次|本轮|本阶段|该岗位的)?(?:简历|筛选|初筛|面试|笔试|测评|考核)|(?:面试|笔试|测评|简历筛选)(?:结果)?[：: ]*未通过|不予录用|未能进入下一|not (?:be )?moving forward with your application/i
const mismatch = /不匹配|无法为您提供|不能与您合作|无法进入下一个阶段/
const positive = /(?:恭喜|祝贺)[你您]?(?:已经|已|顺利|成功)?通过(?:了)?(?:本次|我司的?)?(简历筛选|笔试|面试|测评)|(?:您|你)已通过(?:了)?(?:本次)?(简历筛选|笔试|面试|测评)|(?:^|[】\s])(简历筛选|笔试|面试|测评)(?:已)?通过(?:通知|$)/m

// Keep receipts, results and feedback surveys out of the invitation queue.
function describe(mail: RecruitmentItem): { stage: Stage, action: string } {
  const { subject, category } = mail
  const text = [subject, ...(mail.highlights ?? [])].join('\n')
  const progress = (action: string) => ({ stage: '进展' as const, action })
  if (/体验反馈|满意度调查|调研问卷/.test(subject)) return progress('体验反馈')
  const invitation = /邀[请约]|参加|安排|提醒|改期|变更|作答/.test(subject)
  // Invitation instructions often explain what happens *if* the candidate fails.
  const result = invitation ? subject : text.split(/[。；\n]/).filter(part => !/若|如果|如未|未通过者|未通过.{0,8}(?:将|则)/.test(part)).join('\n')
  if (mismatch.test(result)) return progress('本次岗位未匹配')
  if (negative.test(result) || /^(?:未通过|未入选|已淘汰)$/m.test(result)) return progress('未通过')
  if (/(?:面试|笔试|测评)(?:已|安排已)?取消|取消(?:本次)?(?:面试|笔试|测评)/.test(subject)) return progress('已取消')
  if (/录用通知|录取通知|offer letter|offer of employment/i.test(subject)) return progress('录用通知')
  if (/简历(?:完善|更新|补充)(?:邀请|通知|提醒)|(?:完善|更新|补充)(?:您的?|你的?)?(?:个人)?(?:简历|应聘信息|申请资料)/.test(subject)) return { stage: '简历', action: '完善简历' }
  if (/网申邀约|请完成网申/.test(subject)) return { stage: '网申', action: '完成网申' }
  if (!invitation) {
    const pass = result.match(positive)
    if (pass) return progress((pass[1] || pass[2] || pass[3]) + '通过')
    if (/已(?:成功)?完成(?:本次|在线)?(?:笔试|测评|面试)|(?:笔试|测评|面试)(?:已完成|完成通知)/.test(subject)) return progress('已完成')
    if (/结果通知|面试反馈|笔试反馈|测评报告|面试结果|笔试结果|测评结果/.test(subject)) return progress('收到反馈')
  }
  if (category === '结果反馈' && !invitation) return progress('收到反馈')
  if (category === '面试' || /interview (?:invitation|schedule)/i.test(subject)) {
    return { stage: '面试', action: /变更|改期|调整/.test(subject) ? '面试改期' : /AI面试/i.test(subject) ? 'AI 面试' : '面试' }
  }
  if (category === '笔试' || /观点题作答/.test(subject)) return { stage: '笔试', action: '笔试' }
  if (category === '测评') return { stage: '测评', action: '测评' }
  if (/投递成功|申请成功|(?:已收到|收到[您你])[^。\n]{0,18}(?:申请|简历|投递)|application received|received your application/i.test(text)) return progress('已收简历')
  return progress('进展通知')
}

function normalizeSubject(title: string) {
  return title.replace(/\[reminder\]|\[提醒\]|【提醒】|^re\s*:/gi, '').replace(/\s+/g, ' ').trim().toLowerCase()
}

function eventKey(title: string) {
  return normalizeSubject(title).replace(/(面试|笔试|测评)(?:变更通知|改期通知|调整通知|邀请函?|通知|(?:已?取消|已?完成|结果|未?通过)(?:通知)?)$/, '$1')
}

function sameNotice(newer: OverviewItem, older: OverviewItem) {
  if (newer.company !== older.company || newer.role !== older.role) return false
  if (newer.company === '招聘通知' && newer.mail.from !== older.mail.from) return false
  const supersedes = newer.action === '面试改期' || (newer.stage === '进展' &&
    /^(已取消|已完成|未通过|笔试通过|面试通过|测评通过)$/.test(newer.action))
  if (supersedes && older.stage !== '进展' && eventKey(newer.mail.subject) === eventKey(older.mail.subject)) return true
  if (newer.stage !== older.stage) return false
  if (newer.action !== older.action || normalizeSubject(newer.mail.subject) !== normalizeSubject(older.mail.subject)) return false
  if (newer.deadline || older.deadline) return newer.deadline?.at === older.deadline?.at
  return Math.abs(Date.parse(newer.mail.received_at) - Date.parse(older.mail.received_at)) < 3 * 86400000
}

export function buildOverview(items: RecruitmentItem[], now = Date.now()) {
  const records: OverviewItem[] = []
  const messages = items.filter(mail => !/\[github\]/i.test(mail.subject))
    .sort((a, b) => Date.parse(b.received_at) - Date.parse(a.received_at) || b.uid - a.uid)
  for (const mail of messages) {
    const { stage, action } = describe(mail)
    const entry: OverviewItem = {
      mail, company: companyName(mail), role: roleName(mail), stage, action,
      deadline: stage === '进展' ? null : findDeadline({ ...mail, category: stage }, now),
      duration: stage === '进展' ? null : getDurationMinutes(mail), related: []
    }
    const current = records.find(other => sameNotice(other, entry))
    if (current) current.related.push(mail)
    else records.push(entry)
  }

  const upcoming: OverviewItem[] = []
  const undated: OverviewItem[] = []
  const history: OverviewItem[] = []
  const progress: OverviewItem[] = []
  for (const entry of records) {
    const { mail, deadline } = entry
    const old = deadline ? deadline.at < now : now - Date.parse(mail.received_at) > 14 * 86400000
    if (old || entry.action === '体验反馈' || /【智联推荐】/.test(mail.subject) ||
        (entry.company === '日历提醒' && mail.subject === '新面试' && !deadline)) history.push(entry)
    else if (entry.stage === '进展') progress.push(entry)
    else if (deadline) upcoming.push(entry)
    else undated.push(entry)
  }
  // Bare supplements can only be attached when there is a single matching task.
  const pending = undated.filter(entry => {
    if (entry.role || !/^(?:补充通知|温馨提醒|再次提醒)$/.test(entry.mail.subject)) return true
    const candidates = upcoming.filter(other => other.company === entry.company && other.stage === entry.stage)
    if (candidates.length !== 1) return true
    candidates[0]!.related.push(entry.mail, ...entry.related)
    return false
  })
  upcoming.sort((a, b) => a.deadline!.at - b.deadline!.at)
  return { upcoming, undated: pending, history, progress }
}
