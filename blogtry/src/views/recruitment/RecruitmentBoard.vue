<template>
  <div class="recruitment-board">
    <div class="filters">
      <div class="views" role="group" aria-label="进展视图">
        <button v-for="tab in tabs" :key="tab.key" type="button" :aria-pressed="view === tab.key" @click="view = tab.key">
          {{ tab.label }} <span>{{ tab.count }}</span>
        </button>
      </div>
      <el-input v-model="query" clearable placeholder="搜索公司、岗位或邮件" aria-label="搜索公司、岗位或邮件">
        <template #prefix><i class="ri-search-line" aria-hidden="true"></i></template>
      </el-input>
    </div>
    <div v-if="!visibleCount" class="empty">
      <template v-if="term">
        没有匹配的通知
        <el-button link @click="query = ''">清空搜索</el-button>
      </template>
      <template v-else>{{ view === 'board' ? '暂无近期安排或反馈' : view === 'done' ? '暂无已处理事项' : '暂无历史通知' }}</template>
    </div>
    <div v-else class="columns" :class="{ archive: view !== 'board' }">
      <section v-for="column in columns" :key="column.title" class="lane" :class="column.key">
        <h3 v-if="view === 'board'">
          <i :class="column.icon" aria-hidden="true"></i>{{ column.title }} <span>{{ column.items.length }}</span>
        </h3>
        <div v-if="!column.items.length" class="lane-empty">{{ term ? '无匹配项' : column.empty }}</div>
        <div v-else class="entries">
          <article v-for="entry in column.items" :key="entry.mail.uid" class="notice"
            :class="{ urgent: view === 'board' && entry.deadline && daysAway(entry.deadline.at) <= 1 }">
            <details>
              <summary>
                <span class="notice-title">
                  <strong>{{ entry.company }}</strong>
                  <span v-if="entry.mail.unread" class="unread" title="未读" aria-label="未读"></span>
                  <span class="stage" :class="{ changed: entry.action === '面试改期' }">{{ entry.action }}</span>
                </span>
                <span v-if="entry.role || entry.action === '进展通知'" class="role">{{ entry.role || entry.mail.subject }}</span>
                <span class="meta">
                  <template v-if="entry.deadline">
                    <time :datetime="new Date(entry.deadline.at).toISOString()">{{ deadlineText(entry.deadline) }}</time>
                    <span v-if="entry.duration">{{ entry.duration }} 分钟</span>
                  </template>
                  <template v-else>
                    <span v-if="needsTime(entry)">时间待确认</span>
                    <time :datetime="entry.mail.received_at">{{ shortDate(entry.mail.received_at) }} 收到</time>
                  </template>
                  <span v-if="entry.related.length" class="count">{{ entry.related.length + 1 }} 封</span>
                  <i class="ri-arrow-down-s-line" aria-hidden="true"></i>
                </span>
              </summary>
              <div class="detail">
                <p>{{ entry.mail.subject }}</p>
                <small>{{ fullDate(entry.mail.received_at) }} · {{ senderName(entry.mail) }}</small>
                <ul v-if="entry.mail.highlights?.length">
                  <li v-for="line in entry.mail.highlights" :key="line">{{ line }}</li>
                </ul>
                <details v-for="mail in entry.related" :key="mail.uid" class="previous">
                  <summary>{{ fullDate(mail.received_at) }} · {{ mail.subject }}</summary>
                  <ul v-if="mail.highlights?.length"><li v-for="line in mail.highlights" :key="line">{{ line }}</li></ul>
                </details>
              </div>
            </details>
            <button v-if="view !== 'history'" class="mark" type="button"
              :title="view === 'done' ? '撤销已处理' : '标记已处理（仅本机）'"
              :aria-label="(view === 'done' ? '恢复' : '标记已处理') + ' ' + entry.company + ' ' + entry.action"
              @click="toggleDone(entry)">
              <i :class="view === 'done' ? 'ri-arrow-go-back-line' : 'ri-checkbox-circle-line'" aria-hidden="true"></i>
            </button>
          </article>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useStorage } from '@vueuse/core'
import { ElMessage } from 'element-plus'
import type { RecruitmentItem } from '@/api/recruitment'
import { buildOverview, type Deadline, type OverviewItem } from '@/utils/recruitmentOverview'

const props = defineProps<{ items: RecruitmentItem[], now: number }>()
const view = ref<'board' | 'done' | 'history'>('board')
const query = ref('')
const term = computed(() => query.value.trim().toLowerCase())
const handled = useStorage('recruitment:handled', new Set<string>(), undefined, { writeDefaults: false })
const mailKey = (entry: OverviewItem) => entry.mail.uid + ':' + entry.mail.received_at
const isDone = (entry: OverviewItem) => handled.value.has(mailKey(entry))
function toggleDone(entry: OverviewItem) {
  if (isDone(entry)) {
    handled.value.delete(mailKey(entry))
    ElMessage.success('已撤销处理标记')
  } else {
    handled.value.add(mailKey(entry))
    ElMessage.success('已在本机标记为已处理')
  }
}

const overview = computed(() => buildOverview(props.items, props.now))
function matches(entry: OverviewItem) {
  const search = term.value
  return !search || [entry.company, entry.role, entry.action, ...[entry.mail, ...entry.related].flatMap(mail =>
    [mail.subject, mail.from, ...(mail.highlights ?? [])])].some(value => value.toLowerCase().includes(search))
}
const lists = computed(() => {
  const { upcoming, undated, progress, history } = overview.value
  const visible = (entry: OverviewItem) => !isDone(entry) && matches(entry)
  const done = [...upcoming, ...undated, ...progress, ...history].filter(entry => isDone(entry) && matches(entry))
    .sort((a, b) => Date.parse(b.mail.received_at) - Date.parse(a.mail.received_at))
  return { upcoming: upcoming.filter(visible), undated: undated.filter(visible), progress: progress.filter(visible), history: history.filter(visible), done }
})
const tabs = computed(() => [
  { key: 'board', label: '看板', count: lists.value.upcoming.length + lists.value.undated.length + lists.value.progress.length },
  { key: 'done', label: '已处理', count: lists.value.done.length },
  { key: 'history', label: '历史', count: lists.value.history.length }
] as const)
const columns = computed(() => view.value === 'board' ? [
  { key: 'upcoming', icon: 'ri-calendar-event-line', title: '近期安排', items: lists.value.upcoming, empty: '暂无日程' },
  { key: 'pending', icon: 'ri-time-line', title: '待跟进', items: lists.value.undated, empty: '暂无待办' },
  { key: 'progress', icon: 'ri-inbox-line', title: '最新进展', items: lists.value.progress, empty: '暂无反馈' }
] : [{ key: view.value, icon: '', title: '', items: lists.value[view.value], empty: '' }])
const visibleCount = computed(() => columns.value.reduce((count, column) => count + column.items.length, 0))

const dateFormat = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric' })
const timeFormat = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const shortDate = (time: string) => dateFormat.format(new Date(time))
const fullDate = (time: string) => shortDate(time) + ' ' + timeFormat.format(new Date(time))
const senderName = (mail: RecruitmentItem) => mail.from.split('<')[0]?.trim() || mail.from
const needsTime = (entry: OverviewItem) => view.value === 'board' && ['面试', '测评', '笔试'].includes(entry.stage)
const day = (time: number) => Math.floor((time + 8 * 3600000) / 86400000)
const daysAway = (time: number) => day(time) - day(props.now)
function deadlineText(deadline: Deadline) {
  const distance = daysAway(deadline.at)
  const date = distance === 0 ? '今天' : distance === 1 ? '明天' : dateFormat.format(deadline.at)
  const time = deadline.hasTime ? timeFormat.format(deadline.at) : ''
  const label = deadline.label === '按收信时间推算' ? '预计截止' : deadline.label === '邮件截止时间' ?
    (/确认|反馈场次|前回复/.test(deadline.source) ? '确认截止' : '截止') : deadline.label === '面试时间' ? '开始' : ''
  return [date, time, label, deadline.uncertainZone ? '时区待确认' : ''].filter(Boolean).join(' ')
}
</script>

<style scoped>
.recruitment-board { container-type: inline-size; }
.filters, .views, .views button, h3, .notice-title, .meta, .mark, .empty {
  display: flex;
  align-items: center;
}
.filters { justify-content: space-between; gap: 12px; margin-bottom: 20px; }
.views { gap: 2px; padding: 3px; background: var(--el-fill-color-light); border-radius: 9px; }
button { font: inherit; background: none; color: var(--admin-text-muted); border: none; cursor: pointer; }
.views button { padding: 7px 14px; font-size: 13px; gap: 7px; white-space: nowrap; border-radius: 6px; }
.views button[aria-pressed=true] { color: var(--admin-text); background: var(--admin-surface); box-shadow: 0 1px 3px var(--admin-border); }
.views span, h3 span, .meta, .detail small { font-size: 12px; font-variant-numeric: tabular-nums; color: var(--admin-text-muted); }
.filters .el-input { max-width: 255px; }
.empty { min-height: 180px; justify-content: center; gap: 12px; color: var(--admin-text-muted); font-size: 14px; }
.columns { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; }
.lane { min-width: 0; --accent: #76a9fa; }
.pending { --accent: #ecb35f; }
.progress { --accent: #62c4a4; }
:root[data-admin-theme=light] .upcoming { --accent: #325fb3; }
:root[data-admin-theme=light] .pending { --accent: #96590e; }
:root[data-admin-theme=light] .progress { --accent: #137456; }
h3 { font-size: 14px; gap: 8px; margin: 6px 2px 14px; font-weight: 600; }
h3 i { font-size: 17px; color: var(--accent); }
h3 span { font-weight: 500; }
.lane-empty { padding: 28px 8px; border: 1px dashed var(--admin-border); border-radius: 10px; text-align: center; color: var(--admin-text-muted); font-size: 13px; }
.entries { display: grid; gap: 10px; align-items: start; }
.notice { position: relative; min-width: 0; border-radius: 11px; border: 1px solid var(--admin-border); background: var(--admin-surface); }
.notice:hover { border-color: color-mix(in srgb, var(--admin-text) 24%, transparent); }
.notice.urgent { --due: #ffae71; border-color: color-mix(in srgb, var(--due) 42%, transparent); background: color-mix(in srgb, var(--due) 6%, var(--admin-surface)); }
:root[data-admin-theme=light] .notice.urgent { --due: #a2380b; }
summary { cursor: pointer; overflow-wrap: anywhere; }
summary:focus-visible { outline: 2px solid var(--admin-brand); outline-offset: 2px; }
.notice > details > summary { padding: 16px; border-radius: 10px; list-style: none; }
.notice > details > summary::-webkit-details-marker { display: none; }
.notice-title { gap: 6px; flex-wrap: wrap; padding-right: 24px; line-height: 1.5; }
.notice-title strong { font-size: 15px; font-weight: 600; }
.unread { width: 6px; height: 6px; border-radius: 50%; background: #5795f4; }
.stage { color: var(--admin-text-secondary); font-size: 12px; padding: 1px 6px; border-radius: 5px; background: var(--el-fill-color-light); }
.stage.changed { color: var(--accent); }
.role { display: -webkit-box; margin-top: 7px; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.55; font-size: 13px; color: var(--admin-text-secondary); }
.meta { flex-wrap: wrap; gap: 4px 10px; line-height: 1.55; margin-top: 10px; }
.meta i { font-size: 16px; margin-left: auto; line-height: 1; }
.notice > details[open] > summary .meta i { transform: rotate(180deg); }
.upcoming time { color: var(--due, var(--admin-text)); font-size: 14px; font-weight: 600; }
.mark { position: absolute; top: 6px; right: 4px; width: 40px; height: 40px; justify-content: center; font-size: 18px; border-radius: 8px; }
.mark:hover { color: var(--admin-text); background: var(--el-fill-color-light); }
.detail { border-top: 1px solid var(--admin-border-soft); padding: 12px 16px 16px; font-size: 13px; line-height: 1.65; color: var(--admin-text-secondary); overflow-wrap: anywhere; }
.detail p { font-weight: 500; color: var(--admin-text); }
.detail small { display: block; margin-top: 3px; }
.detail ul { padding-left: 16px; margin-top: 8px; }
.detail li + li, .previous { margin-top: 6px; }
.previous { padding-top: 6px; border-top: 1px solid var(--admin-border-soft); font-size: 12px; }
.archive { grid-template-columns: 1fr; }
.archive .entries { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.history .notice-title { padding-right: 0; }
@container (max-width: 850px) {
  .columns { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .progress, .archive .lane { grid-column: 1 / -1; }
  .progress .entries, .archive .entries { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container (max-width: 590px) {
  .filters { flex-direction: column; align-items: stretch; margin-bottom: 12px; }
  .views button { flex: 1; min-height: 40px; padding: 0 6px; justify-content: center; }
  .filters .el-input { max-width: none; height: 40px; }
  .filters :deep(input) { font-size: 16px; }
  .columns, .archive .entries, .progress .entries { grid-template-columns: minmax(0, 1fr); }
  .lane-empty { padding: 12px 8px; }
  .mark { width: 44px; height: 44px; top: 4px; }
  .notice-title { padding-right: 30px; }
}
</style>
