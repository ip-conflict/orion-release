#!/bin/sh
# MediaMTX lo lancia quando un drone comincia a trasmettere su drone/<chiave> e lo ferma quando smette: ripubblica
# il video in sala/<chiave>, che è quello che la sala guarda e che si registra. Per provarlo a mano:
#   MTX_PATH=drone/<chiave> G1=<chiave> RTSP_PORT=8554 ORION_DRONE_SEGRETO=... sh drone-converti.sh

set -u
CHIAVE=${G1:?}
BASE="rtsp://orion:${ORION_DRONE_SEGRETO:?}@127.0.0.1:${RTSP_PORT:-8554}"
DA="$BASE/drone/$CHIAVE"

# Cinque secondi di video: il browser in WebRTC non mostra i B-frame né l'H.265, e chi apre la diretta a metà
# aspetta il fotogramma chiave dopo; i DJI ne mandano pochi, quindi meno di due nel campione vuol dire convertire.
# Un Matrice 4E manda fino a 14 Mbit/s: copiati, peserebbero così su ogni spettatore e sul disco (6 GB l'ora).
MASSIMO_KBPS=6000
esame=$(timeout 20 ffprobe -v error -rtsp_transport tcp -select_streams v:0 -read_intervals "%+#150" \
    -show_entries stream=codec_name:frame=pict_type,key_frame,pkt_size,pts_time -of default=nw=1 "$DA" 2> /dev/null)
codifica=$(echo "$esame" | sed -n 's/^codec_name=//p' | head -n 1)
bframe=$(echo "$esame" | grep -c '^pict_type=B')
fotogrammi_chiave=$(echo "$esame" | grep -c '^key_frame=1')
kbps=$(echo "$esame" | awk -F= '$1 == "pkt_size" { b += $2 }
    $1 == "pts_time" && $2 ~ /^[0-9]/ { if (!n++) { min = max = $2 + 0 } if ($2 + 0 < min) min = $2 + 0; if ($2 + 0 > max) max = $2 + 0 }
    END { printf "%d", (max - min >= 1) ? b * 8 / 1000 / (max - min) : 0 }')

if [ "${ORION_DRONE_CONVERTI:-auto}" != sempre ] && [ "$codifica" = h264 ] && [ "$bframe" -eq 0 ] && [ "$fotogrammi_chiave" -ge 2 ] && [ "$kbps" -le "$MASSIMO_KBPS" ]; then
    modo=copia
    set -- -c:v copy
else
    modo=conversione
    # Come il drone finto: H.264 senza B-frame, un fotogramma chiave ogni due secondi, al massimo 1080p.
    set -- -c:v libx264 -preset veryfast -tune zerolatency -pix_fmt yuv420p -vf "scale=-2:'min(1080,ih)'" \
        -b:v 4M -maxrate 4M -bufsize 8M -force_key_frames "expr:gte(t,n_forced*2)" -bf 0
fi
[ "$bframe" -eq 0 ] && conB= || conB=" con B-frame"
[ "$fotogrammi_chiave" -ge 2 ] && conK= || conK=", fotogrammi chiave rari"
[ "$kbps" -le "$MASSIMO_KBPS" ] && conP= || conP=", $kbps kbit/s"
[ "${ORION_DRONE_CONVERTI:-auto}" != sempre ] && conS= || conS=" (ORION_DRONE_CONVERTI=sempre)"
echo "Drone ${CHIAVE%"${CHIAVE#????}"}…: video ${codifica:-non riconosciuto}$conB$conK$conP, $modo per la sala$conS."

exec ffmpeg -hide_banner -loglevel warning -fflags nobuffer -rtsp_transport tcp -i "$DA" -map 0:v:0 "$@" -an \
    -f rtsp -rtsp_transport tcp "$BASE/sala/$CHIAVE?modo=$modo&da=${codifica:-sconosciuto}"
