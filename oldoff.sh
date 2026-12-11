#!/usr/bin/env bash
# إيقاف الرابط القديم mt.la3bak.com نهائياً (ما يفتح ولا يحوّل)
# ما يلمس أي موقع ثاني على السيرفر
set -uo pipefail
OLD=mt.la3bak.com
SITE=/etc/nginx/sites-available/$OLD
CERT=/etc/letsencrypt/live/$OLD
[ "$(id -u)" = 0 ] || { echo "شغّل الأمر كـ root"; exit 1; }
[ -f "$SITE" ] && cp "$SITE" "/root/$OLD.nginx.bak2"

if [ -f "$CERT/fullchain.pem" ]; then
  SSL="
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name $OLD;
    ssl_certificate $CERT/fullchain.pem;
    ssl_certificate_key $CERT/privkey.pem;
    return 444;
}"
else SSL=""; fi
cat > "$SITE" <<EOF
# الرابط القديم موقوف: يقفل الاتصال بدون ما يفتح أي شي
server {
    listen 80;
    listen [::]:80;
    server_name $OLD;
    return 444;
}$SSL
EOF
ln -sf "$SITE" /etc/nginx/sites-enabled/$OLD
if nginx -t >/dev/null 2>&1; then
  systemctl reload nginx
  printf '\033[1;32m✔ الرابط القديم %s انوقف، ما يفتح شي الحين\033[0m\n' "$OLD"
  printf '✔ الموقع شغّال على: https://ghamida.my\n'
else
  [ -f "/root/$OLD.nginx.bak2" ] && cp "/root/$OLD.nginx.bak2" "$SITE"
  nginx -t >/dev/null 2>&1 && systemctl reload nginx
  printf '\033[1;31m✘ صار خطأ ورجعنا كل شي مثل ما كان. صوّر لي الشاشة.\033[0m\n'
fi
