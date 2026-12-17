import { Task, bookingStages } from "@/components/design-v2/task";
import { Skeleton } from "@/components/design-v2/primitives";
import { appRoutes } from "@/lib/constants/routes";

export default function LoadingReview() {
  return <Task stage={4} stages={bookingStages} title="Review your class" exit={appRoutes.dashboard} loading>
    <Skeleton label="Checking your reservation and quote…" />
  </Task>;
}
