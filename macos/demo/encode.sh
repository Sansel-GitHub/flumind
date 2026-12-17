#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
folder="${1:?Supply the build/demo.* directory printed by record.sh}"
test -s "$folder/frames.ffconcat"
mkdir -p docs/demo
ffmpeg -nostdin -hide_banner -loglevel error -y -f concat -safe 0 -i "$folder/frames.ffconcat" \
    -vf "fps=30,scale=1920:1080:flags=lanczos,format=yuv420p" -an -c:v libx264 -crf 16 -preset medium \
    -movflags +faststart -metadata title="Flumind · 山野咖啡周末市集" "$folder/market.mp4"
for file in map.png edit.png dark.png focus.png market.mp4; do
    cp "$folder/$file" docs/demo/
done
ffprobe -v error -select_streams v:0 -show_entries stream=codec_name,width,height,r_frame_rate,duration docs/demo/market.mp4
ffmpeg -nostdin -hide_banner -loglevel error -y -ss 12.3 -t 8.5 -i docs/demo/market.mp4 \
    -filter_complex "fps=12,scale=880:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" \
    -loop 0 docs/demo/connecting.gif
