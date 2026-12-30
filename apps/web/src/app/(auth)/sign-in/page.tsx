import type { Metadata } from "next";

import { SignInForm } from "@/components/auth/sign-in-form";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your Covo groups.",
};

interface SignInPageProps {
  searchParams: Promise<{
    next?: string | string[];
    error?: string | string[];
    error_code?: string | string[];
    error_description?: string | string[];
  }>;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const params = await searchParams;
  return (
    <SignInForm
      next={first(params.next)}
      callbackError={first(params.error)}
      callbackErrorCode={first(params.error_code)}
      callbackErrorDescription={first(params.error_description)}
    />
  );
}
