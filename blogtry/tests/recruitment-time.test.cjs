const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

const source = fs.readFileSync(path.join(__dirname, '../src/utils/recruitmentTime.ts'), 'utf8')
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const api = {}
vm.runInNewContext(code, { exports: api, Date })
const { findDeadline, getDurationMinutes } = api
const item = (category, ...highlights) => ({ category, highlights, received_at: '2026-12-11T16:05:00+08:00' })

test('takes the end of a dated test window and the actual exam duration', () => {
  const mail = item('笔试', '笔试链接有效期：北京时间2026.12.12 10:00:00-北京时间2026.12.13 22:00:00',
    '请提前15分钟调试设备', '笔试时长：120分钟（任选120分钟进行笔试）')
  assert.equal(findDeadline(mail).at, Date.parse('2026-12-13T22:00:00+08:00'))
  assert.equal(getDurationMinutes(mail), 120)
  assert.equal(getDurationMinutes(item('笔试', '请提前15分钟调试设备')), null)
  assert.equal(getDurationMinutes(item('笔试', '考试时长为：90 分钟')), 90)
})

test('uses the start of a scheduled interview but the end of a test window', () => {
  const interview = findDeadline(item('面试', '面试时间：12月16日（周三）14:10-15:00'))
  assert.equal(interview.at, Date.parse('2026-12-16T14:10:00+08:00'))
  assert.equal(interview.label, '面试时间')
  const exam = findDeadline(item('测评', '测评时间', '12月16日 14:10 至 15:00'))
  assert.equal(exam.at, Date.parse('2026-12-16T15:00:00+08:00'))
})

test('identifies a multi-day online interview window from yearless dates', () => {
  const mail = item('面试', '面试时间：（北京时间,UTC+08:00）12-03 15:08 至 12-10 15:08')
  const deadline = findDeadline(mail)
  assert.equal(deadline.at, Date.parse('2026-12-10T15:08:00+08:00'))
  assert.equal(deadline.label, '邮件截止时间')
})

test('prioritizes reply deadlines and resolves year rollover from the date received', () => {
  const mail = item('面试', '面试时间：2027年1月5日10:00', '链接有效期至1月6日', '请在1月3日 16:00前确认是否参加')
  assert.equal(findDeadline(mail).at, Date.parse('2027-01-03T16:00:00+08:00'))
  const dayOnly = findDeadline(item('笔试', '最迟1月2日前完成笔试'))
  assert.equal(dayOnly.hasTime, false)
  assert.equal(new Date(dayOnly.at).toISOString().slice(0, 10), '2027-01-02')
  assert.equal(findDeadline(item('笔试', '请尽快参加', '12月16日')), null)
  assert.equal(findDeadline(item('面试', '面试时间：2月31日 14:10')), null)
})

test('only uses explicit deadlines for profile tasks, without inferring a duration', () => {
  const cv = item('简历', '请于12月13日18:00之前完善简历')
  assert.equal(findDeadline(cv).at, Date.parse('2026-12-13T18:00:00+08:00'))
  assert.equal(findDeadline(item('网申', '请于12月14日以前完成网申')).hasTime, false)
  assert.equal(findDeadline(item('简历', '面试时间：12月15日 12:00')), null)
  assert.equal(findDeadline(item('结果反馈', '材料截止12月16日')), null)
  const notice = item('测评', '未完成将在12月15日 10:30失效')
  assert.equal(findDeadline(notice).at, Date.parse('2026-12-15T10:30:00+08:00'))
  assert.equal(getDurationMinutes(notice), null)
})

test('labels receipt-based dates as estimates and leaves unanchored dates unset', () => {
  const estimate = findDeadline(item('面试', '面试有效期：收到通知起3天内有效'))
  assert.equal(estimate.at, Date.parse('2026-12-14T16:05:00+08:00'))
  assert.equal(estimate.label, '按收信时间推算')
  assert.equal(findDeadline(item('测评', '请于3天内作答')), null)
  assert.equal(findDeadline(item('笔试', '笔试时间：1-3天后另行通知')), null)
})
