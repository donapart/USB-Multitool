"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IsoCatalogUpdater = void 0;
const vscode = require("vscode");
const https = require("https");
const fs = require("fs");
class IsoCatalogUpdater {
    constructor() {
        this.catalogUrl = 'https://raw.githubusercontent.com/usb-multitool/iso-catalog/main/catalog.json';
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
            return true;
        }
        return false;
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