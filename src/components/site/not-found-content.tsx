import { FileQuestion } from "lucide-react";
import Link from "next/link";
import { PageState } from "@/components/site/page-state";
import { Button } from "@/components/ui/button";

export function NotFoundContent() {
  return (
    <PageState
      icon={FileQuestion}
      title="Page not found"
      actions={
        <>
          <Button asChild className="h-11 rounded-xl px-5">
            <Link href="/">Back to home</Link>
          </Button>
          <Button asChild variant="outline" className="h-11 rounded-xl px-5">
            <Link href="/#years">Browse courses</Link>
          </Button>
          <Button asChild variant="outline" className="h-11 rounded-xl px-5">
            <Link href="/search">Search</Link>
          </Button>
        </>
      }
    >
      The page you are looking for does not exist or has moved.
    </PageState>
  );
}
