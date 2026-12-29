# 접속과 파일 전송 세기

서버를 거치지 않는 두 가지는 AWS가 남기는 접근 기록으로 센다.

| 세는 것 | 기록 | 버킷 안의 자리 |
| --- | --- | --- |
| 접속: 화면을 새로 연 횟수, 사람과 봇 | CloudFront 표준 기록 | `visits/` |
| 파일 전송: 내려받은 횟수와 크기 | S3 서버 접근 기록 | `files/` |

로그인한 사람의 요청과 MCP는 서버가 센다(`backend/src/services/usage/meter.js`). 아래를 하지 않아도 이 둘은 쌓인다.

모은 것은 소유자의 「사용량」 화면에서 본다(`backend/src/services/usage/report.js`).

## 켜기

순서대로 한다. 파일 버킷과 같은 리전(서울)에서 한다.

1. S3에 기록만 두는 새 버킷을 만든다. 모든 공개 접근을 막아 둔다.
2. 그 버킷의 「관리」에서 수명 주기 규칙을 만들어 모든 객체를 7일 뒤 지운다. 기록에는 IP 주소와 공유 링크의 비밀 글자가 들어 있다.
3. CloudFront 배포의 「Logging」에서 S3로 보내는 표준 기록을 만든다. 형식은 `w3c`, 앞자리는 `visits/`이고 칸은 `date`, `sc-bytes`, `cs-method`, `cs-uri-stem`, `cs(Referer)`, `cs(User-Agent)`면 된다. `c-ip`를 빼면 IP 주소가 아예 남지 않는다.
4. 파일이 있는 두 버킷(`s3_bucket`, `s3_bucket2`)의 「속성」에서 「서버 액세스 로깅」을 켜고 새 버킷의 `files/`로 보낸다.
5. 서버가 쓰는 열쇠(`s3_accessKeyId2`)의 IAM 사용자에게 새 버킷의 `s3:ListBucket`과 `s3:GetObject`를 허용한다.
6. GitHub 비밀 값 `USAGE_LOG_BUCKET`에 새 버킷 이름을 넣고 서버를 다시 배포한다.

## 세는 방법

- 하루 한 번 지난 이틀을 처음부터 다시 세어 바꿔 적는다. 늦게 온 기록이 들어오고, 두 번 돌아도 결과가 같다.
- 주소에 학원이 없는 접속(`/login`, `/guide`)은 뿌리 학원에 모은다.
- 봇은 이름을 밝힌 것만 가린다(`backend/src/constants/bots.js`). 사람의 브라우저를 움직이는 AI는 사람으로 센다.
- 나눠 적은 줄(`UsageStat`)은 90일 뒤 저절로 지워진다. 학원의 하루 합계(`RequestStat`)는 남는다.
