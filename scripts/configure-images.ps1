# Local interactive setup only. Never pass the token as a command argument.
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $projectRoot '.env'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$accountId = (Read-Host 'Cloudflare Account ID (Workers AI > Use REST API)').Trim()
if ($accountId -notmatch '^[a-fA-F0-9]{32}$') { throw 'Expected a 32-character Account ID.' }
Write-Host 'Use a Workers Free account. Paid plans can charge beyond the free allowance.'
$secureToken = Read-Host 'Workers AI API token (hidden)' -AsSecureString
$tokenPointer = [IntPtr]::Zero
try {
    $tokenPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
    $apiToken = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($tokenPointer).Trim()
    if ($apiToken -notmatch '^[A-Za-z0-9_-]{20,256}$') { throw 'Invalid token format. Copy the Workers AI API token again.' }
    $text = if (Test-Path -LiteralPath $envPath) { [IO.File]::ReadAllText($envPath) } else { '' }
    $settings = [ordered]@{
        TALEAURA_IMAGE_PROVIDER = 'cloudflare'
        TALEAURA_CLOUDFLARE_ACCOUNT_ID = $accountId
        TALEAURA_CLOUDFLARE_API_TOKEN = $apiToken
    }
    foreach ($name in $settings.Keys) {
        $pattern = '(?m)^\s*(?:export\s+)?' + [regex]::Escape($name) + '\s*=.*$'
        $line = $name + '=' + $settings[$name]
        if ([regex]::IsMatch($text, $pattern)) { $text = [regex]::Replace($text, $pattern, $line) }
        else { $text = $text.TrimEnd("`r", "`n") + "`r`n" + $line + "`r`n" }
    }
    [IO.File]::WriteAllText($envPath, $text, $utf8)
    Write-Host 'Saved Cloudflare image configuration in ignored .env; existing companion settings preserved.'
    Write-Host 'Restart your own npm session: Ctrl+C, then npm run dev. Retry Create AI cover in the library.'
    Write-Host 'No inference request was made by setup.'
} finally {
    if ($tokenPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($tokenPointer) }
    $apiToken = $null
    $secureToken.Dispose()
}
