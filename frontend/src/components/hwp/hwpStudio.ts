import { HWP_LIB } from "./hwpLib";

/** 편집기가 iframe 안에 둔 손잡이. 구현은 frontend/hwp/build/src/plugin.mjs */
export type THwpStudio = {
  /** 연다. 비밀번호가 걸렸거나 배포용인 문서는 HWP_PROTECTED로 거절한다. */
  open: (bytes: Uint8Array, name: string) => Promise<{ pageCount: number }>;
  /** 지금 문서. 칸이 사라지는 순간에도 넘길 수 있게 곧바로 끝난다. */
  read: () => { bytes: Uint8Array; text: string };
  text: () => string;
  onEdit: (listener: () => void) => () => void;
  onHostKeys: (keys: { KeyS?: () => void; KeyP?: () => void }) => void;
  theme: (mode: "light" | "dark", colors: Record<string, string>) => void;
  /** 편집기의 명령(edit:undo …). 지금 할 수 없는 것이면 ok가 false다 */
  run: (id: string) => { ok: boolean } | undefined;
};

type TStudioWindow = Window & {
  altsisHwp?: THwpStudio;
  rhwpStudio?: { altsis?: { ready: () => Promise<void>; plugin: (id: string) => Promise<unknown> } };
};

/** 손가락으로 쓰는 기기에서는 이음오피스의 휴대폰 고침을 켠다: 화면 자판이 떠도 글 쓰던 자리가 보이고, 글자를 더 빨리 넣는다 */
const PHONE = "&host=ieum-mobile";

export const studioUrl = (language: string) =>
  `${HWP_LIB}/studio/index.html?chrome=embed&renderer=canvas2d&lang=${language.startsWith("en") ? "en" : "ko"}${window.matchMedia?.("(pointer: coarse)").matches ? PHONE : ""}`;

/** 편집기의 자리마다 쓰는 Altsis의 색 */
const COLORS = {
  ground: "--background-color",
  soft: "--background-color-2",
  line: "--border-color",
  text: "--text-color-1",
  quiet: "--accent-3",
  hover: "--background-hover-color",
  picked: "--primary-background-color",
  main: "--primary-color",
};
export const studioColors = (host: Element): Record<string, string> => {
  const colors = getComputedStyle(host);
  return Object.fromEntries(Object.entries(COLORS).map(([name, variable]) => [name, colors.getPropertyValue(variable).trim()]));
};

/** 저장할 파일을 받는다. 엔진이 쓴 파일이 온전하지 않으면 저장하지 않고 알린다. */
export const readStudio = (studio: THwpStudio): { bytes: Uint8Array; text: string } => {
  try {
    return studio.read();
  } catch (error) {
    console.error(error);
    throw Object.assign(new Error("HWP_NOT_SAVED"), { response: { data: { message: "HWP_NOT_SAVED" } } });
  }
};

const WAIT_MS = 60_000;
const STEP_MS = 30;

/** 편집기가 다 뜨면 손잡이를 준다. iframe의 load는 엔진보다 먼저 오므로 손잡이가 생기는지 본다. */
export const startStudio = async (frame: HTMLIFrameElement): Promise<THwpStudio> => {
  const until = Date.now() + WAIT_MS;
  for (;;) {
    const studio = (frame.contentWindow as TStudioWindow | null)?.rhwpStudio?.altsis;
    if (studio) {
      await studio.ready();
      await studio.plugin("ieum-agent");
      const handle = (frame.contentWindow as TStudioWindow | null)?.altsisHwp;
      if (!handle) throw new Error("HWP_STUDIO");
      return handle;
    }
    if (!frame.isConnected || Date.now() > until) throw new Error("HWP_STUDIO");
    await new Promise((resolve) => {
      window.setTimeout(resolve, STEP_MS);
    });
  }
};
