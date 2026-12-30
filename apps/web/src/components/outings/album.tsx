"use client";
import { useState, useEffect } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { apiFetchBlob } from "@/lib/api-client";
import { Camera, Trash2 } from "lucide-react";
import type { Crew } from "./use-crew";
import type { Plan } from "@/lib/adventures";

async function compress(file: File) {
  const img = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = img.width * scale;
    canvas.height = img.height * scale;
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.84).split(",")[1];
  } finally {
    img.close();
  }
}
function Photo({ path }: { path: string }) {
  const { getAccessToken } = useAuth();
  const [url, setUrl] = useState("");
  useEffect(() => {
    let live = true,
      src = "";
    void getAccessToken()
      .then((token) => apiFetchBlob(path, { token }))
      .then((blob) => {
        if (live) {
          src = URL.createObjectURL(blob);
          setUrl(src);
        }
      })
      .catch(() => {
        if (live) setUrl("failed");
      });
    return () => {
      live = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [getAccessToken, path]);
  if (!url || url === "failed")
    return (
      <span className="text-xs">{url ? "Image unavailable" : "Loading…"}</span>
    );
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Open memory photo"
      style={{ backgroundImage: "url(" + url + ")" }}
      className="block aspect-square rounded-2xl bg-cover bg-center"
    />
  );
}
export function Album({
  crew,
  plan,
  run,
}: {
  crew: Crew;
  plan: Plan;
  run: (fn: () => Promise<unknown>) => void;
}) {
  const path = "/outings/" + plan.id + "/photos";
  return (
    <div className="grid grid-cols-3 gap-2">
      {plan.photos.map((p) => (
        <div key={p.id} className="relative">
          <Photo path={crew.base + path + "/" + p.id} />
          {(crew.me === p.author || crew.group?.role !== "member") && (
            <button
              className="absolute top-1 right-1 rounded-full bg-white text-black p-2"
              aria-label="Delete photo"
              onClick={() => {
                if (confirm("Delete this photo for everyone?"))
                  run(() => crew.write(path + "/" + p.id, "DELETE"));
              }}
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      ))}
      <label className="relative flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed bg-background text-xs font-bold focus-within:ring">
        <Camera size={18} />
        Add photo
        <input
          className="sr-only"
          type="file"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file)
              run(async () =>
                crew.write(path, "POST", { data: await compress(file) }),
              );
            e.target.value = "";
          }}
        />
      </label>
    </div>
  );
}
