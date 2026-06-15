<template>
  <div class="controls">
    <section class="control-card utility-card">
      <h3 class="card-title">Ruler</h3>
      <div class="ruler-row">
        <button
          type="button"
          class="switch icon-switch"
          :class="{ active: store.rulerVisible }"
          :aria-label="store.rulerVisible ? 'Hide ruler' : 'Show ruler'"
          @click="store.toggleRuler()"
        >
          <span class="switch-track"><span class="switch-thumb"></span></span>
        </button>

        <button type="button" class="action-btn" @click="store.resetRuler()">Reset</button>
      </div>
    </section>

    <section v-for="ch in store.galleryChannels" :key="ch.index" class="control-card channel-card">
      <div class="channel-head">
        <button
          type="button"
          class="visibility-toggle"
          :class="{ active: ch.visible }"
          :aria-label="ch.visible ? 'Hide channel' : 'Show channel'"
          @click="ch.visible = !ch.visible"
        >
          {{ ch.visible ? '✓' : '' }}
        </button>
        <el-color-picker
          :model-value="ch.color"
          size="small"
          class="channel-color"
          :show-alpha="false"
          @change="(v: string | null) => v && (ch.color = v)"
        />
        <span class="channel-name">{{ ch.label }}</span>
      </div>

      <DualRangeSlider
        :model-value="[ch.contrastMin, ch.contrastMax]"
        :bounds="ch.bounds"
        :step="Math.max(1e-5, ch.bounds[1] / 1000)"
        scale="log"
        @update:model-value="(value) => onContrast(ch, value)"
      />
    </section>
  </div>
</template>

<script setup lang="ts">
import { useValidatorStore, type GalleryChannel } from "@/stores/validator";
import DualRangeSlider from "./DualRangeSlider.vue";

const store = useValidatorStore();

function onContrast(ch: GalleryChannel, value: [number, number]) {
  ch.contrastMin = value[0];
  ch.contrastMax = value[1];
}
</script>

<style scoped>
.controls {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.control-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--c-border);
  border-radius: var(--radius-lg);
  background: var(--c-bg-elev);
}

.utility-card {
  gap: 12px;
  padding: 14px 14px 12px;
  background: linear-gradient(180deg, rgba(78, 133, 245, 0.14), rgba(18, 23, 32, 0.92));
  border-color: rgba(102, 148, 255, 0.24);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
}

.card-title {
  margin: 0;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--c-text-muted);
}

.utility-card .card-title {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: none;
  color: var(--c-text-strong);
}

.ruler-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 2px;
  border-radius: calc(var(--radius-lg) - 4px);
  background: rgba(6, 10, 16, 0.34);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.05);
}

.channel-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.visibility-toggle {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  flex: 0 0 auto;
  border: 1px solid var(--c-border);
  border-radius: 5px;
  background: var(--c-bg-soft);
  color: var(--c-accent);
  cursor: pointer;
  transition: color 0.12s, border-color 0.12s, background 0.12s;
}

.visibility-toggle.active {
  border-color: var(--c-accent);
  background: var(--c-accent-soft);
}

.channel-color {
  flex: 0 0 auto;
}

.channel-color :deep(.el-color-picker__trigger) {
  border-color: var(--c-border);
  background: var(--c-bg-soft);
}

.channel-name {
  font-size: 12px;
  color: var(--c-text-strong);
  font-weight: 600;
  flex: 1;
  min-width: 0;
}

.switch {
  border: 1px solid var(--c-border);
  border-radius: var(--radius-md);
  background: var(--c-bg-soft);
  color: var(--c-text);
  padding: 8px 10px;
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
  cursor: pointer;
  font: inherit;
  text-align: left;
}

.icon-switch {
  min-width: 62px;
  padding: 8px 10px;
  border-radius: 999px;
  background: rgba(7, 10, 15, 0.54);
  border-color: rgba(255, 255, 255, 0.08);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
  justify-content: center;
}

.switch-track {
  width: 38px;
  height: 22px;
  border-radius: 999px;
  background: var(--c-border-strong);
  position: relative;
  flex: 0 0 auto;
  transition: background 0.15s ease;
}

.switch-thumb {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--c-text-strong);
  transition: transform 0.15s ease;
}

.switch.active .switch-track {
  background: var(--c-accent);
}

.switch.active .switch-thumb {
  transform: translateX(16px);
  background: #fff;
}

.action-btn {
  appearance: none;
  border: 1px solid var(--c-border-strong);
  background: rgba(7, 10, 15, 0.46);
  color: var(--c-text);
  font-size: 12px;
  font-weight: 600;
  padding: 7px 12px;
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: border-color 0.14s, color 0.14s;
}

.action-btn:hover {
  border-color: var(--c-accent);
  color: var(--c-accent);
}
</style>
