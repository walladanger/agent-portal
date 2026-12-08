import { describe, expect, it } from 'vitest';
import {
  normalizePinnedPaths,
  parsePinnedProjects,
  serializePinnedProjects,
  PINNED_PROJECTS_MAX,
} from '@/providers/projects-storage';

describe('pinned projects', () => {
  it('normalizes, dedupes and caps', () => {
    const input = [' /a ', '/a', '', '/b', '/c', ...Array(30).fill('/x')];
    const result = normalizePinnedPaths(input);
    expect(result[0]).toBe('/a');
    expect(result).toContain('/b');
    expect(result.length).toBeLessThanOrEqual(PINNED_PROJECTS_MAX);
  });

  it('round-trips through parse/serialize', () => {
    const paths = ['C:\\src\\agent-portal', '/home/user/project'];
    const raw = serializePinnedProjects(paths);
    expect(parsePinnedProjects(raw)).toEqual(paths);
    expect(parsePinnedProjects('not-json')).toEqual([]);
    expect(parsePinnedProjects(null)).toEqual([]);
  });
});

import {
  normalizeRepoRoots,
  parseRepoRoots,
  serializeRepoRoots,
  REPO_ROOTS_MAX,
} from '@/providers/projects-storage';

describe('repository roots', () => {
  it('normalizes, dedupes case-insensitively and caps', () => {
    const input = [' C:\\\\src ', 'c:\\\\src\\\\', '/home/user', '', ...Array(20).fill('D:\\\\other')];
    const result = normalizeRepoRoots(input);
    expect(result.length).toBeLessThanOrEqual(REPO_ROOTS_MAX);
    expect(result.some((r) => r.toLowerCase().includes('src'))).toBe(true);
  });

  it('round-trips', () => {
    const roots = ['C:\\\\GitHub', 'D:\\\\projects'];
    expect(parseRepoRoots(serializeRepoRoots(roots))).toEqual(roots);
    expect(parseRepoRoots('bad')).toEqual([]);
  });
});

import { isUnderRoots, outOfProjectWarning } from '@/lib/project-bounds';

describe('project bounds', () => {
  it('detects paths under configured roots', () => {
    const roots = ['C:\\\\src', '/home/user/projects'];
    expect(isUnderRoots('C:\\\\src\\\\agent-portal', roots)).toBe(true);
    expect(isUnderRoots('/home/user/projects/app', roots)).toBe(true);
    expect(isUnderRoots('D:\\\\other', roots)).toBe(false);
    expect(isUnderRoots('C:\\\\src', [])).toBe(false);
  });

  it('warns when agent is outside the assigned project', () => {
    expect(outOfProjectWarning('C:\\\\src\\\\other', 'C:\\\\src\\\\agent-portal')).toContain('outside');
    expect(outOfProjectWarning('C:\\\\src\\\\agent-portal\\\\src', 'C:\\\\src\\\\agent-portal')).toBeNull();
    expect(outOfProjectWarning('', 'C:\\\\src')).toBeNull();
  });
});
