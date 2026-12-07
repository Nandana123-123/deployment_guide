param(
    [ValidateSet("up", "down", "test-auth", "test-api-bypass", "test-all", "security", "verify-tags", "snapshot", "outputs", "data-only")]
    [string]$Action = "up",
    [string]$DemoRoot,
    [string]$InfraDir
)

# Runs OpenTofu/UI deploy from infra/ — forwards to secure-sandbox-deploy/deploy.ps1
$rootDeploy = Join-Path $PSScriptRoot "..\deploy.ps1"
if (-not (Test-Path -LiteralPath $rootDeploy)) {
    throw "Deploy script not found at: $rootDeploy"
}

$params = @{ Action = $Action }
if ($PSBoundParameters.ContainsKey("DemoRoot")) { $params.DemoRoot = $DemoRoot }
if ($PSBoundParameters.ContainsKey("InfraDir")) { $params.InfraDir = $InfraDir }

& $rootDeploy @params