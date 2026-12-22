"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AppUserRole } from "@/lib/security/jwt";

export interface AuthSessionUser {
  id: string;
  fullName: string;
  email: string;
  documentType: "CPF" | "CNPJ";
  maskedDocument: string;
  phone: string;
  birthDate: string;
  role: AppUserRole;
  status: string;
  emailVerified: boolean;
  totpEnabled: boolean;
  marketingOptIn: boolean;
  memberSince: string;
}

interface MeResponse {
  authenticated: boolean;
  user: AuthSessionUser | null;
}

export function useAuthSession() {
  const queryClient = useQueryClient();

  const query = useQuery<MeResponse>({
    queryKey: ["cultivida-auth-me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "include",
      });
      if (!res.ok) {
        return { authenticated: false, user: null };
      }
      return (await res.json()) as MeResponse;
    },
    staleTime: 45_000,
  });

  const invalidateSession = async () => {
    await queryClient.invalidateQueries({ queryKey: ["cultivida-auth-me"] });
  };

  const logout = async () => {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
    });
    queryClient.setQueryData(["cultivida-auth-me"], {
      authenticated: false,
      user: null,
    });
  };

  return {
    authenticated: Boolean(query.data?.authenticated && query.data?.user),
    user: query.data?.user ?? null,
    isLoading: query.isLoading,
    invalidateSession,
    logout,
  };
}
