import { Card } from "./Card";

export function ContentSkeleton({ label }: { label: string }) {
  return (
    <Card className="grid gap-4" role="status">
      <span className="sr-only">{label}</span>
      <div aria-hidden className="grid gap-4 motion-safe:animate-pulse">
        <div className="h-6 w-2/3 rounded-lg bg-border-soft" />
        <div className="h-4 w-2/5 rounded-lg bg-border-soft" />
        <div className="h-11 w-32 rounded-xl bg-border-soft" />
      </div>
    </Card>
  );
}
