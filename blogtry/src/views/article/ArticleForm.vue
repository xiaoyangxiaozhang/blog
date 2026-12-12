<template>
  <div class="article-editor-page" v-loading="!ready">
    <!-- 固定顶部导航栏 -->
    <header class="editor-header">
      <div class="header-left">
        <el-button :icon="ArrowLeft" circle @click="handleCancel" title="返回" aria-label="返回文章列表" />
        <span class="page-label">{{ isEdit ? '编辑文章' : '新增文章' }}</span>
      </div>

      <div class="header-center">
        <div class="title-container">
          <input v-model="formData.title" :disabled="!ready" placeholder="请输入文章标题..." aria-label="文章标题" maxlength="200" class="simple-title-input" />
          <button type="button" class="ai-title-button" aria-label="AI 生成文章标题" :disabled="generatingTitle" @click="handleGenerateTitle">
            <i :class="generatingTitle ? 'ri-loader-line is-loading' : 'ri-quill-pen-ai-line'"></i>
          </button>
        </div>
      </div>

      <div class="header-right">
        <el-button @click="drawerVisible = true" :icon="Setting" text>
          文章设置
        </el-button>
        <el-button type="primary" @click="() => handleSave(false)" :loading="loading">
          {{ loading ? '保存中...' : '保存' }}
        </el-button>
      </div>
    </header>

    <!-- 主编辑区域 -->
    <main class="editor-main" v-loading="loading">
      <CodeMirrorEditor v-if="ready" v-model="formData.content" @save="handleSave(false)" />
    </main>

    <!-- 侧边抽屉 - 文章设置 -->
    <el-drawer v-model="drawerVisible" title="文章设置" :size="drawerSize" direction="rtl" class="article-settings-drawer">
      <el-form ref="formRef" 
      :model="formData" 
      label-width="100px"
       label-position="top" 
       class="drawer-form"
       :rules="formRules"
       >
        <div class="form-row">
          <el-form-item label="文章分类" prop="category_id" class="form-col">
            <el-select v-model="formData.category_id" placeholder="请选择或输入分类名称" style="width: 100%" clearable filterable
              allow-create @change="handleCategorySelect">
              <el-option v-for="category in categories" :key="category.id" :label="category.name"
                :value="category.id" />
            </el-select>
          </el-form-item>

          <el-form-item label="文章标签" prop="tag_ids" class="form-col">
            <el-select v-model="formData.tag_ids" placeholder="请选择或输入标签名称" style="width: 100%" multiple clearable
              collapse-tags collapse-tags-tooltip :max-collapse-tags="3" filterable allow-create
              @change="handleTagSelect">
              <el-option v-for="tag in tags" :key="tag.id" :label="tag.name" :value="tag.id" />
            </el-select>
          </el-form-item>
        </div>

        <el-form-item prop="summary">
          <template #label>
            <div class="form-item-header">
              <span>文章摘要</span>
              <i v-if="!generatingSummary" class="ri-quill-pen-ai-line ai-generate-icon"
                @click="handleGenerateSummary"></i>
              <i v-else class="ri-loader-line ai-generate-icon is-loading"></i>
            </div>
          </template>
          <el-input v-model="formData.summary" type="textarea" placeholder="请输入文章摘要，如不填写将自动截取内容前200字符" :rows="3"
            maxlength="150" show-word-limit clearable />
        </el-form-item>

        <el-form-item prop="ai_summary">
          <template #label>
            <div class="form-item-header">
              <span>AI 总结</span>
              <i v-if="!generatingAISummary" class="ri-quill-pen-ai-line ai-generate-icon"
                @click="handleGenerateAISummary"></i>
              <i v-else class="ri-loader-line ai-generate-icon is-loading"></i>
            </div>
          </template>
          <el-input v-model="formData.ai_summary" type="textarea" placeholder="AI 总结" :rows="3" maxlength="300"
            show-word-limit clearable />
        </el-form-item>

        <el-form-item label="文章封面" prop="cover">
          <div class="cover-upload-container">
            <!-- 左侧：上传器/预览 -->
            <div class="cover-left">
              <ImageUploader ref="coverUploaderRef" v-model="formData.cover" upload-type="文章封面" :width="isMobile ? 'min(285px, 100%)' : '285px'"
                height="160px" crop />
            </div>

            <!-- 右侧：在线图片输入和制作封面 -->
            <div class="cover-right">
              <div class="online-image-section">
                <el-input v-model="onlineImageUrl" placeholder="输入在线图片URL" clearable>
                  <template #prepend>
                    <span>在线图片</span>
                  </template>
                </el-input>
              </div>

              <el-button type="primary" @click="handleCoverCommand" class="make-cover-btn">
                制作封面
              </el-button>
            </div>
          </div>
        </el-form-item>

        <div class="form-row">
          <el-form-item label="发布地点" prop="location" class="form-col">
            <el-input v-model="formData.location" :placeholder="locating ? '正在获取地点，可手动填写' : '请输入发布地点，可修改或清空'"
              clearable @input="cancelLocation" @clear="cancelLocation" :aria-busy="locating" />
          </el-form-item>

          <div class="form-col form-switches">
            <el-form-item label="是否置顶" prop="is_top" class="switch-item">
              <el-switch v-model="formData.is_top" />
            </el-form-item>

            <el-form-item label="是否精选" prop="is_essence" class="switch-item">
              <el-switch v-model="formData.is_essence" />
            </el-form-item>

            <el-form-item label="过时提醒" prop="is_outdated" class="switch-item">
              <el-switch v-model="formData.is_outdated" />
            </el-form-item>

            <el-form-item label="是否发布" prop="is_publish" class="switch-item">
              <el-switch v-model="formData.is_publish" />
            </el-form-item>
          </div>
        </div>

        <div v-if="isEdit">
          <el-divider />

          <div class="form-row">
            <el-form-item label="发布时间" class="form-col">
              <el-date-picker v-model="formData.publish_time" type="datetime" placeholder="选择发布时间" style="width: 100%"
                format="YYYY-MM-DD HH:mm:ss" clearable />
            </el-form-item>

            <el-form-item label="更新时间" class="form-col">
              <el-date-picker v-model="formData.update_time" type="datetime" placeholder="选择更新时间" style="width: 100%"
                format="YYYY-MM-DD HH:mm:ss" clearable />
            </el-form-item>
          </div>
        </div>

      </el-form>
      <template #footer>
        <div class="drawer-footer">
          <el-button type="primary" @click="() => handleSave()" :loading="loading" size="large" style="width: 100%">
            {{ loading ? '保存中...' : '保存' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 封面制作对话框 -->
    <CoverMakerDialog v-model="coverMakerVisible" :title="formData.title" :author="authorInfo.name"
      :avatar="authorInfo.avatar" @save="handleCoverMakerSave" />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, shallowRef, onMounted, onUnmounted, computed, watch } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { ElMessage, ElMessageBox, ElLoading } from 'element-plus'
import { Setting, ArrowLeft } from '@element-plus/icons-vue'
import type { FormInstance, FormRules } from 'element-plus'
import { useAuthStore } from '@/stores/auth'
import { useDraftBackup } from './draftBackup'
import { useArticleStore } from '@/stores/article'
import { getArticle } from '@/api/article'
import { getSettingGroup } from '@/api/sysconfig'
import { downloadImage } from '@/api/tools'
import { uploadFile } from '@/api/file'
import { generateAISummary, generateSummary, generateTitle } from '@/api/ai'
import { parseBackendDate, formatForBackend } from '@/utils/date'
import { useMediaQuery } from '@vueuse/core'
import { useAutoLocation } from '@/composables/useAutoLocation'
import ImageUploader from '@/components/common/ImageUploader.vue'
import CodeMirrorEditor from './components/CodeMirrorEditor.vue'
import CoverMakerDialog from './components/CoverMakerDialog.vue'

const isMobile = useMediaQuery('(max-width: 768px)')
const drawerSize = computed(() => isMobile.value ? '100%' : 'min(800px, 100%)')

const route = useRoute()
const router = useRouter()
const formRef = ref<FormInstance>()
const coverUploaderRef = ref<InstanceType<typeof ImageUploader>>()

// 使用 article store
const articleStore = useArticleStore()

const loading = ref(false)
const drawerVisible = ref(false)
const coverMakerVisible = ref(false)
const ready = ref(false)
let disposed = false
const articleId = ref<number | null>(route.name === 'ArticleEdit' ? Number(route.params.id) : null)
const isEdit = computed(() => articleId.value !== null)
const coverFile = ref<File | null>(null)
const onlineImageUrl = ref('') // 在线图片URL
const downloadingImage = ref(false) // 下载图片状态
const generatingAISummary = ref(false) // 生成AI总结状态
const generatingSummary = ref(false) // 生成文章摘要状态
const generatingTitle = ref(false) // 生成标题状态

// 计算属性
const categories = computed(() => articleStore.categories)
const tags = computed(() => articleStore.tags)

// 系统设置数据
const basicSettings = ref<Record<string, string>>({})
const blogSettings = ref<Record<string, string>>({})

// 获取系统设置
const fetchSiteSettings = async () => {
  try {
    const [basic, blog] = await Promise.all([
      getSettingGroup('basic'),
      getSettingGroup('blog')
    ])
    basicSettings.value = basic
    blogSettings.value = blog
  } catch (error) {
    console.error('获取系统设置失败:', error)
  }
}

// 作者名称和头像（从系统设置获取）
const authorInfo = computed(() => {
  const authorName = basicSettings.value['basic.author'] || ''
  return {
    name: `@${authorName}`,
    avatar: basicSettings.value['basic.author_avatar'] || ''
  }
})

// 表单数据
const formData = reactive({
  title: '',
  content: '',
  summary: '',
  ai_summary: '',
  cover: '',
  category_id: undefined as number | undefined,
  tag_ids: [] as number[],
  location: '',
  is_top: false,
  is_essence: false,
  is_outdated: false,
  is_publish: false,
  publish_time: null as Date | null,
  update_time: null as Date | null
})

// 数组和日期需要与编辑中的表单隔离。只将实际发出的快照标记为已保存。
const snapshot = () => ({
  ...formData,
  tag_ids: [...formData.tag_ids],
  publish_time: formData.publish_time && new Date(formData.publish_time),
  update_time: formData.update_time && new Date(formData.update_time)
})
const saved = shallowRef(snapshot())
const pendingCover = () => !!(onlineImageUrl.value.trim() || coverFile.value || coverUploaderRef.value?.getPendingCount())
const hasFormChanged = () => pendingCover() || (Object.keys(formData) as (keyof typeof formData)[]).some(key => {
  if (key === 'tag_ids') return [...formData.tag_ids].sort().join() !== [...saved.value.tag_ids].sort().join()
  if (key === 'publish_time' || key === 'update_time') return formData[key]?.getTime() !== saved.value[key]?.getTime()
  return formData[key] !== saved.value[key]
})

const { locating, fill: fillLocation, cancel: cancelLocation, wait: waitForLocation } = useAutoLocation(
  location => {
    formData.location = location
    saved.value.location = location
  },
  () => !isEdit.value && !formData.location
)

// 表单验证规则
const formRules: FormRules = {
  title: [
    { required: true, message: '请输入文章标题', trigger: 'blur' },
    { min: 1, max: 80, message: '标题长度在 1 到 80 个字符', trigger: 'blur' }
  ]
}

type Backup = {
  articleId: number | null
  fields: ReturnType<typeof snapshot>
  onlineImageUrl: string
  time: number
}

const backup = useDraftBackup<Backup>(useAuthStore().currentUser?.id, articleId.value)
let backupAvailable = true
let restored = false
let backupTimer: ReturnType<typeof setTimeout> | undefined
let draftTimer: ReturnType<typeof setTimeout> | undefined

const disableBackup = () => {
  if (backupAvailable) ElMessage.warning('本机草稿备份不可用，请及时保存文章')
  backupAvailable = false
}

const syncBackup = async (discard = false) => {
  clearTimeout(backupTimer)
  backupTimer = undefined
  if (!ready.value || !backupAvailable) return
  if (discard || !hasFormChanged()) {
    await backup.write().catch(disableBackup)
    return
  }
  const fields = snapshot()
  // 临时预览地址在刷新后不可用，本机备份只保留已上传封面和在线图片地址。
  if (fields.cover.startsWith('blob:')) fields.cover = saved.value.cover
  await backup.write({ articleId: articleId.value, fields, onlineImageUrl: onlineImageUrl.value, time: Date.now() })
    .catch(disableBackup)
}

const canAutoSave = () => !restored && !saved.value.is_publish && !formData.is_publish &&
  !!formData.content.trim() && !pendingCover()

watch([formData, onlineImageUrl], () => {
  if (!ready.value) return
  // 持续输入也定期落盘，避免一直等到停笔才备份。
  backupTimer ??= setTimeout(() => void syncBackup(), 500)
  clearTimeout(draftTimer)
  if (canAutoSave() && hasFormChanged()) {
    draftTimer = setTimeout(() => void save(false), 30000)
  }
}, { deep: true })

// ==================== 数据获取函数 ====================

// 获取文章详情（编辑模式）
const fetchArticle = async (id: number) => {
  const article = await getArticle(id)
  // 填充表单数据
  const data = {
    title: article.title,
    content: article.content,
    summary: article.summary || '',
    ai_summary: article.ai_summary || '',
    cover: article.cover?.startsWith('blob:') ? '' : (article.cover || ''),
    category_id: article.category?.id || undefined,
    tag_ids: article.tags?.map(tag => tag.id) || [],
    location: article.location || '',
    is_top: article.is_top || false,
    is_essence: article.is_essence || false,
    is_outdated: article.is_outdated || false,
    is_publish: article.is_publish || false,
    publish_time: parseBackendDate(article.publish_time),
    update_time: parseBackendDate(article.update_time)
  }

  Object.assign(formData, data)
  saved.value = snapshot()
  articleId.value = id
}

const uploadCover = async () => {
  // 处理封面：优先级为 在线图片 > 制作封面文件 > 上传器文件
  try {
    // 1. 如果有在线图片URL，先下载并上传
    if (onlineImageUrl.value && onlineImageUrl.value.trim()) {
      downloadingImage.value = true
      try {
        // 下载图片
        const downloadResult = await downloadImage({ url: onlineImageUrl.value.trim() })

        // 将base64数据转换为Blob
        const base64Data = downloadResult.data
        const byteCharacters = atob(base64Data)
        const byteNumbers = new Array(byteCharacters.length)
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i)
        }
        const byteArray = new Uint8Array(byteNumbers)
        const blob = new Blob([byteArray], { type: downloadResult.content_type })

        // 创建文件对象并上传
        const file = new File([blob], 'cover.jpg', { type: downloadResult.content_type })
        const uploadResult = await uploadFile(file, '文章封面')
        formData.cover = uploadResult.file_url

        // 清空在线图片URL
        onlineImageUrl.value = ''
      } catch (error: any) {
        ElMessage.error(error.message || '在线图片下载失败')
        return
      } finally {
        downloadingImage.value = false
      }
    }
    // 2. 如果没有在线图片，但有制作封面的文件
    else if (coverFile.value) {
      const result = await uploadFile(coverFile.value, '文章封面')
      formData.cover = result.file_url
      coverFile.value = null // 清理文件对象
    }
    // 3. 最后处理 ImageUploader 中的文件
    else if (coverUploaderRef.value) {
      await coverUploaderRef.value.uploadPendingFile()
    }
  } catch (error: any) {
    ElMessage.error(error.message || '封面上传失败')
    return
  }

  return true
}

// 手动、定时、离开页面共用同一个写入入口。新建成功的 ID 在后续保存中始终复用。
const persist = async (manual: boolean): Promise<boolean> => {
  if (!ready.value) return false
  if (manual) {
    if (!formData.title.trim()) {
      ElMessage.error('请输入文章标题')
      return false
    }
    if (!formData.content.trim()) {
      ElMessage.error('请输入文章内容')
      return false
    }
    if (formRef.value && !await formRef.value.validate().catch(() => false)) return false
    await waitForLocation()
    if (!await uploadCover()) return false
  } else if (!canAutoSave() || !hasFormChanged()) {
    return false
  }

  const fields = snapshot()
  if (!fields.content.trim() || (manual && !fields.title.trim())) {
    ElMessage.warning('请填写标题和正文后再保存')
    return false
  }

  const data = {
    ...fields,
    title: fields.title.trim() || `未命名草稿 ${new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}`,
    summary: fields.summary.trim(),
    ai_summary: fields.ai_summary.trim(),
    location: fields.location.trim(),
    publish_time: formatForBackend(fields.publish_time),
    update_time: formatForBackend(fields.update_time)
  }
  if (!data.summary) {
    data.summary = data.content.replace(/[#*`>\-\[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200)
  }
  if (articleId.value) {
    await articleStore.updateArticleById(articleId.value, data)
  } else {
    const article = await articleStore.addArticle(data)
    if (!article?.id) throw new Error('保存未返回文章编号，请检查文章列表')
    articleId.value = article.id
  }
  saved.value = fields
  if (!hasFormChanged()) clearTimeout(draftTimer)
  restored = false
  await syncBackup()
  if (manual) ElMessage.success(hasFormChanged() ? '已保存上一版，仍有新修改' : '文章保存成功')
  return true
}

let saving: Promise<boolean> | undefined
let saveFailed = false
const save = (manual: boolean): Promise<boolean> => {
  if (saving && (!manual || loading.value)) return saving
  clearTimeout(draftTimer)
  if (manual) loading.value = true
  const current: Promise<boolean> = (saving ?? Promise.resolve(true))
    .then(ok => ok && persist(manual))
    .catch(error => {
      if (!articleStore.articleError) ElMessage.error(error?.message || '文章保存失败')
      return false
    })
    .then(ok => {
      saveFailed = !ok
      if (saving === current) {
        saving = undefined
        loading.value = false
      }
      return ok
    })
  saving = current
  return current
}

const handleSave = async (autoRedirect = true) => {
  if (loading.value || !ready.value) return
  if (await save(true) && autoRedirect && !hasFormChanged()) {
    await router.push('/articles')
  }
}

// 取消操作
const handleCancel = () => {
  // 直接跳转，由路由守卫处理未保存提示
  router.push('/articles')
}

// 生成AI总结
const handleGenerateAISummary = async () => {
  if (!formData.content.trim()) {
    ElMessage.warning('请先输入文章内容')
    return
  }

  generatingAISummary.value = true
  try {
    const result = await generateAISummary({ content: formData.content })
    formData.ai_summary = result.summary
    ElMessage.success('AI总结生成成功')
  } catch (error: any) {
    ElMessage.error(error.message || 'AI总结生成失败')
  } finally {
    generatingAISummary.value = false
  }
}

// 生成文章摘要
const handleGenerateSummary = async () => {
  if (!formData.content.trim()) {
    ElMessage.warning('请先输入文章内容')
    return
  }

  generatingSummary.value = true
  try {
    const result = await generateSummary({ content: formData.content })
    formData.summary = result.summary
    ElMessage.success('文章摘要生成成功')
  } catch (error: any) {
    ElMessage.error(error.message || '文章摘要生成失败')
  } finally {
    generatingSummary.value = false
  }
}

// 生成标题
const handleGenerateTitle = async () => {
  if (!formData.content.trim()) {
    ElMessage.warning('请先输入文章内容')
    return
  }

  generatingTitle.value = true
  try {
    const result = await generateTitle({ content: formData.content })
    if (result.title) {
      formData.title = result.title
      ElMessage.success('标题生成成功')
    } else {
      ElMessage.warning('未生成有效标题')
    }
  } catch (error: any) {
    ElMessage.error(error.message || '标题生成失败')
  } finally {
    generatingTitle.value = false
  }
}

// 创建新项目的通用函数
const createNewItem = async (name: string, createFn: Function, refreshFn: Function, type: 'category' | 'tag') => {
  const maxLength = type === 'category' ? 50 : 50
  if (name.length > maxLength) {
    ElMessage.error(`${type === 'category' ? '分类' : '标签'}名称不能超过${maxLength}个字符`)
    return null
  }

  const loadingInstance = ElLoading.service({
    lock: true,
    text: `正在创建${type === 'category' ? '分类' : '标签'}...`,
    background: 'rgba(0, 0, 0, 0.7)'
  })

  try {
    const newItem = await createFn({ name, description: '', sort: 0 })
    await refreshFn()
    loadingInstance.close()
    ElMessage.success(`${type === 'category' ? '分类' : '标签'}"${name}"创建成功`)
    return newItem
  } catch {
    loadingInstance.close()
    ElMessage.error(`创建${type === 'category' ? '分类' : '标签'}失败`)
    return null
  }
}

// 处理分类选择变化
const handleCategorySelect = async (value: any) => {
  if (typeof value !== 'string') return

  const categoryName = value.trim()
  if (!categoryName) {
    formData.category_id = undefined
    return
  }

  // 检查是否已存在
  const existing = categories.value.find(cat =>
    cat.name.toLowerCase() === categoryName.toLowerCase()
  )
  if (existing) {
    formData.category_id = existing.id
    ElMessage.info(`已选择现有分类"${existing.name}"`)
    return
  }

  // 创建新分类
  const newCategory = await createNewItem(categoryName, articleStore.addCategory, articleStore.fetchCategories, 'category')
  if (newCategory) {
    formData.category_id = newCategory.id
  } else {
    formData.category_id = undefined
  }
}

// 处理标签选择变化
const handleTagSelect = async (values: any[]) => {
  const { validIds, newNames } = values.reduce(
    (acc, value) => {
      if (typeof value === 'string') {
        const tagName = value.trim()
        if (!tagName || tagName.length > 50) return acc

        const existing = tags.value.find(tag =>
          tag.name.toLowerCase() === tagName.toLowerCase()
        )
        if (existing) {
          acc.validIds.push(existing.id)
          ElMessage.info(`已选择现有标签"${existing.name}"`)
        } else {
          acc.newNames.push(tagName)
        }
      } else if (typeof value === 'number') {
        acc.validIds.push(value)
      }
      return acc
    },
    { validIds: [] as number[], newNames: [] as string[] }
  )

  formData.tag_ids = validIds

  // 批量创建新标签
  if (newNames.length > 0) {
    const loadingInstance = ElLoading.service({
      lock: true,
      text: `正在创建${newNames.length}个新标签...`,
      background: 'rgba(0, 0, 0, 0.7)'
    })

    let successCount = 0
    for (const tagName of newNames) {
      const newTag = await createNewItem(tagName, articleStore.addTag, articleStore.fetchTags, 'tag')
      if (newTag) {
        formData.tag_ids.push(newTag.id)
        successCount++
      }
    }

    loadingInstance.close()
    if (successCount > 0) {
      ElMessage.success(`成功创建${successCount}个新标签`)
    }
  }
}

const restoreBackup = async () => {
  const local = await backup.read().catch(disableBackup)
  if (!local || disposed) return
  const time = new Date(local.time).toLocaleString('zh-CN')
  const shouldRestore = await ElMessageBox.confirm(
    `发现 ${time} 的本机草稿「${local.fields.title || '未命名'}」。恢复后请核对内容，再手动保存。未上传的封面需重新选择。`,
    '恢复未保存的修改？', {
      confirmButtonText: '恢复草稿', cancelButtonText: '丢弃本机草稿', showClose: false,
      closeOnClickModal: false, closeOnPressEscape: false
    }
  ).then(() => true, () => false)
  if (!shouldRestore) {
    await backup.write().catch(disableBackup)
    return
  }
  // 新建页曾经成功保存过，恢复时须继续更新同一篇文章。
  if (!articleId.value && local.articleId) await fetchArticle(local.articleId)
  Object.assign(formData, local.fields)
  onlineImageUrl.value = local.onlineImageUrl
  restored = true
}

const onPageHidden = () => {
  if (document.hidden && ready.value && hasFormChanged()) void syncBackup()
}
const beforeUnload = (event: BeforeUnloadEvent) => {
  if (!ready.value || !hasFormChanged()) return
  void syncBackup()
  event.preventDefault()
  event.returnValue = true
}

onMounted(async () => {
  void Promise.allSettled([articleStore.fetchCategories(), articleStore.fetchTags(), fetchSiteSettings()])
  try {
    if (isEdit.value) {
      if (!articleId.value) throw new Error('无效的文章ID')
      await fetchArticle(articleId.value)
    }
    if (disposed) return
    await restoreBackup()
  } catch {
    if (disposed) return
    ElMessage.error('获取文章详情失败')
    await router.push('/articles')
    return
  }
  if (disposed) return
  ready.value = true
  if (!isEdit.value && !restored) void fillLocation()
  document.addEventListener('visibilitychange', onPageHidden)
  window.addEventListener('beforeunload', beforeUnload)
})

onUnmounted(() => {
  disposed = true
  ready.value = false
  clearTimeout(backupTimer)
  clearTimeout(draftTimer)
  document.removeEventListener('visibilitychange', onPageHidden)
  window.removeEventListener('beforeunload', beforeUnload)
  if (formData.cover.startsWith('blob:')) URL.revokeObjectURL(formData.cover)
})

// 处理封面制作按钮点击
const handleCoverCommand = async () => {
  // 确保系统设置已加载
  if (!basicSettings.value.author) {
    await fetchSiteSettings()
  }
  coverMakerVisible.value = true
}

// 处理封面保存
const handleCoverMakerSave = async (imageUrl: string) => {
  try {
    // imageUrl 是 data URL，直接转换为 blob
    const fetchResponse = await fetch(imageUrl)
    const blob = await fetchResponse.blob()
    const file = new File([blob], 'cover.png', { type: 'image/png' })

    // 保存文件对象并创建预览
    coverFile.value = file
    formData.cover = URL.createObjectURL(blob)
  } catch (error) {
    console.error('封面制作错误:', error)
    ElMessage.error('封面制作失败')
  }
}

onBeforeRouteLeave(async () => {
  if (!ready.value) return true
  if (saving && !await saving) return false
  if (!hasFormChanged()) {
    // 撤销到已保存版本后快速离开时，及时清除上一轮本机备份。
    if (backupTimer !== undefined || restored) await syncBackup(true)
    return true
  }

  clearTimeout(draftTimer)
  if (canAutoSave() && !saveFailed) {
    if (!await save(false) || hasFormChanged()) return false
    ElMessage.info('内容已自动保存为草稿')
    return true
  }

  // 发布状态变更、已发布文章、恢复的本机稿和未完成的草稿都要由作者决定。
  const canSubmit = !!formData.content.trim() && !!formData.title.trim()
  const publish = formData.is_publish && !saved.value.is_publish
  try {
    await ElMessageBox.confirm(
      canSubmit ? '当前文章有未保存的修改，是否保存后退出？' : '文章标题或正文为空，请继续编辑后再保存。',
      '离开编辑器', {
        type: 'warning',
        confirmButtonText: !canSubmit ? '继续编辑' : publish ? '发布并退出' : '保存并退出',
        cancelButtonText: '放弃修改',
        distinguishCancelAndClose: true
      }
    )
  } catch (action) {
    if (action !== 'cancel') return false
    await syncBackup(true)
    return true
  }
  return canSubmit && await save(true) && !hasFormChanged()
})
</script>

<style scoped lang="scss">
.article-editor-page {
  height: 100dvh;
  background: var(--admin-bg);
  display: flex;
  flex-direction: column;
  overflow: hidden; // 防止整体页面滚动

  // 固定顶部导航栏
  .editor-header {
    position: sticky;
    top: 0;
    z-index: 100;
    background: color-mix(in srgb, var(--admin-surface) 92%, transparent);
    backdrop-filter: blur(10px);
    border-bottom: 1px solid var(--admin-border);
    padding: 12px 24px;
    display: flex;
    align-items: center;
    gap: 16px;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.2);

    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-shrink: 0;

      .page-label {
        font-size: 14px;
        font-weight: 500;
        color: var(--admin-text-secondary);
        white-space: nowrap;
      }
    }

    .header-center {
      flex: 1;
      min-width: 0;
      border: 1px solid var(--admin-border);
      border-radius: var(--admin-radius-control);
      position: relative;

      .title-container {
        position: relative;
        width: 100%;
      }

      .simple-title-input {
        width: 100%;
        border: none;
        outline: none;
        font-size: 16px;
        font-weight: 500;
        color: var(--admin-text);
        background: transparent;
        padding: 8px 36px 8px 12px;
        border-radius: 4px;
        transition: background-color 0.2s;
        min-height: 44px;
        &:focus-visible { outline: 2px solid var(--admin-brand); outline-offset: -2px; }

        &::placeholder {
          color: var(--admin-text-muted);
          font-weight: 400;
        }
      }

      .ai-title-button {
        position: absolute;
        right: 0;
        top: 50%;
        transform: translateY(-50%);
        font-size: 18px;
        width: 44px;
        height: 44px;
        border: 0;
        border-radius: 8px;
        color: var(--admin-brand);
        background: transparent;
        cursor: pointer;
        opacity: 0.8;
        line-height: 0;

        .is-loading {
          animation: spin 1s linear infinite;
        }
      }
    }

    .header-right {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }

    @media (max-width: 768px) {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      padding: 8px 12px;
      gap: 8px;
      box-shadow: none;
      .header-left { gap: 6px; }
      .page-label { font-size: 12px; }
      .header-right { gap: 4px; }
      :deep(.el-button) { min-height: 44px; margin-left: 0; padding: 0 12px; }
      :deep(.el-button.is-circle) { width: 44px; padding: 0; }

      .header-center {
        grid-column: 1 / -1;
        grid-row: 2;
      }
    }
  }

  // 主编辑区域
  .editor-main {
    flex: 1;
    display: flex;
    overflow: hidden;
    min-height: 0; // 修复 flex 子元素高度问题
  }

  // 抽屉内的表单
  :deep(.el-drawer__body) {
    padding: 24px;

    .el-form-item {
      margin-bottom: 24px;
    }

    .el-form-item__label {
      font-weight: 500;
      color: var(--admin-text);
      margin-bottom: 8px;
      font-size: 14px;
    }
  }

  // 两列布局
  .drawer-form {
    .form-item-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      gap: 12px;
      margin-bottom: 8px;
      font-weight: 500;
      color: var(--admin-text);

      .ai-generate-icon {
        font-size: 14px;
        cursor: pointer;
        transition: color 0.2s, opacity 0.2s;
        opacity: 0.8;

        &.is-loading {
          animation: spin 1s linear infinite;
        }
      }
    }

    .form-row {
      display: flex;
      gap: 20px;
      margin-bottom: 0;

      .form-col {
        flex: 1;
        min-width: 0; // 防止内容溢出
      }

      .form-switches {
        display: flex;
        gap: 20px;

        .switch-item {
          flex: 1;
        }
      }

      // 响应式：小屏幕时改为单列
      @media (max-width: 768px) {
        flex-direction: column;
        gap: 0;

        .form-switches {
          flex-direction: column;
          gap: 0;
        }
      }
    }
  }

  :deep(.el-divider) {
    margin: 28px 0;
  }

  // 抽屉底部保存按钮
  .drawer-footer {
    padding-bottom: env(safe-area-inset-bottom);
  }

  // 加载状态优化
  :deep(.el-loading-mask) {
    background-color: rgba(14, 14, 14, 0.78);
    backdrop-filter: blur(4px);
  }

  // 封面上传容器
  .cover-upload-container {
    display: flex;
    gap: 20px;
    align-items: flex-start;

    .cover-left {
      flex-shrink: 0;
    }

    .cover-right {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-width: 0;

      .online-image-section {
        width: 100%;

        :deep(.el-input-group__prepend) {
          padding: 0 12px;
          background-color: var(--admin-surface-soft);
          border-color: var(--admin-border);
          color: var(--admin-text-secondary);
          font-size: 13px;
        }
      }

      .make-cover-btn {
        width: 100%;
        max-width: 285px;
      }
    }

    // 响应式：小屏幕时改为上下布局
    @media (max-width: 768px) {
      flex-direction: column;

      .cover-right {
        width: 100%;

        .make-cover-btn {
          max-width: none;
        }
      }
    }
  }
}

.ai-title-button:focus-visible { outline: 2px solid var(--admin-brand); outline-offset: 2px; }
:global(.article-settings-drawer .el-drawer__footer) { border-top: 1px solid var(--admin-border); }
@media (max-width: 768px) {
  :global(.article-settings-drawer .el-drawer__body) { padding: 16px; }
  :global(.article-settings-drawer .el-drawer__close-btn) { width: 44px; height: 44px; }
  :global(.article-settings-drawer .el-input__wrapper), :global(.article-settings-drawer .el-select__wrapper) { min-height: 44px; }
  :global(.article-settings-drawer input), :global(.article-settings-drawer textarea) { font-size: 16px; }
  .cover-left { max-width: 100%; }
}

// 旋转动画
@keyframes spin {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}
</style>
