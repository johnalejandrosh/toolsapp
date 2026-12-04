# Alpine Linux real para toolbox OS: corre en el navegador dentro de v86 (x86 → WebAssembly).
# Se construye una sola vez con `pnpm linux:build`; el resultado son archivos estáticos en public/linux.
FROM docker.io/i386/alpine:3.21.0

ARG TZ=UTC

# Sistema base + kernel "virt" (pequeño, con virtio y 9p) + tus herramientas de tmux
RUN apk add --no-cache openrc alpine-base agetty alpine-conf linux-virt linux-firmware-none \
      bash tmux fzf git ncurses-terminfo-base less nano htop tzdata \
 && (apk add --no-cache zoxide || true) \
 && (apk add --no-cache btop || true) \
 && (apk add --no-cache lazygit || true)

# Zona horaria del equipo donde se construyó
RUN cp "/usr/share/zoneinfo/$TZ" /etc/localtime && echo "$TZ" > /etc/timezone && apk del tzdata

# Consola serie: login automático de root con soporte de colores
RUN sed -i '/^tty[0-9]/d' /etc/inittab \
 && echo 'ttyS0::respawn:/sbin/agetty --autologin root --noclear -s ttyS0 115200 xterm-256color' >> /etc/inittab \
 && echo "root:" | chpasswd \
 && sed -i 's#^root:\(.*\):/bin/sh$#root:\1:/bin/bash#' /etc/passwd \
 \
 && : > /etc/motd

# Servicios mínimos (sin red ni módulos extra: no hacen falta dentro del navegador)
RUN for i in devfs dmesg mdev; do rc-update add $i sysinit; done \
 && for i in hostname sysctl bootmisc syslog; do rc-update add $i boot; done \
 && rc-update add local default \
 && rc-update add killprocs shutdown

# initramfs con lo necesario para montar la raíz por 9p (virtio)
RUN mkinitfs -F "base virtio 9p" $(cat /usr/share/kernel/virt/kernel.release)

# Tu configuración de tmux (snapshot de ~/.tmux.conf y ~/.tmux/scripts)
COPY dotfiles/tmux.conf /root/.tmux.conf
COPY dotfiles/scripts/ /root/.tmux/scripts/
COPY shared/ /
COPY rootfs/ /
RUN chmod +x /root/.tmux/scripts/*.sh /usr/local/bin/* /usr/local/sbin/* /etc/local.d/*.start \
 && printf '\n# ── toolbox OS (navegador) ──\nset -g set-clipboard on\nset -as terminal-features ",xterm-256color:clipboard:RGB"\n' >> /root/.tmux.conf

# Aligerar: el disco se descarga por partes, pero menos archivos = imagen más chica
RUN rm -rf /lib/modules/*/kernel/drivers/gpu /lib/modules/*/kernel/drivers/media /lib/modules/*/kernel/drivers/net/wireless \
      /lib/modules/*/kernel/sound /lib/modules/*/kernel/drivers/infiniband /usr/share/man /usr/share/doc /var/cache/apk/*
