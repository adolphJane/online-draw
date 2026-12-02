<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { CalendarDays, CircleHelp, Hash, Layers3, ListChecks, LoaderCircle, Palette, Plus, Sparkles, Trash2, Users } from 'lucide-vue-next'
import { api, type DrawMode } from '../api'

const router = useRouter()
const modes = [
  { id: 'color', name: '颜色', hint: '选择并命名颜色', icon: Palette, title: '颜色分配' },
  { id: 'event', name: '事件', hint: '活动或安排', icon: ListChecks, title: '活动安排' },
  { id: 'number', name: '数字', hint: '自动生成号码', icon: Hash, title: '幸运数字' },
  { id: 'date', name: '日期', hint: '从日期中抽取', icon: CalendarDays, title: '日期安排' },
  { id: 'person', name: '人员', hint: '抽取姓名', icon: Users, title: '人员抽签' },
  { id: 'group', name: '分组', hint: '随机分配小组', icon: Layers3, title: '小组分配' },
  { id: 'yesno', name: '是 / 否', hint: '二选一决定', icon: CircleHelp, title: '帮我做决定' },
  { id: 'custom', name: '自定义', hint: '任意文字内容', icon: Sparkles, title: '自定义抽签' },
] as const

const palette = [
  { label: '珊瑚红', color: '#ff6b55' },
  { label: '晴空蓝', color: '#4f7cff' },
  { label: '柠檬黄', color: '#f6c94c' },
  { label: '薄荷绿', color: '#45c49c' },
  { label: '葡萄紫', color: '#8d6be8' },
  { label: '蜜桃橙', color: '#ff9e57' },
  { label: '湖水青', color: '#25b8c2' },
  { label: '樱花粉', color: '#ec83b5' },
]

const mode = ref<DrawMode>('color')
const title = ref('颜色分配')
const colorItems = ref(palette.slice(0, 5).map((item) => ({ ...item })))
const lists = ref<Record<'event' | 'person' | 'group' | 'custom', string>>({
  event: '看电影\n去露营\n桌游之夜',
  person: '小明\n小红\n小林',
  group: '第一组\n第二组\n第三组',
  custom: '选项 A\n选项 B\n选项 C',
})
const numberStart = ref(1)
const numberEnd = ref(5)

function dateString(offset: number) {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const dateStart = ref(dateString(0))
const dateEnd = ref(dateString(4))
const allowDuplicateResults = ref(false)
const allowMultipleEntries = ref(false)
const maxEntriesPerParticipant = ref(1)
const participantLimit = ref(5)
const submitting = ref(false)
const error = ref('')

const textMode = computed(() => mode.value === 'event' || mode.value === 'person' || mode.value === 'group' || mode.value === 'custom')
const textValue = computed({
  get: () => textMode.value ? lists.value[mode.value as keyof typeof lists.value] : '',
  set: (value: string) => { if (textMode.value) lists.value[mode.value as keyof typeof lists.value] = value },
})

const items = computed(() => {
  if (mode.value === 'color') return colorItems.value.map((item) => ({ label: item.label.trim(), color: item.color }))
  if (textMode.value) return textValue.value.split(/\r?\n/).map((label) => ({ label: label.trim(), color: '#3559e0' })).filter((item) => item.label)
  if (mode.value === 'yesno') return [{ label: '是', color: '#36b88b' }, { label: '否', color: '#ff765f' }]
  if (mode.value === 'number') {
    const start = Number(numberStart.value)
    const end = Number(numberEnd.value)
    if (!Number.isInteger(start) || !Number.isInteger(end) || end < start || end - start >= 50) return []
    return Array.from({ length: end - start + 1 }, (_, index) => ({ label: String(start + index), color: '#3559e0' }))
  }
  const start = new Date(`${dateStart.value}T12:00:00`)
  const end = new Date(`${dateEnd.value}T12:00:00`)
  const count = Math.round((end.getTime() - start.getTime()) / 86400000) + 1
  if (!Number.isFinite(count) || count < 1 || count > 50) return []
  return Array.from({ length: count }, (_, index) => {
    const day = new Date(start)
    day.setDate(day.getDate() + index)
    return { label: `${day.getFullYear()}年${day.getMonth() + 1}月${day.getDate()}日`, color: '#3559e0' }
  })
})

function selectMode(nextMode: DrawMode) {
  if (mode.value === nextMode) return
  const previousDefault = modes.find((item) => item.id === mode.value)?.title
  if (title.value === previousDefault) title.value = modes.find((item) => item.id === nextMode)!.title
  mode.value = nextMode
  participantLimit.value = Math.max(1, items.value.length)
  error.value = ''
}

function addColor() {
  if (colorItems.value.length >= 50) return
  const next = palette.find((item) => !colorItems.value.some((existing) => existing.color.toLowerCase() === item.color))
  if (next) return void colorItems.value.push({ ...next })
  let color = '#3559e0'
  do {
    color = `#${Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, '0')}`
  } while (colorItems.value.some((item) => item.color.toLowerCase() === color))
  colorItems.value.push({ label: `颜色 ${colorItems.value.length + 1}`, color })
}

watch(() => items.value.length, (count) => {
  if (count >= 2 && !allowDuplicateResults.value && participantLimit.value > count) participantLimit.value = count
})
watch(allowMultipleEntries, (enabled) => { maxEntriesPerParticipant.value = enabled ? 2 : 1 })

async function submit() {
  error.value = ''
  if (title.value.trim().length < 2) return void (error.value = '请填写至少 2 个字的抽签名称')
  if (mode.value === 'color' && colorItems.value.some((item) => !item.label.trim())) return void (error.value = '请为每个颜色填写名称')
  if (items.value.length < 2 || items.value.length > 50) return void (error.value = '请设置 2 至 50 个有效签面；数字和日期的范围最多为 50 个')
  const keys = items.value.map((item) => mode.value === 'color' ? item.color.toLowerCase() : item.label.toLocaleLowerCase())
  if (new Set(keys).size !== keys.length) return void (error.value = mode.value === 'color' ? '请不要选择重复的颜色' : '请不要填写重复的签面')
  if (!Number.isInteger(participantLimit.value) || participantLimit.value < 1 || participantLimit.value > 500) return void (error.value = '参与人数须在 1 至 500 人之间')
  if (!Number.isInteger(maxEntriesPerParticipant.value) || maxEntriesPerParticipant.value < 1 || maxEntriesPerParticipant.value > 20) return void (error.value = '每人最多抽取 1 至 20 次')
  if (!allowDuplicateResults.value && participantLimit.value > items.value.length) return void (error.value = '结果不可重复时，参与人数不能超过签面数量')

  submitting.value = true
  try {
    const result = await api.createDraw({
      title: title.value.trim(),
      mode: mode.value,
      items: items.value,
      allowDuplicateResults: allowDuplicateResults.value,
      allowMultipleEntries: allowMultipleEntries.value,
      maxEntriesPerParticipant: maxEntriesPerParticipant.value,
      participantLimit: participantLimit.value,
    })
    await router.push(`/manage/${result.manageCode}?created=1`)
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '创建失败，请稍后重试'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="workspace">
    <div class="intro-block">
      <span class="eyebrow"><Sparkles :size="15" /> 新建抽签</span>
      <h1>把选择交给一点好运气。</h1>
      <p>选一个模式，填好内容，分享链接就能一起抽。</p>
    </div>

    <form class="draw-card" @submit.prevent="submit">
      <div class="field-group">
        <label>抽签模式</label>
        <div class="mode-grid" role="group" aria-label="抽签模式">
          <button v-for="option in modes" :key="option.id" type="button" class="mode-button" :class="{ selected: mode === option.id }" :aria-pressed="mode === option.id" @click="selectMode(option.id)">
            <component :is="option.icon" :size="21" />
            <strong>{{ option.name }}</strong>
            <small>{{ option.hint }}</small>
          </button>
        </div>
      </div>

      <div class="field-group title-field">
        <label for="title">抽签名称</label>
        <input id="title" v-model="title" maxlength="60" />
      </div>

      <div class="section-heading">
        <div>
          <h2>{{ mode === 'color' ? '颜色签面' : mode === 'event' ? '事件内容' : mode === 'person' ? '人员名单' : mode === 'group' ? '小组名称' : '签面内容' }}</h2>
          <p>{{ mode === 'color' ? '点颜色块可选择颜色，名称也能修改' : textMode ? '每行填写一项，最多 50 项' : mode === 'yesno' ? '固定两个结果，无需填写' : '填写范围后自动生成签面' }}</p>
        </div>
        <span class="count-pill">{{ items.length }} 个</span>
      </div>

      <template v-if="mode === 'color'">
        <div class="item-list">
          <div v-for="(item, index) in colorItems" :key="index" class="item-row">
            <input v-model="item.color" type="color" :aria-label="`第 ${index + 1} 项颜色`" />
            <input v-model="item.label" :aria-label="`第 ${index + 1} 项名称`" maxlength="100" placeholder="颜色名称" />
            <button type="button" class="icon-button" :disabled="colorItems.length <= 2" :aria-label="`删除第 ${index + 1} 个颜色`" @click="colorItems.splice(index, 1)"><Trash2 :size="18" /></button>
          </div>
        </div>
        <button type="button" class="add-button" :disabled="colorItems.length >= 50" @click="addColor"><Plus :size="18" /> 添加颜色</button>
      </template>

      <textarea v-else-if="textMode" v-model="textValue" class="items-textarea" rows="6" :placeholder="mode === 'event' ? '例如：看电影\n去露营\n桌游之夜' : '每行输入一个候选项'" :aria-label="`${mode === 'event' ? '事件' : mode === 'person' ? '人员' : mode === 'group' ? '分组' : '自定义'}签面，每行一个`"></textarea>

      <div v-else-if="mode === 'number'" class="range-fields">
        <div class="field-group"><label for="number-start">起始数字</label><input id="number-start" v-model.number="numberStart" type="number" step="1" /></div>
        <div class="field-group"><label for="number-end">结束数字</label><input id="number-end" v-model.number="numberEnd" type="number" step="1" /></div>
      </div>

      <div v-else-if="mode === 'date'" class="range-fields">
        <div class="field-group"><label for="date-start">开始日期</label><input id="date-start" v-model="dateStart" type="date" /></div>
        <div class="field-group"><label for="date-end">结束日期</label><input id="date-end" v-model="dateEnd" type="date" /></div>
      </div>

      <div v-else class="fixed-items"><span>是</span><span>否</span></div>

      <div class="field-group limit-field">
        <label for="participant-limit">参与人数</label>
        <div class="number-input-wrap"><input id="participant-limit" v-model.number="participantLimit" type="number" min="1" max="500" /><span>人</span></div>
      </div>

      <div class="rule-stack">
        <div class="rule-box">
          <div><strong>允许结果重复</strong><span>开启后，多人可能抽中同一个结果</span></div>
          <label class="switch"><input v-model="allowDuplicateResults" type="checkbox" aria-label="允许结果重复" /><span></span></label>
        </div>
        <div class="rule-box">
          <div><strong>允许同一人多次抽取</strong><span>同一设备可以再次抽取新结果</span></div>
          <label class="switch"><input v-model="allowMultipleEntries" type="checkbox" aria-label="允许同一人多次抽取" /><span></span></label>
        </div>
        <div v-if="allowMultipleEntries" class="field-group"><label for="max-per-person">每人最多抽取</label><div class="number-input-wrap"><input id="max-per-person" v-model.number="maxEntriesPerParticipant" type="number" min="1" max="20" /><span>次</span></div></div>
      </div>

      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      <button class="primary-button" type="submit" :disabled="submitting"><LoaderCircle v-if="submitting" class="spin" :size="20" />{{ submitting ? '正在创建…' : '创建并生成链接' }}</button>
    </form>
  </section>
</template>
