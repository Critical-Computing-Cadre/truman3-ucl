#!/bin/bash
# Sets up the test machine: Ubuntu 24.04 with Docker, Caddy in front, and this repository's UCL stack.
# Run as root, once, with UCL_TEST_HOST set to the machine's address. Passwords are made here and
# kept only in /opt/truman3-ucl/.env.ucl.
set -euo pipefail
: "${UCL_TEST_HOST:?Set UCL_TEST_HOST, such as ucl-test.truman-research.org}"
REPO=https://github.com/Critical-Computing-Cadre/truman3-ucl.git
DIR=/opt/truman3-ucl

export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq ca-certificates curl gnupg git openssl debian-keyring debian-archive-keyring apt-transport-https

# Docker, from Docker's own repository.
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" >/etc/apt/sources.list.d/docker.list
# Caddy, from its own repository.
curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt >/etc/apt/sources.list.d/caddy-stable.list
apt-get update -q
apt-get install -yq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin caddy

[ -d "$DIR" ] || git clone "$REPO" "$DIR"
cd "$DIR"

if [ ! -f .env.ucl ]; then
  umask 077
  secret() { openssl rand -hex 24; }
  owner=$(secret) app=$(secret)
  cat >.env.ucl <<ENV
UCL_POSTGRES_PASSWORD=$(secret)
UCL_OWNER_PASSWORD=$owner
UCL_DATABASE_OWNER_URL=postgres://truman_owner:$owner@postgres:5432/truman_study
UCL_DATABASE_URL=postgres://truman_app:$app@postgres:5432/truman_study
UCL_DATABASE_APP_PASSWORD=$app
UCL_PARTICIPANT_URL=https://$UCL_TEST_HOST
UCL_MEDIA_PUBLIC_URL=https://$UCL_TEST_HOST/truman-media
UCL_TRUSTED_PROXIES=2
UCL_S3_REGION=us-east-1
UCL_S3_BUCKET=truman-media
UCL_S3_ENDPOINT=http://storage:8333
UCL_S3_ACCESS_KEY_ID=local
UCL_S3_SECRET_ACCESS_KEY=local
UCL_CLASSIFIER_KEY=$(secret)
UCL_TRUMAN_SECRET_KEY=$(openssl rand -base64 32)
UCL_MODEL_ID=tum-nlp/bertweet-sexism
UCL_MODEL_REVISION=506eca28327c7d2463d6ee8ac255595b9132db85
UCL_MODEL_THRESHOLD=0.5
UCL_MODEL_POSITIVE_LABEL=1
UCL_MODEL_MAX_TOKENS=256
UCL_CLASSIFIER_TIMEOUT_MS=5000
UCL_WEB_PORT=15190
ENV
fi

docker compose --env-file .env.ucl -f compose.ucl.yaml -f deploy/ucl/test/compose.test.yaml \
  up -d --build --wait --wait-timeout 900

install -m 0644 deploy/ucl/test/Caddyfile /etc/caddy/Caddyfile
mkdir -p /etc/systemd/system/caddy.service.d
printf '[Service]\nEnvironment=UCL_TEST_HOST=%s\n' "$UCL_TEST_HOST" >/etc/systemd/system/caddy.service.d/host.conf
systemctl daemon-reload
systemctl restart caddy
curl --fail --silent http://127.0.0.1:15190/api/health/ready && echo " Truman is ready."
