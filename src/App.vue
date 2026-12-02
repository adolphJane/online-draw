<script setup lang="ts">
import { TicketCheck } from 'lucide-vue-next'
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <RouterLink to="/" class="brand" aria-label="签个吧首页">
        <span class="brand-mark"><TicketCheck :size="21" /></span>
        <span>签个吧</span>
      </RouterLink>
      <span class="topbar-note">无需注册 · 即开即抽</span>
    </header>
    <main>
      <RouterView />
    </main>
  </div>
</template>
