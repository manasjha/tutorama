import { Suspense } from "react";

import { NavigationLink } from "@/components/layout/NavigationProgress";
import { PageShell } from "@/components/layout/PageShell";
import { ContentSkeleton } from "@/components/ui/ContentSkeleton";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { getAuthenticatedParentSession } from "@/features/auth/route-gates";
import { categories, channels } from "@/features/support/options";

const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const pageSize = 50;

export default async function SupportRequestsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { supabase, profile } = await getAuthenticatedParentSession();
  if (profile?.role !== "admin") return <ErrorState title="Admin access required" />;

  return (
    <PageShell title="Support requests">
      <Suspense fallback={<ContentSkeleton label="Loading support requests…" />}>
        <SupportRequestList supabase={supabase} searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function SupportRequestList({ supabase, searchParams }: {
  supabase: Awaited<ReturnType<typeof getAuthenticatedParentSession>>["supabase"];
  searchParams: Promise<{ page?: string }>;
}) {
  const { page } = await searchParams;
  const parsed = Number(page);
  const current = Number.isSafeInteger(parsed) && parsed > 0 && parsed < 100000 ? parsed : 1;
  const offset = (current - 1) * pageSize;
  const { data: requests, error } = await supabase.from("support_requests").select("*")
    .order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + pageSize);
  if (error) return <ErrorState title="We could not load support requests" message="Refresh the page to retry." />;

  const visible = requests.slice(0, pageSize);
  const accountIds = [...new Set(visible.map((request) => request.account_id))];
  const studentIds = [...new Set(visible.flatMap((request) => request.student_id ? [request.student_id] : []))];
  const [accounts, students] = await Promise.all([
    accountIds.length ? supabase.from("profiles").select("id,display_name,email").in("id", accountIds) : null,
    studentIds.length ? supabase.from("student_profiles").select("id,student_name").in("id", studentIds) : null,
  ]);
  if (accounts?.error || students?.error) return <ErrorState title="We could not load support request details" message="Refresh the page to retry." />;
  const accountById = new Map(accounts?.data?.map((account) => [account.id, account.display_name || account.email]));
  const studentById = new Map(students?.data?.map((student) => [student.id, student.student_name]));

  return (
    <>
      {!visible.length && <Card><p className="text-sm text-text-muted">No requests on this page.</p></Card>}
      <ul className="grid gap-3">
        {visible.map((request) => (
          <li key={request.id}>
            <Card className="grid gap-3 break-words">
              <div>
                <h2 className="font-heading font-semibold">{categories[request.category as keyof typeof categories]}</h2>
                <p className="text-sm text-text-muted"><time dateTime={request.created_at}>{dateTime.format(new Date(request.created_at))} IST</time> · {request.status}</p>
              </div>
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div><dt className="font-semibold">Request ID</dt><dd>{request.id}</dd></div>
                <div><dt className="font-semibold">Account</dt><dd>{accountById.get(request.account_id) || request.account_id}</dd></div>
                {request.student_id && <div><dt className="font-semibold">Student</dt><dd>{studentById.get(request.student_id) ?? "Unavailable"}</dd></div>}
                <div><dt className="font-semibold">Preferred response</dt><dd>{channels[request.preferred_response_channel as keyof typeof channels]} · {request.contact_email || request.contact_phone}</dd></div>
              </dl>
              <p className="whitespace-pre-wrap text-sm">{request.message}</p>
            </Card>
          </li>
        ))}
      </ul>
      <nav className="flex gap-4 text-sm font-semibold text-trust-blue" aria-label="Support request pages">
        {current > 1 && <NavigationLink href={`?page=${current - 1}`}>Previous page</NavigationLink>}
        {requests.length > pageSize && <NavigationLink href={`?page=${current + 1}`}>Next page</NavigationLink>}
      </nav>
    </>
  );
}
