import Link from "next/link";
import photos from "@/lib/photographs.json";

const licenses: Record<string, string> = {
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
  "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
  "CC BY 2.0": "https://creativecommons.org/licenses/by/2.0/",
};
export default function Credits() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <Link className="text-primary font-bold" href="/">
        ← Back to Covo
      </Link>
      <h1 className="mt-10 text-4xl font-bold tracking-tight">Photography</h1>
      <p className="my-5 text-muted-foreground">
        Photographs from Wikimedia Commons, resized and converted to WebP. Crops
        vary by screen. Each photo retains the license shown below. Food, café
        and bowling photos illustrate the activity and may show a different
        venue.
      </p>
      {photos.map((p) => (
        <article key={p.url} className="border-t py-5">
          <a className="font-bold hover:underline" href={p.url}>
            {p.title} ↗
          </a>
          <p className="text-sm mt-2">
            {p.author} ·{" "}
            {licenses[p.license] ? (
              <a className="underline" href={licenses[p.license]}>
                {p.license}
              </a>
            ) : (
              p.license
            )}
          </p>
        </article>
      ))}
    </main>
  );
}
