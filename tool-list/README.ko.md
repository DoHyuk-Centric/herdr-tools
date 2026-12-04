# Tool List

[English](README.md) | **한국어**

[Herdr Tools](../README.ko.md)의 도구입니다.

Herdr Tools를 대화상자 하나에서 다룹니다. 내 컴퓨터에 설치된 도구는 켜고 끄는 스위치, 하는 일, 단축키와 함께 나오고, 이 저장소가 제공하는 도구는 설치·업데이트·제거 버튼과 함께 나옵니다.

![Tool List](preview.png)

## 더해지는 것

**Installed (설치된 도구)**

- **설치된 도구마다 한 줄.** 이름, 한 줄 설명, 단축키(있으면)가 나옵니다.
- **줄 끝의 스위치.**
  - 레이아웃에 들어가는 도구(Agents Scope)는 지금 화면의 레이아웃에 대해 켜고 끕니다. 켜면 Herdr 기본 패널 자리에 도구가 들어가고, 끄면 기본 패널이 돌아옵니다.
  - 대화상자로 여는 도구(Default Shell)는 어느 레이아웃에서나 동작합니다. 끄면 명령 팔레트에서 빠지고, 켜면 다시 나옵니다. 도구가 이미 바꿔 둔 것은 그대로 남습니다(골라 둔 셸은 유지됩니다).
- **연타해도 꼬이지 않습니다.** 스위치 하나가 적용되는 동안에는 어느 줄이든 다른 누름을 모두 무시하고, 스위치에 스피너가 돕니다. 스위치는 파일에서 다시 읽어 그리므로 항상 실제 설정을 보여 줍니다.
- **어디서 동작하는지.** 줄마다 "Any layout", "On in this layout", "Off in this layout" 중 하나가 표시됩니다. 맨 아래 줄에 지금 레이아웃 이름이 나옵니다.
- **여기서 열기.** 대화상자형 도구를 누르면(또는 그 줄에서 Enter) 바로 열립니다. 위아래 화살표로 이동, Space로 스위치 누르기, Esc로 닫기.

**Get tools (도구 받기)**

- **이 저장소의 모든 도구**가 이름, 하는 일과 함께 나옵니다. 앱 바깥에 닿는 것이 있으면(실행하는 프로그램, 다른 곳에 쓰는 파일) 그것도 적혀 있습니다.
- **Install**은 도구 파일을 GitHub에서 `mods/`로 내려받고, 단축키를 `keys.json`에 더하고, 내 레이아웃이면 레이아웃 도구를 바로 켭니다. 이미 다른 일에 쓰는 키는 그대로 두고, 맨 아래 줄에 그렇게 알려 줍니다.
- **Update**는 여기 파일이 저장소와 다를 때 나옵니다. 파일을 저장소 것으로 바꾸므로, 도구 파일을 직접 고친 내용은 사라집니다. 꺼 둔 도구는 꺼진 채로 남습니다.
- **Remove**(x를 누른 뒤 "Remove?")는 내 모든 레이아웃에 Herdr 기본 패널을 되돌리고, 도구의 단축키를 `keys.json`에서 빼고, 도구 폴더를 지웁니다. 도구가 저장해 둔 것(노트, 골라 둔 셸)은 남습니다.
- **내 레이아웃 만들기.** Herdr 기본 레이아웃에서는 맨 아래 줄에 "Make my own copy"가 나옵니다(`main`이 `main-custom`으로 복제됩니다). 레이아웃 도구는 기본 레이아웃에 넣을 수 없기 때문입니다.
- 이 화면을 열기 전에는 아무것도 내려받지 않습니다. Installed 화면은 네트워크를 쓰지 않습니다.

Tab(또는 좌우 화살표)으로 두 화면을 오갑니다. Get tools에서는 Enter가 그 줄을 설치하거나 업데이트합니다.

명령 팔레트(`Ctrl+Shift+P`)에서 **Tools: list**로 엽니다.

## 설치

Herdr 데스크톱 앱이 필요합니다(앱 0.1.18 기준으로 만들었고, Get tools 화면은 0.1.20 기준입니다). 앱 폴더는 `~/.config/herdr-app`입니다(Windows는 `C:\Users\<사용자>\.config\herdr-app`).

명령 한 번으로 폴더를 만들고 mod 파일 네 개를 내려받습니다.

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

이 폴더의 `mods/tool-list/`를 `~/.config/herdr-app/mods/`에 직접 복사해도 됩니다. 어느 쪽이든 검사합니다: `herdr-app check ~/.config/herdr-app/mods/tool-list`

레이아웃 변경도 단축키도 필요 없습니다. 없애려면 폴더를 지우면 됩니다.

레이아웃 도구는 내 레이아웃에서만 켜고 끌 수 있습니다. Herdr 기본 레이아웃(`main`, `terminals`, `win98`)은 시작할 때마다 원본으로 바뀌기 때문에, 거기서는 스위치가 비활성이고 "Herdr's own layout"으로 표시됩니다. 내 사본을 한 번 만들어 두면 됩니다. 맨 아래 줄의 버튼을 누르거나 이 명령을 씁니다: `herdr-app do layout.clone '{"name":"main","as":"main-custom"}'`.

## 참고

- mod의 `mod.json`에 `tool` 항목이 있으면 목록에 나옵니다: `"tool": { "name": "...", "about": "...", "kind": "dialog" }`. 레이아웃에 들어가는 도구는 `"kind": "block", "replaces": "<대신 들어갈 자리의 mod>"`입니다. 이 저장소의 도구는 모두 이 항목을 갖고 있고, 직접 만든 mod도 이 항목을 넣으면 목록에 나옵니다.
- 이 항목이 생기기 전에 설치한 도구는 이 저장소의 `mod.json`을 다시 복사해야 합니다.
- 프로그램은 실행하지 않습니다. Installed 화면은 `mods/` 안 각 폴더의 `mod.json`을 읽습니다. 스위치는 파일 하나에 씁니다. 레이아웃 도구는 지금 레이아웃 파일(`layouts/<이름>.json`), 대화상자형 도구는 그 도구의 `mod.json`입니다.
- `replaces`가 없는 레이아웃 도구, 또는 대신 들어갈 패널이 없는 레이아웃에서는 스위치가 비활성입니다("Not available in this layout").
- Get tools는 `raw.githubusercontent.com`에서 [`tools.json`](../tools.json)을 내려받고, Install이나 Update를 누르면 그 도구의 파일을 내려받습니다. 파일마다 `tools.json`의 지문과 맞는지 확인한 뒤에만 씁니다. 설치는 `mods/<도구>/`, `keys.json`, 지금 레이아웃 파일에 쓰고, 제거는 도구가 들어간 모든 레이아웃과 `keys.json`에 쓰고 `mods/<도구>/`를 지웁니다.
- `keys.json`을 한 번 고치면 Herdr는 파일 전체를 사용자 것으로 보고 새 기본 단축키를 자동으로 넣지 않습니다. 단축키가 있는 도구를 설치하면 이 파일이 고쳐집니다.
- `mods/`에 같은 이름의 폴더가 있는데 Herdr Tool이 아니면 "Name taken"으로 표시되고, 덮어쓰지 않습니다.
- 포크나 다른 브랜치에서 설치하려면 `mods/tool-list/mod.json`의 `tool` 항목에 `"source"`를 그 루트의 raw 주소로 적습니다. 예: `https://raw.githubusercontent.com/<사용자>/herdr-tools/<브랜치>`.
- 목록이 열려 있을 때 명령으로 버튼을 누를 수 있습니다: `tool-list.toggle-<mod>`, `tool-list.get`, `tool-list.installed`, `tool-list.install-<도구>`, `tool-list.remove-<도구>`(`herdr-app do tool-list.install-default-shell`). 명령으로 하는 제거는 되묻지 않습니다.
- 표시되는 단축키는 `keys.json`에서 그 도구를 열거나 그 도구의 명령을 실행하는 첫 번째 키입니다.

## 라이선스

Herdr 앱과 같은 Apache-2.0입니다.
