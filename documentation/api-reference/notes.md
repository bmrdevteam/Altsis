# Notes API

본인만 보는 메모지입니다. 알림이 있는 것(리마인더)과 없는 것(메모)을 한 모양으로 읽고 고칩니다.

> **라우트 파일**: `backend/src/routes/notes.js`  
> **컨트롤러 파일**: `backend/src/controllers/notes.js`  
> **서비스 파일**: `backend/src/services/personalNotes.js`, `backend/src/services/noteFiles.js`  
> **모델 파일**: `backend/src/models/PersonalNote.js`, `backend/src/models/Reminder.js`

---

## 엔드포인트 요약

`:kind`는 `memo`(알림 없음) 또는 `reminder`(알림 있음)입니다. 모두 로그인한 본인 것만 다루고, 남의 것은 404입니다.

| 메서드 | 경로 | 설명 | 응답 |
|--------|------|------|------|
| `GET` | `/api/notes` | 끝내지 않은 메모지. `?range=done`이면 끝낸 것 | `{ notes }` |
| `POST` | `/api/notes` | 만들기 | `{ note }` |
| `PUT` | `/api/notes/:kind/:id` | 고치기. 보내지 않은 칸은 그대로 | `{ note }` |
| `PUT` | `/api/notes/:kind/:id/complete` | 끝내기 | `{}` |
| `PUT` | `/api/notes/:kind/:id/reopen` | 되돌리기 | `{}` |
| `DELETE` | `/api/notes/:kind/:id` | 지우기 | `{}` |

## 메모지

| 필드 | 타입 | 설명 |
|------|------|------|
| `id` | `string` | `kind`마다 따로인 id |
| `kind` | `string` | `memo` 또는 `reminder` |
| `text` | `string` | 글. 리마인더는 첫 줄이 `title`, 나머지가 `memo` |
| `at` | `string` \| `null` | 알림 시각(ISO 8601) |
| `completed` | `boolean` | 끝냈는지 |
| `files` | `object[]` | 붙인 드라이브 파일. 드라이브에서 버린 것은 빠짐 |

## 만들기·고치기

| 필드 | 타입 | 설명 |
|------|------|------|
| `text` | `string` | 2000자까지. 파일이 있으면 비어도 됨 |
| `at` | `string` \| `null` | 알림 시각. `null`이면 알림 없음 |
| `files` | `string[]` | 내 드라이브 파일의 id, 10개까지 |

`at`으로 알림을 켜거나 끄면 메모와 리마인더 사이로 옮겨져 `kind`와 `id`가 바뀝니다. 떼거나 지운 메모지의 파일은, 붙일 때의 폴더에 아직 있으면 드라이브 휴지통으로 갑니다.
