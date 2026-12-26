import type { TSheetCellChange, TSheetCellSaveResult } from "types/altSheet";

export type TSaveStatus = "saved" | "saving" | "error";

type Options = {
  save: (changes: TSheetCellChange[]) => Promise<TSheetCellSaveResult>;
  onResult: (result: TSheetCellSaveResult) => void;
  onStatus: (status: TSaveStatus, error?: unknown) => void;
  /** 이만큼 손을 멈추면 보낸다(ms) */
  delay?: number;
  /** 못 보냈을 때 다시 해 보기까지(ms) */
  retryDelay?: number;
};

/** 한 번에 보내는 칸 수. 서버 한도(MAX_CELL_CHANGES 1000)보다 작게 둔다. */
export const SAVE_CHUNK = 500;

const keyOf = (change: { row: string; field: string }) => `${change.row}:${change.field}`;

/**
 * 시트에서 바뀐 칸을 모아 차례로 저장한다.
 * 한 번에 한 묶음만 보내므로, 같은 칸을 이어서 고쳐도 늦게 보낸 값이 먼저 보낸 값에 덮이지 않는다.
 * 못 보낸 칸은 버리지 않고 들고 있다가 다시 보낸다.
 */
export class SheetSaveQueue {
  private waiting = new Map<string, TSheetCellChange>();
  private sending = new Map<string, TSheetCellChange>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> | null = null;

  constructor(private options: Options) {}

  get hasPending() {
    return this.waiting.size > 0 || this.sending.size > 0;
  }

  /** 아직 저장되지 않은 칸의 값. 없으면 undefined (다른 곳에서 온 값으로 덮지 않으려고 묻는다) */
  pendingValue(row: string, field: string) {
    const key = keyOf({ row, field });
    return (this.waiting.get(key) ?? this.sending.get(key))?.value;
  }

  /** @param change.base 화면이 마지막으로 서버에서 받은 값 */
  add(change: TSheetCellChange) {
    const key = keyOf(change);
    const waiting = this.waiting.get(key);
    const sending = this.sending.get(key);
    const base = waiting ? waiting.base : sending ? sending.value : change.base;
    this.waiting.set(key, { ...change, base });
    this.options.onStatus("saving");
    this.schedule(this.options.delay ?? 500);
  }

  /** 넣을 수 없는 값이 된 칸은 보내지 않는다 */
  drop(row: string, field: string) {
    this.waiting.delete(keyOf({ row, field }));
    if (!this.hasPending) this.options.onStatus("saved");
  }

  /** 기다리는 칸을 바로 모두 보낸다 */
  flush(): Promise<void> {
    this.clearTimer();
    if (!this.running) {
      this.running = this.run().finally(() => {
        this.running = null;
      });
    }
    return this.running;
  }

  dispose() {
    void this.flush();
    this.clearTimer();
  }

  private schedule(delay: number) {
    this.clearTimer();
    this.timer = setTimeout(() => void this.flush(), delay);
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private async run() {
    while (this.waiting.size) {
      const chunk = Array.from(this.waiting.entries()).slice(0, SAVE_CHUNK);
      for (const [key] of chunk) this.waiting.delete(key);
      this.sending = new Map(chunk);
      this.options.onStatus("saving");
      let result: TSheetCellSaveResult;
      try {
        result = await this.options.save(chunk.map(([, change]) => change));
      } catch (error) {
        for (const [key, change] of chunk) {
          const newer = this.waiting.get(key);
          this.waiting.set(key, newer ? { ...newer, base: change.base } : change);
        }
        this.sending = new Map();
        this.options.onStatus("error", error);
        this.schedule(this.options.retryDelay ?? 8000);
        return;
      }
      this.sending = new Map();
      this.options.onResult(result);
    }
    this.options.onStatus("saved");
  }
}
