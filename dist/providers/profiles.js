"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProfileProvider = exports.ProfileItem = void 0;
const vscode = require("vscode");
class ProfileItem extends vscode.TreeItem {
    constructor(profile, filePath) {
        super(profile.name, vscode.TreeItemCollapsibleState.None);
        this.profile = profile;
        this.filePath = filePath;
        this.description = profile.source.type;
        this.tooltip = profile.notes || profile.name;
        this.contextValue = 'profile';
        this.iconPath = new vscode.ThemeIcon('file-code');
    }
}
exports.ProfileItem = ProfileItem;
class ProfileProvider {
    constructor() {
        this._onDidChangeTreeData = new vscode.EventEmitter();
        this.onDidChangeTreeData = this._onDidChangeTreeData.event;
    }
    getTreeItem(element) {
        return element;
    }
    async getChildren(element) {
        if (element)
            return [];
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders)
            return [];
        const items = [];
        for (const folder of workspaceFolders) {
            const profilesUri = vscode.Uri.joinPath(folder.uri, 'profiles');
            try {
                const files = await vscode.workspace.fs.readDirectory(profilesUri);
                for (const [name, type] of files) {
                    if (type === vscode.FileType.File && name.endsWith('.json')) {
                        const fileUri = vscode.Uri.joinPath(profilesUri, name);
                        const content = await vscode.workspace.fs.readFile(fileUri);
                        const json = Buffer.from(content).toString('utf8');
                        try {
                            const profile = JSON.parse(json);
                            items.push(new ProfileItem(profile, fileUri.fsPath));
                        }
                        catch (e) {
                            console.error(`Failed to parse profile ${name}:`, e);
                        }
                    }
                }
            }
            catch (e) {
                // profiles dir might not exist
            }
        }
        return items;
    }
    refresh() {
        this._onDidChangeTreeData.fire();
    }
}
exports.ProfileProvider = ProfileProvider;
//# sourceMappingURL=profiles.js.map