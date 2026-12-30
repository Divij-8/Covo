import type { Metadata } from "next";

import { InviteAccept } from "@/components/invitations/invite-accept";

export const metadata: Metadata = {
  title: "Group invitation",
  description: "You were invited to join a private Covo group.",
};

interface InvitePageProps {
  params: Promise<{ token: string }>;
}

export default async function InvitePage({ params }: InvitePageProps) {
  const { token } = await params;
  return <InviteAccept token={token} />;
}
