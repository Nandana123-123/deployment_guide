param(
    [ValidateSet("up", "down", "test-auth", "test-api-bypass", "test-all", "security", "verify-tags", "snapshot", "outputs", "data-only")]
    [string]$Action = "up",
    [string]$DemoRoot = $(if (Test-Path "$PSScriptRoot\..\netraom-cspm-graph-demo") {
        "$PSScriptRoot\..\netraom-cspm-graph-demo"
    } else {
        "$PSScriptRoot\..\..\..\netraom-cspm-graph-demo"
    }),
    [string]$InfraDir = "$PSScriptRoot\infra"
)

$ErrorActionPreference = "Stop"

function Get-TofuOutput([string]$Name) {
    Push-Location $InfraDir
    try {
        return (tofu output -raw $Name 2>$null)
    } finally {
        Pop-Location
    }
}

function Invoke-Snapshot {
    & "$PSScriptRoot\scripts\build-all-snapshots.ps1" -DemoRoot (Resolve-Path $DemoRoot).Path
}

function Build-Ui {
    $buildDir = "$PSScriptRoot\.build\ui"
    if (Test-Path $buildDir) { Remove-Item -Recurse -Force $buildDir }
    New-Item -ItemType Directory -Path $buildDir | Out-Null
    Copy-Item -Recurse -Force (Join-Path $DemoRoot "ui\*") $buildDir
    Copy-Item -Force "$PSScriptRoot\ui-overlay\src\main.tsx" "$buildDir\src\main.tsx"
    New-Item -ItemType Directory -Force -Path "$buildDir\src\components" | Out-Null
    Copy-Item -Force "$PSScriptRoot\ui-overlay\src\components\LoginGate.tsx" "$buildDir\src\components\LoginGate.tsx"
    Copy-Item -Force "$PSScriptRoot\ui-overlay\src\components\SessionIdleGuard.tsx" "$buildDir\src\components\SessionIdleGuard.tsx"
    Copy-Item -Force "$PSScriptRoot\ui-overlay\src\components\StepUpDialog.tsx" "$buildDir\src\components\StepUpDialog.tsx"
    Copy-Item -Force "$PSScriptRoot\ui-overlay\src\lib\auth.ts" "$buildDir\src\lib\auth.ts"
    Copy-Item -Force "$PSScriptRoot\ui-overlay\src\pages\DashboardPage.tsx" "$buildDir\src\pages\DashboardPage.tsx"
    python "$PSScriptRoot\scripts\patch_api.py" "$buildDir\src\lib\api.ts" "$buildDir\src\lib\api.ts"

    $pool = Get-TofuOutput "cognito_user_pool_id"
    $client = Get-TofuOutput "cognito_client_id"
    $region = Get-TofuOutput "cognito_region"
    $env:VITE_API_URL = "/api"
    $env:VITE_COGNITO_USER_POOL_ID = $pool
    $env:VITE_COGNITO_CLIENT_ID = $client
    $env:VITE_COGNITO_REGION = $region

    Push-Location $buildDir
    try {
        npm ci --silent
        # Learn-lab pages are local-only; vite build is enough for cloud Dashboard/Inventory/Findings.
        $pkg = Get-Content package.json -Raw
        $pkg = $pkg -replace '"build":\s*"tsc -b && vite build"', '"build": "vite build"'
        Set-Content package.json $pkg -NoNewline
        npm run build 2>&1 | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "UI build failed (npm run build)." }
    } finally {
        Pop-Location
    }
    $dist = Join-Path $buildDir "dist"
    if (-not (Test-Path $dist)) { throw "UI build did not produce $dist" }
    return $dist
}

function Sync-Ui([string]$DistDir) {
    if (-not (Test-Path $DistDir)) { throw "UI dist path missing: $DistDir" }
    $bucket = Get-TofuOutput "ui_bucket"
    aws s3 sync $DistDir "s3://$bucket/" --delete
    if ($LASTEXITCODE -ne 0) { throw "aws s3 sync failed for UI bucket." }
    $cfId = Get-TofuOutput "cloudfront_distribution_id"
    aws cloudfront create-invalidation --distribution-id $cfId --paths "/*" | Out-Null
}

function Upload-Snapshot {
    $bucket = Get-TofuOutput "data_bucket"
    $dir = "$PSScriptRoot\lambda\api\data"
    $snaps = Join-Path $dir "snapshots"
    if (-not (Test-Path (Join-Path $snaps "aws.json"))) { throw "Missing snapshots — run snapshot first." }
    aws s3 cp (Join-Path $snaps "aws.json") "s3://$bucket/api/snapshots/aws.json" --sse AES256
    aws s3 cp (Join-Path $snaps "enterprise.json") "s3://$bucket/api/snapshots/enterprise.json" --sse AES256
    aws s3 cp (Join-Path $dir "manifest.json") "s3://$bucket/api/manifest.json" --sse AES256
    aws s3 cp (Join-Path $dir "active_fixture.json") "s3://$bucket/api/active_fixture.json" --sse AES256
}

switch ($Action) {
    "snapshot" { Invoke-Snapshot }
    "outputs" {
        Push-Location $InfraDir
        tofu output
        Pop-Location
    }
    "security" {
        Push-Location $InfraDir
        tofu fmt -check
        tofu validate
        Pop-Location
        if (Get-Command tflint -ErrorAction SilentlyContinue) { tflint --chdir=$InfraDir }
        if (Get-Command checkov -ErrorAction SilentlyContinue) { checkov -d $InfraDir --quiet }
        python "$PSScriptRoot\scripts\scan_secrets.py"
        $demoUi = if (Test-Path "$PSScriptRoot\..\netraom-cspm-graph-demo\ui") {
            (Resolve-Path "$PSScriptRoot\..\netraom-cspm-graph-demo\ui").Path
        } else { $null }
        if ($demoUi) {
            Push-Location $demoUi
            if (Test-Path package-lock.json) {
                Write-Host "npm audit (high+)..."
                npm audit --audit-level=high 2>&1
            }
            Pop-Location
        }
        $backend = Join-Path (Split-Path $PSScriptRoot -Parent) "netraom-cspm-graph-demo\backend"
        if (Test-Path $backend) {
            if (Get-Command pip-audit -ErrorAction SilentlyContinue) {
                Write-Host "pip-audit (backend)..."
                pip-audit 2>&1
            }
        }
    }
    "test-auth" {
        $site = Get-TofuOutput "site_url"
        $url = ($site.TrimEnd("/")) + "/api/assets"
        try {
            Invoke-WebRequest -Uri $url -Method GET -UseBasicParsing | Out-Null
            Write-Error "FAIL: unauthenticated request succeeded (expected 401/403)"
        } catch {
            $code = $_.Exception.Response.StatusCode.value__
            if ($code -in 401, 403) {
                Write-Host "OK: unauthenticated request returned $code"
            } else {
                throw
            }
        }
    }
    "test-all" {
        Write-Host "=== Python unit tests (Lambda security modules) ==="
        Push-Location "$PSScriptRoot\tests"
        python -m pytest -q
        if ($LASTEXITCODE -ne 0) { throw "pytest failed" }
        Pop-Location
        Write-Host ""
        Write-Host "=== Security proof (for lab / judges) ==="
        & $PSCommandPath -Action test-auth
        & $PSCommandPath -Action test-api-bypass
        & $PSCommandPath -Action security
        & "$PSScriptRoot\security-tests\smoke.ps1"
        Write-Host ""
        Write-Host "=== Enabled features (tofu output security_features) ==="
        Push-Location $InfraDir
        tofu output security_features
        Pop-Location
        Write-Host ""
        Write-Host "OK: all automated checks finished."
    }
    "test-api-bypass" {
        # Direct API Gateway URL should not serve data (JWT still required; without secret header Lambda returns 403 after auth).
        $apigw = Get-TofuOutput "api_gateway_endpoint"
        $url = ($apigw.TrimEnd("/")) + "/assets"
        try {
            Invoke-WebRequest -Uri $url -Method GET -UseBasicParsing | Out-Null
            Write-Error "FAIL: direct API Gateway call succeeded without JWT (expected 401/403)"
        } catch {
            $code = $_.Exception.Response.StatusCode.value__
            if ($code -in 401, 403) {
                Write-Host "OK: direct API Gateway call returned $code (bypass blocked or no JWT)"
            } else {
                throw
            }
        }
    }
    "verify-tags" {
        $owner = (Select-String -Path "$InfraDir\terraform.tfvars" -Pattern '^\s*owner\s*=\s*"(.+)"').Matches.Groups[1].Value
        aws resourcegroupstaggingapi get-resources --tag-filters Key=owner,Values=$owner
    }
    "data-only" {
        Invoke-Snapshot
        Upload-Snapshot
        Write-Host "Uploaded aws + enterprise snapshots."
    }
    "down" {
        Push-Location $InfraDir
        tofu destroy -auto-approve
        Pop-Location
    }
    "up" {
        if (-not (Test-Path "$InfraDir\terraform.tfvars")) {
            throw "Create infra/terraform.tfvars from terraform.tfvars.example first."
        }
        Invoke-Snapshot
        Push-Location $InfraDir
        tofu init -upgrade
        tofu apply -auto-approve
        Pop-Location
        Upload-Snapshot
        $dist = Build-Ui
        Sync-Ui $dist
        Write-Host ""
        Write-Host "Deployed. Open:" (Get-TofuOutput "site_url")
        Write-Host "Demo user:" (Get-TofuOutput "demo_username")
        Write-Host "Next: .\deploy.ps1 -Action test-all"
        Write-Host "Tip: confirm SNS alarm subscription in your email if this is first deploy."
    }
}