import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { MapPin } from "lucide-react";
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.16fr_1fr]">
      <aside
        className="relative flex min-h-64 flex-col justify-between overflow-hidden bg-cover bg-center p-6 text-white sm:p-12 lg:min-h-dvh"
        style={{
          backgroundImage:
            "linear-gradient(180deg,#07182275,transparent 40%,#081b1ef5),url(/photos/city.webp)",
        }}
      >
        <Logo tone="light" />
        <div>
          <p className="mb-4 flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase">
            <MapPin size={16} /> Hyderabad, India
          </p>
          <h1 className="font-display text-4xl leading-[1.03] tracking-tight sm:text-6xl xl:text-7xl">
            Your people.
            <br />
            Your places.
            <br />
            <em className="text-[#dcfa48]">Your plans.</em>
          </h1>
          <p className="mt-6 hidden text-lg lg:block">
            Less deciding. More going.
          </p>
          <a
            className="mt-4 inline-block text-xs text-white/80 underline"
            href="/credits"
          >
            Photo credits
          </a>
        </div>
      </aside>
      <main className="m-auto w-full max-w-lg px-6 py-10 sm:px-10">
        {children}
      </main>
    </div>
  );
}
