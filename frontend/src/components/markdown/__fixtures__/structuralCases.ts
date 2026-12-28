/**
 * 편집기 스키마가 만들 수 있는 문서 조각 견본(#왕복 계약).
 *
 * structuralRoundTrip.test.ts가 견본마다 「문서 → 저장 문자열 → 다시 연 문서」를 돌려
 * 처음 문서와 같은지 본다. 편집기에 노드·서식·속성을 더하면 여기에 견본을 함께 더한다.
 * 값은 도구 모음이 실제로 넣는 모양을 쓴다(줄 간격은 숫자, 그림 너비는 "320px", 글꼴은 전체 묶음).
 */
type Json = Record<string, unknown>;

const text = (value: string, marks?: Json[]): Json =>
  marks ? { type: "text", text: value, marks } : { type: "text", text: value };

const paragraph = (content: Json[] = [], attrs?: Json): Json => ({
  type: "paragraph",
  ...(attrs ? { attrs } : {}),
  ...(content.length ? { content } : {}),
});

const heading = (level: number, content: Json[], attrs: Json = {}): Json => ({
  type: "heading",
  attrs: { level, ...attrs },
  content,
});

const item = (content: Json[], type = "listItem", attrs?: Json): Json => ({
  type,
  ...(attrs ? { attrs } : {}),
  content,
});

const list = (type: string, items: Json[], attrs?: Json): Json => ({
  type,
  ...(attrs ? { attrs } : {}),
  content: items,
});

const cell = (content: Json[], attrs: Json = {}, type = "tableCell"): Json => ({
  type,
  attrs,
  content,
});

const row = (cells: Json[]): Json => ({ type: "tableRow", content: cells });
const table = (rows: Json[]): Json => ({ type: "table", content: rows });

const bold = { type: "bold" };
const italic = { type: "italic" };
const underline = { type: "underline" };
const strike = { type: "strike" };
const code = { type: "code" };
const style = (attrs: Json) => ({ type: "textStyle", attrs });
const link = (href: string) => ({ type: "link", attrs: { href } });
const highlight = (color: string | null) => ({ type: "highlight", attrs: { color } });
const hardBreak = { type: "hardBreak" };

const MYEONGJO = "'Nanum Myeongjo', serif";

export type StructuralCase = { name: string; content: Json[] };

export const structuralCases: StructuralCase[] = [
  // ── 글자 서식 ──
  { name: "굵게·기울임·밑줄·취소선", content: [paragraph([text("가", [bold]), text("나", [italic]), text("다", [underline]), text("라", [strike])])] },
  { name: "굵은 기울임 겹침", content: [paragraph([text("겹침", [bold, italic])])] },
  { name: "글자색", content: [paragraph([text("색", [style({ color: "#e03131" })])])] },
  { name: "글자 크기만", content: [paragraph([text("크기", [style({ fontSize: "20px" })])])] },
  { name: "글꼴만", content: [paragraph([text("글꼴", [style({ fontFamily: MYEONGJO })])])] },
  { name: "색·크기·글꼴 함께", content: [paragraph([text("모두", [style({ color: "#e03131", fontSize: "20px", fontFamily: MYEONGJO })])])] },
  { name: "굵은 색 글자", content: [paragraph([text("겹침", [bold, style({ color: "#e03131", fontSize: "20px" })])])] },
  { name: "형광펜(색 있음)", content: [paragraph([text("형광", [highlight("#ffec99")])])] },
  { name: "인라인 코드 안 특수문자", content: [paragraph([text("a*b <c> `d`", [code])])] },
  { name: "링크", content: [paragraph([text("누리집", [link("https://example.com/a?b=1&c=2")])])] },
  { name: "괄호가 든 링크 주소", content: [paragraph([text("문서", [link("https://example.com/a_(b)")])])] },
  { name: "색 있는 링크", content: [paragraph([text("누리집", [link("https://example.com"), style({ color: "#e03131" })])])] },

  // ── 글자 그대로 남아야 하는 것 ──
  { name: "연속 공백", content: [paragraph([text("가   나")])] },
  { name: "문단 앞 공백", content: [paragraph([text("   들여쓴 글")])] },
  { name: "문단 앞 공백 네 칸", content: [paragraph([text("    코드가 아닌 글")])] },
  { name: "문단 끝 공백", content: [paragraph([text("끝 공백  ")]), paragraph([text("다음")])] },
  { name: "줄바꿈 뒤 공백", content: [paragraph([text("첫째"), hardBreak, text("  둘째")])] },
  { name: "병합 토큰", content: [paragraph([text("{{#sheet 학생명단}}")]), paragraph([text("{{이름}} 학부모님께  {{상담일}}")])] },
  { name: "줄바꿈 없는 공백을 직접 쓴 글", content: [paragraph([text("10\u00a0kg")])] },
  { name: "마크다운 기호 * _ # | ~ `", content: [paragraph([text("2*3*4 a_b_c #태그 a|b ~물결~ `틱`")])] },
  { name: "꺾쇠와 태그 모양 글자", content: [paragraph([text("<b>태그</b> a < b > c <3")])] },
  { name: "HTML 엔티티 모양 글자", content: [paragraph([text("A&B &amp; &lt; &#39; &nbsp;")])] },
  { name: "역슬래시", content: [paragraph([text("C:\\Users\\선생님 \\* \\n")])] },
  { name: "달러 기호 두 개 사이 글자", content: [paragraph([text("입장료 $5, 점심 $6")])] },
  { name: "달러 기호와 수식이 함께", content: [paragraph([text("값 $5 "), { type: "mathInline", attrs: { latex: "x^2" } }, text(" 값 $6")])] },
  { name: "수식 모양 글자", content: [paragraph([text("$x^2$ 라고 쓰면 수식이 된다")])] },
  { name: "달러 두 개로 감싼 문단", content: [paragraph([text("$$ 특가 $$")])] },
  { name: "정렬 문단 안 달러 기호", content: [paragraph([text("입장료 $5, 점심 $6")], { textAlign: "center" })] },
  { name: "제목 안 달러 기호", content: [heading(2, [text("$5 와 $6")])] },
  { name: "멘션 모양 글자", content: [paragraph([text("@[이름](아이디) 처럼 쓴 글")])] },
  { name: "문단 첫 글자가 기호", content: [paragraph([text("1. 목록이 아님")]), paragraph([text("- 목록이 아님")]), paragraph([text("# 제목이 아님")]), paragraph([text("> 인용이 아님")]), paragraph([text("+ 더하기")]), paragraph([text("1) 번호")])] },
  { name: "주소를 그대로 쓴 글", content: [paragraph([text("https://example.com/a_b 로 오세요")])] },
  { name: "그림 문법 모양 글자", content: [paragraph([text("![그림](주소) [글](주소)")])] },

  // ── 문단 ──
  { name: "가운데·오른쪽·양쪽 정렬", content: [paragraph([text("가운데")], { textAlign: "center" }), paragraph([text("오른쪽")], { textAlign: "right" }), paragraph([text("양쪽")], { textAlign: "justify" })] },
  { name: "들여쓰기", content: [paragraph([text("들여")], { indent: 2 })] },
  { name: "줄 간격", content: [paragraph([text("줄간격")], { lineHeight: 2 })] },
  { name: "정렬·들여쓰기·줄 간격 함께", content: [paragraph([text("모두")], { textAlign: "center", indent: 1, lineHeight: 1.5 })] },
  { name: "정렬 문단 안 굵게", content: [paragraph([text("보통 "), text("굵게", [bold])], { textAlign: "center" })] },
  { name: "정렬 문단 안 링크·수식", content: [paragraph([text("링크", [link("https://example.com")]), { type: "mathInline", attrs: { latex: "x^2" } }], { textAlign: "right" })] },
  { name: "정렬 문단 안 마크다운 기호", content: [paragraph([text("2*3*4 a_b_c")], { textAlign: "center" })] },
  { name: "빈 문단 한 줄", content: [paragraph([text("위")]), paragraph(), paragraph([text("아래")])] },
  { name: "빈 문단 세 줄", content: [paragraph([text("위")]), paragraph(), paragraph(), paragraph(), paragraph([text("아래")])] },
  { name: "끝의 빈 문단", content: [paragraph([text("본문")]), paragraph()] },
  { name: "줄바꿈", content: [paragraph([text("첫째"), hardBreak, text("둘째")])] },
  { name: "줄바꿈 뒤 기호로 시작하는 글", content: [paragraph([text("준비물"), hardBreak, text("- 물병"), hardBreak, text("1. 필기구"), hardBreak, text("2) 도시락"), hardBreak, text("# 표시"), hardBreak, text("+ 간식")])] },
  { name: "줄바꿈 두 번", content: [paragraph([text("첫째"), hardBreak, hardBreak, text("둘째")])] },
  { name: "굵은 글자 안 줄바꿈", content: [paragraph([text("첫째", [bold]), { ...hardBreak, marks: [bold] }, text("둘째", [bold])])] },

  // ── 제목·인용·가로줄·코드 ──
  { name: "제목 1~6", content: [1, 2, 3, 4, 5, 6].map((level) => heading(level, [text(`제목 ${level}`)])) },
  { name: "정렬 제목", content: [heading(2, [text("제목")], { textAlign: "center" })] },
  { name: "제목 안 색 글자", content: [heading(1, [text("빨강", [style({ color: "#e03131" })])])] },
  { name: "번호로 시작하는 제목", content: [heading(2, [text("1. 안내 사항")])] },
  // #2486: 통째로 굵은 제목·표 칸·인용문이 저장하면 앞 `**`가 빠지고 뒤 `**`가 글자로 남았다(prosemirror-markdown 1.14.1+).
  { name: "통째로 굵은 제목", content: [heading(1, [text("하루 기록", [bold])]), heading(2, [text("1. 배운 것", [bold])])] },
  { name: "통째로 굵은 인용문", content: [{ type: "blockquote", content: [paragraph([text("인용", [bold])])] }] },
  { name: "기울임으로 시작하는 문단", content: [paragraph([text("기울임", [italic]), text(" 뒤 글")])] },
  { name: "인용 안 목록", content: [{ type: "blockquote", content: [paragraph([text("인용")]), list("bulletList", [item([paragraph([text("항목")])])])] }] },
  { name: "인용 안 인용", content: [{ type: "blockquote", content: [paragraph([text("밖")]), { type: "blockquote", content: [paragraph([text("안")])] }] }] },
  { name: "가로줄", content: [paragraph([text("위")]), { type: "horizontalRule" }, paragraph([text("아래")])] },
  { name: "코드 블록", content: [{ type: "codeBlock", attrs: { language: "js" }, content: [text("const a = 1;\n\n  return a;")] }] },
  { name: "울타리 기호가 든 코드 블록", content: [{ type: "codeBlock", attrs: { language: "md" }, content: [text("예시:\n```\n안쪽\n```\n끝")] }] },

  // ── 목록 ──
  { name: "글머리 목록 중첩", content: [list("bulletList", [item([paragraph([text("가")]), list("bulletList", [item([paragraph([text("가-1")])])])]), item([paragraph([text("나")])])])] },
  { name: "번호 목록 5부터", content: [list("orderedList", [item([paragraph([text("다섯")])]), item([paragraph([text("여섯")])])], { start: 5 })] },
  { name: "이웃한 두 글머리 목록", content: [list("bulletList", [item([paragraph([text("가")])])]), list("bulletList", [item([paragraph([text("나")])])])] },
  { name: "이웃한 세 글머리 목록", content: [list("bulletList", [item([paragraph([text("가")])])]), list("bulletList", [item([paragraph([text("나")])])]), list("bulletList", [item([paragraph([text("다")])])])] },
  { name: "글머리 목록 다음 체크리스트", content: [list("bulletList", [item([paragraph([text("가")])])]), list("taskList", [item([paragraph([text("나")])], "taskItem", { checked: false })])] },
  { name: "목록 항목이 번호 모양 글자로 시작", content: [list("bulletList", [item([paragraph([text("1) 첫째")])]), item([paragraph([text("2. 둘째")])])])] },
  { name: "이웃한 두 번호 목록", content: [list("orderedList", [item([paragraph([text("가")])])]), list("orderedList", [item([paragraph([text("나")])])])] },
  { name: "목록 항목 안 공백으로 시작하는 글", content: [list("bulletList", [item([paragraph([text("  띄운 글")])])])] },
  { name: "체크리스트 중첩", content: [list("taskList", [item([paragraph([text("물병")]), list("taskList", [item([paragraph([text("뚜껑")])], "taskItem", { checked: false })])], "taskItem", { checked: true })])] },
  { name: "인라인 체크", content: [paragraph([text("동의 "), { type: "inlineCheckbox", attrs: { checked: true } }, text(" 비동의 "), { type: "inlineCheckbox", attrs: { checked: false } }])] },

  // ── 쪽·목차·각주·첨자 ──
  { name: "쪽 나누기", content: [paragraph([text("앞")]), { type: "pageBreak" }, paragraph([text("뒤")])] },
  { name: "용지 모양", content: [{ type: "pageSetup", attrs: { landscape: true, margin: "narrow", header: '2학년 "가" & <나> | $5 `x` @[이](가)', footer: "담당: 김교사", number: "all" } }, paragraph([text("본문")])] },
  { name: "목차", content: [{ type: "tableOfContents" }, heading(1, [text("목적")]), paragraph([text("본문")])] },
  { name: "위첨자와 아래첨자", content: [paragraph([text("H"), text("2", [{ type: "subscript" }]), text("O, x"), text("2", [{ type: "superscript" }]), text("a", [{ type: "superscript" }, bold])])] },
  { name: "각주", content: [paragraph([text("출처"), { type: "footnote", attrs: { text: '교과서 "3쪽" <참고> | $5 와 $6, *별표* `코드` [글](주소)' } }, text("이다.")])] },
  { name: "정렬 문단과 표 안의 각주·첨자", content: [paragraph([text("가운데"), { type: "footnote", attrs: { text: "가 | 나" } }], { textAlign: "center" }), table([row([cell([paragraph([text("머리")])], {}, "tableHeader")]), row([cell([paragraph([text("칸"), { type: "footnote", attrs: { text: "가 | 나" } }, text("2", [{ type: "superscript" }])])])])])] },

  // ── 그림·수식 ──
  { name: "그림(너비·정렬·캡션)", content: [{ type: "image", attrs: { src: "https://example.com/a.png", alt: "설명", width: "320px", align: "center", caption: "캡션 글" } }] },
  { name: "그림(기본)", content: [{ type: "image", attrs: { src: "https://example.com/a.png", alt: "설명" } }] },
  { name: "수식 블록", content: [{ type: "mathBlock", attrs: { latex: "\\frac{a}{b} = c_1" } }] },
  { name: "인라인 수식", content: [paragraph([text("넓이는 "), { type: "mathInline", attrs: { latex: "\\pi r^2" } }, text(" 이다")])] },

  // ── 표 ──
  { name: "기본 표", content: [table([row([cell([paragraph([text("머리1")])], {}, "tableHeader"), cell([paragraph([text("머리2")])], {}, "tableHeader")]), row([cell([paragraph([text("가")])]), cell([paragraph([text("나")])])])])] },
  { name: "셀 안 세로줄 글자", content: [table([row([cell([paragraph([text("머리1")])], {}, "tableHeader"), cell([paragraph([text("머리2")])], {}, "tableHeader")]), row([cell([paragraph([text("가|나")])]), cell([paragraph([text("다 | 라", [code])])])])])] },
  { name: "셀 안 굵은 글자·링크", content: [table([row([cell([paragraph([text("머리")])], {}, "tableHeader")]), row([cell([paragraph([text("굵게", [bold]), text(" "), text("링크", [link("https://example.com")])])])])])] },
  { name: "통째로 굵은 표 머리·칸", content: [table([row([cell([paragraph([text("이름", [bold])])], {}, "tableHeader"), cell([paragraph([text("느낀 점", [bold])])], {}, "tableHeader")]), row([cell([paragraph([text("가", [bold])])]), cell([paragraph([text("나")])])])])] },
  { name: "빈 셀이 있는 표", content: [table([row([cell([paragraph([text("머리1")])], {}, "tableHeader"), cell([paragraph()], {}, "tableHeader")]), row([cell([paragraph()]), cell([paragraph([text("나")])])])])] },
  { name: "머리 없는 표", content: [table([row([cell([paragraph([text("가")])]), cell([paragraph([text("나")])])]), row([cell([paragraph([text("다")])]), cell([paragraph([text("라")])])])])] },
  { name: "병합 표", content: [table([row([cell([paragraph([text("합침")])], { colspan: 2 }), cell([paragraph([text("세로")])], { rowspan: 2 })]), row([cell([paragraph([text("가")])]), cell([paragraph([text("나")])])])])] },
  { name: "셀 배경·정렬·테두리·여백", content: [table([row([cell([paragraph([text("배경")])], { backgroundColor: "#ffec99" }), cell([paragraph([text("정렬")])], { cellAlign: "center", verticalAlign: "middle" }), cell([paragraph([text("테두리")])], { borderColor: "#e03131", borderWidth: "2px", borderStyle: "dashed" }), cell([paragraph([text("여백")])], { padding: "12px" })])])] },
  { name: "열 너비", content: [table([row([cell([paragraph([text("좁게")])], { colwidth: [120] }), cell([paragraph([text("넓게")])], { colwidth: [300] })])])] },
  { name: "셀 안 목록·두 문단", content: [table([row([cell([paragraph([text("첫")]), paragraph([text("둘")])]), cell([list("bulletList", [item([paragraph([text("항목")])])])])])])] },
  { name: "셀 안 정렬 문단·색 글자", content: [table([row([cell([paragraph([text("가운데", [style({ color: "#e03131" })])], { textAlign: "center" })]), cell([paragraph()])])])] },
  { name: "셀 안 엔티티 모양 글자", content: [table([row([cell([paragraph([text("머리")])], {}, "tableHeader")]), row([cell([paragraph([text("A&amp;B &#124;")])])])])] },
  { name: "파이프 표 칸 안 달러 기호와 수식", content: [table([row([cell([paragraph([text("머리")])], {}, "tableHeader")]), row([cell([paragraph([{ type: "mathInline", attrs: { latex: "x^2" } }, text(" $5 와 $6")])])])])] },
  { name: "스타일 표 칸 안 달러 기호와 수식", content: [table([row([cell([paragraph([{ type: "mathInline", attrs: { latex: "x^2" } }, text(" $5 와 $6")])], { backgroundColor: "#ffec99" })])])] },
  { name: "셀 안 연속 공백", content: [table([row([cell([paragraph([text("머리")])], {}, "tableHeader")]), row([cell([paragraph([text("가   나")])])])])] },
  { name: "표 안 표", content: [table([row([cell([table([row([cell([paragraph([text("안")])])])])])])])] },
  { name: "표와 표 사이 빈 문단", content: [table([row([cell([paragraph([text("1")])])])]), paragraph(), table([row([cell([paragraph([text("2")])])])])] },
];

/**
 * 마크다운이 담지 못해 저장할 때 정해진 모양으로 바뀌는 것.
 * 화면은 같고, 한 번 바뀐 뒤에는 다시 바뀌지 않는다. 여기에 없는 변화는 모두 결함이다.
 */
export type NormalizedCase = StructuralCase & { reason: string; expected: Json[] };

export const normalizedCases: NormalizedCase[] = [
  {
    name: "굵은 글자 가장자리 공백",
    reason: "마크다운의 굵게·기울임은 공백으로 시작하거나 끝날 수 없어 공백이 서식 밖으로 나간다",
    content: [paragraph([text("앞"), text(" 굵게 ", [bold]), text("뒤")])],
    expected: [paragraph([text("앞 "), text("굵게", [bold]), text(" 뒤")])],
  },
  {
    name: "병합 토큰 안 연속 공백",
    reason: "토큰 안에는 줄바꿈 없는 공백을 넣지 않으므로(병합이 깨진다) 한 칸으로 줄어든다",
    content: [paragraph([text("{{#sheet  학생명단}}")])],
    expected: [paragraph([text("{{#sheet 학생명단}}")])],
  },
  {
    name: "여러 문단 항목이 있는 목록",
    reason: "항목 안에 문단이 둘 이상이면 마크다운에서는 항목 사이를 띄운 목록이 된다",
    content: [list("bulletList", [item([paragraph([text("첫 문단")]), paragraph([text("둘째 문단")])])], { tight: true })],
    expected: [list("bulletList", [item([paragraph([text("첫 문단")]), paragraph([text("둘째 문단")])])], { tight: false })],
  },
  {
    name: "목록 뒤 끝 빈 문단",
    reason: "목록·표·코드 블록 뒤에 편집기가 붙인 끝 빈 문단은 저장하지 않는다(고칠 때마다 문서 끝에 빈 문단이 생기지 않게)",
    content: [list("bulletList", [item([paragraph([text("가")])])], { tight: true }), paragraph()],
    expected: [list("bulletList", [item([paragraph([text("가")])])], { tight: true })],
  },
];

/**
 * 아직 고치지 못한 손실. 시험은 「여전히 잃는다」를 확인하므로, 고치면 여기서 지워야 통과한다.
 * 새로 넣지 않는다. 지금은 비어 있고, 비어 있어야 한다.
 */
export const knownLosses: Array<StructuralCase & { reason: string }> = [];
