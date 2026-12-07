param(
    [Parameter(Mandatory = $true)]
    [string]$Username,
    [Parameter(Mandatory = $true)]
    [string]$Password,
    [string]$Profile = $env:AWS_PROFILE,
    [string]$UserPoolId = "",
    [string]$Region = "ap-south-2",
    [ValidateSet("viewer", "admin")]
    [string]$Group = "viewer"
)

$ErrorActionPreference = "Stop"

if (-not $Profile) {
    throw "Set AWS profile: `$env:AWS_PROFILE = 'sandbox-asm' and run aws sso login --profile sandbox-asm"
}

$profileArg = @("--profile", $Profile)

if (-not $UserPoolId) {
    $pools = aws cognito-idp list-user-pools --max-results 60 --region $Region @profileArg | ConvertFrom-Json
    $match = $pools.UserPools | Where-Object { $_.Name -like "cspm-*-users" } | Select-Object -First 1
    if (-not $match) {
        throw "No Cognito pool named cspm-*-users in $Region. Pass -UserPoolId from tofu output cognito_user_pool_id."
    }
    $UserPoolId = $match.Id
    Write-Host "Using user pool $($match.Name) ($UserPoolId)"
}

aws cognito-idp admin-create-user `
    --user-pool-id $UserPoolId `
    --username $Username `
    --user-attributes "Name=email,Value=$Username" "Name=email_verified,Value=true" `
    --message-action SUPPRESS `
    --region $Region `
    @profileArg 2>$null

if ($LASTEXITCODE -ne 0) {
    Write-Host "User may already exist; setting password..."
}

aws cognito-idp admin-set-user-password `
    --user-pool-id $UserPoolId `
    --username $Username `
    --password $Password `
    --permanent `
    --region $Region `
    @profileArg

aws cognito-idp admin-add-user-to-group `
    --user-pool-id $UserPoolId `
    --username $Username `
    --group-name $Group `
    --region $Region `
    @profileArg
if ($LASTEXITCODE -ne 0) {
    throw "Created user but failed to add $Username to Cognito group $Group."
}

Write-Host "OK: $Username can sign in (group=$Group). Sign out/in if the session already existed."