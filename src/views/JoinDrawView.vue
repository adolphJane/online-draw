<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { CircleCheck, LoaderCircle, LockKeyhole, PartyPopper, RefreshCw, Ticket, Users } from 'lucide-vue-next'
import { api, type DrawOption, type PublicDraw } from '../api'

const route = useRoute()
const shareCode = computed(() => String(route.params.shareCode))
const draw = ref<PublicDraw | null>(null)
const name = ref('')
const result = ref<{ participantName: string; option: DrawOption } | null>(null)
const myResults = ref<Array<{ participantName: string; option: DrawOption }>>([])
const loading = ref(true)
const drawing = ref(false)
const refreshing = ref(false)
const error = ref('')
const refreshError = ref('')
const progress = computed(() => draw.value ? Math.min(100, Math.round(draw.value.participantCount / draw.value.participantLimit * 100)) : 0)

async function load() {
  try {
    draw.value = await api.getDraw(shareCode.value)
    myResults.value = draw.value.myResults
    result.value = myResults.value.at(-1) || null
    if (result.value) name.value = result.value.participantName
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '加载失败'
  } finally {
    loading.value = false
  }
}

async function refreshResults() {
  refreshing.value = true
  refreshError.value = ''
  try {
    draw.value = await api.getDraw(shareCode.value)
    myResults.value = draw.value.myResults
    result.value = myResults.value.at(-1) || null
  } catch (caught) {
    refreshError.value = caught instanceof Error ? caught.message : '更新失败，请稍后再试'
  } finally {
    refreshing.value = false
  }
}

async function claim() {
  error.value = ''
  if (!name.value.trim()) return void (error.value = '先留下你的名字吧')
  drawing.value = true
  try {
    await new Promise((resolve) => setTimeout(resolve, 650))
    const response = await api.claim(shareCode.value, name.value.trim())
    result.value = response
    if (!response.existing) myResults.value.push({ participantName: response.participantName, option: response.option })
    if (draw.value) {
      draw.value.overallResults = response.overallResults
      draw.value.participantCount = response.overallResults.length
    }
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '抽签失败，请稍后重试'
  } finally {
    drawing.value = false
  }
}

onMounted(load)
</script>

<template>
  <section class="join-workspace">
    <div v-if="loading" class="state-card"><LoaderCircle class="spin" :size="28" /><span>正在打开抽签…</span></div>

    <div v-else-if="!draw" class="state-card error-state">
      <Ticket :size="32" />
      <h1>没有找到这个抽签</h1>
      <p>{{ error }}</p>
      <RouterLink class="secondary-button" to="/">我也创建一个</RouterLink>
    </div>

    <template v-else>
      <div class="join-header">
        <span class="eyebrow"><Ticket :size="15" /> 等你来抽</span>
        <h1>{{ draw.title }}</h1>
        <div class="progress-line">
          <span>{{ draw.participantCount }} / {{ draw.participantLimit }} {{ draw.allowMultipleEntries ? '次已抽取' : '人已参与' }}</span>
          <span>{{ draw.allowDuplicateResults ? '结果可以重复' : '结果不会重复' }}</span>
        </div>
      </div>

      <div v-if="result" class="result-card" :class="{ 'text-result': draw.mode !== 'color' }" :style="{ '--result-color': result.option.color }">
        <div class="result-confetti"><PartyPopper :size="30" /></div>
        <span class="result-kicker">{{ result.participantName }}，你抽到的是</span>
        <div v-if="draw.mode === 'color'" class="result-swatch"></div>
        <h2>{{ result.option.label }}</h2>
        <p>结果已经保存，刷新页面也不会改变。</p>
        <div class="saved-note"><CircleCheck :size="18" /> 已记录本次结果</div>
        <div v-if="draw.allowMultipleEntries" class="repeat-area">
          <p v-if="myResults.length > 1" class="result-history">此前抽到：{{ myResults.slice(0, -1).map((item) => item.option.label).join('、') }}</p>
          <p v-if="error" class="form-error" role="alert">{{ error }}</p>
          <button class="primary-button" :disabled="drawing || draw.status !== 'open' || draw.participantCount >= draw.participantLimit || myResults.length >= draw.maxEntriesPerParticipant" @click="claim">
            <LoaderCircle v-if="drawing" class="spin" :size="20" />
            {{ drawing ? '正在抽取…' : myResults.length >= draw.maxEntriesPerParticipant ? '已达到个人次数上限' : draw.status !== 'open' || draw.participantCount >= draw.participantLimit ? '抽签已结束' : '再抽一次' }}
          </button>
          <span class="repeat-count">已抽 {{ myResults.length }} / {{ draw.maxEntriesPerParticipant }} 次</span>
        </div>
      </div>

      <form v-else-if="draw.status === 'open' && draw.participantCount < draw.participantLimit" class="join-card" @submit.prevent="claim">
        <div class="ticket-stack" aria-hidden="true">
          <div class="ticket-shape ticket-back"></div>
          <div class="ticket-shape ticket-front"><span>?</span></div>
        </div>
        <div class="field-group">
          <label for="participant-name">你的名字</label>
          <input id="participant-name" v-model="name" maxlength="40" autocomplete="name" placeholder="输入昵称或姓名" :disabled="draw.status !== 'open'" />
        </div>
        <p v-if="error" class="form-error" role="alert">{{ error }}</p>
        <button class="primary-button" type="submit" :disabled="drawing || draw.status !== 'open' || draw.participantCount >= draw.participantLimit">
          <LoaderCircle v-if="drawing" class="spin" :size="20" />
          {{ draw.status !== 'open' ? '抽签已结束' : draw.participantCount >= draw.participantLimit ? '名额已抽完' : drawing ? '正在抽取…' : '抽一个' }}
        </button>
        <p class="privacy-note"><LockKeyhole :size="14" /> 抽取后可查看本场结果；满员或结束后，持链接者也可查看</p>
      </form>

      <div v-else class="draw-finished-note"><CircleCheck :size="22" /><span>抽签已结束，下方是本场的完整结果。</span></div>

      <section v-if="draw.overallResults !== null" class="overall-panel" aria-labelledby="overall-heading">
        <div class="overall-heading">
          <div class="overall-heading-copy">
            <span class="overall-eyebrow"><Users :size="16" /> 本场记录</span>
            <h2 id="overall-heading">整体抽签结果</h2>
            <p>{{ draw.status === 'closed' || progress === 100 ? '本场抽签已完成' : '还有人可以参与，结果会继续更新' }}</p>
          </div>
          <div class="overall-count"><strong>{{ draw.participantCount }}</strong><span>/ {{ draw.participantLimit }} 次</span></div>
        </div>
        <div class="overall-progress"><span :style="{ width: `${progress}%` }"></span></div>
        <div class="overall-list-header"><span>参与记录</span><button type="button" :disabled="refreshing" @click="refreshResults"><RefreshCw :class="{ spin: refreshing }" :size="16" />{{ refreshing ? '更新中' : '更新结果' }}</button></div>
        <p v-if="refreshError" class="overall-error" role="alert">{{ refreshError }}</p>
        <ol v-if="draw.overallResults.length" class="overall-list">
          <li v-for="(entry, index) in draw.overallResults" :key="entry.id" class="overall-row" :class="{ mine: entry.isMine }">
            <span class="overall-index">{{ String(index + 1).padStart(2, '0') }}</span>
            <div class="overall-person"><strong>{{ entry.participantName }} <em v-if="entry.isMine">我</em></strong><time>{{ new Date(entry.createdAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }}</time></div>
            <span class="overall-outcome"><i v-if="draw.mode === 'color'" :style="{ background: entry.option.color }"></i>{{ entry.option.label }}</span>
          </li>
        </ol>
        <div v-else class="overall-empty">还没有人抽取结果</div>
      </section>
    </template>
  </section>
</template>
