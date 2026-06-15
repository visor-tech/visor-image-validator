<template>
  <header class="app-header">
    <div class="header-left">
      <div class="brand">
        <el-icon class="brand-icon" :size="24"><View /></el-icon>
        <span class="brand-title">VISoR Image Validator</span>
      </div>

      <el-select
        :model-value="store.currentSpecimen?.id"
        filterable
        placeholder="Select specimen"
        size="small"
        class="specimen-select"
        popper-class="specimen-picker-popper"
        @change="onSpecimenChange"
      >
        <el-option
          v-for="specimen in store.specimens"
          :key="specimen.id"
          :label="specimen.name"
          :value="specimen.id"
        >
          <div class="specimen-option">
            <span class="specimen-option-name">{{ specimen.name }}</span>
            <span v-if="specimen.species" class="specimen-option-species">{{
              specimen.species
            }}</span>
          </div>
        </el-option>
      </el-select>

      <el-popover
        trigger="hover"
        placement="bottom-start"
        :width="360"
        :show-arrow="false"
        popper-class="specimen-metadata-popper"
      >
        <template #reference>
          <span class="info-indicator" tabindex="-1" aria-label="Specimen info">
            <el-icon :size="16"><InfoFilled /></el-icon>
          </span>
        </template>
        <MetadataPopover />
      </el-popover>

      <el-select
        v-if="store.mode === 'grid'"
        :model-value="store.plane"
        size="small"
        class="plane-select"
        popper-class="plane-picker-popper"
        @change="(value: Plane) => store.setPlane(value)"
      >
        <el-option
          v-for="p in planes"
          :key="p.key"
          :label="p.label"
          :value="p.key"
        />
      </el-select>

      <div v-else class="plane-indicator">{{ currentPlaneLabel }}</div>

      <el-select
        v-if="store.mode === 'grid'"
        :model-value="store.gridChannel"
        size="small"
        class="grid-channel-select"
        placeholder="Channel"
        popper-class="plane-picker-popper"
        @change="(value: number) => (store.gridChannel = Number(value))"
      >
        <el-option
          v-for="(label, index) in store.channelLabels"
          :key="index"
          :label="label"
          :value="index"
        />
      </el-select>

      <div v-if="store.mode === 'grid'" class="grid-contrast-inline">
        <span class="grid-contrast-label">Contrast</span>
        <DualRangeSlider
          :model-value="gridContrastRange"
          :bounds="store.gridContrastBounds"
          :step="gridContrastStep"
          :scale="store.gridContrastScale"
          :show-value="false"
          @update:model-value="onGridContrast"
        />
      </div>
    </div>

    <div class="header-right">
      <div v-if="store.mode === 'gallery'" class="header-readouts" aria-live="polite">
        <span class="readout">
          <span class="readout-label">POS</span>
          <span class="readout-value">{{ store.galleryPositionReadout }}</span>
        </span>
        <span class="readout">
          <span class="readout-label">RESOLUTION</span>
          <span class="readout-value">{{ store.galleryResolutionReadout }}</span>
        </span>
      </div>

      <div class="mode-toggle" role="tablist" aria-label="View mode">
        <button
          type="button"
          class="mode-btn"
          :class="{ active: store.mode === 'grid' }"
          role="tab"
          :aria-selected="store.mode === 'grid'"
          title="Grid mode"
          @click="store.setMode('grid')"
        >
          <el-icon :size="18"><Grid /></el-icon>
        </button>
        <button
          type="button"
          class="mode-btn"
          :class="{ active: store.mode === 'gallery' }"
          role="tab"
          :aria-selected="store.mode === 'gallery'"
          title="Gallery mode"
          @click="store.setMode('gallery')"
        >
          <el-icon :size="18"><Film /></el-icon>
        </button>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { Film, Grid, InfoFilled, View } from "@element-plus/icons-vue";
import { useValidatorStore } from "@/stores/validator";
import { planeLabel, SLICE_DEFS } from "@/galavi/setup";
import type { Plane } from "@/types";
import MetadataPopover from "@/components/MetadataPopover.vue";
import DualRangeSlider from "@/components/panel/DualRangeSlider.vue";

const store = useValidatorStore();
const router = useRouter();

const planes = SLICE_DEFS.map((d) => ({
  key: d.key as Plane,
  label: `${d.anatomicalLabel} (${d.key.toUpperCase()})`,
}));

const currentPlaneLabel = computed(() => planeLabel(store.plane));

const gridContrastRange = computed<[number, number]>(() => [store.gridContrastMin, store.gridContrastMax]);
const gridContrastStep = computed(() => Math.max(1e-5, store.gridContrastBounds[1] / 1000));

function onSpecimenChange(specimenId: string) {
  if (!specimenId || specimenId === store.currentSpecimen?.id) return;
  router.push(`/specimen/${specimenId}`);
}

function onGridContrast(value: [number, number]) {
  store.gridContrastMin = value[0];
  store.gridContrastMax = value[1];
}
</script>

<style scoped>
.app-header {
  flex: 0 0 auto;
  height: 52px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 16px;
  background: var(--c-bg-soft);
  border-bottom: 1px solid var(--c-border);
  z-index: 100;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 0;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  white-space: nowrap;
}

.brand-icon {
  color: var(--c-accent);
  filter: drop-shadow(0 0 12px var(--c-accent-strong));
}

.brand-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--c-text-strong);
  letter-spacing: 0.01em;
}

.specimen-select {
  width: min(240px, 22vw);
}

.plane-select {
  width: min(190px, 18vw);
}

.plane-indicator {
  min-width: min(190px, 18vw);
  height: 32px;
  display: inline-flex;
  align-items: center;
  padding: 0 11px;
  border-radius: 8px;
  background: var(--c-bg-elev);
  box-shadow: 0 0 0 1px var(--c-border) inset;
  color: var(--c-text);
  font-size: 12px;
  font-weight: 600;
}

.grid-channel-select {
  width: min(180px, 17vw);
}

.grid-contrast-inline {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  width: min(240px, 20vw);
  min-width: 160px;
}

.grid-contrast-label {
  flex: 0 0 auto;
  color: var(--c-text-muted);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.specimen-select :deep(.el-select__wrapper),
.plane-select :deep(.el-select__wrapper),
.grid-channel-select :deep(.el-select__wrapper) {
  min-height: 32px;
  background: var(--c-bg-elev);
  box-shadow: 0 0 0 1px var(--c-border) inset !important;
}

.grid-contrast-inline :deep(.range-inputs) {
  flex: 1;
  min-width: 0;
  gap: 0;
  padding: 0;
}

.grid-contrast-inline :deep(.range-slider) {
  height: 20px;
}

.grid-contrast-inline :deep(.range-thumb) {
  width: 12px;
  height: 12px;
}

.specimen-select :deep(.el-select__placeholder),
.specimen-select :deep(.el-select__selected-item),
.plane-select :deep(.el-select__selected-item),
.grid-channel-select :deep(.el-select__selected-item),
.grid-channel-select :deep(.el-select__placeholder) {
  color: var(--c-text);
  font-size: 12px;
  font-weight: 600;
}

.specimen-option {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.specimen-option-name {
  font-size: 13px;
  color: var(--c-text-strong);
}
.specimen-option-species {
  font-size: 11px;
  color: var(--c-text-muted);
}

.info-indicator {
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border: 1px solid var(--c-border);
  border-radius: var(--radius-md);
  background: var(--c-bg-elev);
  color: var(--c-text-muted);
  cursor: default;
  outline: none;
}
.info-indicator:hover {
  color: var(--c-text-strong);
  border-color: var(--c-border-strong);
}

.header-right {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.header-readouts {
  height: 32px;
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 0 0 auto;
}

.readout {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 0 0 auto;
}

.readout-label {
  color: var(--c-text-faint);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.readout-value {
  display: inline-block;
  min-width: max-content;
  color: var(--c-text-strong);
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.mode-toggle {
  display: inline-flex;
  align-items: center;
  background: var(--c-bg-elev);
  border: 1px solid var(--c-border);
  border-radius: var(--radius-md);
  padding: 2px;
  gap: 2px;
}

.mode-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--c-text-muted);
  width: 34px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.14s, color 0.14s;
}
.mode-btn:hover {
  color: var(--c-text-strong);
}
.mode-btn.active {
  background: var(--c-accent-soft);
  color: var(--c-accent);
}

@media (max-width: 1200px) {
  .grid-contrast-inline {
    width: min(190px, 16vw);
  }
}
</style>
