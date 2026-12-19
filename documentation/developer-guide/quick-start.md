# 개발자 빠른 시작

Altsis를 내 컴퓨터에서 띄우고, 첫 변경을 올리기까지의 최단 경로입니다. 처음이라면 30분 정도 걸립니다.

> [!TIP]
> 자세한 설명이 필요하면 [개발 환경 설정](dev-environment.md), [프로젝트 구조](project-structure.md)를 함께 보세요.

---

## 1. 준비물

| 항목 | 비고 |
|------|------|
| Node.js 20 LTS | `node -v` |
| Yarn 1 (classic) | `corepack enable` 후 `yarn -v`(1.22.x) |
| MongoDB | 로컬 Docker 또는 Atlas |
| Redis | 로컬 Docker 또는 Redis Cloud |

로컬에서 DB를 띄우는 가장 빠른 방법입니다.

```bash
docker run -d --name altsis-mongo -p 27017:27017 mongo:7
docker run -d --name altsis-redis -p 6379:6379 redis:7
```

---

## 2. 내려받고 설치

```bash
git clone https://github.com/bmrdevteam/Altsis.git
cd Altsis
(cd backend && yarn install)
(cd frontend && yarn install)
```

---

## 3. 환경변수

**`backend/.env`** — 로컬 개발용 최소 설정입니다.

```env
URL=http://localhost:3030
SERVER_PORT=8080
DB_URL=mongodb://127.0.0.1:27017
REDIS_URL=redis://127.0.0.1:6379
session_key=dev-session-key
GOOGLE_CLIENT_ID=dev.apps.googleusercontent.com
saltRounds=10
s3_region=ap-northeast-2
s3_bucket=dev-profile
s3_accessKeyId=dev
s3_secretAccessKey=dev
s3_bucket2=dev-files
s3_accessKeyId2=dev
s3_secretAccessKey2=dev
ENCKEY_E=<32바이트 키>
SIGKEY_E=<64바이트 키>
ENCKEY_A=<32바이트 키>
SIGKEY_A=<64바이트 키>
```

암호화 키는 이렇게 만듭니다.

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"  # ENCKEY
node -e "console.log(require('crypto').randomBytes(64).toString('base64'))"  # SIGKEY
```

**`frontend/.env`**

```env
REACT_APP_SERVER_URL=http://localhost:8080
REACT_APP_GOOGLE_CLIENT_ID=dev.apps.googleusercontent.com
PORT=3030
```

> [!NOTE]
> S3·Google 값이 가짜면 파일 업로드와 Google 로그인만 안 되고, 나머지는 개발할 수 있습니다. 모든 변수 설명은 [설치 가이드](../getting-started/installation.md#23-환경변수-파일-생성)에 있습니다.

---

## 4. 첫 소유자 계정 만들기

DB를 직접 고치거나 비밀번호 검사를 끌 필요가 없습니다. 스크립트가 `root` 아카데미와 소유자 계정을 만듭니다.

```bash
cd backend
yarn create-owner --id admin --name 관리자
```

비밀번호를 두 번 묻습니다(8~26자, 특수문자 `!@#$%^&*()` 하나 이상).

| 상황 | 명령 |
|------|------|
| `.env.local`을 쓸 때 | `yarn create-owner:local --id admin --name 관리자` |
| 비밀번호를 잊었을 때 | `yarn create-owner --id admin --reset-password` |
| 자동화(CI 등) | `OWNER_PASSWORD='...' yarn create-owner --id admin --name 관리자` |

---

## 5. 실행

터미널 두 개에서 각각 실행합니다.

```bash
cd backend && yarn dev      # http://localhost:8080
cd frontend && yarn start   # http://localhost:3030
```

브라우저에서 아카데미 ID **root** → 4단계의 아이디·비밀번호로 로그인합니다. 소유자 화면에서 아카데미를 하나 만들고, 그 관리자 계정으로 다시 들어가면 학교·학기를 만들 수 있습니다. 이후 순서는 [관리자 빠른 시작](../admin-guide/quick-start.md)과 같습니다.

---

## 6. 코드 지도

기능 하나는 대개 아래 다섯 곳을 지나갑니다. **목표(goals)** 기능을 예로 들면:

| 층 | 위치 | 예 |
|----|------|----|
| 라우트 | `backend/src/routes/` | `goals.js` |
| 컨트롤러 | `backend/src/controllers/` | `goals.js` |
| 서비스·모델 | `backend/src/services/`, `models/` | 공통 로직, 스키마 |
| API 호출 | `frontend/src/hooks/useAPIv2.ts` | `GoalAPI` |
| 화면 | `frontend/src/pages/` | `goals/Index.tsx` |

꼭 알아야 할 규칙 다섯 가지입니다.

1. **아카데미마다 DB가 따로**입니다. 모델은 `User(academyId)`처럼 아카데미 연결로 엽니다.
2. 화면 주소는 `/:academyId/:schoolId/...` 형태입니다.
3. 백엔드는 ES 모듈(`import`/`export`)입니다.
4. 스타일은 SCSS 모듈과 CSS 변수만 씁니다. 색을 직접 쓰지 않습니다.
5. 화면 문구는 한국어로, 기존 표현과 맞춥니다.

---

## 7. 변경하고 확인하기

```bash
cd backend && yarn test     # Jest
cd frontend && yarn test    # Jest (CRA)
```

- 순수 로직은 `backend/src/utils/`, `frontend/src/utils/`로 빼서 테스트를 붙이면 빠릅니다.
- `documentation/`을 고쳤다면 `cd backend && yarn sync-guide-docs`도 실행합니다. 백엔드에 커밋된 안내 문서 묶음(`src/data/guideDocs.generated.js`)이 갱신됩니다. 프론트엔드 묶음은 `yarn start`·`build`·`test` 때 자동으로 만들어집니다.
- 커밋 전 Prettier로 정리하고, PR은 `dev` 브랜치로 보냅니다.
- 품질 기준은 저장소의 `.agents/rules/code-quality-standards.md`를 따릅니다.

---

## 자주 막히는 곳

| 증상 | 확인할 것 |
|------|-----------|
| 백엔드가 바로 꺼짐 | `DB_URL`·`REDIS_URL`과 Docker 컨테이너 실행 여부 |
| 로그인 화면에서 CORS 오류 | 백엔드 `URL`이 `http://localhost:3030`과 정확히 같은지(끝에 `/` 없음) |
| 로그인 실패 | 아카데미 ID를 `root`로 입력했는지, `create-owner` 성공 메시지가 나왔는지 |
| `nodemon`을 찾을 수 없음 | `yarn global add nodemon` 또는 `npx nodemon src/index.js` |

---

## 다음 문서

- [프론트엔드 개발 가이드](frontend.md) · [백엔드 개발 가이드](backend.md)
- [테스트](testing.md) · [코딩 스타일](coding-style.md)
- [시스템 아키텍처](../architecture/README.md)
