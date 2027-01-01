# 영어 용어집

화면 문구는 한국어 사전(`locales/ko`)에만 쓰고, 영어(`locales/en`)는 이 표에 맞춰 채운다.
빠진 키는 `node .github/scripts/i18n-fill.mjs`가 찾아 주고(걸리는 용어도 함께 보여 준다), `--apply`가 넣는다.
표는 지금 영어 사전에서 가장 많이 쓰인 말이다. 표에 없는 말은 같은 영역의 이웃 키를 따르고, 새 용어가 생기면 줄을 더한다.
표의 줄은 `| 한국어 | 영어 | 쓰임 |` 모양을 지킨다(명령이 읽는다). 한국어 칸의 「·」는 같은 뜻의 다른 꼴이다.
영어 안내 문서(`documentation/en/`)도 이 표의 용어를 쓴다 — 화면에 보이는 메뉴·단추 이름은 영어 사전의 글자 그대로 적는다.

## 문체

- **짧은 UI 영어, 문장 꼴 대문자**: 첫 낱말만 대문자(`School name`, `Download template`). 이름(Alter, Altsis, Google)만 예외.
- **단추·메뉴·탭은 동사나 명사로 짧게, 마침표 없이**: `Save`, `Add event`, `Notifications`.
- **마침표는 한국어를 따른다**: 한국어가 마침표로 끝나면 영어도, 없으면 영어도 없다(`아이디를 입력해주세요` → `Enter an ID`). 물음표도 같다.
- **「…해 주세요」는 명령형으로**(`Enter a name`). `Please`는 「다시 시도해 주세요」(`Please try again.`)처럼 사과가 따르는 자리에만.
- **실패는 `Could not …`**(「…하지 못했습니다」), 금지는 `cannot`. `Failed to`는 쓰지 않는다.
- **부정은 줄이지 않고 풀어 쓴다**: `Could not`·`cannot`·`do not`·`is not`·`has not`(`Couldn't`·`can't`·`don't`로 쓰지 않는다). 사전 전체에서 풀어 쓴 꼴이 더 많아 그쪽으로 맞췄다. 다만 `alter` 영역(Alter가 말하는 글·Alter 패널)은 대화 말투라 줄임꼴(`couldn't`·`can't`·`don't`·`isn't`)을 쓰고, 그 안에서는 풀어 쓴 꼴을 섞지 않는다. 말투만 다르고 용어는 이 표와 같다.
- **묻는 말**: 「삭제할까요?」 → `Delete …?`(`Are you sure`를 붙이지 않는다). 무엇인지 적지 않은 「정말 삭제하시겠습니까?」는 `Really delete it?`. 되돌릴 수 없으면 `This cannot be undone.`
- **진행 중**: `Saving…`(줄임표 한 글자). 한국어가 `...`이면 영어도 `...`로 둔다.
- **이름을 따올 때는 굽은 따옴표**: `“{{name}}”`. 한국어의 「」를 영어에 두지 않는다.
- **자리표시 `{{이름}}`과 꾸밈 태그(`<b>`, `<c>`)는 한국어와 같은 이름으로 그대로** 둔다(자리만 옮긴다). 검사가 이름 집합을 견준다.
- **수가 끼는 문구는 `…One`/`…Many` 두 키**: 한국어는 두 키에 같은 글자, 영어는 `{{n}} file` / `{{n}} files`. 코드는 `countKey(…)`로 고른다. `file(s)`로 얼버무리지 않는다.
- **단위는 띄운다**: `{{n}}명` → `{{n}} students`(무엇인지 명사를 적는다), `{{n}}점` → `{{n}} pts`.
- **사용자·학교가 만든 이름은 옮기지 않는다**(보드·양식·수업 이름, 학년 값). 파일 머리글·판별 낱말처럼 글자 그대로 써야 하는 한글만 영어 사전에 남기고 `enNoHangul.test.ts`에 까닭을 적는다.
- **미국식 철자**: `canceled`·`canceling`, `color`.
- **용량은 붙여 쓴다**: `20MB`, `{{mb}}MB`. 남은 시간은 짧게 `In {{n}}m`·`{{n}}d ago`, 미리 알림은 `15 min before`.
- **검색 칸 안내는 `Search title, author`** 꼴(괄호·`or` 없이 쉼표로).

## 조직·사람

| 한국어 | 영어 | 쓰임 |
|---|---|---|
| 학원 | Academy | |
| 학교 | School | |
| 학기 · 시즌 | Season | Term·Semester로 쓰지 않는다 |
| 학년도 | School year | |
| 학년 | Grade | |
| 소유자 | Owner | |
| 관리자 | Admin | 보드·채팅방의 관리자는 Manager |
| 교사 | Teacher | |
| 담임 | Homeroom teacher | |
| 학생 | Student | |
| 학부모 | Parent | |
| 사용자 | User | |
| 멤버 | Member | |
| 그룹 | Group | |
| 역할 | Role | |
| 등급 | Role | 계정의 관리자·매니저·멤버. Grade는 학년에만 쓴다 |
| 권한 | Permission | 들어갈 수 있는지는 access |

## 수업

| 한국어 | 영어 | 쓰임 |
|---|---|---|
| 수업 | Course | 한 번의 수업 시간은 class |
| 담당 수업 | Courses I teach | 남의 수업·통계 항목은 Courses taught |
| 수업 개설 | Open a course | 권한 이름은 Course opening permission. Create로 쓰지 않는다 |
| 개설 수업 | Courses I opened | 남의 수업·통계 항목은 Courses opened |
| 수강 현황 | Enrollment status | |
| 강의계획서 | Syllabus | |
| 강의실 | Classroom | Room으로 쓰지 않는다(채팅의 방과 헷갈린다) |
| 수강신청 | Enrollment | |
| 수강생 | Students | 문장에서는 enrolled students |
| 정원 | Capacity | |
| 과목 | Subject | |
| 학점 | Credits | |
| 교시 | Period | |
| 시간표 | Timetable | |
| 출석 | Attendance | 상태 값은 Present |

## 보드·일정

| 한국어 | 영어 | 쓰임 |
|---|---|---|
| 보드 | Board | |
| 활동 | Activity | |
| 문서 | Document | 보드의 문서 탭과 좁은 탭은 Docs |
| 채팅 | Chat | |
| 대화 | Conversation | Alter와의 대화. 사람 사이는 Chat |
| 메시지 | Message | 1:1은 Direct messages |
| 드라이브 | Drive | 보드의 드라이브 탭. 구글 것은 늘 「구글 드라이브」 / Google Drive |
| 내 드라이브 | My drive | |
| 보드 드라이브 | Board drive | |
| 받은 파일 | Received files | |
| 글 | Post | 보드의 글. 입력한 글자는 text |
| 댓글 | Comment | |
| 답글 | Reply | |
| 공지 | Notice | |
| 설문 | Survey | |
| 퀴즈 | Quiz | |
| 할 일 | To-do | 여럿은 To-dos |
| 일정 | Event | 메뉴 이름만 Schedule |
| 캘린더 | Calendar | |
| 알림 | Notification | 목록·설정 이름은 Notifications. 알림 창의 제목은 Notice |
| 리마인더 | Reminder | 화면에서는 알림이 있는 메모 |
| 메모 | Note | 일정 패널·종·메모 화면의 메모지 |
| 목표 | Goal | 채울 수치는 Target |
| 초대 | Invitation | 동사는 Invite |

## 양식·기록

| 한국어 | 영어 | 쓰임 |
|---|---|---|
| 양식 | Form | |
| 응답 | Response | |
| 제출 | Submit | 명사는 Submission |
| 초안 | Draft | |
| 결재 | Approval | |
| 결재선 | Approval line | |
| 결재자 | Approver | |
| 승인 | Approve | 명사 Approval, 상태 Approved |
| 반려 | Reject | 상태 Rejected |
| 회람 | Circulation | |
| 회람자 | Reader | |
| 발급 | Issue | |
| 기록 | Record | |
| 평가 | Evaluation | 수업·학생 평가(수업의 평가 탭·평가 양식·평가 항목). 활동·양식의 평가 모드는 Assessment |
| 평가 항목 | Evaluation item | |
| 채점 | Grading | 양식 평가 모드에서 점수를 매기는 일. 「평가 기준」은 Grading criteria |
| 점수 | Score | 단위는 pt·pts |
| 루브릭 | Rubric | |
| 휴지통 | Trash | |

## Alter·설정

| 한국어 | 영어 | 쓰임 |
|---|---|---|
| 지침 | Guideline | Alter 라이브러리의 갈래. 여럿은 Guidelines. 양식 챗봇에 적는 지침은 Instructions |
| 학습정보 | Reference | Alter 라이브러리의 갈래. Knowledge로 쓰지 않는다 |
| 문서 점검 | Document review | 좁은 탭에서는 Doc review. 「점검」은 review(Check로 쓰지 않는다. 「확인」이 Check) |
| 스킬 | Skill | |
| 라이브러리 | Library | |
| 예약 | Schedule | 예약 실행은 Scheduled runs. Routine으로 쓰지 않는다 |
| 설정 | Settings | 동사는 Set |
| 테마 | Theme | |
| 백업 | Backup | |
| 사이트 | Website | |
| 로그인 | Sign in | 명사·꾸밈말은 Sign-in(Social sign-in). Log in으로 쓰지 않는다 |
| 로그아웃 | Sign out | |
| 비밀번호 | Password | |
| 아이디 | ID | |
| 이메일 | Email | |

## 동작·상태

| 한국어 | 영어 | 쓰임 |
|---|---|---|
| 저장 | Save | |
| 삭제 | Delete | 목록에서 빼는 것은 Remove |
| 지우기 | Clear | 입력·고른 것을 비우기. 저장된 것을 없애면 Delete, 목록에서 빼면 Remove |
| 수정 · 편집 | Edit | |
| 변경 | Change | |
| 추가 | Add | |
| 생성 · 만들기 | Create | AI가 만드는 것은 Generate |
| 등록 | Register | 학기 등록. 목록에 넣는 것은 Add |
| 복제 | Duplicate | |
| 보관 | Archive | |
| 복원 | Restore | |
| 되돌리기 | Undo | |
| 취소 | Cancel | 상태는 Canceled |
| 확인 | OK | 단추. 문장에서는 Check, 확정은 Confirm |
| 닫기 | Close | |
| 선택 | Select | 줄·칸을 표시하는 것(Select all). 「… 선택」으로 고르게 하는 자리는 Choose …(Choose file), 필수가 아닌 것은 Optional |
| 파일 선택 | Choose file | |
| 입력 | Enter | |
| 검색 | Search | |
| 찾기 | Find | |
| 접기 | Collapse | Show less로 쓰지 않는다 |
| 펼치기 | Expand | |
| 더 보기 · 더보기 | More | 메뉴 단추. 긴 글·목록을 펼치는 것은 Show more |
| 전체 보기 | Show all | |
| 미리보기 | Preview | |
| 새로고침 | Refresh | |
| 불러오기 | Load | |
| 가져오기 | Import | |
| 내보내기 | Export | |
| 다운로드 | Download | |
| 업로드 | Upload | |
| 첨부 | Attach | 명사는 Attachment |
| 공개 | Public | 설정 값. 공개하는 동작은 Publish, 공개된 상태는 Published |
| 공개 범위 | Visibility | |
| 비공개 | Private | 구성원만 보는 보드·방·설정 값. 아직 공개하지 않은 활동·문서·양식은 Unpublished, 그렇게 돌리는 동작은 Unpublish |
| 마감 | Due | 시각. 닫힌 상태는 Closed |
| 대기 | Waiting | 상태 값. 「승인 대기」처럼 무엇을 기다리는지 적으면 Awaiting … |
| 완료 | Done | |
| 진행 중 | In progress | |
| 다시 시도 | Try again | Retry로 쓰지 않는다 |
| 이름 | Name | |
| 제목 | Title | |
| 제목 없음 | Untitled | |
| 내용 | Content | |
| 설명 | Description | |
| 없음 | None | |
| 전체 | All | |
| 기타 | Other | |
| 종류 | Type | Kind로 쓰지 않는다 |
| 기본 정보 | Basic info | |
| 기본 권한 | Default permissions | |
| 작성 권한 | Editors | 보드·양식에서 글을 쓸 수 있는 사람 |

## 자주 쓰는 문장

| 한국어 | 영어 | 쓰임 |
|---|---|---|
| 권한이 없습니다. | You do not have permission. | |
| 정말 삭제하시겠습니까? | Really delete it? | |
| 저장하지 못했습니다. | Could not save. | |
| 지원되지 않는 파일 형식입니다. | This file type is not supported. | |
| 파일을 선택해주세요. | Choose a file. | |
| 형식에 맞지 않습니다 | The … format is not valid | 「이메일이 형식에 맞지 않습니다」 → The email format is not valid |
