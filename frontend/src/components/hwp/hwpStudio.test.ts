import { studioUrl } from "./hwpStudio";

const touch = (coarse: boolean) => {
  window.matchMedia = ((query: string) => ({ matches: coarse && query === "(pointer: coarse)" })) as unknown as typeof window.matchMedia;
};

test("손가락으로 쓰는 기기에서만 편집기의 휴대폰 고침을 켠다", () => {
  touch(true);
  expect(studioUrl("ko")).toMatch(/lang=ko&host=ieum-mobile$/);
  touch(false);
  expect(studioUrl("en")).toMatch(/lang=en$/);
});
