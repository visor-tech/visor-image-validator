<template>
  <div class="metadata-popover">
    <h4 class="meta-title">{{ store.currentSpecimen?.name ?? "No specimen" }}</h4>
    <p v-if="store.currentSpecimen?.species" class="meta-species">
      {{ store.currentSpecimen.species }}
    </p>
    <p v-if="store.currentSpecimen?.description" class="meta-desc">
      {{ store.currentSpecimen.description }}
    </p>

    <dl v-if="info" class="meta-grid">
      <dt>Dimensions</dt>
      <dd>{{ info.dataSize[0] }} × {{ info.dataSize[1] }} × {{ info.dataSize[2] }} vox</dd>

      <dt>Voxel size</dt>
      <dd>{{ voxel }}</dd>

      <dt>Channels</dt>
      <dd>{{ store.setupCtx?.channelCount ?? "—" }}</dd>

      <dt>Pyramid levels</dt>
      <dd>{{ info.levelScales.length }}</dd>

      <dt>Data type</dt>
      <dd>{{ info.dtype }}</dd>
    </dl>
    <p v-else class="meta-empty">Loading metadata…</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useValidatorStore } from "@/stores/validator";

const store = useValidatorStore();
const info = computed(() => store.setupCtx?.volumeInfo ?? null);

const voxel = computed(() => {
  const s = info.value?.transform.scale;
  if (!s) return "—";
  const u = info.value?.spatialUnits.find((x) => x != null) ?? "μm";
  return `${s[0].toFixed(2)} × ${s[1].toFixed(2)} × ${s[2].toFixed(2)} ${u}`;
});
</script>

<style scoped>
.metadata-popover {
  font-family: var(--font-sans);
}
.meta-title {
  margin: 0 0 2px;
  font-size: 14px;
  font-weight: 700;
  color: var(--c-text-strong);
}
.meta-species {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--c-text-muted);
}
.meta-desc {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--c-text);
  line-height: 1.5;
}
.meta-grid {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 14px;
  margin: 0;
  font-size: 12px;
}
.meta-grid dt {
  color: var(--c-text-muted);
}
.meta-grid dd {
  margin: 0;
  color: var(--c-text-strong);
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.meta-empty {
  font-size: 12px;
  color: var(--c-text-muted);
}
</style>
