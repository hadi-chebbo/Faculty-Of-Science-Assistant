import { FileX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageState } from "@/components/site/page-state";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Resource unavailable", robots: { index: false, follow: false } };

// Where opening a resource lands when it cannot be opened. Static on purpose: it shows nothing
// from the request, so the redirect cannot be used to put text on our site.
export default function ResourceUnavailablePage() {
  return (
    <PageState
      icon={FileX}
      title="Resource unavailable"
      actions={
        <>
          <Button asChild className="h-11 rounded-xl px-5">
            <Link href="/">Back to home</Link>
          </Button>
          <Button asChild variant="outline" className="h-11 rounded-xl px-5">
            <Link href="/exams">Browse exams</Link>
          </Button>
        </>
      }
    >
      This resource could not be opened. It may have been removed, or it is not available yet.
    </PageState>
  );
}
