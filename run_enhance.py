#!/usr/bin/env python3
import subprocess, sys, os
from pathlib import Path

def sh(cmd, check=True):
    print(f"\n$ {cmd}")
    return subprocess.run(cmd, shell=True, check=check)

# 1. 依赖
sh(f"{sys.executable} -m pip install --upgrade pip setuptools -q")
sh(f"{sys.executable} -m pip install pillow colorthief -q")

# 2. 找字体：优先 fonts/lemi.ttf，否则系统圆体兜底
font_candidates = [
    "fonts/lemi.ttf", "fonts/乐米波波体.ttf",
    "C:/Windows/Fonts/simyou.ttf",           # Windows 幼圆
    "/System/Library/Fonts/PingFang.ttc",     # macOS 苹方
    "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc",  # Linux 文泉驿
]
font = next((f for f in font_candidates if Path(f).exists()), None)
if not font:
    sys.exit("找不到可用字体，请把乐米波波体放到 fonts/lemi.ttf 后重跑")
print(f"✅ 使用字体：{font}")

# 3. 生成增强脚本（内嵌，不需要你另外保存）
enhance_src = r'''
import colorsys, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance, ImageOps
from colorthief import ColorThief

SRC_ROOT = Path("source-assets/image-originals")
FONT_PATH = sys.argv[1]
DRY = "--dry-run" in sys.argv
INPLACE = "--inplace" in sys.argv
FONT_SIZE_RATIO = 0.035
PADDING = 20

DESC_MAP = {
    "alumni-visit":"校友来访交流活动","farewell":"毕业欢送会活动",
    "team-building":"团队建设活动","youth-league":"团委青年活动",
    "diy":"DIY 创意竞赛活动","electronic-design":"电子设计竞赛活动",
    "fingertip-storm":"指尖风暴竞赛活动","misc":"综合竞赛活动",
    "zhanwang-cup":"展望杯竞赛活动","embedded":"嵌入式部门活动",
    "mechanical":"机械部门活动",
    "robot-ai-innovation":"机器人 AI 创新赛 · 全国一等奖",
    "digital-media":"数字媒体赛 · 全国一等奖",
    "engineering-practice":"工程实践赛 · 全国特别奖",
    "icpc-asia":"ICPC 亚洲区域赛 · 铜牌",
    "raicom-ros":"RAICOM ROS 赛 · 全国一等奖",
    "robot-fighting":"机器人格斗赛 · 全国一等奖",
    "business-elite":"商业精英赛 · 全国一等奖",
}
def get_desc(p):
    rel = str(p.relative_to(SRC_ROOT)).lower()
    for k,v in DESC_MAP.items():
        if k in rel: return v
    return "无线电爱好者协会活动"

def enhance(img):
    img = img.resize((img.width*2, img.height*2), Image.LANCZOS)
    img = img.filter(ImageFilter.UnsharpMask(radius=2, percent=160, threshold=3))
    return ImageEnhance.Contrast(img).enhance(1.08)

def dom(img):
    t = img.copy(); t.thumbnail((200,200)); t.save("/tmp/_ct.png")
    try: return ColorThief("/tmp/_ct.png").get_color(quality=1)
    except: return (128,128,128)

def text_col(rgb):
    h,s,v = colorsys.rgb_to_hsv(*[c/255 for c in rgb])
    r,g,b = colorsys.hsv_to_rgb((h+0.05)%1, min(s+0.2,0.7), 0.95)
    return int(r*255),int(g*255),int(b*255)

def back_col(rgb):
    h,s,v = colorsys.rgb_to_hsv(*[c/255 for c in rgb])
    r,g,b = colorsys.hsv_to_rgb(h, s*0.6, max(v*0.35,0.12))
    return int(r*255),int(g*255),int(b*255),170

files = [p for p in SRC_ROOT.rglob("*")
         if p.suffix.lower() in {".jpg",".jpeg",".png",".webp"} and "_enhanced" not in p.parts]
print(f"共 {len(files)} 张")
for p in sorted(files):
    desc = get_desc(p)
    if DRY:
        print(f"[DRY] {p.relative_to(SRC_ROOT)} -> 「{desc}」"); continue
    try:
        raw = ImageOps.exif_transpose(Image.open(p))
        if raw.mode in ("RGBA","LA"):
            bg = Image.new("RGB", raw.size, (255,255,255)); bg.paste(raw, mask=raw.split()[-1]); img = bg
        else: img = raw.convert("RGB")
    except Exception as e:
        print(f"[SKIP] {p}: {e}"); continue
    img = enhance(img)
    mc = dom(img); tc = text_col(mc); bc = back_col(mc)
    d = ImageDraw.Draw(img, "RGBA")
    f = ImageFont.truetype(FONT_PATH, max(int(img.width*FONT_SIZE_RATIO),18))
    bb = d.textbbox((0,0), desc, font=f); tw,th = bb[2]-bb[0], bb[3]-bb[1]
    x = (img.width-tw)//2; y = img.height-th-PADDING*4
    d.rounded_rectangle([x-PADDING,y-PADDING,x+tw+PADDING,y+th+PADDING], radius=16, fill=bc)
    d.text((x,y), desc, font=f, fill=tc)
    out = p if INPLACE else p.parent/f"{p.stem}_enhanced{p.suffix}"
    fmt = p.suffix.lower().lstrip(".")
    img.save(out, **({"quality":95} if fmt in {"jpg","jpeg","webp"} else {}))
    print(f"[OK] {p.relative_to(SRC_ROOT)} -> {desc}")
'''
Path("_enhance_inner.py").write_text(enhance_src, encoding="utf-8")

# 4. dry-run 给用户核对
sh(f'{sys.executable} _enhance_inner.py "{font}" --dry-run')
input("\n👆 核对上面文案，没问题按回车继续（Ctrl+C 可中止）...")

# 5. 全量处理 + 覆盖
sh(f'{sys.executable} _enhance_inner.py "{font}" --inplace')

# 6. git 提交 + push + PR
Path(".gitignore").exists() or Path(".gitignore").write_text("")
gi = Path(".gitignore").read_text()
if "fonts/" not in gi: Path(".gitignore").write_text(gi + "\nfonts/\n")

branch = "enhance-images-with-captions"
sh(f"git checkout -b {branch}", check=False)
sh("git add source-assets/image-originals .gitignore")
sh('git commit -m "chore(images): 提升清晰度并添加可爱风中文活动描述，文字配色自动适配画面"', check=False)
sh(f"git push -u origin {branch}")

if subprocess.run("gh --version", shell=True, capture_output=True).returncode == 0:
    sh('gh pr create --title "Enhance images with cute Chinese captions" '
       '--body "2x 清晰度增强 + 中文活动描述，字体可爱风，文字色/底衬由主色自动衍生。"')
    print("\n🎉 PR 已自动创建")
else:
    print("\n✅ 已 push。去 GitHub 页面点 Compare & pull request 即可。")

Path("_enhance_inner.py").unlink(missing_ok=True)
print("完成。如需更可爱的字体，把乐米波波体放到 fonts/lemi.ttf 后重跑本脚本。")
