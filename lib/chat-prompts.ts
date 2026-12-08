// Preloaded prompt library: built-in seeds, user overrides, and normalization.
// Prompts are user-editable content (English source); UI chrome around them is i18n.

export type PromptItem = {
  id: string;
  name: string;
  body: string;
};

export const MAX_PROMPTS = 50;
const MAX_NAME_CHARS = 120;
const MAX_BODY_CHARS = 4000;

/** Ten starter prompts; stored as-is when the user has not customized the list. */
export const BUILTIN_PROMPTS: PromptItem[] = [
  {
    id: 'overnight-github',
    name: 'Overnight GitHub work',
    body: 'Work autonomously on this GitHub repository while I am away: review open tasks, issues, and recent activity, then pick the next 2-3 concrete improvements. Implement them, verify with the project checks and tests, commit with clear conventional messages, and finish with a summary of what changed, what was verified, and what remains.',
  },
  {
    id: 'security-assessment',
    name: 'Security assessment',
    body: 'Run a security assessment of this project: review dependencies and known vulnerabilities, secrets and credential handling, authentication and authorization, input validation, network exposure, and local data storage. Report each finding with severity, the affected file or dependency, and a concrete recommended fix. Do not change any code unless I ask.',
  },
  {
    id: 'delegation-assistant',
    name: 'Delegation assistant',
    body: 'Act as my delegation assistant: break my request into independent subtasks, propose the best specialist or prompt for each, define acceptance criteria and a verification step for each, and give me a short plan I can execute in parallel with the least coordination overhead.',
  },
  {
    id: 'code-review',
    name: 'Code review',
    body: 'Review the current changes in this project: correctness, edge cases, security, performance, readability, and test coverage. List concrete issues ordered by importance with file and line references, and suggest the minimal fix for each. Do not apply fixes until I approve.',
  },
  {
    id: 'refactor-plan',
    name: 'Refactor plan',
    body: 'Plan a refactor for the area I point to: identify the pain points with evidence, propose a target structure, break the work into small reviewable steps with a risk note for each, and define the verification (tests, typecheck, manual check) that proves behavior is unchanged.',
  },
  {
    id: 'test-coverage',
    name: 'Test coverage pass',
    body: 'Improve test coverage for the code I point to: identify the most valuable untested paths, add focused tests that assert real behavior (avoid mocks where possible), run the suite, and summarize which risks are now covered and which remain.',
  },
  {
    id: 'dependency-audit',
    name: 'Dependency audit',
    body: "Audit this project's dependencies: outdated majors with breaking changes, unmaintained or vulnerable packages, duplicates doing the same job, and license risks. Produce an upgrade plan ordered by risk, with migration notes for each breaking change.",
  },
  {
    id: 'docs-refresh',
    name: 'Documentation refresh',
    body: "Refresh this project's documentation: verify README, docs/, and inline comments match current behavior, fix stale instructions, fill gaps in setup and usage, and keep the writing concise and example-driven.",
  },
  {
    id: 'performance-pass',
    name: 'Performance pass',
    body: 'Find the slow paths in this app: identify the top 3 bottlenecks with evidence (timings, allocations, render counts), propose fixes ordered by impact, implement the first one, and show before/after measurements.',
  },
  {
    id: 'release-prep',
    name: 'Release prep',
    body: 'Prepare this project for release: verify the version number and changelog are correct and user-facing, confirm the validation suite passes (lint, typecheck, tests), check CI is green, and produce a release checklist flagging anything that still needs a human decision.',
  },
];

export function newPromptId() {
  return `prompt-${Date.now().toString(36)}`;
}

/** The active library: the user's stored list, or the built-ins when unset. */
export function resolvePromptLibrary(prompts: PromptItem[] | undefined): PromptItem[] {
  const normalized = normalizePrompts(prompts);
  return normalized ?? BUILTIN_PROMPTS;
}

/**
 * Normalize a stored prompt list. `null` means "no user list" (use built-ins);
 * an array (possibly empty) is the user's own list.
 */
export function normalizePrompts(input: unknown): PromptItem[] | null {
  if (!Array.isArray(input)) {
    return null;
  }
  const seen = new Set<string>();
  const items: PromptItem[] = [];
  input.forEach((raw) => {
    if (items.length >= MAX_PROMPTS || !raw || typeof raw !== 'object') {
      return;
    }
    const candidate = raw as Record<string, unknown>;
    const name = typeof candidate.name === 'string' ? candidate.name.trim() : '';
    const body = typeof candidate.body === 'string' ? candidate.body.trim() : '';
    if (!name || !body) {
      return;
    }
    const id = typeof candidate.id === 'string' && candidate.id.trim() && !seen.has(candidate.id)
      ? candidate.id.trim()
      : newPromptId();
    seen.add(id);
    items.push({ id, name: name.slice(0, MAX_NAME_CHARS), body: body.slice(0, MAX_BODY_CHARS) });
  });
  return items;
}
