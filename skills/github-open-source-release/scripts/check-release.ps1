param(
    [Parameter(Mandatory = $true)][string]$ArtifactPath,
    [string]$GitRoot,
    [switch]$Fast,
    [switch]$CheckDependencies,
    [switch]$CheckGitleaks,
    [switch]$CheckTestDiff,
    [string]$TestDiffBase,
    [string]$PrivateTermsPath,
    [string]$HistoryAllowlistPath,
    [ValidatePattern('^[0-9a-fA-F]{64}$')][string[]]$AllowedBinarySha256 = @()
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$MaxArchiveDepth = 3
$MaxArchiveEntries = 10000
$MaxArchiveUncompressedBytes = 524288000 # 500 MiB
$MaxScannableTextBytes = 10485760 # 10 MiB
$MaxBufferedEntryBytes = 104857600 # 100 MiB: largest archive entry held in memory (nested archive or text)
$StrictUtf8 = [Text.UTF8Encoding]::new($false, $true)
$StrictUtf16LE = [Text.UnicodeEncoding]::new($false, $false, $true)
$StrictUtf16BE = [Text.UnicodeEncoding]::new($true, $false, $true)

# Dynamic pattern construction so self-scans of check-release.ps1 never trigger false positives.
$PrivateWinCursorRegex = '(?i)\b[A-Z]:' + '[\\/]+' + 'CUR' + 'SOR[\\/]+'
$PrivateWinUsersRegex = '(?i)\b[A-Z]:' + '[\\/]+' + 'Users' + '[\\/]+(?!(?:Public|Default|All\s*Users)(?:[\\/]|$))[^\s\\/:*?"<>|`''"]+'
$PrivateUnixUsersRegex = '(?:^|[\s"''`(=:])/(?:Users|home)/(?!(?:runner|ubuntu|root|devcontainer|git|node|docker|vscode)(?:/|$))[a-zA-Z0-9._-]+/'
# Internal assistant folders (memento, codex, gemini) placed under a concrete parent folder. A bare folder
# name (a .gitignore entry, a relative mention) and generic home placeholders (~, $HOME, %USERPROFILE%) stay allowed.
$PrivateInternalDirRegex = '(?i)(?<!(?:~|\$HOME|%USERPROFILE%|\$env:USERPROFILE)[\\/]+)(?<=[\w-][\\/]+)\.(?:memento' + '|codex' + '|gemini)(?:[\\/]|$)'
# Personal folders on any drive (client files, synced clouds, documents) and named network shares.
$PrivateWinPersonalDirRegex = '(?i)\b[A-Z]:[\\/]+(?:[^\\/\r\n"''`<>|:*?]+[\\/]+){0,6}?(?:Clients?|OneDrive[^\\/\r\n]*|Dropbox|Google Drive|Documents|Mes documents|Desktop|Bureau|Downloads|T[\u00E9e]l[\u00E9e]chargements|Factures|Paie)(?=[\\/]|$|[\s"''`])'
$PrivateUncShareRegex = '(?i)(?<![\\\w])\\\\(?!(?:localhost|127\.0\.0\.1|wsl\$|wsl\.localhost|server|serveur|host|machine|nas|example[\w.-]*)\\)[A-Za-z0-9][A-Za-z0-9._-]{1,62}\\[^\\\s]+'
# A credential written as a literal value: `password = '...'`, "api_key": "...", and in configuration files
# (YAML, INI, .npmrc, .pypirc...) also an unquoted `secret: value`. Placeholders and environment lookups pass.
$CredentialKeyPattern = '[\w.-]*(?:pass' + 'word|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|client[_-]?secret|_auth)'
# Quoted with ', " or a backtick (JS template, shell); the value may hold spaces (see Assert-NoHardcodedCredential).
$HardcodedQuotedRegex = '(?i)(?<![\w])["''`]?' + $CredentialKeyPattern + '["''`]?\s*[:=]\s*(?<q>["''`])(?<v>(?:(?!\k<q>)[^\r\n]){6,})\k<q>'
$HardcodedBareRegex = '(?i)(?<![\w])' + $CredentialKeyPattern + '\s*[:=]\s*(?<v>[^\s"''#;,]{6,})\s*$'
$ConfigFileNameRegex = '(?i)(?:\.(?:ya?ml|ini|cfg|conf|toml|properties|env)$|^\.(?:npmrc|pypirc|netrc)$)'
# Templates and lookups are recognised by their start; placeholder words only as the whole value, so that
# "trueProdSecret99" or "exampleProdSecret99" is not mistaken for a placeholder.
$CredentialPlaceholderRegex = '^(?:\$\{|\$\(|\{\{|<|%|\$[A-Z_]|os\.|process\.env|env\(|getenv|your[_-]|votre[_-])|^(?:changeme|change_me|x{3,}|\*{3,}|example|exemple|placeholder|dummy|fake|redacted|null|none|true|false|undefined)$'
$PhoneFrRegex ='(?<![\d+])(?:\+33\s?[67]|0[67])(?:[\s.-]?\d{2}){4}(?!\d)'

# Well-known credential shapes, also checked by the DLP stage so that a key hidden where gitleaks does not
# look (UTF-16 text, Office documents, renamed archives) still blocks the release.
$SecretShapeRegex = '\b(?:AK' + 'IA[0-9A-Z]{16}|gh' + '[pousr]_[A-Za-z0-9]{36,}|github_' + 'pat_[A-Za-z0-9_]{22,}|sk_' + 'live_[A-Za-z0-9]{16,}|xox' + '[abposr]-[A-Za-z0-9-]{10,}|AIza' + '[0-9A-Za-z_-]{35})|-----BEGIN [A-Z ]*PRIVATE ' + 'KEY-----'
$IbanFrRegex ='\bFR\d{2}(?:[\s-]?\d{4}){5}[\s-]?\d{3}\b'
$NirFrRegex = '\b[12]\s?\d{2}\s?(?:0[1-9]|1[0-2]|2[0-9])\s?(?:\d{2}|2[AB])\s?\d{3}\s?\d{3}(?:\s?\d{2})?\b'
$EmailExtractRegex = '\b([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b'
$AllowedEmailDomainRegex = '(?i)^(?:example\.(?:com|org|net|test|edu)|localhost|(?:[a-z0-9-]+\.)*users\.noreply\.github\.com|.*\.(?:test|example|invalid|localhost))$'

$InvisibleUnicodeRegex = '[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]|\uDB40[\uDC00-\uDC7F]'
# A word mixing Latin and Cyrillic letters in code (a look-alike identifier such as "p\u0430ssword").
$HomoglyphRegex = '[A-Za-z][\u0400-\u04FF]|[\u0400-\u04FF][A-Za-z]'
$SastCodeExtensionRegex = '(?i)\.(?:ps1|psm1|psd1|mjs|cjs|js|ts|tsx|jsx|py|sh|bash|zsh|bat|cmd|vbs|wsf)$'
$SastDownloadExecRegex = '(?i)\b(?:I' + 'EX|Invoke-' + 'Expression)\b[^\r\n]{0,200}\bDownload(?:String|Data)\b|\bDownload' + 'String\s*\([^\r\n]{0,200}\|\s*(?:I' + 'EX|Invoke-' + 'Expression)\b'
$SastScriptblockRegex = '(?i)\[script' + 'block\]::Create\s*\([^\r\n]{0,200}(?:\bi' + 'wr\b|\bi' + 'rm\b|Invoke-WebRequest|Invoke-RestMethod|Download' + 'String|\bcurl\b|\bwget\b)'
$SastPyExecRegex = '(?i)\b(?:ex' + 'ec|ev' + 'al)\s*\([^\r\n]{0,200}(?:url' + 'open|requests\.get|urllib)'
$SastEncodedCmdRegex = '(?i)\b(?:powershell|pwsh)(?:\.exe)?\b[^\r\n]{0,80}\s-(?:Encoded' + 'Command|enc|ec|e)\s+[A-Za-z0-9+/=]{16,}'
$SastIexRegex = '(?i)\b(?:Invoke-' + 'Expression|i' + 'ex)\s*\(?\s*(?:Invoke-' + 'RestMethod|Invoke-' + 'WebRequest|i' + 'rm|i' + 'wr|curl|wget)\b'
$SastCurlPipeRegex = '(?i)\b(?:curl|wget)\b[^\r\n|]{1,240}\|\s*(?:ba)?sh\b'
$SastEvalAtobRegex = '(?i)\bev' + 'al\s*\(\s*(?:at' + 'ob|Buffer\.from)\s*\('
$SastFuncCtorRegex = '(?i)\bnew\s+Func' + 'tion\s*\(\s*["'']return\b|\bFunc' + 'tion\s*\(\s*["'']return\b'
$SastChildExecB64Regex = '(?i)child_' + 'process\s*\.\s*(?:exec|execSync)\s*\([^\r\n)]*(?:base64|-enc|-EncodedCommand)'

# Commit and tag messages must never credit an assistant as author or helper (MIS-2026-071). Citing an
# assistant as a tool ("skill pour Claude Desktop", "compatible avec Codex") stays allowed: a credit needs an
# authorship verb or phrase directly followed by an assistant name. French accents are written as \u escapes.
$AssistantNamePattern = '(?:claude(?:[ -]?code)?|anthropic|gemini|antigravity|codex|open ?ai|chat ?gpt|gpt-?\d[\w.-]*' +
    '|(?:github )?copilot|cursor[ -](?:ai|agent)|windsurf|devin|aider|bard|mistral(?: ai)?|llama|deepseek|grok' +
    '|perplexity|(?:ai|ia) assistant|assistant (?:ia|ai|de code|de codage)|coding assistant|language model' +
    '|mod\u00e8le de langage|intelligence artificielle|artificial intelligence|ia|ai|llm)\b'
$AttributionVerbPattern = '(?:co-?)?(?:developed|written|authored|coded|created|built|generated|produced|made|implemented' +
    '|drafted|programmed|assisted|helped|aided|refactored|designed' +
    '|d[e\u00e9]velopp[e\u00e9]|cod\u00e9|[e\u00e9]crit|r[e\u00e9]dig[e\u00e9]|g[e\u00e9]n[e\u00e9]r[e\u00e9]|r[e\u00e9]alis[e\u00e9]' +
    '|cr[e\u00e9]{2}|con[c\u00e7]u|produit|fait|aid[e\u00e9]|assist[e\u00e9]|programm[e\u00e9]|impl[e\u00e9]ment[e\u00e9])(?:e|es|s)?'
$AttributionPrepPattern = '(?:by|with|using|via|par|avec|gr[a\u00e2]ce\s+[a\u00e0]|[a\u00e0]\s+l[''\u2019]aide\s+d[e''\u2019]' +
    '|au\s+moyen\s+d[e''\u2019])'
$AttributionPhrasePattern = '(?:with\s+(?:the\s+)?(?:help|assistance|support)\s+(?:of|from)|thanks\s+to|courtesy\s+of|powered\s+by' +
    '|avec\s+l[''\u2019]aide\s+d[e''\u2019]|avec\s+le\s+concours\s+d[e''\u2019]|gr[a\u00e2]ce\s+[a\u00e0]|propuls[e\u00e9]e?s?\s+par)'
# "by Max and Claude" is a credit too; "by Max for Claude users" is not.
$AttributionTargetPattern = '\s*(?:[^\s,;.]+\s+(?:and|et|&)\s+)?[\[\(\u00ab"''\u201c*_\s]*' +
    '(?:(?:the|le|la|les|un|une|an?|notre|our|mon|my)\s+|l[''\u2019]\s*)?' + $AssistantNamePattern
$AttributionPhraseRegex = '(?i)\b(?:' + $AttributionVerbPattern + '\s+' + $AttributionPrepPattern + '|' +
    $AttributionPhrasePattern + ')' + $AttributionTargetPattern
# Trailers: Claude-Session, Codex-Run... always; Co-Authored-By and the like when they name an assistant.
$AttributionTrailerKeyRegex = '(?im)^\s*(?:claude|codex|gemini|openai|copilot|anthropic|chatgpt|antigravity)-[\w-]+\s*:'
$AttributionTrailerRegex = '(?im)^\s*(?:co-authored-by|co-developed-by|assisted-by|generated-by|generated-with|made-with' +
    '|helped-by|written-by|authored-by|developed-by|ai-assisted-by|suggested-by|reviewed-by|signed-off-by)\s*:[^\r\n]*'
$AttributionTrailerValueRegex = '(?i)\b' + $AssistantNamePattern + '|@(?:anthropic|openai)\.com\b'

function Invoke-NativeQuiet {
    param(
        [Parameter(Mandatory = $true)][string]$FilePath,
        [string[]]$ArgumentList = @()
    )

    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        & $FilePath @ArgumentList 1>$null 2>$null
        return $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prev
    }
}

function Invoke-NativeCaptureStdout {
    param(
        [Parameter(Mandatory = $true)][string]$FilePath,
        [string[]]$ArgumentList = @()
    )

    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $output = & $FilePath @ArgumentList 2>$null
        return @{ exitCode = $LASTEXITCODE; output = $output }
    } finally {
        $ErrorActionPreference = $prev
    }
}

# Native output decoded as UTF-8, so accented commit messages are read as written.
function Invoke-NativeCaptureUtf8 {
    param(
        [Parameter(Mandatory = $true)][string]$FilePath,
        [string[]]$ArgumentList = @()
    )

    $previousEncoding = $null
    try { $previousEncoding = [Console]::OutputEncoding; [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false) } catch { $previousEncoding = $null }
    try {
        return Invoke-NativeCaptureStdout -FilePath $FilePath -ArgumentList $ArgumentList
    } finally {
        if ($previousEncoding) { try { [Console]::OutputEncoding = $previousEncoding } catch { } }
    }
}

# Throws without echoing the message: the reason alone is reported.
function Assert-NoAssistantAttribution {
    param([string]$Text)
    if (!$Text) { return }
    if ($Text -match $AttributionPhraseRegex -or $Text -match $AttributionTrailerKeyRegex) {
        throw 'git-assistant-attribution'
    }
    foreach ($trailer in [regex]::Matches($Text, $AttributionTrailerRegex)) {
        if ($trailer.Value -match $AttributionTrailerValueRegex) { throw 'git-assistant-attribution' }
    }
}

function Assert-PublicPath {
    param([string]$RelativePath)

    $entry = $RelativePath.Replace('\', '/').TrimEnd('/')
    if (!$entry -or $entry.Contains(':') -or $entry -match '[\x00-\x1F\uFFFD]|(^|/)([. ]+)?(/|$)|[. ](/|$)') {
        throw 'unsafe-entry'
    }
    if ($entry -match '(?i)(^|/)(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\.[^/]*)?(/|$)') {
        throw 'unsafe-entry'
    }
    if ($entry -match '(?i)(^|/)00-BRUT-CLIENT(/|$)') { throw 'private-entry' }
    if ($entry -match '(?i)(^|/)(\.git|\.memento|\.local|\.gitleaksignore|\.ssh|\.aws|\.gnupg)(/|$)' -or
        $entry -match '(?i)(^|/)\.env($|\.(?!example$))|\.(sqlite3?|db|pem|pfx|key|p12|keystore|jks|kdbx|ovpn)(-(wal|shm|journal))?$' -or
        $entry -match '(?i)\.tfstate(\.backup)?$|(^|/)(\.docker/config\.json|\.kube/config|\.htpasswd)$' -or
        $entry -match '(?i)(^|/)(id_(rsa|ed25519|ecdsa|dsa)|credentials\.json|service-account[^/]*\.json|\.git-credentials|\.netrc|\.pgpass|secrets\.(ya?ml|json|toml))$') {
        throw 'private-entry'
    }
}

function Get-PublicFiles {
    param([string]$CurrentDirectory, [string]$RootDirectory)

    foreach ($item in Get-ChildItem -LiteralPath $CurrentDirectory -Force) {
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'linked-entry' }
        $relative = $item.FullName.Substring($RootDirectory.Length).TrimStart([char[]]'/\')
        Assert-PublicPath $relative
        if ($item.PSIsContainer) {
            Get-PublicFiles $item.FullName $RootDirectory
        } else {
            $item
        }
    }
}

$ArchiveExtensionRegex = '(?i)\.(?:zip|tar|tgz|gz|gzip|7z|rar|bz2|tbz2?|xz|txz|zst|lz4|cab|iso|jar|apk|whl|docx|xlsx|pptx|odt|ods|odp)$'
$OpaqueExtensionRegex = '(?i)\.(?:pdf|exe|dll|so|dylib|o|obj|pyc|class|wasm|png|jpe?g|gif|webp|ico|bmp|tiff?|woff2?|ttf|otf|mp3|wav|flac|mp4|mov|webm|avi)$'

function Test-ZipMagic {
    param([byte[]]$Bytes)
    if ($Bytes.Length -lt 4 -or $Bytes[0] -ne 0x50 -or $Bytes[1] -ne 0x4B) { return $false }
    return (($Bytes[2] -eq 3 -and $Bytes[3] -eq 4) -or
        ($Bytes[2] -eq 5 -and $Bytes[3] -eq 6) -or ($Bytes[2] -eq 7 -and $Bytes[3] -eq 8))
}

function ConvertTo-ScanText {
    param([byte[]]$Bytes)

    $encoding = $StrictUtf8
    $offset = 0
    if ($Bytes.Length -ge 4 -and (('{0:X2}{1:X2}{2:X2}{3:X2}' -f $Bytes[0], $Bytes[1], $Bytes[2], $Bytes[3]) -in @('FFFE0000', '0000FEFF'))) {
        throw 'unscannable-content'
    }
    if ($Bytes.Length -ge 2 -and $Bytes[0] -eq 0xFF -and $Bytes[1] -eq 0xFE) { $encoding = $StrictUtf16LE; $offset = 2 }
    if ($Bytes.Length -ge 2 -and $Bytes[0] -eq 0xFE -and $Bytes[1] -eq 0xFF) { $encoding = $StrictUtf16BE; $offset = 2 }
    if ($Bytes.Length -ge 3 -and $Bytes[0] -eq 0xEF -and $Bytes[1] -eq 0xBB -and $Bytes[2] -eq 0xBF) { $offset = 3 }
    $checkLen = [Math]::Min($Bytes.Length, 4096)
    if (!$offset -and $Bytes.Length % 2 -eq 0 -and [Array]::IndexOf($Bytes, [byte]0, 0, $checkLen) -ge 0) {
        $nulOdd = 0; $nulEven = 0
        for ($i = 0; $i -lt $checkLen; $i++) {
            if ($Bytes[$i] -eq 0) { if ($i % 2) { $nulOdd++ } else { $nulEven++ } }
        }
        if ($nulOdd -ge [Math]::Max(2, $checkLen * 0.2) -and $nulEven -le $nulOdd / 10) { $encoding = $StrictUtf16LE }
        if ($nulEven -ge [Math]::Max(2, $checkLen * 0.2) -and $nulOdd -le $nulEven / 10) { $encoding = $StrictUtf16BE }
    }
    try { $text = $encoding.GetString($Bytes, $offset, $Bytes.Length - $offset) }
    catch { throw 'unscannable-content' }
    if ($text -match '[\x00-\x08\x0B\x0E-\x1F\x7F]') { throw 'unscannable-content' }
    return $text
}

function Get-ScanText {
    param([byte[]]$Bytes, [string]$Name)

    try {
        if ($Name -match $ArchiveExtensionRegex) { throw 'unscannable-archive' }
        if ($Name -match $OpaqueExtensionRegex -or
            ($Bytes.Length -ge 5 -and [Text.Encoding]::ASCII.GetString($Bytes, 0, 5) -eq '%PDF-')) {
            throw 'unscannable-content'
        }
        if (!$Bytes.Length) { return '' }
        return (ConvertTo-ScanText -Bytes $Bytes)
    } catch {
        # A reviewed exception applies to these exact bytes, independent of the file extension.
        if ($AllowedBinarySha256.Count) {
            $sha256 = [Security.Cryptography.SHA256]::Create()
            try { $hash = [BitConverter]::ToString($sha256.ComputeHash($Bytes)).Replace('-', '') }
            finally { $sha256.Dispose() }
            if ($hash -in $AllowedBinarySha256) { return $null }
        }
        throw
    }
}

function Assert-SafeEmailsInLine {
    param(
        [string]$Line,
        [string]$ErrorReason = 'dlp-pii',
        [switch]$History
    )

    foreach ($m in [regex]::Matches($Line, $EmailExtractRegex)) {
        if ($History -and (Test-HistoryAllowed $m.Value)) { continue }
        $localPart = $m.Groups[1].Value
        $domainPart = $m.Groups[2].Value
        # A CANARY_TEST_ local part does not make a real mailbox fictitious: only reserved domains pass.
        if ($localPart -ieq 'noreply' -and $domainPart -ieq 'github.com') { continue }
        if ($domainPart -notmatch $AllowedEmailDomainRegex) {
            throw $ErrorReason
        }
    }
}

function Assert-NoHardcodedCredential {
    param([string]$Line, [string]$Name)

    $patterns = @($HardcodedQuotedRegex)
    if ($Name -and $Name -match $ConfigFileNameRegex) { $patterns += $HardcodedBareRegex }
    foreach ($re in $patterns) {
        foreach ($m in [regex]::Matches($Line, $re)) {
            $value = $m.Groups['v'].Value.Trim()
            if (!$value -or $value -imatch $CredentialPlaceholderRegex -or $value -imatch 'CANARY_TEST_') { continue }
            # A JavaScript template literal that interpolates ${...} is computed at run time, not hardcoded.
            if ($m.Groups['q'].Value -eq '`' -and $value.Contains('${')) { continue }
            # A value with spaces is prose (UI label, message) unless it is short (3 words at most) and holds
            # a digit or a symbol, like a passphrase.
            if ($value -match '\s' -and ((($value -split '\s+').Count -gt 3) -or $value -notmatch '[^\p{L}\s]')) { continue }
            if (($value.ToCharArray() | Select-Object -Unique).Count -le 2) { continue }
            throw 'hardcoded-credential'
        }
    }
}

$script:PrivateTermRegexes = @()
$script:HistoryAllowlist = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)

# A history exception is the SHA-256 (hex) of the exact matched value, never the value itself (MIS-2026-072).
function Get-ValueFingerprint {
    param([string]$Value)
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return -join ($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($Value)) | ForEach-Object { $_.ToString('x2') }) }
    finally { $sha.Dispose() }
}

function Test-HistoryAllowed {
    param([string]$Value)
    if (!$script:HistoryAllowlist.Count) { return $false }
    return $script:HistoryAllowlist.Contains((Get-ValueFingerprint $Value))
}

function Resolve-HistoryAllowlist {
    param([string]$ListPath, [System.IO.FileSystemInfo]$Artifact, [string]$SourceRoot)

    if (!(Test-Path -LiteralPath $ListPath -PathType Leaf)) { throw 'invalid-history-allowlist' }
    $item = Get-Item -LiteralPath $ListPath -Force
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'invalid-history-allowlist' }
    $full = $item.FullName
    if ($Artifact.PSIsContainer -and (Test-PathInsideRoot -RootPath $Artifact.FullName -CandidatePath $full)) {
        throw 'invalid-history-allowlist'
    }
    $gitFull = (Get-Item -LiteralPath $SourceRoot -Force).FullName
    if (Test-PathInsideRoot -RootPath $gitFull -CandidatePath $full) { throw 'invalid-history-allowlist' }
    foreach ($line in [IO.File]::ReadAllLines($full, [Text.Encoding]::UTF8)) {
        $entry = $line.Trim()
        if (!$entry -or $entry.StartsWith('#')) { continue }
        if ($entry -notmatch '^[0-9A-Fa-f]{64}$') { throw 'invalid-history-allowlist' }
        [void]$script:HistoryAllowlist.Add($entry)
    }
    if (!$script:HistoryAllowlist.Count) { throw 'invalid-history-allowlist' }
}

function Test-PathInsideRoot {
    param([string]$RootPath, [string]$CandidatePath)
    if (!$RootPath -or !$CandidatePath) { return $false }
    $r = [IO.Path]::GetFullPath($RootPath).TrimEnd([char[]]'/\') + [IO.Path]::DirectorySeparatorChar
    $c = [IO.Path]::GetFullPath($CandidatePath)
    return $c.StartsWith($r, [StringComparison]::OrdinalIgnoreCase) -or ($c.TrimEnd([char[]]'/\') -ieq $r.TrimEnd([char[]]'/\'))
}

function Resolve-PrivateTermRegexes {
    param([string]$TermsPath, [System.IO.FileSystemInfo]$Artifact, [string]$SourceRoot)

    if (!(Test-Path -LiteralPath $TermsPath -PathType Leaf)) { throw 'invalid-private-terms' }
    $item = Get-Item -LiteralPath $TermsPath -Force
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'invalid-private-terms' }
    $full = $item.FullName
    if ($Artifact.PSIsContainer -and (Test-PathInsideRoot -RootPath $Artifact.FullName -CandidatePath $full)) {
        throw 'invalid-private-terms'
    }
    if ($SourceRoot -and (Test-Path -LiteralPath $SourceRoot -PathType Container)) {
        $gitFull = (Get-Item -LiteralPath $SourceRoot -Force).FullName
        if (Test-PathInsideRoot -RootPath $gitFull -CandidatePath $full) { throw 'invalid-private-terms' }
    }
    try { $raw = $StrictUtf8.GetString([IO.File]::ReadAllBytes($full)).TrimStart([char]0xFEFF) }
    catch { throw 'invalid-private-terms' }
    if ($raw -match '[\x00-\x08\x0B\x0C\x0E-\x1F]') { throw 'invalid-private-terms' }
    $compiled = [Collections.Generic.List[string]]::new()
    foreach ($line in ($raw -split '\r?\n')) {
        $t = $line.Trim().Normalize([Text.NormalizationForm]::FormC)
        if (!$t -or $t.StartsWith('#')) { continue }
        if ($t.Length -lt 3) { throw 'invalid-private-terms' }
        $esc = [regex]::Escape($t)
        $compiled.Add("(?i)(?<![\p{L}\p{M}\p{N}])$esc(?![\p{L}\p{M}\p{N}])")
    }
    if ($compiled.Count -eq 0) { throw 'invalid-private-terms' }
    return $compiled.ToArray()
}

function Assert-NoPrivateTermsInLine {
    param([string]$Line)
    if (!$Line -or !$script:PrivateTermRegexes.Count) { return }
    $normalized = $Line.Normalize([Text.NormalizationForm]::FormC)
    foreach ($rx in $script:PrivateTermRegexes) {
        if ($normalized -match $rx) { throw 'dlp-private-term' }
    }
}

function Invoke-DlpCheckOnText {
    param([string]$Text, [string]$Name, [switch]$History)

    foreach ($line in ($Text -split "\r?\n")) {
        if (!$line) { continue }
        # The CANARY_TEST_ marker never exempts a whole line. Only a matched value that carries the marker
        # itself (for example a synthetic user profile path) is exempted. IBAN, NIR and phone numbers cannot
        # carry it: test fixtures must build such values at run time instead of storing them.
        if ($line -cmatch $SecretShapeRegex) { throw 'secret-pattern' }
        foreach ($pathRegex in @($PrivateWinCursorRegex, $PrivateWinUsersRegex, $PrivateUnixUsersRegex, $PrivateInternalDirRegex, $PrivateWinPersonalDirRegex, $PrivateUncShareRegex)) {
            foreach ($m in [regex]::Matches($line, $pathRegex)) {
                if ($m.Value -inotmatch 'CANARY_TEST_') { throw 'dlp-private-path' }
            }
        }
        foreach ($piiRegex in @($IbanFrRegex, $NirFrRegex, $PhoneFrRegex)) {
            foreach ($m in [regex]::Matches($line, $piiRegex)) {
                # Only a listed fingerprint, and only in the Git history, exempts a value.
                if ($History -and (Test-HistoryAllowed $m.Value)) { continue }
                throw 'dlp-pii'
            }
        }
        Assert-SafeEmailsInLine -Line $line -ErrorReason 'dlp-pii' -History:$History
        Assert-NoHardcodedCredential -Line $line -Name $Name
        Assert-NoPrivateTermsInLine -Line $line
    }
}

function Invoke-SastCheckOnText {
    param([string]$Text, [string]$RelativePath)

    # A byte-order mark is only legitimate as the very first character of a file.
    if ($Text.Length -gt 0 -and $Text[0] -eq [char]0xFEFF) { $Text = $Text.Substring(1) }
    if ($Text -match $InvisibleUnicodeRegex) {
        throw 'sast-invisible-unicode'
    }
    if ($RelativePath -match $SastCodeExtensionRegex -and $Text -match $HomoglyphRegex) {
        throw 'sast-homoglyph'
    }
    if ($RelativePath -imatch '\.(?:md|ps1|psm1|psd1|mjs|cjs|js|ts|tsx|jsx|py|sh|bash|zsh|bat|cmd|vbs|wsf|yaml|yml|toml|json)$') {
        # Scanner fixtures may hold a dangerous pattern only under tests/fixtures/ and only on a line that
        # carries the CANARY_TEST_ marker. Everywhere else the marker exempts nothing.
        $isFixture = $RelativePath.Replace('\', '/') -imatch '^tests/fixtures/'
        # A call split over several lines ("iex (" then "irm ...)") is checked as one logical line: a line
        # ending with an opening bracket, a comma, a pipe, a backtick or a backslash continues on the next one.
        $pending = ''
        foreach ($line in ($Text -split "\r?\n")) {
            if (!$line.Trim()) { continue }
            if ($isFixture -and $line -imatch 'CANARY_TEST_') { $pending = ''; continue }
            $logical = if ($pending) { $pending + ' ' + $line.Trim() } else { $line }
            if ($logical -match $SastIexRegex -or
                $logical -match $SastCurlPipeRegex -or
                $logical -match $SastEvalAtobRegex -or
                $logical -match $SastFuncCtorRegex -or
                $logical -match $SastChildExecB64Regex -or
                $logical -match $SastDownloadExecRegex -or
                $logical -match $SastScriptblockRegex -or
                $logical -match $SastPyExecRegex -or
                $logical -match $SastEncodedCmdRegex) {
                throw 'sast-dangerous-pattern'
            }
            # A continuation backtick or backslash is dropped so that the joined call reads as one expression.
            $pending = if ($line -match '[(\[,|`\\]\s*$' -and $logical.Length -lt 2000) { $logical -replace '[`\\]\s*$', '' } else { '' }
        }
    }
}

function New-ArchiveStats {
    return @{ totalEntries = 0; declaredBytes = [int64]0; readBytes = [int64]0 }
}

function Test-ZipSymlinkEntry {
    param([IO.Compression.ZipArchiveEntry]$Entry)
    return ((($Entry.ExternalAttributes -shr 16) -band 0xF000) -eq 0xA000)
}

# Reads one archive entry with a hard bound. Returns the bytes when the entry fits in memory, otherwise
# $null with its first bytes, and enforces both the declared size and the cumulative read budget.
function Read-ZipEntryBounded {
    param([IO.Compression.ZipArchiveEntry]$Entry, [hashtable]$Stats)

    $buffer = New-Object byte[] 81920
    $ms = [IO.MemoryStream]::new()
    $head = New-Object byte[] 0
    $kept = $true
    $total = [int64]0
    $es = $Entry.Open()
    try {
        while (($n = $es.Read($buffer, 0, $buffer.Length)) -gt 0) {
            if ($total -eq 0) { $head = $buffer[0..([Math]::Min($n, 4) - 1)] }
            $total += $n
            $Stats.readBytes += $n
            # A stream longer than its declared size is a forged header (zip bomb).
            if ($total -gt $Entry.Length) { throw 'archive-too-large' }
            if ($Stats.readBytes -gt $MaxArchiveUncompressedBytes) { throw 'archive-too-large' }
            if ($kept) {
                if (($ms.Length + $n) -gt $MaxBufferedEntryBytes) {
                    $kept = $false
                    $ms.Dispose()
                } else {
                    $ms.Write($buffer, 0, $n)
                }
            }
        }
    } finally { $es.Dispose() }
    $bytes = $null
    if ($kept) { $bytes = $ms.ToArray(); $ms.Dispose() }
    return @{ bytes = $bytes; head = [byte[]]$head; length = $total }
}

# Single inspection of an archive, whatever its origin (the artifact itself, a .zip or renamed archive
# inside a folder, or an archive nested in another). Structure rules always apply; content rules depend
# on $Mode ('layout', 'dlp' or 'sast'). Returns the number of file entries of this archive level.
function Inspect-ZipArchive {
    param(
        [Parameter(Mandatory = $true)][IO.Compression.ZipArchive]$Archive,
        [int]$Depth,
        [hashtable]$Stats,
        [string]$Mode,
        [switch]$History
    )

    if ($Depth -gt $MaxArchiveDepth) { throw 'archive-too-deep' }
    $localFiles = 0
    $entries = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($entry in $Archive.Entries) {
        $Stats.totalEntries++
        if ($Stats.totalEntries -gt $MaxArchiveEntries) { throw 'archive-too-large' }
        Assert-PublicPath $entry.FullName
        $norm = $entry.FullName.Replace('\', '/').TrimEnd('/')
        if (!$entries.Add($norm)) { throw 'duplicate-entry' }
        if (Test-ZipSymlinkEntry $entry) { throw 'linked-entry' }
        if ($Mode -eq 'dlp') {
            Assert-SafeEmailsInLine -Line $entry.FullName -ErrorReason 'dlp-pii' -History:$History
            Assert-NoPrivateTermsInLine -Line $entry.FullName
        }
        if (!$entry.Name) { continue }
        $localFiles++
        $Stats.declaredBytes += [int64]$entry.Length
        if ($Stats.declaredBytes -gt $MaxArchiveUncompressedBytes) { throw 'archive-too-large' }

        $read = Read-ZipEntryBounded -Entry $entry -Stats $Stats
        # Any ZIP container (.zip, Office and OpenDocument files, renamed archives) is opened by its signature.
        if (Test-ZipMagic $read.head) {
            if ($null -eq $read.bytes) { throw 'archive-too-large' }
            $nestedStream = [IO.MemoryStream]::new($read.bytes, $false)
            $nested = $null
            try {
                try {
                    $nested = [IO.Compression.ZipArchive]::new($nestedStream, [IO.Compression.ZipArchiveMode]::Read, $false)
                } catch { throw 'unscannable-archive' }
                Inspect-ZipArchive -Archive $nested -Depth ($Depth + 1) -Stats $Stats -Mode $Mode -History:$History | Out-Null
            } finally {
                if ($nested) { $nested.Dispose() } else { $nestedStream.Dispose() }
            }
            continue
        }
        if ($Mode -eq 'layout') { continue }
        if ($null -eq $read.bytes -or $read.length -gt $MaxScannableTextBytes) {
            throw 'unscanned-text-file'
        }
        $text = Get-ScanText -Bytes $read.bytes -Name $entry.Name
        if ($null -eq $text) { continue }
        if ($Mode -eq 'dlp') {
            Invoke-DlpCheckOnText -Text $text -Name $entry.Name -History:$History
        } elseif ($Mode -eq 'sast') {
            Invoke-SastCheckOnText -Text $text -RelativePath $entry.FullName
        }
    }
    return $localFiles
}

function Read-FileHead {
    param([string]$Path)
    $fs = [IO.File]::OpenRead($Path)
    try {
        $head = New-Object byte[] 4
        $n = $fs.Read($head, 0, 4)
        return $head[0..([Math]::Max(0, $n - 1))]
    } finally { $fs.Dispose() }
}

function Open-ZipFileOrBlock {
    param([string]$Path)
    try { return [IO.Compression.ZipFile]::OpenRead($Path) } catch { throw 'unscannable-archive' }
}

# One pass over the artifact for a given mode. Archives found anywhere go through Inspect-ZipArchive,
# so a folder artifact gets the same structural checks on its archives as a .zip artifact.
function Invoke-ArtifactScan {
    param($Item, [string]$Mode)

    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $stats = New-ArchiveStats
    if ($Item.PSIsContainer) {
        $files = @(Get-PublicFiles $Item.FullName $Item.FullName | Sort-Object FullName)
        foreach ($file in $files) {
            $relative = $file.FullName.Substring($Item.FullName.Length).TrimStart([char[]]'/\').Replace('\', '/')
            # A personal address in a file name is published as surely as one in the file content.
            if ($Mode -eq 'dlp') {
                Assert-SafeEmailsInLine -Line $relative -ErrorReason 'dlp-pii'
                Assert-NoPrivateTermsInLine -Line $relative
            }
            if (Test-ZipMagic ([byte[]](Read-FileHead $file.FullName))) {
                $archive = Open-ZipFileOrBlock $file.FullName
                try {
                    Inspect-ZipArchive -Archive $archive -Depth 1 -Stats $stats -Mode $Mode | Out-Null
                } finally { $archive.Dispose() }
                continue
            }
            if ($Mode -eq 'layout') { continue }
            if ($file.Length -gt $MaxScannableTextBytes) {
                throw 'unscanned-text-file'
            }
            $text = Get-ScanText -Bytes ([IO.File]::ReadAllBytes($file.FullName)) -Name $file.Name
            if ($null -eq $text) { continue }
            if ($Mode -eq 'dlp') {
                Invoke-DlpCheckOnText -Text $text -Name $file.Name
            } elseif ($Mode -eq 'sast') {
                Invoke-SastCheckOnText -Text $text -RelativePath $relative
            }
        }
        return 0
    }

    $archive = Open-ZipFileOrBlock $Item.FullName
    try {
        return (Inspect-ZipArchive -Archive $archive -Depth 1 -Stats $stats -Mode $Mode)
    } finally { $archive.Dispose() }
}

function Get-FileSha256 {
    param([string]$Path)

    $sha256 = [Security.Cryptography.SHA256]::Create()
    try {
        $stream = [IO.File]::OpenRead($Path)
        try {
            return [BitConverter]::ToString($sha256.ComputeHash($stream)).Replace('-', '')
        } finally { $stream.Dispose() }
    } finally { $sha256.Dispose() }
}

function Get-ArtifactEvidence {
    param($Item)

    if ($Item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'linked-artifact' }
    if ($Item.PSIsContainer) {
        $files = @(Get-PublicFiles $Item.FullName $Item.FullName | Sort-Object FullName)
        if (!$files.Count) { throw 'empty-artifact' }
        $manifest = foreach ($file in $files) {
            $relative = $file.FullName.Substring($Item.FullName.Length).TrimStart([char[]]'/\')
            [pscustomobject]@{ path = $relative.Replace('\', '/'); sha256 = (Get-FileSha256 $file.FullName) }
        }
        $sha256 = [Security.Cryptography.SHA256]::Create()
        try {
            $bytes = [Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject @($manifest) -Compress))
            $hash = [BitConverter]::ToString($sha256.ComputeHash($bytes)).Replace('-', '')
        } finally { $sha256.Dispose() }
        return @{ sha256 = $hash; files = $files.Count; kind = 'directory' }
    }

    if ($Item.Extension -ine '.zip') { throw 'unsupported-artifact' }
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = Open-ZipFileOrBlock $Item.FullName
    try {
        $files = @($archive.Entries | Where-Object { $_.Name }).Count
    } finally { $archive.Dispose() }
    if (!$files) { throw 'empty-artifact' }
    return @{ sha256 = (Get-FileSha256 $Item.FullName); files = $files; kind = 'zip' }
}

function Resolve-GitleaksScanner {
    if ($env:GITLEAKS_PATH) {
        if (!(Test-Path -LiteralPath $env:GITLEAKS_PATH -PathType Leaf)) { throw 'scanner-unavailable' }
        return (Get-Item -LiteralPath $env:GITLEAKS_PATH -Force).FullName
    }
    $localCandidates = @(
        (Join-Path $PSScriptRoot '..\.tools\gitleaks\gitleaks.exe'),
        (Join-Path $PSScriptRoot '..\..\.tools\gitleaks\gitleaks.exe')
    )
    foreach ($candidate in $localCandidates) {
        if (Test-Path -LiteralPath $candidate -PathType Leaf) {
            return (Get-Item -LiteralPath $candidate -Force).FullName
        }
    }
    $cmd = Get-Command gitleaks -CommandType Application -ErrorAction SilentlyContinue
    if ($cmd -and $cmd.Source) {
        return $cmd.Source
    }
    throw 'scanner-unavailable'
}

function Invoke-SecretScan {
    param([string]$Mode, [string]$Target, [string]$Policy = $config, [string]$FindingsReason = 'secret-pattern')

    # Never forward findings, excerpts or paths to the assistant's output.
    $flags = @(
        '--no-banner', '--redact=100', '--ignore-gitleaks-allow', '--exit-code=23',
        '--gitleaks-ignore-path', (Join-Path $PSScriptRoot 'no-local-exceptions'),
        '--config', $Policy, '--max-archive-depth=3', '--max-decode-depth=2', '--timeout=120'
    )
    if ($Mode -eq 'git') { $flags += $GitScanLogOpts }
    $allArgs = @($Mode) + $flags + @('--', $Target)
    $code = Invoke-NativeQuiet -FilePath $scanner -ArgumentList $allArgs
    if ($code -eq 23) { throw $FindingsReason }
    if ($code -ne 0) { throw 'scanner-error' }
}

function Get-VerifiedScannerVersion {
    $prefix = Join-Path ([IO.Path]::GetTempPath()) ('CANARY_TEST_scanner_' + [guid]::NewGuid().ToString('N'))
    $sample = "$prefix.txt"
    $policy = "$prefix.toml"
    try {
        $marker = 'CANARY_TEST_' + [guid]::NewGuid().ToString('N')
        [IO.File]::WriteAllText($sample, $marker)
        $rule = @"
[[rules]]
id = "release-scanner-canary"
description = "Mandatory synthetic scanner check"
regex = '$marker'
"@
        [IO.File]::WriteAllText($policy, $rule)
        $blocked = $false
        try { Invoke-SecretScan -Mode dir -Target $sample -Policy $policy -FindingsReason 'scanner-canary-detected' }
        catch { $blocked = $_.Exception.Message -eq 'scanner-canary-detected' }
        if (!$blocked) { throw 'scanner-canary-failed' }
    } finally {
        [IO.File]::Delete($sample)
        [IO.File]::Delete($policy)
    }

    $version = Invoke-NativeCaptureStdout -FilePath $scanner -ArgumentList @('version')
    $value = ([string]($version.output -join "`n")).Trim()
    if ($version.exitCode -ne 0 -or $value -cnotmatch '^v?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$') {
        throw 'scanner-version-unavailable'
    }
    return $value
}

function Invoke-DependencyScan {
    param([System.IO.FileSystemInfo]$Artifact, [string]$SourceRoot)

    $osv = Get-Command osv-scanner -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (!$osv) { return 'skipped-not-installed' }
    if ($Artifact.PSIsContainer) {
        $target = $Artifact.FullName
    } elseif ($SourceRoot) {
        $target = (Get-Item -LiteralPath $SourceRoot -Force).FullName
    } else {
        throw 'dependency-source-required'
    }
    $code = Invoke-NativeQuiet -FilePath $osv.Source -ArgumentList @(
        'scan', 'source', '--recursive', '--no-call-analysis=go', '--', $target
    )
    if ($code -eq 0) { return 'checked' }
    if ($code -eq 128) { return 'no-packages' }
    if ($code -eq 1) { throw 'dependency-findings' }
    throw 'dependency-scanner-error'
}

function Invoke-GitleaksScan {
    param([System.IO.FileSystemInfo]$Artifact, [string]$SourceRoot)

    if ($SourceRoot) {
        $target = Resolve-GitRoot $SourceRoot
        if ($Fast) { Get-GitHistoryBlobs -Repo $target | Out-Null }
        $mode = 'git'
    } elseif ($Artifact.PSIsContainer) {
        $target = $Artifact.FullName
        $mode = 'dir'
    } else {
        throw 'gitleaks-source-required'
    }
    try { Invoke-SecretScan -Mode $mode -Target $target -FindingsReason 'gitleaks-findings' }
    catch {
        if ($_.Exception.Message -eq 'scanner-error') { throw 'gitleaks-scanner-error' }
        throw
    }
    return 'checked'
}

function Resolve-GitRoot {
    param([string]$Path)

    if (!$Path -or !(Test-Path -LiteralPath $Path -PathType Container)) { throw 'invalid-git-root' }
    $resolved = (Get-Item -LiteralPath $Path -Force).FullName
    $top = Invoke-NativeCaptureUtf8 -FilePath 'git' -ArgumentList ($GitSafeArgs + @('-C', $resolved, 'rev-parse', '--show-toplevel'))
    $gitTop = [string]($top.output -join "`n")
    if ($top.exitCode -ne 0 -or !$gitTop -or [IO.Path]::GetFullPath($gitTop) -ine $resolved) { throw 'invalid-git-root' }
    return $resolved
}

function Get-GitHistoryBlobs {
    param([string]$Repo)

    # Raw changes preserve the exact path and both object IDs, including on deletions and merges.
    $raw = Invoke-NativeCaptureUtf8 -FilePath 'git' -ArgumentList ($GitSafeArgs + @('-C', $Repo,
        'log', '--no-show-signature', '--all', '--full-history', '--root', '--diff-merges=separate',
        '--no-renames', '--no-abbrev', '--no-ext-diff', '--no-textconv', '--no-color', '--no-notes',
        '--no-decorate', '--format=', '--raw', '-z'))
    if ($raw.exitCode -ne 0) { throw 'git-history-unavailable' }
    $fields = ($raw.output -join "`n").Split([char]0)
    if ($fields[-1] -ne '' -or $fields.Count % 2 -ne 1) { throw 'git-history-unavailable' }
    $blobs = [Collections.Generic.Dictionary[string,Collections.Generic.HashSet[string]]]::new([StringComparer]::Ordinal)
    $paths = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    for ($i = 0; $i -lt $fields.Count - 1; $i += 2) {
        $change = [regex]::Match($fields[$i].TrimStart("`n"), '^:([0-7]{6}) ([0-7]{6}) ([0-9a-f]{40,64}) ([0-9a-f]{40,64}) [ADMT]$')
        if (!$change.Success) { throw 'git-history-unavailable' }
        $path = $fields[$i + 1]
        Assert-PublicPath $path
        $null = $paths.Add($path)
        foreach ($side in 1, 2) {
            # A Git submodule points to a commit in a separate repository.
            if ($change.Groups[$side].Value -in @('000000', '160000')) { continue }
            $id = $change.Groups[$side + 2].Value
            if (!$blobs.ContainsKey($id)) { $blobs[$id] = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal) }
            $null = $blobs[$id].Add($path)
        }
    }
    return @{ paths = $paths; blobs = $blobs }
}

function Invoke-GitBlobDlp {
    param([string]$Repo, $Blobs)

    if (!$Blobs.Count) { return }
    $startInfo = [Diagnostics.ProcessStartInfo]::new()
    $startInfo.FileName = (Get-Command git -CommandType Application | Select-Object -First 1).Source
    $startInfo.Arguments = ($GitSafeArgs -join ' ') + ' cat-file --batch'
    $startInfo.WorkingDirectory = $Repo
    $startInfo.UseShellExecute = $false
    $startInfo.CreateNoWindow = $true
    $startInfo.RedirectStandardInput = $true
    $startInfo.RedirectStandardOutput = $true
    $startInfo.RedirectStandardError = $true
    $process = [Diagnostics.Process]::Start($startInfo)
    try {
        $drain = $process.StandardError.ReadToEndAsync()
        $process.StandardInput.NewLine = "`n"
        $reader = [IO.BinaryReader]::new($process.StandardOutput.BaseStream)
        $archiveStats = New-ArchiveStats
        foreach ($id in $Blobs.Keys) {
            $process.StandardInput.WriteLine($id)
            $process.StandardInput.Flush()
            $header = [Text.StringBuilder]::new()
            while (($byte = $reader.ReadByte()) -ne 10) {
                if ($header.Length -ge 120) { throw 'git-history-unavailable' }
                $null = $header.Append([char]$byte)
            }
            if ($header.ToString() -cnotmatch "^$id blob ([0-9]+)$") { throw 'git-history-unavailable' }
            $length = [int64]$Matches[1]
            if ($length -gt $MaxScannableTextBytes) { throw 'unscanned-text-file' }
            $bytes = $reader.ReadBytes([int]$length)
            if ($bytes.Length -ne $length -or $reader.ReadByte() -ne 10) { throw 'git-history-unavailable' }
            if (Test-ZipMagic $bytes) {
                $stream = [IO.MemoryStream]::new($bytes, $false)
                $archive = $null
                try {
                    try { $archive = [IO.Compression.ZipArchive]::new($stream, [IO.Compression.ZipArchiveMode]::Read, $false) }
                    catch { throw 'unscannable-archive' }
                    Inspect-ZipArchive -Archive $archive -Depth 1 -Stats $archiveStats -Mode dlp -History | Out-Null
                } finally {
                    if ($archive) { $archive.Dispose() } else { $stream.Dispose() }
                }
                continue
            }
            # A shared blob can have different names, and configuration rules depend on the name.
            foreach ($path in $Blobs[$id]) {
                $name = [IO.Path]::GetFileName($path)
                $content = Get-ScanText -Bytes $bytes -Name $name
                if ($null -ne $content) { Invoke-DlpCheckOnText -Text $content -Name $name -History }
            }
        }
        $process.StandardInput.Close()
        $process.WaitForExit()
        $null = $drain.GetAwaiter().GetResult()
        if ($process.ExitCode -ne 0) { throw 'git-history-unavailable' }
    } finally {
        if (!$process.HasExited) { $process.Kill(); $process.WaitForExit() }
        $process.Dispose()
    }
}

# Read-only git calls on a candidate repository: never let its configuration start a helper program.
$GitSafeArgs = @('--no-optional-locks', '--no-replace-objects', '-c', 'core.fsmonitor=false', '-c', 'core.untrackedCache=false', '-c', 'log.showSignature=false')
$GitScanLogOpts = '--log-opts=--all --full-history --no-ext-diff --no-textconv --no-show-signature --no-color --no-notes --diff-merges=separate'
$savedLazyFetch = $env:GIT_NO_LAZY_FETCH
$env:GIT_NO_LAZY_FETCH = '1'

$stage = 'artifact-layout'
try {
    # A base that would be ignored or read as an option is refused instead of silently narrowing the check.
    if ($PSBoundParameters.ContainsKey('TestDiffBase')) {
        $stage = 'test-diff-setup'
        if (!$CheckTestDiff -or $TestDiffBase -notmatch '^(?!-)[A-Za-z0-9_./~^@{}-]{1,200}\z') {
            throw 'invalid-test-diff-base'
        }
        $stage = 'artifact-layout'
    }
    if ($CheckTestDiff) {
        $stage = 'test-diff-setup'
        $testRoot = Resolve-GitRoot $GitRoot
    }
    $stage = 'artifact-layout'
    $artifact = Get-Item -LiteralPath $ArtifactPath -Force
    $evidence = Get-ArtifactEvidence $artifact
    Invoke-ArtifactScan -Item $artifact -Mode 'layout' | Out-Null

    $stage = 'scanner-setup'
    $scanner = Resolve-GitleaksScanner
    $config = Join-Path $PSScriptRoot 'release-secrets.toml'
    if (!(Test-Path -LiteralPath $config -PathType Leaf)) { throw 'missing-policy' }

    $checks = [ordered]@{}
    $checks.gitleaksVersion = Get-VerifiedScannerVersion
    if ($PrivateTermsPath) {
        $stage = 'private-terms-setup'
        $script:PrivateTermRegexes = Resolve-PrivateTermRegexes -TermsPath $PrivateTermsPath -Artifact $artifact -SourceRoot $GitRoot
        $checks.privateTerms = 'checked'
    }
    if ($PSBoundParameters.ContainsKey('HistoryAllowlistPath')) {
        $stage = 'history-allowlist-setup'
        # The exceptions only make sense where the history is read: full mode with -GitRoot.
        if ($Fast -or !$GitRoot -or !$HistoryAllowlistPath) { throw 'invalid-history-allowlist' }
        Resolve-HistoryAllowlist -ListPath $HistoryAllowlistPath -Artifact $artifact -SourceRoot $GitRoot
        $checks.historyAllowlist = 'checked'
    }

    $stage = 'artifact-dlp'
    Invoke-ArtifactScan -Item $artifact -Mode 'dlp' | Out-Null

    $stage = 'artifact-sast'
    Invoke-ArtifactScan -Item $artifact -Mode 'sast' | Out-Null

    $stage = 'artifact-secrets'
    Invoke-SecretScan -Mode dir -Target $artifact.FullName

    $gitHistory = if ($Fast) { 'skipped-fast' } else { 'not-requested' }
    if ($GitRoot -and !$Fast) {
        $stage = 'git-layout'
        $repo = Resolve-GitRoot $GitRoot
        $shallowRes = Invoke-NativeCaptureStdout -FilePath 'git' -ArgumentList ($GitSafeArgs + @('-C', $repo, 'rev-parse', '--is-shallow-repository'))
        if ($shallowRes.exitCode -ne 0 -or ([string]($shallowRes.output -join '')).Trim() -ne 'false') { throw 'invalid-or-shallow-git' }
        if (Test-Path -LiteralPath (Join-Path $repo '.gitleaksignore')) { throw 'project-scan-exceptions' }
        $trackedRes = Invoke-NativeCaptureUtf8 -FilePath 'git' -ArgumentList ($GitSafeArgs + @('-C', $repo, 'ls-files', '-z'))
        if ($trackedRes.exitCode -ne 0) { throw 'git-files-unavailable' }
        foreach ($entry in (($trackedRes.output -join "`n") -split [char]0)) {
            if ($entry) { Assert-PublicPath $entry }
        }
        $history = Get-GitHistoryBlobs -Repo $repo
        # Every commit message of every ref, plus annotated tag messages, credits no assistant.
        $stage = 'git-attribution'
        $attrLogRes = Invoke-NativeCaptureUtf8 -FilePath 'git' -ArgumentList ($GitSafeArgs + @('-C', $repo, 'log', '--no-show-signature', '--encoding=UTF-8', '--all', '--format=%B'))
        if ($attrLogRes.exitCode -ne 0) { throw 'git-history-unavailable' }
        $attrTagRes = Invoke-NativeCaptureUtf8 -FilePath 'git' -ArgumentList ($GitSafeArgs + @('-C', $repo, 'for-each-ref', 'refs/tags', '--format=%(contents)'))
        if ($attrTagRes.exitCode -ne 0) { throw 'git-history-unavailable' }
        foreach ($attrOutput in @($attrLogRes.output, $attrTagRes.output)) {
            Assert-NoAssistantAttribution -Text (@($attrOutput) -join "`n")
        }
        $stage = 'git-identity'
        $gitLogRes = Invoke-NativeCaptureUtf8 -FilePath 'git' -ArgumentList ($GitSafeArgs + @('-C', $repo, 'log', '--no-show-signature', '--encoding=UTF-8', '--all', '--format=%ae%n%ce%n%B'))
        if ($gitLogRes.exitCode -ne 0) { throw 'git-history-unavailable' }
        foreach ($logLine in @($gitLogRes.output)) {
            $lineStr = [string]$logLine
            if (!$lineStr) { continue }
            Assert-SafeEmailsInLine -Line $lineStr -ErrorReason 'git-personal-email'
        }
        $stage = 'git-secrets'
        Invoke-SecretScan -Mode git -Target $repo
        $stage = 'git-dlp'
        Invoke-DlpCheckOnText -Text (@($attrLogRes.output) -join "`n") -History
        Invoke-DlpCheckOnText -Text (@($attrTagRes.output) -join "`n") -History
        $names = Invoke-NativeCaptureUtf8 -FilePath 'git' -ArgumentList ($GitSafeArgs + @('-C', $repo, 'log', '--no-show-signature', '--encoding=UTF-8', '--all', '--format=%an%n%cn'))
        $refs = Invoke-NativeCaptureUtf8 -FilePath 'git' -ArgumentList ($GitSafeArgs + @('-C', $repo, 'for-each-ref', '--format=%(refname)%0a%(taggername)%0a%(taggeremail)'))
        if ($names.exitCode -ne 0 -or $refs.exitCode -ne 0) { throw 'git-history-unavailable' }
        Invoke-DlpCheckOnText -Text (@($names.output) -join "`n") -History
        Invoke-DlpCheckOnText -Text (@($refs.output) -join "`n") -History
        foreach ($path in $history.paths) {
            Assert-SafeEmailsInLine -Line $path -History
            Assert-NoPrivateTermsInLine -Line $path
        }
        Invoke-GitBlobDlp -Repo $repo -Blobs $history.blobs
        $gitHistory = 'checked'
    }

    if ($CheckDependencies) {
        $stage = 'dependencies'
        $checks.dependencies = Invoke-DependencyScan -Artifact $artifact -SourceRoot $GitRoot
    }
    if ($CheckGitleaks) {
        $stage = 'gitleaks'
        $checks.gitleaks = Invoke-GitleaksScan -Artifact $artifact -SourceRoot $GitRoot
    }
    if ($CheckTestDiff) {
        $stage = 'test-diff'
        $testDiffArgs = @((Join-Path $PSScriptRoot 'check-test-diff.mjs'), $testRoot)
        if ($TestDiffBase) { $testDiffArgs += @('--base', $TestDiffBase) }
        $code = Invoke-NativeQuiet -FilePath 'node' -ArgumentList $testDiffArgs
        if ($code -eq 1) { throw 'test-disabled' }
        if ($code -eq 2) { throw 'assertion-removed-or-changed' }
        if ($code -ne 0) { throw 'test-diff-unavailable' }
        $checks.testDiff = 'checked'
    }

    $stage = 'artifact-integrity'
    if ((Get-ArtifactEvidence (Get-Item -LiteralPath $ArtifactPath -Force)).sha256 -ne $evidence.sha256) {
        throw 'artifact-changed'
    }
    # 'full' only when the Git history was checked too; without -GitRoot the result is partial.
    $scanMode = if ($Fast) { 'fast' } elseif ($gitHistory -eq 'checked') { 'full' } else { 'partial' }
    $summary = [ordered]@{
        status = 'passed'; mode = $scanMode; fastMode = [bool]$Fast; artifact = $evidence.kind
        files = $evidence.files; sha256 = $evidence.sha256; gitHistory = $gitHistory
    }
    foreach ($key in $checks.Keys) { $summary[$key] = $checks[$key] }
    [pscustomobject]$summary | ConvertTo-Json -Compress
} catch {
    $knownReasons = @(
        'secret-pattern', 'dlp-private-path', 'dlp-pii', 'sast-invisible-unicode',
        'sast-dangerous-pattern', 'private-entry', 'unsafe-entry', 'duplicate-entry',
        'linked-entry', 'linked-artifact', 'empty-artifact', 'unsupported-artifact',
        'archive-too-large', 'archive-too-deep', 'missing-policy', 'scanner-unavailable',
        'scanner-error', 'invalid-or-shallow-git', 'invalid-git-root',
        'project-scan-exceptions', 'git-files-unavailable', 'git-history-unavailable',
        'git-personal-email', 'artifact-changed', 'unscannable-archive', 'unscanned-text-file', 'sast-homoglyph', 'hardcoded-credential',
        'dependency-source-required', 'dependency-findings', 'dependency-scanner-error',
        'gitleaks-source-required', 'gitleaks-findings', 'gitleaks-scanner-error',
        'test-disabled', 'assertion-removed-or-changed', 'test-diff-unavailable',
        'invalid-private-terms', 'dlp-private-term', 'invalid-test-diff-base', 'git-assistant-attribution',
        'invalid-history-allowlist', 'unscannable-content', 'scanner-canary-failed', 'scanner-version-unavailable'
    )
    $msg = [string]$_.Exception.Message
    $reason = if ($knownReasons -contains $msg) { $msg } else { 'check-unavailable-or-invalid-input' }
    $blocked = [ordered]@{ status = 'blocked'; stage = $stage; reason = $reason }
    if ($checks -and $checks.gitleaksVersion) { $blocked.gitleaksVersion = $checks.gitleaksVersion }
    [pscustomobject]$blocked | ConvertTo-Json -Compress
    exit 1
} finally {
    $env:GIT_NO_LAZY_FETCH = $savedLazyFetch
}
