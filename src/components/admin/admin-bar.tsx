import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { SignOutButton } from "@/app/(site)/admin/sign-out-button";
import { cn } from "@/lib/utils";

const SECTIONS = [
  { key: "resources", label: "Resources", href: "/admin" },
  { key: "courses", label: "Courses", href: "/admin/courses" },
  { key: "lecturers", label: "Lecturers", href: "/admin/lecturers" },
  { key: "chapters", label: "Chapters", href: "/admin/chapters" },
  { key: "storage", label: "Storage", href: "/admin/storage" },
  { key: "users", label: "Users", href: "/admin/users" },
] as const;

// Plain row at the very top of every admin page: the admin sections on the left (the current one highlighted), sign out on the right.
// Rendered by the page content only after `requireAdminPage` has passed; it never reads the session itself.
export function AdminBar({ current }: { current: "resources" | "courses" | "lecturers" | "chapters" | "storage" | "users" }) {
  // Server-only variables: the links to the Sentry issues page and the PostHog dashboard, each hidden when not set.
  const errorsUrl = process.env.SENTRY_ISSUES_URL;
  const analyticsUrl = process.env.POSTHOG_DASHBOARD_URL;
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <nav aria-label="Admin sections" className="flex flex-wrap items-center gap-1">
        {SECTIONS.map(({ key, label, href }) => {
          const active = key === current;
          return (
            <Link
              key={key}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:min-h-9",
                active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-heading",
              )}
            >
              {label}
            </Link>
          );
        })}
        {errorsUrl ? <OutsideLink href={errorsUrl}>Errors</OutsideLink> : null}
        {analyticsUrl ? <OutsideLink href={analyticsUrl}>Analytics</OutsideLink> : null}
      </nav>
      <SignOutButton />
    </div>
  );
}

// A link to another site (opens in a new tab), styled like the admin sections.
function OutsideLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center gap-1 rounded-md px-3 text-sm font-medium text-muted-foreground outline-none hover:bg-muted/60 hover:text-heading focus-visible:ring-[3px] focus-visible:ring-ring/50 md:min-h-9"
    >
      {children}
      <ExternalLink aria-hidden="true" className="size-3.5" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}
