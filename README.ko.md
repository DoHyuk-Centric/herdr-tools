# Herdr Tools

[English](README.md) | **한국어**

[Herdr](https://herdr.dev) 데스크톱 앱에 더해 쓰는 작은 도구 모음입니다. 도구마다 별도의 mod로 폴더가 나뉘어 있어서, 필요한 것만 골라 설치하면 됩니다. 기본 mod를 바꾸거나 덮어쓰지 않으므로, 도구를 없애려면 그 파일만 지우면 됩니다.

## 도구 목록

| 도구 | 하는 일 | 단축키 |
|---|---|---|
| [**Agents Scope**](agents-scope/README.ko.md) | Agents 목록을 지금 있는 Space의 에이전트로 좁혀 보여 줍니다. 전체 Space로 바꾸는 스위치, 다른 Space 소식을 알려 주는 줄이 있고, 작업명을 앞에 둡니다. | `Alt+A` |
| [**Default Shell**](default-shell/README.ko.md) | 새 터미널이 열릴 셸을 내 컴퓨터에 설치된 셸 목록에서 골라 바꿉니다. Herdr 설정 화면에는 없는 항목입니다. | 없음 (명령 팔레트) |
| [**Session Notes**](session-notes/README.ko.md) | 터미널마다 두는 비공개 노트입니다. 터미널 머리줄의 작은 버튼으로 열고, 쓰는 대로 저장되며, 다시 돌아오면 그대로 있습니다. 이 컴퓨터의 파일로만 남습니다. | `Alt+N` |
| [**Tool List**](tool-list/README.ko.md) | 설치된 도구를 한 대화상자에 모아 보여 줍니다. 도구마다 켜고 끄는 스위치, 하는 일, 단축키가 나오고, 대화상자형 도구는 여기서 엽니다. 이 저장소의 도구를 설치·업데이트·제거합니다. | 없음 (명령 팔레트) |

도구는 계속 추가할 예정입니다. 새 도구는 이 표에 한 줄, 폴더 하나로 들어옵니다.

## 도구 설치하기

표에서 도구를 고르고 그 폴더를 엽니다. 모든 도구 폴더는 구성이 같습니다.

```
<도구>/
  README.md        하는 일과 설치 방법
  RECIPE.md        에이전트가 처음부터 다시 만들 수 있는 설명서
  preview.png      실제 모습
  keys.json        이 도구가 쓰는 단축키 (없을 수도 있음)
  mods/<도구>/     mod 본체
```

각 mod의 `mod.json`에는 `tool` 항목(이름, 한 줄 설명, 종류, 레이아웃 도구라면 대신 들어갈 자리의 mod)이 있고, Tool List가 이것을 읽습니다. 루트의 [`tools.json`](tools.json)은 Tool List의 Get tools 화면이 내려받는 목록으로, 도구 폴더에서 자동으로 만들어집니다.

설치 방법은 세 가지입니다.

**Herdr 안에서 설치하기(가장 쉬움).** 먼저 [Tool List](tool-list/README.ko.md)를 명령 한 번으로 설치합니다. 폴더를 만들고 파일 네 개를 내려받는 것이 전부입니다.

Windows (PowerShell):

```powershell
$d = "$HOME\.config\herdr-app\mods\tool-list"; New-Item -ItemType Directory -Force $d | Out-Null
try { "main.js","catalog.js","installer.js","mod.json" | ForEach-Object { Invoke-WebRequest -UseBasicParsing "https://raw.githubusercontent.com/DoHyuk-Centric/herdr-tools/main/tool-list/mods/tool-list/$_" -OutFile "$d\$_" -ErrorAction Stop }; "Tool List installed. In Herdr, press Ctrl+Shift+P and run Tools: list." } catch { "Tool List was not installed: $_" }
```

macOS, Linux:

```sh
d=~/.config/herdr-app/mods/tool-list; mkdir -p "$d"; ok=1
for f in main.js catalog.js installer.js mod.json; do curl -fsSL "https://raw.githubusercontent.com/DoHyuk-Centric/herdr-tools/main/tool-list/mods/tool-list/$f" -o "$d/$f" || ok=0; done
[ "$ok" = 1 ] && echo "Tool List installed. In Herdr, open the command palette and run Tools: list." || echo "Tool List was not installed."
```

그다음 명령 팔레트(`Ctrl+Shift+P`)에서 **Tools: list**를 열고 **Get tools**로 갑니다. 이 저장소의 모든 도구가 **Install** 버튼과 함께 나옵니다. 버튼을 누르면 도구 파일을 내려받고, 단축키를 `keys.json`에 더하고(이미 쓰는 키는 건드리지 않습니다), 내 레이아웃이면 바로 켜 줍니다. 업데이트와 제거도 같은 화면에서 합니다.

**Herdr 안의 에이전트에게 맡기기.** 도구 폴더 주소를 주면 에이전트가 mod를 복사하고, 단축키를 합치고, 결과를 검사합니다.

```
이 Herdr mod를 추가해 줘: https://github.com/DoHyuk-Centric/herdr-tools/tree/main/agents-scope
```

**직접 설치하기.** 도구의 `mods/<도구>/` 폴더를 `~/.config/herdr-app/mods/`(Windows는 `C:\Users\<사용자>\.config\herdr-app\mods\`)에 복사한 뒤, 그 도구의 README에 적힌 나머지 단계를 따릅니다. 마지막으로 검사합니다.

```sh
herdr-app check ~/.config/herdr-app/mods/<도구>
```

## 호환성

각 도구의 README에 어떤 Herdr 앱 버전을 기준으로 만들었는지 적혀 있습니다. 기본 mod를 복사해 만든 도구는 그 mod가 나중에 바뀌어도 자동으로 따라가지 않습니다.

## 라이선스

Herdr 앱과 같은 Apache-2.0입니다. 기본 mod에서 파생된 도구는 `main.js` 맨 위에 바꾼 내용을 적어 둡니다.
