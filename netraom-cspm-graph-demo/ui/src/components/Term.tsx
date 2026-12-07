import { useExplainMode } from "@/lib/explainMode";

export function Term({ children, term }: { children: React.ReactNode; term: string }) {
  const { on, glossary } = useExplainMode();
  const def = glossary[term];
  if (!on || !def) return <>{children}</>;
  return (
    <abbr title={def} className="cursor-help underline decoration-dotted decoration-[var(--muted)]">
      {children}
    </abbr>
  );
}