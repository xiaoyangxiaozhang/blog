const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

function loadModule(name) {
  const source = fs.readFileSync(path.join(__dirname, '../src/utils', name + '.ts'), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const exports = {}
  vm.runInNewContext(code, { exports, require: loadModule, Date })
  return exports
}
const { findDeadline, buildOverview } = loadModule('recruitmentOverview')
const item = (category, highlights, subject = '测试招聘通知') => ({
  uid: 1, category, highlights, subject, from: '示例公司招聘 <test@example.com>',
  received_at: '2026-10-31T19:51:00+08:00', unread: false
})

test('extracts the end of a Chinese assessment time range', () => {
  const deadline = findDeadline(item('测评', ['【作答时间】', '2026年10月31日 周六 19:51-2026年11月15日 周日 19:51']))
  assert.equal(new Date(deadline.at).toISOString(), '2026-11-15T11:51:00.000Z')
  assert.equal(deadline.label, '邮件所列时间')
})

test('extracts explicit expiry without mistaking the invitation start for the end', () => {
  const deadline = findDeadline(item('测评', ['本次测评于2026年10月29日 17:17生效，于2026年11月05日 17:17失效。']))
  assert.equal(new Date(deadline.at).toISOString(), '2026-11-05T09:17:00.000Z')
})

test('extracts a deadline phrased as completing before a date', () => {
  const deadline = findDeadline(item('测评', ['请于2026年11月01日 23:59前完成测评。']))
  assert.equal(new Date(deadline.at).toISOString(), '2026-11-01T15:59:00.000Z')
  assert.equal(deadline.label, '邮件截止时间')
})

test('extracts a deadline for responding to a scheduling invitation', () => {
  const deadline = findDeadline(item('笔试', ['请您在2026-10-21 23:59:59前点击链接反馈场次。']))
  assert.equal(new Date(deadline.at).toISOString(), '2026-10-21T15:59:00.000Z')
})

test('marks English deadline with unknown timezone', () => {
  const deadline = findDeadline(item('测评', ['Please complete these assessments latest by 1 November 2026 (Sunday), 23:59 hrs.']))
  assert.equal(new Date(deadline.at).toISOString(), '2026-11-01T15:59:00.000Z')
  assert.equal(deadline.uncertainZone, true)
})

test('derives relative deadlines only when anchored to receipt', () => {
  const deadline = findDeadline(item('测评', ['请在收到本邮件后24小时内完成。']))
  assert.equal(new Date(deadline.at).toISOString(), '2026-11-01T11:51:00.000Z')
  assert.equal(deadline.label, '按收信时间推算')
  assert.equal(findDeadline(item('测评', ['2026年10月31日', '感谢您投递'])), null)
})

test('separates future, undated, past and progress without claiming completion', () => {
  const now = Date.parse('2026-11-01T10:00:00+08:00')
  const result = buildOverview([
    item('测评', ['2026年11月15日 19:51失效'], '近期测评'),
    item('面试', [], '面试邀请'),
    item('笔试', ['考试时间：2026年10月24日 12:00'], '旧笔试'),
    item('结果反馈', ['岗位不匹配'], '招聘反馈')
  ], now)
  assert.equal(result.upcoming.length, 1)
  assert.equal(result.undated.length, 1)
  assert.equal(result.history.length, 1)
  assert.equal(result.progress[0].action, '本次岗位未匹配')
})

test('groups undated notices with the same company and type without discarding them', () => {
  const now = Date.parse('2026-11-01T10:00:00+08:00')
  const first = item('测评', ['2026年11月05日 17:17失效'], '测评邀请')
  const second = { ...item('测评', [], '补充通知'), uid: 2 }
  const result = buildOverview([first, second], now)
  assert.equal(result.upcoming.length, 1)
  assert.equal(result.undated.length, 0)
  assert.equal(result.upcoming[0].related[0].subject, '补充通知')
})

test('groups duplicate reminders but keeps different assessments separate', () => {
  const now = Date.parse('2026-11-01T10:00:00+08:00')
  const first = item('测评', ['2026年11月05日 17:17失效'], 'Online Assessment')
  const reminder = { ...item('测评', ['2026年11月05日 17:17失效'], '[REMINDER] Online Assessment'), uid: 2 }
  const another = { ...item('测评', ['2026年11月05日 17:17失效'], 'Different Assessment'), uid: 3 }
  const result = buildOverview([first, reminder, another], now)
  assert.equal(result.upcoming.length, 2)
  assert.equal(result.upcoming.find(entry => entry.mail.uid === 2).related[0].uid, 1)
})

test('excludes github account notifications from recruiting progress', () => {
  const result = buildOverview([item('投递与进展', [], '[GitHub] A third-party OAuth application has been added')])
  assert.equal(result.progress.length, 0)
})

const today = Date.parse('2026-11-01T10:00:00+08:00')
test('keeps decisions out of the task queue without treating conditions as decisions', () => {
  const result = buildOverview([
    item('笔试', ['很遗憾，您未通过笔试。'], '笔试结果通知'),
    item('笔试', ['恭喜您通过笔试！'], '校招笔试结果'),
    item('测评', ['如未通过笔试将不再通知。', '是否通过笔试取决于综合成绩'], '综合测评邀请'),
    item('面试', [], 'AI面试体验反馈收集'),
    item('简历与进展', [], '校招简历投递成功通知')
  ], today)
  assert.deepEqual(Array.from(result.progress, entry => entry.action), ['未通过', '笔试通过', '已收简历'])
  assert.equal(result.undated.length, 1)
  assert.equal(result.undated[0].stage, '测评')
  assert.equal(result.history[0].action, '体验反馈')
})

test('surfaces the latest interview change and preserves separate roles and rounds', () => {
  const result = buildOverview([
    item('面试', ['面试时间：11月2日 14:00'], '来自示例的面试邀请'),
    { ...item('面试', ['面试时间：11月3日 10:00'], '来自示例的面试变更通知'), uid: 2, received_at: '2026-11-01T08:00:00+08:00' },
    { ...item('面试', ['面试时间：11月4日 10:00'], '来自示例的面试变更通知'), uid: 3, received_at: '2026-11-01T09:00:00+08:00' },
    item('面试', [], '前端开发一面通知'), item('面试', [], '前端开发二面通知'),
    item('面试', ['面试岗位：全栈开发工程师'], '来自示例的面试邀请')
  ], today)
  assert.equal(result.upcoming.length, 1)
  assert.equal(result.upcoming[0].mail.uid, 3)
  assert.equal(result.upcoming[0].related.length, 2)
  assert.equal(result.undated.length, 3)
})

test('keeps the interview visible after the reply deadline, without retaining an old link as an event', () => {
  const mail = item('面试', ['请于11月1日 09:30前确认', '面试时间：11月2日 15:00', '链接有效期至11月3日'], '面试邀请')
  assert.equal(buildOverview([mail], today).upcoming[0].deadline.at, Date.parse('2026-11-02T15:00:00+08:00'))
  assert.equal(buildOverview([mail], Date.parse('2026-11-02T17:00:00+08:00')).history.length, 1)
})

test('a cancellation supersedes only the matching invitation', () => {
  const result = buildOverview([
    item('面试', ['面试时间：11月2日 15:00'], '前端开发一面面试邀请'),
    { ...item('面试', [], '前端开发一面面试取消通知'), uid: 2 },
    { ...item('面试', ['面试时间：11月3日 15:00'], '全栈开发面试邀请'), uid: 3 }
  ], today)
  assert.equal(result.upcoming.length, 1)
  assert.equal(result.upcoming[0].role, '全栈开发')
  assert.equal(result.progress[0].action, '已取消')
  assert.equal(result.progress[0].related[0].uid, 1)
})

test('ranks a profile request by due date and uses the brand instead of the mail platform', () => {
  const task = item('简历与进展', ['请在11月1日 17:00前更新简历'], '【星河2027校园招聘】邀请您更新简历')
  const assessment = { ...item('测评', ['测评有效期至11月5日'], '【另一家校招】在线测评邀请'), from: 'Assessment <test@example.com>' }
  const result = buildOverview([assessment, task, { ...task, uid: 2 }], today)
  assert.deepEqual(Array.from(result.upcoming, e => [e.company, e.action]), [['星河', '完善简历'], ['另一家', '测评']])
  assert.equal(result.upcoming[0].related.length, 1)
})
