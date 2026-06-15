<template>
  <div class="validator">
    <GridMode v-if="store.mode === 'grid'" />
    <GalleryMode v-else :right-inset="rightInset" />

    <FoldablePanel
      v-if="store.mode === 'gallery'"
      v-model:open="rightPanelOpen"
      side="right"
      :width="PANEL_W"
      :bottom="GALLERY_PANEL_BOTTOM"
      label="controls"
    >
      <GalleryControls />
    </FoldablePanel>

    <div v-if="store.error" class="validator-error">{{ store.error }}</div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useValidatorStore } from "@/stores/validator";
import GridMode from "@/components/grid/GridMode.vue";
import GalleryMode from "@/components/gallery/GalleryMode.vue";
import FoldablePanel from "@/components/panel/FoldablePanel.vue";
import GalleryControls from "@/components/panel/GalleryControls.vue";

const store = useValidatorStore();
const route = useRoute();
const router = useRouter();

const PANEL_W = 280;
const GALLERY_PANEL_BOTTOM = 84;
const rightPanelOpen = ref(true);
const rightInset = computed(() => (store.mode === "gallery" && rightPanelOpen.value ? PANEL_W : 0));

async function resolveSpecimen() {
  await store.loadSpecimens();
  const routeId = route.params.specimenId as string | undefined;
  if (routeId) {
    if (store.currentSpecimen?.id !== routeId) await store.selectSpecimen(routeId);
    return;
  }
  // No specimen in URL: default to the first available specimen.
  const first = store.specimens.find((s) => s.kind === "specimen") ?? store.specimens[0];
  if (first) router.replace(`/specimen/${first.id}`);
}

watch(
  () => route.params.specimenId,
  () => {
    void resolveSpecimen();
  },
  { immediate: true },
);
</script>

<style scoped>
.validator {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.validator-error {
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 200;
  padding: 8px 16px;
  border-radius: var(--radius-md);
  background: var(--c-danger);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
}
</style>
