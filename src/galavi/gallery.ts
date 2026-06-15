/**
 * Gallery-mode galavi builders.
 *
 * - buildCompositor: the main viewer — one slice view compositing every channel
 *   (one additive slice layer per channel), with panzoom + scalebar.
 * - buildSliceViewer: a reusable single-channel single-slice viewer used for the
 *   context (other-angle) thumbnails and the slider hover preview.
 */

import { createGalavi, type Galavi, type LayerConfig, type State, type ViewConfig, type Vec3 } from "galavi";
import type { Plane } from "@/types";
import type { GalleryChannel } from "@/stores/validator";
import VISoRAPI from "@/services/api";
import { fitCamera, hasMesh, physicalFraming, sliceDef, type SetupContext } from "./setup";

export function compositorLayerId(channelIndex: number): string {
  return `comp_c${channelIndex}`;
}

function baseExploration(position: Vec3, target: Vec3, up?: Vec3): State["exploration"] {
  return {
    camera: { navMode: "fly", projMode: up ? "perspective" : "orthographic", position, target, ...(up ? { up } : {}) },
    lod: { mode: "auto", level: 0 },
  } as State["exploration"];
}

function makeCompositorLayer(
  ctx: SetupContext,
  plane: Plane,
  channel: GalleryChannel,
  sliceIndex: number,
): LayerConfig {
  const def = sliceDef(plane);
  const source = ctx.sliceSources[plane];
  const info = source.info;
  const tileU = source.tileSize[def.axisMap[0]];
  const tileV = source.tileSize[def.axisMap[1]];
  return {
    id: compositorLayerId(channel.index),
    type: "slice",
    data: { fetch: source.fetch },
    options: {
      axes: def.axes,
      dataSize: info.dataSize,
      levelRange: info.levelRange,
      tileSize: [tileU, tileV],
      sliceIndex,
      selection: { ...info.defaultSelection, c: channel.index },
    },
    render: {
      visible: channel.visible,
      color: channel.color,
      contrastLimits: [channel.contrastMin, channel.contrastMax],
      blending: "additive",
    },
  } as LayerConfig;
}

export interface BuildCompositorOptions {
  ctx: SetupContext;
  plane: Plane;
  channels: GalleryChannel[];
  sliceIndex: number;
  canvas: HTMLCanvasElement;
}

export async function buildCompositor(opts: BuildCompositorOptions): Promise<Galavi> {
  const { ctx, plane, channels, sliceIndex, canvas } = opts;
  const cam = fitCamera(ctx, plane);
  const { size, unit } = physicalFraming(ctx);

  const layers = channels.map((ch) => makeCompositorLayer(ctx, plane, ch, sliceIndex));

  const view: ViewConfig = {
    type: "slice",
    canvas,
    layers: layers.map((l) => l.id),
    controls: { panzoom: {}, resolution: {} },
    label: plane,
    activatable: true,
  };

  const state: State = {
    physical: { spatial: { size: size as Vec3, unit } },
    layers,
    exploration: baseExploration(cam.position, cam.target),
  };

  const galavi = await createGalavi({ state, views: { main: view } });
  galavi.setActiveView("main");
  return galavi;
}

export interface BuildSliceViewerOptions {
  ctx: SetupContext;
  plane: Plane;
  channel: number | null;
  color?: string;
  contrastLimits?: [number, number];
  sliceIndex: number;
  canvas: HTMLCanvasElement;
  interactive?: boolean;
}

/** Single-channel single-slice viewer (context thumbnails + slider preview). */
export async function buildSliceViewer(opts: BuildSliceViewerOptions): Promise<Galavi> {
  const { ctx, plane, channel, color, contrastLimits, sliceIndex, canvas, interactive } = opts;
  const def = sliceDef(plane);
  const source = ctx.sliceSources[plane];
  const info = source.info;
  const selectedChannel = channel ?? info.defaultSelection.c ?? 0;
  const tileU = source.tileSize[def.axisMap[0]];
  const tileV = source.tileSize[def.axisMap[1]];
  const cam = fitCamera(ctx, plane);
  const { size, unit } = physicalFraming(ctx);

  const layer: LayerConfig = {
    id: "slice",
    type: "slice",
    data: { fetch: source.fetch },
    options: {
      axes: def.axes,
      dataSize: info.dataSize,
      levelRange: info.levelRange,
      tileSize: [tileU, tileV],
      sliceIndex,
      selection: { ...info.defaultSelection, c: selectedChannel },
    },
    render: {
      visible: channel !== null,
      ...(color ? { color } : { colormap: "gray" }),
      contrastLimits: contrastLimits ?? ctx.conRange,
      blending: "additive",
    },
  } as LayerConfig;

  const view: ViewConfig = {
    type: "slice",
    canvas,
    layers: ["slice"],
    activatable: !!interactive,
    ...(interactive ? { controls: { panzoom: {}, resolution: {} } } : {}),
  };

  const state: State = {
    physical: { spatial: { size: size as Vec3, unit } },
    layers: [layer],
    exploration: baseExploration(cam.position, cam.target),
  };

  return createGalavi({ state, views: { main: view } });
}

function makeMeshDataSize(ctx: SetupContext & { meshDownsampleFactor: number }): Vec3 {
  const { size } = physicalFraming(ctx);
  return [
    size[0] / ctx.meshDownsampleFactor,
    size[1] / ctx.meshDownsampleFactor,
    size[2] / ctx.meshDownsampleFactor,
  ];
}

/** Camera pull-back factor for the left-side mesh navigator (relative to maxExtent). */
export const NAVIGATOR_DISTANCE_FACTOR = 1.55;

function navigatorCamera(ctx: SetupContext, plane: Plane): { position: Vec3; target: Vec3; up: Vec3 } {
  const { center, maxExtent } = physicalFraming(ctx);
  const distance = maxExtent * NAVIGATOR_DISTANCE_FACTOR;
  if (plane === "xy") {
    return {
      position: [center[0] - distance, center[1], center[2]],
      target: center,
      up: [0, 1, 0],
    };
  }
  if (plane === "yz") {
    return {
      position: [center[0], center[1] - distance, center[2]],
      target: center,
      up: [0, 0, 1],
    };
  }
  return {
    position: [center[0] + distance, center[1], center[2]],
    target: center,
    up: [0, 0, 1],
  };
}

export interface BuildNavigatorOptions {
  ctx: SetupContext;
  plane: Plane;
  canvas: HTMLCanvasElement;
  channel?: number | null;
}

export async function buildNavigatorOverview(opts: BuildNavigatorOptions): Promise<Galavi> {
  const { ctx, plane, canvas } = opts;
  const channel = opts.channel === undefined ? ctx.initCh : opts.channel;

  if (!hasMesh(ctx)) {
    const fallbackPlane: Plane = plane === "xy" ? "xz" : plane === "yz" ? "xy" : "yz";
    return buildSliceViewer({
      ctx,
      plane: fallbackPlane,
      channel,
      sliceIndex: Math.floor(ctx.sliceSources[fallbackPlane].info.dataSize[sliceDef(fallbackPlane).axisMap[2]] / 2),
      canvas,
      interactive: false,
    });
  }

  const { size, unit } = physicalFraming(ctx);
  const meshSize = makeMeshDataSize(ctx);
  const camera = navigatorCamera(ctx, plane);

  const layers: LayerConfig[] = [
    {
      id: "surface",
      type: "surface",
      data: { url: VISoRAPI.getMeshUrl(ctx.specimenId, ctx.meshVariant, ctx.initRegion) },
      options: { dataSize: meshSize },
      render: {
        color: "#C7CCD6",
        opacity: 0.88,
        wireframe: false,
        doubleSided: true,
        shading: "xray",
      },
    } as LayerConfig,
  ];

  const view: ViewConfig = {
    type: "volume",
    canvas,
    layers: ["surface"],
    activatable: false,
  };

  const state: State = {
    physical: { spatial: { size: size as Vec3, unit } },
    layers,
    exploration: baseExploration(camera.position, camera.target, camera.up),
  };

  return createGalavi({ state, views: { main: view } });
}
