import Link from "next/link";
import { CalendarCheck2 } from "lucide-react";

export function Brand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link
      href="/dashboard"
      prefetch={false}
      className="brand"
      onClick={onNavigate}
    >
      <span className="brand-mark">
        <CalendarCheck2 aria-hidden="true" />
      </span>
      <span>
        <strong>Attendify</strong>
        <small>Administration</small>
      </span>
    </Link>
  );
}
