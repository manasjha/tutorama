import { Card } from "@/components/ui/Card";
import { NavigationLink } from "@/components/layout/NavigationProgress";
import { objectives } from "@/features/booking/model";
import { challenge } from "@/features/learning/options";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { formatClassTime } from "@/lib/utils/class-time";
import type { Snapshot } from "./model";

const link = "parent-link w-fit";

export function ClassPlan({ snapshot }: { snapshot: Snapshot }) {
  const concepts = [...new Set(snapshot.topics.flatMap(topic => topic.keyConcepts ?? []))];
  return <details className="parent-details text-sm">
    <summary className="min-h-11 cursor-pointer content-center font-semibold">How your class will work</summary>
    <ul className="grid gap-1">
      <li>10 min · Concept review</li><li>15 min · Revision problems</li>
      <li>15 min · Challenge problems</li><li>10 min · Review and next steps</li>
    </ul>
    {!!concepts.length && <p className="mt-2">Starting concepts include {concepts.join(", ")}.</p>}
    <p className="mt-2">Your tutor may adjust the class based on the student’s understanding.</p>
  </details>;
}

export function BookingAppointment({ snapshot, editable }: { snapshot: Snapshot; editable: boolean }) {
  const { addressSnapshot: address, tutor } = snapshot;
  return <section className="parent-entry grid gap-2">
      <p className="parent-meta parent-section-label">{snapshot.subject} home class · 50 minutes</p>
      <h2 className="parent-entry-title">{formatClassTime(snapshot.start, snapshot.end)}</h2>
      <p>{snapshot.studentName} · Class {snapshot.grade} · Tutor: {tutor.name}</p>
      <p className="break-words">{[address.label, address.line1, address.line2, address.landmark,
        address.city, address.state, address.pincode].filter(Boolean).join(", ")}</p>
      {editable && <NavigationLink className={link} href="/classes/schedule/address">Edit address or time</NavigationLink>}
  </section>;
}

export function BookingDetails({ snapshot, editable }: { snapshot: Snapshot; editable: boolean }) {
  const { tutor } = snapshot;
  return <>
    <Card className="grid gap-2">
      <h2 className="font-heading text-xl font-semibold">Learning requirements</h2>
      <p>{snapshot.studentName} · Class {snapshot.grade} · {snapshot.board} · {snapshot.subject}</p>
      <ul className="list-disc pl-5">{snapshot.topics.map(topic =>
        <li key={topic.topic_id}>{topic.topic_name} · {topic.applied_minutes} min estimated</li>)}</ul>
      <p>{objectives[snapshot.objective as keyof typeof objectives]} · {challenge[snapshot.challenge as keyof typeof challenge]}</p>
      <p>Learning estimate {snapshot.minutes} minutes across {snapshot.classes} {snapshot.classes === 1 ? "class" : "classes"}. This booking is for one 50-minute class.</p>
      {editable && <NavigationLink href="/classes/schedule?edit=1" className={link}>Edit learning requirements</NavigationLink>}
    </Card>
    <Card className="grid gap-2">
      <h2 className="font-heading text-xl font-semibold">Your recommended tutor</h2>
      <div className="flex items-center gap-3"><UserAvatar avatarUrl={snapshot.avatar} displayName={tutor.name} />
        <div><strong>{tutor.name}</strong><p>{[tutor.qualification, tutor.institution].filter(Boolean).join(" · ")}</p></div>
      </div>
      <p>Available at your selected time and eligible for your curriculum and subject.</p>
      {tutor.challengeFit && <p>Supports your selected challenge level.</p>}
      {tutor.continuity && <p>Has taught this student in this subject before.</p>}
      {(tutor.bio || tutor.teachingApproach) && <details><summary className="min-h-11 cursor-pointer content-center">Tutor profile</summary>
        <p>{tutor.bio}</p><p>{tutor.teachingApproach}</p></details>}
    </Card>
    <Card className="grid gap-2">
      <h2 className="font-heading text-xl font-semibold">Prepare for your class</h2>
      <ClassPlan snapshot={snapshot} />
      <p className="text-sm">Have your textbook and questions ready. You can bring practice problems or reading you want to discuss.</p>
      <p>{snapshot.materials.length} learning {snapshot.materials.length === 1 ? "material" : "materials"}</p>
      {snapshot.materials.map(file => <a className={`${link} break-all`} key={file.id}
        href={`/api/booking-materials/${snapshot.draftId}/${file.id}`}>{file.filename}</a>)}
      {editable && <NavigationLink className={link} href="/classes/schedule?edit=1">Manage learning materials</NavigationLink>}
    </Card>
  </>;
}
