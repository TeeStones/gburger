import type { BusinessSettings } from "./types";

/**
 * Google Maps links built from what the admin saved. Nothing is invented:
 * if coordinates are not set we fall back to the saved name + address as the destination.
 * The links work with no API key at all.
 */
export function mapsLinks(s: BusinessSettings) {
  const hasCoords = s.lat !== null && s.lng !== null;
  const destination = hasCoords ? `${s.lat},${s.lng}` : `${s.name}, ${s.address}`;
  const enc = encodeURIComponent(destination);
  const pid = s.placeId ? `&destination_place_id=${encodeURIComponent(s.placeId)}` : "";
  const qpid = s.placeId ? `&query_place_id=${encodeURIComponent(s.placeId)}` : "";

  const directions = `https://www.google.com/maps/dir/?api=1&destination=${enc}${pid}&travelmode=driving`;
  const open = s.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${enc}${qpid}`;

  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY;
  const q = s.placeId ? `place_id:${s.placeId}` : destination;
  // Official Embed API when a key is set; otherwise the keyless interactive embed (address- or coordinate-based pin).
  const embed = key
    ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}`
    : `https://maps.google.com/maps?q=${enc}&z=17&output=embed`;

  return { directions, open, embed, hasCoords };
}
