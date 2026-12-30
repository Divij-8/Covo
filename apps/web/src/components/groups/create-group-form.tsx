"use client";

import { CircleAlert, LoaderCircle, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Textarea } from "@/components/ui/field";
import { apiFetch, getErrorMessage } from "@/lib/api-client";
import type { Group } from "@/lib/types";

interface CreateGroupFormProps {
  onCreated: (group: Group) => void;
  submitLabel?: string;
}

/** Create a private group for the signed-in user. Reused by onboarding and /groups/new. */
export function CreateGroupForm({
  onCreated,
  submitLabel = "Create group",
}: CreateGroupFormProps) {
  const { getAccessToken } = useAuth();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; description?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const nextErrors: { name?: string; description?: string } = {};
    const cleanedName = name.trim();
    if (!cleanedName) {
      nextErrors.name = "Give your group a name.";
    } else if (cleanedName.length > 80) {
      nextErrors.name = "Keep the group name under 80 characters.";
    }
    if (description.trim().length > 500) {
      nextErrors.description = "Keep the description under 500 characters.";
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error("Your session has ended. Sign in again.");
      }
      const group = await apiFetch<Group>("/api/v1/groups", {
        method: "POST",
        token,
        body: {
          name: cleanedName,
          description: description.trim() || null,
        },
      });
      onCreated(group);
    } catch (caught) {
      setError(getErrorMessage(caught));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div>
        <Label htmlFor="group-name">Group name</Label>
        <Input
          id="group-name"
          name="name"
          type="text"
          placeholder="Hyderabad Crew"
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
          disabled={submitting}
          aria-invalid={Boolean(fieldErrors.name)}
        />
        <FieldError>{fieldErrors.name}</FieldError>
      </div>

      <div>
        <Label htmlFor="group-description">
          Description{" "}
          <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id="group-description"
          name="description"
          placeholder="Weekend riders, biryani hunters and chai regulars."
          maxLength={500}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          disabled={submitting}
          aria-invalid={Boolean(fieldErrors.description)}
        />
        <div className="mt-1 flex items-center justify-between gap-3">
          <FieldError>{fieldErrors.description}</FieldError>
          <span className="ml-auto text-[0.7rem] text-muted-foreground">
            {description.length}/500
          </span>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#e8c7bd] bg-[#fbeee8] px-4 py-3 text-sm text-[#7a2c14]"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={submitting}>
        {submitting ? (
          <>
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            Creating group…
          </>
        ) : (
          <>
            <Plus className="size-4" aria-hidden="true" />
            {submitLabel}
          </>
        )}
      </Button>
      <p className="text-center text-xs leading-relaxed text-muted-foreground">
        Groups are private. Only people you invite can see the group and its plans.
      </p>
    </form>
  );
}
