// 예전 게시글 보기(MarkdownViewer)와 같은 react-markdown 설정으로 HTML을 만든다.
// 보기 비교 시험(viewerParity.test.tsx)이 node로 따로 돌린다. jest는 이 ESM 패키지를 바로 못 읽는다.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeRaw from "rehype-raw";
import rehypeKatex from "rehype-katex";
import { readFileSync } from "fs";
const md = readFileSync(0, "utf8");
process.stdout.write(renderToStaticMarkup(createElement(ReactMarkdown, {
  remarkPlugins: [[remarkGfm, { singleTilde: false }], remarkMath],
  rehypePlugins: [rehypeRaw, rehypeKatex],
}, md)));
