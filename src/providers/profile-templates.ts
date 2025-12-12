/**
 * USB Multitool - Profile Template Manager
 * Manages predefined profile templates
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { Profile } from './profiles';

export interface ProfileTemplate {
    id: string;
    name: string;
    description: string;
    category: 'linux' | 'windows' | 'virtualization' | 'rescue' | 'other';
    icon?: string;
    profile: Profile;
}

export class ProfileTemplateManager {
    private templates: ProfileTemplate[] = [];
    private templatesPath: string;

    constructor(extensionPath: string) {
        this.templatesPath = path.join(extensionPath, 'profiles', 'templates');
        this.loadTemplates();
    }

    /**
     * Load all templates from the templates directory
     */
    private loadTemplates(): void {
        this.templates = [];

        if (!fs.existsSync(this.templatesPath)) {
            return;
        }

        try {
            const files = fs.readdirSync(this.templatesPath);
            for (const file of files) {
                if (file.endsWith('.json')) {
                    try {
                        const filePath = path.join(this.templatesPath, file);
                        const content = fs.readFileSync(filePath, 'utf8');
                        const profile: Profile = JSON.parse(content);
                        
                        // Determine category from profile
                        const category = this.determineCategory(profile);
                        
                        this.templates.push({
                            id: file.replace('.json', ''),
                            name: profile.name,
                            description: profile.description || '',
                            category,
                            icon: this.getCategoryIcon(category),
                            profile
                        });
                    } catch (e) {
                        console.error(`Failed to load template ${file}:`, e);
                    }
                }
            }
        } catch (e) {
            console.error('Failed to load templates:', e);
        }
    }

    /**
     * Get all templates
     */
    public getAllTemplates(): ProfileTemplate[] {
        return [...this.templates];
    }

    /**
     * Get templates by category
     */
    public getTemplatesByCategory(category: ProfileTemplate['category']): ProfileTemplate[] {
        return this.templates.filter(t => t.category === category);
    }

    /**
     * Get template by ID
     */
    public getTemplate(id: string): ProfileTemplate | undefined {
        return this.templates.find(t => t.id === id);
    }

    /**
     * Create a profile from a template
     */
    public async createFromTemplate(templateId: string, workspaceRoot?: string): Promise<string | undefined> {
        const template = this.getTemplate(templateId);
        if (!template) {
            vscode.window.showErrorMessage(`Template not found: ${templateId}`);
            return undefined;
        }

        // Ask for profile name
        const name = await vscode.window.showInputBox({
            prompt: 'Profile Name',
            value: template.profile.name,
            placeHolder: template.profile.name
        });

        if (!name) return undefined;

        // Determine save location
        const profilesDir = workspaceRoot 
            ? path.join(workspaceRoot, 'profiles')
            : path.join(this.templatesPath, '..');

        if (!fs.existsSync(profilesDir)) {
            fs.mkdirSync(profilesDir, { recursive: true });
        }

        // Create profile from template
        const profile: Profile = {
            ...template.profile,
            name
        };

        // Save profile
        const filename = `${name.toLowerCase().replace(/\s+/g, '-')}.json`;
        const filePath = path.join(profilesDir, filename);
        
        fs.writeFileSync(filePath, JSON.stringify(profile, null, 2), 'utf8');
        
        vscode.window.showInformationMessage(`✅ Profile "${name}" created from template!`);
        
        return filePath;
    }

    /**
     * Show template gallery
     */
    public async showGallery(): Promise<ProfileTemplate | undefined> {
        const categories: ProfileTemplate['category'][] = ['linux', 'windows', 'virtualization', 'rescue', 'other'];
        
        const items = this.templates.map(t => ({
            label: `$(file-code) ${t.name}`,
            description: t.description,
            detail: `Category: ${t.category}`,
            template: t
        }));

        if (items.length === 0) {
            vscode.window.showInformationMessage('No templates available');
            return undefined;
        }

        const selected = await vscode.window.showQuickPick(items, {
            placeHolder: 'Select a template to create a profile from'
        });

        return selected?.template;
    }

    private determineCategory(profile: Profile): ProfileTemplate['category'] {
        const name = profile.name.toLowerCase();
        const description = (profile.description || '').toLowerCase();
        const combined = `${name} ${description}`;

        if (combined.includes('windows') || combined.includes('win')) {
            return 'windows';
        }
        if (combined.includes('proxmox') || combined.includes('esxi') || combined.includes('xen')) {
            return 'virtualization';
        }
        if (combined.includes('rescue') || combined.includes('gparted') || combined.includes('clonezilla')) {
            return 'rescue';
        }
        if (combined.includes('ubuntu') || combined.includes('debian') || combined.includes('linux')) {
            return 'linux';
        }
        return 'other';
    }

    private getCategoryIcon(category: ProfileTemplate['category']): string {
        const icons: Record<ProfileTemplate['category'], string> = {
            linux: '$(device-desktop)',
            windows: '$(window)',
            virtualization: '$(server)',
            rescue: '$(tools)',
            other: '$(file-code)'
        };
        return icons[category];
    }

    /**
     * Refresh templates
     */
    public refresh(): void {
        this.loadTemplates();
    }
}
