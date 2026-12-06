export type LabTemplate = {
  id: string;
  title: string;
  description: string;
  level?: string;
  category?: string;
  query: string;
};

const LEVEL_ORDER = ["beginner", "medium", "advanced"] as const;
const LEVEL_LABEL: Record<string, string> = {
  beginner: "Beginner",
  medium: "Medium",
  advanced: "Advanced",
};

export function LabTemplatePicker({
  templates,
  onPick,
}: {
  templates: LabTemplate[];
  onPick: (t: LabTemplate) => void;
}) {
  const byLevel = LEVEL_ORDER.map((level) => ({
    level,
    label: LEVEL_LABEL[level],
    items: templates.filter((t) => (t.level ?? "beginner") === level),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="space-y-4">
      {byLevel.map((group) => (
        <div key={group.level}>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
            {group.label}
          </h3>
          <div className="flex flex-wrap gap-2">
            {group.items.map((t) => (
              <button
                key={t.id}
                type="button"
                title={t.description}
                className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-left text-xs hover:bg-white/5"
                onClick={() => onPick(t)}
              >
                <span className="font-medium">{t.title}</span>
                {t.category && (
                  <span className="ml-2 text-[10px] uppercase text-[var(--muted)]">{t.category}</span>
                )}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
