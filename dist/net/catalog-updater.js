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
exports.IsoCatalogUpdater = void 0;
const vscode = __importStar(require("vscode"));
const https = __importStar(require("https"));
const fs = __importStar(require("fs"));
class IsoCatalogUpdater {
    constructor() {
        this.catalogUrl = 'https://raw.githubusercontent.com/usb-multitool/iso-catalog/main/catalog.json';
        this._onCatalogUpdated = new vscode.EventEmitter();
        this.onCatalogUpdated = this._onCatalogUpdated.event;
    }
    async fetchRemoteCatalog() {
        return new Promise((resolve) => {
            https.get(this.catalogUrl, (res) => {
                if (res.statusCode !== 200) {
                    resolve(null);
                    return;
                }
                let data = '';
                res.on('data', chunk => data += chunk);
                res.on('end', () => {
                    try {
                        resolve(JSON.parse(data));
                    }
                    catch {
                        resolve(null);
                    }
                });
            }).on('error', () => resolve(null));
        });
    }
    async updateLocalCatalog(localPath) {
        const remote = await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Updating ISO Catalog...',
            cancellable: false
        }, async () => {
            return await this.fetchRemoteCatalog();
        });
        if (remote) {
            fs.writeFileSync(localPath, JSON.stringify(remote, null, 2));
            this._onCatalogUpdated.fire(remote);
            return true;
        }
        return false;
    }
    /**
     * Auto-update catalog in background (non-blocking)
     */
    async autoUpdate(localPath) {
        try {
            const remote = await this.fetchRemoteCatalog();
            if (remote) {
                const local = this.loadLocalCatalog(localPath);
                const updates = await this.checkForUpdates(local);
                if (updates.length > 0) {
                    // Update local catalog
                    fs.writeFileSync(localPath, JSON.stringify(remote, null, 2));
                    this._onCatalogUpdated.fire(updates);
                    // Show notification
                    vscode.window.showInformationMessage(`📦 ISO Catalog updated: ${updates.length} new/updated entries available`, 'View Updates').then(action => {
                        if (action === 'View Updates') {
                            vscode.commands.executeCommand('usb-multitool.downloadIso');
                        }
                    });
                }
            }
        }
        catch (e) {
            // Silent fail for auto-update
            console.error('Auto-update failed:', e);
        }
    }
    loadLocalCatalog(localPath) {
        try {
            if (fs.existsSync(localPath)) {
                const content = fs.readFileSync(localPath, 'utf8');
                return JSON.parse(content);
            }
        }
        catch {
            // Ignore errors
        }
        return [];
    }
    dispose() {
        this._onCatalogUpdated.dispose();
    }
    async checkForUpdates(localCatalog) {
        const remote = await this.fetchRemoteCatalog();
        if (!remote)
            return [];
        const updates = [];
        for (const remoteEntry of remote) {
            const localEntry = localCatalog.find(l => l.name === remoteEntry.name);
            if (localEntry) {
                // Check if version changed or checksum changed
                if (remoteEntry.version !== localEntry.version ||
                    remoteEntry.checksum !== localEntry.checksum) {
                    updates.push(remoteEntry);
                }
            }
            else {
                // New entry
                updates.push(remoteEntry);
            }
        }
        return updates;
    }
}
exports.IsoCatalogUpdater = IsoCatalogUpdater;
//# sourceMappingURL=catalog-updater.js.map