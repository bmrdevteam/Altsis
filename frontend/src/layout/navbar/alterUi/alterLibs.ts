/**
 * Alter 웹 앱 라이브러리(설계: 「Alter 웹 앱 라이브러리·자료 API 설계」 방식 A).
 *
 * 앱은 바깥 CDN을 부르지 못한다(막힌 창 CSP). 대신 검증해 판을 고정한 라이브러리를 Altsis 정적 경로
 * (public/alter-lib/)에 두고, 앱은 주소 없이 이름만 쓴다:
 *   <script data-alter-lib="katex"></script>   <link data-alter-lib="app">
 * 실행하기 직전에 학교 화면이 같은 출처에서 그 파일을 읽어 문서 안에 그대로 넣는다(인라인).
 * 그래서 막는 규칙(CSP)은 바꾸지 않는다: 앱 창은 여전히 어떤 주소도 부르지 못한다.
 * 이름 목록은 alterLibs.json 한 곳이고, 서버(backend/src/alter/core/webLibs.js)가 같은 목록을 모델에게 알린다.
 */
import { useEffect, useState } from "react";
import LIBS from "./alterLibs.json";

type TLibFile = { path: string; kind: "style" | "script"; from?: string };
const libs = LIBS as Record<string, { files: TLibFile[] }>;

export const ALTER_LIB_NAMES = Object.keys(libs);
export const alterLibRoot = () => `${process.env.PUBLIC_URL || ""}/alter-lib/`;

// <script data-alter-lib="이름"></script> 또는 <link data-alter-lib="이름"> (속성 순서·따옴표는 자유)
const LIB_TAG = /<(script|link)\b[^>]*?\bdata-alter-lib\s*=\s*["']?([\w-]+)["']?[^>]*>(?:\s*<\/script\s*>)?/gi;

/** 문서가 부르는 라이브러리 이름(나온 순서, 겹치지 않게). */
export const alterLibsIn = (html: string) => {
  const names: string[] = [];
  const text = String(html || "");
  const tag = new RegExp(LIB_TAG.source, "gi");
  let match = tag.exec(text);
  while (match) {
    if (!names.includes(match[2])) names.push(match[2]);
    match = tag.exec(text);
  }
  return names;
};

export const hasAlterLibs = (html: string) => alterLibsIn(html).length > 0;

type TLoad = (url: string) => Promise<string>;

const fetchText: TLoad = async (url) => {
  const res = await fetch(url, { credentials: "omit" });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.text();
};

const cache = new Map<string, Promise<string>>();
const loadOnce = (url: string, load: TLoad) => {
  let hit = cache.get(url);
  if (!hit) {
    hit = load(url).catch((err) => {
      cache.delete(url);
      throw err;
    });
    cache.set(url, hit);
  }
  return hit;
};

/** 테스트용: 읽어 둔 파일을 비운다. */
export const resetAlterLibCacheForTest = () => cache.clear();

// 문서 안에 넣은 글이 스크립트·스타일 태그를 끝내지 않게 한다.
const safeInline = (text: string, tag: "script" | "style") => text.replace(new RegExp(`</(${tag})`, "gi"), "<\\/$1");

const errorScript = (message: string) => `<script>console.error(${JSON.stringify(message)});</script>`;

const inlineLib = async (name: string, load: TLoad) => {
  const lib = libs[name];
  if (!lib) return errorScript(`Altsis 라이브러리 「${name}」는 없습니다. 쓸 수 있는 것: ${ALTER_LIB_NAMES.join(", ")}`);
  const parts = await Promise.all(
    lib.files.map(async (file) => {
      try {
        const text = await loadOnce(alterLibRoot() + file.path, load);
        return file.kind === "style" ? `<style>${safeInline(text, "style")}</style>` : `<script>${safeInline(text, "script")}</script>`;
      } catch {
        return errorScript(`Altsis 라이브러리 「${name}」를 불러오지 못했습니다.`);
      }
    }),
  );
  return parts.join("\n");
};

/** 라이브러리 태그를 파일 내용으로 바꾼다. 같은 라이브러리는 처음 한 번만 넣는다. 태그가 없으면 그대로 돌려준다. */
export const resolveAlterLibs = async (html: string, load: TLoad = fetchText) => {
  const source = String(html || "");
  const names = alterLibsIn(source);
  if (!names.length) return source;
  const inlined = new Map(await Promise.all(names.map(async (name) => [name, await inlineLib(name, load)] as const)));
  const placed = new Set<string>();
  return source.replace(LIB_TAG, (_tag, _kind, name: string) => {
    if (placed.has(name)) return "";
    placed.add(name);
    return inlined.get(name) || "";
  });
};

/**
 * 실행할 문서: 라이브러리 태그가 없으면 바로 그 문서를, 있으면 파일을 넣은 문서를 돌려준다(넣는 동안 null).
 * 실행 창(WebDocFrame)·미리보기 뜨기(WebDocPreview)·HTML 받기가 모두 이 문서를 쓴다.
 */
export const useAlterLibs = (html: string): string | null => {
  const needs = hasAlterLibs(html);
  const [resolved, setResolved] = useState<{ from: string; html: string } | null>(null);
  useEffect(() => {
    if (!needs) return undefined;
    let live = true;
    resolveAlterLibs(html).then((next) => {
      if (live) setResolved({ from: html, html: next });
    });
    return () => {
      live = false;
    };
  }, [html, needs]);
  if (!needs) return html;
  return resolved?.from === html ? resolved.html : null;
};
