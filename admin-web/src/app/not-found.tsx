import Link from "next/link";
import { EmptyState } from "@/components/common/page";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="standalone-page">
      <h1>Page not found</h1>
      <EmptyState
        title="This page is unavailable"
        description="The address may have changed."
        action={
          <Button asChild>
            <Link href="/dashboard">Return to dashboard</Link>
          </Button>
        }
      />
    </main>
  );
}
