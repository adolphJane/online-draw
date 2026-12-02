import { createRouter, createWebHistory } from 'vue-router'
import CreateDrawView from './views/CreateDrawView.vue'
import JoinDrawView from './views/JoinDrawView.vue'
import ManageDrawView from './views/ManageDrawView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', component: CreateDrawView },
    { path: '/d/:shareCode', component: JoinDrawView },
    { path: '/manage/:manageCode', component: ManageDrawView },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

export default router
