import { describe, expect, it, vi } from 'vitest';
import { hookRuntime, loadTs } from '../helpers/runtime.mjs';

type Element = { type: any; props: Record<string, any> };
type Attachment = { uri: string; mime?: string; filename?: string };
type Prompt = {
  id: string;
  sessionId: string;
  text: string;
  createdAt: number;
  attachments: Attachment[];
  delivery: 'steer' | 'queue';
  state: 'sending' | 'waiting';
};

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
  surfaceSolid: '#1f1f1f',
  surfaceAlt: '#262626',
  sheet: '#1f1f1f',
  border: '#454545',
  muted: '#a3a3a3',
  text: '#ececec',
};

const prompt = (id: string, state: Prompt['state'] = 'waiting', overrides: Partial<Prompt> = {}): Prompt => ({
  id,
  sessionId: 'session-1',
  text: `prompt ${id}`,
  createdAt: 1,
  attachments: [],
  delivery: 'steer',
  state,
  ...overrides,
});

type PendingPromptsProps = {
  cancelingId?: string;
  onCancel: (value: Prompt) => void;
  onCopy?: (value: Prompt) => void;
  onEdit?: (value: Prompt) => void;
  onReorder?: (sessionId: string, orderedIds: string[]) => void | Promise<void>;
  onTurnOffQueueing?: () => void;
  prompts: Prompt[];
};

async function mountPendingPrompts(props: PendingPromptsProps) {
  const runtime = hookRuntime();
  const element = (type: unknown, props: unknown) => ({ type, props });
  const inbox = await loadTs('lib/opencode/prompt-inbox.ts', {});
  const { PendingPrompts } = await loadTs('components/chat/pending-prompts.tsx', {
    react: runtime.react,
    'react/jsx-runtime': { jsx: element, jsxs: element, Fragment: 'Fragment' },
    'react-i18next': { useTranslation: () => ({ t: (key: string) => key }) },
    'react-native': {
      Pressable: 'Pressable',
      ScrollView: 'ScrollView',
      StyleSheet: { create: (styles: unknown) => styles },
      View: 'View',
    },
    'react-native-gesture-handler': {
      Gesture: {
        Pan: () => {
          const handlers: Record<string, (...args: any[]) => void> = {};
          const gesture: any = {
            handlers,
            enabledValue: undefined,
            runOnJSValue: undefined,
            enabled(value: boolean) { gesture.enabledValue = value; return gesture; },
            runOnJS(value: boolean) { gesture.runOnJSValue = value; return gesture; },
            onBegin(fn: (...args: any[]) => void) { handlers.begin = fn; return gesture; },
            onUpdate(fn: (...args: any[]) => void) { handlers.update = fn; return gesture; },
            onEnd(fn: (...args: any[]) => void) { handlers.end = fn; return gesture; },
            onFinalize(fn: (...args: any[]) => void) { handlers.finalize = fn; return gesture; },
          };
          return gesture;
        },
      },
      GestureDetector: 'GestureDetector',
    },
    'react-native-paper': {
      ActivityIndicator: 'ActivityIndicator',
      Divider: 'Divider',
      IconButton: 'IconButton',
      Menu: { displayName: 'Menu', Item: 'MenuItem' },
      Text: 'Text',
    },
    '@expo/vector-icons': { MaterialCommunityIcons: 'MaterialCommunityIcons' },
    '@/components/chat/attachment-strip': { AttachmentStrip: 'AttachmentStrip' },
    '@/lib/opencode/prompt-inbox': inbox,
    '@/constants/theme': { Colors: { light: palette } },
    '@/hooks/use-color-scheme': { useColorScheme: () => 'light' },
  }, runtime.globals);
  const tree = runtime.mount(PendingPrompts, props);
  return { tree, runtime };
}

describe('pending prompts', () => {
  it('offers an active cancel action only for waiting prompts', async () => {
    const waiting = prompt('m1');
    const sending = prompt('m2', 'sending');
    const onCancel = vi.fn();
    const { tree } = await mountPendingPrompts({ prompts: [waiting, sending], onCancel });

    const waitingClose = findByTestId(tree, 'pending-prompt-cancel-m1');
    expect(waitingClose?.props.disabled).toBe(false);
    waitingClose?.props.onPress();
    expect(onCancel).toHaveBeenCalledWith(waiting);

    const sendingClose = findByTestId(tree, 'pending-prompt-cancel-m2');
    expect(sendingClose?.props.disabled).toBe(true);
  });

  it('replaces the close action with progress while cancellation is in flight', async () => {
    const { tree } = await mountPendingPrompts({ cancelingId: 'm1', prompts: [prompt('m1')], onCancel: vi.fn() });
    expect(findByTestId(tree, 'pending-prompt-cancel-m1')).toBeUndefined();
    expect(findAllElements(tree, (element) => element.type === 'ActivityIndicator')).toHaveLength(1);
  });

  it('shows the waiting state, delivery badge, attachment strip and grip tooltip', async () => {
    const waiting = prompt('m1', 'waiting', { delivery: 'steer', attachments: [{ uri: 'file:///notes.txt', mime: 'text/plain', filename: 'notes.txt' }] });
    const queued = prompt('m2', 'waiting', { delivery: 'queue' });
    const { tree, runtime } = await mountPendingPrompts({ prompts: [waiting, queued], onCancel: vi.fn() });

    const labels = findAllElements(tree, (element) => element.type === 'Text' && typeof element.props.children === 'string')
      .map((element) => element.props.children);
    expect(labels).toContain('chat:pendingPrompts.waiting · settings:providers.promptDelivery.steer.label');
    expect(labels).toContain('chat:pendingPrompts.waiting · settings:providers.promptDelivery.queue.label');
    expect(labels).toContain('prompt m1');
    expect(findAllElements(tree, (element) => element.type === 'AttachmentStrip')).toHaveLength(1);
    const icons = findAllElements(tree, (element) => element.type === 'MaterialCommunityIcons').map((element) => element.props.name);
    expect(icons).toContain('drag-vertical');
    expect(icons).toContain('subdirectory-arrow-right');
    expect(icons).toContain('tray-arrow-down');

    const grip = findByTestId(tree, 'pending-prompt-grip-m1');
    expect(grip?.props.accessibilityLabel).toBe('chat:pendingPrompts.dragToReorder');
    expect(grip?.props.accessibilityState).toEqual({ disabled: false });
    expect(findByTestId(tree, 'pending-prompt-drag-tooltip-m1')).toBeUndefined();
    grip?.props.onHoverIn();
    let next = runtime.flush();
    const tooltip = findByTestId(next, 'pending-prompt-drag-tooltip-m1');
    expect(tooltip).toBeTruthy();
    expect(JSON.stringify(tooltip)).toContain('chat:pendingPrompts.dragToReorder');
    findByTestId(next, 'pending-prompt-grip-m1')?.props.onHoverOut();
    next = runtime.flush();
    expect(findByTestId(next, 'pending-prompt-drag-tooltip-m1')).toBeUndefined();
  });

  it('opens the overflow menu with edit, copy and turn off queueing actions', async () => {
    const onEdit = vi.fn();
    const onCopy = vi.fn();
    const onTurnOffQueueing = vi.fn();
    const waiting = prompt('m1');
    const { tree, runtime } = await mountPendingPrompts({
      prompts: [waiting],
      onCancel: vi.fn(),
      onEdit,
      onCopy,
      onTurnOffQueueing,
    });

    expect(findMenu(tree)?.props.visible).toBe(false);
    const menuButton = findByTestId(tree, 'pending-prompt-menu-m1');
    expect(menuButton?.props.accessibilityLabel).toBe('chat:pendingPrompts.actions');
    menuButton?.props.onPress();
    let next = runtime.flush();
    expect(findMenu(next)?.props.visible).toBe(true);

    const editItem = findByTestId(next, 'pending-prompt-edit-m1');
    expect(editItem?.props.title).toBe('chat:pendingPrompts.edit');
    expect(editItem?.props.disabled).toBe(false);
    editItem?.props.onPress();
    expect(onEdit).toHaveBeenCalledWith(waiting);
    next = runtime.flush();
    expect(findMenu(next)?.props.visible).toBe(false);

    findByTestId(next, 'pending-prompt-menu-m1')?.props.onPress();
    next = runtime.flush();
    const copyItem = findByTestId(next, 'pending-prompt-copy-m1');
    expect(copyItem?.props.title).toBe('chat:pendingPrompts.copy');
    copyItem?.props.onPress();
    expect(onCopy).toHaveBeenCalledWith(waiting);

    next = runtime.flush();
    findByTestId(next, 'pending-prompt-menu-m1')?.props.onPress();
    next = runtime.flush();
    const turnOffItem = findByTestId(next, 'pending-prompt-turn-off-queueing-m1');
    expect(turnOffItem?.props.title).toBe('chat:pendingPrompts.turnOffQueueing');
    turnOffItem?.props.onPress();
    expect(onTurnOffQueueing).toHaveBeenCalledOnce();
  });

  it('disables edit while sending and disables missing callbacks', async () => {
    const { tree } = await mountPendingPrompts({
      prompts: [prompt('m1', 'sending'), prompt('m2', 'waiting')],
      onCancel: vi.fn(),
      onEdit: vi.fn(),
    });
    expect(findByTestId(tree, 'pending-prompt-edit-m1')?.props.disabled).toBe(true);
    expect(findByTestId(tree, 'pending-prompt-edit-m2')?.props.disabled).toBe(false);
    expect(findByTestId(tree, 'pending-prompt-copy-m1')?.props.disabled).toBe(true);
    expect(findByTestId(tree, 'pending-prompt-turn-off-queueing-m1')?.props.disabled).toBe(true);
  });

  it('reorders waiting prompts with the drag gesture and leaves sending prompts untouched', async () => {
    const onReorder = vi.fn();
    const { tree, runtime } = await mountPendingPrompts({
      prompts: [prompt('m1'), prompt('s0', 'sending'), prompt('m2'), prompt('m3')],
      onCancel: vi.fn(),
      onReorder,
    });
    const detectors = findAllElements(tree, (element) => element.type === 'GestureDetector');
    expect(detectors).toHaveLength(4);
    const first = detectors[0].props.gesture;
    const sending = detectors[1].props.gesture;
    const last = detectors[3].props.gesture;
    expect(first.enabledValue).toBe(true);
    expect(sending.enabledValue).toBe(false);

    const firstRow = findAllElements(tree, (element) => element.props.testID === 'pending-prompt')[0];
    firstRow.props.onLayout({ nativeEvent: { layout: { height: 52 } } });
    first.handlers.begin();
    first.handlers.update({ translationY: 58 });
    runtime.flush();
    expect(findByTestId(runtime.value, 'pending-prompt-drag-tooltip-m1')).toBeTruthy();
    first.handlers.end({ translationY: 58 });
    first.handlers.finalize();
    expect(onReorder).toHaveBeenCalledWith('session-1', ['m2', 'm1', 'm3']);

    onReorder.mockClear();
    last.handlers.begin();
    last.handlers.update({ translationY: -58 });
    last.handlers.end({ translationY: -58 });
    last.handlers.finalize();
    expect(onReorder).toHaveBeenCalledWith('session-1', ['m1', 'm3', 'm2']);

    onReorder.mockClear();
    first.handlers.begin();
    first.handlers.update({ translationY: 0 });
    first.handlers.end({ translationY: 0 });
    first.handlers.finalize();
    expect(onReorder).not.toHaveBeenCalled();

    const single = await mountPendingPrompts({ prompts: [prompt('only')], onCancel: vi.fn(), onReorder });
    expect(findAllElements(single.tree, (element) => element.type === 'GestureDetector')[0].props.gesture.enabledValue).toBe(false);
  });
});
