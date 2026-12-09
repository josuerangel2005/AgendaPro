#!/usr/bin/env bash
#
# One-time, idempotent bootstrap for the AWS Free plan VM
# (t4g.small, arm64, Ubuntu 24.04) that runs both the API and PostgreSQL.
# Run it once as root (sudo ./bootstrap-vm.sh); re-running it is safe.
#
# Create the AWS stack first (see aws/README.md). This script only prepares
# the guest OS:
#   - Docker Engine + Compose plugin
#   - /opt/agendapro with state, backups, api.env, db.env and backup.env
#   - a 2 GiB swap file if there is no active swap
#   - iptables ACCEPT rules for 22/80/443, persisted by netfilter-persistent
#   - unattended security upgrades
#   - systemd timers for daily backups and registry polling
#
# Off-site backups: copy the GPG public key to /opt/agendapro/backup-public.asc
# and set BACKUP_S3_BUCKET in /opt/agendapro/backup.env. The private key stays
# off the VM.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
	printf 'This script must run as root (sudo).\n' >&2
	exit 1
fi

APP_DIR="${APP_DIR:-/opt/agendapro}"
DEFAULT_IMAGE="ghcr.io/josuerangel2005/agendapro/api"
DEPLOY_USER="${SUDO_USER:-root}"

export DEBIAN_FRONTEND=noninteractive

# Preseed iptables-persistent so installing it never opens an interactive
# dialog and saves the current rules.
echo "iptables-persistent iptables-persistent/autosave_v4 boolean true" | debconf-set-selections
echo "iptables-persistent iptables-persistent/autosave_v6 boolean true" | debconf-set-selections

apt-get update
apt-get install -y --no-install-recommends \
	ca-certificates curl gnupg iptables iptables-persistent netfilter-persistent \
	unattended-upgrades

# --- Docker Engine + Compose plugin (official repository) ------------------
if ! command -v docker > /dev/null 2>&1; then
	install -m 0755 -d /etc/apt/keyrings
	curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
		-o /etc/apt/keyrings/docker.asc
	chmod a+r /etc/apt/keyrings/docker.asc

	# shellcheck disable=SC1091
	. /etc/os-release
	printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu %s stable\n' \
		"$(dpkg --print-architecture)" "${VERSION_CODENAME}" \
		> /etc/apt/sources.list.d/docker.list

	apt-get update
	apt-get install -y --no-install-recommends \
		docker-ce docker-ce-cli containerd.io \
		docker-buildx-plugin docker-compose-plugin
fi

if ! docker compose version > /dev/null 2>&1; then
	printf 'Docker Compose plugin is not available; check the Docker install.\n' >&2
	exit 1
fi

if [ "$DEPLOY_USER" != "root" ] && id "$DEPLOY_USER" > /dev/null 2>&1; then
	usermod -aG docker "$DEPLOY_USER"
fi

# --- Application directory and initial files -------------------------------
install -d -m 0750 -o "$DEPLOY_USER" -g "$DEPLOY_USER" \
	"$APP_DIR" "$APP_DIR/state"
# Backups are written by deploy.sh (the deploy user) and by the root timer.
install -d -m 0700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$APP_DIR/backups"

if [ ! -f "$APP_DIR/.env" ]; then
	(
		umask 077
		{
			printf '# Compose interpolation values read by deploy.sh (docker compose --env-file).\n'
			printf 'API_IMAGE=%s\n' "$DEFAULT_IMAGE"
			printf '# Public hostname served by Caddy, e.g. api.example.com (DNS must point here).\n'
			printf 'API_DOMAIN=\n'
			printf '# Managed automatically by deploy.sh.\n'
			printf 'API_TAG=\n'
			printf '# Optional public URLs for post-deploy smoke checks.\n'
			printf 'SMOKE_API_URL=\nSMOKE_FRONT_URL=\n'
		} > "$APP_DIR/.env"
	)
fi

if [ ! -f "$APP_DIR/api.env" ]; then
	(
		umask 077
		printf '# Application secrets read by the api container. Fill every value;\n'
		printf '# see Desarrollo/deploy/api.env.example for the full list.\n'
	) > "$APP_DIR/api.env"
fi

if [ ! -f "$APP_DIR/db.env" ]; then
	(
		umask 077
		{
			printf '# PostgreSQL container and runtime role passwords. Fill every value;\n'
			printf '# see Desarrollo/deploy/db.env.example.\n'
			printf 'POSTGRES_DB=agendapro\n'
			printf 'POSTGRES_USER=agendapro\n'
			printf 'POSTGRES_PASSWORD=\n'
			printf 'APP_DB_PASSWORD=\n'
			printf 'PLATFORM_DB_PASSWORD=\n'
		} > "$APP_DIR/db.env"
	)
fi

if [ ! -f "$APP_DIR/backup.env" ]; then
	(
		umask 077
		{
			printf '# Environment for agendapro-backup.service (off-site backups).\n'
			printf '# Leave BACKUP_S3_BUCKET empty to keep backups only on this VM.\n'
			printf 'BACKUP_S3_BUCKET=\n'
			printf '# Public GPG key copied to the VM; the private key never lives here.\n'
			printf 'BACKUP_GPG_PUBLIC_KEY=/opt/agendapro/backup-public.asc\n'
		} > "$APP_DIR/backup.env"
	)
fi

chown "$DEPLOY_USER:$DEPLOY_USER" \
	"$APP_DIR/.env" "$APP_DIR/api.env" "$APP_DIR/db.env" "$APP_DIR/backup.env"
chmod 600 "$APP_DIR/.env" "$APP_DIR/api.env" "$APP_DIR/db.env" "$APP_DIR/backup.env"

# --- Swap file for the 2 GiB host -----------------------------------
if [ -z "$(swapon --show --noheadings 2>/dev/null)" ]; then
	if [ ! -f /swapfile ]; then
		if ! fallocate -l 2G /swapfile 2> /dev/null; then
			# Fallback for filesystems without fallocate.
			dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
		fi
		chmod 600 /swapfile
		mkswap /swapfile > /dev/null
	fi
	swapon /swapfile
	if ! grep -q '^/swapfile ' /etc/fstab; then
		printf '/swapfile none swap sw 0 0\n' >> /etc/fstab
	fi
fi

# --- Firewall: SSH, HTTP and HTTPS only ------------------------------------
# The EC2 security group restricts SSH to SshCidr before traffic reaches
# the host. Persist host ACCEPT rules so they survive a reboot.
add_accept() {
	local port="$1"
	if ! iptables -C INPUT -p tcp --dport "$port" -j ACCEPT 2>/dev/null; then
		iptables -I INPUT 1 -p tcp --dport "$port" -j ACCEPT
	fi
	if command -v ip6tables > /dev/null 2>&1 \
		&& ! ip6tables -C INPUT -p tcp --dport "$port" -j ACCEPT 2>/dev/null; then
		ip6tables -I INPUT 1 -p tcp --dport "$port" -j ACCEPT
	fi
}
add_accept 22
add_accept 80
add_accept 443
netfilter-persistent save

# --- Daily database backup (systemd timer) ---------------------------------
cat > /etc/systemd/system/agendapro-backup.service <<'UNIT'
[Unit]
Description=Daily PostgreSQL backup for AgendaPro

[Service]
Type=oneshot
EnvironmentFile=-/opt/agendapro/backup.env
ExecCondition=/usr/bin/test -x /opt/agendapro/backup-db.sh
ExecStart=/opt/agendapro/backup-db.sh
Nice=10
UNIT

cat > /etc/systemd/system/agendapro-backup.timer <<'UNIT'
[Unit]
Description=Run the AgendaPro database backup every day

[Timer]
OnCalendar=*-*-* 03:15:00
Persistent=true
RandomizedDelaySec=15m

[Install]
WantedBy=timers.target
UNIT

# --- Pull-based API deployment (systemd timer) -------------------------------
cat > /etc/systemd/system/agendapro-auto-deploy.service <<UNIT
[Unit]
Description=Deploy the latest AgendaPro API image from GHCR
After=docker.service network-online.target
Wants=network-online.target
Requires=docker.service

[Service]
Type=oneshot
User=root
Environment="APP_DIR=$APP_DIR"
ExecCondition=/usr/bin/test -x "$APP_DIR/auto-deploy.sh"
ExecStart="$APP_DIR/auto-deploy.sh"
UNIT

cat > /etc/systemd/system/agendapro-auto-deploy.timer <<'UNIT'
[Unit]
Description=Check GHCR for a new AgendaPro API image every five minutes

[Timer]
OnBootSec=2min
OnUnitActiveSec=5min
AccuracySec=1s
Persistent=true

[Install]
WantedBy=timers.target
UNIT

systemctl daemon-reload
systemctl enable --now agendapro-backup.timer agendapro-auto-deploy.timer

# --- Unattended security upgrades -----------------------------------------
systemctl enable --now unattended-upgrades

printf '\nBootstrap complete.\n'
printf 'Next: fill %s/db.env and %s/api.env, and %s/.env (API_IMAGE, API_DOMAIN) and install the deployment files for the pull timer.\n' \
	"$APP_DIR" "$APP_DIR" "$APP_DIR"
printf 'Verify the EC2 security group restricts SSH to the authorized IPv4 /32.\n'
