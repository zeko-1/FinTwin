import { WorkspaceSkeleton } from "../_components/workspace-skeleton";

export default function Loading() {
  return (
    <main className="site-width ft-workspace ft-workspace-pending">
      <div className="ft-stage">
        <div className="ft-skeleton-heading" aria-hidden="true">
          <span />
          <span />
        </div>
        <WorkspaceSkeleton surface="dashboard" />
      </div>
    </main>
  );
}
