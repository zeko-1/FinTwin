import { WorkspaceFilm } from "./workspace-film";

export function WorkspaceBackdrop() {
  return (
    <div className="ft-backdrop" aria-hidden="true">
      <WorkspaceFilm />
    </div>
  );
}
