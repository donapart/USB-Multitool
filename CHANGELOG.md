# Changelog

All notable changes to USB Multitool will be documented in this file.

## [2.1.0] - 2025-12-12

### 🎉 Feature Release: macOS, Templates, Health Checks & More

This release adds comprehensive macOS support, profile templates, health checks, remote SSH support, and many quality-of-life improvements.

### Added

#### 🍎 macOS Support
- **MacOSDiscovery**: Full `diskutil` parsing for USB device detection
- **macOS Flash Operations**: `diskutil unmountDisk` + `dd` integration
- **macOS Safety Checks**: System disk detection (disk0, /System, /Library mountpoints)
- **macOS-specific commands**: Uses `shasum` instead of `sha256sum`, `diskutil eject` for safe removal

#### 📊 Progress Parsing
- **ProgressParser**: Parses `dd status=progress` output for real-time progress
- **Speed Display**: Live MB/s calculation and display
- **ETA Calculation**: Estimated time remaining based on current speed
- **Multiple Format Support**: Handles old and new dd output formats

#### 📋 Profile Templates
- **4 Predefined Templates**:
  - Ubuntu Desktop 24.04 LTS
  - Debian 12 Netinst
  - Proxmox VE 8.2
  - Windows 11 Installation Media
- **Template Gallery**: Categorized template browser (Linux, Windows, Virtualization, Rescue)
- **ProfileTemplateManager**: Template loading, categorization, and profile creation
- **One-Click Creation**: Create profiles from templates with custom names

#### 🌐 Remote SSH Support
- **RemoteDetector**: Detects SSH, WSL, Container, and Tunnels workspaces
- **Remote-Aware Elevation**: Adjusted privilege handling for remote contexts
- **User-Friendly Messages**: Clear explanations for remote workspace limitations
- **USB Passthrough Warnings**: Alerts when USB devices may not be accessible remotely

#### 🏥 Health Check Engine
- **Quick Health Check**: Fast read test on first/last sectors
- **Full Badblocks Check**: Comprehensive read test (slow but thorough)
- **I/O Error Detection**: System log analysis for disk errors
- **Windows PowerShell Checks**: Health status via Get-Disk cmdlet
- **SMART Status**: Optional SMART health check (if available)

#### 📦 ISO Catalog Auto-Update
- **Background Updates**: Automatic catalog update on extension activation
- **Update Notifications**: Info messages when new/updated ISOs are available
- **Event System**: Catalog update events for extension integration
- **Silent Failures**: Auto-update failures don't interrupt user workflow

#### ⌨️ Keyboard Shortcuts
- **Ctrl+Shift+U** (Cmd+Shift+U on macOS): Scan Devices
- **Ctrl+Shift+F** (Cmd+Shift+F on macOS): Open Flash Wizard
- **Ctrl+Shift+L** (Cmd+Shift+L on macOS): Show Output Logs

#### 🧪 Integration Tests
- **E2E Flash Wizard Tests**: End-to-end tests for wizard flow
- **Safety Guard Integration**: Tests for safety checks in wizard context
- **Plan Builder Integration**: Tests for execution plan generation
- **Virtual Disk Support**: Test skeletons for VHD/VHDX/loopback devices

### Changed
- Enhanced macOS device detection with proper plist parsing
- Improved error messages for remote workspace contexts
- Better progress tracking with real-time speed calculations
- Template system integrated into Profile Provider

### Technical
- Added `src/discovery/macos.ts` for macOS device discovery
- Added `src/utils/progress-parser.ts` for dd output parsing
- Added `src/utils/remote-detector.ts` for workspace detection
- Added `src/engines/health-check.ts` for health checks
- Added `src/providers/profile-templates.ts` for template management
- Added `src/test/integration/` for integration tests

---

## [2.0.0] - 2025-12-12

### 🎉 Major Release: Power-User Control Panel

This release transforms USB Multitool into a comprehensive Power-User Control Panel with enhanced safety, modern UI, and professional-grade features.

### Added

#### 🛡️ Safety System
- **EnhancedSafetyGuard**: Multi-layer protection against system disk operations
  - System disk pattern detection (sda, nvme0n1, PHYSICALDRIVE0)
  - Critical mountpoint blocking (/, /boot, C:)
  - USB bus type validation for destructive operations
  - Size plausibility checks (2GB - 2TB)
- **Typed Confirmation**: 2-step confirmation with code input for destructive operations
- **Execution Plan Preview**: Detailed step-by-step preview before any destructive operation
- **Dry-Run Mode**: Simulate operations without any actual writes

#### 🏗️ Core Architecture
- **Job System**: Full status tracking (queued/running/succeeded/failed/canceled)
- **JobManager**: Central job queue with progress events and cancellation support
- **OperationExecutor**: Orchestrates safety checks, confirmation, and execution
- **Structured Logging**: JSON Lines format + VS Code Output Channel integration

#### 🧙 Enhanced Flash Wizard
- **5-Step Webview Wizard**:
  1. Select Image (with optional hash)
  2. Select Device (with safety indicators)
  3. Configure Options (verify, eject, dry-run, label)
  4. Review Plan + Typed Confirmation
  5. Progress + Live Logs + Cancel
- **Live Progress Tracking**: Real-time updates during flash operations
- **Cancel Support**: Graceful cancellation with cleanup
- **Device Refresh**: Inline refresh without closing wizard

#### 📋 Profile System
- **CRUD Operations**: Create, Edit, Delete, Duplicate profiles
- **TreeView Integration**: Profiles visible in sidebar
- **Apply Profile**: One-click profile application
- **JSON/YAML Support**: Flexible profile formats

#### ⚙️ Settings
- `usbMultitool.verifyAfterFlash`: Auto-verify after flash
- `usbMultitool.ejectAfterFlash`: Auto-eject after completion
- `usbMultitool.showExecutionPlan`: Show plan before destructive ops
- `usbMultitool.confirmationMode`: typed/dialog/both
- `usbMultitool.downloadDirectory`: Default download location
- `usbMultitool.qemuPath`: QEMU executable path
- `usbMultitool.logLevel`: Minimum log level

#### 🔐 Elevation Handling
- **Windows Admin Detection**: Detects missing privileges
- **User-Friendly Prompts**: Clear explanation why elevation is needed
- **Retry Instructions**: Step-by-step guide for elevation

#### 📜 Commands
- `USB: Show Output Logs`: Show the Output Channel
- `USB: Create Profile`: Create new bootkit profile
- `USB: Edit Profile`: Open profile in editor
- `USB: Delete Profile`: Remove profile
- `USB: Duplicate Profile`: Clone existing profile
- `USB: Apply Profile`: Apply profile to device
- `USB: Refresh Profiles`: Reload profiles from disk

#### 🧪 Testing
- Unit tests for SafetyGuard
- Unit tests for PlanBuilder
- Test infrastructure with Mocha

### Changed
- Complete rewrite of extension.ts for new core architecture
- DeviceProvider now integrates with safety checks
- HistoryProvider supports structured log entries
- ProfileProvider upgraded to full CRUD support

### Technical
- TypeScript strict mode enabled
- esModuleInterop for better module compatibility
- skipLibCheck for faster compilation
- New directory structure with `src/core/`

---

## [1.0.0] - 2025-12-11

### Initial Release

- Device Discovery (Windows/Linux)
- Basic Flash Operation
- Ventoy Management
- QEMU Test Boot
- Config Generators (Cloud-Init, Autounattend, Proxmox Answer)
- ISO Downloader
- History View
- Basic Safety Guards

---

## Version History

| Version | Date | Highlights |
|---------|------|------------|
| 2.1.0 | 2025-12-12 | macOS Support, Templates, Health Checks, Remote SSH, Progress Parsing |
| 2.0.0 | 2025-12-12 | Power-User Control Panel, Enhanced Safety, Flash Wizard |
| 1.0.0 | 2025-12-11 | Initial Release |
