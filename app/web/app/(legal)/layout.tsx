import Link from "next/link";
import { Brand } from "@/components/shell/Brand";


export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-[720px] px-4 py-10 sm:py-14">
      <div className="mb-10 flex items-center justify-between">
        <Link href="/login" aria-label="Warmgraph home"><Brand /></Link>
        <nav className="flex gap-4 text-[12.5px] text-fg-2">
          <Link href="/privacy" className="hover:text-fg">Privacy</Link>
          <Link href="/terms" className="hover:text-fg">Terms</Link>
        </nav>
      </div>
      <article className="legal card p-7 sm:p-9 text-[14px] leading-[1.7] text-fg-2">{children}</article>
    </main>
  );
}
