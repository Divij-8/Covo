"use client";
import {
  Bookmark,
  CalendarDays,
  Compass,
  Images,
  MapPin,
  Camera,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode } from "react";
import { SWRConfig } from "swr";
import { GroupSwitcher } from "@/components/groups/group-switcher";
import { useGroups } from "@/components/groups/group-provider";
import { Logo } from "@/components/logo";

const items = [
  { href: "/", label: "Discover", icon: Compass },
  { href: "/places", label: "Our Places", icon: Bookmark },
  { href: "/outings", label: "Outings", icon: CalendarDays },
  { href: "/outings/memories", label: "Memories", icon: Images },
];
const cache = { provider: () => new Map() };
export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { profile, activeGroup } = useGroups();
  const home = path === "/";
  const links = items.map(({ href, label, icon: Icon }) => {
    const active =
      href === path || (href === "/places" && path.startsWith("/places/"));
    return (
      <Link
        key={href}
        aria-current={active ? "page" : undefined}
        href={href}
        className={"nav-item " + (active ? "active" : "")}
      >
        <Icon size={22} strokeWidth={active ? 2.4 : 1.9} />
        {label}
      </Link>
    );
  });
  const avatar = (
    <Link className="profile-dot" href="/profile" aria-label="Profile">
      {profile?.display_name[0]?.toUpperCase()}
    </Link>
  );
  return (
    <div className="workspace">
      <aside className="rail">
        <Link href="/" aria-label="Covo home">
          <Logo tone="light" />
        </Link>
        <nav aria-label="Primary">{links}</nav>
        <div className="rail-foot">
          <Link
            href="/credits"
            title="Photo credits"
            aria-label="Photo credits"
          >
            <Camera size={19} />
          </Link>
          {avatar}
        </div>
      </aside>
      <header className={"top-line wrap " + (home ? "overlay" : "")}>
        <Link className="compact-brand" href="/" aria-label="Covo home">
          <Logo tone="light" />
        </Link>
        <span className="city-label">
          <MapPin size={17} />
          Hyderabad, India
        </span>
        <div className="crew-menu">
          <GroupSwitcher />
          {avatar}
        </div>
      </header>
      <SWRConfig key={activeGroup?.id} value={cache}>
        <main className={home ? "discover-main" : "wrap subpage"}>
          {children}
        </main>
      </SWRConfig>
      <nav className="app-dock" aria-label="Primary">
        {links}
      </nav>
      <footer className="wrap credits-link">
        <Link href="/credits">Photo credits</Link>
        {" · "}
        <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">Powered by Geoapify</a>
        {" · "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap contributors
        </a>
      </footer>
    </div>
  );
}
