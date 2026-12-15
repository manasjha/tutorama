import Link from "next/link";
import { EditorialFrame } from "@/components/landing/editorial-frame";
import { EditorialHeader } from "@/components/landing/editorial-header";

export default function NotFound() {
  return <EditorialFrame>
    <EditorialHeader />
    <main id="main" tabIndex={-1} className="ed-auth">
      <div className="ed-wrap ed-auth-grid">
        <div className="ed-auth-intro">
          <p className="ed-index">PAGE NOT FOUND</p>
          <h1>This page is unavailable.</h1>
          <p>If you followed a class or booking link, open your Tutorama account to find the latest details.</p>
        </div>
        <div className="ed-auth-stack">
          <Link className="ed-button" href="/dashboard">Open my account</Link>
          <Link className="ed-text-link" href="/">Tutorama home</Link>
        </div>
      </div>
    </main>
  </EditorialFrame>;
}
