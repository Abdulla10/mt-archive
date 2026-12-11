#!/usr/bin/env bash
# كلمة سر جديدة للوحة التحكم (سهلة الكتابة) + تصليح أمر mt-info
set -uo pipefail
cd /opt/mt-archive || { echo "ما لقينا مجلد الموقع"; exit 1; }
[ "$(id -u)" = 0 ] || { echo "شغّل الأمر كـ root"; exit 1; }
# حروف صغيرة وأرقام بس، بدون الحروف اللي تتشابه (l 1 o 0)
NEW=$(tr -dc 'abcdefghjkmnpqrstuvwxyz23456789' </dev/urandom | head -c 12)
if grep -q '^ADMIN_PASSWORD=' .env; then sed -i "s|^ADMIN_PASSWORD=.*|ADMIN_PASSWORD=$NEW|" .env; else echo "ADMIN_PASSWORD=$NEW" >> .env; fi
docker compose up -d >/dev/null 2>&1 || docker-compose up -d >/dev/null 2>&1
# mt-info: كل رابط وكلمة السر في سطر بروحه عشان ما تنقلب
cat > /usr/local/bin/mt-info <<'EOT'
#!/usr/bin/env bash
cd /opt/mt-archive
D=ghamida.my
echo "رابط الموقع:"
echo "https://$D"
echo "رابط لوحة التحكم:"
echo "https://$D/$(grep '^ADMIN_PATH=' .env | cut -d= -f2)/"
echo "كلمة السر (السطر اللي تحت):"
echo "$(grep '^ADMIN_PASSWORD=' .env | cut -d= -f2)"
EOT
chmod +x /usr/local/bin/mt-info
sleep 4
printf '\n\033[1;32m✔ تغيّرت كلمة السر\033[0m\n'
echo "كلمة السر الجديدة (السطر اللي تحت):"
printf '\033[1;33m%s\033[0m\n' "$NEW"
echo "رابط لوحة التحكم:"
echo "https://ghamida.my/$(grep '^ADMIN_PATH=' .env | cut -d= -f2)/"
