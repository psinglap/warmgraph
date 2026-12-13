import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

export default function NotFound() {
  return (
    <Card>
      <EmptyState title="We couldn't find that account" action={<ButtonLink href="/accounts">Back to accounts</ButtonLink>}>
        It may have been removed, or it belongs to another workspace.
      </EmptyState>
    </Card>
  );
}
