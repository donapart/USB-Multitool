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
exports.LinuxDDEngine = void 0;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
class LinuxDDEngine {
    async flash(isoPath, devicePath, options) {
        const terminal = vscode.window.createTerminal(`USB Flash: ${path.basename(isoPath)}`);
        terminal.show();
        if (options?.dryRun) {
            // Dry Run: Show what would happen
            const stat = fs.statSync(isoPath);
            terminal.sendText(`echo "=== DRY RUN MODE ==="`);
            terminal.sendText(`echo "Would execute:"`);
            terminal.sendText(`echo "  sudo dd if=\\"${isoPath}\\" of=\\"${devicePath}\\" bs=4M status=progress oflag=sync"`);
            terminal.sendText(`echo ""`);
            terminal.sendText(`echo "Source: ${isoPath}"`);
            terminal.sendText(`echo "Size: ${(stat.size / 1024 / 1024).toFixed(2)} MB"`);
            terminal.sendText(`echo "Target: ${devicePath}"`);
            terminal.sendText(`echo ""`);
            terminal.sendText(`echo "No changes were made (Dry Run)."`);
            return;
        }
        // Real Flash
        const command = `sudo dd if="${isoPath}" of="${devicePath}" bs=4M status=progress oflag=sync`;
        terminal.sendText(`echo "Starting Flash Process..."`);
        terminal.sendText(command);
        if (options?.verify) {
            // After dd, run a verification (read back and compare)
            // This is tricky in terminal mode. We'll add a follow-up hash check.
            const stat = fs.statSync(isoPath);
            terminal.sendText(`echo ""`);
            terminal.sendText(`echo "Verifying write (comparing ${stat.size} bytes)..."`);
            terminal.sendText(`SOURCE_HASH=$(head -c ${stat.size} "${isoPath}" | sha256sum | cut -d ' ' -f1)`);
            terminal.sendText(`DEST_HASH=$(sudo head -c ${stat.size} "${devicePath}" | sha256sum | cut -d ' ' -f1)`);
            terminal.sendText(`echo "Source Hash: $SOURCE_HASH"`);
            terminal.sendText(`echo "Device Hash: $DEST_HASH"`);
            terminal.sendText(`if [ "$SOURCE_HASH" = "$DEST_HASH" ]; then echo "✓ VERIFICATION PASSED"; else echo "✗ VERIFICATION FAILED!"; fi`);
        }
    }
}
exports.LinuxDDEngine = LinuxDDEngine;
//# sourceMappingURL=linux.dd.js.map