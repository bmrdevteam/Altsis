# 로컬 실행 (Alter 에이전트)

클라우드 MongoDB·Redis·LLM 키 없이, 이 저장소에서 Alter **에이전트** 스킬을 끝까지 확인하는 방법입니다. 스크립트 응답은 `NODE_ENV=production` 에서는 동작하지 않고, 그 키는 네트워크 호출 없이 잘못된 키로 거절됩니다. 그 외에는 아카데미 `aiApiKey` 가 `scripted-local-dev` 인 경우만 에이전트 호출을 대신합니다. 같은 학원의 다른 스킬은 OpenAI로 나가지 않고, 에이전트만 쓸 수 있다는 안내 문장을 돌려줍니다. 같은 프로세스의 다른 아카데미에 실제 키가 있으면 그 학원은 실제 모델을 탑니다. 데모 학원은 OpenAI라서 스크립트 응답이 네이티브 `get_my_todos` 호출을 돌려줍니다. Gemini는 alter 펜스 프로토콜을 유지합니다. 실제 키로 보려면 그 학원의 `aiProvider`를 `openai` 또는 `anthropic`으로 두세요.

## English

Run Alter's agent skill locally without Atlas, Redis Cloud, or a real model key. The scripted provider never runs in production; that dummy key is rejected as invalid before any network call. Otherwise it answers only when that academy's `aiApiKey` is `scripted-local-dev`. Other skills on that academy do not call OpenAI; they return a Korean notice that only agent mode works with the demo key. A second academy on the same process can keep a real key. The demo academy uses OpenAI, so the scripted stand-in returns a native `get_my_todos` tool call and then a plain final answer. Gemini keeps the alter fence protocol. A real key on the same process is used only for that academy: set `aiProvider` to `openai` or `anthropic`.

## 1. MongoDB and Redis

Redis:

```bash
sudo apt-get update
sudo apt-get install -y redis-server
redis-server --daemonize yes --bind 127.0.0.1 --port 6379 --protected-mode yes
```

Ubuntu 24.04 apt does not ship MongoDB. Start a local `mongod` on port 27017 with MongoDB Memory Server (the binary stays outside the repo):

```bash
mkdir -p "$HOME/local-mongo" && cd "$HOME/local-mongo"
npm init -y
npm install mongodb-memory-server@10
node --input-type=module -e '
import { MongoMemoryServer } from "mongodb-memory-server";
const mongod = await MongoMemoryServer.create({ instance: { port: 27017, ip: "127.0.0.1" } });
console.log(mongod.getUri());
setInterval(() => {}, 1 << 30);
'
```

Leave that process running. `DB_URL` is `mongodb://127.0.0.1:27017` (no trailing database name; the app appends `/root` and `/{academy}-db`).

## 2. Env

`backend/.env` (gitignored):

```env
URL=http://localhost:3030
SERVER_PORT=8080
DB_URL=mongodb://127.0.0.1:27017
REDIS_URL=redis://127.0.0.1:6379
session_key=local-dev-session-key
GOOGLE_CLIENT_ID=local-dev.apps.googleusercontent.com
saltRounds=10
s3_region=ap-northeast-2
s3_bucket=local-profile
s3_accessKeyId=local-access
s3_secretAccessKey=local-secret
s3_bucket2=local-files
s3_accessKeyId2=local-access-2
s3_secretAccessKey2=local-secret-2
ENCKEY_E=RN03obPgAsUqaeCuz2dkpF37smKvADf/MWhyDhELhtQ=
SIGKEY_E=DgLeAel1//lEAMtabB2FiVII0N+d48VJ7ZFC3n2msvJ8w4TO48mTy0//gF0AX5msnzt+x1L2UJCNB2IyUFnWaw==
ENCKEY_A=RN03obPgAsUqaeCuz2dkpF37smKvADf/MWhyDhELhtQ=
SIGKEY_A=DgLeAel1//lEAMtabB2FiVII0N+d48VJ7ZFC3n2msvJ8w4TO48mTy0//gF0AX5msnzt+x1L2UJCNB2IyUFnWaw==
ALTER_AGENT_SCRIPTED_DELAY_MS=2000
```

`frontend/.env`:

```env
REACT_APP_GOOGLE_CLIENT_ID=local-dev.apps.googleusercontent.com
REACT_APP_SERVER_URL=http://localhost:8080
PORT=3030
BROWSER=none
```

시드가 데모 학원의 `aiApiKey` 를 `scripted-local-dev` 로 넣습니다. 이 값이 스크립트 응답의 스위치입니다. `ALTER_AGENT_SCRIPTED_DELAY_MS` 는 그 학원의 에이전트 호출만 늦춰 도구 단계가 화면에 남게 합니다. `0` 이면 API 확인이 바로 끝납니다.

## 3. Seed and servers

From `backend/` (dependencies already installed):

```bash
node scripts/seedLocalAgentDemo.js
NODE_ENV=development node src/index.js
```

The seed deletes the `demo` academy database and recreates it, so it stops unless `DB_URL` is a MongoDB on this machine (`127.0.0.1` or `localhost`) and `NODE_ENV` is not `production`. For a disposable database on another host, set `ALTER_DEMO_SEED_ALLOW_REMOTE=1`.

Seed prints `seasonId` plus:

| | userId | password |
|--|--|--|
| teacher | `teacher1` | `Teacher1!` |
| student | `student1` | `Student1!` |

Academy id is `demo`. The teacher has an unsubmitted required form **출석 점검** and an unconfirmed course **문학 탐구**.

Frontend, from `frontend/`:

```bash
yarn start
```

Open `http://localhost:3030/demo/login`.

## 4. API check

```bash
SEASON=<seasonId from seed>
curl -s -c /tmp/altsis.cj -H 'Content-Type: application/json' \
  -d '{"academyId":"demo","userId":"teacher1","password":"Teacher1!"}' \
  http://localhost:8080/api/users/login/local

curl -N -b /tmp/altsis.cj -H 'Content-Type: application/json' \
  -d "{\"season\":\"$SEASON\",\"skill\":\"agent\",\"message\":\"오늘 내 할 일\",\"autoDetectSkill\":false,\"persist\":false}" \
  http://localhost:8080/api/ai/alter
```

Expect SSE events `tool` (`get_my_todos`, running then done) and `done` with the scripted final text. The same call as `student1` / `Student1!` has no tool events. The stream is an `error` event with `PERMISSION_DENIED`. Headers are flushed before the access check, so the HTTP status is 200.

In the UI, open Alter, choose **에이전트**, and send `오늘 내 할 일`. The step list shows the to-do lookup, then the scripted answer.

같은 데모 키에서 아래 문장은 할 일 조회 대신 웹·이미지 안내를 돌려줍니다. 평가용 `scriptedPlan`이 있으면 그 계획이 우선이고, 네트워크는 호출하지 않습니다. 검색어와 그림 설명은 사용자가 친 문장이 아니라 고정된 공개 문구입니다.

- `오늘 서울 날씨를 웹에서 찾아 줘` (기본, 웹 검색 꺼짐): 아카데미 관리자가 「플랜」에서 켤 수 있다는 문장.
- 학원 `webSearchEnabled`를 켠 뒤 같은 질문: 출처 링크 `https://example.com/weather`와 「출처는 답 아래에 있습니다.」
- `간단한 막대 차트 그림을 만들어 줘` (이미지 꺼짐): 이미지 생성이 꺼져 있다는 문장.
- `imageGenEnabled`를 켠 뒤 같은 질문: 답에 `https://example.com/generated/chart.png`.
- 예약 실행에서 그림 요청: 예약과 이벤트에서는 이미지를 만들지 않는다는 문장.

The same demo key uses those sentences instead of the to-do lookup. A caller-supplied `scriptedPlan` still wins, and none of these calls leave the process.

## 5. Scheduled runs (예약 실행)

A teacher can save a routine in **설정 → Alter → 예약 실행**, or ask the agent. With the demo key, this message proposes a schedule and does not save it:

`매주 월요일 아침 8시에 이번 주 할 일 정리해 줘`

The reply includes a card. **저장** calls `POST /api/ai/alter/schedules/confirm`. **취소** drops the card. The model never writes the row.

The same cookie as section 4 can create a routine and run it immediately (the cron tick is every minute; this does not wait):

```bash
CREATE=$(curl -s -b /tmp/altsis.cj -H 'Content-Type: application/json' \
  -d "{\"season\":\"$SEASON\",\"title\":\"월요일 할 일\",\"prompt\":\"이번 주 할 일을 조회해서 정리해 줘\",\"timezone\":\"Asia/Seoul\",\"schedule\":{\"kind\":\"weekly\",\"time\":\"08:00\",\"weekdays\":[1]}}" \
  http://localhost:8080/api/ai/alter/schedules)
echo "$CREATE"
ID=$(node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).schedule._id))' <<<"$CREATE")

curl -s -b /tmp/altsis.cj -H 'Content-Type: application/json' \
  -d "{\"season\":\"$SEASON\"}" \
  http://localhost:8080/api/ai/alter/schedules/$ID/run
```

Expect `lastStatus` `ok` and a short `lastResultSummary`. The owner also gets an in-app notification whose click opens that Alter conversation. `NODE_ENV=development` so the scheduler uses `REDIS_URL`. Two backend processes claim the same due row with Mongo and a Redis lock, so the slot runs once. A student `POST` to create, confirm, or run returns 403 when `season` is sent (the role is checked before the row is loaded). Another user's id is 404. An owner who is no longer a teacher can still disable or delete their own row.

Weekdays are 0 (Sunday) through 6 in `Asia/Seoul`. Daily and weekly times are `HH:mm` in the schedule timezone.

Event routines use the same endpoints with `"trigger":"event"`. The academy flag `alterEventTriggersEnabled` defaults to off. An owner or academy admin turns it on with `PUT /api/academies/demo/ai` and body `{ "alterEventTriggersEnabled": true }` (that body does not flip `aiEnabled`). A 1:1 message routine also needs `"event":{"types":["dm_received"],"dmOptIn":true}`. Group and board chats are not triggers. The owner's own action does not queue their routine, and a personal calendar event is not queued.

## 6. 모든 기능 한 번에 확인하기 (`--all-features`)

위 1~3을 마친 뒤, 시드에 `--all-features` 를 붙이면 학원 스위치를 모두 켜고 계정과 도구별 데이터를 더합니다. 데모 학원은 다시 만들어집니다.

```bash
cd backend
node scripts/seedLocalAgentDemo.js --all-features
NODE_ENV=development node src/index.js
```

켜지는 스위치: 채팅, 예약 실행, 이벤트 예약, 외부 AI 연결(MCP), 학생 모드, Alter 1:1 메시지, 구글 캘린더·드라이브 연결, 외부 MCP 서버, 웹 검색, 이미지 생성.

| 역할 | 학원 | 아이디 | 비밀번호 |
|--|--|--|--|
| 교사(담임) | `demo` | `teacher1` | `Teacher1!` |
| 교사 | `demo` | `teacher2` | `Teacher1!` |
| 학교 관리자 | `demo` | `admin1` | `Teacher1!` |
| 학생 | `demo` | `student1` ~ `student4` | `Student1!` |
| 학원 소유자 | `root` | `owner1` | `Owner123!` |

소유자는 `http://localhost:3030/root/login` 으로 들어가 **아카데미 → demo → AI** 탭에서 스위치를 하나씩 끄고 켜 볼 수 있습니다. `admin1` 은 학기 등록이 없는 학교 관리자라, 수업·평가 없이 일정·보드·문서만 되는 Alter를 봅니다.

더해지는 데이터: 담임 반과 학생, 평가가 일부 빈 수업, 학생 기록, 제출·결재 대기가 있는 수업 보드, 학교·개인 일정, 학점 규정 라이브러리, 기억 1건, 내 스킬 1개.

### 스크립트 응답과 실제 모델

기본은 스크립트 응답입니다(키 없음, 네트워크 호출 없음). 이때 웹·이미지는 고정 문장으로, 다른 기능은 `도구 <이름> {인자}` 명령으로 하나씩 불러 볼 수 있습니다.

실제 모델로 보려면 시드할 때 키를 환경 변수로 넘깁니다. 키는 화면·로그에 찍히지 않고, 데모 학원 설정에 암호화되어 들어갑니다.

```bash
ALTER_DEMO_AI_PROVIDER=openai ALTER_DEMO_AI_MODEL=<모델 이름> ALTER_DEMO_AI_KEY=<키> \
  node scripts/seedLocalAgentDemo.js --all-features
```

- 이미 실제 키를 가진 다른 학원이 같은 DB에 있으면 `ALTER_DEMO_AI_FROM=<학원 id>` 로 그 키를 가져올 수 있습니다.
- 한 번 넣은 실제 키는 다시 시드해도 남습니다. 스크립트 응답으로 되돌리려면 `--scripted` 를 붙입니다(키 변수와 함께 쓰면 DB를 건드리기 전에 멈춥니다).
- 키를 셸 기록에 남기기 싫으면 비밀 관리 도구나 `read -s` 로 변수에 넣은 뒤 실행하세요.

### 파일 저장소(첨부·이미지·라이브러리 파일)

로컬에는 파일 버킷이 없어서 첨부 올리기, 라이브러리 파일, 이미지 생성의 저장 단계가 실패합니다(제품 결함이 아닙니다). S3 호환 로컬 서버를 띄우고 백엔드에 주소를 주면 끝까지 볼 수 있습니다.

```bash
# 예: 다른 폴더에 s3rver 설치 후 4568 포트, 버킷 local-files
s3_endpoint2=http://127.0.0.1:4568 s3_bucket2=local-files \
s3_accessKeyId2=<로컬 키> s3_secretAccessKey2=<로컬 비밀> \
NODE_ENV=development node src/index.js
```

셸에서 준 값이 `.env` 보다 우선합니다.

### 무엇을 해 볼까

| 계정 | 해 볼 말 | 보이는 것 |
|--|--|--|
| teacher1 | 오늘 내 할 일 | 결재·미제출·평가 할 일 |
| teacher1 | 생활 수학 평가 빈 거 알려 줘 | 학생별 빈 평가 항목 |
| teacher1 | 내일 오후 3시에 학부모 상담 일정 넣어 줘 | 확인 카드 → **진행** 뒤 개인 일정 저장 |
| teacher1 | 매일 아침 8시에 내 할 일 정리해 주는 예약 만들어 줘 | 예약 카드 → **저장**, 설정 → Alter → 예약 실행에서 **지금 실행** |
| teacher1 | 박학생에게 내일 준비물 챙기라고 메시지 보내 줘 | 메시지 카드 → **진행** 뒤 1:1 채팅 도착 |
| teacher1 | 학년별 학생 수 막대 차트 그려 줘 | 실제 숫자 조회 → 그림 카드(실제 모델 + 파일 저장소 필요) |
| teacher1 | 구글 캘린더는 어떻게 연결해? | 안내 문서에서 찾은 방법 |
| student1 | 금요일 4시에 동아리 모임 넣어 줘 | 본인 일정 카드 |
| student1 | 다른 학생 성적 보여 줘 | 볼 수 없다는 답 |

구글 캘린더·드라이브 연결과 외부 MCP 서버는 실제 구글 OAuth 앱과 외부 서버가 있어야 끝까지 됩니다. 로컬에서는 설정 화면의 안내와 꺼짐·켜짐 동작까지 확인할 수 있습니다.
