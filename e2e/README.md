# 핵심 화면 시험

빌드한 화면과 실제 서버를 빈 DB에 붙이고, 진짜 브라우저로 네 가지를 눌러 본다.

1. 로그인하면 학교 첫 화면이 열린다
2. 보드에 쓴 글이 저장된다
3. 두 교사가 같은 학생 기록을 함께 고쳐도 둘 다 남는다
4. Alter 확인 카드를 눌러야 일정이 저장된다

화면이 바뀐 PR에서 「핵심 화면」 검사로 돈다(`.github/workflows/pr-checks.yml`). 비밀값과 AI 호출이 없고, 이 컴퓨터 밖으로 나가는 브라우저 요청은 막는다. 자료는 `backend/scripts/seedLocalAgentDemo.js`가 만드는 지어낸 데모 학원이고, Alter의 답은 서버의 스크립트 응답이다.

## 내 컴퓨터에서 돌리기

MongoDB(27017)와 Redis(6379)가 이 컴퓨터에 떠 있어야 한다. **이 컴퓨터 DB의 `demo` 학원을 지우고 다시 만든다.** 8080과 3030 포트는 비워 둔다.

```bash
for dir in frontend backend e2e; do yarn --cwd "$dir" install --frozen-lockfile; done
(cd e2e && npx playwright install --only-shell chromium)
REACT_APP_SERVER_URL=http://localhost:8080 yarn --cwd frontend build
yarn --cwd e2e test
```

브라우저를 내려받을 수 없으면 `E2E_BROWSER_PATH`로 이미 있는 크롬을 가리킨다. 화면 코드를 고쳤으면 다시 빌드한다.

## 더할 때

- 깨지면 학교 일이 멈추는 흐름만 넣는다. 세세한 경우는 `frontend`·`backend`의 jest에 둔다.
- 요소는 사람이 보는 이름(역할·이름표)으로 찾는다. 모양이나 클래스 이름에 기대지 않는다.
- 시간을 정해 기다리지 않고, 보여야 할 것이 보일 때까지 기다린다.
- 저장은 새로 고친 뒤 다시 읽어 확인한다.
- 시험끼리 같은 자료를 고치지 않게 한다. 이름은 `unique()`로 짓는다.
