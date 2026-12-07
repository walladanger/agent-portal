import { describe, expect, it } from 'vitest';

import { addProjectAttachment, projectFileAttachment, projectFileMime } from '../../lib/project-file-attachment';
import { startPanelMode } from '../../lib/start-panel';

describe('project file attachments', () => {
  it('turns a text file into a server-readable data URL with its file name', () => {
    const attachment = projectFileAttachment('src/demo.ts', { type: 'text', content: 'export const a = "é";\n' });
    expect(attachment.filename).toBe('demo.ts');
    expect(attachment.mime).toBe('text/plain');
    expect(attachment.uri.startsWith('data:text/plain;base64,')).toBe(true);
    const decoded = decodeURIComponent(escape(atob(attachment.uri.split(',')[1])));
    expect(decoded).toBe('export const a = "é";\n');
  });

  it('keeps binary base64 content and the server mime type', () => {
    const attachment = projectFileAttachment('img/logo.png', { type: 'binary', encoding: 'base64', content: 'aGk=', mimeType: 'image/png' });
    expect(attachment).toEqual({ uri: 'data:image/png;base64,aGk=', mime: 'image/png', filename: 'logo.png' });
  });

  it('guesses a mime type from the extension and rejects files over 10 MB', () => {
    expect(projectFileMime('docs/readme.md', { type: 'text', content: '' })).toBe('text/markdown');
    expect(projectFileMime('data.bin', { type: 'binary', content: '' })).toBe('application/octet-stream');
    expect(() => projectFileAttachment('big.txt', { type: 'text', content: 'x'.repeat(11 * 1024 * 1024) })).toThrow(/10 MB/);
  });

  it('does not stage the same file twice', () => {
    const one = projectFileAttachment('a.txt', { type: 'text', content: 'a' });
    expect(addProjectAttachment([], one)).toEqual([one]);
    expect(addProjectAttachment([one], one)).toEqual([one]);
  });
});

describe('start panel mode', () => {
  it('browses files only when connected with a project, and otherwise explains what is missing', () => {
    expect(startPanelMode('connected', true)).toBe('ready');
    expect(startPanelMode('connected', false)).toBe('choose-project');
    for (const status of ['idle', 'connecting', 'error'] as const) {
      expect(startPanelMode(status, true)).toBe('offline');
      expect(startPanelMode(status, false)).toBe('offline');
    }
  });
});
