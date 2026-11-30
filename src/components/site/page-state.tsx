import type { LucideIcon } from "lucide-react";
import { IconCard } from "@/components/site/icon-card";

// A whole-page state (404, error, resource unavailable) in the shared card shell of IconCard (#190): the page's
// `main`, a centred rounded-3xl card, the title as the page's h1, one line and the action buttons
// (full width on a phone; give them `h-11 rounded-xl`).
export function PageState({
  icon,
  title,
  children,
  actions,
}: {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
  actions: React.ReactNode;
}) {
  return (
    <main id="main" tabIndex={-1} className="scroll-mt-20 outline-none page-container py-8 md:py-12">
      <IconCard
        icon={icon}
        className="mx-auto max-w-xl"
        actions={<div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">{actions}</div>}
      >
        <h1 className="mt-5 text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        <p className="mt-2 max-w-md">{children}</p>
      </IconCard>
    </main>
  );
}
