# 템플릿 2단계: 변환기와 공용 템플릿 저장소

이슈 #2778. 1단계 조사(`2026-12-25-template-1-dependency-map.md`)가 찾은 「옮겨 적는 곳이 여러 군데」를 변환기 하나로 합치고, 학원 DB 밖(루트 DB)에 템플릿 저장소를 두었다. 화면은 다음 이슈다.

## 변환기

`backend/src/services/templateConverter/`. DB를 읽거나 쓰지 않는다.

```
저장된 양식 ──exportForTransfer(종류, 원본, 쓰임)──▶ 옮길 모양 ──importFromTransfer(종류, 옮길 모양)──▶ 새 양식에 넣을 값
```

| 하는 일 | 쓰임 | 부르는 곳 |
| :--- | :--- | :--- |
| 보드 활동 복제 | `clone` | `services/altFormClone.js` (활동 복제, 보드 복제) |
| 보드 활동 내려받기 | `file` | `controllers/altForms.js` `exportForm` |
| 보드 활동 올리기 | (받기) | `controllers/altForms.js` `importForm` → `services/boardActivityTransfer.js` |
| 관리자 양식 복제 | `clone` | `controllers/forms.js` `copy` → `services/adminFormTransfer.js` |
| 템플릿 저장·적용 | `template` | `controllers/templates.js` |

보드 활동에서 옮기는 키는 `boardActivity.js`의 `FIELD_KEYS`(칸 20개)와 `SETTING_KEYS`(설정 15개) 두 목록뿐이다. 모델에 키를 더하고 목록에 더하지 않으면 `tests/services/templateStoreDb.test.js`가 떨어진다.

### 보드 활동: 쓰임마다 싣는 것

| 항목 | 복제 | 내려받기 파일 | 템플릿 |
| :--- | :--- | :--- | :--- |
| 응답(기록 행) | 빼기 | 빼기 | 빼기 |
| 결재자(`approvalLine.steps[].approver`) | 그대로 | 빼기 | 빼기 |
| 회람 대상(`circulation.users`, `approvalLine.circulation.users`) | 그대로 | 빼기(빈 목록) | 빼기(빈 목록) |
| 결재 그룹 구성원(`approvalGroups[].members`) | 그대로 | 빼기(빈 목록) | 빼기(빈 목록) |
| 결재 단계의 이름·순서·방식, 회람의 방식, 결재 그룹의 이름·종류 | 그대로 | 그대로 | 그대로 |
| 첨부 파일(`fields[].attachments`) | 그대로 | 그대로 | 빼기 |
| 링크(`fields[].links`) | 그대로 | 그대로 | 그대로 |
| 열림·마감(`settings.openAt`·`closeAt`) | 그대로 | 그대로 | 빼기 |
| 날짜 범위(`validation.minDate`·`maxDate`) | 그대로 | 그대로 | 빼기 |
| 요일마다 설정(요일·시각) | 그대로 | 그대로 | 그대로(적용할 때 기간을 넣어야 켜진다) |
| 비공개 여부(`isDraft`) | 그대로 | 그대로¹ | 빼기(적용하면 늘 비공개) |
| 멤버 제한·작성 권한의 역할 묶음 | 그대로 | 그대로 | 빼기 |
| 멤버 제한·작성 권한의 사람 | 그대로 | 빼기 | 빼기 |
| 활동 종류(`kind`) | 그대로 | 그대로² | 보통 활동만 |
| 칸 id | 새로 붙임 | 싣고, 받을 때 새로 붙임 | 싣고, 받을 때 새로 붙임 |
| 조건부 표시의 칸 id | 새 id로 바꿔 쓰기 | 새 id로 바꿔 쓰기 | 새 id로 바꿔 쓰기 |
| 목록 안 문서의 `_id` | 빼기 | 빼기 | 빼기 |

¹ 사람을 빼서 범위가 넓어지거나(사람만으로 멤버를 제한한 활동) 제출할 수 없게 되는(「지정」 결재자·회람 대상이 빈) 활동은 비공개로 싣는다.
² 웹앱 활동(`kind: "app"`)의 본문은 이 형식에 실리지 않는다. 올리기는 그런 파일을 400으로 거절하고, 템플릿 저장도 400이다. 복제는 전과 같이 본문까지 옮긴다.

### 학원 안 사람 정보

템플릿 본문에는 사람이 없지만, 같은 학원에서 같은 결재선을 되풀이해 쓸 때마다 다시 지정하지 않도록 보드 활동의 결재자·회람 대상·결재 그룹 구성원은 본문과 따로 보관한다(`Template.localPeople`, `templateConverter/boardActivityPeople.js`).

- 만든 학원에서 적용할 때만 본문에 되살린다. 지금도 그 학원에 있고 활성이며 아이디가 같은 계정만 되살리고, 이름은 지금 이름으로 쓴다.
- 떠났거나 꺼진 계정의 자리는 비워 둔다. 적용 응답의 `people: { restored, missing }`이 수를 알린다. 적용한 활동은 늘 비공개라, 빈 자리를 지정한 뒤 공개한다.
- API 응답(저장·목록)에 싣지 않고, 조회할 때 기본으로 읽히지 않는다(`select: false`). 본문을 학원 밖으로 보내는 기능(갤러리·링크 공유)을 만들 때 이 칸은 보내지 않는다.
- 내려받기 파일에는 넣지 않는다(파일은 시스템 밖으로 나간다). 멤버 제한·작성 권한의 사람도 보관하지 않는다(적용한 활동은 대상 보드의 범위를 따른다).

이미 받아 둔 파일(칸 id·`kind`·`isDraft` 없음, 사람 정보 있음)은 전과 같이 올라간다. 파일 형식은 키를 더했을 뿐이다(`kind`, `isDraft`, `members`, `writers`, 칸의 `_id`).

### 관리자 양식(시간표·강의계획서·출력)

옮기는 것은 `type`·`title`·`data`뿐이다. 작성자, 열람 권한과 예외의 사람, 발급 설정(결재자 포함), 보관 상태는 싣지 않는다.

| 항목 | 복제 | 템플릿 |
| :--- | :--- | :--- |
| 자료 연결 경로 맨 앞의 학교 아이디 | 그대로 | 자리표시(`{{schoolId}}`)로 바꿔 쓰고, 적용할 때 대상 학교의 아이디로 바꿔 쓰기 |
| `/` 하나짜리 옛 표기 | `//` 표기로 바꿔 쓰기 | 같음 |
| 화면 내부 정보 키(`__reactFiber$…`·`__reactProps$…`) | 지우기 | 지우기 |
| 칸 id·칸 이름·선택지 | 그대로 | 그대로 |

경로를 고치는 자리는 표 칸의 `dataText[].location`, 블록의 `dataRepeat.by`, 그래프 블록의 `source`다. 옛 표기는 평가면 앞의 두 구분자, 기록이면 앞의 세 구분자만 바꾼다(`1학기/성취도`의 `/`는 항목 이름의 일부다).

맞추기가 필요한 것(기록 양식·칸 이름, 학기 이름, 평가 항목, 조건값)은 손대지 않았다. 이름 검사는 다음 단계다.

## 공용 템플릿 저장소

`backend/src/models/Template.js`. 루트 DB에 둔다(`Academy`·`PlatformSetting`과 같은 방식).

| 칸 | 뜻 |
| :--- | :--- |
| `kind` | 종류: `boardActivity` · `timetable` · `syllabus` · `print` |
| `locale` | 언어(만든 사람의 화면 언어) |
| `version` | 본문 형식 버전(지금 1). 모르는 버전은 적용하지 않는다 |
| `academyId` | 만든 학원. **주인은 학원이다** |
| `scope` | 공유 범위: `private`(나만) · `school`(우리 학교) |
| `createdBy`·`createdByName` | 만든 사람. 「나만」을 가릴 때만 쓴다 |
| `payload` | 변환기가 「템플릿」 쓰임으로 내보낸 본문 |
| `localPeople` | 보드 활동의 결재자·회람 대상·결재 그룹 구성원. 만든 학원 안에서만 되살린다 |

보이는 범위는 `services/templates.js`의 `visibleTemplateFilter` 한 곳이 정한다: 내 학원의 「우리 학교」 템플릿과 내가 만든 「나만」 템플릿. 다른 학원의 템플릿은 범위가 무엇이든 보이지 않고, 적용·삭제는 404다.

## API

| 메서드 | 경로 | 하는 일 | 권한 |
| :--- | :--- | :--- | :--- |
| POST | `/api/templates` | 양식을 템플릿으로 저장(`kind`, `source`, `title?`, `description?`, `scope?`) | 보드 활동: 그 활동을 수정할 수 있는 사람(내려받기와 같다). 관리자 양식: 학교 관리자 |
| GET | `/api/templates?kind=` | 보이는 템플릿 목록(본문 제외) | 로그인. 관리자 양식 종류는 학교 관리자에게만 나온다 |
| GET | `/api/templates/:_id` | 보이는 템플릿 하나와 본문(미리 보기, #2786). 학원 안 사람 정보는 싣지 않는다 | 로그인. 보이지 않으면 404, 관리자 양식 종류는 학교 관리자 |
| POST | `/api/templates/:_id/apply` | 템플릿으로 새 양식 만들기 | 보드 활동: `board`에 활동을 만들 수 있는 사람(올리기와 같다). 관리자 양식: 학교 관리자 |
| DELETE | `/api/templates/:_id` | 템플릿 지우기 | 만든 사람, 또는 「우리 학교」 템플릿이면 학원 관리자 |

적용할 때 보드 활동은 비공개 활동과 빈 기록 시트가 생기고(`openAt`·`closeAt`를 함께 주면 그 기간으로, 결재자·회람 대상은 학원 안 사람 정보로 되살아나며), 출력 양식은 `school`(대상 학교의 `_id`)이 있어야 한다. 같은 종류에 같은 이름의 관리자 양식이 있으면 409다.

## 화면

- 보드 활동(#2786): 활동 만들기 메뉴의 「템플릿」(목록·이름 찾기·미리 보기·적용·삭제)과 활동 카드 메뉴의 「템플릿으로 저장」. 적용하면 비공개 활동의 편집 화면으로 가고, `people.missing`이 있으면 그 수를 한 줄로 알린다.
- 함께 쓰는 것: `frontend/src/hooks/useTemplateAPI.ts`(API 호출), `frontend/src/components/template/`의 `TemplatePicker`(종류 `kind`와 미리 보기 줄을 뽑는 `previewRows`를 받는다)·`TemplateSaveDialog`(종류와 원본 `_id`를 받는다). 문구는 `common` 사전의 `template` 갈래.
- 학원 양식(시간표·강의계획서·출력) 화면은 #2787.

## 남은 것

- 관리자 양식의 화면 내려받기는 여전히 양식 문서 전체(작성자·열람 예외·결재자 포함)를 내려 준다(조사 문서 F3). 화면에서 하는 일이라 손대지 않았다.
- 학기에 양식 지정, 학기 복사·학기 JSON은 관리자 양식 본문을 그대로 옮긴다. 이슈가 말한 세 곳(복제·내려받기·올리기)에 들지 않아 두었다.
- 보드 활동을 화면에서 고칠 때(만들기·수정)의 칸 검사(`controllers/altForms.js` `ensureFieldIds`)는 옮기기가 아니라 편집이라 그대로다.
