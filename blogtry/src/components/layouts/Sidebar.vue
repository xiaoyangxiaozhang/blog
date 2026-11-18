<template>
  <div class="sidebar-container">
  <div class="sidebar" :class="{ 'is-collapse': isCollapse }">
    <div class="logo">
      <img class="logo-mark" :class="{ 'is-default-logo': logoUrl === DEFAULT_SITE_LOGO }" :src="logoUrl" alt="" aria-hidden="true" />
      <span v-show="!isCollapse" class="logo-label">小羊管理系统</span>
    </div>
    <el-menu class="admin-menu" :default-active="route.path" :collapse="isCollapse" background-color="transparent"
      text-color="var(--admin-text-muted)" active-text-color="var(--admin-brand)" router @select="handleMenuSelect">
      <el-menu-item v-if="isSuperAdmin" index="/">
        <i class="ri-dashboard-2-line ri-lg"></i>
        <template #title><span>仪表盘</span></template>
      </el-menu-item>
      <el-menu-item v-if="isSuperAdmin" index="/recruitment">
        <i class="ri-briefcase-line ri-lg"></i>
        <template #title><span>招聘进展</span></template>
      </el-menu-item>


      <el-sub-menu v-if="isSuperAdmin" index="content">
        <template #title>
          <i class="ri-layout-2-line ri-lg"></i>
          <span>内容管理</span>
        </template>
        <el-menu-item index="/articles">
          <i class="ri-article-line ri-lg"></i>
          <template #title>文章管理</template>
        </el-menu-item>
        <el-menu-item index="/moments">
          <i class="ri-chat-3-line ri-lg"></i>
          <template #title>动态管理</template>
        </el-menu-item>
      </el-sub-menu>

      <el-sub-menu v-if="isSuperAdmin" index="interaction">
        <template #title>
          <i class="ri-chat-2-line ri-lg"></i>
          <span>互动管理</span>
        </template>
        <el-menu-item index="/friends">
          <i class="ri-links-line ri-lg"></i>
          <template #title>友链管理</template>
        </el-menu-item>
        <el-menu-item index="/comments">
          <i class="ri-message-3-line ri-lg"></i>
          <template #title>评论管理</template>
        </el-menu-item>
        <el-menu-item index="/rssfeeds">
          <i class="ri-rss-line ri-lg"></i>
          <template #title>RSS订阅</template>
        </el-menu-item>
        <el-menu-item index="/feedback">
          <i class="ri-feedback-line ri-lg"></i>
          <template #title>反馈投诉</template>
        </el-menu-item>
      </el-sub-menu>

      <el-sub-menu v-if="isSuperAdmin" index="management">
        <template #title>
          <i class="ri-admin-line ri-lg"></i>
          <span>系统管理</span>
        </template>
        <el-menu-item index="/users">
          <i class="ri-team-line ri-lg"></i>
          <template #title>用户管理</template>
        </el-menu-item>
        <el-menu-item index="/files">
          <i class="ri-folder-image-line ri-lg"></i>
          <template #title>文件管理</template>
        </el-menu-item>
        <el-menu-item index="/menus">
          <i class="ri-menu-line ri-lg"></i>
          <template #title>菜单管理</template>
        </el-menu-item>
        <el-menu-item index="/visits">
          <i class="ri-file-list-3-line ri-lg"></i>
          <template #title>访问日志</template>
        </el-menu-item>
        <el-menu-item index="/systems">
          <i class="ri-information-line ri-lg"></i>
          <template #title>系统信息</template>
        </el-menu-item>
        <el-menu-item index="/quotas">
          <i class="ri-wallet-3-line ri-lg"></i>
          <template #title>额度管理</template>
        </el-menu-item>
        <el-menu-item index="/settings">
          <i class="ri-settings-3-line ri-lg"></i>
          <template #title>系统设置</template>
        </el-menu-item>
      </el-sub-menu>
      <el-sub-menu index="kimidou">
        <template #title>
          <i class="ri-heart-3-line ri-lg"></i>
          <span>基米斗管理</span>
        </template>
        <el-menu-item index="/kimidou/moments">
          <i class="ri-chat-smile-2-line ri-lg"></i>
          <template #title>{{ isAdminOrAbove ? '动态管理' : '我的动态' }}</template>
        </el-menu-item>
        <el-menu-item index="/kimidou/profile">
          <i class="ri-user-settings-line ri-lg"></i>
          <template #title>个人资料</template>
        </el-menu-item>
        <template v-if="isAdminOrAbove">
          <el-menu-item index="/kimidou/users">
            <i class="ri-team-line ri-lg"></i>
            <template #title>用户管理</template>
          </el-menu-item>
          <el-menu-item index="/kimidou/comments">
            <i class="ri-message-3-line ri-lg"></i>
            <template #title>评论管理</template>
          </el-menu-item>
          <el-menu-item index="/kimidou/settings">
            <i class="ri-image-edit-line ri-lg"></i>
            <template #title>社区设置</template>
          </el-menu-item>
          <el-menu-item index="/kimidou/files">
            <i class="ri-folder-image-line ri-lg"></i>
            <template #title>社区文件</template>
          </el-menu-item>
        </template>
      </el-sub-menu>
    </el-menu>
  </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { DEFAULT_SITE_LOGO, useSiteLogo } from '@/composables/useSiteLogo'

const route = useRoute()
const authStore = useAuthStore()
const logoUrl = useSiteLogo()
const isSuperAdmin = computed(() => authStore.isSuperAdmin())
const isAdminOrAbove = computed(() => authStore.isAdminOrAbove())

defineProps<{
  isCollapse: boolean
}>()

const emit = defineEmits(['menu-click'])

// 菜单选择事件处理
const handleMenuSelect = () => {
  emit('menu-click')
}
</script>

<style scoped lang="scss">
.sidebar-container { height: 100%; min-height: 0; }
.sidebar {
  height: 100%;
  padding: 0 10px;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: thin;

  .logo {
    height: 64px;
    padding: 10px 8px;
    margin-bottom: 8px;
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: 10px;

    .logo-mark {
      width: 34px;
      height: 34px;
      display: block;
      flex: 0 0 34px;
      object-fit: cover;
      border-radius: var(--admin-radius-control);
      box-shadow: 0 0 24px var(--admin-brand-soft);
    }

    .logo-mark.is-default-logo { filter: invert(1); }

    .logo-label {
      color: var(--admin-text);
      font-size: 15px;
      letter-spacing: 0.02em;
      font-weight: 600;
      white-space: nowrap;
    }
  }

  &.is-collapse {
    .logo {
      padding: 10px 4px;
      justify-content: center;
    }
  }

  :deep(.el-menu) {
    border-right: none;
    background: transparent;

    .el-menu-item,
    .el-sub-menu__title {
      height: 44px;
      line-height: 44px;
      margin: 2px 0;
      border-radius: var(--admin-radius-control);
      font-size: 14px;
      transition: background-color 180ms ease, color 180ms ease;

      i {
        width: 20px;
        margin-right: 10px;
        color: currentColor;
      }

      &:hover {
        background: color-mix(in srgb, var(--admin-text) 5%, transparent);
        color: var(--admin-text);
      }
    }

    .el-menu-item.is-active {
      background: var(--admin-brand-soft);
      color: var(--admin-brand);
      font-weight: 500;
    }

    .el-sub-menu .el-menu {
      background: transparent;
      padding: 2px 0 4px 14px;

      .el-menu-item {
        min-width: 0;
        padding-left: 28px !important;
        font-size: 13px;
      }
    }
  }
}
:global(:root[data-admin-theme='light'] .sidebar .logo .logo-mark.is-default-logo) { filter: none; }
</style>
