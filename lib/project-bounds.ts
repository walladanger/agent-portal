/**
 * Project boundary helpers for the Android portal.
 * Pure functions — no network, no filesystem access.
 */

/** Returns true if `candidate` is equal to or nested under any configured root. */
export function isUnderRoots(candidate: string, roots: string[]): boolean {
  if (!candidate || roots.length === 0) return false;
  const normalized = candidate.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  return roots.some((root) => {
    const r = root.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    return normalized === r || normalized.startsWith(r + '/');
  });
}

/** Warning message when an agent workspace is outside the assigned project. */
export function outOfProjectWarning(agentPath: string, projectPath: string): string | null {
  if (!agentPath || !projectPath) return null;
  const a = agentPath.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  const p = projectPath.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  if (a === p || a.startsWith(p + '/')) return null;
  return `Agent workspace (${agentPath}) is outside the assigned project (${projectPath}).`;
}
