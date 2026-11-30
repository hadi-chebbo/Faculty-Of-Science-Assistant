import Link from "next/link";

export const DISCLAIMER = "Independent student project. Not an official Lebanese University website.";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t bg-card">
      <div className="page-container flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-6 text-sm text-muted-foreground md:py-8">
        <span>{DISCLAIMER}</span>
        <Link
          href="/privacy"
          className="inline-flex min-h-11 min-w-11 items-center rounded-md font-medium text-link hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          Privacy
        </Link>
      </div>
    </footer>
  );
}
