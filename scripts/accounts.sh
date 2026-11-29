#!/usr/bin/env bash
# Kelola login akun untuk runner Playwright (akun milik sendiri saja).
# Pakai: npm run accounts -- <perintah>   atau   bash scripts/accounts.sh <perintah>
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PROFILES="$ROOT/.runner-profiles"
DEFAULT_CFG="runner.config.json"

usage() {
  cat <<USAGE
Pemakaian: npm run accounts -- <perintah>

  login-all [config]  login semua akun di config yang belum punya profil (satu per satu)
  login <nick>        login (ulang) satu akun
  logout <nick>       hapus profil akun (cookie login ikut terhapus)
  status [config]     cek profil tiap akun (npm run runner -- doctor)
  start [config]      jalankan bot + dashboard di http://127.0.0.1:6262

config bawaan: $DEFAULT_CFG
USAGE
}

# Aturan sama dengan safeDir() di src/runner/cli.js.
profile_dir() { node -e 'console.log(process.argv[1]+"/"+process.argv[2].replace(/[^a-zA-Z0-9._-]/g,"_"))' "$PROFILES" "$1"; }

need_cfg() {
  if [[ ! -f "$1" ]]; then
    echo "Config $1 belum ada. Salin dulu: cp src/runner/runner.config.example.json $1" >&2
    exit 1
  fi
}

# Satu nick per baris, dibaca dengan Node (tanpa jq).
read_accounts() {
  node -e 'const c=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));for(const a of c.accounts||[])console.log(a)' "$1"
}

do_login() {
  echo
  echo "==> Login sebagai: $1"
  echo "    Di jendela Chromium yang muncul, login dengan akun Google milik \"$1\"."
  echo "    Setelah masuk ke game, keluar dengan Cmd+Q (bukan cuma tutup jendela)."
  npm run --silent runner -- login --account "$1"
}

cmd="${1:-}"
[[ $# -gt 0 ]] && shift
case "$cmd" in
  login-all)
    cfg="${1:-$DEFAULT_CFG}"
    need_cfg "$cfg"
    nicks=()
    while IFS= read -r n; do nicks+=("$n"); done < <(read_accounts "$cfg")
    [[ ${#nicks[@]} -gt 0 ]] || { echo "Tidak ada akun di \"accounts\" pada $cfg." >&2; exit 1; }
    for n in "${nicks[@]}"; do
      if [[ -d "$(profile_dir "$n")" ]]; then
        echo "Lewati $n: profil sudah ada (login ulang: npm run accounts -- login $n)"
      else
        do_login "$n"
      fi
    done
    echo
    echo "Selesai. Cek dengan: npm run accounts -- status"
    ;;
  login)
    [[ -n "${1:-}" ]] || { usage; exit 1; }
    do_login "$1"
    ;;
  logout)
    [[ -n "${1:-}" ]] || { usage; exit 1; }
    dir="$(profile_dir "$1")"
    [[ -d "$dir" ]] || { echo "Profil $1 tidak ada ($dir)."; exit 0; }
    echo "Ini menghapus $dir, termasuk cookie login akun $1."
    echo "Pastikan bot/Chromium untuk akun ini sudah berhenti."
    read -r -p "Lanjut? (y/N) " ans
    if [[ "$ans" == "y" || "$ans" == "Y" ]]; then
      rm -rf -- "$dir"
      echo "Profil $1 dihapus. Login lagi: npm run accounts -- login $1"
    else
      echo "Batal."
    fi
    ;;
  status)
    npm run --silent runner -- doctor --config "${1:-$DEFAULT_CFG}"
    ;;
  start)
    cfg="${1:-$DEFAULT_CFG}"
    need_cfg "$cfg"
    echo "Dashboard: http://127.0.0.1:6262 (buka di browser). Berhenti: Ctrl+C."
    npm run --silent runner -- run --config "$cfg" --dashboard
    ;;
  *)
    usage
    [[ -z "$cmd" || "$cmd" == "help" || "$cmd" == "-h" || "$cmd" == "--help" ]] || exit 1
    ;;
esac
