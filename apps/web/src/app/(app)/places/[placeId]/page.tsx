import type { Metadata } from "next";

import { PlaceDetailView } from "@/components/places/place-detail-view";

export const metadata: Metadata = {
  title: "Place details",
  description: "Place details and group save options.",
};

interface PlaceDetailPageProps {
  params: Promise<{ placeId: string }>;
}

export default async function PlaceDetailPage({ params }: PlaceDetailPageProps) {
  const { placeId } = await params;
  return (
    <div className="paper-glow -mx-5 -mt-7 min-h-[70vh] px-5 pt-7 sm:-mx-8 sm:px-8 lg:-mx-12 lg:-mt-12 lg:px-12 lg:pt-12">
      <PlaceDetailView placeId={placeId} />
    </div>
  );
}
