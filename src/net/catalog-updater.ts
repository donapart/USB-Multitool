import * as vscode from 'vscode';
import * as https from 'https';
import * as fs from 'fs';
import * as path from 'path';

export interface IsoCatalogEntry {
    name: string;
    category: string;
    url: string;
    checksum: string;
    checksumType: string;
    version?: string;
}

export class IsoCatalogUpdater {
    private catalogUrl = 'https://raw.githubusercontent.com/usb-multitool/iso-catalog/main/catalog.json';
    private _onCatalogUpdated = new vscode.EventEmitter<IsoCatalogEntry[]>();
    public readonly onCatalogUpdated = this._onCatalogUpdated.event;
    
    public async fetchRemoteCatalog(): Promise<IsoCatalogEntry[] | null> {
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
                    } catch {
                        resolve(null);
                    }
                });
            }).on('error', () => resolve(null));
        });
    }
    
    public async updateLocalCatalog(localPath: string): Promise<boolean> {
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
    public async autoUpdate(localPath: string): Promise<void> {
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
                    vscode.window.showInformationMessage(
                        `📦 ISO Catalog updated: ${updates.length} new/updated entries available`,
                        'View Updates'
                    ).then(action => {
                        if (action === 'View Updates') {
                            vscode.commands.executeCommand('usb-multitool.downloadIso');
                        }
                    });
                }
            }
        } catch (e) {
            // Silent fail for auto-update
            console.error('Auto-update failed:', e);
        }
    }

    private loadLocalCatalog(localPath: string): IsoCatalogEntry[] {
        try {
            if (fs.existsSync(localPath)) {
                const content = fs.readFileSync(localPath, 'utf8');
                return JSON.parse(content);
            }
        } catch {
            // Ignore errors
        }
        return [];
    }

    public dispose(): void {
        this._onCatalogUpdated.dispose();
    }

    public async checkForUpdates(localCatalog: IsoCatalogEntry[]): Promise<IsoCatalogEntry[]> {
        const remote = await this.fetchRemoteCatalog();
        if (!remote) return [];
        
        const updates: IsoCatalogEntry[] = [];
        
        for (const remoteEntry of remote) {
            const localEntry = localCatalog.find(l => l.name === remoteEntry.name);
            if (localEntry) {
                // Check if version changed or checksum changed
                if (remoteEntry.version !== localEntry.version || 
                    remoteEntry.checksum !== localEntry.checksum) {
                    updates.push(remoteEntry);
                }
            } else {
                // New entry
                updates.push(remoteEntry);
            }
        }
        
        return updates;
    }
}
