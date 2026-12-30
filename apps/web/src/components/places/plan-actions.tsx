"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useCrew } from "@/components/outings/use-crew";
import { ApiError, getErrorMessage } from "@/lib/api-client";
import type { ProviderDetailsRead } from "@/lib/types";
export function PlanActions({ target }: { target: ProviderDetailsRead }) {
  const crew = useCrew(),
    router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function open(mode: string) {
    setBusy(true);
    try {
      const saved = crew.saved.find(
        (s) =>
          s.provider_data?.provider === target.provider &&
          s.provider_data.provider_place_id === target.provider_place_id,
      );
      let id = saved?.place_id;
      if (!id) {
        try {
          const result = await crew.write("/places", "POST", {
            provider: target.provider,
            provider_place_id: target.provider_place_id,
          });
          id = result?.place_id;
        } catch (e) {
          if (e instanceof ApiError && e.code === "place_already_saved") {
            id = (e.details as { place_id: string }).place_id;
            await crew.refresh();
          } else throw e;
        }
      }
      if (id) router.push("/outings?new=" + mode + "&place=" + id);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mb-3 flex flex-wrap gap-2">
      <Button disabled={busy || crew.loading} onClick={() => void open("plan")}>
        Plan outing
      </Button>
      <Button
        variant="outline"
        disabled={busy || crew.loading}
        onClick={() => void open("idea")}
      >
        Suggest & vote
      </Button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
