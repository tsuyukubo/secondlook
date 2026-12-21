#!/usr/bin/env python3
"""Turn demo/raw/*.webm + demo/captions.json into demo/demo.mp4 (< 3 min)."""
import json, glob, subprocess, pathlib

caps = json.load(open('demo/captions.json'))
raw = glob.glob('demo/raw/*.webm')[0]
SCALE, OFFSET = 1.12, -1.4  # body slowed slightly; +4s title card, captions lead
filters = []
for i, c in enumerate(caps):
    start = max(0, c['t'] * SCALE + OFFSET)
    end = (caps[i + 1]['t'] * SCALE + OFFSET) if i + 1 < len(caps) else start + 9
    words, lines, cur = c['text'].split(), [], ''
    for w in words:
        if len(cur) + len(w) > 58:
            lines.append(cur); cur = w
        else:
            cur = (cur + ' ' + w).strip()
    lines.append(cur)
    pathlib.Path(f'/tmp/slcap{i}.txt').write_text('\n'.join(lines))
    filters.append(
        f"drawtext=expansion=none:textfile=/tmp/slcap{i}.txt:fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
        f":fontsize=22:fontcolor=white:box=1:boxcolor=black@0.68:boxborderw=10"
        f":x=(w-text_w)/2:y=h-text_h-34:enable='between(t,{start:.1f},{end:.1f})'")

def card(text, sub, out, size=64, dur=4):
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'lavfi', '-i',
        f'color=c=0x0a0f1e:s=1280x800:d={dur}', '-vf',
        f"drawtext=text='{text}':fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:fontsize={size}:fontcolor=white:x=(w-text_w)/2:y=(h-text_h)/2-30,"
        f"drawtext=text='{sub}':fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:fontsize=28:fontcolor=#f5b544:x=(w-text_w)/2:y=(h-text_h)/2+50",
        '-r', '30', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', out], check=True)

card('SecondLook', 'Before you tap, take a second look', '/tmp/sl-title.mp4')
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', raw, '-vf',
    'setpts=1.12*PTS,fps=30,scale=1280:800,' + ','.join(filters),
    '-an', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '23', '/tmp/sl-body.mp4'], check=True)
card('SecondLook', 'Paste - See the evidence - Act safely', '/tmp/sl-end.mp4', 56)
pathlib.Path('/tmp/sl-list.txt').write_text(
    "file '/tmp/sl-title.mp4'\nfile '/tmp/sl-body.mp4'\nfile '/tmp/sl-end.mp4'\n")
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0',
    '-i', '/tmp/sl-list.txt', '-c', 'copy', 'demo/demo.mp4'], check=True)
print(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration,size',
    '-of', 'default=noprint_wrappers=1', 'demo/demo.mp4'], capture_output=True, text=True).stdout)
