[ -f ~/.bashrc ] && . ~/.bashrc
# La consola principal entra directo a tmux (C-a d para salir a bash)
if [ -z "$TMUX" ] && [ "$(tty)" = /dev/ttyS0 ]; then
  tmux new -A -s main
fi
