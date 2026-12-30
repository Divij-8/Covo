import type { Metadata } from "next";

import { GroupSettingsClient } from "@/components/groups/group-settings";

export const metadata: Metadata = {
  title: "Group settings",
  description: "Manage your Covo group, members and invite links.",
};

interface GroupPageProps {
  searchParams: Promise<{ created?: string }>;
  params: Promise<{ groupId: string }>;
}

export default async function GroupSettingsPage({ params, searchParams }: GroupPageProps) {
  const { groupId } = await params;
  return <GroupSettingsClient key={groupId} groupId={groupId} justCreated={(await searchParams).created === "1"} />;
}
