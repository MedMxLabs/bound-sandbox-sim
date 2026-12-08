import zipfile, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(root, 'bound-3d-sim.zip')
skip_dirs = {'node_modules', 'screenshots', 'video'}
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for d, dirs, files in os.walk(root):
        dirs[:] = [x for x in dirs if x not in skip_dirs]
        for f in files:
            if f.endswith('.zip'): continue
            p = os.path.join(d, f); z.write(p, os.path.join('bound-3d-sim', os.path.relpath(p, root)))
print(out, os.path.getsize(out))
