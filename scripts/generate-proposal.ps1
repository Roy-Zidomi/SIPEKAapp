param(
  [Parameter(Mandatory = $false)]
  [string]$TemplatePath,

  [Parameter(Mandatory = $false)]
  [string]$SourcePath,

  [Parameter(Mandatory = $false)]
  [string]$OutputPath
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($TemplatePath)) {
  $TemplatePath = Join-Path $PSScriptRoot '..\docs\Proposal_SIPEKA_Campus.docx'
}
if ([string]::IsNullOrWhiteSpace($SourcePath)) {
  $SourcePath = Join-Path $PSScriptRoot '..\docs\PROPOSAL_RINGKAS_SIPEKA_CAMPUS.md'
}
if ([string]::IsNullOrWhiteSpace($OutputPath)) {
  $OutputPath = Join-Path $PSScriptRoot '..\docs\Proposal_SIPEKA_Campus.docx'
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.IO.Compression

$wordNamespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'

function Get-MarkdownField {
  param(
    [Parameter(Mandatory = $true)][string]$Markdown,
    [Parameter(Mandatory = $true)][string]$Label
  )

  $pattern = '(?m)^\*\*' + [regex]::Escape($Label) + ':\*\*\s*(.+?)\s*$'
  $match = [regex]::Match($Markdown, $pattern)
  if (-not $match.Success) {
    throw "Field '$Label' tidak ditemukan pada $SourcePath."
  }

  return $match.Groups[1].Value.Trim()
}

function Get-MarkdownSection {
  param(
    [Parameter(Mandatory = $true)][string]$Markdown,
    [Parameter(Mandatory = $true)][string]$Heading
  )

  $pattern = '(?ms)^##\s+' + [regex]::Escape($Heading) + '\s*$\s*(.+?)(?=^##\s+|\z)'
  $match = [regex]::Match($Markdown, $pattern)
  if (-not $match.Success) {
    throw "Section '$Heading' tidak ditemukan pada $SourcePath."
  }

  return ([regex]::Replace($match.Groups[1].Value.Trim(), '\s+', ' '))
}

function Get-WordCount {
  param([Parameter(Mandatory = $true)][string]$Text)
  return [regex]::Matches($Text, '\S+').Count
}

function New-WordParagraph {
  param(
    [Parameter(Mandatory = $true)][System.Xml.XmlDocument]$Document,
    [Parameter(Mandatory = $true)][string]$Text,
    [bool]$Bold = $false,
    [bool]$Justify = $false,
    [bool]$KeepWithNext = $false
  )

  $paragraph = $Document.CreateElement('w', 'p', $wordNamespace)
  $paragraphProperties = $Document.CreateElement('w', 'pPr', $wordNamespace)

  $spacing = $Document.CreateElement('w', 'spacing', $wordNamespace)
  [void]$spacing.SetAttribute('after', $wordNamespace, '120')
  [void]$spacing.SetAttribute('line', $wordNamespace, '276')
  [void]$spacing.SetAttribute('lineRule', $wordNamespace, 'auto')
  [void]$paragraphProperties.AppendChild($spacing)

  if ($Justify) {
    $alignment = $Document.CreateElement('w', 'jc', $wordNamespace)
    [void]$alignment.SetAttribute('val', $wordNamespace, 'both')
    [void]$paragraphProperties.AppendChild($alignment)
  }

  if ($KeepWithNext) {
    [void]$paragraphProperties.AppendChild($Document.CreateElement('w', 'keepNext', $wordNamespace))
  }

  [void]$paragraph.AppendChild($paragraphProperties)

  $run = $Document.CreateElement('w', 'r', $wordNamespace)
  $runProperties = $Document.CreateElement('w', 'rPr', $wordNamespace)

  $fonts = $Document.CreateElement('w', 'rFonts', $wordNamespace)
  foreach ($fontType in @('ascii', 'hAnsi', 'cs')) {
    [void]$fonts.SetAttribute($fontType, $wordNamespace, 'Arial')
  }
  [void]$runProperties.AppendChild($fonts)

  if ($Bold) {
    [void]$runProperties.AppendChild($Document.CreateElement('w', 'b', $wordNamespace))
    [void]$runProperties.AppendChild($Document.CreateElement('w', 'bCs', $wordNamespace))
  }

  foreach ($sizeName in @('sz', 'szCs')) {
    $size = $Document.CreateElement('w', $sizeName, $wordNamespace)
    [void]$size.SetAttribute('val', $wordNamespace, '20')
    [void]$runProperties.AppendChild($size)
  }

  [void]$run.AppendChild($runProperties)

  $textNode = $Document.CreateElement('w', 't', $wordNamespace)
  $textNode.InnerText = $Text
  [void]$run.AppendChild($textNode)
  [void]$paragraph.AppendChild($run)

  return $paragraph
}

function Clear-CellParagraphs {
  param(
    [Parameter(Mandatory = $true)][System.Xml.XmlElement]$Cell,
    [Parameter(Mandatory = $true)][System.Xml.XmlNamespaceManager]$NamespaceManager
  )

  foreach ($paragraph in @($Cell.SelectNodes('./w:p', $NamespaceManager))) {
    [void]$Cell.RemoveChild($paragraph)
  }
}

$resolvedTemplate = (Resolve-Path -LiteralPath $TemplatePath).Path
$resolvedSource = (Resolve-Path -LiteralPath $SourcePath).Path
$resolvedOutput = [System.IO.Path]::GetFullPath($OutputPath)

$markdown = Get-Content -Raw -LiteralPath $resolvedSource -Encoding UTF8
$name = Get-MarkdownField -Markdown $markdown -Label 'Nama'
$nim = Get-MarkdownField -Markdown $markdown -Label 'NIM'
$title = Get-MarkdownField -Markdown $markdown -Label 'Judul'
$description = Get-MarkdownSection -Markdown $markdown -Heading 'Deskripsi singkat (maksimal 200 kata)'
$existingApplications = Get-MarkdownSection -Markdown $markdown -Heading 'Aplikasi yang sudah ada (maksimal 200 kata)'
$advantages = Get-MarkdownSection -Markdown $markdown -Heading 'Kelebihan usulan aplikasi (maksimal 200 kata)'

$sections = [ordered]@{
  'Deskripsi singkat' = $description
  'Aplikasi yang sudah ada' = $existingApplications
  'Kelebihan usulan aplikasi' = $advantages
}

foreach ($entry in $sections.GetEnumerator()) {
  $wordCount = Get-WordCount -Text $entry.Value
  if ($wordCount -gt 200) {
    throw "Bagian '$($entry.Key)' berisi $wordCount kata; batasnya 200 kata."
  }
}

$outputDirectory = Split-Path -Parent $resolvedOutput
if (-not (Test-Path -LiteralPath $outputDirectory)) {
  [void](New-Item -ItemType Directory -Path $outputDirectory)
}

$templateCopySource = $resolvedTemplate
$temporaryTemplate = $null
if ([System.String]::Equals(
    [System.IO.Path]::GetFullPath($resolvedTemplate),
    $resolvedOutput,
    [System.StringComparison]::OrdinalIgnoreCase
  )) {
  $temporaryTemplate = Join-Path ([System.IO.Path]::GetTempPath()) "sipeka-proposal-template-$([guid]::NewGuid()).docx"
  Copy-Item -LiteralPath $resolvedTemplate -Destination $temporaryTemplate
  $templateCopySource = $temporaryTemplate
}

try {
  Copy-Item -LiteralPath $templateCopySource -Destination $resolvedOutput -Force

  $archive = [System.IO.Compression.ZipFile]::Open($resolvedOutput, [System.IO.Compression.ZipArchiveMode]::Update)
  try {
    $documentEntry = $archive.GetEntry('word/document.xml')
    if (-not $documentEntry) {
      throw 'Template tidak memiliki word/document.xml.'
    }

    $reader = [System.IO.StreamReader]::new($documentEntry.Open())
    try {
      $documentText = $reader.ReadToEnd()
    }
    finally {
      $reader.Dispose()
    }

    $document = [System.Xml.XmlDocument]::new()
    $document.PreserveWhitespace = $true
    $document.LoadXml($documentText)

    $namespaceManager = [System.Xml.XmlNamespaceManager]::new($document.NameTable)
    $namespaceManager.AddNamespace('w', $wordNamespace)

    $rows = $document.SelectNodes('//w:tbl[1]/w:tr', $namespaceManager)
    if ($rows.Count -ne 6) {
      throw "Template harus memiliki enam baris pada tabel pertama; ditemukan $($rows.Count)."
    }

    $identityValues = @($name, $nim, $title)
    for ($index = 0; $index -lt 3; $index++) {
      $cells = $rows[$index].SelectNodes('./w:tc', $namespaceManager)
      if ($cells.Count -ne 2) {
        throw "Baris identitas $($index + 1) harus memiliki dua sel."
      }

      Clear-CellParagraphs -Cell $cells[1] -NamespaceManager $namespaceManager
      [void]$cells[1].AppendChild((New-WordParagraph -Document $document -Text ": $($identityValues[$index])" -Bold:($index -eq 2)))
    }

    $contentRows = @(
      @{ Label = 'Deskripsi singkat (maksimal 200 kata):'; Text = $description },
      @{ Label = 'Aplikasi yang sudah ada (maksimal 200 kata):'; Text = $existingApplications },
      @{ Label = 'Kelebihan usulan aplikasi (maksimal 200 kata):'; Text = $advantages }
    )

    for ($index = 0; $index -lt $contentRows.Count; $index++) {
      $cells = $rows[$index + 3].SelectNodes('./w:tc', $namespaceManager)
      if ($cells.Count -ne 1) {
        throw "Baris isi $($index + 1) harus memiliki satu sel gabungan."
      }

      Clear-CellParagraphs -Cell $cells[0] -NamespaceManager $namespaceManager
      [void]$cells[0].AppendChild((New-WordParagraph -Document $document -Text $contentRows[$index].Label -Bold $true -KeepWithNext $true))
      [void]$cells[0].AppendChild((New-WordParagraph -Document $document -Text $contentRows[$index].Text -Justify $true))
    }

    $documentEntry.Delete()
    $newDocumentEntry = $archive.CreateEntry('word/document.xml', [System.IO.Compression.CompressionLevel]::Optimal)
    $writer = [System.IO.StreamWriter]::new($newDocumentEntry.Open(), [System.Text.UTF8Encoding]::new($false))
    try {
      $document.Save($writer)
    }
    finally {
      $writer.Dispose()
    }
  }
  finally {
    $archive.Dispose()
  }
}
finally {
  if ($temporaryTemplate -and (Test-Path -LiteralPath $temporaryTemplate)) {
    Remove-Item -LiteralPath $temporaryTemplate -Force
  }
}

Write-Output "Proposal dibuat: $resolvedOutput"
foreach ($entry in $sections.GetEnumerator()) {
  Write-Output "$($entry.Key): $(Get-WordCount -Text $entry.Value) kata"
}
