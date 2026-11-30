import { cn } from "@/lib/utils";

// "New here?" / "Already have an account?" with its link at the other end, in a bordered row.
export function AuthSwitchRow({ question, children, className }: { question: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 rounded-2xl border px-4 text-sm", className)}>
      <p>{question}</p>
      {children}
    </div>
  );
}
