import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export interface Profile {
  id: string;
  email: string;
  name: string;
  avatar_url?: string;
  auth_provider: string;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  role: string;
}

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  workspace: Workspace | null;
  session: Session | null;
  loading: boolean;
  isRecovery: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (
    email: string,
    password: string,
    name?: string,
  ) => Promise<{ error: Error | null; needsConfirmation?: boolean }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: Error | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: Error | null }>;
  updateProfile: (data: { name?: string; avatar_url?: string }) => Promise<{ error: Error | null }>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRecovery, setIsRecovery] = useState(false);

  const fetchUserData = async (userId: string, userEmail?: string) => {
    try {
      // 1. Fetch Profile
      const { data: profData } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();

      if (profData) {
        setProfile(profData as Profile);
      } else {
        setProfile({
          id: userId,
          email: userEmail || "",
          name: userEmail?.split("@")[0] || "User",
          auth_provider: "email",
        });
      }

      // 2. Fetch User's Workspace
      const { data: memberData } = await supabase
        .from("workspace_members")
        .select("workspace_id, role, workspaces (id, name, slug)")
        .eq("user_id", userId)
        .limit(1)
        .maybeSingle();

      if (memberData && memberData.workspaces) {
        const ws = memberData.workspaces as unknown as { id: string; name: string; slug: string };
        setWorkspace({
          id: ws.id,
          name: ws.name,
          slug: ws.slug,
          role: memberData.role,
        });
      } else {
        // Fallback default workspace
        setWorkspace({
          id: "default-ws",
          name: `${userEmail?.split("@")[0] || "My"}'s Workspace`,
          slug: "default",
          role: "owner",
        });
      }
    } catch {
      // ignore network errors, fallback retains state
    }
  };

  useEffect(() => {
    // 1. Check current session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchUserData(session.user.id, session.user.email);
      }
      setLoading(false);
    });

    // 2. Listen to auth state transitions
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, currentSession) => {
      setSession(currentSession);
      setUser(currentSession?.user ?? null);

      if (event === "PASSWORD_RECOVERY") {
        setIsRecovery(true);
      }

      if (currentSession?.user) {
        await fetchUserData(currentSession.user.id, currentSession.user.email);
      } else {
        setProfile(null);
        setWorkspace(null);
      }

      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    return { error };
  };

  const signUp = async (email: string, password: string, name?: string) => {
    const cleanEmail = email.trim();
    const displayName = name?.trim() || cleanEmail.split("@")[0];

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          name: displayName,
          full_name: displayName,
        },
      },
    });

    if (error) {
      return { error };
    }

    const needsConfirmation = data.session === null;
    return { error: null, needsConfirmation };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
    setWorkspace(null);
    setIsRecovery(false);
  };

  const resetPassword = async (email: string) => {
    const redirectUrl = `${window.location.origin}/login?mode=recovery`;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: redirectUrl,
    });
    return { error };
  };

  const updatePassword = async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    if (!error) {
      setIsRecovery(false);
    }
    return { error };
  };

  const updateProfile = async (data: { name?: string; avatar_url?: string }) => {
    if (!user) return { error: new Error("No active user session") };

    const updates: Record<string, unknown> = {
      ...data,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from("profiles")
      .update(updates)
      .eq("id", user.id);

    if (!error && profile) {
      setProfile({ ...profile, ...data });
    }
    return { error };
  };

  const refreshProfile = async () => {
    if (user) {
      await fetchUserData(user.id, user.email);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        workspace,
        session,
        loading,
        isRecovery,
        signIn,
        signUp,
        signOut,
        resetPassword,
        updatePassword,
        updateProfile,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
