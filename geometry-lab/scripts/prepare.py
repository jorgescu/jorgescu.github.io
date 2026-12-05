"""Private local cache only. Never package the contents of web/local."""
from pathlib import Path
import hashlib
import urllib.request

drum="jorgescu/drum-interlock-lab/decae3249d2edd6b475e0a29500820ad909d7a15/"
pins={
"wrong-nebula/forma/5cecae80d791c63d0e9524996b51a3183d6f472c/wasm/forma.wasm":"f95ace5dd0a468431485ab8a61cd46e5ac35e84cc1537cc8cae42f288921596d",
drum+"console/model.wasm":"c00363f140bd00f7b9733cf2c898b20b832b3bef60ff911a8bcc2ba02ef8f3d8",
drum+"simulator/catalog.json":"8621fbe1913754c0eb0ca61eeebe67fbd781ceb34f19a46c8244e4d0ba95c508",
}
root=Path("web/local")
root.mkdir(exist_ok=True)
for url,pin in pins.items():
    dest=root/Path(url).name
    data=dest.read_bytes() if dest.exists() else urllib.request.urlopen("https://raw.githubusercontent.com/"+url,timeout=60).read()
    if hashlib.sha256(data).hexdigest()!=pin:
        raise ValueError(url)
    dest.write_bytes(data)
