export TERM=${TERM:-xterm-256color} LANG=C.UTF-8 EDITOR=nano
alias ll='ls -lah' la='ls -A' ..='cd ..'
PS1='\[\e[38;2;203;166;247m\]\u@\h\[\e[0m\] \[\e[38;2;137;180;250m\]\w\[\e[0m\] \[\e[38;2;166;227;161m\]❯\[\e[0m\] '
command -v zoxide >/dev/null && eval "$(zoxide init bash)"
if [ -n "$TMUX" ] && [ ! -f /tmp/.toolbox-hello ]; then
  : > /tmp/.toolbox-hello
  printf '\e[38;2;203;166;247m  Alpine Linux real\e[0m · corriendo en tu navegador (v86 · WebAssembly)\n'
  printf '\e[2m  Tu tmux con tu config: prefijo C-a. Sin red: apk add no está disponible.\e[0m\n\n'
fi
