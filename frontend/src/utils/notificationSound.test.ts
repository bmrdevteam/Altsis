import fs from "fs";
import path from "path";
import { RESUME_LIMIT_MS, createNotificationSound } from "./notificationSound";

function fakeDocument() {
  const listeners = new Set<() => void>();
  return {
    visibilityState: "visible" as Document["visibilityState"],
    addEventListener: (_type: string, listener: any) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: any) => {
      listeners.delete(listener);
    },
    listeners,
    hide() {
      this.visibilityState = "hidden";
      listeners.forEach((listener) => listener());
    },
  };
}

function setup({
  allowed = true,
  bytes = async () => new ArrayBuffer(8),
} = {}) {
  const documentRef = fakeDocument();
  const sources: any[] = [];
  const context = {
    state: "suspended",
    destination: {},
    decodeAudioData: jest.fn(async () => ({ duration: 0.68 })),
    resume: jest.fn(() => {
      // 자동 재생이 막히면 끝나지 않는다
      if (!allowed) return new Promise<void>(() => undefined);
      context.state = "running";
      return Promise.resolve();
    }),
    suspend: jest.fn(async () => {
      context.state = "suspended";
    }),
    createBufferSource: () => {
      const source: any = {
        connect: jest.fn(),
        disconnect: jest.fn(),
        start: jest.fn(),
        stop: jest.fn(() => source.onended()),
      };
      sources.push(source);
      return source;
    },
  };
  const createContext = jest.fn(() => context as any);
  const loadBytes = jest.fn(bytes);
  const play = createNotificationSound({
    createContext,
    loadBytes,
    documentRef: documentRef as any,
  });
  return { play, context, createContext, loadBytes, sources, documentRef };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("알림 소리", () => {
  test("화면을 보고 있으면 울리고, 끝나면 오디오를 재운다", async () => {
    const { play, context, sources, documentRef } = setup();
    expect(await play()).toBe(true);
    expect(sources[0].start).toHaveBeenCalledTimes(1);

    sources[0].onended();
    await settle();
    expect(context.state).toBe("suspended");
    expect(documentRef.listeners.size).toBe(0);
  });

  test("다시 울릴 때 파일을 또 받지 않는다", async () => {
    const { play, createContext, loadBytes, sources } = setup();
    await play();
    sources[0].onended();
    await settle();
    expect(await play()).toBe(true);
    expect(createContext).toHaveBeenCalledTimes(1);
    expect(loadBytes).toHaveBeenCalledTimes(1);
  });

  test("알림과 채팅이 함께 와도 한 번만 울린다", async () => {
    const { play, sources } = setup();
    expect(await Promise.all([play(), play()])).toEqual([true, false]);
    expect(sources).toHaveLength(1);
  });

  test("화면을 보고 있지 않으면 오디오를 열지도 않는다", async () => {
    const { play, createContext, documentRef } = setup();
    documentRef.hide();
    expect(await play()).toBe(false);
    expect(createContext).not.toHaveBeenCalled();
  });

  test("소리를 준비하는 사이에 화면을 떠나면 내지 않는다", async () => {
    const { play, context, sources, documentRef } = setup();
    const playing = play();
    documentRef.hide();
    expect(await playing).toBe(false);
    expect(sources).toHaveLength(0);
    expect(context.state).toBe("suspended");
  });

  test("울리는 중에 화면을 떠나면 멈추고 오디오를 재운다", async () => {
    const { play, context, sources, documentRef } = setup();
    await play();
    documentRef.hide();
    await settle();
    expect(sources[0].stop).toHaveBeenCalledTimes(1);
    expect(context.state).toBe("suspended");
  });

  test("자동 재생이 막혀 있으면 기다리지 않고 그만둔다", async () => {
    const { play, context, sources } = setup({ allowed: false });
    const began = Date.now();
    expect(await play()).toBe(false);
    expect(Date.now() - began).toBeLessThan(RESUME_LIMIT_MS + 1000);
    expect(sources).toHaveLength(0);
    expect(context.suspend).toHaveBeenCalled();
  });

  test("파일을 받지 못하면 던지지 않고, 다음 알림에서 다시 받는다", async () => {
    let fail = true;
    const { play } = setup({
      bytes: async () => {
        if (fail) throw new Error("offline");
        return new ArrayBuffer(8);
      },
    });
    expect(await play()).toBe(false);
    fail = false;
    expect(await play()).toBe(true);
  });
});

describe("소리는 한 곳에서만 낸다", () => {
  const root = path.resolve(__dirname, "..");
  const sourceFiles = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(full);
      return /(?<!\.test)\.tsx?$/.test(entry.name) ? [full] : [];
    });

  test("new Audio()는 안드로이드에 빈 재생 알림을 띄울 수 있어 쓰지 않는다", () => {
    const offenders = sourceFiles(root).filter((file) =>
      /new Audio\(/.test(
        fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ""),
      ),
    );
    expect(offenders).toEqual([]);
  });
});
