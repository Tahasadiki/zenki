"""Batch anime keyframe generator (Animagine XL 4.0, CPU bf16).
usage: python gen.py jobs.json   — each job: {name, prompt, neg?, w, h, steps?, cfg?, seed, init?, strength?}
Skips jobs whose output exists. Writes out/<name>.png"""
import json, os, sys, time, torch
from diffusers import StableDiffusionXLPipeline, StableDiffusionXLImg2ImgPipeline, EulerAncestralDiscreteScheduler
from PIL import Image
torch.set_num_threads(4)
M = os.path.join(os.path.dirname(__file__), 'models/animagine4')
QUAL = ""
PRE = "masterpiece, best quality, absurdres, anime screencap, "
NEG = ("lowres, bad anatomy, bad hands, extra fingers, missing fingers, fused fingers, extra arms, extra legs, text, error, cropped, "
       "worst quality, low quality, low score, bad score, average score, signature, watermark, username, blurry, jpeg artifacts, sketch, chibi, 3d, cgi")
pipe = StableDiffusionXLPipeline.from_pretrained(M, torch_dtype=torch.bfloat16, use_safetensors=True)
pipe.scheduler = EulerAncestralDiscreteScheduler.from_config(pipe.scheduler.config)
i2i = StableDiffusionXLImg2ImgPipeline(**pipe.components)
jobs = json.load(open(sys.argv[1]))
os.makedirs('out', exist_ok=True)
for j in jobs:
    path = f"out/{j['name']}.png"
    if os.path.exists(path): continue
    t = time.time()
    g = torch.Generator().manual_seed(j.get('seed', 1))
    kw = dict(prompt=PRE + j['prompt'], negative_prompt=j.get('neg', '') + NEG, num_inference_steps=j.get('steps', 24),
              guidance_scale=j.get('cfg', 5.5), generator=g)
    with torch.inference_mode():
        if j.get('init'):
            img = i2i(image=Image.open(j['init']).convert('RGB').resize((j['w'], j['h'])), strength=j.get('strength', 0.5), **kw).images[0]
        else:
            img = pipe(width=j['w'], height=j['h'], **kw).images[0]
    img.save(path)
    print(f"{j['name']} {time.time()-t:.0f}s", flush=True)
