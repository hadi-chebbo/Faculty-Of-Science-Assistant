export const DISCLAIMER = "Independent student project. Not an official Lebanese University website.";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t bg-card">
      <div className="page-container py-6 text-sm text-muted-foreground md:py-8">{DISCLAIMER}</div>
    </footer>
  );
}
