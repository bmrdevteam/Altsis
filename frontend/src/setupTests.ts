// 컴포넌트 시험 준비(#876). CRA가 시험마다 먼저 읽는다.
import "@testing-library/jest-dom";
import { TextDecoder, TextEncoder } from "util";
// 화면 문구 사전. 시험의 기본 언어는 한국어다(화면 시험이 한국어 문구를 본다).
import "./i18n";

// jsdom에 없는 것들. 화면 코드가 부르기만 하므로 빈 동작으로 둔다.
if (typeof (global as any).TextEncoder === "undefined") (global as any).TextEncoder = TextEncoder;
if (typeof (global as any).TextDecoder === "undefined") (global as any).TextDecoder = TextDecoder;
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
if (!Element.prototype.scrollTo) (Element.prototype as any).scrollTo = () => {};
if (typeof window.matchMedia !== "function") {
  (window as any).matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });
}
if (typeof (window as any).ResizeObserver === "undefined") {
  (window as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
if (typeof URL.createObjectURL !== "function") (URL as any).createObjectURL = () => "blob:test";
if (typeof URL.revokeObjectURL !== "function") (URL as any).revokeObjectURL = () => {};
