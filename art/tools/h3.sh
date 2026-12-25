# h3.sh name -- generate args : generate, wait, download the PBR glb
n=$1; shift
hyper3d --output json generate "$@" --tier Gen-2.5-High --mesh-mode Raw --format glb > g_$n.json || { cat g_$n.json; exit 1; }
id=$(python3 -I -c "import json,sys;print(json.load(open(sys.argv[1]))['generation_id'])" g_$n.json); echo $n $id
hyper3d poll $id --timeout 500 | grep Status
bash get.sh $n $id
