import { describe, expect, it, vi } from 'vitest';
import { hookRuntime, loadTs } from '../helpers/runtime.mjs';

type Element = { type: any; props: Record<string, any> };

function walkElements(node: unknown, visit: (element: Element) => void) {
  if (Array.isArray(node)) {
    for (const child of node) walkElements(child, visit);
    return;
  }
  if (!node || typeof node !== 'object') return;
  const element = node as Element;
  if (element.props && typeof element.props === 'object') {
    if ('type' in element) visit(element);
    if ('children' in element.props) walkElements(element.props.children, visit);
    if ('anchor' in element.props) walkElements(element.props.anchor, visit);
  }
}

function findAllElements(node: unknown, predicate: (element: Element) => boolean): Element[] {
  const found: Element[] = [];
  walkElements(node, (element) => {
    if (predicate(element)) found.push(element);
  });
  return found;
}

function findElement(node: unknown, predicate: (element: Element) => boolean): Element | undefined {
  return findAllElements(node, predicate)[0];
}

function findByTestId(node: unknown, testID: string): Element | undefined {
  return findElement(node, (element) => element.props.testID === testID);
}

function findMenu(node: unknown): Element | undefined {
  return findElement(node, (element) => element.props.visible !== undefined && element.props.anchor !== undefined);
}

const palette = {
  text: '#ececec',
  muted: '#a3a3a3',
  tint: '#4da3ff',
  border: '#454545',
  sheet: '#1f1f1f',
  surfaceAlt: '#262626',
  background: '#111111',
  surface: '#1f1f1f',
  bubbleUser: '#262626',
  bubbleAssistant: '#1f1f1f',
  bubbleUserBorder: '#4a4a4a',
  bubbleAssistantBorder: '#454545',
  bubbleUserBorderWidth: 1,
  bubbleAssistantBorderWidth: 1,
  onBubbleUser: '#ececec',
  onBubbleAssistant: '#ececec',
  onBubbleAssistantMuted: '#a3a3a3',
  danger: '#ff6b6b',
};

const userEntry = {
  id: 'm1',
  role: 'user',
  text: 'hello',
  createdAt: 1,
  details: [],
};
const assistantEntry = { ...userEntry, id: 'a1', role: 'assistant', text: 'world' };

async function mountMessageCard(overrides: Record<string, unknown> = {}) {
  const runtime = hookRuntime();
  const element = (type: unknown, props: unknown) => ({ type, props });
  const { TranscriptMessage } = await loadTs('components/chat/cards/message-card.tsx', {
    react: { ...runtime.react, memo: (component: unknown) => component },
    'react/jsx-runtime': { jsx: element, jsxs: element, Fragment: 'Fragment' },
    'react-i18next': { useTranslation: () => ({ t: (key: string) => key }) },
    '@expo/vector-icons': { MaterialCommunityIcons: 'MaterialCommunityIcons' },
    'expo-linear-gradient': { LinearGradient: 'LinearGradient' },
    'react-native': {
      Keyboard: { dismiss: vi.fn() },
      Pressable: 'Pressable',
      StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 1 },
      View: 'View',
    },
    'react-native-paper': {
      Chip: 'Chip',
      Divider: 'Divider',
      IconButton: 'IconButton',
      Menu: { displayName: 'Menu', Item: 'MenuItem' },
      Surface: 'Surface',
      Text: 'Text',
    },
    '@/components/chat/attachment-strip': { AttachmentStrip: 'AttachmentStrip' },
    '@/components/chat/chat-markdown': { MarkdownText: 'MarkdownText' },
    '@/components/chat/use-generation-rate': { formatRate: (rate: number) => `${rate}`, useGenerationRate: () => null },
    '@/constants/theme': { Colors: { light: palette } },
    '@/hooks/use-color-scheme': { useColorScheme: () => 'light' },
    '@/lib/opencode/format': { formatTimestamp: () => '10:00' },
    '@/lib/opencode/transcript': { summarizeTranscriptDetails: () => [] },
    '@/lib/opencode/usage': { formatTokenCount: (value: number) => `${value}` },
  }, runtime.globals);
  const props = {
    entry: userEntry,
    fontSize: 16,
    onCopy: vi.fn(),
    onEdit: vi.fn(),
    onToggleSpeak: vi.fn(),
    onTurnOffQueueing: vi.fn(),
    ...overrides,
  };
  const tree = runtime.mount(TranscriptMessage, props);
  return { tree, runtime, props };
}

describe('message card actions menu', () => {
  it('opens a message menu with edit, copy and turn off queueing for user messages', async () => {
    const { tree, runtime, props } = await mountMessageCard();
    expect(findByTestId(tree, 'transcript-message-m1')).toBeTruthy();
    expect(findMenu(tree)?.props.visible).toBe(false);
    const anchor = findByTestId(tree, 'transcript-message-menu-m1');
    expect(anchor?.props.accessibilityLabel).toBe('chat:pendingPrompts.actions');
    anchor?.props.onPress();
    let next = runtime.flush();
    expect(findMenu(next)?.props.visible).toBe(true);

    const edit = findByTestId(next, 'transcript-message-edit-m1');
    expect(edit?.props.title).toBe('chat:pendingPrompts.edit');
    edit?.props.onPress();
    expect(props.onEdit).toHaveBeenCalledOnce();
    next = runtime.flush();
    expect(findMenu(next)?.props.visible).toBe(false);

    findByTestId(next, 'transcript-message-menu-m1')?.props.onPress();
    next = runtime.flush();
    const copy = findByTestId(next, 'transcript-message-copy-m1');
    expect(copy?.props.title).toBe('chat:pendingPrompts.copy');
    copy?.props.onPress();
    expect(props.onCopy).toHaveBeenCalledOnce();

    next = runtime.flush();
    findByTestId(next, 'transcript-message-menu-m1')?.props.onPress();
    next = runtime.flush();
    const turnOff = findByTestId(next, 'transcript-message-turn-off-queueing-m1');
    expect(turnOff?.props.title).toBe('chat:pendingPrompts.turnOffQueueing');
    expect(findAllElements(next, (element) => element.type === 'Divider').length).toBeGreaterThanOrEqual(1);
    turnOff?.props.onPress();
    expect(props.onTurnOffQueueing).toHaveBeenCalledOnce();
  });

  it('hides edit on assistant messages and omits queue actions when unavailable', async () => {
    const { tree } = await mountMessageCard({
      entry: assistantEntry,
      onEdit: vi.fn(),
      onTurnOffQueueing: undefined,
    });
    expect(findByTestId(tree, 'transcript-message-copy-a1')).toBeTruthy();
    expect(findByTestId(tree, 'transcript-message-edit-a1')).toBeUndefined();
    expect(findByTestId(tree, 'transcript-message-turn-off-queueing-a1')).toBeUndefined();
    expect(findAllElements(tree, (element) => element.type === 'Divider')).toHaveLength(0);
  });
});
