#!/usr/bin/env bash
# تركيب أرشيف ميستري تاون — يضيف ملفاته بس، وما يلمس وناسة ولا Fixarvo
set -euo pipefail

DOMAIN="${DOMAIN:-mt.la3bak.com}"
DIR=/opt/mt-archive
SITE="/etc/nginx/sites-available/$DOMAIN"
LINK="/etc/nginx/sites-enabled/$DOMAIN"

say()  { printf '\n\033[1;33m▶ %s\033[0m\n' "$1"; }
ok()   { printf '\033[1;32m✔ %s\033[0m\n' "$1"; }
fail() { printf '\n\033[1;31m✘ %s\033[0m\n' "$1"; exit 1; }

[ "$(id -u)" = 0 ] || fail "شغّل الأمر كـ root"
command -v docker >/dev/null || fail "ما لقينا Docker على السيرفر"
command -v nginx  >/dev/null || fail "ما لقينا nginx على السيرفر"
cd "$DIR" || fail "ما لقينا مجلد $DIR"

# ---------- ١) الإعدادات ----------
say "تجهيز الإعدادات"
if [ ! -f .env ]; then
  USED=$(ss -ltnH 2>/dev/null | awk '{print $4}' || true)
  PORT=3100
  while printf '%s\n' "$USED" | grep -q ":$PORT\$"; do PORT=$((PORT+1)); done
  PASS=$(head -c 512 /dev/urandom | tr -dc 'A-Za-z0-9' | cut -c1-16)
  APATH="lawha-$(head -c 512 /dev/urandom | tr -dc 'a-z0-9' | cut -c1-8)"
  cat > .env <<EOF
YOUTUBE_API_KEY=
ADMIN_PASSWORD=$PASS
ADMIN_PATH=$APATH
BACKFILL_FROM=2019-01-01
FETCH_EVERY_MIN=360
HOST_PORT=$PORT
EOF
  chmod 600 .env
  ok "انحفظت الإعدادات (المنفذ $PORT)"
else
  ok "الإعدادات موجودة من قبل، ما غيّرناها"
fi
PORT=$(grep '^HOST_PORT=' .env | cut -d= -f2); PORT=${PORT:-3100}

# ---------- ٢) تشغيل الموقع ----------
say "بناء وتشغيل الموقع (ياخذ دقيقة أو دقيقتين)"
docker compose up -d --build
for i in $(seq 1 30); do
  curl -fsS "http://127.0.0.1:$PORT/healthz" >/dev/null 2>&1 && break
  sleep 2
done
curl -fsS "http://127.0.0.1:$PORT/healthz" >/dev/null 2>&1 || fail "الموقع ما اشتغل. أرسل لـ Claude نتيجة: docker logs mt-archive --tail 30"
ok "الموقع شغّال داخل السيرفر"

# ---------- ٣) ربط الدومين في nginx ----------
say "ربط $DOMAIN"
if [ ! -f "$SITE" ]; then
  cat > "$SITE" <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;
    client_max_body_size 1m;
    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF
  ln -sf "$SITE" "$LINK"
fi
if ! nginx -t >/dev/null 2>&1; then
  rm -f "$LINK" "$SITE"
  nginx -t >/dev/null 2>&1 && fail "صار خطأ في ملف الموقع الجديد، وشلناه. المواقع الثانية سليمة."
  fail "إعدادات nginx فيها خطأ من قبل (مو من ملفنا). ما غيّرنا شي."
fi
systemctl reload nginx
ok "انربط الدومين"

# ---------- ٤) HTTPS ----------
say "تفعيل HTTPS"
MYIP=$(curl -fsS4 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
DNSIP=$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}')
if [ "$DNSIP" != "$MYIP" ]; then
  printf '\033[1;33m! الدومين %s للحين ما وصل للسيرفر (يشير إلى: %s، والسيرفر: %s).\nانتظر شوي (لين ساعة) وشغّل نفس الأمر مرة ثانية عشان يتفعّل HTTPS.\033[0m\n' "$DOMAIN" "${DNSIP:-لا شي}" "$MYIP"
else
  if ! command -v certbot >/dev/null; then apt-get update -qq && apt-get install -y -qq certbot python3-certbot-nginx; fi
  if certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --redirect --register-unsafely-without-email >/tmp/mt-certbot.log 2>&1; then
    ok "HTTPS شغّال"
  else
    printf '\033[1;33m! ما قدرنا نفعّل HTTPS الحين. الموقع شغّال على http. شغّل الأمر مرة ثانية بعد شوي.\033[0m\n'
  fi
fi

# ---------- ٥) أوامر مختصرة ----------
cat > /usr/local/bin/mt-update <<'EOF'
#!/usr/bin/env bash
set -e
cd /opt/mt-archive && git pull && docker compose up -d --build && echo "✔ تحدّث الموقع"
EOF
cat > /usr/local/bin/mt-key <<'EOF'
#!/usr/bin/env bash
set -e
cd /opt/mt-archive
read -rp "الصق مفتاح يوتيوب واضغط Enter: " KEY
KEY=$(echo "$KEY" | tr -d '[:space:]')
[ -n "$KEY" ] || { echo "ما كتبت شي"; exit 1; }
sed -i "s|^YOUTUBE_API_KEY=.*|YOUTUBE_API_KEY=$KEY|" .env
docker compose up -d
echo "✔ انحفظ المفتاح، والموقع بيبدأ يجمع المقاطع خلال دقيقة"
EOF
cat > /usr/local/bin/mt-info <<'EOF'
#!/usr/bin/env bash
cd /opt/mt-archive
D=$(ls /etc/nginx/sites-enabled | grep -m1 '^mt\.' || echo mt.la3bak.com)
echo "الموقع:        https://$D"
echo "لوحة التحكم:   https://$D/$(grep '^ADMIN_PATH=' .env | cut -d= -f2)/"
echo "كلمة السر:     $(grep '^ADMIN_PASSWORD=' .env | cut -d= -f2)"
grep -q '^YOUTUBE_API_KEY=.\+' .env && echo "مفتاح يوتيوب:  موجود ✔" || echo "مفتاح يوتيوب:  ناقص — شغّل الأمر mt-key"
EOF
chmod +x /usr/local/bin/mt-update /usr/local/bin/mt-key /usr/local/bin/mt-info

printf '\n\033[1;32m═══════ خلص التركيب ═══════\033[0m\n'
mt-info
printf '\nاحفظ رابط اللوحة وكلمة السر. تقدر تشوفهم أي وقت بالأمر: mt-info\n'
