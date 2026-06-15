/**
 * cerevi-server API client (shared shape with cerevi-web).
 *
 * Server endpoints:
 *   GET /registry/specimens                              -> Specimen[]
 *   GET /registry/specimens/{id}                         -> Specimen
 *   GET /ome-zarr/{specimen}/{kind}/{variant}/{mode}/... -> OME-Zarr v0.5
 */

import axios from "axios";
import type { Specimen } from "@/types";

const API_BASE_URL = normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL || "");

export type ImageMode = "3d" | "xy" | "xz" | "yz";
export type DatasetKind = "image" | "region_mask";

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error("API Error:", error.response?.data || error.message);
    return Promise.reject(error);
  },
);

export class VISoRAPI {
  static async getSpecimens(): Promise<Specimen[]> {
    const { data } = await api.get<Specimen[]>("/registry/specimens");
    return data;
  }

  static async getSpecimen(id: string): Promise<Specimen> {
    const { data } = await api.get<Specimen>(`/registry/specimens/${id}`);
    return data;
  }

  /** Build an absolute URL to an OME-Zarr group served by the gateway. */
  static omeZarrUrl(
    specimenId: string,
    kind: DatasetKind,
    variant: string,
    mode: ImageMode,
  ): string {
    return absoluteApiUrl(`/ome-zarr/${specimenId}/${kind}/${variant}/${mode}`);
  }

  static getMeshUrl(specimenId: string, variant: string, region: string): string {
    return absoluteApiUrl(`/meshes/${specimenId}/${variant}/${region}.obj`);
  }

  static async healthCheck(): Promise<{ status: string }> {
    const { data } = await api.get("/health");
    return data;
  }
}

function absoluteApiUrl(path: string): string {
  const apiPath = `${API_BASE_URL}${path.startsWith("/") ? path : "/" + path}`;
  if (/^https?:\/\//.test(apiPath)) return apiPath;
  if (typeof window === "undefined") return apiPath;
  return new URL(apiPath, window.location.origin).toString();
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

export default VISoRAPI;
