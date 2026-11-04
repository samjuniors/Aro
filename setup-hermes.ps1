# ============================================================================
# Hermes Agent Setup Script (delegates to setup-aro.ps1)
# ============================================================================
param([switch]$RuntimeOnly, [string]$TestExtras = '')
$ErrorActionPreference = 'Stop'

$repo = $PSScriptRoot
$setupAro = Join-Path $repo 'setup-aro.ps1'
if (Test-Path $setupAro) {
    if ($TestExtras) {
        & $setupAro -RuntimeOnly:$RuntimeOnly -TestExtras $TestExtras
    } else {
        & $setupAro -RuntimeOnly:$RuntimeOnly
    }
    exit $LASTEXITCODE
} else {
    throw "setup-aro.ps1 not found in $repo"
}
