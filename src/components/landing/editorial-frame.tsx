import type { ReactNode } from "react";
import { DesignFrame } from "@/components/design-v2/frame";
import "./editorial.css";

export function EditorialFrame({ children }: { children: ReactNode }) {
  return <DesignFrame id="top" className="editorial">{children}</DesignFrame>;
}
