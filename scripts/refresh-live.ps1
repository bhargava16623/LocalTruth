# Runs each configured collector against its default URL, saves the raw
# output to data/live/, and ingests into the local database.

$ErrorActionPreference = "Continue"
$PSNativeCommandUseErrorActionPreference = $false

$line = (Get-Content .env.local | Select-String "^BRIGHTDATA_API_TOKEN=").ToString()
$env:BRIGHTDATA_API_TOKEN = $line.Substring(21)
$env:BRIGHTDATA_API_KEY = $env:BRIGHTDATA_API_TOKEN
$env:BRIGHTDATA_UNLOCKER_ZONE = "web_unlocker2"

New-Item -ItemType Directory -Path "data\live" -Force | Out-Null

$collectors = @(
    @{ envVar = "COLLECTOR_TOI_BANGALORE";  source = "Times of India Bengaluru"; url = "https://timesofindia.indiatimes.com/city/bengaluru"; file = "data\live\toi-bangalore.json" }
    @{ envVar = "COLLECTOR_DECCAN_HERALD";  source = "Deccan Herald Bengaluru";  url = "https://www.deccanherald.com/india/karnataka/bengaluru"; file = "data\live\deccan-herald.json" }
    @{ envVar = "COLLECTOR_THE_HINDU_BLR";  source = "The Hindu Bengaluru";      url = "https://www.thehindu.com/news/cities/bangalore/"; file = "data\live\the-hindu-blr.json" }
)

foreach ($c in $collectors) {
    $id = (Get-Content .env.local | Select-String ("^" + $c.envVar + "=")).ToString().Split("=")[1]
    if (-not $id -or $id.StartsWith("c_replace_me")) {
        Write-Host ("SKIPPED " + $c.source + ": " + $c.envVar + " not configured in .env.local") -ForegroundColor Yellow
        continue
    }
    Write-Host ""
    Write-Host ("=== " + $c.source + " (" + $id + ") ===") -ForegroundColor Cyan
    Write-Host ("Running: " + $c.url)
    $result = & npx -y -p "@brightdata/cli" bdata scraper run $id $c.url --pretty -o $c.file 2>&1
    $result | Write-Host
    if ((Get-Item $c.file -ErrorAction SilentlyContinue).Length -gt 100) {
        Write-Host "Ingesting..." -ForegroundColor Yellow
        & npm run ingest -- $id $c.source $c.file
    } else {
        Write-Host ("SKIPPED: no data returned for " + $c.source) -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "Refresh complete." -ForegroundColor Green
