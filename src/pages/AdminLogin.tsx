import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Mode = "signin" | "request" | "sent" | "reset";

// Supabase may finish the redirect before React mounts the login form.
let pendingRecoveryEmail = "";
if (window.location.pathname === "/admin/login") {
  const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      pendingRecoveryEmail = session?.user.email ?? "";
      subscription.unsubscribe();
    } else if (event === "SIGNED_OUT") {
      pendingRecoveryEmail = "";
    }
  });
}

export default function AdminLogin() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [account, setAccount] = useState("");

  function show(next: Mode, notice = "") {
    setPassword("");
    setConfirm("");
    setMessage(notice);
    setMode(next);
  }

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session?.user.email) {
        setAccount(session.user.email);
        show("reset");
      }
    });
    if (pendingRecoveryEmail) {
      setAccount(pendingRecoveryEmail);
      show("reset");
    }
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    if (fragment.has("error") || new URLSearchParams(window.location.search).has("error")) {
      show("request", "That link is invalid or expired. Request a new email.");
      window.history.replaceState(null, "", window.location.pathname);
    }
    return () => subscription.unsubscribe();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || mode === "sent") return;
    setLoading(true);
    setMessage("");
    try {
      const address = email.trim().toLowerCase();
      if (mode === "request") {
        const { error } = await supabase.auth.resetPasswordForEmail(address, {
          redirectTo: window.location.origin + "/admin/login",
        });
        if (error) throw error;
        show("sent");
      } else if (mode === "reset") {
        if (password !== confirm) throw new Error("The passwords do not match.");
        const { data, error: sessionError } = await supabase.auth.getUser();
        if (sessionError || !account || data.user?.email !== account) {
          show("request", "Your session changed or expired. Request a new link.");
          return;
        }
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        pendingRecoveryEmail = "";
        navigate("/admin", { replace: true });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: address, password });
        if (error) throw error;
        navigate("/admin", { replace: true });
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const titles = { signin: "Admin sign in", request: "Reset password", sent: "Check your email", reset: "Choose a new password" };
  const descriptions = {
    signin: "Sign in to manage products, orders and inquiries.",
    request: "Enter your admin email to request a password reset link.",
    sent: "If an account exists, open the latest link in the same browser. Check your spam folder too.",
    reset: "Set a new password for " + account,
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream p-6">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-border bg-card p-8 shadow-soft">
        <h1 className="font-serif text-2xl text-espresso">{titles[mode]}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{descriptions[mode]}</p>
        <div className="mt-6 space-y-4">
          {(mode === "signin" || mode === "request") && <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" required value={email} onChange={e => setEmail(e.target.value)} className="mt-1" autoComplete="email" />
          </div>}
          {(mode === "signin" || mode === "reset") && <div>
            <Label htmlFor="password">{mode === "reset" ? "New password (at least 12 characters)" : "Password"}</Label>
            <Input id="password" type="password" required minLength={mode === "reset" ? 12 : 1} value={password} onChange={e => setPassword(e.target.value)} className="mt-1" autoComplete={mode === "reset" ? "new-password" : "current-password"} />
          </div>}
          {mode === "reset" && <div>
            <Label htmlFor="confirm">Confirm new password</Label>
            <Input id="confirm" type="password" required value={confirm} onChange={e => setConfirm(e.target.value)} className="mt-1" autoComplete="new-password" />
          </div>}
        </div>
        {message && <p role="alert" className="mt-4 text-sm text-destructive">{message}</p>}
        {mode !== "sent" && <Button type="submit" disabled={loading} className="mt-5 w-full bg-espresso text-cream hover:bg-espresso/90">
          {loading ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "request" ? "Send reset link" : "Save new password"}
        </Button>}
        <button type="button" disabled={loading} onClick={() => show(mode === "signin" ? "request" : "signin")} className="mt-4 block w-full text-center text-sm text-espresso hover:underline">
          {mode === "signin" ? "Forgot password?" : "Back to sign in"}
        </button>
        <Link to="/" className="mt-3 block text-center text-xs text-muted-foreground hover:text-foreground">← Back to site</Link>
      </form>
    </div>
  );
}
