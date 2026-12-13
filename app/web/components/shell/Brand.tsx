export function Brand({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <span className="brand-glyph" aria-hidden />
      <span className="text-[16px] font-[750] tracking-[-0.01em] text-fg">Warmgraph</span>
    </span>
  );
}
