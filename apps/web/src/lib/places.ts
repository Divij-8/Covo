import { ApiError } from "./api-client.ts";
import type { DiscoveryCategory, PlaceSummary } from "./types.ts";

/** Build the detail URL for a search result. */
export function placeDetailHref(place: {
  place_id: string | null;
  provider: string;
  provider_place_id: string;
}): string {
  if (place.place_id) {
    return `/places/${place.place_id}`;
  }
  return `/places/p/${encodeURIComponent(place.provider)}/${encodeURIComponent(
    place.provider_place_id,
  )}`;
}

export function formatRating(rating: number | null | undefined): string | null {
  if (rating === null || rating === undefined || Number.isNaN(rating)) {
    return null;
  }
  return rating.toFixed(1);
}

export function formatCoordinates(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
): string | null {
  if (latitude === null || latitude === undefined) return null;
  if (longitude === null || longitude === undefined) return null;
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

export function mapLinkUrl(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
): string | null {
  if (latitude === null || latitude === undefined) return null;
  if (longitude === null || longitude === undefined) return null;
  return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}`;
}

export function getPlaceErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "places_provider_not_configured":
        return "Places search is not connected yet. Add the server-side provider key and try again.";
      case "places_provider_unavailable":
        return "The places provider is not reachable right now. Try again in a moment.";
      case "places_provider_error":
        return "The places provider could not complete the request. Try again.";
      case "place_not_found":
        return "This place was not found.";
      case "place_photo_unavailable":
        return "Photos from this provider are not available.";
      case "provider_mismatch":
        return "The active places provider changed. Search again.";
      case "saved_place_not_found":
        return "This place is no longer saved to the group.";
      case "group_not_found":
        return "This group is not available. Switch group and try again.";
      case "network_error":
        return error.message;
      default:
        return error.message;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

export interface SavePlaceTarget {
  place_id?: string | null;
  provider: string;
  provider_place_id: string;
}

export function buildSavePlaceBody(
  target: SavePlaceTarget,
): Record<string, string> {
  if (target.place_id) {
    return { place_id: target.place_id };
  }
  return { provider: target.provider, provider_place_id: target.provider_place_id };
}

export function isAlreadySavedError(error: unknown): boolean {
  return error instanceof ApiError && error.code === "place_already_saved";
}

export function categoryOrDefault(
  value: string | undefined,
): DiscoveryCategory | undefined {
  return value as DiscoveryCategory | undefined;
}

export function placeDisplayName(
  place: PlaceSummary | { provider_data?: { name: string } | null },
): string {
  if ("name" in place) return place.name;
  return place.provider_data?.name ?? "Place details unavailable";
}
