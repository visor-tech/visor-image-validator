<template>
  <div class="slider-bar">
    <button type="button" class="play-btn" :title="playing ? 'Pause' : 'Play'" @click="togglePlay">
      <el-icon :size="16">
        <component :is="playing ? VideoPause : VideoPlay" />
      </el-icon>
    </button>

    <div
      ref="trackRef"
      class="track"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerleave="onPointerLeave"
    >
      <div class="track-rail"></div>
      <div class="track-fill" :style="{ width: fillPct + '%' }"></div>
      <div class="track-thumb" :style="{ left: fillPct + '%' }"></div>
    </div>

    <span class="frame-label">{{ label }} · {{ value }} / {{ max }}</span>

    <!-- Hover frame preview -->
    <div v-show="hoverIndex !== null" class="preview" :style="{ left: previewX + 'px' }">
      <canvas ref="previewCanvas" class="preview-canvas" :width="PREVIEW" :height="PREVIEW"></canvas>
      <div class="preview-label">{{ hoverIndex }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { VideoPause, VideoPlay } from "@element-plus/icons-vue";

const props = defineProps<{ value: number; max: number; label: string }>();
const emit = defineEmits<{
  "update:value": [v: number];
  "preview-hover": [index: number | null];
  "preview-ready": [canvas: HTMLCanvasElement];
}>();

const PREVIEW = 168;
const trackRef = ref<HTMLElement | null>(null);
const previewCanvas = ref<HTMLCanvasElement | null>(null);
const hoverIndex = ref<number | null>(null);
const previewX = ref(0);
const playing = ref(false);

let dragging = false;
let rafId = 0;
let lastTick = 0;
const PLAY_INTERVAL_MS = 2000;

const fillPct = computed(() => (props.max > 0 ? (props.value / props.max) * 100 : 0));

function indexFromEvent(e: PointerEvent | MouseEvent): number {
  const el = trackRef.value;
  if (!el) return props.value;
  const rect = el.getBoundingClientRect();
  const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
  return Math.round(frac * props.max);
}

function onPointerDown(e: PointerEvent) {
  dragging = true;
  (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  emit("update:value", indexFromEvent(e));
}

function onPointerMove(e: PointerEvent) {
  const el = trackRef.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const idx = indexFromEvent(e);
  hoverIndex.value = idx;
  // Clamp preview box within the slider bar.
  const localX = e.clientX - rect.left;
  previewX.value = Math.min(rect.width - PREVIEW / 2, Math.max(PREVIEW / 2, localX)) + 44;
  emit("preview-hover", idx);
  if (dragging) emit("update:value", idx);
}

function onPointerLeave() {
  hoverIndex.value = null;
  emit("preview-hover", null);
}

function endDrag() {
  dragging = false;
}

function togglePlay() {
  playing.value = !playing.value;
  if (playing.value) {
    lastTick = performance.now();
    rafId = requestAnimationFrame(step);
  } else if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

function step(now: number) {
  if (!playing.value) return;
  if (now - lastTick >= PLAY_INTERVAL_MS) {
    lastTick = now;
    const next = props.value >= props.max ? 0 : props.value + 1;
    emit("update:value", next);
  }
  rafId = requestAnimationFrame(step);
}

function stop() {
  playing.value = false;
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

onMounted(() => {
  window.addEventListener("pointerup", endDrag);
  if (previewCanvas.value) emit("preview-ready", previewCanvas.value);
});

onBeforeUnmount(() => {
  window.removeEventListener("pointerup", endDrag);
  stop();
});

defineExpose({ stop });
</script>

<style scoped>
.slider-bar {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  background: var(--c-bg-overlay);
  border: 1px solid var(--c-border);
  border-radius: var(--radius-lg);
  backdrop-filter: blur(10px);
}

.play-btn {
  flex: 0 0 auto;
  width: 32px;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: var(--radius-md);
  background: var(--c-accent);
  color: var(--c-on-accent);
  cursor: pointer;
}
.play-btn:hover {
  background: var(--c-accent-hover);
}

.track {
  position: relative;
  flex: 1;
  height: 24px;
  display: flex;
  align-items: center;
  cursor: pointer;
  touch-action: none;
}
.track-rail {
  position: absolute;
  left: 0;
  right: 0;
  height: 4px;
  border-radius: 2px;
  background: var(--c-border-strong);
}
.track-fill {
  position: absolute;
  left: 0;
  height: 4px;
  border-radius: 2px;
  background: var(--c-accent);
}
.track-thumb {
  position: absolute;
  top: 50%;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--c-accent);
  border: 2px solid var(--c-bg);
  transform: translate(-50%, -50%);
  box-shadow: var(--shadow-sm);
}

.frame-label {
  flex: 0 0 auto;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--c-text-muted);
  min-width: 120px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.preview {
  position: absolute;
  bottom: calc(100% + 10px);
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 6px;
  background: var(--c-bg-elev);
  border: 1px solid var(--c-border-strong);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg);
  pointer-events: none;
}
.preview-canvas {
  width: 168px;
  height: 168px;
  display: block;
  border-radius: var(--radius-sm);
  background: #000;
}
.preview-label {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--c-text);
  font-variant-numeric: tabular-nums;
}
</style>
