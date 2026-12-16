import { Task, bookingStages } from "@/components/design-v2/task";
import { Skeleton } from "@/components/design-v2/primitives";
import { appRoutes } from "@/lib/constants/routes";

export default function LoadingBooking() {
  return <Task stage={0} stages={bookingStages} title="Your class booking" exit={appRoutes.dashboard} loading>
    <Skeleton label="Loading your booking…" />
  </Task>;
}
