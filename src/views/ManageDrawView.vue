<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { Check, Clipboard, Copy, ExternalLink, LoaderCircle, OctagonX, Users } from 'lucide-vue-next'
import { api, type ManagedDraw } from '../api'

const route = useRoute()
const manageCode = computed(() => String(route.params.manageCode))
const draw = ref<ManagedDraw | null>(null)
const loading = ref(true)
const error = ref('')
const copied = ref(false)
const copyError = ref('')
const closing = ref(false)
let timer: number | undefined

const shareUrl = computed(() => draw.value ? `${window.location.origin}${import.meta.env.BASE_URL}d/${draw.value.shareCode}` : '')
const progress = computed(() => draw.value ? Math.round((draw.value.entries.length / draw.value.participantLimit) * 100) : 0)
const modeNames: Record<ManagedDraw['mode'], string> = { color: '颜色', event: '事件', number: '数字', date: '日期', person: '人员', group: '分组', yesno: '是 / 否', custom: '自定义' }

async function load(silent = false) {
  if (!silent) loading.value = true
  try {
    draw.value = await api.getManaged(manageCode.value)
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '加载失败'
  } finally {
    loading.value = false
  }
}

function copyWithSelection(text: string) {
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.left = '-9999px'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  textarea.setSelectionRange(0, textarea.value.length)

  try {
    return document.execCommand('copy')
  } finally {
    textarea.remove()
  }
}

async function copyLink() {
  copyError.value = ''

  try {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareUrl.value)
    } else if (!copyWithSelection(shareUrl.value)) {
      throw new Error('浏览器拒绝复制操作')
    }
  } catch {
    if (!copyWithSelection(shareUrl.value)) {
      copyError.value = '复制失败，请长按或选中上方链接手动复制'
      return
    }
  }

  copied.value = true
  window.setTimeout(() => (copied.value = false), 1800)
}

async function closeDraw() {
  if (!window.confirm('结束后将不能再参与抽签，确认结束吗？')) return
  closing.value = true
  try {
    await api.closeDraw(manageCode.value)
    await load(true)
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '操作失败'
  } finally {
    closing.value = false
  }
}

onMounted(async () => {
  await load()
  timer = window.setInterval(() => load(true), 5000)
})
onBeforeUnmount(() => window.clearInterval(timer))
</script>

<template>
  <section class="manage-workspace">
    <div v-if="loading" class="state-card"><LoaderCircle class="spin" :size="28" /><span>正在准备管理页…</span></div>
    <div v-else-if="!draw" class="state-card error-state"><OctagonX :size="32" /><h1>管理链接无效</h1><p>{{ error }}</p></div>

    <template v-else>
      <div class="manage-title-row">
        <div>
          <span class="status-badge" :class="draw.status">{{ draw.status === 'open' ? '进行中' : '已结束' }}</span>
          <h1>{{ draw.title }}</h1>
          <p>这是私密管理页，请勿把当前页面地址分享给参与者。</p>
        </div>
        <button v-if="draw.status === 'open'" class="danger-button" :disabled="closing" @click="closeDraw">结束抽签</button>
      </div>

      <div class="share-panel">
        <div class="share-icon"><ExternalLink :size="22" /></div>
        <div class="share-copy"><strong>参与链接</strong><span>{{ shareUrl }}</span></div>
        <button class="copy-button" @click="copyLink">
          <Check v-if="copied" :size="18" />
          <Copy v-else :size="18" />
          {{ copied ? '已复制' : '复制链接' }}
        </button>
        <span v-if="copyError" class="copy-error" role="alert">{{ copyError }}</span>
      </div>

      <div class="stats-grid">
        <article class="stat-card">
          <div class="stat-label"><Users :size="18" /> 参与进度</div>
          <strong>{{ draw.entries.length }}<small> / {{ draw.participantLimit }} 人</small></strong>
          <div class="progress-track"><span :style="{ width: `${progress}%` }"></span></div>
        </article>
        <article class="stat-card">
          <div class="stat-label"><Clipboard :size="18" /> 抽签规则</div>
          <strong class="rule-stat">{{ draw.allowDuplicateResults ? '结果可重复' : '结果不重复' }}</strong>
          <p>{{ modeNames[draw.mode] }}抽签 · {{ draw.allowMultipleEntries ? `每人最多 ${draw.maxEntriesPerParticipant} 次` : '每人限抽 1 次' }} · 共 {{ draw.options.length }} 个签面</p>
        </article>
      </div>

      <section class="results-panel">
        <div class="panel-heading"><div><h2>抽签结果</h2><p>页面每 5 秒自动更新</p></div><span>{{ draw.entries.length }} 条</span></div>
        <div v-if="!draw.entries.length" class="empty-results"><Users :size="28" /><strong>还没有人参与</strong><span>复制上方链接，邀请朋友来抽签</span></div>
        <div v-else class="result-list">
          <div v-for="(entry, index) in draw.entries" :key="entry.id" class="result-row">
            <span class="result-index">{{ index + 1 }}</span>
            <strong>{{ entry.participantName }}</strong>
            <span class="option-chip"><i v-if="draw.mode === 'color'" :style="{ background: entry.option.color }"></i>{{ entry.option.label }}</span>
            <time>{{ new Date(entry.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) }}</time>
          </div>
        </div>
      </section>
    </template>
  </section>
</template>
