/**
 * 입력 칸 하나에 이어 쓴 글은 되돌리기 한 걸음으로 남긴다.
 * 옆 칸의 입력은 글자마다 저장소에 들어오므로, 그대로 두면 되돌리기가 한 글자씩 돌아간다.
 */
let writing: EventTarget | null = null; // 지금 글자가 들어온 입력 칸
let stepOwner: EventTarget | null = null; // 마지막 걸음을 남긴 입력 칸

const NOT_TYPED = ["checkbox", "radio", "file", "button"];

/** 이어 쓰기를 끝낸다. 다음에 쓰는 글은 새 걸음이다. */
export const endTyping = () => {
  stepOwner = null;
};

/** 편집 화면의 맨 바깥에 단다. 입력 칸의 처리보다 먼저(capture) 어느 칸인지 적고, 처리가 끝나면 지운다. */
export const typingProps = {
  onChangeCapture: ({ target }: { target: EventTarget }) => {
    const typed = (target instanceof HTMLInputElement && !NOT_TYPED.includes(target.type)) || target instanceof HTMLTextAreaElement;
    writing = typed ? target : null;
  },
  onChange: () => {
    writing = null;
  },
  onBlurCapture: endTyping,
};

/** 걸음 하나를 남긴다. 같은 칸에 이어 쓴 것이면 앞 걸음을 바꾼다. 남긴 것이 없으면 false. */
export function recordStep(history: string[], snapshot: string, max: number): boolean {
  if (snapshot === history[history.length - 1]) return false;
  const continued = writing !== null && writing === stepOwner && history.length > 1;
  stepOwner = writing;
  if (continued) history.pop();
  if (snapshot === history[history.length - 1]) {
    endTyping(); // 쓴 것을 다 지워 처음으로 돌아왔다
    return true;
  }
  history.push(snapshot);
  if (history.length > max) history.shift();
  return true;
}
