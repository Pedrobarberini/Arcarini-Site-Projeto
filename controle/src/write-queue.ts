// GATT permits one write at a time. Keep only the latest queued sample per
// stick, while preserving every digital press/release and the final neutral.
export function createWriteQueue(write: (data: string) => Promise<void>, onError: () => void) {
  const pending: { data: string; key?: string }[] = [];
  let running: Promise<void> | undefined;
  let failed = false;
  const pump = () => {
    if (running || failed) return;
    running = (async () => {
      while (pending.length && !failed) await write(pending.shift()!.data);
    })().catch(() => {
      failed = true;
      pending.length = 0;
      onError();
    }).finally(() => { running = undefined; if (pending.length) pump(); });
  };
  return {
    push(data: string, key?: string) {
      if (failed) return;
      if (key) {
        const old = pending.findIndex(item => item.key === key);
        if (old !== -1) pending.splice(old, 1);
      }
      pending.push({ data, key });
      pump();
    },
    async flush() { while (running) await running; },
  };
}
