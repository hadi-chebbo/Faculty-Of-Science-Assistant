"use client";

import { TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { PageState } from "@/components/site/page-state";
import { Button } from "@/components/ui/button";
import { reportError } from "@/lib/monitoring/report";

// Shown for any unexpected failure. Deliberately shows no error details.
export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    reportError(error);
  }, [error]);

  return (
    <PageState
      icon={TriangleAlert}
      title="Something went wrong"
      actions={
        <Button className="h-11 rounded-xl px-5" onClick={() => retry()}>
          Try again
        </Button>
      }
    >
      Something went wrong on our side. Please try again.
    </PageState>
  );
}
