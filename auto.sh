#!/usr/bin/env bash
# يشغّل التحديث التلقائي: كل ١٥ دقيقة يشيك على التعديلات الجديدة وينزلها بروحه
set -e
cat > /usr/local/bin/mt-autoupdate <<'IN'
#!/usr/bin/env bash
cd /opt/mt-archive || exit 0
git fetch -q origin main || exit 0
if [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]; then
  git reset -q --hard origin/main
  docker compose up -d --build >/dev/null 2>&1 && echo "$(date '+%F %T') تحدّث الموقع" >> /var/log/mt-autoupdate.log
fi
IN
chmod +x /usr/local/bin/mt-autoupdate
echo '*/15 * * * * root /usr/local/bin/mt-autoupdate' > /etc/cron.d/mt-archive
chmod 644 /etc/cron.d/mt-archive
command -v cron >/dev/null 2>&1 || command -v crond >/dev/null 2>&1 || { apt-get update -qq && apt-get install -y -qq cron; }
systemctl enable --now cron >/dev/null 2>&1 || true
/usr/local/bin/mt-autoupdate
printf '\n\033[1;32m✔ خلاص: الموقع صار يتحدث بروحه كل ربع ساعة\033[0m\n'
