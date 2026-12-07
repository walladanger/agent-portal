/** Synchronous guard: reject repeated confirmations until the first action settles. */
export function createActionGate() {
  let busy = false;
  return {
    acquire(): boolean {
      if (busy) return false;
      busy = true;
      return true;
    },
    release(): void { busy = false; },
  };
}
