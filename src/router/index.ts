import { createRouter, createWebHistory } from "vue-router";
import ValidatorView from "@/views/ValidatorView.vue";

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: "/",
      name: "home",
      component: ValidatorView,
    },
    {
      path: "/specimen/:specimenId",
      name: "specimen",
      component: ValidatorView,
      props: true,
    },
  ],
});

export default router;
