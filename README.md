<p align="center">
  <img width="100" src="https://github.com/user-attachments/assets/5ca2ed76-8aca-400c-900e-97d065690102" alt="Altsis 로고" />
</p>

<h1 align="center">Altsis</h1>

<p align="center">모든 학교를 위한 대안적인 학교 정보 시스템</p>

<p align="center">
  <a href="https://github.com/bmrdevteam/Altsis/releases"><img alt="릴리즈" src="https://img.shields.io/github/v/release/bmrdevteam/Altsis?color=0088ff&label=release" /></a>
  <a href="./LICENSE"><img alt="MIT 라이선스" src="https://img.shields.io/badge/license-MIT-blue.svg" /></a>
  <a href="https://github.com/bmrdevteam/Altsis/graphs/contributors"><img alt="기여한 사람" src="https://img.shields.io/github/contributors/bmrdevteam/Altsis?color=violet" /></a>
  <a href="https://github.com/bmrdevteam/Altsis/issues"><img alt="이슈" src="https://img.shields.io/github/issues/bmrdevteam/Altsis?color=violet" /></a>
</p>

<p align="center">
  <a href="#무엇을-할-수-있나요">기능</a> ·
  <a href="#어떤-버전을-쓸까요">버전</a> ·
  <a href="#시작하기">시작하기</a> ·
  <a href="./documentation/INDEX.md">문서</a> ·
  <a href="./documentation/en/INDEX.md">English</a> ·
  <a href="#함께-만들기">함께 만들기</a>
</p>

---

교육과정은 학교마다 다릅니다. 그런데 시스템은 왜 모두 같아야 할까요?

**Altsis(Alternative School Information System)** 는 대안학교에서 만든 오픈소스 학교 정보 시스템입니다. 수업과 평가, 학생 기록에서 보드와 결재까지 학교의 일을 한곳에서 합니다. 시간표, 강의계획서, 성적표 같은 양식과 권한은 학교가 직접 정합니다.

## 무엇을 할 수 있나요

이름은 키보드의 Alt 키에서 왔습니다. 기능도 세 개의 키로 나눕니다.

### Alt: 학교의 기본

수업을 열면 성적표까지 이어집니다. 한 번 쓴 내용이 다음 일로 넘어갑니다.

<img src="./.github/readme/alt.webp" alt="수강 신청 화면" width="720" />

- **수업:** 강의계획서로 수업을 열고, 학생이 남은 자리를 보며 수강을 신청합니다.
- **평가와 기록:** 평가를 쓰고 출석을 적습니다. 상담처럼 수업 밖의 배움도 남깁니다.
- **문서:** 성적표와 증명서에 문서번호와 학교 서명을 찍어 발급합니다.
- **맞춤 설계:** 한 아카데미에 여러 학교를 두고, 학교마다 양식을 직접 그립니다.

### Shift: 함께 쓰기

신청, 파일, 이야기가 보드 하나에 모입니다. 학기를 열지 않고 보드만 쓸 수도 있습니다.

<img src="./.github/readme/shift.webp" alt="보드의 활동 화면" width="720" />

- **활동:** 신청서, 설문, 퀴즈, 결재를 받아 표로 봅니다.
- **드라이브:** 문서, 시트, 발표, 한글 파일을 화면에서 고치고 폴더로 정리합니다.
- **채팅과 일정:** 보드에서 이야기하고, 일정 옆에 메모와 할 일을 적습니다.
- **학부모 계정:** 학부모가 자녀의 정보와 보드를 봅니다.

### Ctrl: AI 비서 Alter

Alter가 초안을 쓰고, 선생님이 정합니다.

<img src="./.github/readme/ctrl.webp" alt="Alter가 평가 문장의 초안을 쓴 화면" width="720" />

- **초안:** 안내문과 평가 문장을 학교의 글쓰기 기준에 맞춰 씁니다. 확인을 누르기 전에는 저장하지 않습니다.
- **말로 시키기:** 일정, 알림, 문서 만들기를 말로 부탁합니다.
- **권한:** 내가 볼 수 있는 것만 봅니다. AI를 켜고 한도를 정하는 일은 학교가 합니다.

화면 속 학교와 이름은 예시입니다. 기능마다 쓰는 법은 [사용자 가이드](./documentation/user-guide/README.md)와 [관리자 가이드](./documentation/admin-guide/README.md)에 있습니다.

## 어떤 버전을 쓸까요

| 버전 | 브랜치 | 누구에게 |
|------|--------|----------|
| [v1.10.0](https://github.com/bmrdevteam/Altsis/releases/tag/v1.10.0) | [`production`](https://github.com/bmrdevteam/Altsis/tree/production) | 지금 [altsis.org](https://altsis.org)에서 운영하는 버전입니다. |
| [v3.0.0-beta.1](https://github.com/bmrdevteam/Altsis/releases/tag/v3.0.0-beta.1) | [`dev`](https://github.com/bmrdevteam/Altsis/tree/dev) | 다음 버전을 미리 보는 시험판입니다. 아직 운영에는 쓰지 마세요. |

이 글과 [`documentation/`](./documentation/INDEX.md)은 3.0 시험판을 설명합니다. 드라이브, 학부모 계정, Alter처럼 v1.10.0에 없는 기능이 있습니다. 버전마다 달라진 점은 [릴리즈](https://github.com/bmrdevteam/Altsis/releases)에 있습니다.

버전 번호는 이렇게 올립니다.

- **1.10.1:** 운영 중인 버전에서 급한 문제를 고쳤을 때
- **3.0.0-beta.2:** 다음 시험판을 낼 때
- **3.0.0:** 3.0을 운영에 올리는 날

## 시작하기

### 설치하지 않고 쓰기

AEG(Altsis Educator Group)가 운영하는 서버에 아카데미를 만들어 쓰는 방법입니다. 신청 방법은 [AEG 안내](./AEG_README.md)에 있습니다.

### 직접 설치하기

Node.js 20, Yarn 1.22, MongoDB, Redis가 필요합니다. 내려받으면 `dev` 브랜치의 3.0 시험판이 열립니다.

```bash
git clone https://github.com/bmrdevteam/Altsis.git
cd Altsis
(cd backend && yarn install)
(cd frontend && yarn install)
```

`backend/.env`와 `frontend/.env`를 [개발자 빠른 시작](./documentation/developer-guide/quick-start.md#3-환경변수)대로 만든 뒤, 첫 소유자 계정을 만듭니다.

```bash
cd backend
yarn create-owner --id admin --name 관리자
```

터미널 두 개를 `Altsis` 폴더에서 열어 하나씩 실행합니다.

```bash
cd backend && yarn dev
```

```bash
cd frontend && yarn start
```

브라우저에서 `http://localhost:3030`을 열고 아카데미 이름에 `root`를 넣어 로그인합니다. 학교 서버에 올리는 방법은 [배포 및 운영](./documentation/deployment/README.md)을 보세요.

## 어디부터 읽을까요

| 나는 | 먼저 볼 곳 |
|------|-----------|
| 처음 써 보는 사람 | [따라 하기](./documentation/learn/open.md) |
| 수업을 맡은 교사 | [화면 둘러보기](./documentation/user-guide/README.md) |
| 학생 | [학생의 한 학기](./documentation/user-guide/student.md) |
| 학부모 | [학부모가 보는 화면](./documentation/user-guide/parent.md) |
| 학교를 준비하는 관리자 | [관리자 빠른 시작](./documentation/admin-guide/quick-start.md) |
| 서버를 설치하는 사람 | [설치 가이드](./documentation/getting-started/installation.md) |
| 개발에 참여하는 사람 | [개발자 빠른 시작](./documentation/developer-guide/quick-start.md) |

## 어떻게 만들었나요

| 자리 | 쓰는 것 | 자세히 |
|------|---------|--------|
| 화면 | React, TypeScript | [프론트엔드](./documentation/developer-guide/frontend.md) |
| 서버 | Node.js, Express | [백엔드](./documentation/developer-guide/backend.md) |
| 데이터 | MongoDB, Redis | [데이터베이스](./documentation/architecture/database.md) |
| 파일 | AWS S3 | [파일 저장소](./documentation/architecture/file-storage.md) |
| 배포 | GitHub Actions, Docker, AWS | [CI/CD](./documentation/deployment/ci-cd.md) |

아카데미마다 데이터베이스를 따로 둡니다. API는 [API 레퍼런스](./documentation/api-reference/README.md)에 있습니다.

## 걸어온 길

- **2016:** [별무리학교](http://bmrschool.net) 수강 신청을 위한 학습 관리 시스템 [BLMS](https://github.com/devgoodway/BLMS_OSV)를 만들었습니다. [@devgoodway](https://github.com/devgoodway)
- **2022:** 교사와 졸업생이 함께 BLMS를 발전시켜 Altsis를 만들었습니다. [@devgoodway](https://github.com/devgoodway) [@jessie129j](https://github.com/jessie129j) [@seedlessapple](https://github.com/seedlessapple) [@O-ye](https://github.com/Yeonwu)
- **2023:** Altsis를 오픈소스로 공개했습니다.
- **2024:** 다른 학교에 보급하는 교육자 모임 [AEG](./AEG_README.md)를 시작했습니다.
- **2026:** AI 비서 Alter를 더하고, 3.0 시험판을 공개했습니다.

## 함께 만들기

고칠 점이나 바라는 기능은 [이슈](https://github.com/bmrdevteam/Altsis/issues)에, 묻고 싶은 것은 [토론](https://github.com/bmrdevteam/Altsis/discussions)에 남겨 주세요. 코드를 고쳤다면 `dev` 브랜치로 풀 리퀘스트를 보냅니다.

- [기여 가이드](./CONTRIBUTING.md)
- [행동 강령](./CODE_OF_CONDUCT.md)
- [보안 정책](./SECURITY.md)

## 라이선스

[MIT](./LICENSE)
