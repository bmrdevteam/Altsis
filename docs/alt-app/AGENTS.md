# ALTSIS 웹앱 규칙

웹앱은 `altsis-app.json`과 `index.html`로 가져옵니다. 화면은 HTML 한 파일이고, 데이터와 파일은 `window.altsis`로만 다룹니다.

```js
const rows = await altsis.from("bookings").select();
await altsis.from("bookings").insert({ seat: "A1" });
altsis.from("bookings").on("insert", (row) => {});
const uploaded = await altsis.storage.upload(file);
const image = await altsis.storage.getUrl(uploaded.assetId);
```

- 기록 이름은 소문자로 시작합니다.
- 필드 타입은 `string`, `number`, `boolean`, `date`, `file`, `relation`입니다.
- 정책은 `submission`, `shared`, `dashboard` 중 하나입니다.
- 외부 스크립트 주소, 데이터베이스 접속 정보, 비밀 값은 넣지 않습니다.
- 이미지는 HTML에 넣지 않고 저장소 파일 id로 출력합니다.
- 화면을 다시 저장해도 기록과 파일은 앱에 남습니다. 파일을 지우면 저장소에서도 지워져 되돌릴 수 없습니다.
- 파일은 하나에 8MB, 앱마다 200개·합계 500MB까지입니다. 로그인한 사람과 공개 링크 방문자를 따로 셉니다.
- 기록의 파일 칸에는 앱 자료나 자기가 올린 파일만 넣을 수 있습니다.
- 예제 화면은 새 데이터베이스를 만들지 않습니다. 기록 묶음과 파일은 그 앱의 저장소에만 둡니다.

로컬 미리보기는 `frontend/src/pages/boards/altBoard/altApp/mockAltsis.ts`의 `installMockAltsis()`를 사용합니다.
