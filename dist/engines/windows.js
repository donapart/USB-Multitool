"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.WindowsNativeEngine = void 0;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
class WindowsNativeEngine {
    async flash(isoPath, devicePath, options) {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        let scriptPath = './scripts/windows/create-bootable.ps1';
        if (workspaceFolders) {
            scriptPath = path.join(workspaceFolders[0].uri.fsPath, 'scripts', 'windows', 'create-bootable.ps1');
        }
        const terminal = vscode.window.createTerminal(`USB Flash: ${path.basename(isoPath)}`);
        terminal.show();
        if (options?.dryRun) {
            terminal.sendText('Write-Host "=== DRY RUN MODE ===" -ForegroundColor Yellow');
            terminal.sendText(`Write-Host "Would execute:"`);
            terminal.sendText(`Write-Host "  Script: ${scriptPath}"`);
            terminal.sendText(`Write-Host "  ISO: ${isoPath}"`);
            terminal.sendText(`Write-Host "  Target: ${devicePath}"`);
            terminal.sendText('Write-Host ""');
            terminal.sendText('Write-Host "Operations that would be performed:"');
            terminal.sendText('Write-Host "  1. Mount ISO"');
            terminal.sendText('Write-Host "  2. Clean target disk (diskpart)"');
            terminal.sendText('Write-Host "  3. Create GPT partition"');
            terminal.sendText('Write-Host "  4. Format as FAT32"');
            terminal.sendText('Write-Host "  5. Copy files (robocopy)"');
            terminal.sendText('Write-Host ""');
            terminal.sendText('Write-Host "No changes were made (Dry Run)." -ForegroundColor Green');
            return;
        }
        terminal.sendText('Write-Host "Checking Administrator Privileges..."');
        let command = `& "${scriptPath}" -IsoPath "${isoPath}" -TargetDiskId "${devicePath}"`;
        if (options?.verify) {
            command += ' -Verify';
        }
        terminal.sendText(command);
    }
}
exports.WindowsNativeEngine = WindowsNativeEngine;
//# sourceMappingURL=windows.js.map