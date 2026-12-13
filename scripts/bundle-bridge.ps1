$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
& node scripts/bundle-bridge.mjs
if ($LASTEXITCODE -ne 0) { throw 'Windows bridge bundling failed.' }
