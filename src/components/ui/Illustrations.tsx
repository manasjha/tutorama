import Image from "next/image";

import mathematics from "../../../public/illustrations/e01-mathematics.webp";
import science from "../../../public/illustrations/e02-science.webp";
import socialStudies from "../../../public/illustrations/e03-social-studies.webp";
import notebook from "../../../public/illustrations/e04-empty-state.webp";

const subjectImages = new Map([
  ["Maths", mathematics],
  ["Mathematics", mathematics],
  ["Science", science],
  ["Biology", science],
  ["Chemistry", science],
  ["Physics", science],
  ["SST", socialStudies],
  ["Social Science", socialStudies],
  ["Social Studies", socialStudies],
  ["Geography", socialStudies],
  ["History & Civics", socialStudies],
]);

export function SubjectIllustration({ subject, compact = false }: { subject: string; compact?: boolean }) {
  const source = subjectImages.get(subject);
  if (!source) return null;

  return <Image src={source} alt=""
    sizes={compact ? "52px" : "(min-width: 43rem) 256px, 88px"}
    className={compact ? "h-auto w-[52px] shrink-0 rounded-lg" : "ed-subject-art"}
  />;
}

export function EmptyNotebook() {
  return <Image src={notebook} alt="" sizes="136px" className="mx-auto h-auto w-[136px] rounded-xl" />;
}
