# 앱 스튜디오 데모

보드의 앱 만들기는 한 줄 설명으로 시작합니다. Alter가 화면을 만들고, 게시하기 전까지 학생에게는 이전 게시본만 보입니다. 미리보기는 저장되지 않는 예시입니다.

AI 키가 없으면 `ALT_APP_STUDIO_MOCK=1` 이 독서 기록장, 퀴즈, 투표, 실험 기록 중 하나를 돌려줍니다. 키가 있고 이 값을 끄면 학교 기본 모델을 쓰며, 요청의 `model` 이 있으면 그 모델을 그대로 씁니다. 실제 호출은 로그인한 사용자의 하루 Alt 한도에서 빠집니다. 모의 응답은 한도를 쓰지 않습니다.

## 로컬 실행

저장소 루트에서 MongoDB와 Redis를 띄웁니다.

```bash
docker compose up -d
```

백엔드 환경 파일 `backend/.env` 가 이미 `mongodb://127.0.0.1:27017`, `redis://127.0.0.1:6379` 를 가리키면 그대로 둡니다. 없으면 README의 백엔드 환경 예시를 만들고 두 주소만 로컬로 바꿉니다.

```bash
cd backend
yarn
# 모의 Alter. 실제 키를 쓸 때는 이 줄을 빼세요.
export ALT_APP_STUDIO_MOCK=1
node scripts/seedAppStudioDemo.js
yarn dev
```

시드가 끝난 뒤 백엔드를 켜야 데모 아카데미 연결이 잡힙니다. 이미 켜져 있었다면 한 번 다시 시작합니다.

프런트는 다른 터미널에서 켭니다.

```bash
cd frontend
yarn
# frontend/.env
# REACT_APP_SERVER_URL=http://localhost:8080
# PORT=3030
yarn start
```

브라우저에서 `http://localhost:3030/demo/login` 을 엽니다. 보드는 `http://localhost:3030/demo/demo/boards/<보드id>#활동` 입니다. 시드가 출력한 `boardPath` 를 그대로 여세요.

| 역할 | 아이디 | 비밀번호 |
| --- | --- | --- |
| 선생님 | teacher | Teacher1! |
| 학생 | student | Student1! |

아카데미 아이디는 `demo` 입니다. 시드가 출력한 `boardPath` 로 들어가면 데모 학급 활동 목록입니다. 선생님 계정으로 **앱 만들기**를 누르고, 예시 칩이나 한 줄 설명을 넣은 뒤 만들기를 누릅니다.

게시한 앱은 `http://localhost:3030/demo/apps/<토큰>` 에서 화면 전체를 채웁니다. 사이드바와 위 메뉴는 없고, 위에는 이름과 보드로 돌아가는 줄만 있습니다. 선생님에게만 `편집`과 `나누기`가 보입니다. 보드의 앱 카드를 누르면 이 주소로 바로 갑니다. 편집은 `.../edit` 에서만 합니다. 사이드바 `내 앱`은 내가 들어간 보드의 앱 목록입니다.

`나누기`는 주소 복사, 짧은 주소(`http://localhost:3030/demo/a/<코드>`), QR을 보여 줍니다. 같은 주소의 `manifest.webmanifest`를 연결해 두어, 휴대폰과 크롬북에서 홈 화면에 추가하면 앱만 설치됩니다. 실행 화면과 `내 앱`의 `앱 설치`는 설치 창을 열거나, 아이폰이면 홈 화면에 추가하는 방법을 안내합니다. 기존 `sw.js`가 앱 주소와 `/altsis-libs/`만 저장하고, 게시한 화면은 한 번 연 뒤 연결이 없어도 다시 볼 수 있습니다. 실행 화면에서는 그 앱의 매니페스트만 남겨 홈 화면 설치가 그 앱을 가리키게 합니다. 개발 서버는 `frontend/src/setupProxy.js`가 매니페스트와 아이콘을 백엔드로 넘기고, 글꼴 요청에 CORS를 붙입니다. 배포에서는 `/:academyId/apps/:token/manifest.webmanifest`와 `icon.png`, `icon-512.png`를 API의 `/api/alt-apps/run/:token/...` 으로 프록시하고, `/altsis-libs/`는 `Access-Control-Allow-Origin: *` 로 두세요. 앱 iframe의 origin이 비어 있어 글꼴을 받으려면 이 헤더가 필요합니다.

앱이 아이콘, 차트, 입체, 카메라, 위치, 외부 자료를 쓰면 화면의 `data-libs`, `data-permissions`, `data-providers`에 적어야 게시됩니다. 글꼴(Pretendard, Figtree)과 아이콘, Chart.js, three.js는 우리 주소에서 바로 넣고, 축하 효과, 수식, 코드 강조, 지도는 적었을 때만 넣습니다. 카메라와 위치는 선언한 앱의 iframe에만 `allow`를 주고, 위치는 "이 앱은 위치를 사용해요"를 보여 준 뒤 처음 한 번 동의를 받습니다. 사진은 기존 파일 업로드로 저장합니다. 외부 자료는 `POST /api/alt-apps/run/:token/proxy/:provider`만 통합니다. 처음 목록은 날씨(Open-Meteo), 대기질, 공휴일(한국)이고, 키는 서버에만 둡니다. 요청에 사용자 식별자를 넣지 않습니다. 관리자는 `ALT_APP_EXTRA_PROVIDERS` JSON으로 https 자료를 추가합니다. 예: `[{"id":"sample","label":"예시","url":"https://example.com/data?year={year}"}]`. 자리표시자는 `{latitude}` `{longitude}` `{year}`만 됩니다.

알림은 보드 구성원에게만 가고, 모두에게 보내는 알림은 선생님만 할 수 있습니다. `POST /api/alt-apps/run/:token/notify` 바디 `{ target: "me"|"board-members"|사용자아이디, message }`. 푸시는 앱을 설치한 사람이 구독한 뒤에만 가고, `VAPID_PUBLIC_KEY`와 `VAPID_PRIVATE_KEY`가 없으면 인앱 알림만 남고 푸시는 보내지 않습니다. 예약은 `POST /api/alt-apps/run/:token/remind` 바디 `{ title, at, repeat: "once"|"daily" }`이며 기존 리마인더로 쌓입니다. 매일 예약은 보낸 뒤 다음 날을 다시 잡습니다.

확인 순서:

1. 편집 화면 오른쪽 미리보기에 앱이 나온다. 여기서 남긴 내용은 저장되지 않는다. 왼쪽 대화에는 요청과 답이 남는다. 고치면 바뀐 곳이 주황 테두리로 잠깐 표시되고, 대화는 무엇을 바꿨는지 한두 줄로 말한다. `이전과 비교`로 직전 화면을 볼 수 있다. 게시한 뒤의 수정은 `게시되지 않은 수정 N개`로 남고, 실행 화면에도 편집 안내가 붙는다. 앱 화면에는 bmr-ui가 주입된다. 모습(기본, 부드럽게, 차분하게)과 강조색은 AI 없이 바로 바꿀 수 있다.
2. 왼쪽 대화에 `버튼을 초록색으로 바꿔 줘` 를 보낸다.
3. **게시하기**를 누른다.
4. 학생 계정으로 같은 보드의 앱을 연다. 관리 화면 없이 앱만 보인다.
5. 학생 앱에서 내용을 남긴다.
6. 선생님 계정의 **제출된 내용**에서 학생 이름, 시각, 항목이 보인다. **표로 내려받기**는 CSV다.

## API

앱 화면은 Alter 스킬로도 만들 수 있습니다.

- `POST /api/ai/alter` `skill=app-draft` : 설명으로 새 화면
- `POST /api/ai/alter` `skill=app-edit` : 현재 화면과 수정 요청
- `POST /api/alt-apps/:formId/studio` : 위 결과로 초안을 저장. 바디 `{ message, mode: "draft"|"edit", model? }`
- `POST /api/alt-apps/:formId/publish` : 학생에게 보이는 게시본을 바꿈. 화면이 쓰는 기능이 적혀 있지 않으면 거절
- `POST /api/alt-apps/run/:token/proxy/:provider` : 허용된 외부 자료. 분당 30회
- `POST /api/alt-apps/run/:token/notify` : 보드 안 알림
- `POST /api/alt-apps/run/:token/remind` : 예약 알림
- `GET /api/alt-apps/run/:token/push-key`, `POST /api/alt-apps/run/:token/push` : 설치 앱 푸시 구독
- `GET /api/alt-apps/:formId/submissions` : 제출된 내용
- `POST /api/alt-apps/:formId/ask` : 앱 안의 질문. 호출한 사람이 남긴 내용만, 개인정보는 가린 뒤 그 사람의 Alt 한도로 계산

화면이 검사를 통과하지 못하면 모델에게 한 번만 다시 요청합니다.
