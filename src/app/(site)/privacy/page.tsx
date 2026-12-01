import type { ReactNode } from "react";
import { Crumbs } from "@/components/site/crumbs";
import { PageTitle } from "@/components/site/page-title";
import { pageMetadata } from "@/lib/page-title";

export const metadata = pageMetadata("Privacy");

// What analytics collects, in plain words (spec #224). Keep it in step with what is really sent.
export default function PrivacyPage() {
  return (
    <main id="main" tabIndex={-1} className="scroll-mt-20 outline-none page-container py-6 md:py-8">
      <Crumbs items={[{ label: "Home", href: "/" }, { label: "Privacy" }]} />
      <PageTitle description="What UniMate's analytics collects, what it never collects, and where it goes.">Privacy</PageTitle>
      <div className="max-w-2xl space-y-8">
        <Section title="What is collected">
          <p>To see which pages and files are useful and what is missing, analytics counts:</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>The pages you view, and the site that brought you here.</li>
            <li>The files you open or download.</li>
            <li>
              Searches that found nothing, with the words typed (at most 100 characters), so missing material can be added. For other
              searches, only how the search was used, such as the number of results, never the words.
            </li>
            <li>
              Actions such as saving a file or marking it as done, filtering exams, adding a to-do card or signing up. Never what you
              write on a card.
            </li>
            <li>Your type of device and your browser.</li>
          </ul>
        </Section>
        <Section title="If you are not signed in">
          <p>Browsing and downloading never need an account. Analytics counts visitors without cookies or stored ids.</p>
        </Section>
        <Section title="If you are signed in">
          <p>
            Analytics knows you only by an account id, never your email or your name. The cookies that keep you signed in are not used
            for analytics.
            When you sign in or confirm your email, what was counted earlier that day from the same browser and network may be linked to that id.
          </p>
        </Section>
        <Section title="What is never recorded">
          <ul className="list-disc space-y-2 pl-5">
            <li>Nothing is recorded on the admin pages.</li>
            <li>There is no session recording: your screen and your typing are never replayed.</li>
          </ul>
        </Section>
        <Section title="Who processes it">
          <p>The data is processed by PostHog, on servers in the EU.</p>
        </Section>
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-2 space-y-3">{children}</div>
    </section>
  );
}
