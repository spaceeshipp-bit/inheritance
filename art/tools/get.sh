hyper3d --output json result $2 > r_$1.json; python3 -I - $1 <<'P'
import json,sys,urllib.request
for f in json.load(open(f'r_{sys.argv[1]}.json'))['files']:
    if 'pbr' in f['name']: open(f'{sys.argv[1]}.glb','wb').write(urllib.request.urlopen(f['url']).read())
P
ls -la $1.glb
