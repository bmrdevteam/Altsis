import "react";

declare module "react" {
  interface HTMLAttributes<T> {
    placeholder?: string;
  }
}

declare global {
  /** index.tsx가 getter로 둔다 — 읽을 때의 화면 언어 */
  var SUCCESS_MESSAGE: string;
}
export {};
