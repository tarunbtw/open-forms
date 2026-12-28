import { useQuery } from "@tanstack/react-query";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  baseURL: window.location.origin,
  fetchOptions: {
    credentials: "include",
  },
});

export const { useSession, signIn, signUp, signOut } = authClient;

export function useAuthSettings() {
  return useQuery({
    queryKey: ["auth-settings"],

    queryFn: async () => {
      const response = await fetch("/api/auth/config");
      if (!response.ok) throw Error("Unable to load sign-in settings");
      return (await response.json()) as {
        requireEmailVerification: boolean;
        googleEnabled: boolean;
        appOrigin: string;
      };
    },
  });
}
export function useAccountSession() {
  const session = useSession();
  const check = !!session.data && !session.data.user.emailVerified;
  const config = useAuthSettings();
  return {
    ...session,
    isPending: session.isPending || (check && config.isPending),
    needsVerification: check && config.data?.requireEmailVerification !== false,
  };
}
