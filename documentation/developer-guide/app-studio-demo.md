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

`나누기`는 주소 복사, 짧은 주소(`http://localhost:3030/demo/a/<코드>`), QR을 보여 줍니다. 같은 주소의 `manifest.webmanifest`를 연결해 두어, 휴대폰과 크롬북에서 홈 화면에 추가하면 앱만 설치됩니다. 개발 서버는 `frontend/src/setupProxy.js`가 이 파일과 아이콘을 백엔드로 넘깁니다. 배포에서는 `/:academyId/apps/:token/manifest.webmanifest`와 `icon.png`, `icon-512.png`를 API의 `/api/alt-apps/run/:token/...` 으로 프록시하세요.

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
- `POST /api/alt-apps/:formId/publish` : 학생에게 보이는 게시본을 바꿈
- `GET /api/alt-apps/:formId/submissions` : 제출된 내용
- `POST /api/alt-apps/:formId/ask` : 앱 안의 질문. 호출한 사람이 남긴 내용만, 개인정보는 가린 뒤 그 사람의 Alt 한도로 계산

화면이 검사를 통과하지 못하면 모델에게 한 번만 다시 요청합니다.
