// Specimen types — OME-Zarr backed via cerevi-server's gateway.

export interface ChannelMetadata {
  wavelength: string;
  marker: string;
}

export interface ImageMetadata {
  pixel_format?: string;
  physical_size_um?: [number, number, number];
  origin_um?: [number, number, number];
  channels?: ChannelMetadata[];
  resolutions_um_2d?: [number, number][];
  axes_order?: string;
  tile_size_2d?: [number, number];
  tile_step_2d?: number;
  tile_thickness_2d?: number;
  tile_size_3d?: [number, number, number];
  encodings_2d?: string[];
  encodings_3d?: string[];
}

/** A specimen entry returned by GET /registry/specimens. */
export interface Specimen {
  id: string;
  kind: "specimen" | "atlas";
  name: string;
  species?: string;
  description?: string;
  atlasReference?: string | null;
  imageVariants?: string[];
  imageMetadata?: Record<string, ImageMetadata>;
  regionMaskVariants?: string[];
  meshVariants?: string[];
  meshRegions?: Record<string, string[]>;
  meshDownsampleFactors?: Record<string, number>;
}

/** Anatomical plane / slice perspective. */
export type Plane = "xy" | "yz" | "xz";

/** Validator display mode. */
export type ViewMode = "grid" | "gallery";
