# 글 에디터 — 코딩 규칙

보드 글, 양식 안내문·응답, Alter 자료실이 함께 쓰는 TipTap 편집기와 보기다. 양식 틀을 짜는 블록 에디터(`frontend/src/editor`)는 이 폴더가 아니다.

목표와 단계별 계획, 점검표는 [`documentation/developer-guide/editor-quality.md`](../../../../documentation/developer-guide/editor-quality.md)에 있다.

## 맡은 범위

- 편집기 `MarkdownEditor.tsx`, 읽기 전용 보기 `DocumentView.tsx`·`MarkdownWysiwygView.tsx`, 예전 보기 `MarkdownViewer.tsx`.
- 스키마 하나: `createMarkdownExtensions.ts`. 편집기와 보기가 같은 확장을 쓴다.
- 저장 문자열(마크다운) 만들기: `serializeEditorMarkdown.ts` 하나.
- 도구 모음, 표 도구, 붙여넣기 처리, 캔버스·수식·그림 확장.

## 맡지 않는 것

- 저장·불러오기 API, 권한, 병합(`{{토큰}}`) 처리는 부르는 화면과 백엔드의 일이다. 이 폴더는 문자열을 받고 문자열을 돌려준다.
- Alter가 만든 초안의 내용. 이 폴더는 받은 마크다운을 그대로 연다.

## 항상 지켜야 하는 것

1. **왕복 계약.** 편집기가 만들 수 있는 문서는 저장했다 다시 열어도 같은 문서다. `structuralRoundTrip.test.ts`가 견본마다 「문서 → 저장 문자열 → 다시 연 문서」를 견준다.
   - 노드·서식·속성을 더하면 `__fixtures__/structuralCases.ts`에 견본을 같은 PR에서 더한다. 견본 없는 속성은 없는 것으로 본다.
   - 마크다운이 담지 못하는 서식은 HTML로 쓰고, 그것도 안 되면 그 서식을 편집기에 넣지 않는다.
   - 저장할 때 모양이 바뀌어도 되는 것은 `normalizedCases`에 까닭과 함께 적힌 것뿐이다. 늘리려면 사람 리뷰를 받는다.
   - `knownLosses`는 줄이기만 한다. 고친 손실은 목록에서 지워야 시험이 통과한다.
2. **저장 문자열은 한 길로만 만든다.** `serializeEditorMarkdown(editor)`만 쓴다. `editor.storage.markdown.getMarkdown()`을 직접 부르지 않는다. 앞 단계(공백 지키기)와 뒤 단계(유튜브·캔버스 되돌리기)를 건너뛰면 왕복 계약이 깨진다.
3. **옛 글을 깨지 않는다.** 불러오기를 바꾸면 `roundTrip.test.ts`의 견본 보고(첫 저장에서 바뀌는 줄 수)가 늘지 않아야 한다. 두 번째 저장은 첫 저장과 같아야 한다.
4. **보이는 대로 저장하고, 저장한 대로 보인다.** 편집기에만 있고 보기에 없는 표시, 보기에만 있는 표시를 만들지 않는다. 확장은 `createMarkdownExtensions`에만 더한다.
5. **색은 CSS 변수만 쓴다.** 틀(도구 모음·창·손잡이)의 색을 `#hex`나 `rgb()`로 바로 쓰지 않는다. `node .github/scripts/check-editor-colors.mjs`가 파일마다 수를 세어 늘면 막는다. 문서 내용의 색(글자색·형광펜·셀 배경)은 사용자가 고른 값이므로 여기에 들지 않는다.
6. **사용자 편집과 프로그램 변경을 가른다.** 불러온 값 넣기, 특수 노드 변환, 그림 업로드 치환은 `addToHistory: false`로 표시한다. 실행 취소에 섞이면 사용자가 하지 않은 일이 되돌려진다(`isUserEditTransaction`).
7. **붙여넣은 것과 불러온 것은 믿지 않는다.** 색·테두리 값은 `isSafeColor`를 거치고, 캔버스·HTML 앱은 샌드박스(`canvas/sandboxCsp.ts`)에서만 돈다. `dangerouslySetInnerHTML`로 본문을 그리지 않는다.
8. **화면 글자는 짧게.** 단추 이름은 한두 낱말, 설명 문장은 화면에 두지 않는다. 필요한 설명은 `title`(툴팁)과 `aria-label`에 둔다.

## 이 폴더의 방식

- 순수 함수는 파일 하나, 시험 하나로 나눈다(`protectSpaces.ts` + `protectSpaces.test.ts`). 편집기를 띄우지 않고 시험할 수 있게 한다.
- 파일은 300줄 안팎, 400줄을 넘으면 나눈다(`.github/scripts/check-file-size.mjs`).
- 수식은 `$...$`(인라인)와 `$$...$$`(블록)다. 불러올 때 `extensions/mathMarkdownIt.ts`가 먼저 떼어 낸다. 글자로 쓴 달러는 `&#36;`로 저장해 수식과 가린다. 문서를 연 뒤 글자에서 수식을 찾지 않는다(`mathDom.ts` 머리말).
- 표는 꾸밈이 없으면 파이프 표, 셀 스타일·병합·열 너비·칸마다 다른 정렬이 있으면 HTML 표로 쓴다(`tableMarkdown.ts`).
- 찾기 결과처럼 문서 위에 겹쳐 보이는 표시는 꾸밈(decoration)으로 그린다. 문서에 서식으로 넣지 않는다(저장 문자열에 섞인다).
- 편집기 상태를 읽는 화면(`FindPanel`, `EditorRibbon`)은 `MarkdownEditor.tsx` 밖의 파일로 두고, 플러그인 상태나 순수 함수에서 값을 읽는다.
- 연속 공백과 줄 앞뒤 공백은 저장할 때 줄바꿈 없는 공백(U+00A0)으로 바뀐다(`protectSpaces.ts`). 화면은 같다.

## 완료 조건

```bash
cd frontend
CI=true yarn test --watchAll=false src/components/markdown
node ../.github/scripts/check-editor-colors.mjs   # 저장소 뿌리에서 돌려도 된다
```

## 바깥에서 문서를 바꿀 때 (Alter 등)

- 문서를 통째로 바꾸는 쪽은 바꾸기 직전에 `announceExternalEdit(이름)`을 부른다(`extensions/externalEditReview.ts`). 그래야 편집기가 바뀐 블록을 표시하고 「되돌리기」를 내놓는다. 제목처럼 편집기 밖의 값도 함께 바꾸면 둘째 인자(`onReverted`)에서 돌려놓는다. 알리지 않은 바깥 변경(임시 저장 되살리기, 처음 불러오기)은 검토하지 않는다.
- 바뀐 곳 표시는 꾸밈(decoration)이다. 문서나 저장 문자열에 넣지 않는다.
- 사용자가 고치기 시작하면 검토는 끝난다. 되돌리면 사용자가 고친 것까지 잃기 때문이다.
- 고른 글을 밖에서 읽을 때는 `getSharedSelectionText()`를 쓴다(`extensions/selectionShare.ts`). 편집기 인스턴스를 밖으로 꺼내지 않는다.
- 파일로 내보낼 때는 편집기 문서에서 블록을 만든다(`exportBlocks.ts`). 저장 문자열을 다시 읽어 만들지 않는다. 새 노드·서식을 더하면 `exportBlocks.ts`와 서버의 `documentBlocks.js`·`docx.js`에도 더한다.
- 도구는 도구 줄(`EditorRibbon.tsx`)의 알맞은 탭에 둔다: 글자·문단은 「홈」, 넣는 것은 「삽입」, 보는 방식은 「보기」, 인쇄·내보내기는 「파일」. 틀(`components/editorRibbon`)은 네 모드가 함께 쓴다. 편집기 아래쪽에 줄을 새로 만들지 않는다.
