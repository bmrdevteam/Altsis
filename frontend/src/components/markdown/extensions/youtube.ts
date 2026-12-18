/**
 * 마크다운 직렬화 유틸리티
 *
 * YouTube: ![youtube](URL) ↔ TipTap YouTube 노드
 * HTML 임베드: ```canvas``` / ```html-app``` / ![embed](URL) ↔ TipTap HtmlEmbed 노드
 *
 * html: false 모드에서 동작:
 * - 전처리(HTML 삽입) 대신 에디터 초기화 후 노드 변환 방식 사용
 * - 후처리(HTML → 마크다운)는 동일하게 유지
 */

import type { Editor } from "@tiptap/react";
import type { EditorView } from "@tiptap/pm/view";
import type { Node as PMNode } from "@tiptap/pm/model";
import { safeAtob } from "./htmlEmbed";
import {
  parseCanvasContent,
  serializeCodeEmbed,
  attrsFromPayload,
  parseFenceHeight,
} from "../canvas/canvasModel";

/** replaceWith 전 from/to가 현재 doc 범위 안인지 확인 */
const isValidReplaceRange = (
  doc: PMNode,
  from: number,
  to: number
): boolean => {
  const size = doc.content.size;
  return Number.isInteger(from) && Number.isInteger(to) && from >= 0 && to >= from && to <= size;
};

// YouTube URL에서 비디오 ID 추출
export const extractYouTubeId = (url: string): string | null => {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
};

/**
 * TipTap 3는 뷰가 없으면 editor.view가 undefined가 아니라 throw 한다.
 */
export const getEditorView = (editor: Editor): EditorView | null => {
  if (editor.isDestroyed) return null;
  try {
    return editor.view;
  } catch {
    return null;
  }
};

/**
 * 에디터 초기화 후 특수 노드 변환
 *
 * tiptap-markdown(html: false)이 마크다운을 파싱하면:
 * - ![youtube](URL) → Image 노드 (alt="youtube", src=URL)
 * - ![embed](URL) → Image 노드 (alt="embed", src=URL)
 * - ```html-app``` / ```canvas``` → CodeBlock 노드 (language="html-app"|"canvas")
 *
 * 이 함수는 해당 노드들을 실제 YouTube/HtmlEmbed 노드로 변환합니다.
 */
export const transformSpecialNodes = (editor: Editor): void => {
  const view = getEditorView(editor);
  if (!view) return;

  try {
    const { doc, schema } = editor.state;
    const youtubeType = schema.nodes.youtube;
    const htmlEmbedType = schema.nodes.htmlEmbed;
    const mathInlineType = schema.nodes.mathInline;
    const mathBlockType = schema.nodes.mathBlock;

    type Transform = {
      from: number;
      to: number;
      node: PMNode;
    };

    const transforms: Transform[] = [];

    doc.descendants((node, pos) => {
    // ![youtube](URL) → YouTube 노드
    if (
      youtubeType &&
      node.type.name === "image" &&
      node.attrs.alt === "youtube" &&
      node.attrs.src
    ) {
      const videoId = extractYouTubeId(node.attrs.src);
      if (videoId) {
        transforms.push({
          from: pos,
          to: pos + node.nodeSize,
          node: youtubeType.create({
            src: `https://www.youtube.com/watch?v=${videoId}`,
          }),
        });
      }
    }

    // ![embed](URL) 또는 ![embed:HEIGHT](URL) → HtmlEmbed 노드
    if (
      htmlEmbedType &&
      node.type.name === "image" &&
      node.attrs.src
    ) {
      const embedMatch = (node.attrs.alt || "").match(
        /^embed(?::(\d+))?$/
      );
      if (embedMatch) {
        const height = embedMatch[1] ? parseInt(embedMatch[1], 10) : 0;
        transforms.push({
          from: pos,
          to: pos + node.nodeSize,
          node: htmlEmbedType.create({
            embedType: "url",
            content: node.attrs.src,
            height,
          }),
        });
      }
    }

    // ```html-app / ```canvas 또는 :HEIGHT → HtmlEmbed 노드
    if (
      htmlEmbedType &&
      node.type.name === "codeBlock"
    ) {
      const langMatch = (node.attrs.language || "").match(
        /^(html-app|canvas)(?::(\d+|auto))?$/
      );
      if (langMatch) {
        const height = parseFenceHeight(langMatch[2]);
        const payload = parseCanvasContent(node.textContent);
        transforms.push({
          from: pos,
          to: pos + node.nodeSize,
          node: htmlEmbedType.create(
            attrsFromPayload(payload, height)
          ),
        });
      }
    }

    // $$...$$ 블록 수식 → MathBlock 노드 (paragraph 내 텍스트)
    if (
      mathBlockType &&
      node.type.name === "paragraph" &&
      node.textContent.trim().startsWith("$$") &&
      node.textContent.trim().endsWith("$$") &&
      !node.textContent.trim().slice(2, -2).includes("$$")
    ) {
      const latex = node.textContent.trim().slice(2, -2).trim();
      if (latex) {
        transforms.push({
          from: pos,
          to: pos + node.nodeSize,
          node: mathBlockType.create({ latex }),
        });
        return false; // 하위 텍스트는 인라인 변환 스킵
      }
    }

    // $...$ 인라인 수식 → MathInline 노드 (텍스트 노드 단위)
    if (
      mathInlineType &&
      node.isText &&
      node.text &&
      // 인라인 코드 안의 $...$는 수식이 아니다.
      !node.marks.some((m) => m.type.name === "code")
    ) {
      const text = node.text;
      const inlineMathRe = /\$([^$\n]+?)\$/g;
      let match: RegExpExecArray | null;
      while ((match = inlineMathRe.exec(text)) !== null) {
        const start = match.index;
        const end = start + match[0].length;
        // $$...$$ 블록 구분자와 겹치면 스킵
        if (text[start - 1] === "$" || text[end] === "$") continue;
        const latex = match[1].trim();
        if (!latex) continue;
        transforms.push({
          from: pos + start,
          to: pos + end,
          node: mathInlineType.create({ latex }),
        });
      }
    }
    });

    if (transforms.length === 0) return;

    // 높은 from부터 적용해 앞쪽 위치가 밀리지 않게 함
    transforms.sort((a, b) => b.from - a.from || b.to - a.to);

    const tr = editor.state.tr;
    let applied = 0;

    for (const t of transforms) {
      // 이전 replace로 doc가 바뀌었을 수 있으므로 mapping으로 위치 보정
      const from = tr.mapping.map(t.from, -1);
      const to = tr.mapping.map(t.to, 1);

      if (!isValidReplaceRange(tr.doc, from, to)) continue;

      try {
        tr.replaceWith(from, to, t.node);
        applied += 1;
      } catch {
        // 개별 변환 실패 시 나머지는 계속 시도
        continue;
      }
    }

    if (applied > 0 && !editor.isDestroyed) {
      const mountedView = getEditorView(editor);
      if (!mountedView) return;
      tr.setMeta("addToHistory", false); // 변환 이력에 추가하지 않음
      mountedView.dispatch(tr);
    }
  } catch (err) {
    console.warn("[transformSpecialNodes] skipped due to error:", err);
  }
};

/**
 * 에디터 → 마크다운 저장 시 후처리
 * TipTap 노드의 HTML 출력을 마크다운 형식으로 복원
 */
export const postprocessMarkdown = (md: string): string => {
  let result = md;

  // YouTube: <div data-youtube-video>...</div> → ![youtube](URL)
  result = result.replace(
    /<div data-youtube-video[^>]*>.*?<iframe[^>]*src="https?:\/\/www\.youtube(?:-nocookie)?\.com\/embed\/([a-zA-Z0-9_-]{11})[^"]*"[^>]*>.*?<\/iframe>.*?<\/div>/gs,
    (_match, videoId: string) => {
      return `![youtube](https://www.youtube.com/watch?v=${videoId})`;
    }
  );

  // YouTube: iframe만 있는 경우
  result = result.replace(
    /<iframe[^>]*src="https?:\/\/www\.youtube(?:-nocookie)?\.com\/embed\/([a-zA-Z0-9_-]{11})[^"]*"[^>]*><\/iframe>/g,
    (_match, videoId: string) => {
      return `![youtube](https://www.youtube.com/watch?v=${videoId})`;
    }
  );

  // HTML 임베드: <div data-html-embed ...> → markdown (height 포함)
  result = result.replace(
    /<div data-html-embed[^>]*><\/div>/g,
    (match) => {
      const typeMatch = match.match(/data-embed-type="(\w+)"/);
      const contentMatch = match.match(/data-embed-content="([^"]*)"/);
      const heightMatch = match.match(/data-embed-height="(\d+)"/);

      if (!typeMatch || !contentMatch) return match;

      const embedType = typeMatch[1];
      const encodedContent = contentMatch[1];
      const heightSuffix = heightMatch ? `:${heightMatch[1]}` : "";

      if (embedType === "code") {
        const decoded = safeAtob(encodedContent);
        const height = heightMatch ? parseInt(heightMatch[1], 10) : 0;
        return serializeCodeEmbed(parseCanvasContent(decoded), height);
      } else {
        return `![embed${heightSuffix}](${encodedContent})`;
      }
    }
  );

  result = unescapeCalloutMarkers(result);

  return result;
};

/**
 * 인용문 첫머리의 콜아웃 표시(> [!NOTE] 등)는 저장할 때 대괄호가 이스케이프되어
 * 게시글 보기에서 상자로 보이지 않게 된다. 표시 자리만 원래대로 돌린다.
 */
export const unescapeCalloutMarkers = (md: string): string =>
  md.replace(
    /(^|\n)((?:>[ \t]?)+[ \t]*)\\\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\\\]/gi,
    (_m, prefix: string, quote: string, type: string) =>
      `${prefix}${quote}[!${type}]`
  );

