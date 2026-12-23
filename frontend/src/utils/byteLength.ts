/**
 * 글의 UTF-8 바이트 수(#2549). 기록·평가 칸 아래 「N bytes」가 같이 쓴다.
 * 예전에는 encodeURIComponent(글).length로 세어 한글 한 자가 9, 빈칸·괄호가 3으로 셈해졌다.
 */
const encoder = new TextEncoder();

export const byteLength = (text: unknown): number =>
  text == null ? 0 : encoder.encode(String(text)).length;
