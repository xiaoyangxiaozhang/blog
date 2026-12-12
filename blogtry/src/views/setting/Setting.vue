<template>
  <div class="system-settings">
    <el-card>
      <!-- 工具栏 -->
      <div class="toolbar">
        <h2>系统设置</h2>
        <div class="actions">
          <el-button type="primary" :loading="saving" :disabled="!canEditSettings" @click="handleSave">
            保存配置
          </el-button>
          <el-button :disabled="saving" @click="handleReset">重置</el-button>
        </div>
      </div>

      <!-- 标签页 -->
      <el-tabs v-model="activeTab" class="setting-tabs">
        <!-- 基本配置标签页 -->
        <el-tab-pane label="基本配置" name="basic">
          <BasicSettingsTab ref="basicTabRef" v-model:form="basicForm" :loading="loading || !canEditSettings" />
        </el-tab-pane>

        <!-- 博客配置标签页 -->
        <el-tab-pane label="博客配置" name="blog">
          <BlogSettingsTab ref="blogTabRef" v-model:form="blogForm" :loading="loading || !canEditSettings" />
        </el-tab-pane>

        <el-tab-pane label="音乐" name="music">
          <MusicSettingsTab ref="musicTabRef" :readonly="!canEditSettings" :saving="saving" />
        </el-tab-pane>

        <!-- 通知配置标签页 -->
        <el-tab-pane label="通知配置" name="notification">
          <NotificationSettingsTab v-model:form="notificationForm" :loading="loading || !canEditSettings" />
        </el-tab-pane>

        <!-- 上传配置标签页 -->
        <el-tab-pane label="上传配置" name="upload">
          <UploadSettingsTab v-model:form="uploadForm" :loading="loading || !canEditSettings" />
        </el-tab-pane>

        <!-- AI 配置标签页 -->
        <el-tab-pane label="AI 配置" name="ai">
          <AISettingsTab v-model:form="aiForm" :loading="loading || !canEditSettings" />
        </el-tab-pane>

        <el-tab-pane label="聊天机器人" name="chatbot">
          <ChatbotSettingsTab v-model:form="chatbotForm" :loading="loading || !canEditSettings" />
        </el-tab-pane>

        <!-- OAuth 配置标签页 -->
        <el-tab-pane label="OAuth 配置" name="oauth">
          <OAuthSettingsTab v-model:form="oauthForm" :loading="loading || !canEditSettings" />
        </el-tab-pane>

        <!-- 微信公众号配置标签页 -->
        <el-tab-pane label="微信公众号" name="wechat">
          <WeChatSettingsTab v-model:form="wechatForm" :loading="loading || !canEditSettings" />
        </el-tab-pane>

        <!-- 导入导出标签页 -->
        <el-tab-pane label="导入导出" name="import-export">
          <ImportExportTab :readonly="!canEditSettings" @import-success="handleImportSuccess" />
        </el-tab-pane>
      </el-tabs>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getSettingGroup, updateSettingGroup } from '@/api/sysconfig'
import { isBackgroundVideoUrl } from '@/utils/backgroundVideo'
import { useAuthStore } from '@/stores/auth'
import { refreshSiteLogo, setSiteLogo } from '@/composables/useSiteLogo'
import BasicSettingsTab from './components/BasicSettingsTab.vue'
import BlogSettingsTab from './components/BlogSettingsTab.vue'
import MusicSettingsTab from './components/MusicSettingsTab.vue'
import NotificationSettingsTab from './components/NotificationSettingsTab.vue'
import UploadSettingsTab from './components/UploadSettingsTab.vue'
import AISettingsTab from './components/AISettingsTab.vue'
import ChatbotSettingsTab from './components/ChatbotSettingsTab.vue'
import OAuthSettingsTab from './components/OAuthSettingsTab.vue'
import WeChatSettingsTab from './components/WeChatSettingsTab.vue'
import ImportExportTab from './components/ImportExportTab.vue'
import type { SettingGroupType } from '@/types/sysconfig'
import type { NotificationForm } from './components/NotificationSettingsTab.vue'
import type { UploadForm } from './components/UploadSettingsTab.vue'
import type { ChatbotForm } from '@/types/chatbot'
import { getChatbotConfig, updateChatbotConfig } from '@/api/chatbot'

// 页面状态
const activeTab = ref('basic')
const route = useRoute()
const loading = ref(false)
const saving = ref(false)
const canEditSettings = computed(() => useAuthStore().isSuperAdmin())

// 标签页引用
const blogTabRef = ref<InstanceType<typeof BlogSettingsTab>>()
const basicTabRef = ref<InstanceType<typeof BasicSettingsTab>>()
const musicTabRef = ref<InstanceType<typeof MusicSettingsTab>>()

// 基本配置表单
const basicForm = ref({
  author: '',
  author_email: '',
  author_desc: '',
  author_avatar: '',
  author_photo: '',
  icp: '',
  police_record: '',
  admin_url: '',
  blog_url: '',
  home_url: ''
})

// 通知配置表单
const notificationForm = ref<NotificationForm>({
  email_host: '',
  email_port: '465',
  email_username: '',
  email_password: '',
  feishu_app_id: '',
  feishu_secret: '',
  feishu_chat_id: ''
})

// 博客配置表单
const blogForm = ref({
  // 博客网站信息
  title: '',
  subtitle: '',
  slogan: '',
  description: '',
  keywords: '',
  established: '',

  // 全局样式
  favicon: '',
  background_image: '',
  mobile_background_video: '',
  dynamic_cover: '',
  screenshot: '',
  theme_color: '#8183ff',
  announcement: '',
  typingTextsList: [] as Array<{ value: string }>,

  // 社交媒体
  sidebarSocialList: [] as Array<{ name: string; url: string; icon: string }>,
  footerSocialList: [] as Array<{ name: string; url: string; icon: string; position: string }>,

  // 页脚链接
  footerLinksList: [] as Array<{ name: string; url: string }>,

  // 关于页面配置
  about_describe: '',
  about_describe_tips: '',
  about_guestbook_title: '留言簿',
  about_guestbook_description: '来都来了，\n留句话再走吧。\n一个 👋 也可以。',
  about_guestbook_transition: '如果你愿意，\n留一句话再继续往下看。',
  about_guestbook_empty_text: '还没有留言，来说点什么吧。',
  about_exhibition: '',
  about_model_enabled: true,
  about_model_url: '/models/cat/scene.gltf',
  about_model_credit: '3D model: Cute Cat in Cute Banana by SOBOL, licensed under CC-BY-4.0',
  about_model_rotate: true,
  about_model_control: true,
  about_model_zoom: false,
  profileList: [] as Array<{ label: string; value: string; color: string }>,
  about_personality: '',
  mottoMainList: [] as string[],
  about_motto_sub: '',
  socializeList: [] as Array<{ name: string; url: string }>,
  creationList: [] as Array<{ name: string; url: string }>,
  versionsList: [] as Array<{ name: string; version: string }>,
  unionsList: [] as Array<{ name: string; url: string }>,
  about_story: '',
  custom_head: '',
  custom_body: '',
  emojis: '',
  font: ''
})

// 上传配置表单
const uploadForm = ref<UploadForm>({
  storage_type: 'local',
  max_file_size: 10,
  path_pattern: '{timestamp}_{random}{ext}',
  access_key: '',
  secret_key: '',
  region: '',
  bucket: '',
  endpoint: '',
  domain: '',
  use_ssl: true
})

// AI 配置表单
const aiForm = ref({
  base_url: '',
  api_key: '',
  model: '',
  summary_prompt: '',
  ai_summary_prompt: '',
  title_prompt: ''
})

const chatbotForm = ref<ChatbotForm>({
  enabled: false,
  comment_tools_enabled: false,
  display_name: '',
  avatar: '',
  welcome: '',
  base_url: '',
  api_key: '',
  api_key_configured: false,
  api_key_hint: '',
  model: '',
  temperature: 0.7,
  persona_available: false,
  persona_prompt: '',
  default_persona_prompt: '',
  tone: '',
  suggestionsList: [],
  catchphrasesList: [],
  avoidPhrasesList: [],
  boundaries: '',
  dialogueExamples: [],
  abuse_response_style: '',
  knowledge_enabled: true,
  max_history: 8,
  per_minute_limit: 5,
  per_day_limit: 20,
  global_daily_limit: 300,
  clear_api_key: false
})

// OAuth 配置表单
const oauthForm = ref({
  'github.enabled': 'false',
  'github.client_id': '',
  'github.client_secret': '',
  'github.redirect_url': '',
  'google.enabled': 'false',
  'google.client_id': '',
  'google.client_secret': '',
  'google.redirect_url': '',
  'qq.enabled': 'false',
  'qq.client_id': '',
  'qq.client_secret': '',
  'qq.redirect_url': '',
  'microsoft.enabled': 'false',
  'microsoft.client_id': '',
  'microsoft.client_secret': '',
  'microsoft.redirect_url': ''
})

// 微信公众号配置表单
const wechatForm = ref({
  app_id: '',
  app_secret: '',
  token_url: ''
})

// 通用配置加载函数
const loadConfigs = async (group: SettingGroupType) => {
  const data = await getSettingGroup(group)
  const configs: Record<string, string> = {}

  // 适配新的扁平化数据格式
  Object.entries(data).forEach(([key, value]) => {
    // 将键名中的分组前缀去掉，例如将 'basic.author' 转换为 'author'
    const shortKey = key.replace(`${group}.`, '')
    configs[shortKey] = value
  })

  return configs
}

// 加载基本配置
const loadBasicConfigs = async () => {
  try {
    const configs = await loadConfigs('basic')
    Object.assign(basicForm.value, {
      author: configs.author || '',
      author_email: configs.author_email || '',
      author_desc: configs.author_desc || '',
      author_avatar: configs.author_avatar || '',
      author_photo: configs.author_photo || '',
      icp: configs.icp || '',
      police_record: configs.police_record || '',
      admin_url: configs.admin_url || '',
      blog_url: configs.blog_url || '',
      home_url: configs.home_url || ''
    })
  } catch {
    ElMessage.error('获取基本配置失败')
  }
}

// 加载博客配置
const loadBlogConfigs = async () => {
  try {
    const configs = await loadConfigs('blog')
    blogTabRef.value?.mobileVideoUploaderRef?.clearPendingFile()

    // 博客网站信息
    Object.assign(blogForm.value, {
      title: configs.title || '',
      subtitle: configs.subtitle || '',
      slogan: configs.slogan || '',
      description: configs.description || '',
      keywords: configs.keywords || '',
      established: configs.established || '',

      // 全局样式
      favicon: configs.favicon || '',
      background_image: configs.background_image || '',
      mobile_background_video: configs.mobile_background_video || '',
      dynamic_cover: configs.dynamic_cover || '',
      screenshot: configs.screenshot || '',
      theme_color: configs.theme_color || '#8183ff',
      announcement: configs.announcement || '',

      // 关于页面配置
      about_describe: configs.about_describe || '',
      about_describe_tips: configs.about_describe_tips || '',
      about_guestbook_title: configs.about_guestbook_title || '留言簿',
      about_guestbook_description: configs.about_guestbook_description || '来都来了，\n留句话再走吧。\n一个 👋 也可以。',
      about_guestbook_transition: configs.about_guestbook_transition || '如果你愿意，\n留一句话再继续往下看。',
      about_guestbook_empty_text: configs.about_guestbook_empty_text || '还没有留言，来说点什么吧。',
      about_exhibition: configs.about_exhibition || '',
      about_model_enabled: configs.about_model_enabled !== 'false',
      about_model_url: configs.about_model_url || '/models/cat/scene.gltf',
      about_model_credit: configs.about_model_credit || '',
      about_model_rotate: configs.about_model_rotate !== 'false',
      about_model_control: configs.about_model_control !== 'false',
      about_model_zoom: configs.about_model_zoom === 'true',
      about_personality: configs.about_personality || '',
      about_motto_sub: configs.about_motto_sub || '',
      about_story: configs.about_story || ''
    })

    // 解析 JSON 字段
    const parsed = parseJSON(configs.typing_texts || '', [])
    blogForm.value.typingTextsList = parsed.map((item: any) =>
      typeof item === 'string' ? { value: item } : item
    )

    blogForm.value.sidebarSocialList = parseJSON(configs.sidebar_social || '', [])
    blogForm.value.footerSocialList = parseJSON(configs.footer_social || '', [])
    blogForm.value.footerLinksList = parseJSON(configs.footer_links || '', [])

    blogForm.value.profileList = Array(6).fill(null).map((_, i) =>
      parseJSON(configs.about_profile || '', [])[i] || { label: '', value: '', color: '#43a6c6' }
    )

    blogForm.value.mottoMainList = Array(2).fill(null).map((_, i) =>
      parseJSON(configs.about_motto_main || '', [])[i] || ''
    )

    blogForm.value.socializeList = parseJSON(configs.about_socialize || '', [])
    blogForm.value.creationList = parseJSON(configs.about_creation || '', [])

    blogForm.value.versionsList = Array(3).fill(null).map((_, i) =>
      parseJSON(configs.about_versions || '', [])[i] || { name: '', version: '' }
    )

    blogForm.value.unionsList = parseJSON(configs.about_unions || '', [])
    blogForm.value.custom_head = configs.custom_head || ''
    blogForm.value.custom_body = configs.custom_body || ''
    blogForm.value.emojis = configs.emojis || ''
    blogForm.value.font = configs.font || ''
  } catch {
    ElMessage.error('获取博客配置失败')
  }
}

// 加载通知配置
const loadNotificationConfigs = async () => {
  try {
    const configs = await loadConfigs('notification')
    Object.assign(notificationForm.value, {
      email_host: configs.email_host || '',
      email_port: configs.email_port || '465',
      email_username: configs.email_username || '',
      email_password: configs.email_password || '',
      feishu_app_id: configs.feishu_app_id || '',
      feishu_secret: configs.feishu_secret || '',
      feishu_chat_id: configs.feishu_chat_id || ''
    })
  } catch {
    ElMessage.error('获取通知配置失败')
  }
}

// 加载上传配置
const loadUploadConfigs = async () => {
  try {
    const configs = await loadConfigs('upload')
    Object.assign(uploadForm.value, {
      storage_type: configs.storage_type || 'local',
      max_file_size: Number(configs.max_file_size || 10),
      path_pattern: configs.path_pattern || '{timestamp}_{random}{ext}',
      access_key: configs.access_key || '',
      secret_key: configs.secret_key || '',
      region: configs.region || '',
      bucket: configs.bucket || '',
      endpoint: configs.endpoint || '',
      domain: configs.domain || '',
      use_ssl: (configs.use_ssl || 'true') === 'true'
    })
  } catch {
    ElMessage.error('获取上传配置失败')
  }
}

// JSON 解析辅助函数
const parseJSON = <T>(jsonStr: string, fallback: T): T => {
  try {
    return jsonStr ? JSON.parse(jsonStr) : fallback
  } catch {
    return fallback
  }
}

// 加载 AI 配置
const loadAIConfigs = async () => {
  try {
    const configs = await loadConfigs('ai')
    Object.assign(aiForm.value, {
      base_url: configs.base_url || '',
      api_key: configs.api_key || '',
      model: configs.model || '',
      summary_prompt: configs.summary_prompt || '',
      ai_summary_prompt: configs.ai_summary_prompt || '',
      title_prompt: configs.title_prompt || ''
    })
  } catch {
    ElMessage.error('获取 AI 配置失败')
  }
}

// 加载聊天机器人配置
const loadChatbotConfigs = async () => {
  try {
    const configs = await getChatbotConfig()
    const parseList = (value: string) => parseJSON<unknown[]>(value, [])
      .map((item) => typeof item === 'string' ? { value: item } : item)
      .filter((item): item is { value: string } => Boolean(
        item && typeof item === 'object' && 'value' in item && typeof item.value === 'string'
      ))

    Object.assign(chatbotForm.value, {
      enabled: configs.enabled === 'true',
      comment_tools_enabled: configs.comment_tools_enabled === 'true',
      display_name: configs.display_name || '',
      avatar: configs.avatar || '',
      welcome: configs.welcome || '',
      base_url: configs.base_url || '',
      api_key: '',
      api_key_configured: configs.api_key_configured === 'true',
      api_key_hint: configs.api_key_hint || '',
      model: configs.model || '',
      temperature: Number(configs.temperature || 0.7),
      persona_available: typeof configs.default_persona_prompt === 'string' && Boolean(configs.default_persona_prompt),
      persona_prompt: configs.persona_prompt ?? configs.default_persona_prompt ?? '',
      default_persona_prompt: configs.default_persona_prompt || '',
      tone: configs.tone || '',
      suggestionsList: parseList(configs.suggestions || ''),
      catchphrasesList: parseList(configs.catchphrases || ''),
      avoidPhrasesList: parseList(configs.avoid_phrases || ''),
      boundaries: configs.boundaries || '',
      dialogueExamples: parseJSON<unknown[]>(configs.dialogue_examples || '', [])
        .filter((item): item is { question: string; answer: string } => Boolean(
          item && typeof item === 'object' &&
          'question' in item && typeof item.question === 'string' &&
          'answer' in item && typeof item.answer === 'string'
        )),
      abuse_response_style: configs.abuse_response_style || '',
      knowledge_enabled: configs.knowledge_enabled !== 'false',
      max_history: Number(configs.max_history || 8),
      per_minute_limit: Number(configs.per_minute_limit || 5),
      per_day_limit: Number(configs.per_day_limit || 20),
      global_daily_limit: Number(configs.global_daily_limit || 300),
      clear_api_key: false
    })
  } catch {
    chatbotForm.value.persona_available = false
    ElMessage.error('获取聊天机器人配置失败')
  }
}

// 加载 OAuth 配置
const loadOAuthConfigs = async () => {
  try {
    const configs = await loadConfigs('oauth')
    Object.assign(oauthForm.value, {
      'github.enabled': configs['github.enabled'] || 'false',
      'github.client_id': configs['github.client_id'] || '',
      'github.client_secret': configs['github.client_secret'] || '',
      'github.redirect_url': configs['github.redirect_url'] || '',
      'google.enabled': configs['google.enabled'] || 'false',
      'google.client_id': configs['google.client_id'] || '',
      'google.client_secret': configs['google.client_secret'] || '',
      'google.redirect_url': configs['google.redirect_url'] || '',
      'qq.enabled': configs['qq.enabled'] || 'false',
      'qq.client_id': configs['qq.client_id'] || '',
      'qq.client_secret': configs['qq.client_secret'] || '',
      'qq.redirect_url': configs['qq.redirect_url'] || '',
      'microsoft.enabled': configs['microsoft.enabled'] || 'false',
      'microsoft.client_id': configs['microsoft.client_id'] || '',
      'microsoft.client_secret': configs['microsoft.client_secret'] || '',
      'microsoft.redirect_url': configs['microsoft.redirect_url'] || ''
    })
  } catch {
    ElMessage.error('获取 OAuth 配置失败')
  }
}

// 加载微信公众号配置
const loadWeChatConfigs = async () => {
  try {
    const configs = await loadConfigs('wechat')
    Object.assign(wechatForm.value, {
      app_id: configs.app_id || '',
      app_secret: configs.app_secret || '',
      token_url: configs.token_url || ''
    })
  } catch {
    ElMessage.error('获取微信配置失败')
  }
}

// 加载所有配置
const loadAllConfigs = async () => {
  loading.value = true
  try {
    await Promise.all([
      loadBasicConfigs(),
      loadBlogConfigs(),
      loadNotificationConfigs(),
      loadUploadConfigs(),
      loadAIConfigs(),
      loadChatbotConfigs(),
      loadOAuthConfigs(),
      loadWeChatConfigs()
    ])
  } finally {
    loading.value = false
  }
}

// 统一保存配置
const handleReset = () => activeTab.value === 'music' ? musicTabRef.value?.load() : loadAllConfigs()
const handleSave = async () => {
  if (!canEditSettings.value) {
    ElMessage.warning('仅超级管理员可修改系统配置')
    return
  }

  if (activeTab.value !== 'music' && chatbotForm.value.persona_available && !chatbotForm.value.persona_prompt.trim()) {
    ElMessage.warning('请填写聊天机器人的基础人设')
    return
  }

  if (activeTab.value === 'music') {
    saving.value = true
    try { await musicTabRef.value?.save() } finally { saving.value = false }
    return
  }

  if (basicTabRef.value && !(await basicTabRef.value.validate())) {
    ElMessage.warning('请先修正基本配置中的备案号格式')
    return
  }

  const mobileVideo = blogTabRef.value?.mobileVideoUploaderRef
  if (!mobileVideo?.getPendingCount() && blogForm.value.mobile_background_video.trim() &&
      !isBackgroundVideoUrl(blogForm.value.mobile_background_video)) {
    ElMessage.warning('手机背景视频请填写站内路径或 HTTP(S) 视频地址，支持 MP4、WebM、MOV、M4V 和 OGG')
    return
  }

  saving.value = true
  try {
    // 先上传待上传的图片
    // 处理基本配置的图片上传
    const basicUploaders = basicTabRef.value
    if (basicUploaders) {
      if (basicUploaders.authorAvatarUploaderRef?.getPendingCount()) {
        const uploadedUrl = await basicUploaders.authorAvatarUploaderRef.uploadPendingFile()
        if (uploadedUrl) basicForm.value.author_avatar = uploadedUrl
      }
      if (basicUploaders.authorPhotoUploaderRef?.getPendingCount()) {
        const uploadedUrl = await basicUploaders.authorPhotoUploaderRef.uploadPendingFile()
        if (uploadedUrl) basicForm.value.author_photo = uploadedUrl
      }
    }

    // 处理博客配置的图片上传
    const blogUploaders = blogTabRef.value
    if (blogUploaders) {
      if (blogUploaders.faviconUploaderRef?.getPendingCount()) {
        const uploadedUrl = await blogUploaders.faviconUploaderRef.uploadPendingFile()
        if (uploadedUrl) blogForm.value.favicon = uploadedUrl
      }
      if (blogUploaders.backgroundUploaderRef?.getPendingCount()) {
        const uploadedUrl = await blogUploaders.backgroundUploaderRef.uploadPendingFile()
        if (uploadedUrl) blogForm.value.background_image = uploadedUrl
      }
      if (mobileVideo?.getPendingCount()) {
        const uploadedUrl = await mobileVideo.uploadPendingFile()
        if (uploadedUrl) blogForm.value.mobile_background_video = uploadedUrl
      }
      if (blogUploaders.dynamicCoverUploaderRef?.getPendingCount()) {
        const uploadedUrl = await blogUploaders.dynamicCoverUploaderRef.uploadPendingFile()
        if (uploadedUrl) blogForm.value.dynamic_cover = uploadedUrl
      }
      if (blogUploaders.screenshotUploaderRef?.getPendingCount()) {
        const uploadedUrl = await blogUploaders.screenshotUploaderRef.uploadPendingFile()
        if (uploadedUrl) blogForm.value.screenshot = uploadedUrl
      }
      if (blogUploaders.aboutExhibitionUploaderRef?.getPendingCount()) {
        const uploadedUrl = await blogUploaders.aboutExhibitionUploaderRef.uploadPendingFile()
        if (uploadedUrl) blogForm.value.about_exhibition = uploadedUrl
      }
    }

    // 基本配置
    const basicPayload: Record<string, string> = {
      'basic.author': basicForm.value.author,
      'basic.author_email': basicForm.value.author_email,
      'basic.author_desc': basicForm.value.author_desc,
      'basic.author_avatar': basicForm.value.author_avatar,
      'basic.author_photo': basicForm.value.author_photo,
      'basic.icp': basicForm.value.icp,
      'basic.police_record': basicForm.value.police_record,
      'basic.admin_url': basicForm.value.admin_url,
      'basic.blog_url': basicForm.value.blog_url,
      'basic.home_url': basicForm.value.home_url
    }

    // 博客配置
    const blogPayload: Record<string, string> = {
      'blog.title': blogForm.value.title,
      'blog.subtitle': blogForm.value.subtitle,
      'blog.slogan': blogForm.value.slogan,
      'blog.description': blogForm.value.description,
      'blog.keywords': blogForm.value.keywords,
      'blog.established': blogForm.value.established,
      'blog.favicon': blogForm.value.favicon,
      'blog.background_image': blogForm.value.background_image,
      'blog.mobile_background_video': blogForm.value.mobile_background_video.trim(),
      'blog.dynamic_cover': blogForm.value.dynamic_cover,
      'blog.screenshot': blogForm.value.screenshot,
      'blog.theme_color': blogForm.value.theme_color,
      'blog.announcement': blogForm.value.announcement,
      'blog.typing_texts': JSON.stringify(blogForm.value.typingTextsList.map(item => item.value)),
      'blog.sidebar_social': JSON.stringify(blogForm.value.sidebarSocialList),
      'blog.footer_social': JSON.stringify(blogForm.value.footerSocialList),
      'blog.footer_links': JSON.stringify(blogForm.value.footerLinksList),
      'blog.about_describe': blogForm.value.about_describe,
      'blog.about_describe_tips': blogForm.value.about_describe_tips,
      'blog.about_guestbook_title': blogForm.value.about_guestbook_title,
      'blog.about_guestbook_description': blogForm.value.about_guestbook_description,
      'blog.about_guestbook_transition': blogForm.value.about_guestbook_transition,
      'blog.about_guestbook_empty_text': blogForm.value.about_guestbook_empty_text,
      'blog.about_exhibition': blogForm.value.about_exhibition,
      'blog.about_model_enabled': blogForm.value.about_model_enabled ? 'true' : 'false',
      'blog.about_model_url': blogForm.value.about_model_url,
      'blog.about_model_credit': blogForm.value.about_model_credit,
      'blog.about_model_rotate': blogForm.value.about_model_rotate ? 'true' : 'false',
      'blog.about_model_control': blogForm.value.about_model_control ? 'true' : 'false',
      'blog.about_model_zoom': blogForm.value.about_model_zoom ? 'true' : 'false',
      'blog.about_profile': JSON.stringify(blogForm.value.profileList),
      'blog.about_personality': blogForm.value.about_personality,
      'blog.about_motto_main': JSON.stringify(blogForm.value.mottoMainList),
      'blog.about_motto_sub': blogForm.value.about_motto_sub,
      'blog.about_socialize': JSON.stringify(blogForm.value.socializeList),
      'blog.about_creation': JSON.stringify(blogForm.value.creationList),
      'blog.about_versions': JSON.stringify(blogForm.value.versionsList),
      'blog.about_unions': JSON.stringify(blogForm.value.unionsList),
      'blog.about_story': blogForm.value.about_story,
      'blog.custom_head': blogForm.value.custom_head,
      'blog.custom_body': blogForm.value.custom_body,
      'blog.emojis': blogForm.value.emojis,
      'blog.font': blogForm.value.font
    }

    // 通知配置
    const notificationPayload: Record<string, string> = {
      'notification.email_host': notificationForm.value.email_host,
      'notification.email_port': String(notificationForm.value.email_port),
      'notification.email_username': notificationForm.value.email_username,
      'notification.email_password': notificationForm.value.email_password,
      'notification.feishu_app_id': notificationForm.value.feishu_app_id,
      'notification.feishu_secret': notificationForm.value.feishu_secret,
      'notification.feishu_chat_id': notificationForm.value.feishu_chat_id
    }

    // 上传配置
    const uploadPayload: Record<string, string> = {
      'upload.storage_type': uploadForm.value.storage_type,
      'upload.max_file_size': String(uploadForm.value.max_file_size),
      'upload.path_pattern': uploadForm.value.path_pattern,
      'upload.access_key': uploadForm.value.access_key,
      'upload.secret_key': uploadForm.value.secret_key,
      'upload.region': uploadForm.value.region,
      'upload.bucket': uploadForm.value.bucket,
      'upload.endpoint': uploadForm.value.endpoint,
      'upload.domain': uploadForm.value.domain,
      'upload.use_ssl': uploadForm.value.use_ssl ? 'true' : 'false'
    }

    // AI 配置
    const aiPayload: Record<string, string> = {
      'ai.base_url': aiForm.value.base_url,
      'ai.api_key': aiForm.value.api_key,
      'ai.model': aiForm.value.model,
      'ai.summary_prompt': aiForm.value.summary_prompt,
      'ai.ai_summary_prompt': aiForm.value.ai_summary_prompt,
      'ai.title_prompt': aiForm.value.title_prompt
    }

    // 聊天机器人配置（与 AI 摘要、标题配置独立）
    const chatbotPayload: Record<string, string> = {
      enabled: chatbotForm.value.enabled ? 'true' : 'false',
      comment_tools_enabled: chatbotForm.value.comment_tools_enabled ? 'true' : 'false',
      display_name: chatbotForm.value.display_name,
      avatar: chatbotForm.value.avatar,
      welcome: chatbotForm.value.welcome,
      temperature: String(chatbotForm.value.temperature),
      tone: chatbotForm.value.tone,
      suggestions: JSON.stringify(chatbotForm.value.suggestionsList.map(item => item.value).filter(Boolean)),
      catchphrases: JSON.stringify(chatbotForm.value.catchphrasesList.map(item => item.value).filter(Boolean)),
      avoid_phrases: JSON.stringify(chatbotForm.value.avoidPhrasesList.map(item => item.value).filter(Boolean)),
      boundaries: chatbotForm.value.boundaries,
      dialogue_examples: JSON.stringify(chatbotForm.value.dialogueExamples
        .map(item => ({ question: item.question.trim(), answer: item.answer.trim() }))
        .filter(item => item.question && item.answer)),
      abuse_response_style: chatbotForm.value.abuse_response_style,
      knowledge_enabled: chatbotForm.value.knowledge_enabled ? 'true' : 'false',
      max_history: String(chatbotForm.value.max_history),
      per_minute_limit: String(chatbotForm.value.per_minute_limit),
      per_day_limit: String(chatbotForm.value.per_day_limit),
      global_daily_limit: String(chatbotForm.value.global_daily_limit)
    }
    if (chatbotForm.value.persona_available) {
      chatbotPayload.persona_prompt = chatbotForm.value.persona_prompt
    }
    // OAuth 配置
    const oauthPayload: Record<string, string> = {
      'oauth.github.enabled': oauthForm.value['github.enabled'],
      'oauth.github.client_id': oauthForm.value['github.client_id'],
      'oauth.github.client_secret': oauthForm.value['github.client_secret'],
      'oauth.github.redirect_url': oauthForm.value['github.redirect_url'],
      'oauth.google.enabled': oauthForm.value['google.enabled'],
      'oauth.google.client_id': oauthForm.value['google.client_id'],
      'oauth.google.client_secret': oauthForm.value['google.client_secret'],
      'oauth.google.redirect_url': oauthForm.value['google.redirect_url'],
      'oauth.qq.enabled': oauthForm.value['qq.enabled'],
      'oauth.qq.client_id': oauthForm.value['qq.client_id'],
      'oauth.qq.client_secret': oauthForm.value['qq.client_secret'],
      'oauth.qq.redirect_url': oauthForm.value['qq.redirect_url'],
      'oauth.microsoft.enabled': oauthForm.value['microsoft.enabled'],
      'oauth.microsoft.client_id': oauthForm.value['microsoft.client_id'],
      'oauth.microsoft.client_secret': oauthForm.value['microsoft.client_secret'],
      'oauth.microsoft.redirect_url': oauthForm.value['microsoft.redirect_url']
    }

    // 微信公众号配置
    const wechatPayload: Record<string, string> = {
      'wechat.app_id': wechatForm.value.app_id,
      'wechat.app_secret': wechatForm.value.app_secret,
      'wechat.token_url': wechatForm.value.token_url
    }

    // 构建需要保存的配置组列表
    const savePromises = [
      updateSettingGroup('basic', basicPayload),
      updateSettingGroup('blog', blogPayload),
      updateSettingGroup('notification', notificationPayload),
      updateSettingGroup('upload', uploadPayload),
      updateSettingGroup('ai', aiPayload),
      updateChatbotConfig(chatbotPayload),
      updateSettingGroup('oauth', oauthPayload),
      updateSettingGroup('wechat', wechatPayload)
    ]

    // 并行保存所有配置组
    await Promise.all(savePromises)

    setSiteLogo(blogPayload['blog.favicon'])
    ElMessage.success('配置保存成功')
  } catch (e) {
    if (e instanceof Error) ElMessage.error(e.message)
    else ElMessage.error('保存失败')
  } finally {
    saving.value = false
  }
}

const validTabs = new Set<SettingGroupType | 'import-export' | 'music'>([
  'music',
  'basic',
  'blog',
  'notification',
  'upload',
  'ai',
  'chatbot',
  'oauth',
  'wechat',
  'import-export'
])

watch(
  () => route.query.tab,
  (tab) => {
    if (typeof tab === 'string' && validTabs.has(tab as SettingGroupType | 'import-export')) {
      activeTab.value = tab
    }
  },
  { immediate: true }
)

// 导入成功回调
const handleImportSuccess = () => {
  void refreshSiteLogo()
}

onMounted(() => {
  loadAllConfigs()
})
</script>

<style lang="scss" scoped>
.system-settings {
  height: 100%;
  min-width: 0;
  --el-color-primary: var(--admin-brand);
  --el-disabled-bg-color: var(--admin-surface-elevated);
  --el-disabled-text-color: var(--admin-text-muted);
  --el-disabled-border-color: var(--admin-border-soft);
  --el-bg-color: var(--admin-surface);
  --el-bg-color-overlay: var(--admin-surface-elevated);
  --el-fill-color-blank: var(--admin-surface);
  --el-text-color-primary: var(--admin-text);
  --el-text-color-regular: var(--admin-text-secondary);
  --el-text-color-secondary: var(--admin-text-muted);
  --el-border-color: var(--admin-border);
  --el-border-color-light: var(--admin-border-soft);

  :deep(.el-card) {
    --el-card-bg-color: var(--admin-surface);
    --el-card-border-color: var(--admin-border-soft);
    color: var(--admin-text);
    height: 100%;
    display: flex;
    flex-direction: column;

    .el-card__body {
      flex: 1;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
  }
}

.toolbar {
  margin-bottom: 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;

  h2 {
    margin: 0;
    color: var(--admin-text);
    font-size: 20px;
    font-weight: 500;
  }

  .actions {
    display: flex;
    gap: 12px;
    :deep(.el-button--primary.is-disabled) {
      background: var(--admin-surface-elevated);
      border-color: var(--admin-border-soft);
      color: var(--admin-text-muted);
    }
  }
}

.setting-tabs {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;

  :deep(.el-tabs__header) {
    margin: 0 0 12px 0;
    flex-shrink: 0;
  }

  :deep(.el-tabs__nav-wrap) {
    justify-content: center;

    &::after {
      display: none;
    }
  }

  :deep(.el-tabs__nav) {
    float: none;
  }

  :deep(.el-tabs__content) {
    flex: 1;
    overflow: hidden;
  }

  :deep(.el-tab-pane) {
    height: 100%;
    overflow-y: auto;
    padding: 0 16px;

    .setting-form {
      max-width: 95%;
      margin: 0 auto;
    }
  }
}

// 移动端适配
@media (max-width: 768px) {
  .system-settings {
    height: auto;
    :deep(.el-card) { height: auto; overflow: visible; }
    :deep(.el-card .el-card__body) { overflow: visible; }
  }
  .toolbar {
    position: sticky;
    top: 0;
    z-index: 2;
    padding: 12px 0;
    background: var(--admin-surface);
    align-items: center;
    gap: 10px;

    h2 {
      font-size: 18px;
      white-space: nowrap;
    }

    .actions {
      gap: 8px;
      :deep(.el-button) {
        min-height: 44px;
        margin-left: 0;
        padding: 0 12px;
      }
    }
  }

  .setting-tabs {
    overflow: visible;
    :deep(.el-tabs__content) { overflow: visible; }
    :deep(.el-tabs__nav-wrap) {
      justify-content: flex-start;
    }

    :deep(.el-tabs__nav-scroll) {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: none;

      &::-webkit-scrollbar {
        display: none;
      }
    }

    :deep(.el-tabs__nav-wrap.is-scrollable) {
      padding: 0 24px;
    }

    :deep(.el-tab-pane) {
      height: auto;
      padding: 0;
      overflow: visible;

      .setting-form {
        max-width: 100%;
        min-width: 0;
      }
    }
  }

  :deep(.el-tabs__nav-prev), :deep(.el-tabs__nav-next) { line-height: 44px; }
}
</style>
