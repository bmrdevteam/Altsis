import audioURL from "assets/audio/notification-a.mp3";

/**
 * 알림·채팅이 화면을 보는 동안 도착했을 때 내는 소리. 앱에서 소리는 여기서만 낸다.
 *
 * <audio>(new Audio)를 쓰지 않는다: 안드로이드 Chrome은 <audio> 재생을 음악처럼 다뤄
 * 알림 창에 내용 없이 앱 이름만 있는 재생 알림을 띄울 수 있다.
 * Web Audio 소리에는 안드로이드 Chrome이 재생 알림을 만들지 않는다.
 *
 * 펼치면 「탭하여 이 앱의 URL 복사하기」가 나오는 「Altsis Next」 알림은 소리와 관계없다.
 * 설치한 웹앱을 여는 동안 Chrome이 스스로 띄우는 것이다(documentation/user-guide/notifications.md).
 */

/** 이 시간 안에 소리를 켤 수 없으면(자동 재생 막힘) 내지 않는다. 한참 뒤에 뒤늦게 울리지 않게. */
export const RESUME_LIMIT_MS = 1000;

type TSoundDocument = Pick<
  Document,
  "visibilityState" | "addEventListener" | "removeEventListener"
>;

export type TNotificationSoundOptions = {
  createContext: () => AudioContext | null;
  loadBytes: () => Promise<ArrayBuffer>;
  documentRef: TSoundDocument;
};

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * @returns 소리를 내는 함수. 냈으면 true, 내지 않았으면 false로 끝나고 실패해도 던지지 않는다.
 */
export function createNotificationSound({
  createContext,
  loadBytes,
  documentRef,
}: TNotificationSoundOptions): () => Promise<boolean> {
  let context: AudioContext | null = null;
  let sound: AudioBuffer | null = null;
  /** 준비 중이거나 울리는 중. 알림과 채팅이 함께 와도 한 번만 울린다. */
  let busy = false;

  const isVisible = () => documentRef.visibilityState === "visible";

  /** 쉬는 동안 오디오 장치를 잡고 있지 않게 재운다. */
  const rest = async () => {
    try {
      await context?.suspend();
    } finally {
      busy = false;
    }
  };

  const wake = async (target: AudioContext) => {
    // 자동 재생이 막혀 있으면 resume()은 사용자가 화면을 누를 때까지 끝나지 않는다
    await Promise.race([target.resume(), wait(RESUME_LIMIT_MS)]);
    return target.state === "running";
  };

  const start = (target: AudioContext, buffer: AudioBuffer) => {
    const source = target.createBufferSource();
    source.buffer = buffer;
    source.connect(target.destination);

    const stopWhenHidden = () => {
      if (!isVisible()) source.stop();
    };
    source.onended = () => {
      documentRef.removeEventListener("visibilitychange", stopWhenHidden);
      source.disconnect();
      // 재우지 못해도 다음 소리를 내는 데는 지장이 없다
      rest().catch(() => undefined);
    };
    documentRef.addEventListener("visibilitychange", stopWhenHidden);
    source.start();
  };

  return async () => {
    if (busy || !isVisible()) return false;
    busy = true;
    try {
      context ??= createContext();
      if (!context) {
        busy = false;
        return false;
      }
      sound ??= await context.decodeAudioData(await loadBytes());
      // 준비하는 사이에 화면을 떠났으면 내지 않는다
      if ((await wake(context)) && isVisible()) {
        start(context, sound);
        return true;
      }
    } catch {
      // 소리 파일을 받지 못했거나 브라우저가 막았다. 알림 자체는 화면에 그대로 보인다.
    }
    await rest().catch(() => undefined);
    return false;
  };
}

/** 알림 소리를 낸다. 화면을 보고 있지 않으면 내지 않는다(그때는 웹 푸시가 알린다). */
export const playNotificationSound = createNotificationSound({
  createContext: () =>
    typeof AudioContext === "undefined" ? null : new AudioContext(),
  loadBytes: async () => {
    const response = await fetch(audioURL);
    if (!response.ok) throw new Error(`notification sound ${response.status}`);
    return response.arrayBuffer();
  },
  documentRef: document,
});
