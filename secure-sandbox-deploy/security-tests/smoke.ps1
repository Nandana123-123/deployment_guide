param(
    [string]$SiteUrl = $(if ($env:CSPM_SITE_URL) { $env:CSPM_SITE_URL } else { "" }),
    [string]$Region = "ap-south-2",
    [string]$UserPoolId = $env:CSPM_USER_POOL_ID,
    [string]$ClientId = $env:CSPM_CLIENT_ID,
    [string]$AdminUser = $env:CSPM_ADMIN_USER,
    [string]$AdminPass = $env:CSPM_ADMIN_PASS,
    [string]$ViewerUser = $env:CSPM_VIEWER_USER,
    [string]$ViewerPass = $env:CSPM_VIEWER_PASS,
    [string]$Profile = $env:AWS_PROFILE
)

$ErrorActionPreference = "Stop"
$SiteUrl = $SiteUrl.TrimEnd("/")
$fail = 0

function Get-TofuRaw([string]$Name) {
    $infra = Join-Path $PSScriptRoot "..\infra"
    $state = Join-Path $infra "terraform.tfstate"
    if (-not (Test-Path $state)) { return $null }
    Push-Location $infra
    try {
        $out = & tofu output -raw $Name 2>$null
        if ($LASTEXITCODE -ne 0) { return $null }
        if ($null -eq $out) { return $null }
        if ($out -is [array]) { $out = ($out | ForEach-Object { "$_" }) -join "" }
        $s = [string]$out.Trim()
        if ($s -match '(?i)no outputs found') { return $null }
        return $s
    } finally { Pop-Location }
}

function Assert-Status([string]$Name, [int]$Expected, [int]$Actual) {
    if ($Actual -eq $Expected) {
        Write-Host "PASS  $Name (HTTP $Actual)"
    } else {
        Write-Host "FAIL  $Name (expected $Expected, got $Actual)"
        $script:fail++
    }
}

function Invoke-Status([string]$Url, [hashtable]$Headers) {
    try {
        $r = Invoke-WebRequest -Uri $Url -Method GET -Headers $Headers -UseBasicParsing
        return [int]$r.StatusCode
    } catch {
        if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode.value__ }
        throw
    }
}

function Get-IdToken([string]$Username, [string]$Password, [string]$Client) {
    $body = @{
        AuthFlow       = "USER_PASSWORD_AUTH"
        ClientId       = $Client
        AuthParameters = @{ USERNAME = $Username; PASSWORD = $Password }
    } | ConvertTo-Json -Compress
    $res = Invoke-RestMethod -Method POST -Uri "https://cognito-idp.$Region.amazonaws.com/" `
        -Headers @{ "Content-Type" = "application/x-amz-json-1.1"; "X-Amz-Target" = "AWSCognitoIdentityProviderService.InitiateAuth" } `
        -Body $body
    return $res.AuthenticationResult.IdToken
}

if (-not $ClientId) { $ClientId = Get-TofuRaw "cognito_client_id" }
if (-not $UserPoolId) { $UserPoolId = Get-TofuRaw "cognito_user_pool_id" }
$fromTofu = Get-TofuRaw "site_url"
if ($fromTofu) { $SiteUrl = $fromTofu.TrimEnd("/") }
elseif (-not $env:CSPM_SITE_URL -and (Get-Command aws -ErrorAction SilentlyContinue)) {
    try {
        $items = (aws cloudfront list-distributions --output json 2>$null | ConvertFrom-Json).DistributionList.Items
        $cf = $items | Where-Object { $_.Comment -match 'cspm-nand01' } | Select-Object -First 1
        if ($cf) { $SiteUrl = "https://$($cf.DomainName)".TrimEnd("/") }
    } catch { }
}

if (-not $SiteUrl) {
    throw "No site URL. Set `$env:CSPM_SITE_URL or copy terraform.tfstate / login to AWS so CloudFront can be discovered."
}

Write-Host "=== CSPM cloud security proof ==="
Write-Host "Site: $SiteUrl"

Assert-Status "unauth GET /api/assets" 401 (Invoke-Status "$SiteUrl/api/assets" @{})
Assert-Status "unauth GET /api/health" 401 (Invoke-Status "$SiteUrl/api/health" @{})
Assert-Status "unauth GET /api/admin/active-fixture" 401 (Invoke-Status "$SiteUrl/api/admin/active-fixture" @{})

$apigw = Get-TofuRaw "api_gateway_endpoint"
if ($apigw) {
    Assert-Status "direct API GW /assets (no JWT)" 401 (Invoke-Status "$($apigw.TrimEnd('/'))/assets" @{})
} else {
    Write-Host "SKIP  api-bypass (no tofu state / api_gateway_endpoint)"
}

if ($AdminUser -and $AdminPass -and $ClientId) {
    $adminTok = Get-IdToken $AdminUser $AdminPass $ClientId
    $ah = @{ Authorization = "Bearer $adminTok" }
    Assert-Status "admin GET /api/me" 200 (Invoke-Status "$SiteUrl/api/me" $ah)
    Assert-Status "admin GET /api/assets" 200 (Invoke-Status "$SiteUrl/api/assets" $ah)
    Assert-Status "admin GET /api/learn/inventory/fixtures" 200 (Invoke-Status "$SiteUrl/api/learn/inventory/fixtures" $ah)
    $learnInv = "$SiteUrl/api/learn/inventory?fixture=aws&preview_limit=25"
    Assert-Status "admin GET /api/learn/inventory" 200 (Invoke-Status $learnInv $ah)
    $nodeId = [uri]::EscapeDataString("arn:aws:ec2:ap-south-1:123456789012:instance/upload-bastion-000")
    $graphUrl = "$SiteUrl/api/graph/nodes/$nodeId/neighborhood?depth=2"
    $gCode = Invoke-Status $graphUrl $ah
    if ($gCode -eq 200) {
        Write-Host "PASS  admin GET graph neighborhood (HTTP $gCode)"
    } else {
        Write-Host "NOTE  graph neighborhood HTTP $gCode (use enterprise fixture for this node; should still be JSON not HTML)"
        if ($gCode -ge 500) { $script:fail++ }
    }
    Assert-Status "admin GET /api/security/overview" 200 (Invoke-Status "$SiteUrl/api/security/overview" $ah)
    try {
        $body = '{"fixture_id":"aws"}'
        Invoke-RestMethod -Method POST -Uri "$SiteUrl/api/admin/active-fixture" -Headers $ah -ContentType "application/json" -Body $body | Out-Null
        Write-Host "PASS  admin POST /api/admin/active-fixture"
    } catch {
        Write-Host "FAIL  admin POST /api/admin/active-fixture"
        $fail++
    }
} else {
    Write-Host "SKIP  admin JWT tests (set CSPM_ADMIN_USER and CSPM_ADMIN_PASS)"
}

if ($ViewerUser -and $ViewerPass -and $ClientId) {
    $vTok = Get-IdToken $ViewerUser $ViewerPass $ClientId
    $vh = @{ Authorization = "Bearer $vTok" }
    Assert-Status "viewer GET /api/assets" 200 (Invoke-Status "$SiteUrl/api/assets" $vh)
    try {
        Invoke-WebRequest -Method POST -Uri "$SiteUrl/api/admin/active-fixture" -Headers $vh -ContentType "application/json" -Body '{"fixture_id":"enterprise"}' -UseBasicParsing | Out-Null
        Write-Host "FAIL  viewer POST active-fixture succeeded (expected 403)"
        $fail++
    } catch {
        $code = [int]$_.Exception.Response.StatusCode.value__
        Assert-Status "viewer POST /api/admin/active-fixture" 403 $code
    }
} else {
    Write-Host "SKIP  viewer JWT tests (set CSPM_VIEWER_USER and CSPM_VIEWER_PASS)"
}

if ($fail -gt 0) {
    Write-Host "FAILED $fail check(s)"
    exit 1
}
Write-Host "OK: security proof pack passed."
