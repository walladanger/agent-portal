import { describe, expect, it } from 'vitest';

import type { SessionMessageRecord } from '@/lib/opencode/format';
import { extractLinkedPullRequests, extractSessionArtifacts } from '@/lib/opencode/session-links';

function userRecord(id: string, parts: SessionMessageRecord['parts']): SessionMessageRecord {
  return {
    info: { id, sessionID: 'session-1', role: 'user', time: { created: 1 }, summary: { diffs: [] } },
    parts,
  };
}

function assistantRecord(id: string, parts: SessionMessageRecord['parts']): SessionMessageRecord {
  return {
    info: {
      id,
      sessionID: 'session-1',
      role: 'assistant',
      parentID: 'user-1',
      providerID: 'provider',
      modelID: 'model',
      time: { created: 2 },
    },
    parts,
  };
}

describe('session links', () => {
  it('extracts unique GitHub pull requests from text and tool output', () => {
    const records = [
      userRecord('user-1', [{
        id: 'text-1', sessionID: 'session-1', messageID: 'user-1', type: 'text',
        text: 'Please review https://github.com/acme/widgets/pull/42 and https://github.com/acme/widgets/pull/42/files.',
      }]),
      assistantRecord('assistant-1', [{
        id: 'tool-1', sessionID: 'session-1', messageID: 'assistant-1', type: 'tool',
        callID: 'call-1', tool: 'bash', state: {
          status: 'completed',
          input: { command: 'gh pr create --title fix' },
          output: 'Created pull request https://www.github.com/other/repo/pull/7?w=1',
          time: { start: 3, end: 4 },
        },
      }]),
    ];

    const pullRequests = extractLinkedPullRequests(records);

    expect(pullRequests).toEqual([
      {
        id: 'acme/widgets#42', url: 'https://github.com/acme/widgets/pull/42', host: 'github.com',
        owner: 'acme', repo: 'widgets', number: 42, label: 'acme/widgets#42',
      },
      {
        id: 'other/repo#7', url: 'https://github.com/other/repo/pull/7', host: 'github.com',
        owner: 'other', repo: 'repo', number: 7, label: 'other/repo#7',
      },
    ]);
  });

  it('does not treat non-GitHub links as pull requests', () => {
    const records = [userRecord('user-1', [{
      id: 'text-1', sessionID: 'session-1', messageID: 'user-1', type: 'text',
      text: 'See https://example.com/acme/widgets/pull/42 and github.com/acme/widgets/pull/9.',
    }])];

    expect(extractLinkedPullRequests(records)).toEqual([]);
  });

  it('extracts session-produced artifacts but excludes user uploads', () => {
    const records = [
      userRecord('user-1', [{
        id: 'file-user', sessionID: 'session-1', messageID: 'user-1', type: 'file',
        mime: 'image/png', filename: 'upload.png', url: 'https://example.com/upload.png',
      }]),
      assistantRecord('assistant-1', [
        {
          id: 'file-assistant', sessionID: 'session-1', messageID: 'assistant-1', type: 'file',
          mime: 'text/markdown', filename: 'report.md', url: 'https://example.com/report.md',
        },
        {
          id: 'tool-done', sessionID: 'session-1', messageID: 'assistant-1', type: 'tool',
          callID: 'call-1', tool: 'render', state: {
            status: 'completed',
            input: {},
            output: 'done',
            attachments: [
              { id: 'a1', sessionID: 'session-1', messageID: 'assistant-1', type: 'file', mime: 'image/png', filename: 'chart.png', url: 'https://example.com/chart.png' },
              { id: 'a2', sessionID: 'session-1', messageID: 'assistant-1', type: 'file', mime: 'image/png', filename: 'chart.png', url: 'https://example.com/chart.png' },
            ],
            time: { start: 3, end: 4 },
          },
        },
        {
          id: 'tool-running', sessionID: 'session-1', messageID: 'assistant-1', type: 'tool',
          callID: 'call-2', tool: 'render', state: {
            status: 'running', input: {}, metadata: {
              attachments: [{ type: 'file', mime: 'image/png', filename: 'partial.png', url: 'https://example.com/partial.png' }],
            },
          },
        },
      ]),
    ];

    const artifacts = extractSessionArtifacts(records);

    expect(artifacts.map(({ uri, mime, filename, label }) => ({ uri, mime, filename, label }))).toEqual([
      { uri: 'https://example.com/report.md', mime: 'text/markdown', filename: 'report.md', label: 'report.md' },
      { uri: 'https://example.com/chart.png', mime: 'image/png', filename: 'chart.png', label: 'chart.png' },
    ]);
  });
});
