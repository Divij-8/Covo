import type { Metadata } from "next";

import { GroupSettingsClient } from "@/components/groups/group-settings";

export const metadata: Metadata = {
  title: "Group settings",
  description: "Manage your Covo group, members and invite links.",
};

interface GroupPageProps {
  params: Promise<{ groupId: string }>;
}

export default async function GroupSettingsPage({ params }: GroupPageProps) {
  const { groupId } = await params;
  return <GroupSettingsClient groupId={groupId} />;
}
