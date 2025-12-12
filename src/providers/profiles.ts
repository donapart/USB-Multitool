import * as vscode from 'vscode';

export interface Profile {
    name: string;
    source: {
        type: string;
        url: string;
        checksum?: string;
    };
    target?: {
        min_size_gb?: number;
    };
    verify?: boolean;
    notes?: string;
}

export class ProfileItem extends vscode.TreeItem {
    constructor(
        public readonly profile: Profile,
        public readonly filePath: string
    ) {
        super(profile.name, vscode.TreeItemCollapsibleState.None);
        this.description = profile.source.type;
        this.tooltip = profile.notes || profile.name;
        this.contextValue = 'profile';
        this.iconPath = new vscode.ThemeIcon('file-code');
    }
}

export class ProfileProvider implements vscode.TreeDataProvider<ProfileItem> {
    private _onDidChangeTreeData: vscode.EventEmitter<ProfileItem | undefined | null | void> = new vscode.EventEmitter<ProfileItem | undefined | null | void>();
    readonly onDidChangeTreeData: vscode.Event<ProfileItem | undefined | null | void> = this._onDidChangeTreeData.event;

    constructor() {}

    getTreeItem(element: ProfileItem): vscode.TreeItem {
        return element;
    }

    async getChildren(element?: ProfileItem): Promise<ProfileItem[]> {
        if (element) return [];

        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders) return [];

        const items: ProfileItem[] = [];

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
                            const profile = JSON.parse(json) as Profile;
                            items.push(new ProfileItem(profile, fileUri.fsPath));
                        } catch (e) {
                            console.error(`Failed to parse profile ${name}:`, e);
                        }
                    }
                }
            } catch (e) {
                // profiles dir might not exist
            }
        }
        return items;
    }

    refresh(): void {
        this._onDidChangeTreeData.fire();
    }
}
