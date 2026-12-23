import { Link, NavLink } from "react-router-dom";
import { ShoppingBag, Menu, User } from "lucide-react";
import { useState } from "react";
import { useCart } from "@/context/CartContext";
import { useSettings } from "@/hooks/useSettings";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";

const navItems = [
  { to: "/shop", label: "Shop" },
  { to: "/blog", label: "Blog" },
  { to: "/story", label: "Story" },
  { to: "/wholesale", label: "For Business" },
  { to: "/#contact", label: "Contact" },
];

export default function Header() {
  const { count } = useCart();
  const { data: settings } = useSettings();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/85 backdrop-blur">
      {import.meta.env.VITE_SAMPLE_CATALOGUE === "true" && <p className="bg-espresso px-3 py-2 text-center text-xs text-cream">Sample coffees and prices · Orders are paused</p>}
      <div className="container flex h-16 items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2">
          {settings?.logo_url ? (
            <img src={settings.logo_url} alt={settings.brand_name} className="h-9 max-w-[36vw] w-auto object-contain" />
          ) : (
            <span className="flex items-center gap-2 text-[#742b1e]"><span lang="ne" className="text-2xl font-bold leading-normal">मष्टो</span><span className="border-l border-current/30 pl-2 font-serif text-xl font-semibold leading-none tracking-tight">{settings?.brand_name === "Masto Artisan Roastery" || !settings?.brand_name ? "Masto" : settings.brand_name}</span></span>
          )}
        </Link>

        <nav className="hidden items-center gap-4 md:flex">
          {navItems.map((n) => (
            <NavLink
              key={n.to}
              to={n.to} reloadDocument={n.to === "/blog"}
              className={({ isActive }) =>
                cn(
                  "text-sm font-medium text-foreground/75 transition-colors hover:text-foreground",
                  isActive && "text-foreground"
                )
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            to={user ? "/account" : "/login"}
            className="inline-flex h-10 items-center justify-center rounded-full px-3 text-sm font-medium hover:bg-secondary"
            aria-label={user ? "My account" : "Sign in"}
          >
            <User className="h-5 w-5 sm:mr-1.5" />
            <span className="hidden sm:inline">{user ? "Account" : "Sign in"}</span>
          </Link>
          <Link
            to="/cart"
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-secondary"
            aria-label="Cart"
          >
            <ShoppingBag className="h-5 w-5" />
            {count > 0 && (
              <span className="absolute -right-0.5 -top-0.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-semibold text-accent-foreground">
                {count}
              </span>
            )}
          </Link>
          <button
            className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-secondary md:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open} aria-label="Menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-border/60 bg-background md:hidden">
          <nav className="container flex flex-col py-2">
            {navItems.map((n) => (
              <Link
                key={n.to}
                to={n.to} reloadDocument={n.to === "/blog"}
                onClick={() => setOpen(false)}
                className="py-3 text-sm font-medium"
              >
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
