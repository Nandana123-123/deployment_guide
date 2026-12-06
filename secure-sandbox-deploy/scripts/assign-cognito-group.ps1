param(
    [Parameter(Mandatory = $true)][string]$Username,
    [ValidateSet("admin", "viewer")][string]$Group = "viewer",
    [string]$UserPoolId = "",
    [string]$Region = "ap-south-2",
    [string]$Profile = $env:AWS_PROFILE
)

$ErrorActionPreference = "Stop"
if (-not $Profile) { throw "Set `$env:AWS_PROFILE and aws sso login first." }
$p = @("--profile", $Profile)
if (-not $UserPoolId) {
    $pools = aws cognito-idp list-user-pools --max-results 60 --region $Region @p | ConvertFrom-Json
    $match = $pools.UserPools | Where-Object { $_.Name -like "cspm-*-users" } | Select-Object -First 1
    $UserPoolId = $match.Id
}
aws cognito-idp create-group --user-pool-id $UserPoolId --group-name admin --description "Can switch fixtures" --region $Region @p 2>$null
aws cognito-idp create-group --user-pool-id $UserPoolId --group-name viewer --description "Read-only" --region $Region @p 2>$null
aws cognito-idp admin-add-user-to-group --user-pool-id $UserPoolId --username $Username --group-name $Group --region $Region @p
Write-Host "OK: $Username is in group $Group (sign out and in again so the JWT picks up groups)."
