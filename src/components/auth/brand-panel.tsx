import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { BrandMark, Wordmark } from "@/components/brand/brand-mark";
import { TYPE_ICONS } from "@/lib/design-language";

const PANEL_POINTS: { text: string; icon: LucideIcon }[] = [
  { text: "Course material by chapter", icon: TYPE_ICONS.lecture },
  { text: "Previous exams", icon: TYPE_ICONS.exam },
  { text: "A reader for every file", icon: TYPE_ICONS.notes },
];

// The content of the AuthShell panel, shared by every account screen so they look like one family.
export function BrandPanel() {
  return (
    <>
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-3 rounded-md text-xl outline-none focus-visible:ring-[3px] focus-visible:ring-brand-panel-foreground/50"
      >
        <BrandMark plate className="size-9" />
        <Wordmark reversed />
      </Link>
      <p className="mt-6 text-balance text-2xl font-bold leading-tight">
        Every course, chapter and past exam in one place.
      </p>
      <div aria-hidden className="mt-4 h-1 w-10 rounded-full bg-highlight" />
      <ul className="mt-8 space-y-4 text-[0.9375rem]">
        {PANEL_POINTS.map(({ text, icon: Icon }) => (
          <li key={text} className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-panel-foreground/12">
              <Icon className="size-4" aria-hidden />
            </span>
            {text}
          </li>
        ))}
      </ul>
    </>
  );
}
