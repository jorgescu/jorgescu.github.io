# -*- coding: utf-8 -*-
"""
paper_compare.py — 论文原文页 vs 复现曲线 的左右拼接对照图（cst-result-report skill 模板）
蓝本：AWPL 复现项目 summary_20260815/gen_compare_figs.py（实战验证）。

用法（单次拼接一组）：
  python paper_compare.py --paper <论文页png> --sim <复现曲线png> \
      --title-left "论文原文 图x-x（S11）" --title-right "本文复现 CST（…）" \
      --out <输出png> [--crop-y 0.5] [--target-h 1000]

流程建议：先用 vision 确认论文页中 S11 子图位置（上/下半页），--crop-y 只裁含图的一半；
裁剪结果先 vision 验证 S11 图完整，再执行拼接。
"""
import argparse
import os

from PIL import Image, ImageDraw, ImageFont

FONT = "C:/Windows/Fonts/msyh.ttc"  # 微软雅黑（Windows 必有）


def hconcat(paper_img, sim_img, title_left, title_right, out_path, target_h=1000):
    def scale_h(im, h):
        w = int(im.width * h / im.height)
        return im.resize((w, h), Image.LANCZOS)

    bar_h, gap = 56, 16
    a, b = scale_h(paper_img, target_h), scale_h(sim_img, target_h)
    W = a.width + gap + b.width
    canvas = Image.new("RGB", (W, target_h + bar_h + 8), "white")
    canvas.paste(a, (0, bar_h))
    canvas.paste(b, (a.width + gap, bar_h))
    d = ImageDraw.Draw(canvas)
    d.rectangle([0, 0, W, bar_h], fill="#f0f0f0")
    d.line([a.width + gap // 2, bar_h, a.width + gap // 2, target_h + bar_h], fill="#888", width=2)
    try:
        f = ImageFont.truetype(FONT, 26)
    except Exception:
        f = ImageFont.load_default()
    d.text((16, 12), title_left, fill="#222", font=f)
    d.text((a.width + gap + 16, 12), title_right, fill="#222", font=f)
    canvas.save(out_path)
    print("saved:", out_path, canvas.size)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--paper', required=True, help='论文页截图 png')
    ap.add_argument('--sim', required=True, help='复现曲线图 png')
    ap.add_argument('--title-left', required=True)
    ap.add_argument('--title-right', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--crop-y', type=float, default=None,
                    help='纵向裁剪起点比例（如 0.5 = 取下半页）；缺省不裁剪')
    ap.add_argument('--target-h', type=int, default=1000)
    args = ap.parse_args()

    paper = Image.open(args.paper)
    if args.crop_y is not None:
        w, h = paper.size
        paper = paper.crop((0, int(h * args.crop_y), w, h))
    sim = Image.open(args.sim)
    hconcat(paper, sim, args.title_left, args.title_right, args.out, args.target_h)


if __name__ == '__main__':
    main()
