"""Writes the linker's list of everything packed, and the table of figures. python3 assets.py <builddir>"""
import sys, json, re, os
b = sys.argv[1]; src = open(os.path.dirname(__file__) + '/../src/game.h').read(); names = re.findall(r'A8\((\w+)\)', src); names = [n for n in names if n != 'n']
zones = ['lanthorn', 'moor', 'barrowhole', 'churchyard', 'ossuary1', 'ossuary2']; tunes = ['title', 'town', 'moor', 'crypt', 'boss']; heroes = ['amazon', 'sorcerer', 'barbarian', 'paladin', 'druid', 'assassin']; mobs = ['gravewoken', 'marrowman', 'marrowarcher', 'wickling', 'chandler', 'gravehound', 'mourner', 'crow', 'sineater', 'marrow', 'wolf', 'watch']; npc = ['ysolde', 'dunstan', 'agnes', 'thimblerig', 'maud', 'pell']
L = [(n, n[::-1].replace('_', '.', 1)[::-1]) for n in names] + [(f'map_{z}_{e}', f'map_{z}.{e}') for z in zones for e in ['til', 'cel', 'ovt', 'ovi', 'ovd', 'pal']] + [(f'chart_{z}_{e}', f'chart_{z}.{e}') for z in zones for e in ['sml', 'big', 'cel', 'pal']] + [(f'tune_{t}', f'm_{t}.bin') for t in tunes]; F = heroes + mobs + npc; L += [(f'{f}_{e}', f'{f}.{e}') for f in F for e in ['spr', 'pal']]
o = '    .section .assets,"a",%progbits\n'
for sym, f in L: assert os.path.exists(f'{b}/{f}'), f; o += f'    .align 2\n    .global {sym}\n{sym}:\n    .incbin "{b}/{f}"\n'
o += '    .align 2\n    .word 0, 0, 0, 0\n'; open(b + '/assets.s', 'w').write(o)
J = json.load(open(b + '/sprites.json')); A = ['idle', 'walk', 'atk', 'cast', 'atk2', 'hurt', 'die']
c = '#include "game.h"\n' + ''.join(f'A8({f}_spr); A8({f}_pal);\n' for f in F) + ''.join(f'A8(tune_{t});\n' for t in tunes) + 'const u8 *const music_data[] = {' + ', '.join(f'tune_{t}' for t in tunes) + '};\nconst Fig figs[] = {\n'
for f in F: q = J[f]; c += f'  {{{f}_spr, {f}_pal, {q["per"]}, {q["dirs"]}, {{' + ', '.join('{%d,%d}' % tuple(q['anims'].get(a, (0, 0))) for a in A) + '}},\n'
Q = json.load(open(b + '/charts.json')); c += '};\n' + ''.join(f'A8(chart_{z}_{e}); ' for z in zones for e in ['sml', 'big', 'cel', 'pal']) + '\nconst ChartD charts[] = {\n' + ''.join(f'  {{(const u16 *)chart_{z}_sml, chart_{z}_big, (const u16 *)chart_{z}_cel, (const u16 *)chart_{z}_pal, ' + ', '.join(map(str, Q[z])) + '},\n' for z in zones)
open(b + '/figs.c', 'w').write(c + '};\n'); print(len(L), 'files,', sum(os.path.getsize(f'{b}/{f}') for _, f in L) >> 10, 'KB')
