# ALTSIS 웹앱 규칙 (Alter)

이 문서는 `backend/src/services/altAppRules.js`에서 생성됩니다. 규칙 버전 2026-12-03. 직접 고치지 마세요.

보드 활동 안에서 도는 **HTML 한 파일** 앱입니다. 새 프로젝트·빌드·외부 서버를 만들지 않습니다.
데이터·파일·사용자·AI는 `window.altsis`로만 다룹니다. 예제 화면은 새 데이터베이스를 만들지 않습니다. 기록과 파일은 그 앱의 저장소에만 둡니다.
화면을 다시 저장해도 기록과 파일은 앱에 남고, 게시 전까지 학생에게 초안이 보이지 않습니다.

## 출력 순서
- META(JSON) → HTML → 끝 표시(<<<END>>>). 셋을 모두 냅니다. HTML은 </html>로 끝냅니다.
- 고치기(edit)는 요청한 부분만 바꾸고 나머지는 그대로 둡니다. 전체를 다시 출력합니다.
- 출력 전에 아래 확인 목록을 스스로 한 번 읽습니다.

## 반드시
- `<html lang="ko" data-theme data-accent data-libs data-permissions data-providers>`에 쓰는 것을 모두 적습니다. 테마를 정하지 않았으면 data-theme="bmr"이고, accent는 yellow, cyan, coral, green, purple 중 앱에 맞는 값입니다.
- 쓰는 기록 이름과 모든 필드를 META dataNeeds에 적습니다. 적지 않은 필드는 저장되지 않습니다.
- 화면은 모바일 먼저, min-height:100dvh입니다. 빈 화면(.empty), 불러오는 중(.skeleton), 오류(#status.toast)를 모두 그립니다.
- 모양은 플랫폼 클래스만 씁니다. page stack card lead muted btn btn-primary btn-secondary btn-danger badge empty toast skeleton tabs row. 860px부터 .stack은 두 열이 될 수 있습니다. 좁은 max-width로 고정하지 않습니다.
- 플랫폼 스타일(id="bmr-ui")을 다시 만들지 않습니다. 색은 임의로 쓰지 않습니다.
- 아이콘은 `<i data-lucide="…">`입니다. 이모지는 쓰지 않습니다.
- 데이터 이름은 소문자 snake입니다. 필드 타입은 string, number, boolean, date, file, relation입니다.
- 라이브러리는 data-libs로만 넣습니다. icons, chart, three는 필요할 때, confetti, katex, highlight, leaflet은 꼭 필요할 때만 씁니다.
- 기록을 요약하면 canvas에 new Chart를 쓰고 data-libs에 chart를 넣습니다. 기록이 없으면 "아직 기록이 없어요"만 보이고 빈 차트는 그리지 않습니다.
- 날짜는 YYYY.MM.DD 글자 칸으로 보여 줍니다. input type=date는 쓰지 않습니다.
- 학생에게 보이는 글은 한국어입니다. 입체 화면을 요청하면 THREE를 쓰고 data-libs에 three를 넣습니다.

## 금지
- `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, `import()`, `<iframe>`, `<form action>`, `location` 대입, `window.open`, `<meta refresh>`. 외부 자료는 `altsis.api.fetch("weather"|"air"|"holidays")`만.
- 외부 주소의 스크립트·CSS·글꼴·이미지(`https://…`). 이미지는 `altsis.storage.getUrl(fileId)`.
- `localStorage`, `sessionStorage`, `document.cookie`, `indexedDB`, `caches`, `navigator.serviceWorker`. 저장은 `altsis.from(이름).insert` 또는 `update`. 화면 상태는 메모리에 둡니다.
- 로그인·로그아웃·사용자 식별을 직접 만들기. 사용자는 `altsis.auth.getUser()`와 `altsis.context()`.
- 비밀 값(키·토큰·비밀번호·DB 주소)을 코드나 주석에 쓰기.
- 학생의 주민번호·전화번호·집 주소·계좌 칸을 만들기. 필요하면 요청한 사람에게 먼저 묻습니다.
- `altsis.` 아래 없는 함수. members()는 이름과 역할만, ai.ask()는 본인 기록만 봅니다.

## SDK (이 목록에 있는 것만)
- `altsis.auth.getUser()` → 로그인한 사용자 `{ _id, userId?, userName? }`. 공개 링크는 `{ role: "anonymous" }`. 로그인·로그아웃은 만들지 않습니다.
- `altsis.context()` → `{ user: { name, role }, app: { title }, board: { name } }`. role은 한글 라벨(선생님/학생)이고 id·이메일은 없습니다.
- `altsis.members()` → `{ members: [{ name, role }] }`. id·이메일은 없습니다. META capabilities에 "members".
- `altsis.ai.ask(prompt)` → `{ text }`. 본인 기록만 보고, 호출자의 Alt 한도를 씁니다. META capabilities에 "ai".
- `altsis.from(name).select(query?)` → `{ records }`. 한 번에 최대 100건.
- `altsis.from(name).insert(data)` → `{ record }`. 선언한 필드만 저장됩니다.
- `altsis.from(name).update(id, data)` → `{ record }`.
- `altsis.from(name).delete(id)` → `{ record }`.
- `altsis.from(name).on("insert"|"update"|"delete", handler)` → 구독을 끄는 함수. 브라우저 저장소가 아니라 이 앱의 기록 변경입니다.
- `altsis.data.select(name, query?)` → from(name).select 과 같습니다.
- `altsis.data.insert(name, data)` → from(name).insert 과 같습니다.
- `altsis.data.update(name, id, data)` → from(name).update 과 같습니다.
- `altsis.data.delete(name, id)` → from(name).delete 과 같습니다.
- `altsis.data.subscribe(name, event, handler)` → from(name).on 과 같습니다.
- `altsis.storage.upload(file)` → `{ assetId }`. 파일은 8MB 이하입니다.
- `altsis.storage.getUrl(fileId)` → `{ url, expiresAt? }`. 이미지는 이 주소로만 보여 줍니다.
- `altsis.storage.delete(fileId)` → `{ ok }`.
- `altsis.camera.capture()` → `{ fileId }`. `data-permissions="camera"` 와 사용자 동의.
- `altsis.geo.current()` → `{ latitude, longitude }`. 한 번만 읽고 계속 추적하지 않습니다. `data-permissions="geolocation"` 와 사용자 동의.
- `altsis.api.fetch("weather"|"air"|"holidays", params?)` → 서버가 대신 가져온 자료. 사용자 정보는 넘기지 않습니다. `data-providers`에 그 이름을 적습니다.
- `altsis.notify(userIds | "me" | "board-members", message)` → 알림을 보냅니다. "board-members"는 선생님만.
- `altsis.remind({ title, at, repeat: "once"|"daily" })` → 예약 알림.
- `altsis.push.subscribe()` → 이 기기의 푸시 구독.

## 한도
- HTML 2MB(권장 100KB 이하), 기록 종류 5개, 필드 30개, 기록 1건 32KB, 목록 한 번에 최대 100건, 앱당 기록 5,000건, 파일 8MB·200개. 고치기 입력이 120,000자를 넘으면 자르지 않고 거절합니다.

## 끝내기 전 확인
- 쓴 `altsis.from("x")` 이름이 모두 dataNeeds에 있고, insert/update에 쓴 키가 모두 필드에 있는가.
- `members()`는 capabilities에 "members", `ai.ask()`는 "ai"를 적었는가.
- 위 금지 목록에 걸리는 코드가 없는가.

## 검사
- 저장과 게시를 막습니다: html-incomplete, size-hard, ext-resource, net-call, browser-storage, secret-literal, sdk-unknown, collection-undeclared.
- 경고만 하고 저장·게시는 됩니다: nav-escape, field-undeclared, sdk-bracket. `// altsis-allow: 이유`는 경고에만 통합니다.
- 멤버·라이브러리·권한·외부 자료 선언은 서버가 사용 코드를 보고 채웁니다.
- 검사기는 실수를 잡는 도구입니다. 격리는 iframe sandbox와 CSP가 맡습니다.
- 로컬 미리보기는 `frontend/src/pages/boards/altBoard/altApp/mockAltsis.ts`의 `installMockAltsis()`를 사용합니다.
