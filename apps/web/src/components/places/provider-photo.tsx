"use client";

import { ImageIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { apiFetchBlob } from "@/lib/api-client";
import { cn } from "@/lib/utils";

interface ProviderPhotoProps {
  provider: string;
  photoRef: string | null | undefined;
  alt: string;
  className?: string;
}

/**
 * Loads provider photos through the authenticated server endpoint.
 * No provider key is exposed to the browser and no photo is cached.
 */
export function ProviderPhoto({
  provider,
  photoRef,
  alt,
  className,
}: ProviderPhotoProps) {
  const { getAccessToken } = useAuth();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!photoRef || provider === "guide") return;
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
        setUrl(objectUrl);
        setFailed(false);
      } catch {
        if (active) setFailed(true);
      }
    }

    void load();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [getAccessToken, photoRef, provider]);

  if (provider === "guide" && photoRef && /^[a-z]+$/.test(photoRef))
    return (
      <div
        className={cn("bg-cover bg-center", className)}
        role="img"
        aria-label="Guide photograph"
        style={{ backgroundImage: "url(/photos/" + photoRef + ".webp)" }}
      />
    );
  if (!photoRef || failed || !url) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-gradient-to-br from-muted to-secondary text-muted-foreground",
          className,
        )}
        role="img"
        aria-label={`${alt} (photo not available)`}
      >
        <ImageIcon className="size-6 opacity-60" aria-hidden="true" />
      </div>
    );
  }

  return (
    // Blob URLs from authenticated fetches cannot use next/image.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={alt} className={cn("object-cover", className)} />
  );
}
