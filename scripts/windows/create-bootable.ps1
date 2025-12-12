param (
    [Parameter(Mandatory=$true)]
    [string]$IsoPath,

    [Parameter(Mandatory=$true)]
    [string]$TargetDiskId,  # Format: \\.\PHYSICALDRIVE1
    
    [switch]$Verify
)

# Check for Admin Privileges
if (!([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole] "Administrator")) {
    Write-Host "ERROR: This script requires Administrator privileges." -ForegroundColor Red
    Write-Host "Please run VS Code as Administrator or use an elevated terminal."
    exit 1
}

# Extract Disk Number from ID (e.g. \\.\PHYSICALDRIVE1 -> 1)
if ($TargetDiskId -match "PHYSICALDRIVE(\d+)") {
    $DiskNumber = $matches[1]
} else {
    Write-Host "ERROR: Invalid Disk ID format. Expected \\.\PHYSICALDRIVE<N>" -ForegroundColor Red
    exit 1
}

# Safety Check (Double Confirm)
$DiskInfo = Get-Disk -Number $DiskNumber
if (!$DiskInfo) {
    Write-Host "ERROR: Disk $DiskNumber not found." -ForegroundColor Red
    exit 1
}

if ($DiskInfo.BusType -ne "USB") {
    Write-Warning "WARNING: Target disk ($($DiskInfo.FriendlyName)) is NOT detected as USB (BusType: $($DiskInfo.BusType))."
}

Write-Host "=========================================="
Write-Host "TARGET: Disk $DiskNumber ($($DiskInfo.FriendlyName) - $($DiskInfo.Size / 1GB) GB)"
Write-Host "SOURCE: $IsoPath"
Write-Host "=========================================="
Write-Host "WARNING: ALL DATA ON DISK $DiskNumber WILL BE ERASED!"
Write-Host "Press Ctrl+C to cancel within 5 seconds..."
Start-Sleep -Seconds 5

try {
    # 1. Mount ISO
    Write-Host "Mounting ISO..."
    $MountedImage = Mount-DiskImage -ImagePath $IsoPath -PassThru
    $SourceDriveLetter = ($MountedImage | Get-Volume).DriveLetter + ":"
    
    if (!$SourceDriveLetter -or $SourceDriveLetter -eq ":") {
        throw "Failed to get drive letter for mounted ISO."
    }
    Write-Host "ISO Mounted at $SourceDriveLetter"

    # 2. Check for large WIM file (> 4GB FAT32 limit)
    $WimPath = Join-Path $SourceDriveLetter "sources\install.wim"
    $NeedsSplit = $false
    $WimSize = 0
    
    if (Test-Path $WimPath) {
        $WimSize = (Get-Item $WimPath).Length
        if ($WimSize -gt 4GB) {
            Write-Host "DETECTED: install.wim is larger than 4GB ($([math]::Round($WimSize/1GB, 2)) GB)" -ForegroundColor Yellow
            Write-Host "Will use NTFS instead of FAT32 for compatibility..." -ForegroundColor Yellow
            $NeedsSplit = $false  # We'll use NTFS instead of splitting
            $UseNTFS = $true
        }
    }

    # 3. Diskpart Operations
    $DiskPartScript = "$env:TEMP\diskpart_script_$((Get-Date).Ticks).txt"
    
    if ($UseNTFS) {
        # NTFS partition for large WIMs (requires special UEFI handling)
        # Modern UEFI can boot NTFS with certain bootloaders, or we create dual partition
        # For simplicity: Create a small FAT32 EFI partition + large NTFS data partition
        
        Write-Host "Creating dual-partition layout (EFI + NTFS)..."
        
        @"
select disk $DiskNumber
clean
convert gpt
create partition efi size=512
format fs=fat32 quick label="EFI"
assign letter=S
create partition primary
format fs=ntfs quick label="USB_BOOT"
assign letter=T
exit
"@ | Out-File -FilePath $DiskPartScript -Encoding ASCII

        Write-Host "Running Diskpart (dual partition)..."
        diskpart /s $DiskPartScript
        Start-Sleep -Seconds 3
        
        $EfiLetter = "S:"
        $DataLetter = "T:"
        
        # Copy boot files to EFI partition
        Write-Host "Copying boot files to EFI partition..."
        & robocopy "$SourceDriveLetter\efi" "$EfiLetter\efi" /E /NFL /NDL
        & robocopy "$SourceDriveLetter\boot" "$EfiLetter\boot" /E /NFL /NDL
        Copy-Item "$SourceDriveLetter\bootmgr*" $EfiLetter -ErrorAction SilentlyContinue
        
        # Copy all files to NTFS partition
        Write-Host "Copying all files to NTFS partition (this may take a while)..."
        & robocopy $SourceDriveLetter $DataLetter /E /J /NFL /NDL
        
        if ($LASTEXITCODE -gt 7) {
            throw "Robocopy failed with exit code $LASTEXITCODE"
        }
        
    } else {
        # Standard FAT32 single partition
        @"
select disk $DiskNumber
clean
convert gpt
create partition primary
format fs=fat32 quick label="USB_BOOT"
assign
active
exit
"@ | Out-File -FilePath $DiskPartScript -Encoding ASCII

        Write-Host "Running Diskpart..."
        diskpart /s $DiskPartScript
        
        Start-Sleep -Seconds 3
        
        $TargetVol = Get-Partition -DiskNumber $DiskNumber | Get-Volume
        $TargetDriveLetter = $TargetVol.DriveLetter + ":"
        
        if (!$TargetDriveLetter -or $TargetDriveLetter -eq ":") {
            throw "Failed to determine target drive letter after formatting."
        }
        
        Write-Host "Target Volume is $TargetDriveLetter"

        # Copy Files
        Write-Host "Copying files from $SourceDriveLetter to $TargetDriveLetter ..."
        & robocopy $SourceDriveLetter $TargetDriveLetter /E /J /NFL /NDL
        
        if ($LASTEXITCODE -gt 7) {
            throw "Robocopy failed with exit code $LASTEXITCODE"
        }
    }

    # Verification
    if ($Verify) {
        Write-Host ""
        Write-Host "Verifying..." -ForegroundColor Cyan
        # Simple verification: Check if bootmgr exists
        $BootmgrPath = if ($UseNTFS) { "$DataLetter\bootmgr" } else { "$TargetDriveLetter\bootmgr" }
        if (Test-Path $BootmgrPath) {
            Write-Host "✓ bootmgr found - Basic verification passed" -ForegroundColor Green
        } else {
            Write-Host "✗ bootmgr NOT found - Verification failed!" -ForegroundColor Red
        }
    }

    Write-Host ""
    Write-Host "SUCCESS: Bootable USB created successfully." -ForegroundColor Green

} catch {
    Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
} finally {
    # Cleanup
    if ($MountedImage) {
        Dismount-DiskImage -ImagePath $IsoPath -ErrorAction SilentlyContinue
    }
    if (Test-Path $DiskPartScript) {
        Remove-Item $DiskPartScript
    }
}
