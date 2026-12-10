#!/usr/bin/env python3
"""Deploy the valuation game (static files) to Vercel via the vercel connector CLI.

Reads the built game files from ~/workspace/game-anything-demo/game/ and
calls `/opt/hatch/bin/vercel call-tool --name create_deployment` with the
files inlined. No git repo needed (the GitHub repo does not exist yet).

Minificação no deploy (desde 10/12/2026): o payload vai inteiro num único
argumento de linha de comando, e o limite por argumento é 128 KiB
(MAX_ARG_STRLEN) — com o app.js em ~94 KB o deploy passou a falhar com
"Argument list too long". Por isso app.js e styles.css são minificados com
esbuild (--minify-whitespace: só tira comentário/espaço, sem mudar nomes
nem sintaxe) ANTES de montar o payload. Os arquivos locais NÃO são
alterados; a minificação acontece só na cópia enviada. O app.js minificado
é validado com `node --check` antes de qualquer chamada — se falhar, o
deploy aborta sem publicar nada.

Economia extra (10/12/2026, tela de fim): (a) o JSON do payload é montado
com ensure_ascii=False — acentos vão em UTF-8 (2 bytes) em vez de escape
unicode de 6 bytes, ~1 KB a menos; (b) o index.html é enxugado no deploy (tira
comentários HTML, linhas em branco e indentação) — sem <script>/<style>/
<pre> inline no arquivo, então o enxugamento não muda a renderização
(quebras de linha entre tags são preservadas como espaço). Com isso o
payload da tela de fim (~131 KB antes) volta para ~128 KB.
"""
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

GAME_DIR = Path.home() / "workspace" / "game-anything-demo" / "game"
ESBUILD = Path("/home/hatch/workspace/previsor-deploy/main/node_modules/esbuild/bin/esbuild")

FILES = [
    "index.html",
    "app.js",
    "styles.css",
    "ga.json",
    "assets/icon.svg",
]
MINIFY = {"app.js", "styles.css"}  # só whitespace/comentários, via esbuild
MINIFY_HTML = {"index.html"}  # tira comentários/linhas em branco/indentação

def minificar_html(texto):
    """Enxuga o index.html: tira comentários, linhas em branco e indentação.

    Seguro aqui porque o arquivo não tem <script>/<style>/<pre> inline —
    as quebras de linha entre as tags são mantidas, então o espaço entre
    elementos inline não muda.
    """
    texto = re.sub(r"<!--.*?-->", "", texto, flags=re.S)
    return "\n".join(linha.strip() for linha in texto.split("\n") if linha.strip())

def minificar(rel, src):
    """Minifica app.js / styles.css com esbuild; devolve o texto minificado."""
    if not ESBUILD.exists():
        print(f"ERRO: esbuild não encontrado em {ESBUILD}", file=sys.stderr)
        sys.exit(1)
    with tempfile.TemporaryDirectory() as td:
        out = Path(td) / rel
        r = subprocess.run([str(ESBUILD), str(src), "--minify-whitespace", f"--outfile={out}"],
                           capture_output=True, text=True, timeout=120)
        if r.returncode != 0:
            print(f"ERRO: esbuild falhou em {rel}:\n{r.stderr}", file=sys.stderr)
            sys.exit(1)
        texto = out.read_text(encoding="utf-8")
    if rel == "app.js":
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False) as tf:
            tf.write(texto)
            tmp = tf.name
        chk = subprocess.run(["node", "--check", tmp], capture_output=True, text=True, timeout=60)
        Path(tmp).unlink(missing_ok=True)
        if chk.returncode != 0:
            print(f"ERRO: app.js minificado inválido:\n{chk.stderr}", file=sys.stderr)
            sys.exit(1)
    return texto

def main():
    files = []
    for rel in FILES:
        p = GAME_DIR / rel
        if not p.exists():
            print(f"MISSING: {p}", file=sys.stderr)
            sys.exit(1)
        data = (
            minificar(rel, p) if rel in MINIFY
            else minificar_html(p.read_text(encoding="utf-8")) if rel in MINIFY_HTML
            else p.read_text(encoding="utf-8")
        )
        files.append({
            "file": rel,
            "data": data,
            "encoding": "utf-8",
        })

    payload = {
        "requestBody": {
            "name": "valuation-game",
            "target": "production",
            "projectSettings": {"framework": None},
            "files": files,
        }
    }

    blob = json.dumps(payload, ensure_ascii=False)  # UTF-8: acento = 2 bytes, não escape unicode (6)
    if len(blob.encode("utf-8")) > 120_000:
        print(f"AVISO: payload com {len(blob.encode('utf-8'))} bytes — perto do limite de 128 KiB por argumento", file=sys.stderr)

    cmd = [
        "/opt/hatch/bin/vercel",
        "call-tool",
        "--name", "create_deployment",
        "--arguments-json", blob,
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
    print("STDOUT:", result.stdout)
    print("STDERR:", result.stderr, file=sys.stderr)
    print("EXIT:", result.returncode)
    sys.exit(result.returncode)

if __name__ == "__main__":
    main()
