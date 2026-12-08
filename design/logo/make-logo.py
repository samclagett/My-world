# Builds the My World logo SVGs: python3 make-logo.py <outdir>. PNGs are rendered from them with render.cjs (Playwright).
import math,sys
# Abstract mark: an open orbit ring with flow arcs between glowing nodes (implied sphere of connections)
C=256; R=172; SW=0; BEND=0.95
def pt(a,r=R):
    a=math.radians(a); return (C+r*math.cos(a), C+r*math.sin(a))
def arc(a,b,bend):
    p,q=pt(a),pt(b); mx,my=(p[0]+q[0])/2,(p[1]+q[1])/2
    dx,dy=q[0]-p[0],q[1]-p[1]
    cx,cy=mx+(C-mx)*bend - dy*SW, my+(C-my)*bend + dx*SW
    return f"M{p[0]:.1f} {p[1]:.1f}Q{cx:.1f} {cy:.1f} {q[0]:.1f} {q[1]:.1f}"
def svg(bg=True, scale=1.0, size=512, bold=False, glow=True):
    k=1.55 if bold else 1.0
    nodes=[(135,'#5fe3ff'),(255,'#ffb547'),(15,'#7cf2c4')]
    s=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="{size}" height="{size}">',
    '<defs>',
    '<radialGradient id="bg" cx="50%" cy="42%" r="75%"><stop offset="0" stop-color="#0d2246"/><stop offset=".6" stop-color="#050c1f"/><stop offset="1" stop-color="#03060f"/></radialGradient>',
    '<linearGradient id="ring" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a7bff"/><stop offset="1" stop-color="#5fe3ff"/></linearGradient>',
    '<linearGradient id="f1" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5fe3ff"/><stop offset="1" stop-color="#ffb547"/></linearGradient>',
    '<linearGradient id="f2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb547"/><stop offset="1" stop-color="#7cf2c4"/></linearGradient>',
    '<linearGradient id="f3" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#7cf2c4"/><stop offset="1" stop-color="#5fe3ff"/></linearGradient>',
    '<filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>',
    '</defs>']
    if bg: s.append('<rect width="512" height="512" rx="112" fill="url(#bg)"/>')
    s.append(f'<g transform="translate(256 256) scale({scale}) translate(-256 -256)">')
    s.append('<g filter="url(#glow)">' if glow else '<g>')
    G=16
    na=[n[0] for n in nodes]
    for i,a in enumerate(na):
        b=na[(i+1)%3]+ (360 if na[(i+1)%3]<a else 0)
        p,q=pt(a+G),pt(b-G)
        s.append(f'<path d="M{p[0]:.1f} {p[1]:.1f}A{R} {R} 0 0 1 {q[0]:.1f} {q[1]:.1f}" fill="none" stroke="url(#ring)" stroke-width="{16*k:.0f}" stroke-linecap="round" opacity=".85"/>')
    for i,a in enumerate(na):
        b=na[(i+1)%3]
        s.append(f'<path d="{arc(a,b,BEND)}" fill="none" stroke="url(#f{i+1})" stroke-width="{18*k:.0f}" stroke-linecap="round"/>')
    for a,c in nodes:
        x,y=pt(a); s.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{30*k:.0f}" fill="{c}"/><circle cx="{x:.1f}" cy="{y:.1f}" r="{13*k:.0f}" fill="#ffffff"/>')
    s.append('</g></g></svg>')
    return ''.join(s)
out=sys.argv[1]
open(f'{out}/icon.svg','w').write(svg(True,1.0))
open(f'{out}/mark.svg','w').write(svg(False,1.0,bold=True,glow=False))
open(f'{out}/favicon.svg','w').write(svg(True,1.05,bold=True,glow=False))
open(f'{out}/maskable.svg','w').write(svg(True,0.78).replace('rx="112"','rx="0"'))
open(f'{out}/touch.svg','w').write(svg(True,1.0).replace('rx="112"','rx="0"'))
