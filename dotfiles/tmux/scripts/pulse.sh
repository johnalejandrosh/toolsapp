#!/usr/bin/env bash
# Segmento animado: un spinner que cambia de frame y color cada segundo.
frames=(⠋ ⠙ ⠹ ⠸ ⠼ ⠴ ⠦ ⠧ ⠇ ⠏)
colors=("#89b4fa" "#74c7ec" "#89dceb" "#94e2d5" "#a6e3a1" "#94e2d5" "#89dceb" "#74c7ec" "#89b4fa" "#b4befe")
s=$(date +%s)
i=$(( s % ${#frames[@]} ))
printf '#[fg=%s,bold]%s' "${colors[$i]}" "${frames[$i]}"
