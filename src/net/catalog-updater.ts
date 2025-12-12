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
            return true;
        }
        return false;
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
