import { readFileSync } from "node:fs";
import { join } from "node:path";

import "katex/dist/katex.min.css";
import "@/features/academic-publishing/reviewer.css";
import Reviewer from "@/features/academic-publishing/reviewer";
import chapter from "@/features/academic-publishing/sample/chapter-01.json";

export default function AcademicPublishingPage() {
  const markdown = readFileSync(join(process.cwd(), "src/features/academic-publishing/sample/chapter-01.md"), "utf8");
  return <Reviewer initialFiles={{
    md: { name: "Chapter 1 sample · Markdown", source: markdown },
    json: { name: "Chapter 1 sample · JSON", source: JSON.stringify(chapter), data: chapter },
  }}/>;
}
