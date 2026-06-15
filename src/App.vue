<template>
  <div id="app">
    <AppHeader />
    <main class="main-content">
      <router-view />
    </main>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from "vue";
import AppHeader from "@/components/AppHeader.vue";
import { useValidatorStore } from "@/stores/validator";

const store = useValidatorStore();

onMounted(() => {
  store.initialize();
});
</script>

<style>
#app {
  font-family: var(--font-sans);
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--c-bg);
  color: var(--c-text);
}

.main-content {
  flex: 1;
  min-height: 0;
  position: relative;
  overflow: hidden;
}
</style>
