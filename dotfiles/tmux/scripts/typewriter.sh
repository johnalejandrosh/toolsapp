#!/usr/bin/env bash
# Animación "máquina de escribir" + destello de la barra de estado.
msg="${1:-Listo}"
for c in "#f5c2e7" "#cba6f7" "#b4befe" "#89b4fa" "#1e1e2e"; do
  tmux set -g status-style "bg=$c,fg=#cdd6f4"
  sleep 0.05
done
for ((i=1; i<=${#msg}; i++)); do
  tmux display-message -d 1500 " ${msg:0:i}▌"
  sleep 0.02
done
tmux display-message -d 1200 " ${msg} "
