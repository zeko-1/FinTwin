import { WorkspaceSkeleton } from "../workspace-skeleton";

export default function Loading() {
  return (
    <main className="site-width ft-workspace ft-workspace-pending">
      <div className="ft-stage">
        <div className="ft-skeleton-heading" aria-hidden="true">
          <span />
          <span />
        </div>
        <WorkspaceSkeleton surface="decisions" />
      </div>
    </main>
  );
}
