#!/bin/zsh
# Restore the Mac-only translator for X alert cards. Versions match xtranslate.mjs.
set -euo pipefail
umask 077
[[ "$(uname -sm)" = "Darwin arm64" ]] || { echo "需使用 Apple 芯片的 Mac"; exit 1; }
root="${0:A:h}/data/x-translator"
mkdir -p "$root"
cd "$root"
tmp=$(mktemp -d ./setup.XXXXXXXX)
trap 'rm -rf "$tmp"' EXIT
model=https://huggingface.co/tencent/HY-MT1.5-1.8B-GGUF/resolve/265b2e615a7dc9b06c435dc878829ad99a512ba2
if [[ ! -f HY-LICENSE.txt ]]; then
 curl -fsSL --retry 2 "$model/License.txt" -o "$tmp/HY-LICENSE.txt"
 mv "$tmp/HY-LICENSE.txt" .
fi
if [[ ! -f hy.gguf ]]; then
 curl -fsSL --retry 2 "$model/HY-MT1.5-1.8B-Q4_K_M.gguf" -o "$tmp/hy.gguf"
 echo "4383ac0c3c8e476de98ff979c2a3f069f8c4fb385e7860cf2d28da896cc477c7  $tmp/hy.gguf" | shasum -a256 -c
 mv "$tmp/hy.gguf" .
fi
if [[ ! -x llama-b13335/llama-completion ]]; then
 curl -fsSL --retry 2 https://github.com/ggml-org/llama.cpp/releases/download/b13335/llama-b13335-bin-macos-arm64.tar.gz -o "$tmp/llama.tar.gz"
 echo "b2b4a5f84587254a49bdfe3a42ccd4678a15c87484d864e44a6f43f44defe2e6  $tmp/llama.tar.gz" | shasum -a256 -c
 tar -xzf "$tmp/llama.tar.gz" -C "$tmp"
 mv "$tmp/llama-b13335" .
fi
