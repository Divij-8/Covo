import "./world.css";
import type { ReactNode } from "react";

import { AppShell } from "@/components/app-shell";
import { RequireAuth } from "@/components/auth/require-auth";
import { GroupGate } from "@/components/groups/group-gate";
import { GroupProvider } from "@/components/groups/group-provider";

export default function SignedInLayout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <GroupProvider>
        <GroupGate>
          <AppShell>{children}</AppShell>
        </GroupGate>
      </GroupProvider>
    </RequireAuth>
  );
}
