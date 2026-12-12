<template>
  <div class="recruitment-page">
    <header class="toolbar">
      <div class="title-group">
        <h2>招聘进展</h2>
        <span v-if="state?.configured" class="sync-state" :class="{ failed: error || state.error }">
          {{ state.scanning ? '同步中' : state.updated_at ? `同步于 ${formatSync(state.updated_at)}` : '等待首次同步' }}
        </span>
      </div>
      <div v-if="state?.configured" class="tools">
        <a href="https://mail.qq.com/" target="_blank" rel="noopener noreferrer">QQ 邮箱 <i class="ri-arrow-right-up-line" aria-hidden="true"></i></a>
        <el-button :loading="syncing || state.scanning" @click="refreshNow">
          <i v-if="!syncing && !state.scanning" class="ri-refresh-line" aria-hidden="true"></i>刷新
        </el-button>
      </div>
    </header>

    <el-alert v-if="!secureConnection" type="warning" :closable="false" show-icon title="请通过 HTTPS 连接邮箱。" />
    <el-alert v-if="error" type="error" :title="error" :closable="false" show-icon />
    <el-alert v-if="state?.error" type="warning" :title="state.error" :closable="false" show-icon />
    <div v-if="!state && loading" class="empty">正在加载…</div>
    <el-button v-else-if="!state && error" @click="load">重试</el-button>
    <section v-else-if="!state?.configured" class="connect">
      <h3>连接 QQ 邮箱</h3>
      <el-form label-position="top" @submit.prevent="connect">
        <el-form-item label="QQ 邮箱地址"><el-input v-model.trim="email" autocomplete="username" placeholder="例如 123456@qq.com" /></el-form-item>
        <el-form-item label="邮箱授权码"><el-input v-model="code" type="password" autocomplete="off" show-password placeholder="输入 QQ 邮箱生成的授权码" /></el-form-item>
        <el-button native-type="submit" type="primary" :loading="connecting" :disabled="!secureConnection">连接邮箱</el-button>
      </el-form>
    </section>
    <template v-else>
      <div v-if="!state.updated_at && state.scanning" class="empty">正在同步…</div>
      <RecruitmentBoard v-else :key="state.email" :items="state.items" :now="now" />
      <footer><el-button link @click="disconnect">断开邮箱</el-button></footer>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '@/utils/request'
import { connectRecruitment, disconnectRecruitment, getRecruitment, syncRecruitment } from '@/api/recruitment'
import type { RecruitmentState } from '@/api/recruitment'
import RecruitmentBoard from './RecruitmentBoard.vue'

const state = ref<RecruitmentState | null>(null)
const loading = ref(false)
const connecting = ref(false)
const syncing = ref(false)
const error = ref('')
const email = ref('')
const code = ref('')
const now = ref(Date.now())
const secureConnection = computed(() => {
  const api = new URL(request.defaults.baseURL || '', window.location.href)
  return (window.isSecureContext && api.protocol === 'https:') ||
    (['localhost', '127.0.0.1'].includes(window.location.hostname) && ['localhost', '127.0.0.1'].includes(api.hostname))
})
const syncFormat = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const formatSync = (value: string) => syncFormat.format(new Date(value))
let timer: ReturnType<typeof setInterval> | undefined

async function load() {
  if (!secureConnection.value || loading.value) return
  loading.value = true
  try { state.value = await getRecruitment(); error.value = '' }
  catch (err) { error.value = err instanceof Error ? err.message : '获取招聘邮件失败' }
  finally { loading.value = false }
}
async function connect() {
  if (!email.value || !code.value) { ElMessage.warning('请输入邮箱地址和授权码'); return }
  connecting.value = true
  try { await connectRecruitment(email.value, code.value); code.value = ''; ElMessage.success('邮箱连接成功，正在同步'); await load() }
  catch (err) { ElMessage.error(err instanceof Error ? err.message : '连接失败') }
  finally { connecting.value = false }
}
async function disconnect() {
  try { await ElMessageBox.confirm('断开后服务器会删除保存的邮箱授权码，停止同步。', '断开 QQ 邮箱', { confirmButtonText: '断开', cancelButtonText: '取消', type: 'warning' }) }
  catch { return }
  try { await disconnectRecruitment(); state.value = null; code.value = ''; await load(); ElMessage.success('已断开邮箱') }
  catch (err) { ElMessage.error(err instanceof Error ? err.message : '断开失败') }
}
async function refreshNow() {
  syncing.value = true
  try { await syncRecruitment(); await load(); ElMessage.success('正在同步') }
  catch (err) { ElMessage.error(err instanceof Error ? err.message : '同步失败') }
  finally { syncing.value = false }
}
onMounted(() => { void load(); timer = setInterval(() => { now.value = Date.now(); void load() }, 5000) })
onUnmounted(() => { if (timer) clearInterval(timer); code.value = '' })
</script>

<style scoped>
.toolbar, .title-group, .tools, .sync-state, .tools a { display: flex; align-items: center; }
.toolbar { justify-content: space-between; gap: 12px; margin-bottom: 24px; }
.title-group, .tools { gap: 16px; }
h2 { font-size: 22px; font-weight: 600; }
.sync-state, .empty { color: var(--admin-text-muted); font-size: 12px; }
.sync-state::before { content: ''; width: 6px; height: 6px; margin-right: 6px; border-radius: 50%; background: var(--el-color-success); }
.sync-state.failed::before { background: var(--el-color-warning); }
.tools a { font-size: 13px; gap: 3px; color: var(--admin-text-secondary); text-decoration: none; }
.tools a:hover { color: var(--admin-brand); }
.tools .ri-refresh-line { margin-right: 6px; }
.el-alert { margin-bottom: 14px; }
.connect { max-width: 460px; padding: 24px; background: var(--admin-surface); border: 1px solid var(--admin-border); border-radius: var(--admin-radius-card); }
.connect h3 { margin-bottom: 20px; font-size: 16px; }
footer { margin-top: 20px; text-align: right; }
footer .el-button { color: var(--admin-text-muted); font-size: 12px; }
@media (max-width: 600px) {
  .toolbar { margin: 4px 2px 18px; }
  .title-group { flex-direction: column; align-items: start; gap: 6px; }
  .tools { gap: 10px; }
  .tools .el-button { padding: 0 10px; min-height: 40px; }
  .tools a, footer .el-button { min-height: 44px; }
}
</style>
