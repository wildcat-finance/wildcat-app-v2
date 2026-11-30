#!/usr/bin/env bash
# Grant the Sepolia registry administrator keeper access using its own wallet.
set -euo pipefail

usage() {
  echo "Usage: $0 [--check | --grant <cast wallet options>]"
  echo "Example: $0 --grant --ledger"
}

mode=${1:---check}
case "$mode" in
  --check) if (( $# > 1 )); then usage >&2; exit 2; fi ;;
  --grant) shift; if (( $# == 0 )); then usage >&2; exit 2; fi ;;
  --help|-h) usage; exit ;;
  *) usage >&2; exit 2 ;;
esac

cd "$(dirname "$0")/.."
rpc_url=${SEPOLIA_RPC_URL:-https://ethereum-sepolia-rpc.publicnode.com}
if [[ $(cast chain-id --rpc-url "$rpc_url") != 11155111 ]]; then
  echo "Expected Sepolia (11155111)." >&2
  exit 1
fi
registry=$(node -e 'const {getDeploymentAddress, SupportedChainId} = require("@wildcatfi/wildcat-sdk"); console.log(getDeploymentAddress(SupportedChainId.Sepolia, "KYCRegistry"))')
admin=$(cast call --rpc-url "$rpc_url" "$registry" 'administrator()(address)')
keeper_status() {
  cast call --rpc-url "$rpc_url" "$registry" 'isKeeper(address)(bool)' "$admin"
}
enabled=$(keeper_status)
printf 'Sepolia registry %s\nAdministrator %s\nKeeper enabled %s\n' "$registry" "$admin" "$enabled"
if [[ "$mode" == --check || "$enabled" == true ]]; then exit 0; fi

cast send --rpc-url "$rpc_url" --chain 11155111 --from "$admin" "$registry" \
  'setKeeper(address,bool)' "$admin" true "$@"
if [[ $(keeper_status) != true ]]; then
  echo "The registry has not confirmed keeper access." >&2
  exit 1
fi
printf 'Keeper access confirmed for %s.\n' "$admin"
