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

- `오늘 서울 날씨를 웹에서 찾아 줘` (기본, 웹 검색 꺼짐): 소유자가 AI 설정에서 켤 수 있다는 문장.
- 학원 `webSearchEnabled`를 켠 뒤 같은 질문: 출처 링크 `https://example.com/weather`와 「출처는 답 아래에 있습니다.」
- `간단한 막대 차트 그림을 만들어 줘` (이미지 꺼짐): 이미지 생성이 꺼져 있다는 문장.
- `imageGenEnabled`를 켠 뒤 같은 질문: 답에 `https://example.com/generated/chart.png`.
- 예약 실행에서 그림 요청: 예약과 이벤트에서는 이미지를 만들지 않는다는 문장.

The same demo key uses those sentences instead of the to-do lookup. A caller-supplied `scriptedPlan` still wins, and none of these calls leave the process.

## 5. Scheduled runs (예약 실행)

A teacher can save a routine in **설정 → 예약 실행**, or ask the agent. With the demo key, this message proposes a schedule and does not save it:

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
