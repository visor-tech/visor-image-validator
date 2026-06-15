<template>
  <div ref="stageRef" class="gallery-mode">
    <canvas ref="mainCanvas" class="main-canvas"></canvas>

    <div v-if="!store.setupCtx" class="gallery-empty">
      <p>{{ store.ctxLoading ? "Loading image data…" : "Select a specimen to begin." }}</p>
    </div>

    <!-- Floating ruler -->
    <RulerOverlay
      v-if="store.rulerVisible && store.setupCtx"
      :microns-per-pixel="micronsPerPixel"
      :unit="unit"
      :right-inset="rightInset"
      :reset-nonce="store.rulerResetNonce"
    />

    <!-- Other-views overlay (left, gallery only) -->
    <FoldablePanel
      v-model:open="otherViewsOpen"
      side="left"
      :width="236"
      :bottom="GALLERY_PANEL_BOTTOM"
      label="other views"
    >
      <OtherViews :open="otherViewsOpen" />
    </FoldablePanel>

    <!-- Video-player slider -->
    <div class="slider-dock">
      <GallerySlider
        ref="sliderRef"
        :value="store.currentSlice"
        :max="sliceMax"
        :label="planeName"
        @update:value="onSlice"
        @preview-hover="onPreviewHover"
        @preview-ready="onPreviewReady"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { Galavi, State } from "galavi";
import { cameraDistance } from "galavi";
import { useValidatorStore } from "@/stores/validator";
import { buildCompositor, buildSliceViewer, compositorLayerId } from "@/galavi/gallery";
import { physicalFraming, planeLabel, sliceCount, sliceDef } from "@/galavi/setup";
import type { Plane } from "@/types";
import FoldablePanel from "@/components/panel/FoldablePanel.vue";
import GallerySlider from "./GallerySlider.vue";
import OtherViews from "./OtherViews.vue";
import RulerOverlay from "./RulerOverlay.vue";

const props = withDefaults(defineProps<{ rightInset?: number }>(), { rightInset: 0 });
const rightInset = computed(() => props.rightInset);

const store = useValidatorStore();
const GALLERY_PANEL_BOTTOM = 84;

const stageRef = ref<HTMLElement | null>(null);
const mainCanvas = ref<HTMLCanvasElement | null>(null);
const sliderRef = ref<InstanceType<typeof GallerySlider> | null>(null);
const otherViewsOpen = ref(true);

let galavi: Galavi | undefined;
let previewGalavi: Galavi | undefined;
let previewCanvas: HTMLCanvasElement | null = null;
let unsub: (() => void) | undefined;
let token = 0;
let readoutFrame: number | undefined;
let resizeRefreshId: number | undefined;
let canvasWidth = 0;
let canvasHeight = 0;

const micronsPerPixel = ref(0);
const unit = computed(() => (store.setupCtx ? physicalFraming(store.setupCtx).unit : "μm"));

const planeName = computed(() => planeLabel(store.plane));
const sliceMax = computed(() => {
  const ctx = store.setupCtx;
  return ctx ? Math.max(0, sliceCount(ctx, store.plane) - 1) : 0;
});

function activeGalleryChannel() {
  return store.galleryChannels.find((ch) => ch.visible)?.index ?? null;
}

function formatResolutionMicrons(value: number): string {
  const rounded = value >= 10 ? value.toFixed(0) : value.toFixed(2).replace(/\.?0+$/, "");
  return `${rounded} μm`;
}

function currentResolutionLabel(): string {
  const ctx = store.setupCtx;
  const probe = store.galleryChannels[0];
  if (!ctx || !galavi || !probe) return "-";
  const info = ctx.sliceSources[store.plane].info;
  const layer = (galavi as any).view?.("main")?.getLayer?.(compositorLayerId(probe.index));
  const level = typeof layer?.getCurrentLevel === "function" ? layer.getCurrentLevel() : 0;
  const idx = Math.max(0, Math.min(level, info.levelScales.length - 1));
  const scale = info.levelScales[idx];
  if (!scale) return "-";
  return formatResolutionMicrons(Math.max(scale[0], scale[1]));
}

function queueReadoutRefresh() {
  if (readoutFrame !== undefined) cancelAnimationFrame(readoutFrame);
  readoutFrame = requestAnimationFrame(() => {
    readoutFrame = undefined;
    recomputeMpp();
  });
}

function syncCanvasSize(): boolean {
  const el = mainCanvas.value;
  if (!el) return false;
  const nextWidth = el.clientWidth;
  const nextHeight = el.clientHeight;
  const changed = nextWidth !== canvasWidth || nextHeight !== canvasHeight;
  canvasWidth = nextWidth;
  canvasHeight = nextHeight;
  return changed;
}

function queueCanvasRefresh() {
  if (!galavi) return;
  const changed = syncCanvasSize();
  if (!changed) {
    (galavi as any).requestRender?.();
    queueReadoutRefresh();
    return;
  }
  if (resizeRefreshId !== undefined) window.clearTimeout(resizeRefreshId);
  resizeRefreshId = window.setTimeout(() => {
    resizeRefreshId = undefined;
    if (store.setupCtx) void rebuild();
  }, 80);
}

function sliceIndexForTarget(plane: Plane, target: [number, number, number]): number {
  const ctx = store.setupCtx;
  if (!ctx) return 0;
  const def = sliceDef(plane);
  const axis = def.axisMap[2];
  const { size, center } = physicalFraming(ctx);
  const total = Math.max(1, sliceCount(ctx, plane));
  const origin = center[axis] - size[axis] / 2;
  const span = Math.max(size[axis], 1e-6);
  const frac = (target[axis] - origin) / span;
  return Math.max(0, Math.min(total - 1, Math.round(frac * (total - 1))));
}

function syncOtherSlicesFromTarget(target: [number, number, number]) {
  for (const plane of ["xy", "yz", "xz"] as const) {
    if (plane === store.plane) continue;
    store.setSlice(plane, sliceIndexForTarget(plane, target));
  }
}

function recomputeMpp(s?: State) {
  if (!galavi || !mainCanvas.value || !store.setupCtx) return;
  const state = s ?? galavi.getState();
  const dist = cameraDistance(state.exploration.camera);
  const h = mainCanvas.value.clientHeight || 1;
  micronsPerPixel.value = dist / h;
  const target = currentPositionTarget(state);
  syncOtherSlicesFromTarget(target);
  const position = `${target[0].toFixed(1)}, ${target[1].toFixed(1)}, ${target[2].toFixed(1)} ${unit.value}`;
  store.setGalleryReadouts(position, currentResolutionLabel());
}

function currentPositionTarget(state: State) {
  const ctx = store.setupCtx;
  if (!ctx) return state.exploration.camera.target;
  const target = [...state.exploration.camera.target] as [number, number, number];
  const def = sliceDef(store.plane);
  const axis = def.axisMap[2];
  const { size, center } = physicalFraming(ctx);
  const total = Math.max(1, sliceCount(ctx, store.plane));
  const origin = center[axis] - size[axis] / 2;
  const span = total > 1 ? size[axis] : 0;
  target[axis] = total > 1 ? origin + (store.currentSlice / (total - 1)) * span : center[axis];
  return target;
}

function applyChannels() {
  if (!galavi) return;
  for (const ch of store.galleryChannels) {
    galavi.layer(compositorLayerId(ch.index))?.setRender({
      color: ch.color,
      contrastLimits: [ch.contrastMin, ch.contrastMax],
      visible: ch.visible,
    });
  }

  if (!previewGalavi) return;
  const channel = activeGalleryChannel();
  const layer = previewGalavi.layer("slice");
  if (!layer) return;
  if (channel === null) {
    layer.setRender({ visible: false });
    return;
  }
  layer.setOptions({ selection: { c: channel } });
  layer.setRender({ visible: true });
}

function applySlice() {
  if (!galavi) return;
  const idx = store.currentSlice;
  for (const ch of store.galleryChannels) {
    galavi.layer(compositorLayerId(ch.index))?.setOptions({ sliceIndex: idx });
  }
  recomputeMpp();
}

async function rebuild() {
  const ctx = store.setupCtx;
  if (!ctx || !mainCanvas.value) return;
  const myToken = ++token;
  unsub?.();
  unsub = undefined;
  galavi?.destroy();
  galavi = undefined;
  await nextTick();
  if (myToken !== token) return;
  galavi = await buildCompositor({
    ctx,
    plane: store.plane,
    channels: store.galleryChannels,
    sliceIndex: store.currentSlice,
    canvas: mainCanvas.value,
  });
  if (myToken !== token) {
    galavi.destroy();
    galavi = undefined;
    return;
  }
  unsub = galavi.subscribe((s) => recomputeMpp(s));
  syncCanvasSize();
  recomputeMpp();
  queueReadoutRefresh();
  void rebuildPreview();
}

async function rebuildPreview() {
  const ctx = store.setupCtx;
  if (!ctx || !previewCanvas) return;
  previewGalavi?.destroy();
  previewGalavi = undefined;
  const channel = activeGalleryChannel();
  previewGalavi = await buildSliceViewer({
    ctx,
    plane: store.plane,
    channel,
    sliceIndex: store.currentSlice,
    canvas: previewCanvas,
    interactive: false,
  });
}

function onSlice(value: number) {
  store.setSlice(store.plane, value);
  applySlice();
}

function onPreviewHover(index: number | null) {
  if (index === null || !previewGalavi) return;
  previewGalavi.layer("slice")?.setOptions({ sliceIndex: index });
}

function onPreviewReady(canvas: HTMLCanvasElement) {
  previewCanvas = canvas;
  if (store.setupCtx) void rebuildPreview();
}

function onKeydown(e: KeyboardEvent) {
  if (store.mode !== "gallery") return;
  if (e.key === "ArrowLeft") {
    store.setSlice(store.plane, Math.max(0, store.currentSlice - 1));
    applySlice();
  } else if (e.key === "ArrowRight") {
    store.setSlice(store.plane, Math.min(sliceMax.value, store.currentSlice + 1));
    applySlice();
  }
}

let resizeObserver: ResizeObserver | undefined;

onMounted(() => {
  if (store.setupCtx) void rebuild();
  window.addEventListener("keydown", onKeydown);
  syncCanvasSize();
  resizeObserver = new ResizeObserver(() => queueCanvasRefresh());
  if (mainCanvas.value) resizeObserver.observe(mainCanvas.value);
});

onBeforeUnmount(() => {
  token++;
  if (readoutFrame !== undefined) cancelAnimationFrame(readoutFrame);
  if (resizeRefreshId !== undefined) window.clearTimeout(resizeRefreshId);
  window.removeEventListener("keydown", onKeydown);
  resizeObserver?.disconnect();
  unsub?.();
  galavi?.destroy();
  previewGalavi?.destroy();
  store.clearGalleryReadouts();
});

watch(
  () => [store.setupCtx, store.plane],
  () => {
    sliderRef.value?.stop();
    if (store.setupCtx) void rebuild();
  },
);

watch(() => store.galleryChannels, applyChannels, { deep: true });
watch(() => store.currentSlice, applySlice);
</script>

<style scoped>
.gallery-mode {
  position: absolute;
  inset: 0;
  background: #000;
  overflow: hidden;
}
.main-canvas {
  width: 100%;
  height: 100%;
  display: block;
}
.gallery-empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--c-text-muted);
  font-size: 14px;
  background: var(--c-bg);
}
.slider-dock {
  position: absolute;
  left: 16px;
  right: 16px;
  bottom: 16px;
  z-index: 20;
}
</style>
