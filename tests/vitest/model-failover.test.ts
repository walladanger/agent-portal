import { describe, expect, it } from 'vitest';

import { describeAttachmentBlocker, getAttachmentCandidates, getModelCandidates, isModelFailoverError } from '@/providers/model-failover';
import type { ModelOption } from '@/providers/opencode-model-selection';

function model(id: string, extra: Partial<ModelOption> = {}) {
  return {
    id,
    providerID: id.split('/')[0],
    modelID: id.split('/').slice(1).join('/'),
    label: id,
    providerLabel: id.split('/')[0],
    supportsAttachments: true,
    supportsReasoning: false,
    variants: [],
    ...extra,
  } as ModelOption;
}

const catalog = [
  model('openai/gpt-4.1-mini'),
  model('anthropic/claude-sonnet', { supportsAttachments: false }),
  model('local/qwen', { inputModalities: ['text'] }),
];

describe('model failover candidates', () => {
  it('tries the primary first, then distinct backups in order', () => {
    expect(getModelCandidates({
      primaryModelId: 'openai/gpt-4.1-mini',
      backupModelIds: ['anthropic/claude-sonnet', 'openai/gpt-4.1-mini', 'local/qwen'],
      models: catalog,
      allowFailover: true,
    })).toEqual(['openai/gpt-4.1-mini', 'anthropic/claude-sonnet', 'local/qwen']);
  });

  it('skips a primary that the catalog no longer lists', () => {
    expect(getModelCandidates({
      primaryModelId: 'gone/model',
      backupModelIds: ['anthropic/claude-sonnet', 'local/qwen'],
      models: catalog,
      allowFailover: true,
    })).toEqual(['anthropic/claude-sonnet', 'local/qwen']);
  });

  it('only keeps the primary when failover is disabled', () => {
    expect(getModelCandidates({
      primaryModelId: 'openai/gpt-4.1-mini',
      backupModelIds: ['local/qwen'],
      models: catalog,
      allowFailover: false,
    })).toEqual(['openai/gpt-4.1-mini']);
  });

  it('respects the enabled-model filter used by the picker', () => {
    expect(getModelCandidates({
      primaryModelId: 'openai/gpt-4.1-mini',
      backupModelIds: ['local/qwen'],
      models: catalog,
      allowFailover: true,
      enabledModelIds: ['openai/gpt-4.1-mini'],
    })).toEqual(['openai/gpt-4.1-mini']);
  });

  it('leaves the order untouched while the catalog is unknown', () => {
    expect(getModelCandidates({
      primaryModelId: 'openai/gpt-4.1-mini',
      backupModelIds: ['local/qwen'],
      models: [],
      allowFailover: true,
    })).toEqual(['openai/gpt-4.1-mini', 'local/qwen']);
  });

  it('filters candidates that cannot accept the attachments', () => {
    expect(getAttachmentCandidates(
      ['openai/gpt-4.1-mini', 'anthropic/claude-sonnet', 'local/qwen'],
      catalog,
      [{ mime: 'image/png' }],
    )).toEqual(['openai/gpt-4.1-mini']);
  });
});

describe('failover error classification', () => {
  it('recognizes provider and usage failures', () => {
    for (const message of ['429 Too Many Requests', 'usage limit reached', 'provider error before writing', 'model not found', 'Unauthorized']) {
      expect(isModelFailoverError(message)).toBe(true);
    }
  });

  it('does not replay generic network failures', () => {
    for (const message of ['Network request failed', 'fetch failed', 'The operation was aborted', 'OpenCode could not send that message.']) {
      expect(isModelFailoverError(message)).toBe(false);
    }
  });
});

describe('attachment blockers', () => {
  it('explains the primary reason before falling back is possible', () => {
    expect(describeAttachmentBlocker(undefined, [{ mime: 'image/png' }])).toBe('Select a model that supports attachments first.');
    expect(describeAttachmentBlocker(model('anthropic/claude-sonnet', { supportsAttachments: false }), [{ mime: 'image/png' }]))
      .toBe('anthropic/claude-sonnet does not support file attachments.');
    expect(describeAttachmentBlocker(model('local/qwen', { inputModalities: ['text'] }), [{ mime: 'image/png' }]))
      .toBe('local/qwen does not support image/png input.');
  });
});
