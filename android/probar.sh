#!/usr/bin/env bash
# Abre el APK en un Android de verdad (emulador), toca Compartir y confirma que no se cae. Deja capturas en build/.
set -uo pipefail
adb wait-for-device; until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ]; do sleep 3; done; sleep 15
adb install -r build/Esquemas.apk; adb logcat -c; adb shell input keyevent 82
adb shell am start -W -n co.handeress.esquemas/.MainActivity; sleep 12
adb exec-out screencap -p > build/1-abre.png
S=$(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1); W=${S%x*}; H=${S#*x}
adb shell input swipe $((W/5)) $((H/2)) $((W*4/5)) $((H/2)) 400; sleep 1
adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb pull /sdcard/u.xml build/u.xml >/dev/null
toca() { python3 - "$1" <<'P'
import re,sys; t=open('build/u.xml',encoding='utf-8').read()
for m in re.finditer(r'<node[^>]*>',t):
    n=m.group(0)
    if re.search(r'(text|content-desc)="[^"]*'+sys.argv[1],n): b=list(map(int,re.findall(r'\d+',re.search(r'bounds="([^"]+)"',n).group(1)))); print((b[0]+b[2])//2,(b[1]+b[3])//2); break
P
}
P=$(toca Compartir); echo "Compartir en: $P"; [ -n "$P" ] && adb shell input tap $P; sleep 5
adb exec-out screencap -p > build/2-comparte.png
adb shell dumpsys activity activities | grep -iE 'ResumedActivity' | head -3 | tee build/actividad.txt
adb logcat -d | grep -E "FATAL EXCEPTION|chromium.*(ERROR|Uncaught)|esquemas.*Exception" | tee build/errores.txt
! grep -q "FATAL" build/errores.txt && grep -qiE "chooser|resolver|intentresolver" build/actividad.txt
