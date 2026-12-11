import { ContentSkeleton } from "@/components/ui/ContentSkeleton";
import { PageShell } from "@/components/layout/PageShell";

export default function LoadingBooking() {
  return <PageShell title="What would you like to learn?"><ContentSkeleton label="Loading booking requirements…" /></PageShell>;
}
