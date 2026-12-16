import { Task, bookingStages } from "@/components/design-v2/task";
import { Skeleton } from "@/components/design-v2/primitives";
import { appRoutes } from "@/lib/constants/routes";

export default function LoadingSchedule() {
  return <Task stage={1} stages={bookingStages} title="Your address and time" exit={appRoutes.dashboard} loading>
    <Skeleton label="Checking your saved address and current availability…" />
  </Task>;
}
