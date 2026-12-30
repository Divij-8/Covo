"use client";
import { useState } from "react";
import useSWR from "swr";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Label, Input } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { CATEGORIES } from "@/lib/categories";
import { apiFetch, getErrorMessage } from "@/lib/api-client";
import type { Preferences } from "@/lib/adventures";

export function GroupDefaults({
  groupId,
  canManage,
}: {
  groupId: string;
  canManage: boolean;
}) {
  const { getAccessToken } = useAuth();
  const path = "/api/v1/groups/" + groupId + "/preferences";
  const { data, mutate, error } = useSWR(path, async () =>
    apiFetch<Preferences>(path, { token: await getAccessToken() }),
  );
  const [status, setStatus] = useState("");
  return (
    <Card className="p-6 sm:p-7">
      <h2 className="font-display text-2xl font-semibold tracking-tight">
        Group preferences
      </h2>
      <p className="my-3 text-sm text-muted-foreground">
        Set a starting budget for plans and guide your group’s surprise picks.
      </p>
      {error && <p role="alert">{getErrorMessage(error)}</p>}
      {data && (
        <form
          key={groupId}
          onSubmit={async (e) => {
            e.preventDefault();
            const values = new FormData(e.currentTarget);
            setStatus("Saving…");
            try {
              const result = await apiFetch<Preferences>(path, {
                token: await getAccessToken(),
                method: "PATCH",
                body: {
                  budget_max: values.get("budget")
                    ? Number(values.get("budget"))
                    : null,
                  preferred_categories: values.getAll("category"),
                },
              });
              await mutate(result, false);
              setStatus("Preferences saved");
            } catch (e) {
              setStatus(getErrorMessage(e));
            }
          }}
        >
          <fieldset disabled={!canManage || status === "Saving…"}>
            <Label>
              Usual limit per person (₹)
              <Input
                name="budget"
                type="number"
                min={0}
                max={10000000}
                placeholder="Flexible"
                defaultValue={data.budget_max ?? ""}
              />
            </Label>
            <div className="my-4 grid gap-3 sm:grid-cols-2">
              {CATEGORIES.map((c) => (
                <label className="flex items-center gap-2 text-sm" key={c.key}>
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    name="category"
                    value={c.key}
                    defaultChecked={data.preferred_categories.includes(c.key)}
                  />
                  {c.label}
                </label>
              ))}
            </div>
            {canManage && <Button size="sm">Save preferences</Button>}
          </fieldset>
          <p className="mt-2 text-sm" role="status">
            {status}
          </p>
        </form>
      )}
    </Card>
  );
}
