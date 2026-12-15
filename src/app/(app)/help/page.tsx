import Link from "next/link";

import { PageShell } from "@/components/layout/PageShell";
import { getAuthenticatedParentSession } from "@/features/auth/route-gates";
import { getClassPricing } from "@/features/learning/service";
import { LearningView } from "@/features/learning/Tracking";
import { HelpFaq } from "@/features/support/HelpFaq";
import { SupportForm } from "@/features/support/SupportForm";
import { normalisePhone, validPhone } from "@/features/support/options";
import { launchAreaLabel } from "@/lib/constants/serviceArea";

export default async function HelpPage() {
  const { supabase, profile, user } = await getAuthenticatedParentSession();
  const pricing = await getClassPricing(supabase);
  const phone = normalisePhone(profile?.phone ?? "");
  const businessPhone = normalisePhone(process.env.TUTORAMA_SUPPORT_PHONE ?? "");
  const businessWhatsApp = normalisePhone(process.env.TUTORAMA_SUPPORT_WHATSAPP ?? "");
  const questions = [
    ["What is Tutorama?", "Tutorama is a managed home tutoring service that helps families find learning support and coordinates tutoring with them."],
    ["Which classes and subjects are supported?", "Tutorama is intended for Classes 6–10 in Maths, Science and SST. Debate & Communication Skills can be saved as an interest. Classes in that subject are coming soon."],
    ["How does tutor matching work?", "Tutorama uses the student’s learning requirements, subject and timing to suggest a tutor when booking is available."],
    ["What is the first-class offer?", pricing
      ? `An eligible student’s first ${pricing.duration}-minute home class costs ${pricing.first}. The regular price is ${pricing.regular}. The price that applies to your class is shown when you review the booking.`
      : "Current pricing is temporarily unavailable. Please try again later or contact Tutorama."],
    ["Where are home classes available?", `Tutorama is starting in ${launchAreaLabel}. Contact us to ask about availability for your area.`],
    ["How can I contact Tutorama?", "Use the contact form to send a message and choose a response channel."],
  ];

  return (
    <PageShell title="Help" description="Get help with a class, tutor or booking.">
      <LearningView event="help_viewed" />
      <SupportForm email={user.email_confirmed_at ? user.email : undefined} savedPhone={validPhone(phone) ? phone : undefined} />
      {(validPhone(businessPhone) || validPhone(businessWhatsApp)) && (
        <div className="flex flex-wrap gap-3 text-sm font-semibold text-trust-blue">
          {validPhone(businessPhone) && <Link href={`tel:${businessPhone}`}>Call Tutorama</Link>}
          {validPhone(businessWhatsApp) && <Link href={`https://wa.me/${businessWhatsApp.replace(/^[+]/, "")}`}>WhatsApp Tutorama</Link>}
        </div>
      )}
      <section className="grid gap-2">
        <h2 className="mb-1 font-heading text-xl font-semibold">Frequently asked questions</h2>
        {questions.map(([question, answer], index) => <HelpFaq key={question} question={question} answer={answer} index={index} />)}
      </section>
    </PageShell>
  );
}
