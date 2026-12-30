import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="flex flex-col gap-12">
      <div className="rounded-[2.2rem] border border-border bg-card p-8 sm:p-12">
        <Skeleton className="h-7 w-48 rounded-full" />
        <Skeleton className="mt-6 h-14 w-3/4 max-w-lg" />
        <Skeleton className="mt-4 h-5 w-full max-w-md" />
        <Skeleton className="mt-2 h-5 w-2/3 max-w-sm" />
        <div className="mt-8 flex gap-3">
          <Skeleton className="h-12 w-36 rounded-full" />
          <Skeleton className="h-12 w-32 rounded-full" />
        </div>
      </div>

      <div>
        <Skeleton className="h-4 w-24 rounded-full" />
        <Skeleton className="mt-3 h-8 w-52" />
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-48 rounded-[1.8rem]" />
          <Skeleton className="h-48 rounded-[1.8rem]" />
          <Skeleton className="h-48 rounded-[1.8rem]" />
          <Skeleton className="h-48 rounded-[1.8rem]" />
        </div>
      </div>

      <div>
        <Skeleton className="h-4 w-28 rounded-full" />
        <Skeleton className="mt-3 h-8 w-60" />
        <div className="mt-6 grid gap-5 md:grid-cols-3">
          <Skeleton className="h-80 rounded-[1.8rem]" />
          <Skeleton className="h-80 rounded-[1.8rem]" />
          <Skeleton className="h-80 rounded-[1.8rem]" />
        </div>
      </div>
    </div>
  );
}
