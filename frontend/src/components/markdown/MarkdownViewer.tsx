import i18n from "i18n";
import { useState, useCallback, useMemo, useRef, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import style from "./markdown.module.scss";
import {
  createGithubSlugger,
  flattenHeadingText,
} from "./headingSlug";
import {
  buildCanvasSrcDoc,
  CANVAS_IFRAME_SANDBOX,
  DEFAULT_CANVAS_HEIGHT,
  effectiveCanvasHeight,
  injectCanvasSizeReporter,
  isAutoCanvasHeight,
  parseCanvasContent,
  parseFenceLanguage,
  titleFromHtml,
} from "./canvas/canvasModel";
import EmbedFullscreenOverlay from "./canvas/EmbedFullscreenOverlay";
import { FullscreenIcon } from "./canvas/embedIcons";
import { useNearViewport } from "./canvas/useNearViewport";
import { useCanvasAutoHeight } from "./canvas/useCanvasAutoHeight";
import { lockEmbedDoc } from "./canvas/sandboxCsp";
import { preprocessMarkdownForViewer } from "./preprocessMarkdownForViewer";
import { widthFromImgProps } from "./extensions/imageWidth";

// @[이름](id) 멘션 패턴을 React 요소로 변환
const renderMentions = (text: string): (string | JSX.Element)[] => {
  const parts: (string | JSX.Element)[] = [];
  const regex = /@\[([^\]]+)\]\(([^)]+)\)/g;
  let lastIndex = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    parts.push(
      <span key={match.index} className="mention-chip">
        @{match[1]}
      </span>
    );
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts.length > 0 ? parts : [text];
};

// YouTube URL에서 비디오 ID 추출
const extractYouTubeId = (url: string): string | null => {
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

// YouTube 컴포넌트
const YouTubeEmbed = ({ videoId }: { videoId: string }) => (
  <div className={style.youtubeWrapper}>
    <iframe
      src={`https://www.youtube.com/embed/${videoId}`}
      title="YouTube video"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowFullScreen
      loading="lazy"
    />
  </div>
);

/** 뷰어 임베드 공통 틀: 제목 머리줄 + 항상 보이는 전체 보기 버튼 */
const EmbedFrame = ({
  title,
  fullscreenContent,
  embedType,
  children,
}: {
  title: string;
  fullscreenContent: string;
  embedType: "code" | "url";
  children: ReactNode;
}) => {
  const [fullscreen, setFullscreen] = useState(false);
  const close = useCallback(() => setFullscreen(false), []);

  return (
    <>
      <div className={style.htmlEmbedWrapper}>
        <div className={style.embedHeader}>
          <span className={style.embedHeaderTitle} title={title}>
            {title}
          </span>
          <button
            type="button"
            className={style.embedHeaderBtn}
            onClick={() => setFullscreen(true)}
            title={i18n.t("editor:viewer.fullView")}
            aria-label={i18n.t("editor:viewer.fullViewOf", { title })}
          >
            <FullscreenIcon size={16} />
          </button>
        </div>
        {children}
      </div>
      {fullscreen && (
        <EmbedFullscreenOverlay
          embedType={embedType}
          content={fullscreenContent}
          title={title}
          onClose={close}
        />
      )}
    </>
  );
};

// HTML 앱 임베드 컴포넌트
const HtmlAppEmbed = ({
  html,
  height,
}: {
  html: string;
  height?: number;
}) => {
  const title = titleFromHtml(html) || i18n.t("editor:c.canvas");
  const frameRef = useRef<HTMLIFrameElement>(null);
  // 화면 근처에 올 때까지 실행을 미룬다 (srcdoc에는 loading="lazy"가 듣지 않는다).
  const near = useNearViewport(frameRef);
  // 내용에 맞춤(```html-app:auto```): 높이 보고 스크립트를 화면용 srcdoc에만 끼운다.
  const auto = isAutoCanvasHeight(height);
  const frameDoc = useMemo(() => lockEmbedDoc(auto ? injectCanvasSizeReporter(html) : html), [auto, html]);
  const measured = useCanvasAutoHeight(frameRef, auto, frameDoc);
  const shownHeight = auto
    ? measured.height ?? DEFAULT_CANVAS_HEIGHT
    : effectiveCanvasHeight(height);
  return (
    <EmbedFrame title={title} fullscreenContent={html} embedType="code">
      <iframe
        ref={frameRef}
        srcDoc={near ? frameDoc : undefined}
        sandbox={CANVAS_IFRAME_SANDBOX}
        title={title}
        style={{ height: `${shownHeight}px` }}
      />
    </EmbedFrame>
  );
};

function embedHostLabel(url: string): string {
  try {
    return new URL(url).hostname || url;
  } catch {
    return url;
  }
}

// URL 임베드 컴포넌트
const UrlEmbed = ({ url, height }: { url: string; height?: number }) => {
  const title = embedHostLabel(url);
  return (
    <EmbedFrame title={title} fullscreenContent={url} embedType="url">
      <iframe
        src={url}
        sandbox={CANVAS_IFRAME_SANDBOX}
        title={i18n.t("editor:viewer.embedded")}
        loading="lazy"
        style={{ height: `${effectiveCanvasHeight(height)}px` }}
      />
    </EmbedFrame>
  );
};

// 기본 마크다운 컴포넌트
const baseComponents = {
  // ![youtube](URL) / ![embed](URL) / ![embed:HEIGHT](URL) 형식 처리
  img: ({ src, alt, ...props }: any) => {
    if (alt === "youtube" && src) {
      const youtubeId = extractYouTubeId(src);
      if (youtubeId) {
        return <YouTubeEmbed videoId={youtubeId} />;
      }
    }
    // embed 또는 embed:HEIGHT 형식 파싱
    const embedMatch = (alt || "").match(/^embed(?::(\d+))?$/);
    if (embedMatch && src) {
      const height = embedMatch[1] ? parseInt(embedMatch[1], 10) : undefined;
      return <UrlEmbed url={src} height={height} />;
    }
    const { style, width, ...rest } = props;
    const sized = widthFromImgProps({ width, style });
    const styleObj =
      style && typeof style === "object" && !Array.isArray(style)
        ? { ...(style as Record<string, unknown>) }
        : {};
    return (
      <img
        src={src}
        alt={alt}
        {...rest}
        style={{
          ...styleObj,
          maxWidth: "100%",
          height: "auto",
          ...(sized ? { width: sized } : {}),
        }}
      />
    );
  },
  // YouTube 링크를 임베드로 변환
  a: ({ href, children, ...props }: any) => {
    if (href) {
      const youtubeId = extractYouTubeId(href);
      if (youtubeId) {
        return <YouTubeEmbed videoId={youtubeId} />;
      }
    }
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  },
  p: ({ children, ...props }: any) => {
    if (typeof children === "string") {
      const youtubeId = extractYouTubeId(children.trim());
      if (youtubeId) {
        return <YouTubeEmbed videoId={youtubeId} />;
      }
    }
    if (Array.isArray(children) && children.length === 1) {
      if (typeof children[0] === "string") {
        const youtubeId = extractYouTubeId(children[0].trim());
        if (youtubeId) {
          return <YouTubeEmbed videoId={youtubeId} />;
        }
      }
    }
    // 멘션 패턴 처리: @[이름](id)
    const processed = Array.isArray(children)
      ? children.map((child: any) =>
          typeof child === "string" && child.includes("@[")
            ? renderMentions(child)
            : child
        )
      : typeof children === "string" && children.includes("@[")
      ? renderMentions(children)
      : children;
    return <p {...props}>{processed}</p>;
  },
  // pre 태그에서 html-app 코드 블록 감지
  pre: ({ children, ...props }: any) => {
    // children이 code 엘리먼트이고 language-html-app 클래스를 가지면
    // code 컴포넌트가 이미 iframe으로 변환하므로 pre 래핑 제거
    if (
      children?.props?.className?.includes("language-html-app") ||
      children?.props?.className?.includes("language-canvas")
    ) {
      return <>{children}</>;
    }
    return <pre {...props}>{children}</pre>;
  },
  // 제출/열람용: raw HTML·GFM 체크박스는 토글 불가
  input: ({ type, checked, ...props }: any) => {
    if (type === "checkbox") {
      return (
        <input
          {...props}
          type="checkbox"
          checked={!!checked}
          disabled
          readOnly
          onChange={() => {}}
        />
      );
    }
    return <input type={type} {...props} />;
  },
};

const HEADING_TAGS = ["h1", "h2", "h3", "h4", "h5", "h6"] as const;

const headingComponents = (slug: (value: string) => string) =>
  Object.fromEntries(
    HEADING_TAGS.map((Tag) => [
      Tag,
      ({ children, ...props }: any) => {
        const id = props.id || slug(flattenHeadingText(children));
        return (
          <Tag {...props} id={id}>
            {children}
          </Tag>
        );
      },
    ])
  );

export type Props = {
  content: string;
  className?: string;
  /**
   * true면 ```html-app``` / ```canvas``` 블록을 스크립트 실행 iframe으로 복원.
   * 응답자 작성 본문에는 false (기본) — 저장 XSS 방지.
   */
  allowHtmlApp?: boolean;
  /**
   * true면 코드 밖 HTML 태그를 이스케이프한다 (챗봇 답변).
   * 문서 본문은 false — 에디터 HTML·콜아웃을 유지한다.
   */
  escapeRawHtml?: boolean;
  /**
   * false면 단일 물결표(~)를 취소선으로 보지 않는다. ~~취소~~는 그대로다.
   * 기본값은 false: "3일~5일, 7일~9일" 같은 날짜·기온 범위가 취소선이 되지 않게 한다.
   * 편집기는 취소선을 ~~로 저장하므로 끄더라도 잃는 서식이 없다.
   */
  singleTilde?: boolean;
};

const MarkdownViewer = ({
  content,
  className,
  allowHtmlApp = false,
  escapeRawHtml = false,
  singleTilde = false,
}: Props) => {
  const sanitizedContent = useMemo(
    () => preprocessMarkdownForViewer(content, { escapeRawHtml }),
    [content, escapeRawHtml]
  );

  const components = useMemo(
    () => ({
      ...baseComponents,
      ...headingComponents(createGithubSlugger()),
      // html-app 블록을 iframe으로 바꾸지 않을 때는 코드 블록 그대로(pre 틀을 지키며) 보인다.
      ...(allowHtmlApp
        ? {}
        : { pre: ({ children, ...props }: any) => <pre {...props}>{children}</pre> }),
      code: ({ className, children, ...props }: any) => {
        const fence = parseFenceLanguage(className);
        if (fence && allowHtmlApp) {
          const raw = String(children).replace(/\n$/, "");
          const html = buildCanvasSrcDoc(parseCanvasContent(raw));
          return <HtmlAppEmbed html={html} height={fence.height} />;
        }
        return (
          <code className={className} {...props}>
            {children}
          </code>
        );
      },
    }),
    [sanitizedContent, allowHtmlApp]
  );

  return (
    <div className={`${style.markdown} ${className || ""}`}>
      <ReactMarkdown
        remarkPlugins={[[remarkGfm, { singleTilde }], remarkMath]}
        rehypePlugins={[rehypeRaw, rehypeKatex] as any}
        components={components}
      >
        {sanitizedContent}
      </ReactMarkdown>
    </div>
  );
};

export default MarkdownViewer;
