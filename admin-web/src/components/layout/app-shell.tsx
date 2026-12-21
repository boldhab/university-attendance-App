"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  LogIn,
  LogOut,
  Settings,
  Menu,
  UserRound,
} from "lucide-react";
import { Brand } from "./brand";
import { submitAdmin } from "@/lib/admin/web-client";
import { toast } from "sonner";
import { destinations, navigation } from "@/config/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DialogContent,
  DialogRoot,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownRoot,
  DropdownTrigger,
} from "@/components/ui/dropdown-menu";

function SidebarNav({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav className="sidebar-nav" aria-label="Main navigation">
      {navigation.map((group) => (
        <div className="nav-group" key={group.title}>
          <p>{group.title}</p>
          <ul>
            {group.items.map(({ slug, label, icon: Icon }) => {
              const href = `/${slug}`;
              return (
                <li key={slug}>
                  <Link
                    href={href}
                    prefetch={false}
                    aria-current={pathname === href ? "page" : undefined}
                    onClick={onNavigate}
                    className="nav-link"
                  >
                    <Icon aria-hidden="true" />
                    <span>{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function AppShell({
  children,
  administrator,
}: {
  children: ReactNode;
  administrator?: { name: string; expiresAt: number };
}) {
  const [signingOut, setSigningOut] = useState(false);
  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await submitAdmin("logout");
      window.location.replace("/login");
    } catch {
      toast.error("Could not sign out. Try again.");
      setSigningOut(false);
    }
  }
  const expiresAt = administrator?.expiresAt;
  useEffect(() => {
    if (!expiresAt) return;
    function checkExpiry() {
      if (expiresAt && Date.now() >= expiresAt)
        window.location.replace("/login?reason=expired");
    }
    const timer = window.setTimeout(
      checkExpiry,
      Math.max(0, expiresAt - Date.now()),
    );
    document.addEventListener("visibilitychange", checkExpiry);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkExpiry);
    };
  }, [expiresAt]);
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) setDrawer(false);
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);
  const title =
    destinations.find((item) => `/${item.slug}` === pathname)?.label ??
    "Component library";
  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <aside className="desktop-sidebar">
        <div className="sidebar-brand">
          <Brand />
        </div>
        <SidebarNav pathname={pathname} />
        {!administrator && (
          <div className="sidebar-footer">
            <span className="preview-dot" />
            Preview workspace
          </div>
        )}
      </aside>
      <div className="workspace">
        <header className="workspace-header">
          <div className="header-start">
            <DialogRoot open={drawer} onOpenChange={setDrawer}>
              <DialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="mobile-trigger"
                  aria-label="Open navigation"
                >
                  <Menu aria-hidden="true" />
                </Button>
              </DialogTrigger>
              <DialogContent placement="drawer">
                <DialogTitle className="sr-only">
                  Workspace navigation
                </DialogTitle>
                <DialogDescription className="sr-only">
                  Choose an area of the Attendify workspace.
                </DialogDescription>
                <div className="sidebar-brand">
                  <Brand onNavigate={() => setDrawer(false)} />
                </div>
                <SidebarNav
                  pathname={pathname}
                  onNavigate={() => setDrawer(false)}
                />
              </DialogContent>
            </DialogRoot>
            <nav aria-label="Breadcrumb" className="breadcrumb">
              <span>Workspace</span>
              <ChevronRight aria-hidden="true" />
              <span aria-current="page">{title}</span>
            </nav>
          </div>
          <div className="header-end">
            {!administrator && (
              <Badge className="header-preview">Preview</Badge>
            )}
            <span
              className="notification-placeholder"
              title="Notifications are unavailable in preview"
            >
              <Bell aria-hidden="true" />
            </span>
            <DropdownRoot>
              <DropdownTrigger asChild>
                <Button
                  variant="ghost"
                  className="account-trigger"
                  aria-label="Account menu"
                >
                  <span className="account-avatar">
                    <UserRound aria-hidden="true" />
                  </span>
                  <span className="account-label">Account</span>
                  <ChevronDown
                    aria-hidden="true"
                    className="account-label text-muted-foreground"
                  />
                </Button>
              </DropdownTrigger>
              <DropdownContent align="end">
                <DropdownLabel className="px-2.5 py-2 text-xs font-semibold text-muted-foreground">
                  {administrator?.name ?? "Component preview"}
                </DropdownLabel>
                {administrator ? (
                  <>
                    <DropdownItem asChild>
                      <Link href="/settings" prefetch={false}>
                        <Settings aria-hidden="true" className="size-4" />
                        Account settings
                      </Link>
                    </DropdownItem>
                    <DropdownItem
                      disabled={signingOut}
                      onSelect={() => void signOut()}
                    >
                      <LogOut aria-hidden="true" className="size-4" />
                      Sign out
                    </DropdownItem>
                  </>
                ) : (
                  <DropdownItem asChild>
                    <Link href="/login">
                      <LogIn aria-hidden="true" className="size-4" />
                      Administrator sign-in
                    </Link>
                  </DropdownItem>
                )}
              </DropdownContent>
            </DropdownRoot>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="main-content">
          {children}
        </main>
      </div>
    </div>
  );
}
