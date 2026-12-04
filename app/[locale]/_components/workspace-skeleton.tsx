const slots = {
  dashboard: ["balance", "chart", "movements", "risk"],
  data: ["sample", "excel", "manual", "balances", "table"],
  lab: ["assistant", "receipt", "manual"],
  decisions: ["list", "summary", "report"],
} as const;

type Surface = keyof typeof slots;

export function WorkspaceSkeleton({
  surface,
  label,
}: {
  surface: Surface;
  label?: string;
}) {
  return (
    <div className={`ft-skeleton ft-skeleton--${surface}`} role="status">
      <span className="sr-only">
        {label ?? (
          <>
            <span className="ft-loading-ar" lang="ar">
              جارٍ التحميل
            </span>
            <span className="ft-loading-en" lang="en">
              Loading
            </span>
          </>
        )}
      </span>
      <div className="ft-skeleton-grid" aria-hidden="true">
        {slots[surface].map((slot) => (
          <div className="ft-skeleton-block" data-slot={slot} key={slot}>
            <span />
            <span />
            <span />
          </div>
        ))}
      </div>
    </div>
  );
}
