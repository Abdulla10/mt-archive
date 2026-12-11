#!/usr/bin/env bash
# نقل الموقع للدومين الجديد ghamida.my، والقديم mt.la3bak.com يحوّل له بروحه
# ما يلمس أي موقع ثاني على السيرفر
set -uo pipefail
NEW=ghamida.my
OLD=mt.la3bak.com
DIR=/opt/mt-archive
say()  { printf '\n\033[1;33m▶ %s\033[0m\n' "$1"; }
ok()   { printf '\033[1;32m✔ %s\033[0m\n' "$1"; }
fail() { printf '\n\033[1;31m✘ %s\033[0m\n' "$1"; exit 1; }

[ "$(id -u)" = 0 ] || fail "شغّل الأمر كـ root"
cd "$DIR" || fail "ما لقينا مجلد الموقع"
PORT=$(grep '^HOST_PORT=' .env | cut -d= -f2); PORT=${PORT:-3100}

# ---------- ١) هل الدومين يأشر على السيرفر؟ ----------
say "نشيّك إن $NEW يأشر على السيرفر"
MYIP=$(curl -fsS4 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
IP1=$(getent ahostsv4 "$NEW" | awk 'NR==1{print $1}')
IP2=$(getent ahostsv4 "www.$NEW" | awk 'NR==1{print $1}')
if [ "$IP1" != "$MYIP" ]; then
  fail "الدومين $NEW للحين ما وصل للسيرفر (يأشر على: ${IP1:-لا شي}، والسيرفر: $MYIP).
تأكد إنك حطيت سجل A في إعدادات الدومين، وانتظر شوي (أحياناً لين كم ساعة) وشغّل نفس الأمر مرة ثانية. ما تغيّر شي في السيرفر."
fi
DOMS="-d $NEW"; NAMES="$NEW"
if [ "$IP2" = "$MYIP" ]; then DOMS="$DOMS -d www.$NEW"; NAMES="$NAMES www.$NEW"; fi
ok "الدومين واصل للسيرفر"

# ---------- ٢) ربط الدومين الجديد ----------
say "ربط $NEW"
SITE=/etc/nginx/sites-available/$NEW
if [ ! -f "$SITE" ]; then
  cat > "$SITE" <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name $NAMES;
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
  ln -sf "$SITE" /etc/nginx/sites-enabled/$NEW
fi
if ! nginx -t >/dev/null 2>&1; then
  rm -f "$SITE" /etc/nginx/sites-enabled/$NEW
  fail "صار خطأ في ملف الدومين الجديد وشلناه. المواقع الثانية سليمة."
fi
systemctl reload nginx
ok "انربط"

# ---------- ٣) HTTPS ----------
say "تفعيل HTTPS"
command -v certbot >/dev/null || { apt-get update -qq && apt-get install -y -qq certbot python3-certbot-nginx; }
if ! certbot --nginx $DOMS --non-interactive --agree-tos --redirect --register-unsafely-without-email >/tmp/mt-newdomain.log 2>&1; then
  tail -5 /tmp/mt-newdomain.log
  fail "ما قدرنا نفعّل HTTPS. الموقع القديم للحين شغّال عادي. صوّر لي هالرسالة."
fi
ok "HTTPS شغّال على $NEW"

# ---------- ٤) القديم يحوّل للجديد ----------
say "تحويل $OLD إلى $NEW"
OSITE=/etc/nginx/sites-available/$OLD
CERT=/etc/letsencrypt/live/$OLD
if [ -f "$OSITE" ] && [ -f "$CERT/fullchain.pem" ]; then
  cp "$OSITE" "/root/$OLD.nginx.bak"
  cat > "$OSITE" <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name $OLD;
    return 301 https://$NEW\$request_uri;
}
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name $OLD;
    ssl_certificate $CERT/fullchain.pem;
    ssl_certificate_key $CERT/privkey.pem;
    return 301 https://$NEW\$request_uri;
}
EOF
  if nginx -t >/dev/null 2>&1; then systemctl reload nginx; ok "أي أحد يفتح $OLD ينتقل لـ $NEW بروحه"
  else cp "/root/$OLD.nginx.bak" "$OSITE"; nginx -t >/dev/null 2>&1 && systemctl reload nginx
    printf '\033[1;33m! ما قدرنا نسوي التحويل، رجعنا القديم مثل ما كان. الجديد شغّال.\033[0m\n'; fi
else
  printf '\033[1;33m! ما لقينا إعدادات %s، فما سوينا تحويل. الجديد شغّال.\033[0m\n' "$OLD"
fi

sed -i "s|^D=.*|D=$NEW|" /usr/local/bin/mt-info 2>/dev/null || true
printf '\n\033[1;32m═══════ خلص ═══════\033[0m\nالموقع الحين: https://%s\n' "$NEW"
mt-info 2>/dev/null | sed -n '2,3p'
