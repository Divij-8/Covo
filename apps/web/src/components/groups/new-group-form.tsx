"use client";

import { useRouter } from "next/navigation";

import { CreateGroupForm } from "@/components/groups/create-group-form";
import { useGroups } from "@/components/groups/group-provider";

export function NewGroupForm() {
  const router = useRouter();
  const { refresh, setActiveGroup } = useGroups();

  return (
    <CreateGroupForm
      onCreated={async (group) => {
        setActiveGroup(group.id);
        await refresh();
        router.replace(`/groups/${group.id}?created=1`);
      }}
    />
  );
}
