param(
    [string]$DemoRoot = $(if (Test-Path "$PSScriptRoot\..\..\netraom-cspm-graph-demo") {
        (Resolve-Path "$PSScriptRoot\..\..\netraom-cspm-graph-demo").Path
    } else {
        throw "netraom-cspm-graph-demo not found next to deployment_guide"
    }),
    [string]$OutDir = "$PSScriptRoot\..\lambda\api\data"
)

$ErrorActionPreference = "Stop"
$snapDir = Join-Path $OutDir "snapshots"
New-Item -ItemType Directory -Force -Path $snapDir | Out-Null

$defs = @(
    @{ Id = "aws"; Args = @("--fixture-id", "aws", "--fixture", "aws_toxic_ssh_bucket.json") },
    @{ Id = "enterprise"; Args = @("--fixture-id", "enterprise", "--fixture-key", "enterprise") }
)

$manifest = @{ fixtures = @(); default_fixture = "aws" }

foreach ($def in $defs) {
    $out = Join-Path $snapDir "$($def.Id).json"
    $args = @("$PSScriptRoot\generate_snapshot.py", "--demo-root", $DemoRoot, "--out", $out) + $def.Args
    Write-Host "Building snapshot $($def.Id) -> $out"
    & python @args
    $meta = Get-Content $out -Raw | ConvertFrom-Json
    $manifest.fixtures += @{
        id          = $def.Id
        label       = if ($def.Id -eq "enterprise") { "Enterprise (~500 assets)" } else { "AWS toxic SSH lab" }
        asset_count = $meta.assets.Count
        finding_count = $meta.findings.Count
    }
}

$active = @{ fixture_id = "aws" }
$manifest | ConvertTo-Json -Depth 5 | Set-Content (Join-Path $OutDir "manifest.json") -Encoding utf8
$active | ConvertTo-Json | Set-Content (Join-Path $OutDir "active_fixture.json") -Encoding utf8
Write-Host "Wrote manifest.json and active_fixture.json"

Write-Host "Building learn_pack.json for cloud Learn labs..."
& python "$PSScriptRoot\build_learn_pack.py" --demo-root $DemoRoot
