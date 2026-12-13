import { redirect } from "next/navigation";
import { Rail } from "@/components/shell/Rail";
import { getCurrentWorkspace, getMe } from "@/lib/api";
import { getBackendToken } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!(await getBackendToken())) redirect("/login");
  const me = await getMe();
  if (!me) redirect("/login?expired=1");
  const current = await getCurrentWorkspace();
  if (!current || !current.onboarded_at) redirect("/onboarding");
  return (
    <div className="lg:flex">
      <Rail me={me} current={current} />
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-[1240px] px-4 py-6 sm:px-6 lg:px-10 lg:py-8">{children}</div>
      </main>
    </div>
  );
}
