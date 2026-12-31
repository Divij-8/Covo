"use client";

import { useGooglePhoto } from "./google-place";
import { art } from "@/lib/adventures";
import type { DiscoveryCategory } from "@/lib/types";
import { useEffect, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { apiFetchBlob } from "@/lib/api-client";
import { cn } from "@/lib/utils";

interface ProviderPhotoProps {
  showCaption?: boolean;
  category: DiscoveryCategory;
  provider: string;
  photoRef: string | null | undefined;
  alt: string;
  className?: string;
}

/**
 * Prefer a live Google photo or Commons thumbnail, then authenticated provider
 * photos. Bundled artwork keeps every category covered offline.
 */
export function ProviderPhoto({
  showCaption = false,
  category,
  provider,
  photoRef,
  alt,
  className,
}: ProviderPhotoProps) {
  const { getAccessToken } = useAuth();
  const [blob, setBlob] = useState<{ ref: string; url: string }>();
  const [failed, setFailed] = useState<string>();
  const commons = commonsUrl(photoRef);
  const google = useGooglePhoto();

  useEffect(() => {
    if (!photoRef || provider === "guide" || commons) return;
    let active = true;
    let objectUrl: string | null = null;
    const ref = photoRef;

    async function load() {
      try {
        const token = await getAccessToken();
        if (!token) throw new Error("No session");
        const blob = await apiFetchBlob(
          `/api/v1/places/photo?provider=${encodeURIComponent(
            provider,
          )}&photo_ref=${encodeURIComponent(ref)}`,
          { token },
        );
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setBlob({ ref, url: objectUrl });
        setFailed(undefined);
      } catch {
        if (active) setFailed(ref);
      }
    }

    void load();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [getAccessToken, photoRef, provider, commons]);

  const alternate = {
    food: "evening",
    cafes: "coffee",
    activities: "bowling",
    viewpoints: "horizon",
    ride_destinations: "lake",
    hidden_gems: "city",
  };
  const variant =
    Array.from(alt).reduce((sum, c) => sum + c.charCodeAt(0), 0) % 2;
  const bundled =
    provider === "guide" && photoRef && /^[a-z]+$/.test(photoRef)
      ? photoRef
      : variant
        ? alternate[category]
        : art[category];
  const candidate =
    google || commons || (blob?.ref === photoRef ? blob?.url : null);
  const source = candidate !== failed ? candidate : null;
  if (!source) {
    return (
      <div
        className={cn("flex items-end bg-cover bg-center", className)}
        role="img"
        aria-label="Illustrative photograph"
        style={{ backgroundImage: "url(/photos/" + bundled + ".webp)" }}
      >
        {showCaption && (
          <span className="m-3 rounded-full bg-black/70 px-3 py-1 text-xs text-white">
            Illustrative photo
          </span>
        )}
      </div>
    );
  }
  return (
    // Blob URLs from authenticated fetches cannot use next/image.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={source}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(source)}
      alt={alt}
      className={cn("object-cover", className)}
    />
  );
}

function commonsUrl(ref?: string | null) {
  return ref &&
    /^https:\/\/(upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//.test(ref)
    ? ref
    : null;
}

export function PhotoCredit({ photoRef }: { photoRef?: string | null }) {
  const url = commonsUrl(photoRef);
  if (!url) return null;
  const file = url.split("/").at(url.includes("/commons/thumb/") ? -2 : -1);
  return (
    <a
      className="text-xs text-muted-foreground underline underline-offset-2"
      target="_blank"
      rel="noreferrer"
      href={"https://commons.wikimedia.org/wiki/File:" + file}
    >
      Photo credits · Wikimedia Commons
    </a>
  );
}
