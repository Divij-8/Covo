import { Board } from "@/components/outings/board";
export const metadata = { title: "Outings" };
export default async function Outings({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; place?: string }>;
}) {
  const params = await searchParams;
  return (
    <Board
      key={(params.new ?? "") + (params.place ?? "")}
      initial={params.new}
      placeId={params.place}
    />
  );
}
