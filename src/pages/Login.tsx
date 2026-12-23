import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { customerDestination, googleEnabled, googleOptions } from "@/lib/customerLogin";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEO from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/hooks/use-toast";

export default function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const redirect = customerDestination(params.get("redirect"));
  const [available, setAvailable] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [googleError, setGoogleError] = useState(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    return params.has("error") || fragment.has("error") || fragment.has("error_code");
  });

  useEffect(() => {
    const controller = new AbortController();
    void googleEnabled(controller.signal).then(enabled => {
      if (!controller.signal.aborted) setAvailable(enabled);
    });
    const reset = () => setConnecting(false);
    window.addEventListener("pageshow",reset);
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if ((event === "INITIAL_SESSION" || event === "SIGNED_IN") && session?.user) {
        let target = redirect;
        try {
          const pending = sessionStorage.getItem("shop-google-return");
          if (pending && session.user.app_metadata?.provider === "google") target = customerDestination(pending);
          sessionStorage.removeItem("shop-google-return");
        } catch { /* Fall back to the current customer route. */ }
        navigate(target, { replace:true });
      }
    });
    return () => {
      controller.abort();
      subscription.unsubscribe();
      window.removeEventListener("pageshow",reset);
    };
  }, [navigate, redirect]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      navigate(redirect);
    } catch (err: unknown) {
      toast({ title: "Sign in failed", description: err instanceof Error ? err.message : "Try again", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const signUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.auth.signUp({
        email, password,
        options: { emailRedirectTo: `${window.location.origin}${redirect}` },
      });
      if (error) throw error;
      toast({ title: "Account created", description: "Check your email to confirm your account." });
    } catch (err: unknown) {
      toast({ title: "Sign up failed", description: err instanceof Error ? err.message : "Try again", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const google = async () => {
    setConnecting(true);
    setGoogleError(false);
    try {
      try { sessionStorage.setItem("shop-google-return", redirect); } catch { /* Account is the default. */ }
      const { error } = await supabase.auth.signInWithOAuth(googleOptions(window.location.origin));
      if (error) throw error;
    } catch {
      setGoogleError(true);
      setConnecting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <SEO title="Sign in" description="Sign in to view your Masto coffee order history." canonical="/login" noindex />
      <Header />
      <section className="container max-w-md py-16">
        <div className="rounded-2xl border border-border/60 bg-card p-8 shadow-card">
          <h1 className="font-serif text-3xl text-espresso">Welcome</h1>
          <p className="mt-1 text-sm text-muted-foreground">Sign in to track your orders.</p>

          {googleError && <p role="alert" className="mt-4 text-sm text-destructive">Google sign-in didn’t finish. Try again or use your email and password.</p>}
          {available && <>
            <Button type="button" variant="outline" onClick={google} disabled={loading || connecting} className="mt-6 h-12 w-full gap-3 bg-white text-espresso">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.99.66-2.25 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9z"/>
                <path fill="#EA4335" d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.6 10.6 0 0 0 12 1a11 11 0 0 0-9.82 6.05l3.66 2.84C6.71 7.29 9.14 5.36 12 5.36z"/>
              </svg>
              {connecting ? "Connecting…" : "Continue with Google"}
            </Button>
            <div className="mt-5 flex items-center gap-3 text-xs text-muted-foreground"><div className="h-px flex-1 bg-border"/>or use email<div className="h-px flex-1 bg-border"/></div>
          </>}

          <Tabs defaultValue="signin" className="mt-6">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="signin">Sign in</TabsTrigger>
              <TabsTrigger value="signup">Create account</TabsTrigger>
            </TabsList>

            <TabsContent value="signin" className="mt-6">
              <form onSubmit={signIn} className="space-y-4">
                <div>
                  <Label>Email</Label>
                  <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" autoComplete="email" />
                </div>
                <div>
                  <Label>Password</Label>
                  <Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1" autoComplete="current-password" />
                </div>
                <Button type="submit" disabled={loading} className="w-full bg-espresso text-cream hover:bg-espresso/90">
                  {loading ? "Please wait…" : "Sign in"}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="signup" className="mt-6">
              <form onSubmit={signUp} className="space-y-4">
                <div>
                  <Label>Email</Label>
                  <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" autoComplete="email" />
                </div>
                <div>
                  <Label>Password</Label>
                  <Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1" autoComplete="new-password" />
                </div>
                <Button type="submit" disabled={loading} className="w-full bg-espresso text-cream hover:bg-espresso/90">
                  {loading ? "Please wait…" : "Create account"}
                </Button>
              </form>
            </TabsContent>
          </Tabs>


          <Link to="/" className="mt-6 block text-center text-xs text-muted-foreground hover:text-foreground">← Back to site</Link>
        </div>
      </section>
      <Footer />
    </div>
  );
}
