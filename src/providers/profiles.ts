/**
 * USB Multitool - Enhanced Profile Provider
 * CRUD operations for bootkit profiles with apply functionality
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

export interface Profile {
    name: string;
    description?: string;
    source: {
        type: 'local' | 'download';
        path?: string;
        url?: string;
        checksum?: string;
        checksumType?: 'sha256' | 'sha512' | 'md5';
    };
    target: {
        minSizeGB?: number;
        preferredFS?: 'fat32' | 'ntfs' | 'ext4' | 'hidden';
        label?: string;
    };
    steps: ProfileStep[];
    verify: boolean;
    notes?: string;
}

export interface ProfileStep {
    action: 'download' | 'flash' | 'ventoy-init' | 'ventoy-copy' | 'inject' | 'copy';
    params?: Record<string, any>;
}

export class ProfileProvider implements vscode.TreeDataProvider<ProfileItem> {
    private _onDidChangeTreeData: vscode.EventEmitter<ProfileItem | undefined | null | void> = 
        new vscode.EventEmitter<ProfileItem | undefined | null | void>();
    readonly onDidChangeTreeData: vscode.Event<ProfileItem | undefined | null | void> = 
        this._onDidChangeTreeData.event;

    private profilesPath: string;
    private profiles: Map<string, Profile> = new Map();

    constructor(workspaceRoot?: string) {
        // Look for profiles in workspace, extension, or user data
        this.profilesPath = workspaceRoot 
            ? path.join(workspaceRoot, 'profiles')
            : path.join(__dirname, '..', '..', 'profiles');
        
        this.loadProfiles();
    }

    getTreeItem(element: ProfileItem): vscode.TreeItem {
        return element;
    }

    async getChildren(element?: ProfileItem): Promise<ProfileItem[]> {
        if (element) {
            // Show profile details as children
            const profile = this.profiles.get(element.profileId);
            if (!profile) return [];

            return [
                new ProfileItem(
                    `Source: ${profile.source.type}`,
                    'detail',
                    '',
                    profile.source.path || profile.source.url || 'N/A'
                ),
                new ProfileItem(
                    `Steps: ${profile.steps.length}`,
                    'detail',
                    '',
                    profile.steps.map(s => s.action).join(' → ')
                ),
                new ProfileItem(
                    `Verify: ${profile.verify ? 'Yes' : 'No'}`,
                    'detail',
                    ''
                )
            ];
        }

        // Root level: show all profiles
        const items: ProfileItem[] = [];

        for (const [filename, profile] of this.profiles) {
            items.push(new ProfileItem(
                profile.name,
                'profile',
                filename,
                profile.description,
                vscode.TreeItemCollapsibleState.Collapsed
            ));
        }

        if (items.length === 0) {
            items.push(new ProfileItem(
                'No profiles found',
                'empty',
                '',
                'Click + to create one'
            ));
        }

        return items;
    }

    refresh(): void {
        this.loadProfiles();
        this._onDidChangeTreeData.fire();
    }

    private loadProfiles(): void {
        this.profiles.clear();

        if (!fs.existsSync(this.profilesPath)) {
            return;
        }

        try {
            const files = fs.readdirSync(this.profilesPath);
            for (const file of files) {
                if (file.endsWith('.json') || file.endsWith('.yaml') || file.endsWith('.yml')) {
                    try {
                        const filePath = path.join(this.profilesPath, file);
                        const content = fs.readFileSync(filePath, 'utf8');
                        
                        let profile: Profile;
                        if (file.endsWith('.json')) {
                            profile = JSON.parse(content);
                        } else {
                            // Basic YAML parsing (for simple cases)
                            profile = this.parseSimpleYaml(content);
                        }
                        
                        this.profiles.set(file, profile);
                    } catch (e) {
                        console.error(`Failed to parse profile ${file}:`, e);
                    }
                }
            }
        } catch (e) {
            console.error('Failed to load profiles:', e);
        }
    }

    private parseSimpleYaml(content: string): Profile {
        // Very basic YAML parsing for simple profiles
        // In production, use a proper YAML library
        const lines = content.split('\n');
        const profile: any = { steps: [], source: {}, target: {} };
        let currentSection = '';

        for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) continue;

            if (trimmed.endsWith(':') && !trimmed.includes(' ')) {
                currentSection = trimmed.slice(0, -1);
            } else if (trimmed.includes(':')) {
                const [key, ...valueParts] = trimmed.split(':');
                const value = valueParts.join(':').trim().replace(/^["']|["']$/g, '');
                
                if (currentSection === 'source' || currentSection === 'target') {
                    profile[currentSection][key.trim()] = value;
                } else {
                    profile[key.trim()] = value === 'true' ? true : value === 'false' ? false : value;
                }
            }
        }

        return profile as Profile;
    }

    // ==================== CRUD Operations ====================

    async createProfile(): Promise<void> {
        const name = await vscode.window.showInputBox({
            prompt: 'Profile Name',
            placeHolder: 'e.g., My Ubuntu Install'
        });

        if (!name) return;

        const sourceType = await vscode.window.showQuickPick(
            ['Local ISO File', 'Download from URL'],
            { placeHolder: 'Source Type' }
        );

        if (!sourceType) return;

        let sourcePath: string | undefined;
        let sourceUrl: string | undefined;

        if (sourceType === 'Local ISO File') {
            const uri = await vscode.window.showOpenDialog({
                canSelectMany: false,
                filters: { 'Images': ['iso', 'img'] }
            });
            sourcePath = uri?.[0]?.fsPath;
        } else {
            sourceUrl = await vscode.window.showInputBox({
                prompt: 'ISO Download URL',
                placeHolder: 'https://...'
            });
        }

        if (!sourcePath && !sourceUrl) return;

        const profile: Profile = {
            name,
            description: `Created ${new Date().toLocaleDateString()}`,
            source: {
                type: sourceType === 'Local ISO File' ? 'local' : 'download',
                path: sourcePath,
                url: sourceUrl
            },
            target: {
                minSizeGB: 4,
                preferredFS: 'fat32'
            },
            steps: [
                { action: sourceUrl ? 'download' : 'flash' }
            ],
            verify: true
        };

        // Save profile
        const filename = `${name.toLowerCase().replace(/\s+/g, '-')}.json`;
        await this.saveProfile(filename, profile);
        
        vscode.window.showInformationMessage(`✅ Profile "${name}" created!`);
        this.refresh();
    }

    async editProfile(item: ProfileItem): Promise<void> {
        if (item.type !== 'profile' || !item.profileId) return;

        const profile = this.profiles.get(item.profileId);
        if (!profile) return;

        const filePath = path.join(this.profilesPath, item.profileId);
        
        // Open in editor
        const doc = await vscode.workspace.openTextDocument(filePath);
        await vscode.window.showTextDocument(doc);
    }

    async deleteProfile(item: ProfileItem): Promise<void> {
        if (item.type !== 'profile' || !item.profileId) return;

        const confirm = await vscode.window.showWarningMessage(
            `Delete profile "${item.label}"?`,
            { modal: true },
            'Delete'
        );

        if (confirm === 'Delete') {
            const filePath = path.join(this.profilesPath, item.profileId);
            try {
                fs.unlinkSync(filePath);
                vscode.window.showInformationMessage(`Profile deleted`);
                this.refresh();
            } catch (e: any) {
                vscode.window.showErrorMessage(`Failed to delete: ${e.message}`);
            }
        }
    }

    async duplicateProfile(item: ProfileItem): Promise<void> {
        if (item.type !== 'profile' || !item.profileId) return;

        const profile = this.profiles.get(item.profileId);
        if (!profile) return;

        const newName = await vscode.window.showInputBox({
            prompt: 'New Profile Name',
            value: `${profile.name} (Copy)`
        });

        if (!newName) return;

        const newProfile = { ...profile, name: newName };
        const filename = `${newName.toLowerCase().replace(/\s+/g, '-')}.json`;
        
        await this.saveProfile(filename, newProfile);
        vscode.window.showInformationMessage(`✅ Profile duplicated!`);
        this.refresh();
    }

    async applyProfile(item: ProfileItem): Promise<void> {
        if (item.type !== 'profile' || !item.profileId) return;

        const profile = this.profiles.get(item.profileId);
        if (!profile) return;

        // Show what will happen
        const stepsDescription = profile.steps.map(s => `• ${s.action}`).join('\n');
        
        const proceed = await vscode.window.showInformationMessage(
            `Apply profile "${profile.name}"?\n\nSteps:\n${stepsDescription}`,
            { modal: true },
            'Apply'
        );

        if (proceed !== 'Apply') return;

        // Execute profile steps
        vscode.window.showInformationMessage(
            `🚀 Applying profile "${profile.name}"...\n` +
            `Please use the Flash Wizard for full guided experience.`
        );

        // For now, just trigger the flash wizard
        // In a full implementation, this would queue jobs for each step
        vscode.commands.executeCommand('usb-multitool.flashWizard');
    }

    private async saveProfile(filename: string, profile: Profile): Promise<void> {
        if (!fs.existsSync(this.profilesPath)) {
            fs.mkdirSync(this.profilesPath, { recursive: true });
        }

        const filePath = path.join(this.profilesPath, filename);
        fs.writeFileSync(filePath, JSON.stringify(profile, null, 2), 'utf8');
    }

    getProfile(profileId: string): Profile | undefined {
        return this.profiles.get(profileId);
    }

    getAllProfiles(): [string, Profile][] {
        return Array.from(this.profiles.entries());
    }
}

export class ProfileItem extends vscode.TreeItem {
    constructor(
        public readonly label: string,
        public readonly type: 'profile' | 'detail' | 'empty',
        public readonly profileId: string,
        public readonly detail?: string,
        public readonly collapsibleState: vscode.TreeItemCollapsibleState = 
            vscode.TreeItemCollapsibleState.None
    ) {
        super(label, collapsibleState);
        
        this.description = detail;
        this.tooltip = detail;

        switch (type) {
            case 'profile':
                this.iconPath = new vscode.ThemeIcon('file-code');
                this.contextValue = 'profile';
                break;
            case 'detail':
                this.iconPath = new vscode.ThemeIcon('circle-small');
                break;
            case 'empty':
                this.iconPath = new vscode.ThemeIcon('info');
                break;
        }
    }
}
