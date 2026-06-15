/**
 * Grid-mode galavi instance.
 *
 * Builds ONE galavi instance holding a pool of `poolSize` slice views, each
 * rendering its own single-channel slice layer. All views share the global
 * camera (framed to fit the full slice), so every cell shows the same field of
 * view at a different slice index. The viewport is virtualized: as the user
 * scrolls, each pooled cell is reassigned a new slice index (live re-fetch)
 * rather than creating new views.
 */

import { createGalavi, type Galavi, type LayerConfig, type State, type ViewConfig, type Vec3 } from "galavi";
import type { Plane } from "@/types";
import { fitCamera, physicalFraming, sliceDef, type SetupContext } from "./setup";

export function cellLayerId(index: number): string {
  return `cell_${index}`;
}

function makeCellLayer(
  ctx: SetupContext,
  plane: Plane,
  index: number,
  channel: number,
  sliceIndex: number,
): LayerConfig {
  const def = sliceDef(plane);
  const source = ctx.sliceSources[plane];
  const info = source.info;
  const tileU = source.tileSize[def.axisMap[0]];
  const tileV = source.tileSize[def.axisMap[1]];
  return {
    id: cellLayerId(index),
    type: "slice",
    data: { fetch: source.fetch },
    options: {
      axes: def.axes,
      dataSize: info.dataSize,
      levelRange: info.levelRange,
      tileSize: [tileU, tileV],
      sliceIndex,
      selection: { ...info.defaultSelection, c: channel },
    },
    render: {
      visible: true,
      colormap: "gray",
      contrastLimits: ctx.conRange,
      blending: "additive",
    },
  } as LayerConfig;
}

export interface BuildGridOptions {
  ctx: SetupContext;
  plane: Plane;
  channel: number;
  poolSize: number;
  /** Initial slice index per pool cell. */
  initialSlices: number[];
  /** Canvas per pool cell (index → canvas). */
  canvases: (HTMLCanvasElement | null)[];
}

export async function buildGrid(opts: BuildGridOptions): Promise<Galavi> {
  const { ctx, plane, channel, poolSize, initialSlices, canvases } = opts;
  const cam = fitCamera(ctx, plane);
  const { size, unit } = physicalFraming(ctx);

  const layers: LayerConfig[] = [];
  const views: Record<string, ViewConfig> = {};
  for (let i = 0; i < poolSize; i++) {
    const sliceIndex = initialSlices[i] ?? 0;
    layers.push(makeCellLayer(ctx, plane, i, channel, sliceIndex));
    const canvas = canvases[i] ?? undefined;
    views[cellLayerId(i)] = {
      type: "slice",
      layers: [cellLayerId(i)],
      activatable: false,
      ...(canvas ? { canvas } : {}),
    };
  }

  const state: State = {
    physical: { spatial: { size: size as Vec3, unit } },
    layers,
    exploration: {
      camera: { navMode: "fly", projMode: "orthographic", position: cam.position, target: cam.target },
      lod: { mode: "auto", level: 0 },
    } as State["exploration"],
  };

  return createGalavi({ state, views });
}
