"use client";

import type { Session, User } from "@supabase/supabase-js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { demoTokenFor } from "@/lib/api-client";
import { resolveClientAppOrigin } from "@/lib/app-origin";
import { friendlyAuthMessage } from "@/lib/auth-errors";
import { buildAuthCallbackUrl } from "@/lib/auth-redirect";
import {
  forgetDemoSubject,
  isDemoAuthEnabled,
  normalizeDemoSubject,
  readDemoSubject,
  rememberDemoSubject,
} from "@/lib/demo-auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export interface AuthUser {
  id: string;
  email: string | null;
  /** True for local demo sessions. Never true for Supabase sessions. */
  isDemo: boolean;
}

export interface AuthActionResult {
  error?: string;
}

export interface SignUpResult extends AuthActionResult {
  needsConfirmation?: boolean;
}

interface AuthContextValue {
  configured: boolean;
  demoEnabled: boolean;
  loading: boolean;
  user: AuthUser | null;
  session: Session | null;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signUp: (
    email: string,
    password: string,
    displayName?: string,
    next?: string | null,
  ) => Promise<SignUpResult>;
  signInDemo: (identity: string) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  getAccessToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapSupabaseUser(user: User): AuthUser {
  return { id: user.id, email: user.email ?? null, isDemo: false };
}

function demoUser(subject: string): AuthUser {
  return { id: `demo:${subject}`, email: subject, isDemo: true };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [configured] = useState(() => isSupabaseConfigured());
  const [demoEnabled] = useState(() => isDemoAuthEnabled());
  const [loading, setLoading] = useState(configured || demoEnabled);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [demoSubject, setDemoSubject] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();

    if (!supabase) {
      if (!demoEnabled) {
        return;
      }
      let active = true;
      // Defer the state update out of the effect body.
      void Promise.resolve().then(() => {
        if (!active) return;
        const subject = readDemoSubject();
        if (subject) {
          setDemoSubject(subject);
          setUser(demoUser(subject));
        }
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }

    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session);
        setUser(data.session?.user ? mapSupabaseUser(data.session.user) : null);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ? mapSupabaseUser(nextSession.user) : null);
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [demoEnabled]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        return {
          error:
            "Sign-in is not configured. Set the Supabase environment variables and restart the app.",
        };
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        return { error: friendlyAuthMessage(error) };
      }
      setSession(data.session);
      setUser(data.session?.user ? mapSupabaseUser(data.session.user) : null);
      return {};
    },
    [],
  );

  const signUp = useCallback(
    async (
      email: string,
      password: string,
      displayName?: string,
      next?: string | null,
    ): Promise<SignUpResult> => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        return {
          error:
            "Sign-up is not configured. Set the Supabase environment variables and restart the app.",
        };
      }
      const cleanedName = displayName?.trim();
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: buildAuthCallbackUrl(
            resolveClientAppOrigin(window.location.origin),
            next,
          ),
          data: cleanedName ? { display_name: cleanedName } : undefined,
        },
      });
      if (error) {
        return { error: friendlyAuthMessage(error) };
      }
      if (data.session) {
        setSession(data.session);
        setUser(mapSupabaseUser(data.session.user));
        return { needsConfirmation: false };
      }
      return { needsConfirmation: true };
    },
    [],
  );

  const signInDemo = useCallback(
    async (identity: string): Promise<AuthActionResult> => {
      if (!demoEnabled) {
        return {
          error: "Demo sign-in is not enabled for this build.",
        };
      }
      const subject = normalizeDemoSubject(identity);
      if (!subject) {
        return {
          error: "Enter a demo email like demo@covo.local.",
        };
      }
      rememberDemoSubject(subject);
      setDemoSubject(subject);
      setSession(null);
      setUser(demoUser(subject));
      return {};
    },
    [demoEnabled],
  );

  const signOut = useCallback(async () => {
    if (demoSubject) {
      forgetDemoSubject();
      setDemoSubject(null);
    }
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setUser(null);
  }, [demoSubject]);

  const getAccessToken = useCallback(async () => {
    if (demoSubject) {
      return demoTokenFor(demoSubject);
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return null;
    }
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }, [demoSubject]);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured,
      demoEnabled,
      loading,
      user,
      session,
      signIn,
      signUp,
      signInDemo,
      signOut,
      getAccessToken,
    }),
    [
      configured,
      demoEnabled,
      loading,
      user,
      session,
      signIn,
      signUp,
      signInDemo,
      signOut,
      getAccessToken,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return context;
}
