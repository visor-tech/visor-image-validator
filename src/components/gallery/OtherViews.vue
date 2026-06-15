<template>
  <div ref="rootRef" class="other-views">
    <div class="cell nav-cell" :style="cellStyle">
      <Navigator :plane="store.plane" :slice="store.currentSlice" :max="navMax" :open="open" />
    </div>

    <div v-for="p in otherPlanes" :key="p" class="cell thumb" :style="cellStyle">
      <canvas
        :ref="(el) => setCanvas(p, el as HTMLCanvasElement | null)"
        class="thumb-canvas"
        :width="cellSize"
        :height="cellSize"
      ></canvas>
      <div class="thumb-label">{{ label(p) }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { Galavi } from "galavi";
import { useValidatorStore } from "@/stores/validator";
import { buildSliceViewer } from "@/galavi/gallery";
import { planeLabel, sliceCount, SLICE_DEFS } from "@/galavi/setup";
import type { Plane } from "@/types";
import Navigator from "./Navigator.vue";

const props = withDefaults(defineProps<{ open?: boolean }>(), { open: false });
const store = useValidatorStore();
const GAP = 12;

const rootRef = ref<HTMLElement | null>(null);
const canvases: Partial<Record<Plane, HTMLCanvasElement | null>> = {};
const instances: Partial<Record<Plane, Galavi>> = {};
const cellSize = ref(220);
let token = 0;
let resizeObserver: ResizeObserver | undefined;

const otherPlanes = computed<Plane[]>(() =>
  SLICE_DEFS.map((d) => d.key).filter((k) => k !== store.plane),
);

const navMax = computed(() => {
  const ctx = store.setupCtx;
  return ctx ? Math.max(0, sliceCount(ctx, store.plane) - 1) : 0;
});

const primaryChannel = computed(() => store.galleryChannels.find((ch) => ch.visible) ?? null);

function label(p: Plane) {
  return planeLabel(p);
}

const cellStyle = computed(() => ({
  width: `${cellSize.value}px`,
  height: `${cellSize.value}px`,
}));

function setCanvas(p: Plane, el: HTMLCanvasElement | null) {
  canvases[p] = el;
}

function recomputeCellSize() {
  const el = rootRef.value;
  if (!el) return;
  const next = Math.max(0, Math.floor(Math.min(el.clientWidth, (el.clientHeight - GAP * 2) / 3)));
  if (next > 0) cellSize.value = next;
}

function destroyAll() {
  for (const key of Object.keys(instances) as Plane[]) {
    instances[key]?.destroy();
    delete instances[key];
  }
}

async function rebuild() {
  const ctx = store.setupCtx;
  if (!ctx || !props.open || cellSize.value <= 0) return;
  const myToken = ++token;
  destroyAll();
  await nextTick();
  if (myToken !== token) return;
  for (const p of otherPlanes.value) {
    const canvas = canvases[p];
    if (!canvas) continue;
    const inst = await buildSliceViewer({
      ctx,
      plane: p,
      channel: primaryChannel.value?.index ?? null,
      color: primaryChannel.value?.color,
      contrastLimits: [store.gridContrastMin, store.gridContrastMax],
      sliceIndex: store.sliceByPlane[p],
      canvas,
      interactive: false,
    });
    if (myToken !== token) {
      inst.destroy();
      return;
    }
    instances[p] = inst;
  }
}

onMounted(() => {
  recomputeCellSize();
  if (props.open && store.setupCtx) void rebuild();
  resizeObserver = new ResizeObserver(() => {
    recomputeCellSize();
    if (props.open && store.setupCtx) void rebuild();
  });
  if (rootRef.value) resizeObserver.observe(rootRef.value);
});

onBeforeUnmount(() => {
  token++;
  resizeObserver?.disconnect();
  destroyAll();
});

watch(
  () => [store.setupCtx, store.plane, props.open],
  () => {
    recomputeCellSize();
    if (props.open && store.setupCtx) void rebuild();
  },
);

watch(
  () => store.galleryChannels.map((ch) => `${ch.index}:${ch.visible}:${ch.color}`).join(":"),
  () => {
    const channel = primaryChannel.value;
    for (const p of otherPlanes.value) {
      const layer = instances[p]?.layer("slice");
      if (!layer) continue;
      if (channel === null) {
        layer.setRender({ visible: false });
        continue;
      }
      layer.setOptions({ selection: { c: channel.index } });
      layer.setRender({
        color: channel.color,
        contrastLimits: [store.gridContrastMin, store.gridContrastMax],
        visible: true,
      });
    }
  },
);

watch(
  () => `${store.gridContrastMin}:${store.gridContrastMax}`,
  () => {
    for (const p of otherPlanes.value) {
      instances[p]?.layer("slice")?.setRender({
        contrastLimits: [store.gridContrastMin, store.gridContrastMax],
      });
    }
  },
);

watch(
  () => otherPlanes.value.map((p) => `${p}:${store.sliceByPlane[p]}`).join(":"),
  () => {
    for (const p of otherPlanes.value) {
      instances[p]?.layer("slice")?.setOptions({ sliceIndex: store.sliceByPlane[p] });
    }
  },
);
</script>

<style scoped>
.other-views {
  height: 100%;
  display: grid;
  grid-template-columns: 1fr;
  grid-template-rows: repeat(3, minmax(0, 1fr));
  justify-items: center;
  align-content: start;
  gap: 12px;
}

.cell {
  position: relative;
  flex: 0 0 auto;
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: #000;
}

.nav-cell {
  border: 1px solid var(--c-border);
}

.thumb-label {
  position: absolute;
  right: 8px;
  bottom: 8px;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(7, 10, 15, 0.8);
  color: var(--c-text-strong);
  font-size: 11px;
  font-weight: 600;
  pointer-events: none;
}

.thumb-canvas {
  width: 100%;
  height: 100%;
  display: block;
  border: 1px solid var(--c-border);
  background: #000;
}
</style>
