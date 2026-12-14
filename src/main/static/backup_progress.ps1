$ErrorActionPreference = 'Stop'
$exe = Join-Path $env:SystemRoot 'System32\robocopy.exe'
$options = '/E','/Z','/FFT','/XJ','/R:2','/W:5','/MT:8','/BYTES','/NJH','/NDL','/NP'
Write-Output '[Houston] Scanning'

# The six summary columns are numeric even when the row labels are localized.
# Column two is what would be copied, not the whole source tree.
$rows = @(& $exe $env:SOURCE $env:DEST @options /L /NFL | ForEach-Object {
    if ($_ -match '^\s*[^:]+:\s+\d+\s+(\d+)(?:\s+\d+){4}\s*$') { [long]$Matches[1] }
})
$files = $total = 0
if ($LASTEXITCODE -lt 8 -and $rows.Count -eq 3) {
    $files = $rows[1]
    $total = $rows[2]
} else {
    Write-Warning 'Cannot determine transfer size. Continuing without a percentage.'
}

# Use one process counter across all eight workers. Per-file percentages interleave.
$copy = New-Object System.Diagnostics.Process
$copy.StartInfo.FileName = $exe
$copy.StartInfo.UseShellExecute = $false
$copy.StartInfo.RedirectStandardOutput = $true
$source = $env:SOURCE.TrimEnd('\') + '\.'
$dest = $env:DEST.TrimEnd('\') + '\.'
$copy.StartInfo.Arguments = '"{0}" "{1}" {2} /NC /XX' -f $source,$dest,($options -join ' ')
$clock = [Diagnostics.Stopwatch]::StartNew()
if (!$copy.Start()) { throw 'Could not start Robocopy.' }
$written = $listed = 0
$sample = $true
$next = 1000
Write-Output "[Houston] Transfer 0 $total 0 $files 0"
try {
    $line = $copy.StandardOutput.ReadLineAsync()
    while ($true) {
        if ($line.Wait(500)) {
            if ($null -eq $line.Result) { break }
            if ($line.Result -match '^\s*\d+\s+\S') { $listed++ }
            else { Write-Output $line.Result }
            $line = $copy.StandardOutput.ReadLineAsync()
        }
        if ($clock.ElapsedMilliseconds -lt $next) { continue }
        if ($sample -and $total -gt 0) {
            try {
                $io = Get-CimInstance Win32_Process -Filter "ProcessId=$($copy.Id)" -Property WriteTransferCount
                if ($io) { $written = [long]$io.WriteTransferCount }
            } catch {
                Write-Warning "Transfer counter unavailable: $_"
                $sample = $false
                $total = 0
            }
        }
        $ms = $clock.ElapsedMilliseconds
        Write-Output "[Houston] Transfer $written $total $listed $files $ms"
        $next = $ms + 1000
    }
    $copy.WaitForExit()
    # Distinguish Robocopy's successful codes 0-7 from PowerShell startup errors.
    exit (100 + $copy.ExitCode)
} finally {
    $copy.Dispose()
}
