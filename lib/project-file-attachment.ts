import { encode } from 'base-64';

import type { FileContent } from '@/lib/opencode/types';
import type { PromptAttachment } from '@/lib/opencode/prompt-inbox';

// Same 10 MB cap as lib/attachment-preview.ts (kept here so this stays free of React Native imports).
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

const TEXT_MIME_BY_EXTENSION: Record<string, string> = {
  json: 'application/json', md: 'text/markdown', csv: 'text/csv', xml: 'application/xml',
  html: 'text/html', css: 'text/css', yaml: 'text/yaml', yml: 'text/yaml',
};

export function projectFileMime(path: string, content: FileContent): string {
  if (content.mimeType) return content.mimeType;
  if (content.type === 'binary') return 'application/octet-stream';
  const extension = path.split('.').pop()?.toLowerCase() ?? '';
  return TEXT_MIME_BY_EXTENSION[extension] ?? 'text/plain';
}

function utf8ToBase64(value: string): string {
  return encode(unescape(encodeURIComponent(value)));
}

/**
 * Turn a file read through the OpenCode file API into a composer attachment.
 * A data: URL is server-readable, so nothing on the phone has to be fetched
 * again when the prompt is sent. Throws when the file is over the shared
 * 10 MB attachment limit.
 */
export function projectFileAttachment(path: string, content: FileContent): PromptAttachment {
  const mime = projectFileMime(path, content);
  const base64 = content.type === 'binary' || content.encoding === 'base64' ? content.content : utf8ToBase64(content.content);
  const approximateBytes = Math.floor((base64.length * 3) / 4);
  if (approximateBytes > MAX_ATTACHMENT_BYTES) throw new Error('File exceeds the 10 MB attachment limit.');
  return { uri: `data:${mime};base64,${base64}`, mime, filename: path.split('/').pop() || path };
}

/** Add an attachment unless the same file is already staged. */
export function addProjectAttachment(current: PromptAttachment[], next: PromptAttachment): PromptAttachment[] {
  return current.some((item) => item.uri === next.uri && item.filename === next.filename) ? current : [...current, next];
}
