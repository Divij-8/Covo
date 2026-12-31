"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { apiFetch } from "@/lib/api-client";
import { nearbyDeck, type Center } from "@/lib/nearby";
import type { SearchResponse, PlaceSummary } from "@/lib/types";

const city: Center = [17.385, 78.487];

export function useNearby(enabled: boolean, mode: number) {
  const { getAccessToken } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [position, setPosition] = useState<{
    center: Center;
    local: boolean;
    notice: string;
  }>();
  const [wide, setWide] = useState(false);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    places: PlaceSummary[];
    failed: boolean;
  }>();
  const radius = mode === 1 ? (wide ? 50 : 30) : wide ? 20 : 5;
  const key = [attempt, retry, mode, radius].join("/");
  const current =
    enabled && position && result?.key === key ? result : undefined;
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    function fallback(notice = "") {
      if (active) setPosition({ center: city, local: false, notice });
    }
    async function locate() {
      if (!navigator.geolocation)
        return fallback("Location is unavailable in this browser.");
      if (!attempt) {
        const permission = await navigator.permissions
          ?.query({ name: "geolocation" })
          .catch(() => null);
        if (permission?.state !== "granted") return fallback();
      }
      if (!active) return;
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (active)
            setPosition({
              center: [
                Number(coords.latitude.toFixed(3)),
                Number(coords.longitude.toFixed(3)),
              ],
              local: true,
              notice: "",
            });
        },
        (e) =>
          fallback(
            e.code === 1
              ? "Allow location in your browser settings to see nearby picks."
              : "Couldn’t get your location.",
          ),
        { timeout: 9000, maximumAge: attempt ? 0 : 120000 },
      );
    }
    void locate();
    return () => {
      active = false;
    };
  }, [enabled, attempt]);

  useEffect(() => {
    if (!enabled || !position) return;
    const controller = new AbortController();
    const { signal } = controller;
    const [lat, lng] = position.center;
    async function search() {
      try {
        const token = await getAccessToken();
        if (signal.aborted) return;
        if (!token) throw new Error("Sign in required");
        const data = await apiFetch<SearchResponse>("/api/v1/places/nearby", {
          method: "POST",
          token,
          signal,
          body: {
            lat,
            lng,
            mood: ["eat", "ride", "explore"][mode] ?? "all",
            radius_m: radius * 1000,
          },
        });
        if (!signal.aborted)
          setResult({
            key,
            places: nearbyDeck(data.results, [lat, lng], radius),
            failed: false,
          });
      } catch {
        if (!signal.aborted) setResult({ key, places: [], failed: true });
      }
    }
    void search();
    return () => controller.abort();
  }, [enabled, position, getAccessToken, key, mode, radius]);

  return {
    position,
    radius,
    wide,
    loading: enabled && !current,
    places: current?.places,
    failed: current?.failed,
    locate() {
      setPosition(undefined);
      setWide(false);
      setAttempt((n) => n + 1);
    },
    expand() {
      setWide(!wide);
    },
    retry() {
      setRetry((n) => n + 1);
    },
  };
}
