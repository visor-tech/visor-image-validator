<template>
  <div ref="root" class="ruler-overlay">
    <svg class="ruler-svg" :width="size.w" :height="size.h">
      <line
        :x1="a.x"
        :y1="a.y"
        :x2="b.x"
        :y2="b.y"
        class="ruler-line"
        @pointerdown="startDrag('line', $event)"
      />
      <g class="ruler-handle" @pointerdown="startDrag('a', $event)">
        <circle :cx="a.x" :cy="a.y" r="9" class="handle-hit" />
        <circle :cx="a.x" :cy="a.y" r="5" class="handle-dot" />
      </g>
      <g class="ruler-handle" @pointerdown="startDrag('b', $event)">
        <circle :cx="b.x" :cy="b.y" r="9" class="handle-hit" />
        <circle :cx="b.x" :cy="b.y" r="5" class="handle-dot" />
      </g>
    </svg>
    <div class="ruler-label" :style="{ left: midX + 'px', top: midY + 'px' }">
      {{ distanceLabel }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";

const props = defineProps<{
  micronsPerPixel: number;
  unit: string;
  rightInset: number;
  resetNonce: number;
}>();

const root = ref<HTMLElement | null>(null);
const size = reactive({ w: 0, h: 0 });
const a = reactive({ x: 0, y: 0 });
const b = reactive({ x: 0, y: 0 });

let drag: "a" | "b" | "line" | null = null;
let last = { x: 0, y: 0 };
let resizeObserver: ResizeObserver | undefined;

function measure() {
  const el = root.value;
  if (!el) return;
  size.w = el.clientWidth;
  size.h = el.clientHeight;
}

function resetDefault() {
  measure();
  const right = Math.max(60, size.w - props.rightInset - 40);
  const left = Math.max(40, right - 200);
  const y = 64;
  a.x = left;
  a.y = y;
  b.x = right;
  b.y = y;
}

function startDrag(which: "a" | "b" | "line", e: PointerEvent) {
  drag = which;
  last = { x: e.clientX, y: e.clientY };
  (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  e.stopPropagation();
  e.preventDefault();
}

function onMove(e: PointerEvent) {
  if (!drag) return;
  const dx = e.clientX - last.x;
  const dy = e.clientY - last.y;
  last = { x: e.clientX, y: e.clientY };
  if (drag === "a") {
    a.x += dx;
    a.y += dy;
  } else if (drag === "b") {
    b.x += dx;
    b.y += dy;
  } else {
    a.x += dx;
    a.y += dy;
    b.x += dx;
    b.y += dy;
  }
}

function endDrag() {
  drag = null;
}

const pixelLength = computed(() => Math.hypot(b.x - a.x, b.y - a.y));
const midX = computed(() => (a.x + b.x) / 2);
const midY = computed(() => (a.y + b.y) / 2);

const distanceLabel = computed(() => {
  const microns = pixelLength.value * props.micronsPerPixel;
  if (!isFinite(microns) || microns <= 0) return "—";
  const unit = props.unit || "μm";
  if ((unit === "μm" || unit === "µm" || unit === "um") && microns >= 1000) {
    return `${(microns / 1000).toFixed(2)} mm`;
  }
  const decimals = microns >= 100 ? 0 : microns >= 1 ? 1 : 2;
  return `${microns.toFixed(decimals)} ${unit}`;
});

watch(
  () => props.resetNonce,
  () => resetDefault(),
);

watch(
  () => props.rightInset,
  () => {
    if (!drag) resetDefault();
  },
);

onMounted(() => {
  resetDefault();
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", endDrag);
  resizeObserver = new ResizeObserver(() => measure());
  if (root.value) resizeObserver.observe(root.value);
});

onBeforeUnmount(() => {
  window.removeEventListener("pointermove", onMove);
  window.removeEventListener("pointerup", endDrag);
  resizeObserver?.disconnect();
});
</script>

<style scoped>
.ruler-overlay {
  position: absolute;
  inset: 0;
  z-index: 30;
  pointer-events: none;
}
.ruler-svg {
  position: absolute;
  inset: 0;
}
.ruler-line {
  stroke: var(--c-warning);
  stroke-width: 2.5;
  pointer-events: stroke;
  cursor: move;
}
.ruler-handle {
  pointer-events: all;
  cursor: grab;
}
.handle-hit {
  fill: transparent;
}
.handle-dot {
  fill: var(--c-warning);
  stroke: #000;
  stroke-width: 1;
}
.ruler-label {
  position: absolute;
  transform: translate(-50%, -150%);
  padding: 3px 8px;
  border-radius: var(--radius-sm);
  background: var(--c-warning);
  color: #1b1300;
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  pointer-events: none;
}
</style>
