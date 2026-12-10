# Applies the plan written by schedule.py to a copy of the schedule, through Excel itself.
# Keep this file ASCII-only: Windows PowerShell 5.1 reads scripts without a BOM as the ANSI code page.
param([string]$Src, [string]$Dst, [string]$Plan)
$ErrorActionPreference = 'Stop'
$p = Get-Content -LiteralPath $Plan -Raw -Encoding UTF8 | ConvertFrom-Json
$progressHeader = [string][char]0x9032 + [char]0x6357
# RGB(255, 0, 0) as an Excel colour. Interior.Color takes a double: an Int32 from a variable fails the COM cast.
$red = [double]255
$boxPrefix = "done-$($p.date)-"

Copy-Item -LiteralPath $Src -Destination $Dst -Force
$xl = New-Object -ComObject Excel.Application
$xl.Visible = $false
$xl.DisplayAlerts = $false
try {
  $wb = $xl.Workbooks.Open($Dst)
  $ws = $wb.Worksheets.Item(1)
  $ws.Activate()

  if ($p.addProgress) {
    [void]$ws.Columns.Item(5).Insert(-4161, 0)   # shift right, format from the left
    $ws.Columns.Item(5).ColumnWidth = 8
    $ws.Range("E1:E$($p.lastRow + 10)").ClearContents()
    $ws.Range("E1:E$($p.firstRow - 1)").Interior.ColorIndex = -4142
    $head = $ws.Range("E7:E8")
    $head.Merge()
    $head.Value2 = $progressHeader
    $head.HorizontalAlignment = -4108
    $head.VerticalAlignment = -4108
    $win = $wb.Windows.Item(1)
    $win.FreezePanes = $false
    $win.ScrollRow = 1
    $win.ScrollColumn = 1
    [void]$ws.Range("F9").Select()
    $win.FreezePanes = $true
  }

  $body = $ws.Range("E7:E$($p.lastRow)")
  foreach ($i in 7..12) { $body.Borders.Item($i).LineStyle = 1; $body.Borders.Item($i).Weight = 2 }
  $taskRows = @{}
  foreach ($r in $p.taskRows) { $taskRows[[int]$r] = $true }
  foreach ($r in $p.firstRow..$p.lastRow) {
    $cell = $ws.Range("E$r")
    if ($taskRows.ContainsKey($r)) { $cell.Interior.ColorIndex = -4142 }
    else { $cell.Interior.Color = $ws.Range("D$r").Interior.Color }
  }
  foreach ($r in $p.doneRows) { $ws.Range("E" + [string]$r).Interior.Color = $red }

  # Running it again for the same day replaces that day's boxes instead of stacking new ones.
  for ($i = $ws.Shapes.Count; $i -ge 1; $i--) {
    $s = $ws.Shapes.Item($i)
    if ($s.Name.StartsWith($boxPrefix)) { $s.Delete() }
  }
  foreach ($b in $p.boxes) {
    $range = $ws.Range($b.range)
    # A little outside the cells, so the box still shows around cells already filled red.
    $pad = 3
    $box = $ws.Shapes.AddShape(1, $range.Left - $pad, $range.Top - $pad, $range.Width + 2 * $pad, $range.Height + 2 * $pad)
    $box.Name = "$boxPrefix$($b.room)"
    $box.Fill.Visible = 0
    $box.Line.ForeColor.RGB = [int]$red
    $box.Line.Weight = 2.25
    $box.Placement = 1                                # move and size with cells
  }

  $wb.Save()
  $wb.Close($false)
} finally {
  $xl.Quit()
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($xl)
}
