import { createRouter, createWebHistory } from 'vue-router';
import FaceSearchPage from '../pages/FaceSearchPage.vue';
import ClientsIndex from '../pages/ClientsIndex.vue';
import ClientEdit from '../pages/ClientEdit.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'face-search', component: FaceSearchPage },
    { path: '/clients', name: 'clients', component: ClientsIndex },
    { path: '/clients/:id', name: 'client-edit', component: ClientEdit, props: true },
  ],
});

export default router;
