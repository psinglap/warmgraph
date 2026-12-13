"use client";

import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card">
      <EmptyState
        title="This page didn't load"
        action={
          <Button variant="secondary" icon={<RotateCw className="size-3.5" />} onClick={reset}>
            Try again
          </Button>
        }
      >
        {error.message && !error.message.includes("Server Components") ? error.message : "Warmgraph couldn't reach its server. Check that the API is running, then try again."}
      </EmptyState>
    </div>
  );
}
