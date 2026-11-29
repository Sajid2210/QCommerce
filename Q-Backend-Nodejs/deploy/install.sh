#!/usr/bin/env bash
set -euo pipefail
role=${1:?Choose frontend or backend}
case "$role" in
  frontend) folder=Q-Frontend-Nextjs; envfile=.env.production.local ;;
  backend) folder=Q-Backend-Nodejs; envfile=.env ;;
  *) exit 2 ;;
esac
[[ "$(id -un)" == ubuntu ]]
repo="$HOME/QCommerce"
state="$HOME/.local/share/qcommerce-deploy/$role"
test -r "$repo/$folder/$envfile"
systemctl is-active --quiet "qcommerce-$role.service"
sudo -n true
mkdir -p "$state/releases"
if [[ ! -L "$state/current" ]]; then ln -s "$repo/$folder" "$state/current"; fi
sudo install -m 755 "$(dirname "$0")/auto-deploy.sh" /usr/local/bin/qcommerce-auto-deploy
sudo mkdir -p "/etc/systemd/system/qcommerce-$role.service.d"
printf '[Service]\nWorkingDirectory=%s/current\n' "$state" |
  sudo tee "/etc/systemd/system/qcommerce-$role.service.d/release.conf" >/dev/null
sudo tee "/etc/systemd/system/qcommerce-deploy-$role.service" >/dev/null <<UNIT
[Unit]
Description=Check QCommerce $role for a new release
After=network-online.target
[Service]
Type=oneshot
User=ubuntu
Environment=HOME=$HOME
Environment=GIT_TERMINAL_PROMPT=0
ExecStart=/usr/local/bin/qcommerce-auto-deploy $role
UNIT
sudo tee "/etc/systemd/system/qcommerce-deploy-$role.timer" >/dev/null <<UNIT
[Unit]
Description=Automatic QCommerce $role deployments
[Timer]
OnActiveSec=10s
OnUnitInactiveSec=2min
AccuracySec=10s
[Install]
WantedBy=timers.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable --now "qcommerce-deploy-$role.timer"
