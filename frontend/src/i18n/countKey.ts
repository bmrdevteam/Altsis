/**
 * 수가 끼는 문구의 사전 키 고르기. 영어는 1일 때 단수라 `…One`/`…Many` 두 키로 가른다
 * (한국어는 두 키가 같은 글자 — i18n/pluralKeys.test.ts가 지킨다).
 * 「N개 중 M개」처럼 수가 둘이면 명사에 걸리는 수를 넘긴다.
 */
export const countKey = <B extends string>(base: B, count: unknown) => `${base}${Number(count) === 1 ? "One" : "Many"}` as `${B}One` | `${B}Many`;
