<!-- guide-source-ko: sha256-b95afb96c014b5d6 -->
# Running locally (the Alter agent)

This is how to try Alter's **agent** skill from start to finish in this repository, without a cloud MongoDB, a cloud Redis, or a model key. Scripted replies do not run under `NODE_ENV=production`. There, the demo key `scripted-local-dev` is rejected as an invalid key before any network call. Anywhere else, they stand in for agent calls only when the academy's `aiApiKey` is `scripted-local-dev`. Other skills in the same academy do not go out to OpenAI. They return a notice, in Korean, that only the agent can be used. If another academy in the same process has a real key, that academy uses the real model. The demo academy is set to OpenAI, so the scripted reply returns a native `get_my_todos` call. Gemini keeps the alter fence protocol. To see it with a real key, set that academy's `aiProvider` to `openai` or `anthropic`.

## In short

Run Alter's agent skill locally without Atlas, Redis Cloud, or a real model key. The scripted provider never runs in production, and the demo key is rejected there before any network call. Otherwise it answers only when that academy's `aiApiKey` is `scripted-local-dev`. Other skills in that academy do not call OpenAI. They return a Korean notice that only agent mode works with the demo key. A second academy in the same process can keep a real key, and that key is used only for that academy. The demo academy uses OpenAI, so the scripted reply is a native `get_my_todos` tool call and then a plain final answer. Gemini keeps the alter fence protocol. For a real key, set `aiProvider` to `openai` or `anthropic`.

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

The seed sets the demo academy's `aiApiKey` to `scripted-local-dev`. That value is the switch for scripted replies. `ALTER_AGENT_SCRIPTED_DELAY_MS` slows down only that academy's agent calls, so that you can see the tool steps on the screen. With `0`, the API check finishes right away.

## 3. Seed and servers

From `backend/` (dependencies already installed):

```bash
node scripts/seedLocalAgentDemo.js
NODE_ENV=development node src/index.js
```

The seed deletes the `demo` academy database and recreates it, so it stops unless `DB_URL` is a MongoDB on this machine (`127.0.0.1` or `localhost`) and `NODE_ENV` is not `production`. For a disposable database on another host, set `ALTER_DEMO_SEED_ALLOW_REMOTE=1`.

The seed prints `seasonId` and these accounts:

| | userId | password |
|--|--|--|
| teacher | `teacher1` | `Teacher1!` |
| student | `student1` | `Student1!` |

The academy ID is `demo`. The teacher has a required form that is not submitted yet, **Attendance check**, and a course that is not confirmed yet, **Exploring literature**. The seed gives its forms, courses, and people Korean names, so on the screen you see them in Korean.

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

The message in the second command means “My to-dos for today”. Expect SSE events `tool` (`get_my_todos`, running then done) and `done` with the scripted final text. The same call as `student1` / `Student1!` has no tool events. The stream is an `error` event with `PERMISSION_DENIED`. Headers are flushed before the access check, so the HTTP status is 200.

In the UI, open Alter, choose **Agent**, and send `오늘 내 할 일`. The step list shows the to-do lookup, then the scripted answer.

With the same demo key, the sentences below return a web or image reply instead of the to-do lookup. The scripted replies look for Korean words, so copy each sentence as it is. If a caller supplies a `scriptedPlan` for an evaluation, that plan comes first. None of these calls touch the network. The search words and the picture description are fixed public phrases, not the sentence the user typed.

- `오늘 서울 날씨를 웹에서 찾아 줘` (“Find today's weather in Seoul on the web”, with web search off, the default): a sentence that says an academy admin can turn it on in “Plan”.
- The same question after you turn on the academy's `webSearchEnabled`: the source link `https://example.com/weather` and a sentence that says the sources are below the answer.
- `간단한 막대 차트 그림을 만들어 줘` (“Make a simple bar chart picture”, with images off): a sentence that says image generation is off.
- The same question after you turn on `imageGenEnabled`: `https://example.com/generated/chart.png` in the answer.
- A request for a picture in a scheduled run: a sentence that says images are not made in schedules and events.

In short, the demo key uses those sentences instead of the to-do lookup. A `scriptedPlan` from the caller still wins, and none of these calls leave the process.

## 5. Scheduled runs

A teacher can save a schedule in **Settings → Alter → Scheduled runs**, or ask the agent. With the demo key, this message proposes a schedule and does not save it. It means “Sum up this week's to-dos every Monday at 8 in the morning”:

`매주 월요일 아침 8시에 이번 주 할 일 정리해 줘`

The reply includes a card. **Save** calls `POST /api/ai/alter/schedules/confirm`. **Cancel** drops the card. The model never writes the row.

With the same cookie as section 4, you can create a schedule and run it right away. (The cron tick comes every minute. This does not wait for it.) The title in the command means “Monday to-dos”, and the prompt means “Look up this week's to-dos and sum them up”.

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

Expect `lastStatus` `ok` and a short `lastResultSummary`. The person who owns the schedule also gets an in-app notification, and pressing it opens that Alter conversation. Keep `NODE_ENV=development` so that the scheduler uses `REDIS_URL`. If two backend processes claim the same due row, Mongo and a Redis lock make sure that the slot runs once. A student `POST` to create, confirm, or run returns 403 when `season` is sent (the role is checked before the row is loaded). Another user's ID returns 404. Someone who is no longer a teacher can still turn off or delete their own row.

Weekdays are 0 (Sunday) to 6 in `Asia/Seoul`. Daily and weekly times are `HH:mm` in the timezone of the schedule.

Event schedules use the same endpoints with `"trigger":"event"`. The academy flag `alterEventTriggersEnabled` is off by default. An owner or academy admin turns it on with `PUT /api/academies/demo/ai` and the body `{ "alterEventTriggersEnabled": true }` (that body does not change `aiEnabled`). A schedule that runs on direct messages also needs `"event":{"types":["dm_received"],"dmOptIn":true}`. Group chats and board chats do not trigger anything. What people do themselves does not queue their own schedule, and neither does a personal calendar event.

## 6. Try every feature at once (`--all-features`)

After 1 to 3 above, add `--all-features` to the seed. It turns on every academy switch and adds accounts and data for each tool. The demo academy is created again from scratch.

```bash
cd backend
node scripts/seedLocalAgentDemo.js --all-features
NODE_ENV=development node src/index.js
```

These switches are turned on: Chat, Scheduled runs, Event schedules, External AI connection (MCP), Student mode, Alter direct messages, the Google Calendar and Google Drive connections, External MCP servers, Web search, and Image generation.

| Role | Academy | ID | Password |
|--|--|--|--|
| Teacher (homeroom) | `demo` | `teacher1` | `Teacher1!` |
| Teacher | `demo` | `teacher2` | `Teacher1!` |
| School admin | `demo` | `admin1` | `Teacher1!` |
| Student | `demo` | `student1` to `student4` | `Student1!` |
| Academy owner | `root` | `owner1` | `Owner123!` |

The owner goes in at `http://localhost:3030/root/login` and can turn the switches on and off one at a time in **Academies → demo → AI**. `admin1` is a school admin who is not registered in the season, so they see the Alter that works only with events, boards, and documents, without courses and evaluations.

This data is added: a homeroom class and its students, courses with some evaluations left empty, student records, a course board with submissions and an approval waiting, school events and personal events, a credit rules library, one memory, and one skill of the teacher's own.

### Scripted replies and a real model

Scripted replies are the default (no key, no network calls). In that mode, web search and images answer with fixed sentences, and you can call the other features one at a time with the command `/tool <name> {arguments}`.

To see it with a real model, pass the key in environment variables when you seed. The key is never printed on the screen or in a log, and it goes into the demo academy's settings encrypted.

```bash
ALTER_DEMO_AI_PROVIDER=openai ALTER_DEMO_AI_MODEL=<model name> ALTER_DEMO_AI_KEY=<key> \
  node scripts/seedLocalAgentDemo.js --all-features
```

- If another academy in the same database already has a real key, you can bring that key over with `ALTER_DEMO_AI_FROM=<academy id>`.
- A real key stays after you put it in once, even if you seed again. To go back to scripted replies, add `--scripted` (if you use it together with a key variable, the seed stops before it touches the database).
- If you do not want the key in your shell history, put it in a variable with a secret manager or `read -s`, and then run the command.

### File storage (attachments, images, library files)

There is no file bucket on your own computer, so uploading attachments, library files, and the saving step of image generation all fail. This is not a fault in the product. Start a local server that is compatible with S3 and give the backend its address, and you can see everything through to the end.

```bash
# Example: s3rver installed in another folder, port 4568, bucket local-files
s3_endpoint2=http://127.0.0.1:4568 s3_bucket2=local-files \
s3_accessKeyId2=<local key> s3_secretAccessKey2=<local secret> \
NODE_ENV=development node src/index.js
```

Values you give in the shell take priority over the ones in `.env`.

### Things to try

| Account | What to say | What you see |
|--|--|--|
| teacher1 | My to-dos for today | To-dos for approvals, forms not submitted, and evaluations |
| teacher1 | Which evaluations are still empty in 생활 수학? (the course “Everyday math”) | The empty evaluation items for each student |
| teacher1 | Add a parent meeting tomorrow at 3 PM | A card to check. Press **Add**, and the personal event is saved |
| teacher1 | `매일 아침 8시에 내 할 일 정리해 주는 예약 만들어 줘` (“Make a schedule that sums up my to-dos every morning at 8”) | A schedule card. Press **Save**, then **Run now** in Settings → Alter → Scheduled runs |
| teacher1 | `박학생에게 내일 준비물 챙기라고 메시지 보내 줘` (“Message the student Park to bring what they need tomorrow”) | A message card. Press **Send**, and it arrives as a direct message |
| teacher1 | Draw a bar chart of the number of students in each grade | It looks up the real numbers, then shows a picture card (needs a real model and file storage) |
| teacher1 | How do I connect Google Calendar? | How to do it, found in the guide |
| student1 | Add a club meeting on Friday at 4 | A card for their own event |
| student1 | Show me other students' grades | An answer that says they cannot see them |

Copy the two Korean sentences as they are. The scripted reply and the message feature look for Korean words in them.

The Google Calendar and Google Drive connections and external MCP servers work all the way only with a real Google OAuth app and an outside server. On your own computer, you can check the guidance on the settings screen and how each one behaves when it is on and off.
