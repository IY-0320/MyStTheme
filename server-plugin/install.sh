#!/usr/bin/env bash
# MyStTheme server plugin installer (Termux / Linux / macOS).
#   install:  curl -fsSL https://raw.githubusercontent.com/iy-0320/MyStTheme/main/server-plugin/install.sh | bash
#   remove:   curl -fsSL https://raw.githubusercontent.com/iy-0320/MyStTheme/main/server-plugin/install.sh | bash -s -- remove
# Optional: ST_DIR=/path/to/SillyTavern before bash, if SillyTavern is not in a usual place.
set -euo pipefail

REPO="iy-0320/MyStTheme"
BRANCH="${MST_BRANCH:-main}"
RAW="${MST_SRC:-https://raw.githubusercontent.com/$REPO/$BRANCH/server-plugin/mst}"
FILES="index.mjs splash.css sw.js"

say() { printf '%s\n' "$*"; }
fail() { say "!! $*"; exit 1; }

find_st() {
    if [ -n "${ST_DIR:-}" ]; then printf '%s' "$ST_DIR"; return; fi
    for d in "$HOME/SillyTavern" "$HOME/sillytavern" "$HOME/SillyTavern-staging" "$PWD"; do
        if [ -f "$d/server.js" ] && [ -d "$d/plugins" ]; then printf '%s' "$d"; return; fi
    done
}

ST="$(find_st)"
[ -n "$ST" ] || fail "실리태번 폴더를 못 찾았어요. ST_DIR=폴더경로 를 앞에 붙여서 다시 실행해 주세요."
say "실리태번 폴더: $ST"
CONFIG="$ST/config.yaml"
PLUGIN="$ST/plugins/mst"

# the data folder (dataRoot in config.yaml, ./data by default)
DATA_ROOT="$ST/data"
if [ -f "$CONFIG" ]; then
    dr="$(sed -n 's/^dataRoot:[[:space:]]*//p' "$CONFIG" | head -1 | tr -d '"'"'"'\r')"
    if [ -n "$dr" ]; then case "$dr" in /*) DATA_ROOT="$dr" ;; *) DATA_ROOT="$ST/${dr#./}" ;; esac; fi
fi
USER_CSS="$DATA_ROOT/_css/user.css"

if [ "${1:-}" = "remove" ]; then
    rm -rf "$PLUGIN"
    if [ -f "$USER_CSS" ]; then
        # drop the two lines the plugin added at the top
        grep -v -e '/\* MyStTheme plugin: start screen \*/' -e '/api/plugins/mst/splash.css' "$USER_CSS" > "$USER_CSS.tmp" || true
        mv "$USER_CSS.tmp" "$USER_CSS"
    fi
    say "MST 플러그인을 지웠어요. 실리태번을 껐다 켜 주세요."
    say "(config.yaml의 enableServerPlugins는 다른 플러그인 때문에 그대로 뒀어요.)"
    exit 0
fi

command -v curl >/dev/null || fail "curl이 없어요. 'pkg install curl' 뒤에 다시 실행해 주세요."

mkdir -p "$PLUGIN"
for f in $FILES; do
    curl -fsSL "$RAW/$f" -o "$PLUGIN/$f.new" || fail "$f 받기 실패 (인터넷이나 저장소 공개 상태를 확인해 주세요)"
    mv "$PLUGIN/$f.new" "$PLUGIN/$f"
done
say "플러그인 파일 설치: $PLUGIN"

if [ -f "$CONFIG" ]; then
    if grep -q '^enableServerPlugins:[[:space:]]*true' "$CONFIG"; then
        say "서버 플러그인은 이미 켜져 있어요."
    else
        cp "$CONFIG" "$CONFIG.mst-backup"
        if grep -q '^enableServerPlugins:' "$CONFIG"; then
            sed -i.tmp 's/^enableServerPlugins:.*/enableServerPlugins: true/' "$CONFIG" && rm -f "$CONFIG.tmp"
        else
            printf '\nenableServerPlugins: true\n' >> "$CONFIG"
        fi
        say "config.yaml에서 서버 플러그인을 켰어요 (원래 파일: config.yaml.mst-backup)."
    fi
else
    say "config.yaml이 아직 없어요. 실리태번을 한 번 켰다 끈 뒤 이 명령을 다시 실행해 주세요."
fi

say ""
say "다 됐어요! 실리태번을 껐다 다시 켜 주세요."
