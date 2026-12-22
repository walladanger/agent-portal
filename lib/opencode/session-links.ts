import type { SessionMessageRecord } from '@/lib/opencode/format';
import type { PromptAttachment } from '@/lib/opencode/prompt-inbox';

export type LinkedPullRequest = {
  id: string;
  url: string;
  host: string;
  owner: string;
  repo: string;
  number: number;
  label: string;
};

export type SessionArtifact = PromptAttachment & {
  id: string;
  label: string;
  filename: string;
  mime: string;
};

const GITHUB_PULL_REQUEST_PATTERN = /https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)\b/gi;

function visitStrings(value: unknown, visit: (text: string) => void, seen = new Set<object>(), depth = 0) {
  if (typeof value === 'string') {
    visit(value);
    return;
  }
  if (!value || typeof value !== 'object' || depth > 8 || seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) visitStrings(item, visit, seen, depth + 1);
    return;
  }
  for (const item of Object.values(value as Record<string, unknown>)) visitStrings(item, visit, seen, depth + 1);
}

function inferFilename(uri: string) {
  if (uri.startsWith('data:')) return undefined;
  const clean = uri.split(/[?#]/, 1)[0] ?? '';
  const segment = clean.split('/').filter(Boolean).pop();
  if (!segment) return undefined;
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

// Pull requests are linked by URL anywhere in the session transcript: a prompt
// can point at one, and a shell or tool output can report one it created.
export function extractLinkedPullRequests(records: SessionMessageRecord[]): LinkedPullRequest[] {
  const links = new Map<string, LinkedPullRequest>();
  for (const record of records) {
    visitStrings(record.parts, (text) => {
      if (!text.includes('/pull/')) return;
      for (const match of text.matchAll(GITHUB_PULL_REQUEST_PATTERN)) {
        const [, owner, repo, numberText] = match;
        if (!owner || !repo || !numberText) continue;
        const number = Number(numberText);
        if (!Number.isSafeInteger(number)) continue;
        const id = `${owner}/${repo}#${number}`.toLowerCase();
        if (links.has(id)) continue;
        links.set(id, {
          id,
          url: `https://github.com/${owner}/${repo}/pull/${number}`,
          host: 'github.com',
          owner,
          repo,
          number,
          label: `${owner}/${repo}#${number}`,
        });
      }
    });
  }
  return [...links.values()];
}

// Artifacts are files the session produced: completed tool attachments and
// assistant file parts. User-uploaded prompt attachments are not included.
export function extractSessionArtifacts(records: SessionMessageRecord[]): SessionArtifact[] {
  const artifacts = new Map<string, SessionArtifact>();
  const add = (source: { url?: string; uri?: string; mime?: string; filename?: string }, idPrefix: string) => {
    const uri = typeof source.url === 'string' ? source.url.trim() : typeof source.uri === 'string' ? source.uri.trim() : '';
    if (!uri || artifacts.has(uri)) return;
    const filename = (typeof source.filename === 'string' && source.filename.trim()) || inferFilename(uri) || 'artifact';
    const mime = (typeof source.mime === 'string' && source.mime.trim()) || 'application/octet-stream';
    artifacts.set(uri, {
      id: `${idPrefix}-${artifacts.size}`,
      uri,
      mime,
      filename,
      label: filename,
    });
  };

  for (const record of records) {
    if (record.info.role !== 'assistant') continue;
    record.parts.forEach((part, index) => {
      if (part.type === 'file') {
        add(part, `${record.info.id}-file-${index}`);
        return;
      }
      if (part.type === 'tool' && part.state.status === 'completed') {
        part.state.attachments?.forEach((attachment, attachmentIndex) => {
          add(attachment, `${record.info.id}-tool-${part.id}-${attachmentIndex}`);
        });
      }
    });
  }
  return [...artifacts.values()];
}
