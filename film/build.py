#!/usr/bin/env python3
"""Bundle film/src/*.js into film/index.html (single self-contained page)."""
import glob, os
here = os.path.dirname(os.path.abspath(__file__))
src = ''.join(open(f).read() + '\n' for f in sorted(glob.glob(os.path.join(here, 'src', '*.js'))))
shell = open(os.path.join(here, 'shell.html')).read()
open(os.path.join(here, 'index.html'), 'w').write(shell.replace('/*BUNDLE*/', src))
print('index.html', len(src) // 1024, 'KB of script')
