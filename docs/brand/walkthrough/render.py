"""Assemble the real Chrome recordings with English/Chinese open captions and chapters.

Run record-studio.mjs first. The checkout segment is included with the sources
so that rebuilding the film does not place additional test orders.
Dependencies: Pillow 11.3, imageio-ffmpeg 0.6, Avenir Next and Hiragino Sans GB.
"""
from pathlib import Path
import json
import math
import os
import re
import subprocess
from PIL import Image, ImageDraw, ImageFont
import imageio_ffmpeg

DIR = Path(__file__).resolve().parent
WORK = Path(os.getenv("FILM_WORK", "/private/tmp/pindou-walkthrough"))
EDIT = WORK / "assembly"
EDIT.mkdir(parents=True, exist_ok=True)
FF = imageio_ffmpeg.get_ffmpeg_exe()
W, H, F, FPS = 1440, 900, 122, 25
FG, BG, ACCENT = "#203D32", "#F6F5F0", "#D9EF87"
EN = "/System/Library/Fonts/Avenir Next.ttc"
ZH = "/System/Library/Fonts/Hiragino Sans GB.ttc"
PUBLIC = DIR.parents[2] / "public" / "brand" / "walkthrough"
PUBLIC.mkdir(parents=True, exist_ok=True)
destination = PUBLIC / "PinDou-Walkthrough-EN-ZH.mp4"

def font(file, size, index=0):
    return ImageFont.truetype(file, size, index)

def run(args):
    subprocess.run([FF, "-hide_banner", "-loglevel", "error", "-y"] + list(map(str, args)), check=True)

def source_duration(file):
    # Container durations for Playwright videos may include the final duplicate frame.
    result = subprocess.run([FF, "-hide_banner", "-i", str(file)], capture_output=True, text=True)
    match = re.search(r"Duration: (\d+):(\d+):([\d.]+)", result.stderr)
    if not match:
        raise ValueError("Cannot read video duration: " + str(file))
    hh, mm, ss = map(float, match.groups())
    return hh*3600+mm*60+ss

def inspect(id):
    folder = DIR / "source" if id == "checkout" else WORK
    res = json.loads((folder / (id+".json")).read_text())
    res["source"] = folder / res["file"]
    duration = source_duration(res["source"])
    # Match the captions to each source recording.
    res["end"] = min(res["end"], duration)
    return res

def add(clip, section, indices=None):
    cues = clip["cues"]
    for i in range(len(cues)) if indices is None else indices:
        begin = cues[i]["t"]
        end = cues[i+1]["t"] if i+1 < len(cues) else clip["end"]
        if "cut" in clip and begin < clip["cut"][0] < end:
            end = clip["cut"][0]
        end = min(end, clip["end"])
        assert end - begin > .25, (clip["id"], begin, end)
        timeline.append(dict(source=clip["source"], start=begin, duration=end-begin,
                             en=cues[i]["en"], zh=cues[i]["zh"], section=section))

def fit(d, msg, face, start, limit, index=0):
    for size in range(start, 17, -1):
        f = font(face, size, index)
        if d.textlength(msg, font=f) <= limit:
            return f
    raise ValueError("Caption too long: " + msg)

def footer(shot, i, total):
    footer = Image.new("RGB", (W,F), FG)
    d = ImageDraw.Draw(footer)
    d.rectangle((0, 0, W, 3),fill="#496454")
    d.rectangle((0, 0, round(W*(i+1)/total), 3),fill=ACCENT)
    footer_en = fit(d, shot["en"], EN, 32, W-245, 2)
    footer_zh = fit(d, shot["zh"], ZH, 24, W-245)
    d.text((36, 20), shot["en"], font=footer_en, fill=BG)
    d.text((38, 71), shot["zh"], font=footer_zh, fill=ACCENT)
    d.text((W-36, 31),"pindou.",font=font(EN,34,8), fill=BG, anchor="ra")
    d.text((W-37, 81),shot["section"],font=font(EN,15,2),fill="#c3d0bf",anchor="ra")
    return footer

def title():
    page=Image.new("RGB",(W,H+F),BG)
    d=ImageDraw.Draw(page)
    card=Image.open(WORK/"Pocket frog.png").convert("RGB")
    # PinDou's PNG export includes its own caption below the square artwork.
    art=card.crop((0,0,card.width,card.width)).resize((680,680),Image.Resampling.LANCZOS)
    page.paste(art,(742,160))
    d.text((66,53),"pindou.",font=font(EN,58,8),fill=FG)
    d.rounded_rectangle((72,284,179,292),radius=4,fill="#84a840")
    d.text((65,338),"Make a frog",font=font(EN,85,8),fill=FG)
    d.text((65,437),"together.",font=font(EN,85,8),fill=FG)
    d.text((73,591),"一起拼一只口袋小青蛙",font=font(ZH,46),fill=FG)
    d.line((73,870,1365,870),fill="#bec8b7",width=2)
    d.text((73,906),"PinDou × Artisan’s Nest",font=font(EN,28,2),fill=FG)
    d.text((1366,912),"Studio walkthrough   /   双语操作演示",font=font(ZH,22),fill=FG,anchor="ra")
    return page

def timestamp(ms):
    h,rem=divmod(ms,3600000); m,rem=divmod(rem,60000); s,ms=divmod(rem,1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"

timeline=[]
for id, section in [("templates","Templates"),("options","Templates"),("image","Image import"),("drawing","Drawing tools"),("tables","Pick & place"),("save","Save & export"),("settings","Settings & files")]:
    add(inspect(id),section)
coop=inspect("invite")
add(coop,"Shared table",[0])
add(inspect("guest"),"Shared table")
add(coop,"Shared table",[1,2])
add(inspect("partner"),"Retail partner")
add(inspect("fusion"),"Digital fusion")
add(inspect("checkout"),"Test order")

enc=["-an","-c:v","libx264","-preset","veryfast","-crf","19","-pix_fmt","yuv420p","-r",FPS,"-threads","4"]
title_file=EDIT/"title.png"
title().save(title_file)
clips=[EDIT/"000.mp4"]
run(["-loop",1,"-framerate",FPS,"-i",title_file,"-t",3.2,*enc,clips[0]])
chapters=[("PinDou",0)]
frames=80
subs=[]
for i, shot in enumerate(timeline):
    out=EDIT/f"{i+1:03}.mp4"
    overlay=EDIT/f"{i+1:03}.png"
    footer(shot,i,len(timeline)).save(overlay)
    rate=1.0
    # Compress long stretches of typing and mouse movement while preserving actions.
    if shot["duration"]>12:
        rate=min(1.55,shot["duration"]/12)
    nframes=max(1,math.floor(FPS*shot["duration"]/rate))
    if chapters[-1][0]!=shot["section"]:
        chapters.append((shot["section"],round(frames*1000/FPS)))
    start_ms=round(frames*1000/FPS)
    frames += nframes
    subs.append((start_ms,round(frames*1000/FPS),shot["en"],shot["zh"]))
    filters=(f"[0:v]setpts=(PTS-STARTPTS)/{rate:.6f},fps={FPS},"
             f"scale={W}:{H}:force_original_aspect_ratio=decrease,"
             f"pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color=0xf6f5f0,setsar=1,"
             f"tpad=stop_mode=clone:stop_duration=1[screen];[screen][1:v]vstack=inputs=2[out]")
    run(["-ss",f"{shot['start']:.4f}","-t",f"{shot['duration']:.4f}","-i",shot["source"],
         "-loop",1,"-framerate",FPS,"-i",overlay,"-filter_complex",filters,"-map","[out]",
         "-frames:v",nframes,*enc,out])
    clips.append(out)
    print(i+1,shot["section"],round(nframes/FPS,1),flush=True)

manifest=EDIT/"concat.txt"
manifest.write_text("".join("file '"+f.name+"'\n" for f in clips))
meta=EDIT/"chapters.ffmeta"
total=round(frames*1000/FPS)
meta.write_text(";FFMETADATA1\ntitle=PinDou | Make a frog together\n" + "".join(
    f"[CHAPTER]\nTIMEBASE=1/1000\nSTART={start}\nEND={chapters[i+1][1] if i+1<len(chapters) else total}\ntitle={name}\n"
    for i,(name,start) in enumerate(chapters)))
rendered=EDIT/"final.mp4"
run(["-f","concat","-safe",0,"-i",manifest,"-f","ffmetadata","-i",meta,"-map","0:v:0",
     "-map_metadata",1,"-map_chapters",1,"-c","copy","-movflags","+faststart",rendered])
(EDIT/"final.srt").write_text("\n\n".join(
    f"{i+1}\n{timestamp(a)} --> {timestamp(b)}\n{en}\n{zh}" for i,(a,b,en,zh) in enumerate(subs))+"\n")
assert abs(source_duration(rendered)-total/1000)<.15
run(["-i",rendered,"-map","0:v","-f","null","-"])
rendered.replace(destination)
(EDIT/"final.srt").replace(PUBLIC/"PinDou-Walkthrough-EN-ZH.srt")
print(f"{destination} — {total/1000:.2f}s, {len(chapters)} chapters, fully decoded")
