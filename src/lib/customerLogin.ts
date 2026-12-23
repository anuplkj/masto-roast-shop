export function customerDestination(path: string | null) {
  return path && ["/account","/checkout","/cart","/shop","/"].includes(path) ? path : "/account";
}

export function googleOptions(origin: string) {
  return {
    provider: "google" as const,
    options: {
      redirectTo: new URL("/login", origin).href,
      queryParams: { prompt: "select_account" },
    },
  };
}

// Use the Auth service's public provider flags. No OAuth secrets belong in the app.
export async function googleEnabled(signal: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch(import.meta.env.VITE_SUPABASE_URL + "/auth/v1/settings", {
      headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
      cache: "no-store",
      signal,
    });
    return response.ok && (await response.json())?.external?.google === true;
  } catch {
    return false;
  }
}
