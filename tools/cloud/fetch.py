"""Fetch the programs that Supabase itself runs on (its sign-in server and its database gateway) from Docker Hub, without Docker.

python3 tools/cloud/fetch.py <folder>
"""

import json, os, subprocess, sys, urllib.request


class NoToken(
    urllib.request.HTTPRedirectHandler
):  # the storage behind the registry must not be sent the registry's token
    def redirect_request(self, *a):
        r = super().redirect_request(*a)
        r.headers.pop('Authorization', None)
        r.unredirected_hdrs.pop('Authorization', None)
        return r


urllib.request.install_opener(urllib.request.build_opener(NoToken))
KINDS = ','.join(
    f'application/vnd.{k}'
    for k in (
        'oci.image.index.v1+json',
        'oci.image.manifest.v1+json',
        'docker.distribution.manifest.list.v2+json',
        'docker.distribution.manifest.v2+json',
    )
)


def fetch(repo, tag, out):
    tok = json.load(
        urllib.request.urlopen(f'https://auth.docker.io/token?service=registry.docker.io&scope=repository:{repo}:pull')
    )['token']

    def get(p):
        return urllib.request.urlopen(
            urllib.request.Request(
                f'https://registry-1.docker.io/v2/{repo}/{p}',
                headers={'Authorization': 'Bearer ' + tok, 'Accept': KINDS if p.startswith('m') else '*/*'},
            )
        )

    m = json.load(get('manifests/' + tag))
    m = (
        json.load(
            get('manifests/' + next(x for x in m['manifests'] if x['platform']['architecture'] == 'amd64')['digest'])
        )
        if 'manifests' in m
        else m
    )
    os.makedirs(out, exist_ok=True)
    for l in m['layers']:
        f = out + '/layer'
        open(f, 'wb').write(get('blobs/' + l['digest']).read())
        subprocess.run(['tar', '-xf', f, '-C', out, '--no-same-owner'], stderr=subprocess.DEVNULL)
        os.remove(f)
    print(repo, tag)


if __name__ == '__main__':
    fetch('supabase/gotrue', 'v2.200.0', sys.argv[1] + '/gotrue')
    fetch('postgrest/postgrest', 'v14.18', sys.argv[1] + '/postgrest')
