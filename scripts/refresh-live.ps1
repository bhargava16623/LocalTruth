# One-shot: run every configured collector against its default URL,
# save the raw output, and ingest into the LocalTruth DB.
#
# Run after enabling collectors in the Bright Data dashboard:
#   powershell -File scripts\refresh-live.ps1

$ErrorActionPreference = "Continue"
$PSNativeCommandUseErrorActionPreference = $false

$line = (Get-Content .env.local | Select-String "^BRIGHTDATA_API_TOKEN=").ToString()
$env:BRIGHTDATA_API_TOKEN = $line.Substring(21)
$env:BRIGHTDATA_API_KEY = $env:BRIGHTDATA_API_TOKEN
$env:BRIGHTDATA_UNLOCKER_ZONE = "web_unlocker2"

$collectors = @(
    @{ id = "c_mt414101nz4t96187"; source = "Times of India Bengaluru"; url = "https://timesofindia.indiatimes.com/city/bengaluru"; file = "scrapers\.output\toi-bangalore.data.json" }
    @{ id = "c_mt414ejecxeztjwgl"; source = "Deccan Herald Bengaluru";  url = "https://www.deccanherald.com/india/karnataka/bengaluru"; file = "scrapers\.output\deccan-herald.data.json" }
    @{ id = "c_mt415gpg5xbbgn1hb"; source = "The Hindu Bengaluru";      url = "https://www.thehindu.com/news/cities/bangalore/"; file = "scrapers\.output\the-hindu-blr.data.json" }
)

foreach ($c in $collectors) {
    Write-Host ""
    Write-Host ("=== " + $c.source + " (" + $c.id + ") ===") -ForegroundColor Cyan
    Write-Host ("Running: " + $c.url)
    $result = & npx -y -p "@brightdata/cli" bdata scraper run $c.id $c.url --pretty -o $c.file 2>&1
    $result | Write-Host
    if ((Get-Item $c.file -ErrorAction SilentlyContinue).Length -gt 100) {
        Write-Host "Ingesting..." -ForegroundColor Yellow
        & npm run ingest -- $c.id $c.source $c.file
    } else {
        Write-Host ("SKIPPED: no data returned for " + $c.source) -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "Refresh complete. Reload http://localhost:3000" -ForegroundColor Green
