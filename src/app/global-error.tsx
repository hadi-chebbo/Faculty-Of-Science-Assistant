"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/monitoring/report";

// This page has no stylesheet (the layout failed), so it carries the neutrals of globals.css itself.
const CSS = `
  body { margin: 0; font-family: system-ui, sans-serif; background: #f5f5f5; color: #575757; }
  .card { box-sizing: border-box; max-width: 36rem; margin: 3rem auto; padding: 3rem 1.5rem; text-align: center;
    background: #fff; border: 1px solid #e4e4e7; border-radius: 1.5rem; }
  h1 { margin: 0 0 .5rem; font-size: 1.5rem; color: #41454f; }
  p { margin: 0 0 1.5rem; }
  button { min-height: 2.75rem; padding: 0 1.25rem; font: inherit; font-weight: 600; border: 0; border-radius: .75rem;
    background: #3e4eb8; color: #fff; cursor: pointer; }
  @media (prefers-color-scheme: dark) {
    body { background: #14161c; color: #c9ccd3; }
    .card { background: #1c1f27; border-color: #2d3140; }
    h1 { color: #eeeff2; }
    button { background: #5473ff; color: #0e1220; }
  }
`;

// Replaces the root layout when it fails, so it brings its own <html> and <body>.
// Deliberately shows no error details.
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    reportError(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <style>{CSS}</style>
        <main className="card">
          <h1>Something went wrong</h1>
          <p>Something went wrong on our side. Please try again.</p>
          <button type="button" onClick={() => retry()}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
