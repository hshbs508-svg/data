$ErrorActionPreference = 'Stop'

function Is-ValidImageCandidate {
    param(
        [string]$Title,
        [string]$Url
    )
    if (-not $Url) { return $false }
    $u = $Url.ToLower()
    $titleSafe = if ($null -eq $Title) { '' } else { $Title }
    $t = $titleSafe.ToLower()

    if ($u -notmatch '\.(jpg|jpeg|png|webp)$') { return $false }

    $blocked = @('flag','map','logo','coat','emblem','icon','svg','djvu','pdf','route diagram','locator')
    foreach ($b in $blocked) {
        if ($t -match [regex]::Escape($b)) { return $false }
    }

    return $true
}

function Get-ImageUrl {
    param(
        [string[]]$Queries
    )

    foreach ($q in $Queries) {
        if ([string]::IsNullOrWhiteSpace($q)) { continue }
        $encoded = [uri]::EscapeDataString($q)
        $api = "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=$encoded%20filetype:bitmap&gsrnamespace=6&gsrlimit=12&prop=imageinfo&iiprop=url&format=json&origin=*"
        try {
            $res = (Invoke-WebRequest -Uri $api -UseBasicParsing -TimeoutSec 30).Content | ConvertFrom-Json
            if ($res.query -and $res.query.pages) {
                $pages = $res.query.pages.PSObject.Properties.Value
                foreach ($page in $pages) {
                    $title = $page.title
                    $url = $page.imageinfo[0].url
                    if (Is-ValidImageCandidate -Title $title -Url $url) {
                        return $url
                    }
                }
            }
        } catch {
        }
    }
    return "https://upload.wikimedia.org/wikipedia/commons/e/e4/Dubai_skyline_unsplash.jpg"
}

$datasetUrl = 'https://gist.githubusercontent.com/nabz123/06575fba4df5833dd56d1062ae713283/raw/data1.json'
$data = (Invoke-WebRequest -Uri $datasetUrl -UseBasicParsing -TimeoutSec 60).Content | ConvertFrom-Json

$catByCountry = @{
    'China' = 'South East Asia'
    'India' = 'India'
    'United Arab Emirates' = 'Middle East'
    'Saudi Arabia' = 'Middle East'
    'Qatar' = 'Middle East'
    'Bahrain' = 'Middle East'
    'Oman' = 'Middle East'
    'Kuwait' = 'Middle East'
}

$seedList = New-Object System.Collections.Generic.List[object]

foreach ($country in $data) {
    foreach ($attr in $country.attractions) {
        if (-not $attr.name) { continue }

        $dest = if ($attr.cityTown) { "$($attr.cityTown), $($country.name)" } else { "$($attr.name), $($country.name)" }
        $cat = if ($catByCountry.ContainsKey($country.name)) { $catByCountry[$country.name] } else { 'World' }

        $queries = @(
            "$($attr.name) $($country.name) skyline photo",
            "$($attr.name) $($country.name) travel photo",
            "$($country.name) travel destination photo",
            "$($country.name) skyline photo"
        )

        $img = Get-ImageUrl -Queries $queries

        $seed = [PSCustomObject]@{
            key = (("$($country.name)-$($attr.name)").ToLower() -replace '[^a-z0-9]+','-' -replace '(^-|-$)','')
            country = $country.name
            attraction = $attr.name
            destination = $dest.Trim()
            city = if ($attr.cityTown) { $attr.cityTown } else { $attr.name }
            cat = $cat
            img = $img
        }
        $seedList.Add($seed)
    }
}

$legacyQueries = @(
    @{ dest='Dubai'; queries=@('Dubai skyline photo','Burj Khalifa view') },
    @{ dest='Singapore'; queries=@('Marina Bay Sands photo','Singapore skyline photo') },
    @{ dest='Thailand'; queries=@('Bangkok Grand Palace photo','Thailand beach photo') },
    @{ dest='Bali'; queries=@('Tanah Lot Bali photo','Bali beach sunset') },
    @{ dest='Vietnam'; queries=@('Ha Long Bay photo','Vietnam landscape') },
    @{ dest='Japan'; queries=@('Tokyo skyline photo','Mount Fuji photo') },
    @{ dest='Georgia'; queries=@('Tbilisi skyline photo','Georgia caucasus mountains') },
    @{ dest='Azerbaijan'; queries=@('Baku skyline photo','Azerbaijan cityscape') },
    @{ dest='Europe'; queries=@('Swiss Alps photo','European city skyline photo') },
    @{ dest='Maldives'; queries=@('Maldives overwater villa photo','Maldives island aerial') },
    @{ dest='Sri Lanka'; queries=@('Sigiriya photo','Sri Lanka beach photo') },
    @{ dest='Kerala'; queries=@('Kerala backwaters photo','Munnar tea hills photo') },
    @{ dest='Manali'; queries=@('Manali mountains photo','Himachal snow valley') },
    @{ dest='Goa'; queries=@('Goa beach sunset photo','Goa fort photo') },
    @{ dest='Kashmir'; queries=@('Dal Lake Srinagar photo','Kashmir valley mountains') },
    @{ dest='Indonesia'; queries=@('Bali Indonesia photo','Indonesia beach island photo') },
    @{ dest='Mexico'; queries=@('Chichen Itza photo','Mexico city skyline photo') },
    @{ dest='Australia'; queries=@('Sydney Opera House photo','Australia coastline photo') },
    @{ dest='Argentina'; queries=@('Buenos Aires skyline photo','Iguazu falls photo') },
    @{ dest='Belgium'; queries=@('Bruges canal photo','Brussels grand place night') },
    @{ dest='China'; queries=@('Shanghai skyline photo','Great Wall of China photo') },
    @{ dest='New Zealand'; queries=@('Milford Sound photo','New Zealand mountains photo') }
)

$destinationMap = @{}
foreach ($entry in $legacyQueries) {
    $destinationMap[$entry.dest] = Get-ImageUrl -Queries $entry.queries
}

foreach ($seed in $seedList) {
    if (-not $destinationMap.ContainsKey($seed.country)) {
        $destinationMap[$seed.country] = $seed.img
    }
    $core = ($seed.destination -split ',')[0].Trim()
    if ($core -and -not $destinationMap.ContainsKey($core)) {
        $destinationMap[$core] = $seed.img
    }
}

$output = [PSCustomObject]@{
    generatedAt = (Get-Date).ToString('s')
    seedCount = $seedList.Count
    seeds = $seedList
    destinationMap = $destinationMap
}

$output | ConvertTo-Json -Depth 6 | Set-Content -Path 'scraped-itineraries.json' -Encoding UTF8
"seedCount=$($seedList.Count)"
"mapCount=$($destinationMap.Keys.Count)"
