"""Export only the selected edition from an approved Git checkout."""
import argparse
import hashlib
import json
import pathlib
import shutil
import subprocess

p=argparse.ArgumentParser()
p.add_argument('--edition',choices=['public','private'],required=True)
p.add_argument('--output',type=pathlib.Path,required=True)
p.add_argument('--commit',required=True,help='Exact approved commit')
a=p.parse_args()
root=pathlib.Path(__file__).resolve().parent.parent
def git(*args):
    return subprocess.check_output(['git','-C',str(root),*args],text=True).strip()
if git('rev-parse','HEAD') != git('rev-parse',a.commit):
    p.error('Checkout does not match approved commit')
if git('status','--porcelain','--','web'):
    p.error('Web source contains uncommitted changes')
target=a.output.resolve()
if target.exists() and any(target.iterdir()):
    p.error('Output directory must be empty')
subprocess.run(['python',str(root/'web'/'release_files.py'),'--check'],check=True)
src=root/'web'/a.edition
shutil.copytree(src,target,dirs_exist_ok=True)
manifest={str(f.relative_to(target)):hashlib.sha256(f.read_bytes()).hexdigest() for f in sorted(target.rglob('*')) if f.is_file()}
(target/'release-manifest.json').write_text(json.dumps({'commit':git('rev-parse','HEAD'),'edition':a.edition,'files':manifest},indent=2)+'\n')
