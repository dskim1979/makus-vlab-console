param([string]$pptx, [string]$outdir, [switch]$pdf)
New-Item -ItemType Directory -Force $outdir | Out-Null
$app = New-Object -ComObject PowerPoint.Application
$p = $app.Presentations.Open($pptx, $true, $false, $false)
for ($i = 1; $i -le $p.Slides.Count; $i++) { $p.Slides.Item($i).Export((Join-Path $outdir ("s{0:D2}.png" -f $i)), "PNG", 1280, 720) }
if ($pdf) { $p.SaveAs(($pptx -replace '\.pptx$', '.pdf'), 32) }
$p.Close(); $app.Quit()
