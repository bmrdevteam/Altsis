# ALTSIS 앱 스타터

외부 코딩 도구가 학교 앱을 만들 때 쓰는 묶음입니다. `backend/scripts/buildAltAppDocs.js`가 규칙 원본에서 다시 씁니다. 이 폴더의 파일을 직접 고치지 마세요.

## 들어 있는 것

- `AGENTS.md`: 한글 규칙
- `sdk.d.ts`: `window.altsis` 타입
- `index.html`, `altsis-app.json`: 메모 예제와 기록 칸
- `mockAltsis.ts`: 스튜디오와 같은 브라우저 목. import만 `./sdk`입니다.

## 만들기

`AGENTS.md`를 읽고 HTML 한 파일로 화면을 만듭니다. 쓰는 기록 이름과 필드는 `altsis-app.json`의 `collections`에 적습니다. 새 서버나 빌드는 만들지 않습니다.

## 검사

저장소 루트에서 서버 없이 검사합니다.

```
node backend/scripts/altsis-app-check.mjs docs/alt-app/starter
```

HTML과 매니페스트를 따로 줄 수도 있습니다.

```
node backend/scripts/altsis-app-check.mjs index.html altsis-app.json
```

출력은 규칙 id, 줄 번호, 한글 설명, 고치는 말입니다. 막히는 문제가 있으면 종료 코드가 1입니다. 경고만 있으면 0입니다. `--json`은 같은 결과를 JSON으로 냅니다.

## 가져오기

`index.html`과 `altsis-app.json`을 zip 루트에 넣습니다. 로그인한 뒤 `POST /api/alt-apps/{formId}/import-zip`에 `{ "zipBase64": "..." }`를 보냅니다. JSON으로 넣을 때는 `POST /api/alt-apps/{formId}/import`에 `{ "manifest": { ... }, "html": "..." }`를 보냅니다. 가져온 뒤 게시하기 전에 스튜디오가 같은 규칙으로 다시 검사합니다.

브라우저에서만 보려면 `mockAltsis.ts`의 `installMockAltsis()`를 먼저 실행하고 `index.html`을 엽니다. 목은 메모리에만 저장하고 학교 서버에는 접속하지 않습니다.
