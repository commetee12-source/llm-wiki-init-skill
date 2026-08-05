# llm-wiki-init

빈 **LLM Wiki** 지식 베이스 골격을 원하는 폴더에 설치하는 [Claude Code Agent Skill](https://docs.claude.com/en/docs/claude-code/skills)입니다.
Andrej Karpathy의 *LLM Wiki* 패턴을 따릅니다 — 사람은 읽고 판단하고, LLM은 정리·연결·색인(부기)을 맡습니다.

**자료를 만들지 않습니다.** 예시 요약이나 가짜 개체 페이지 없이 구조와 규칙만 생성합니다.

## 설치

```bash
git clone https://github.com/commetee12-source/llm-wiki-init-skill.git ~/.claude/skills/llm-wiki-init
```

Windows PowerShell:

```powershell
git clone https://github.com/commetee12-source/llm-wiki-init-skill.git "$env:USERPROFILE\.claude\skills\llm-wiki-init"
```

## 사용

Claude Code에서:

```
/llm-wiki-init <설치할 폴더 경로> [목적 한 줄]
```

또는 자연어로 — "위키 새로 만들어줘", "llm wiki 설치", "지식베이스 초기화".

스크립트를 직접 실행할 수도 있습니다:

```bash
node scripts/init-wiki.mjs --target <dir> --purpose "이 볼트는 ~을 위한 것입니다." [--force] [--dry-run]
```

| 플래그 | 설명 |
| --- | --- |
| `--target`, `-t` | 설치 대상 폴더 (필수) |
| `--purpose`, `-p` | 대상 `CLAUDE.md` 첫 줄에 들어갈 목적 한 문장 |
| `--force`, `-f` | 이미 있는 파일을 덮어쓴다 (기본은 건너뜀) |
| `--dry-run`, `-n` | 실제로 쓰지 않고 결과만 미리 본다 |

기본 동작은 **비파괴적**입니다. 이미 있는 파일은 건너뛰므로 기존 볼트 위에 안전하게 덧씌울 수 있습니다.

## 생성되는 구조

```
<대상폴더>/
├── CLAUDE.md                          ← 스키마(규칙·워크플로). 목적 문장만 프로젝트별로 채움
├── raw/                               ← 빈 폴더 (불변 원본 소스 자리)
├── wiki/
│   ├── index.md                       ← 빈 색인 (섹션 골격만)
│   ├── log.md                         ← 빈 타임라인 (init 항목 1줄)
│   ├── summaries/                     ← 빈 폴더
│   ├── entities/                      ← 빈 폴더
│   └── concepts/                      ← 빈 폴더
└── .claude/skills/llm-wiki/SKILL.md   ← ingest/query/lint 운영 스킬
```

## 3계층 모델

| 계층 | 폴더 | 성격 |
| --- | --- | --- |
| 원본 | `raw/` | 진실의 원천. 넣은 뒤 **수정하지 않는다** |
| 위키 | `wiki/` | LLM이 유지하는 파생 지식. 계속 진화한다 |
| 스키마 | `CLAUDE.md` | 규칙. 워크플로가 바뀔 때만 수정 |

설치 후 운영은 함께 깔리는 `/llm-wiki` 스킬로 합니다.

- `/llm-wiki ingest raw/<파일>` — 원본을 요약·개체·개념 페이지로 흡수하고 색인·로그 갱신
- `/llm-wiki query <주제>` — 위키를 근거로 **출처를 인용해** 답변
- `/llm-wiki lint` — 모순·낡은 서술·고아 페이지·깨진 링크·색인 누락 점검

대상 폴더를 Obsidian 볼트로 열면 위키링크·태그·그래프뷰로 탐색할 수 있습니다.

## 요구사항

- Node.js 18+ (외부 의존성 없음, 표준 모듈만 사용)
- Claude Code (스킬로 쓸 경우)

## 라이선스

MIT
