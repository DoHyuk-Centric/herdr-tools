# Default Shell

[English](README.md) | **한국어**

[Herdr Tools](../README.ko.md)의 도구입니다.

Herdr에서 새 터미널이 어떤 셸로 열릴지를, 내 컴퓨터에 설치된 셸 목록에서 골라 바꿉니다. Herdr 설정 화면에는 이 항목이 없습니다. 셸은 herdr-core의 `config.toml`에 적는 한 줄이고, 이 도구가 그 줄을 대신 써 줍니다.

![Default Shell](preview.png)

## 더해지는 것

- **셸 목록 대화상자.** 맨 위에 "Herdr default"가 있고, 그 아래에 설치된 셸이 나옵니다.
  - Windows: Windows PowerShell(PowerShell 7이 Herdr 기본값일 때), 명령 프롬프트, Git Bash, WSL(배포판이 설치돼 있을 때만), Nushell.
  - macOS와 Linux: `/etc/shells`에 있는 셸, 그리고 PATH에 있으면 fish와 Nushell.
- **한 번 눌러 바꾸기.** 고르는 즉시 저장되고, 다음에 여는 터미널부터 그 셸로 뜹니다. 재시작은 필요 없습니다. 이미 열려 있는 터미널은 그대로입니다.
- **Herdr default**를 고르면 설정이 지워져서 Herdr가 다시 알아서 고릅니다(Windows는 PowerShell 7이 있으면 그것, 없으면 Windows PowerShell. 그 밖에는 로그인 셸).
- **키보드:** 위아래 화살표로 이동, Enter로 선택, Esc로 닫기.

명령 팔레트(`Ctrl+Shift+P`)에서 **Default shell: choose**로 엽니다.

## 설치

Herdr 데스크톱 앱이 필요합니다(앱 0.1.18, herdr-core 0.1.22 기준으로 만들었습니다). 앱 폴더는 `~/.config/herdr-app`입니다(Windows는 `C:\Users\<사용자>\.config\herdr-app`).

**가장 쉬운 방법:** [Tool List](../tool-list/README.ko.md)가 설치되어 있다면 **Tools: list**를 열고 **Get tools**에서 **Install**을 누르면 됩니다. 아래 단계를 대신 해 줍니다. 직접 하려면:

1. 이 폴더의 `mods/default-shell/`을 `~/.config/herdr-app/mods/`에 복사합니다.
2. 검사합니다: `herdr-app check ~/.config/herdr-app/mods/default-shell`

레이아웃을 바꾸거나 단축키를 넣을 필요가 없습니다. 그래도 단축키를 쓰고 싶다면 `~/.config/herdr-app/keys.json`의 `"global"` 항목에 원하는 키로 아래를 넣습니다.

```json
"f6": { "command": "mod.open", "args": { "name": "default-shell" } }
```

도구를 없애려면 폴더를 지우면 됩니다. 골라 둔 셸은 `config.toml`에 남으니, 그것도 되돌리려면 지우기 전에 "Herdr default"를 고릅니다.

## 참고

- 설정은 herdr-core 설정 파일 맨 위의 `shell = [...]` 한 줄입니다. 파일 위치는 Windows에서 `%APPDATA%\herdr-core\config.toml`, 그 밖에는 `~/.config/herdr-core/config.toml`입니다. 이 줄만 넣거나 바꾸거나 지우고, 파일의 나머지는 그대로 둡니다.
- 이 컴퓨터에만 적용됩니다. 다른 머신에 있는 Space에는 적용되지 않습니다.
- 셸을 찾기 위해 프로그램을 실행하고(Windows는 `powershell.exe`, 그 밖에는 `sh`), 앱 폴더 밖의 파일 하나(위 설정 파일)에 씁니다.
- 직접 적어 둔 셸이 목록에 없는 것이면 "Custom"으로 표시됩니다.
- Windows 11에서 만들고 시험했습니다. macOS와 Linux 쪽은 Herdr 문서를 보고 작성했고 실행해 보지는 못했습니다.
- Windows에서 Herdr 메뉴로 시작하는 에이전트는 여기서 무엇을 고르든 계속 PowerShell을 거쳐 실행됩니다. 고른 셸은 일반 터미널에 쓰입니다. 앱 0.1.18에서 Git Bash로 확인했습니다.
- 새 탭과 분할은 `cd`로 옮겨 간 폴더에서 그대로 열립니다(Git Bash로 확인).

## 라이선스

Herdr 앱과 같은 Apache-2.0입니다.
