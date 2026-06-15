<template>
  <div class="grid-mode">
    <div ref="viewportRef" class="grid-viewport" @wheel.prevent="onWheel">
      <div
        v-if="ctx"
        class="grid-page"
        :style="{ width: pageWidth + 'px', height: pageHeight + 'px' }"
      >
        <div
          v-for="cell in cells"
          v-show="cell.visible"
          :key="cell.poolIndex"
          class="grid-cell"
          :style="{
            width: cellSize + 'px',
            height: cellSize + 'px',
            transform: `translate(${cell.left}px, ${cell.top}px)`,
          }"
        >
          <canvas
            :ref="(el) => setCanvas(cell.poolIndex, el as HTMLCanvasElement | null)"
            class="cell-canvas"
            :style="{ width: cellSize + 'px', height: cellSize + 'px' }"
          ></canvas>
          <div class="slice-badge">{{ cell.sliceIndex }}</div>
          <div class="cell-hover">
            <button type="button" class="view-btn" @click="openInGallery(cell.sliceIndex)">View</button>
          </div>
        </div>
      </div>

      <div v-if="!ctx" class="grid-empty">
        <p>{{ store.ctxLoading ? "Loading image data…" : "Select a specimen to begin." }}</p>
      </div>
    </div>

    <div v-if="ctx && pageStops.length" class="page-strip">
      <div ref="railRef" class="page-rail">
        <button
          v-for="page in pageStops"
          :key="page.index"
          :ref="(el) => setStopEl(page.index, el as HTMLButtonElement | null)"
          type="button"
          class="page-stop"
          :class="{ active: page.index === currentPage }"
          @click="onPageStopClick(page.index, $event)"
        >
          <span class="page-label">{{ page.label }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import type { Galavi } from "galavi";
import { useValidatorStore } from "@/stores/validator";
import { buildGrid, cellLayerId } from "@/galavi/grid";
import { sliceCount } from "@/galavi/setup";

const store = useValidatorStore();

const GAP = 10;
const VIEW_TOP_PAD = 12;
const MIN_CELL = 140;
const PAGE_TURN_COOLDOWN_MS = 180;

interface GridCell {
  poolIndex: number;
  sliceIndex: number;
  top: number;
  left: number;
  visible: boolean;
}

interface PageStop {
  index: number;
  start: number;
  end: number;
  label: string;
}

interface LayoutChoice {
  cols: number;
  rows: number;
  cell: number;
  slots: number;
  fill: number;
}

const viewportRef = ref<HTMLElement | null>(null);
const railRef = ref<HTMLElement | null>(null);
const cells = reactive<GridCell[]>([]);
const canvasEls: (HTMLCanvasElement | null)[] = [];
const stopEls: (HTMLButtonElement | null)[] = [];

const ctx = computed(() => store.setupCtx);
const totalSlices = computed(() => (store.setupCtx ? sliceCount(store.setupCtx, store.plane) : 0));

const cellSize = ref(256);
const pageWidth = ref(0);
const pageHeight = ref(0);
const visibleCols = ref(1);
const rows = ref(1);
const pageSize = ref(1);
const totalPages = ref(1);
const currentPage = ref(0);

const pageStops = computed<PageStop[]>(() => {
  if (!totalSlices.value) return [];
  return Array.from({ length: totalPages.value }, (_, index) => {
    const start = index * pageSize.value;
    const end = Math.min(totalSlices.value - 1, start + pageSize.value - 1);
    return { index, start, end, label: `${start}-${end}` };
  });
});

let galavi: Galavi | undefined;
let poolSize = 0;
let containerW = 0;
let containerH = 0;
let resizeObserver: ResizeObserver | undefined;
let rebuildToken = 0;
let lastPageTurnAt = 0;

function setCanvas(index: number, el: HTMLCanvasElement | null) {
  canvasEls[index] = el;
}

function setStopEl(index: number, el: HTMLButtonElement | null) {
  stopEls[index] = el;
}

function measure() {
  const el = viewportRef.value;
  if (!el) return;
  containerW = el.clientWidth;
  containerH = el.clientHeight;
}

function clampPage(index: number): number {
  return Math.max(0, Math.min(totalPages.value - 1, index));
}

function chooseLayout(total: number): LayoutChoice {
  const availableH = Math.max(0, containerH - VIEW_TOP_PAD);
  const maxCols = Math.max(1, Math.min(total, Math.floor((containerW + GAP) / (MIN_CELL + GAP))));
  const maxRows = Math.max(1, Math.min(total, Math.floor((availableH + GAP) / (MIN_CELL + GAP))));
  let best: LayoutChoice | null = null;

  for (let cols = 1; cols <= maxCols; cols++) {
    for (let rowCount = 1; rowCount <= maxRows; rowCount++) {
      const widthBound = Math.floor((containerW - GAP * (cols - 1)) / cols);
      const heightBound = Math.floor((availableH - GAP * (rowCount - 1)) / rowCount);
      const cell = Math.min(widthBound, heightBound);
      if (cell < MIN_CELL) continue;

      const slots = cols * rowCount;
      const usedW = cols * cell + GAP * (cols - 1);
      const usedH = rowCount * cell + GAP * (rowCount - 1);
      const fill = usedW * usedH;
      const candidate: LayoutChoice = { cols, rows: rowCount, cell, slots, fill };

      if (!best
        || candidate.slots > best.slots
        || (candidate.slots === best.slots && candidate.fill > best.fill)
        || (candidate.slots === best.slots && candidate.fill === best.fill && candidate.cell > best.cell)
      ) {
        best = candidate;
      }
    }
  }

  if (best) return best;

  const fallbackCell = Math.max(96, Math.min(containerW, availableH));
  return { cols: 1, rows: 1, cell: fallbackCell, slots: 1, fill: fallbackCell * fallbackCell };
}

function recomputeLayout(anchorSlice = store.currentSlice): boolean {
  const c = store.setupCtx;
  if (!c) return false;
  measure();
  if (containerW <= 0 || containerH <= 0) return false;

  const total = sliceCount(c, store.plane);
  const layout = chooseLayout(total);
  visibleCols.value = layout.cols;
  rows.value = layout.rows;
  cellSize.value = layout.cell;
  const step = cellSize.value + GAP;
  pageSize.value = Math.max(1, rows.value * visibleCols.value);
  totalPages.value = Math.max(1, Math.ceil(total / pageSize.value));
  currentPage.value = clampPage(Math.floor(anchorSlice / pageSize.value));

  pageWidth.value = visibleCols.value * step - GAP;
  pageHeight.value = rows.value * step - GAP;

  stopEls.length = totalPages.value;

  const desired = pageSize.value;
  if (desired !== poolSize) {
    poolSize = desired;
    cells.splice(0, cells.length);
    for (let i = 0; i < poolSize; i++) {
      cells.push({ poolIndex: i, sliceIndex: 0, top: 0, left: 0, visible: false });
    }
    canvasEls.length = poolSize;
    return true;
  }
  return false;
}

function syncActiveStop(behavior: ScrollBehavior = "smooth") {
  stopEls[currentPage.value]?.scrollIntoView({ inline: "center", block: "nearest", behavior });
}

function clearStopFocus() {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return;
  if (stopEls.some((el) => el === active)) active.blur();
}

function assignPage(applyToGalavi: boolean) {
  const c = store.setupCtx;
  if (!c) return;
  const step = cellSize.value + GAP;
  const total = sliceCount(c, store.plane);
  const startSlice = currentPage.value * pageSize.value;

  for (let k = 0; k < poolSize; k++) {
    const row = Math.floor(k / visibleCols.value);
    const col = k % visibleCols.value;
    const sliceIndex = startSlice + row * visibleCols.value + col;
    const cell = cells[k];
    if (!cell) continue;
    if (sliceIndex >= total || row >= rows.value) {
      cell.visible = false;
      continue;
    }
    const changed = cell.sliceIndex !== sliceIndex || !cell.visible;
    cell.visible = true;
    cell.sliceIndex = sliceIndex;
    cell.top = row * step;
    cell.left = col * step;
    if (applyToGalavi && changed && galavi) {
      galavi.layer(cellLayerId(k))?.setOptions({ sliceIndex });
    }
  }
}

function shouldIgnoreKey(event: KeyboardEvent): boolean {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.closest("input, textarea, select, [contenteditable='true']")) return true;
  if (target.closest(".el-select, .el-select-dropdown, .el-input")) return true;
  const role = target.getAttribute("role");
  return role === "combobox" || role === "textbox" || role === "spinbutton";
}

function requestPageTurn(delta: number, throttle = false) {
  if (!delta) return;
  if (throttle) {
    const now = performance.now();
    if (now - lastPageTurnAt < PAGE_TURN_COOLDOWN_MS) return;
    lastPageTurnAt = now;
  }
  clearStopFocus();
  goToPage(currentPage.value + delta);
}

function applyContrast() {
  if (!galavi) return;
  const min = store.gridContrastMin;
  const max = store.gridContrastMax;
  for (let k = 0; k < poolSize; k++) {
    galavi.layer(cellLayerId(k))?.setRender({ contrastLimits: [min, max] });
  }
}

function applyChannel() {
  if (!galavi) return;
  for (let k = 0; k < poolSize; k++) {
    galavi.layer(cellLayerId(k))?.setOptions({ selection: { c: store.gridChannel } });
  }
}

async function rebuild(anchorSlice = store.currentSlice) {
  const c = store.setupCtx;
  if (!c || !viewportRef.value) return;
  const token = ++rebuildToken;
  recomputeLayout(anchorSlice);
  assignPage(false);
  await nextTick();
  if (token !== rebuildToken) return;
  galavi?.destroy();
  galavi = undefined;
  galavi = await buildGrid({
    ctx: c,
    plane: store.plane,
    channel: store.gridChannel,
    poolSize,
    initialSlices: cells.map((cell) => cell.sliceIndex),
    canvases: canvasEls,
  });
  if (token !== rebuildToken) {
    galavi.destroy();
    galavi = undefined;
    return;
  }
  applyContrast();
  syncActiveStop("auto");
}

function goToPage(index: number) {
  const next = clampPage(index);
  if (next === currentPage.value) {
    syncActiveStop();
    return;
  }
  currentPage.value = next;
  assignPage(true);
  syncActiveStop();
}

function onPageStopClick(index: number, event: MouseEvent) {
  goToPage(index);
  const target = event.currentTarget;
  if (target instanceof HTMLButtonElement) target.blur();
}

function onWheel(event: WheelEvent) {
  const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
  requestPageTurn(delta > 0 ? -1 : 1, true);
}

function onKeyDown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  if (shouldIgnoreKey(event)) return;
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    requestPageTurn(-1, true);
    return;
  }
  if (event.key === "ArrowRight") {
    event.preventDefault();
    requestPageTurn(1, true);
  }
}

function openInGallery(sliceIndex: number) {
  store.setSlice(store.plane, sliceIndex);
  store.setMode("gallery");
}

onMounted(() => {
  measure();
  if (store.setupCtx) void rebuild(store.currentSlice);
  window.addEventListener("keydown", onKeyDown);
  resizeObserver = new ResizeObserver(() => {
    const anchorSlice = currentPage.value * pageSize.value;
    const grew = recomputeLayout(anchorSlice);
    if (grew) void rebuild();
    else {
      assignPage(true);
      syncActiveStop("auto");
    }
  });
  if (viewportRef.value) resizeObserver.observe(viewportRef.value);
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeyDown);
  resizeObserver?.disconnect();
  galavi?.destroy();
  galavi = undefined;
});

watch(
  () => [store.setupCtx, store.plane],
  () => {
    if (store.setupCtx) void rebuild(store.currentSlice);
  },
);

watch(() => store.gridChannel, applyChannel);
watch(() => [store.gridContrastMin, store.gridContrastMax], applyContrast);
</script>

<style scoped>
.grid-mode {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  background: var(--c-bg);
}

.grid-viewport {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding-top: 12px;
}

.grid-page {
  position: relative;
  flex: 0 0 auto;
}

.grid-cell {
  position: absolute;
  top: 0;
  left: 0;
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: #000;
  border: 1px solid var(--c-border);
  will-change: transform;
}

.cell-canvas {
  display: block;
}

.slice-badge {
  position: absolute;
  top: 6px;
  left: 6px;
  padding: 2px 7px;
  border-radius: 5px;
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 600;
  color: #fff;
  background: rgba(0, 0, 0, 0.6);
  pointer-events: none;
  font-variant-numeric: tabular-nums;
}

.cell-hover {
  position: absolute;
  inset: auto 0 0;
  z-index: 3;
  padding: 14px;
  background: linear-gradient(transparent, rgba(7, 10, 15, 0.94) 20%, rgba(7, 10, 15, 0.98));
  transform: translateY(100%);
  opacity: 0;
  pointer-events: none;
  transition: transform 0.22s ease, opacity 0.22s ease;
}
.grid-cell:hover .cell-hover {
  transform: translateY(0);
  opacity: 1;
  pointer-events: auto;
}

.view-btn {
  appearance: none;
  width: 100%;
  border: 1px solid var(--c-border-strong);
  background: rgba(17, 22, 29, 0.92);
  color: var(--c-text-strong);
  font-size: 13px;
  font-weight: 700;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  cursor: pointer;
  backdrop-filter: blur(8px);
  transition: border-color 0.18s, background 0.18s, color 0.18s;
}
.view-btn:hover {
  border-color: var(--c-accent);
  background: var(--c-accent-soft);
  color: var(--c-accent);
}

.grid-empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--c-text-muted);
  font-size: 14px;
}

.page-strip {
  flex: 0 0 auto;
  border-top: 1px solid var(--c-border);
  background: linear-gradient(180deg, rgba(10, 14, 19, 0.94), rgba(13, 17, 23, 0.98));
}

.page-rail {
  display: flex;
  gap: 0;
  overflow-x: auto;
  overflow-y: hidden;
  padding: 10px 18px 12px;
  scrollbar-gutter: stable both-edges;
}

.page-stop {
  position: relative;
  flex: 0 0 92px;
  width: 92px;
  padding: 8px 0 0;
  border: 0;
  border-top: 2px solid rgba(145, 161, 183, 0.26);
  background: transparent;
  color: var(--c-text-muted);
  cursor: pointer;
  text-align: center;
}

.page-label {
  display: block;
  font-family: var(--font-mono);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.page-stop:focus {
  outline: none;
}

.page-stop:focus-visible {
  color: var(--c-text-strong);
}

.page-stop:hover,
.page-stop.active {
  color: var(--c-text-strong);
}

.page-stop.active {
  border-top-color: var(--c-accent);
}
</style>
