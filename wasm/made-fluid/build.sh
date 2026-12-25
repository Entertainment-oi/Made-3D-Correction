#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.cargo/bin:$PATH"
cd "$(dirname "$0")"

echo "[MadeFluid] Ejecutando tests unitarios en Rust..."
cargo test

echo "[MadeFluid] Verificando target wasm32-unknown-unknown..."
rustup target add wasm32-unknown-unknown >/dev/null 2>&1 || true

echo "[MadeFluid] Compilando release WebAssembly..."
cargo build --target wasm32-unknown-unknown --release

mkdir -p dist ../../src/libs/made-fluid
WASM_SRC="target/wasm32-unknown-unknown/release/made_fluid.wasm"
cp "$WASM_SRC" dist/made_fluid.wasm
cp "$WASM_SRC" ../../src/libs/made-fluid/made_fluid.wasm

if command -v wasm-opt >/dev/null 2>&1; then
  echo "[MadeFluid] Optimizando con wasm-opt -O3..."
  wasm-opt -O3 ../../src/libs/made-fluid/made_fluid.wasm -o ../../src/libs/made-fluid/made_fluid.wasm
fi

SIZE=$(wc -c < ../../src/libs/made-fluid/made_fluid.wasm | tr -d ' ')
echo "[MadeFluid] Listo: ../../src/libs/made-fluid/made_fluid.wasm (${SIZE} bytes)"
