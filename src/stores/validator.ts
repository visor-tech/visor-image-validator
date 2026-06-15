import { computed, reactive, ref } from "vue";
import { defineStore } from "pinia";
import type { Vec2 } from "galavi";
import VISoRAPI from "@/services/api";
import type { Plane, Specimen, ViewMode } from "@/types";
import {
  buildSetupContext,
  contrastBounds as computeContrastBounds,
  initialSlice,
  type SetupContext,
} from "@/galavi/setup";

export interface GalleryChannel {
  index: number;
  label: string;
  color: string;
  contrastMin: number;
  contrastMax: number;
  bounds: Vec2;
  visible: boolean;
}

export type ContrastScale = "linear" | "log";

function midpointSlices(ctx: SetupContext): Record<Plane, number> {
  return {
    xy: initialSlice(ctx, "xy"),
    yz: initialSlice(ctx, "yz"),
    xz: initialSlice(ctx, "xz"),
  };
}

export const useValidatorStore = defineStore("validator", () => {
  const specimens = ref<Specimen[]>([]);
  const currentSpecimen = ref<Specimen | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);

  const setupCtx = ref<SetupContext | null>(null);
  const ctxLoading = ref(false);

  const plane = ref<Plane>("xy");
  const mode = ref<ViewMode>("grid");

  // --- Grid controls (single channel + contrast) ---
  const gridChannel = ref(0);
  const gridContrastMin = ref(0);
  const gridContrastMax = ref(1);
  const gridContrastBounds = ref<Vec2>([0, 1]);
  const gridContrastScale = ref<ContrastScale>("linear");

  // --- Gallery controls (multi-channel compositor) ---
  const galleryChannels = reactive<GalleryChannel[]>([]);

  // --- Ruler overlay (gallery only) ---
  const rulerVisible = ref(true);
  const rulerResetNonce = ref(0);

  // --- Header readouts (gallery mode) ---
  const galleryPositionReadout = ref("-");
  const galleryResolutionReadout = ref("-");

  /** Current slice index per plane (kept in sync between modes). */
  const sliceByPlane = ref<Record<Plane, number>>({ xy: 0, yz: 0, xz: 0 });

  let specimensRequest: Promise<void> | null = null;

  async function loadSpecimens() {
    if (specimensRequest) return specimensRequest;
    loading.value = true;
    error.value = null;
    specimensRequest = (async () => {
      try {
        specimens.value = await VISoRAPI.getSpecimens();
      } catch (err) {
        error.value = "Failed to load specimens";
        console.error(err);
      } finally {
        loading.value = false;
        specimensRequest = null;
      }
    })();
    return specimensRequest;
  }

  function applyContext(ctx: SetupContext) {
    setupCtx.value = ctx;
    plane.value = "xy";
    gridChannel.value = ctx.initCh;
    gridContrastBounds.value = computeContrastBounds(ctx.conRange);
    gridContrastMin.value = Math.max(gridContrastBounds.value[0], ctx.conRange[0]);
    gridContrastMax.value = Math.min(gridContrastBounds.value[1], ctx.conRange[1]);

    galleryChannels.splice(0, galleryChannels.length);
    for (const ch of ctx.channels) {
      const bounds = computeContrastBounds(ch.contrastLimits);
      galleryChannels.push({
        index: ch.index,
        label: ch.label,
        color: ch.color ?? "#FFFFFF",
        contrastMin: ch.contrastLimits[0],
        contrastMax: ch.contrastLimits[1],
        bounds,
        visible: true,
      });
    }

    sliceByPlane.value = { ...midpointSlices(ctx), xy: 0 };
  }

  async function selectSpecimen(specimenId: string) {
    const specimen = specimens.value.find((s) => s.id === specimenId) ?? null;
    currentSpecimen.value = specimen;
    setupCtx.value = null;
    if (!specimen) {
      error.value = "Specimen not found";
      return;
    }
    error.value = null;
    ctxLoading.value = true;
    try {
      const ctx = await buildSetupContext(specimen);
      applyContext(ctx);
    } catch (err) {
      error.value = "Failed to load image data";
      console.error(err);
    } finally {
      ctxLoading.value = false;
    }
  }

  function setPlane(next: Plane) {
    if (plane.value === next) return;
    const ctx = setupCtx.value;
    if (mode.value === "grid" && ctx && Object.values(sliceByPlane.value).some((index) => index === 0)) {
      sliceByPlane.value = { ...midpointSlices(ctx), [next]: 0 };
    }
    plane.value = next;
  }

  function setMode(next: ViewMode) {
    if (mode.value === next) return;
    if (mode.value === "grid" && next === "gallery") {
      for (const ch of galleryChannels) ch.visible = ch.index === gridChannel.value;
    }
    mode.value = next;
  }

  function setSlice(p: Plane, index: number) {
    if (sliceByPlane.value[p] === index) return;
    sliceByPlane.value = { ...sliceByPlane.value, [p]: index };
  }

  function toggleRuler() {
    rulerVisible.value = !rulerVisible.value;
  }

  function resetRuler() {
    rulerVisible.value = true;
    rulerResetNonce.value += 1;
  }

  function setGalleryReadouts(position: string, resolution: string) {
    galleryPositionReadout.value = position;
    galleryResolutionReadout.value = resolution;
  }

  function clearGalleryReadouts() {
    galleryPositionReadout.value = "-";
    galleryResolutionReadout.value = "-";
  }

  const currentSlice = computed(() => sliceByPlane.value[plane.value]);
  const channelLabels = computed(() => setupCtx.value?.channels.map((c) => c.label) ?? []);

  function initialize() {
    loadSpecimens();
  }

  return {
    specimens,
    currentSpecimen,
    loading,
    error,
    setupCtx,
    ctxLoading,
    plane,
    mode,
    gridChannel,
    gridContrastMin,
    gridContrastMax,
    gridContrastBounds,
    gridContrastScale,
    galleryChannels,
    rulerVisible,
    rulerResetNonce,
    galleryPositionReadout,
    galleryResolutionReadout,
    sliceByPlane,
    currentSlice,
    channelLabels,
    loadSpecimens,
    selectSpecimen,
    setPlane,
    setMode,
    setSlice,
    toggleRuler,
    resetRuler,
    setGalleryReadouts,
    clearGalleryReadouts,
    initialize,
  };
});
