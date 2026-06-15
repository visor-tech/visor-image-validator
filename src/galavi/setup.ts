/**
 * Shared galavi setup for the VISoR Image Validator.
 *
 * Builds a per-specimen SetupContext from the cerevi-server OME-Zarr gateway:
 * the 3D volume info (for physical space) and the three precomputed projection
 * slice sources (xy/xz/yz). Grid and Gallery modes both consume this context.
 */

import {
  getPhysicalSpace,
  getVolumeTransform,
  openOMEZarr,
  type OMEZarrInfo,
} from "@galavi/ome-zarr-adapter";
import type { Vec2, Vec3 } from "galavi";
import { openSlice, type Slice, type SliceAxis } from "@/openSlice";
import type { Plane, Specimen } from "@/types";
import VISoRAPI from "@/services/api";

export const INITIAL_CAMERA_DISTANCE_FACTOR = 1.5;

export interface SliceDef {
  key: Plane;
  axes: [string, string];
  /** axisMap[2] = which spatial axis (0=x,1=y,2=z) the slice index walks along. */
  axisMap: Vec3;
  anatomicalLabel: string;
}

export const SLICE_DEFS: SliceDef[] = [
  { key: "xy", axes: ["x", "y"], axisMap: [0, 1, 2], anatomicalLabel: "Coronal" },
  { key: "yz", axes: ["y", "z"], axisMap: [1, 2, 0], anatomicalLabel: "Sagittal" },
  { key: "xz", axes: ["x", "z"], axisMap: [0, 2, 1], anatomicalLabel: "Horizontal" },
];

export function sliceDef(plane: Plane): SliceDef {
  return SLICE_DEFS.find((d) => d.key === plane)!;
}

export function planeLabel(plane: Plane): string {
  return `${sliceDef(plane).anatomicalLabel} (${plane.toUpperCase()})`;
}

export interface ChannelInfo {
  index: number;
  label: string;
  /** "#RRGGBB" or undefined (gray). */
  color?: string;
  /** Per-channel default contrast window in normalized [0,1] units. */
  contrastLimits: Vec2;
}

export interface SetupContext {
  specimenId: string;
  volumeInfo: OMEZarrInfo;
  sliceSources: Record<Plane, Slice>;
  channelCount: number;
  initCh: number;
  channels: ChannelInfo[];
  meshVariant: string | null;
  initRegion: string | null;
  meshDownsampleFactor: number | null;
  /** Volume autoContrast — the slider reference range. */
  conRange: Vec2;
}

const FALLBACK_COLORS = ["#00B0FF", "#FF3D3D", "#7CFFB2", "#FFD23D", "#C792FF", "#FF9F45"];

/** Normalize an omero color (`"0066FF"` or `"#0066FF"`) to `"#RRGGBB"`. */
export function normalizeHexColor(color: string | undefined): string | undefined {
  if (!color) return undefined;
  const t = color.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(t)) return undefined;
  return `#${t.toUpperCase()}`;
}

function buildChannels(volumeInfo: OMEZarrInfo, refInfo: OMEZarrInfo, count: number): ChannelInfo[] {
  const labels = volumeInfo.omeroChannelLabels ?? [];
  const cDim = volumeInfo.selectionDims.find((d) => d.name === "c");
  const colors = refInfo.omeroChannelColors ?? volumeInfo.omeroChannelColors ?? [];
  const contrast = refInfo.omeroChannelContrastLimits ?? volumeInfo.omeroChannelContrastLimits ?? [];
  const out: ChannelInfo[] = [];
  for (let i = 0; i < count; i++) {
    const label = labels[i] ?? cDim?.labels?.[i] ?? `Channel ${i}`;
    out.push({
      index: i,
      label,
      color: normalizeHexColor(colors[i]) ?? FALLBACK_COLORS[i] ?? "#FFFFFF",
      contrastLimits: (contrast[i] ?? refInfo.autoContrast) as Vec2,
    });
  }
  return out;
}

export async function buildSetupContext(specimen: Specimen): Promise<SetupContext> {
  const imageVariant = specimen.imageVariants?.[0];
  if (!imageVariant) throw new Error(`Specimen ${specimen.id} has no image variants`);
  const meshVariant = specimen.meshVariants?.[0] ?? null;
  const initRegion = meshVariant ? specimen.meshRegions?.[meshVariant]?.[0] ?? null : null;
  const meshDownsampleFactor = meshVariant ? specimen.meshDownsampleFactors?.[meshVariant] ?? null : null;

  const volumeUrl = VISoRAPI.omeZarrUrl(specimen.id, "image", imageVariant, "3d");
  const xyUrl = VISoRAPI.omeZarrUrl(specimen.id, "image", imageVariant, "xy");
  const xzUrl = VISoRAPI.omeZarrUrl(specimen.id, "image", imageVariant, "xz");
  const yzUrl = VISoRAPI.omeZarrUrl(specimen.id, "image", imageVariant, "yz");

  // sliceAxis (in [x, y, z] order): xy ⇒ z=2, xz ⇒ y=1, yz ⇒ x=0.
  const [volumeInfo, xySlice, xzSlice, yzSlice] = await Promise.all([
    openOMEZarr(volumeUrl).catch(() => null),
    openSlice(xyUrl, 2 as SliceAxis),
    openSlice(xzUrl, 1 as SliceAxis),
    openSlice(yzUrl, 0 as SliceAxis),
  ]);

  // Volume info is only needed for physical space / channel metadata. Fall
  // back to the xy slice source if the 3d group can't be opened.
  const volInfo = volumeInfo ?? xySlice.info;
  const cDim = volInfo.selectionDims.find((d) => d.name === "c");
  const channelCount = cDim?.size ?? 1;
  const initCh = volInfo.defaultSelection.c ?? 0;

  return {
    specimenId: specimen.id,
    volumeInfo: volInfo,
    sliceSources: { xy: xySlice, xz: xzSlice, yz: yzSlice },
    channelCount,
    initCh,
    channels: buildChannels(volInfo, xySlice.info, channelCount),
    meshVariant,
    initRegion,
    meshDownsampleFactor,
    conRange: [volInfo.autoContrast[0], volInfo.autoContrast[1]],
  };
}

export function hasMesh(
  ctx: SetupContext,
): ctx is SetupContext & { meshVariant: string; initRegion: string; meshDownsampleFactor: number } {
  return Boolean(
    ctx.meshVariant
      && ctx.initRegion
      && ctx.meshDownsampleFactor
      && Number.isFinite(ctx.meshDownsampleFactor)
      && ctx.meshDownsampleFactor > 0,
  );
}

/** Number of slices along the slice axis for a plane. */
export function sliceCount(ctx: SetupContext, plane: Plane): number {
  const def = sliceDef(plane);
  return ctx.sliceSources[plane].info.dataSize[def.axisMap[2]];
}

/** Initial (mid-stack) slice index for a plane. */
export function initialSlice(ctx: SetupContext, plane: Plane): number {
  return Math.floor(sliceCount(ctx, plane) / 2);
}

/**
 * Slider contrast bounds: shrink the slider span to ~4× the default window so
 * resolution stays useful over the dim fluorescence tail (matches cerevi-web).
 */
export function contrastBounds(con: Vec2): Vec2 {
  const hi = Math.min(1, Math.max(con[1] * 4, con[1] + 0.001));
  return [0, hi];
}

/** Physical extent (µm) and center of the shared physical space. */
export function physicalFraming(ctx: SetupContext): {
  size: Vec3;
  center: Vec3;
  maxExtent: number;
  unit: string;
} {
  const vol = getVolumeTransform(ctx.volumeInfo);
  const space = getPhysicalSpace(ctx.volumeInfo);
  return {
    size: space.spatial.size as Vec3,
    center: vol.center as Vec3,
    maxExtent: vol.maxExtent,
    unit: space.spatial.unit,
  };
}

export interface FitCamera {
  target: Vec3;
  position: Vec3;
  distance: number;
}

/**
 * Camera framing that fits the full in-plane extent of a slice. For galavi's
 * slice ortho camera, the visible half-extent equals distance/2, so framing the
 * whole plane requires distance == max in-plane physical size.
 */
export function fitCamera(ctx: SetupContext, plane: Plane): FitCamera {
  const def = sliceDef(plane);
  const { size, center } = physicalFraming(ctx);
  const inPlane = Math.max(size[def.axisMap[0]], size[def.axisMap[1]], 1e-6);
  const distance = inPlane;
  const target: Vec3 = [center[0], center[1], center[2]];
  const position: Vec3 = [center[0], center[1], center[2]];
  position[def.axisMap[2]] = target[def.axisMap[2]] + distance;
  return { target, position, distance };
}
