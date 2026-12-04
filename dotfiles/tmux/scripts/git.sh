#!/usr/bin/env bash
# Rama git del pane activo (vacío si no es repo).
cd "$1" 2>/dev/null || exit 0
b=$(git branch --show-current 2>/dev/null) || exit 0
[ -z "$b" ] && exit 0
dirty=""
[ -n "$(git status --porcelain --untracked-files=no 2>/dev/null | head -1)" ] && dirty=" #[fg=#f9e2af]●"
printf '#[fg=#cba6f7] %s%s ' "$b" "$dirty"
