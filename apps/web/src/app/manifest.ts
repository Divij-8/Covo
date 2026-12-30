import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Covo — Your people. Your places. Your plans.",
    short_name: "Covo",
    description: "Make plans with your private group.",
    start_url: "/",
    display: "standalone",
    theme_color: "#101112",
    background_color: "#101112",
    icons: [192, 512].map((size) => ({
      src: "/covo-" + size + ".png",
      sizes: size + "x" + size,
      type: "image/png",
    })),
  };
}
