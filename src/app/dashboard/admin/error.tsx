"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ErrorState } from "@/components/ui/ErrorState";

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;

  return (
    <div className="dash-stack">
      <ErrorState
        title="This page could not load"
        description={
          digest
            ? `Please try again. If it keeps failing, share reference ${digest} with support.`
            : "Please try again. If it keeps failing, contact support."
        }
        onRetry={retry}
      />
      <div className="text-center">
        <Link href="/dashboard/admin" className="text-xs font-semibold text-primary">
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
