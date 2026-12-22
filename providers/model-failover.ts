import type { ModelOption } from '@/providers/opencode-model-selection';

/** Attachments share the message mime shape with prompt attachments. */
export type FailoverAttachment = { mime?: string };

/**
 * Provider/model failures that another model can plausibly survive. Deliberately
 * excludes generic network errors: a timed-out request may already have been
 * accepted, and retrying it on a backup model could duplicate the turn.
 */
const FAILOVER_ERROR_PATTERN = /(usage limit|rate limit|quota|credit|billing|too many requests|exceeded|capacity|overloaded|model[^.]*(not found|unavailable)|invalid model|no such model|provider[^.]*(error|unavailable)|\b(?:401|402|403|429|502|503)\b|unauthorized|authentication (?:failed|required)|invalid api key)/i;

export function isModelFailoverError(message: string | undefined) {
  return Boolean(message && FAILOVER_ERROR_PATTERN.test(message));
}

function attachmentModality(mime: string | undefined) {
  if (!mime) return undefined;
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  if (mime === 'application/pdf') return 'pdf';
  return undefined;
}

/** Mirrors the send-time attachment checks for a single candidate model. */
export function modelSupportsAttachments(model: ModelOption | undefined, attachments: FailoverAttachment[] | undefined) {
  if (!attachments?.length) return true;
  if (!model?.supportsAttachments) return false;
  if (!model.inputModalities?.length) return true;
  return attachments.every((attachment) => {
    const modality = attachmentModality(attachment.mime);
    return !modality || model.inputModalities?.includes(modality);
  });
}

/**
 * Build the ordered model ids a prompt may use: the primary first (when the
 * server still lists it) followed by the configured backups. Unknown models are
 * skipped so a removed provider cannot hold up the switch; when the catalog is
 * empty the list is left untouched because availability is unknown.
 */
export function getModelCandidates(input: {
  primaryModelId?: string;
  backupModelIds?: string[];
  models: ModelOption[];
  allowFailover: boolean;
  enabledModelIds?: string[];
}) {
  const primary = input.primaryModelId?.trim() || undefined;
  const backups = input.allowFailover ? (input.backupModelIds ?? []).map((id) => id.trim()).filter(Boolean) : [];
  const ordered = [...new Set([primary, ...backups].filter((id): id is string => Boolean(id)))];
  if (!ordered.length) return [];
  if (!input.models.length) return ordered;

  const enabled = new Set(input.enabledModelIds ?? []);
  const known = input.models.filter((model) => enabled.size === 0 || enabled.has(model.id)).map((model) => model.id);
  const available = ordered.filter((id) => known.includes(id));
  if (primary && !known.includes(primary)) {
    // The primary is gone. Use a listed backup; fall back to the primary only
    // when no backup is known either, preserving the old send path.
    return available.length ? available : [primary];
  }
  return available;
}

/** Filter candidates down to the models that can accept the current prompt. */
export function getAttachmentCandidates(candidates: string[], models: ModelOption[], attachments: FailoverAttachment[] | undefined) {
  if (!attachments?.length) return candidates;
  const byId = new Map(models.map((model) => [model.id, model]));
  return candidates.filter((id) => modelSupportsAttachments(byId.get(id), attachments));
}

/** Human-readable reason the primary cannot accept this send. */
export function describeAttachmentBlocker(model: ModelOption | undefined, attachments: FailoverAttachment[] | undefined) {
  if (!attachments?.length) return undefined;
  if (!model) return 'Select a model that supports attachments first.';
  if (!model.supportsAttachments) return `${model.label} does not support file attachments.`;
  if (model.inputModalities?.length) {
    const unsupported = attachments.find((attachment) => {
      const modality = attachmentModality(attachment.mime);
      return modality && !model.inputModalities?.includes(modality);
    });
    if (unsupported) return `${model.label} does not support ${unsupported.mime || 'this attachment type'} input.`;
  }
  return undefined;
}
