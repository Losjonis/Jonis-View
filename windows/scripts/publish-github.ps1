# Syncs the current source into open-source/Jonis-View and pushes it to GitHub (Losjonis/Jonis-View).
# Usage: .\scripts\publish-github.ps1 "Commit message in English"
param([Parameter(Mandatory = $true)][string]$Message)
$ErrorActionPreference = 'Continue'   # git writes harmless warnings to stderr; exit codes are checked instead
$env:GIT_TERMINAL_PROMPT = '0'
$root = Split-Path -Parent $PSScriptRoot
$repo = Join-Path $root 'open-source\Jonis-View'
Set-Location $repo
git pull --ff-only -q origin main
if ($LASTEXITCODE) { throw 'pull failed' }
Set-Location $root
node prepare-open-source.cjs | Out-Null   # needs Windows tar.exe for the macOS zip
if ($LASTEXITCODE) { throw 'sync failed' }
Set-Location $repo
git checkout -- linux/README.md macos/README.md windows/README.md   # keep the English READMEs edited on GitHub
git add -A 2>$null
git diff --cached --quiet
if (-not $LASTEXITCODE) { 'Nothing to publish'; exit 0 }
git commit -q -m $Message -m 'Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>'
if ($LASTEXITCODE) { throw 'commit failed' }
git push -q origin main
if ($LASTEXITCODE) { throw 'push failed' }
git log --oneline -1
