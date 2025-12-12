/**
 * USB Multitool - Enhanced Flash Wizard
 * 5-Step Webview Wizard with Safety Plan, Progress, and Cancel support
 */

import * as vscode from 'vscode';
import * as path from 'path';
import { DiskInfo } from '../utils/system';
import { ExecutionPlan, ExecutionStep, JobProgress } from '../core/types';
import { EnhancedSafetyGuard } from '../core/safety/guard';
import { PlanBuilder } from '../core/safety/plan-builder';
import { ElevationChecker } from '../core/safety/elevation';

export interface WizardState {
    step: number;
    imagePath?: string;
    imageHash?: string;
    selectedDevice?: DiskInfo;
    options: {
        verify: boolean;
        eject: boolean;
        dryRun: boolean;
        label?: string;
    };
    plan?: ExecutionPlan;
    confirmationCode?: string;
    userConfirmation?: string;
    
    // Progress
    isRunning: boolean;
    progress: JobProgress;
    logs: string[];
    canCancel: boolean;
}

export interface WizardCallbacks {
    onFlash: (device: DiskInfo, imagePath: string, options: WizardState['options']) => Promise<string>; // Returns jobId
    onCancel: (jobId: string) => Promise<void>;
    onRefreshDevices: () => Promise<DiskInfo[]>;
}

export class EnhancedFlashWizardPanel {
    public static currentPanel: EnhancedFlashWizardPanel | undefined;
    private readonly _panel: vscode.WebviewPanel;
    private _disposables: vscode.Disposable[] = [];
    
    private state: WizardState;
    private devices: DiskInfo[];
    private currentJobId?: string;
    
    private safetyGuard: EnhancedSafetyGuard;
    private planBuilder: PlanBuilder;

    public static createOrShow(
        extensionUri: vscode.Uri,
        devices: DiskInfo[],
        callbacks: WizardCallbacks,
        safetyGuard: EnhancedSafetyGuard,
        planBuilder: PlanBuilder
    ): EnhancedFlashWizardPanel {
        const column = vscode.window.activeTextEditor?.viewColumn;

        if (EnhancedFlashWizardPanel.currentPanel) {
            EnhancedFlashWizardPanel.currentPanel._panel.reveal(column);
            EnhancedFlashWizardPanel.currentPanel.updateDevices(devices);
            return EnhancedFlashWizardPanel.currentPanel;
        }

        const panel = vscode.window.createWebviewPanel(
            'enhancedFlashWizard',
            '🔥 Flash Wizard',
            column || vscode.ViewColumn.One,
            {
                enableScripts: true,
                retainContextWhenHidden: true,
                localResourceRoots: [extensionUri]
            }
        );

        EnhancedFlashWizardPanel.currentPanel = new EnhancedFlashWizardPanel(
            panel, extensionUri, devices, callbacks, safetyGuard, planBuilder
        );
        
        return EnhancedFlashWizardPanel.currentPanel;
    }

    private constructor(
        panel: vscode.WebviewPanel,
        private extensionUri: vscode.Uri,
        devices: DiskInfo[],
        private callbacks: WizardCallbacks,
        safetyGuard: EnhancedSafetyGuard,
        planBuilder: PlanBuilder
    ) {
        this._panel = panel;
        this.devices = devices;
        this.safetyGuard = safetyGuard;
        this.planBuilder = planBuilder;
        
        // Initialize state
        this.state = {
            step: 1,
            options: {
                verify: vscode.workspace.getConfiguration('usbMultitool').get('verifyAfterFlash', false),
                eject: vscode.workspace.getConfiguration('usbMultitool').get('ejectAfterFlash', true),
                dryRun: false
            },
            isRunning: false,
            progress: { percent: 0 },
            logs: [],
            canCancel: false
        };

        this._panel.webview.html = this._getHtmlContent();
        this._panel.onDidDispose(() => this.dispose(), null, this._disposables);

        this._setupMessageHandler();
    }

    private _setupMessageHandler(): void {
        this._panel.webview.onDidReceiveMessage(
            async (message) => {
                switch (message.command) {
                    case 'selectImage':
                        await this._handleSelectImage();
                        break;
                        
                    case 'selectDevice':
                        this._handleSelectDevice(message.deviceId);
                        break;
                        
                    case 'updateOptions':
                        this.state.options = { ...this.state.options, ...message.options };
                        this._updatePlan();
                        break;
                        
                    case 'nextStep':
                        this._handleNextStep();
                        break;
                        
                    case 'prevStep':
                        if (this.state.step > 1) {
                            this.state.step--;
                            this._updateWebview();
                        }
                        break;
                        
                    case 'confirmCode':
                        this.state.userConfirmation = message.code;
                        break;
                        
                    case 'startFlash':
                        await this._handleStartFlash();
                        break;
                        
                    case 'cancelFlash':
                        await this._handleCancel();
                        break;
                        
                    case 'refreshDevices':
                        await this._handleRefreshDevices();
                        break;
                        
                    case 'close':
                        this._panel.dispose();
                        break;
                }
            },
            null,
            this._disposables
        );
    }

    private async _handleSelectImage(): Promise<void> {
        const uri = await vscode.window.showOpenDialog({
            canSelectMany: false,
            openLabel: 'Select ISO/Image',
            filters: { 
                'Disk Images': ['iso', 'img', 'bin', 'raw'],
                'All Files': ['*']
            }
        });
        
        if (uri && uri[0]) {
            this.state.imagePath = uri[0].fsPath;
            this._updateWebview();
        }
    }

    private _handleSelectDevice(deviceId: string): void {
        const device = this.devices.find(d => d.id === deviceId);
        if (device) {
            this.state.selectedDevice = device;
            
            // Generate confirmation code
            this.state.confirmationCode = this.safetyGuard.generateConfirmationCode(device);
            
            this._updatePlan();
            this._updateWebview();
        }
    }

    private _handleNextStep(): void {
        // Validate current step before proceeding
        switch (this.state.step) {
            case 1: // Image selection
                if (!this.state.imagePath) {
                    vscode.window.showWarningMessage('Please select an image file');
                    return;
                }
                break;
                
            case 2: // Device selection
                if (!this.state.selectedDevice) {
                    vscode.window.showWarningMessage('Please select a target device');
                    return;
                }
                // Safety check
                const safetyResult = this.safetyGuard.check(this.state.selectedDevice, 'flash');
                if (safetyResult.blocked) {
                    vscode.window.showErrorMessage(`🛑 BLOCKED: ${safetyResult.reason}`);
                    return;
                }
                if (safetyResult.warnings.length > 0) {
                    // Show warnings but allow proceeding
                    this.state.logs.push(`⚠️ Warnings: ${safetyResult.warnings.join(', ')}`);
                }
                break;
                
            case 3: // Options
                // Always valid
                break;
                
            case 4: // Plan & Confirm
                if (!this.state.options.dryRun) {
                    // Validate confirmation code
                    if (!this.state.userConfirmation || 
                        this.state.userConfirmation.toUpperCase() !== this.state.confirmationCode) {
                        vscode.window.showErrorMessage(
                            `Confirmation code mismatch. Please type "${this.state.confirmationCode}" exactly.`
                        );
                        return;
                    }
                }
                break;
        }

        if (this.state.step < 5) {
            this.state.step++;
            this._updateWebview();
        }
    }

    private _updatePlan(): void {
        if (this.state.selectedDevice && this.state.imagePath) {
            this.state.plan = this.planBuilder.buildPlan(
                'flash',
                this.state.selectedDevice,
                {
                    imagePath: this.state.imagePath,
                    verify: this.state.options.verify,
                    dryRun: this.state.options.dryRun,
                    ejectAfter: this.state.options.eject,
                    label: this.state.options.label
                }
            );
        }
    }

    private async _handleStartFlash(): Promise<void> {
        if (!this.state.selectedDevice || !this.state.imagePath) return;

        this.state.isRunning = true;
        this.state.canCancel = true;
        this.state.progress = { percent: 0, currentStep: 'Starting...' };
        this.state.logs = ['🚀 Starting flash operation...'];
        this._updateWebview();

        try {
            this.currentJobId = await this.callbacks.onFlash(
                this.state.selectedDevice,
                this.state.imagePath,
                this.state.options
            );
            
            this.state.logs.push(`📝 Job ID: ${this.currentJobId}`);
            this._updateWebview();
        } catch (e: any) {
            this.state.isRunning = false;
            this.state.canCancel = false;
            this.state.logs.push(`❌ Error: ${e.message}`);
            this._updateWebview();
        }
    }

    private async _handleCancel(): Promise<void> {
        if (this.currentJobId) {
            await this.callbacks.onCancel(this.currentJobId);
            this.state.logs.push('⚠️ Cancellation requested...');
            this.state.canCancel = false;
            this._updateWebview();
        }
    }

    private async _handleRefreshDevices(): Promise<void> {
        this.devices = await this.callbacks.onRefreshDevices();
        this._updateWebview();
    }

    public updateProgress(progress: JobProgress): void {
        this.state.progress = progress;
        if (progress.currentStep) {
            this.state.logs.push(`📍 ${progress.currentStep}`);
        }
        this._updateWebview();
    }

    public addLog(message: string): void {
        this.state.logs.push(message);
        // Keep last 100 logs
        if (this.state.logs.length > 100) {
            this.state.logs = this.state.logs.slice(-100);
        }
        this._updateWebview();
    }

    public completeOperation(success: boolean, message: string): void {
        this.state.isRunning = false;
        this.state.canCancel = false;
        this.state.progress.percent = 100;
        this.state.logs.push(success ? `✅ ${message}` : `❌ ${message}`);
        this._updateWebview();
    }

    public updateDevices(devices: DiskInfo[]): void {
        this.devices = devices;
        this._updateWebview();
    }

    private _updateWebview(): void {
        this._panel.webview.postMessage({
            command: 'updateState',
            state: this.state,
            devices: this.devices.map(d => ({
                id: d.id,
                name: d.name,
                model: d.model,
                size: d.size,
                sizeFormatted: this._formatSize(d.size),
                mountpoint: d.mountpoint,
                busType: d.busType,
                isSafe: this.safetyGuard.isSafe(d)
            }))
        });
    }

    private _formatSize(bytes: number): string {
        const units = ['B', 'KB', 'MB', 'GB', 'TB'];
        let i = 0;
        let size = bytes;
        while (size >= 1024 && i < units.length - 1) {
            size /= 1024;
            i++;
        }
        return `${size.toFixed(1)} ${units[i]}`;
    }

    public dispose(): void {
        EnhancedFlashWizardPanel.currentPanel = undefined;
        this._panel.dispose();
        while (this._disposables.length) {
            const x = this._disposables.pop();
            if (x) x.dispose();
        }
    }

    private _getHtmlContent(): string {
        const nonce = this._getNonce();
        
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
    <title>Flash Wizard</title>
    <style>
        :root {
            --bg-primary: #1e1e1e;
            --bg-secondary: #252526;
            --bg-tertiary: #2d2d30;
            --accent: #0078d4;
            --accent-hover: #1a8cff;
            --text-primary: #cccccc;
            --text-secondary: #808080;
            --text-muted: #6e6e6e;
            --border: #3c3c3c;
            --danger: #f14c4c;
            --danger-bg: rgba(241, 76, 76, 0.1);
            --warning: #cca700;
            --warning-bg: rgba(204, 167, 0, 0.1);
            --success: #4ec9b0;
            --success-bg: rgba(78, 201, 176, 0.1);
        }
        
        * { box-sizing: border-box; margin: 0; padding: 0; }
        
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: var(--bg-primary);
            color: var(--text-primary);
            min-height: 100vh;
            padding: 24px;
        }
        
        .wizard {
            max-width: 800px;
            margin: 0 auto;
        }
        
        /* Header */
        .header {
            display: flex;
            align-items: center;
            gap: 12px;
            margin-bottom: 32px;
        }
        
        .header h1 {
            font-size: 28px;
            font-weight: 600;
            background: linear-gradient(135deg, #0078d4, #00b4d8);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
        }
        
        /* Stepper */
        .stepper {
            display: flex;
            justify-content: space-between;
            margin-bottom: 32px;
            position: relative;
        }
        
        .stepper::before {
            content: '';
            position: absolute;
            top: 20px;
            left: 10%;
            right: 10%;
            height: 2px;
            background: var(--border);
            z-index: 0;
        }
        
        .step-indicator {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 8px;
            z-index: 1;
        }
        
        .step-circle {
            width: 40px;
            height: 40px;
            border-radius: 50%;
            background: var(--bg-tertiary);
            border: 2px solid var(--border);
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: 600;
            font-size: 14px;
            transition: all 0.3s ease;
        }
        
        .step-indicator.active .step-circle {
            background: var(--accent);
            border-color: var(--accent);
            color: white;
        }
        
        .step-indicator.completed .step-circle {
            background: var(--success);
            border-color: var(--success);
            color: white;
        }
        
        .step-label {
            font-size: 12px;
            color: var(--text-secondary);
            text-align: center;
        }
        
        .step-indicator.active .step-label {
            color: var(--text-primary);
            font-weight: 500;
        }
        
        /* Content Card */
        .content-card {
            background: var(--bg-secondary);
            border: 1px solid var(--border);
            border-radius: 12px;
            padding: 24px;
            margin-bottom: 24px;
        }
        
        .card-title {
            font-size: 18px;
            font-weight: 600;
            margin-bottom: 16px;
            display: flex;
            align-items: center;
            gap: 10px;
        }
        
        /* Form Elements */
        .form-group {
            margin-bottom: 20px;
        }
        
        label {
            display: block;
            font-size: 13px;
            color: var(--text-secondary);
            margin-bottom: 8px;
        }
        
        input[type="text"], select {
            width: 100%;
            padding: 12px 14px;
            background: var(--bg-primary);
            border: 1px solid var(--border);
            border-radius: 6px;
            color: var(--text-primary);
            font-size: 14px;
            transition: border-color 0.2s;
        }
        
        input:focus, select:focus {
            outline: none;
            border-color: var(--accent);
        }
        
        .file-input {
            display: flex;
            gap: 10px;
        }
        
        .file-input input {
            flex: 1;
        }
        
        /* Buttons */
        button {
            padding: 10px 20px;
            border: none;
            border-radius: 6px;
            font-size: 14px;
            font-weight: 500;
            cursor: pointer;
            transition: all 0.2s;
            display: inline-flex;
            align-items: center;
            gap: 8px;
        }
        
        .btn-primary {
            background: var(--accent);
            color: white;
        }
        
        .btn-primary:hover {
            background: var(--accent-hover);
        }
        
        .btn-secondary {
            background: var(--bg-tertiary);
            color: var(--text-primary);
            border: 1px solid var(--border);
        }
        
        .btn-secondary:hover {
            background: var(--border);
        }
        
        .btn-danger {
            background: var(--danger);
            color: white;
        }
        
        .btn-danger:hover {
            background: #ff6b6b;
        }
        
        .btn:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }
        
        /* Device List */
        .device-list {
            display: flex;
            flex-direction: column;
            gap: 10px;
        }
        
        .device-item {
            padding: 16px;
            background: var(--bg-primary);
            border: 2px solid var(--border);
            border-radius: 8px;
            cursor: pointer;
            transition: all 0.2s;
        }
        
        .device-item:hover {
            border-color: var(--accent);
        }
        
        .device-item.selected {
            border-color: var(--accent);
            background: rgba(0, 120, 212, 0.1);
        }
        
        .device-item.unsafe {
            opacity: 0.5;
            cursor: not-allowed;
            border-color: var(--danger);
        }
        
        .device-name {
            font-weight: 600;
            margin-bottom: 4px;
        }
        
        .device-info {
            font-size: 12px;
            color: var(--text-secondary);
        }
        
        /* Options */
        .options-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 16px;
        }
        
        .option-item {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 12px;
            background: var(--bg-primary);
            border-radius: 6px;
        }
        
        .option-item input[type="checkbox"] {
            width: 18px;
            height: 18px;
            accent-color: var(--accent);
        }
        
        /* Plan Display */
        .plan-steps {
            background: var(--bg-primary);
            border-radius: 8px;
            padding: 16px;
        }
        
        .plan-step {
            display: flex;
            align-items: flex-start;
            gap: 12px;
            padding: 10px 0;
            border-bottom: 1px solid var(--border);
        }
        
        .plan-step:last-child {
            border-bottom: none;
        }
        
        .step-icon {
            width: 24px;
            height: 24px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 12px;
            flex-shrink: 0;
        }
        
        .step-icon.destructive {
            background: var(--danger-bg);
            color: var(--danger);
        }
        
        .step-icon.safe {
            background: var(--success-bg);
            color: var(--success);
        }
        
        /* Warnings */
        .warnings {
            background: var(--warning-bg);
            border: 1px solid var(--warning);
            border-radius: 8px;
            padding: 16px;
            margin: 16px 0;
        }
        
        .warning-item {
            display: flex;
            align-items: flex-start;
            gap: 8px;
            margin-bottom: 8px;
        }
        
        .warning-item:last-child {
            margin-bottom: 0;
        }
        
        /* Confirmation */
        .confirmation-box {
            background: var(--danger-bg);
            border: 2px solid var(--danger);
            border-radius: 8px;
            padding: 20px;
            margin-top: 20px;
        }
        
        .confirmation-code {
            font-family: 'Courier New', monospace;
            font-size: 24px;
            font-weight: bold;
            color: var(--danger);
            letter-spacing: 4px;
            text-align: center;
            padding: 10px;
            background: var(--bg-primary);
            border-radius: 4px;
            margin: 12px 0;
        }
        
        /* Progress */
        .progress-container {
            margin: 20px 0;
        }
        
        .progress-bar {
            height: 8px;
            background: var(--border);
            border-radius: 4px;
            overflow: hidden;
        }
        
        .progress-fill {
            height: 100%;
            background: linear-gradient(90deg, var(--accent), var(--success));
            border-radius: 4px;
            transition: width 0.3s ease;
        }
        
        .progress-text {
            display: flex;
            justify-content: space-between;
            margin-top: 8px;
            font-size: 13px;
            color: var(--text-secondary);
        }
        
        /* Logs */
        .logs-container {
            background: var(--bg-primary);
            border-radius: 8px;
            padding: 16px;
            max-height: 200px;
            overflow-y: auto;
            font-family: 'Courier New', monospace;
            font-size: 12px;
        }
        
        .log-entry {
            padding: 4px 0;
            border-bottom: 1px solid var(--border);
        }
        
        /* Actions */
        .actions {
            display: flex;
            justify-content: space-between;
            margin-top: 24px;
        }
        
        .actions-left, .actions-right {
            display: flex;
            gap: 10px;
        }
        
        /* Hidden steps */
        .step-content {
            display: none;
        }
        
        .step-content.active {
            display: block;
        }
        
        /* Animations */
        @keyframes pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.5; }
        }
        
        .running .progress-fill {
            animation: pulse 1.5s infinite;
        }
    </style>
</head>
<body>
    <div class="wizard">
        <div class="header">
            <span style="font-size: 32px;">🔥</span>
            <h1>Flash Wizard</h1>
        </div>
        
        <!-- Stepper -->
        <div class="stepper">
            <div class="step-indicator" data-step="1">
                <div class="step-circle">1</div>
                <div class="step-label">Select Image</div>
            </div>
            <div class="step-indicator" data-step="2">
                <div class="step-circle">2</div>
                <div class="step-label">Select Device</div>
            </div>
            <div class="step-indicator" data-step="3">
                <div class="step-circle">3</div>
                <div class="step-label">Options</div>
            </div>
            <div class="step-indicator" data-step="4">
                <div class="step-circle">4</div>
                <div class="step-label">Confirm</div>
            </div>
            <div class="step-indicator" data-step="5">
                <div class="step-circle">5</div>
                <div class="step-label">Flash</div>
            </div>
        </div>
        
        <!-- Step 1: Select Image -->
        <div class="step-content" data-step="1">
            <div class="content-card">
                <div class="card-title">📀 Select Image File</div>
                <div class="form-group">
                    <label>ISO or IMG file to write</label>
                    <div class="file-input">
                        <input type="text" id="imagePath" placeholder="No file selected" readonly>
                        <button class="btn-secondary" id="browseBtn">Browse...</button>
                    </div>
                </div>
                <div class="form-group">
                    <label>Expected SHA256 Hash (optional)</label>
                    <input type="text" id="imageHash" placeholder="e.g., a1b2c3d4...">
                </div>
            </div>
        </div>
        
        <!-- Step 2: Select Device -->
        <div class="step-content" data-step="2">
            <div class="content-card">
                <div class="card-title">
                    <span>🔌 Select Target Device</span>
                    <button class="btn-secondary" id="refreshBtn" style="margin-left: auto; font-size: 12px;">
                        🔄 Refresh
                    </button>
                </div>
                <div class="device-list" id="deviceList">
                    <!-- Devices will be populated here -->
                </div>
            </div>
        </div>
        
        <!-- Step 3: Options -->
        <div class="step-content" data-step="3">
            <div class="content-card">
                <div class="card-title">⚙️ Flash Options</div>
                <div class="options-grid">
                    <label class="option-item">
                        <input type="checkbox" id="optVerify">
                        <div>
                            <div>Verify after write</div>
                            <small style="color: var(--text-muted);">Slower but ensures data integrity</small>
                        </div>
                    </label>
                    <label class="option-item">
                        <input type="checkbox" id="optEject" checked>
                        <div>
                            <div>Eject after completion</div>
                            <small style="color: var(--text-muted);">Safely remove device when done</small>
                        </div>
                    </label>
                    <label class="option-item">
                        <input type="checkbox" id="optDryRun">
                        <div>
                            <div>🔍 Dry Run Mode</div>
                            <small style="color: var(--text-muted);">Preview without writing</small>
                        </div>
                    </label>
                    <div class="option-item">
                        <div style="width: 100%;">
                            <label style="margin-bottom: 4px;">Volume Label</label>
                            <input type="text" id="optLabel" placeholder="Optional" style="font-size: 13px;">
                        </div>
                    </div>
                </div>
            </div>
        </div>
        
        <!-- Step 4: Plan & Confirm -->
        <div class="step-content" data-step="4">
            <div class="content-card">
                <div class="card-title">📋 Execution Plan</div>
                <div class="plan-steps" id="planSteps">
                    <!-- Plan steps will be populated here -->
                </div>
                
                <div class="warnings" id="warnings" style="display: none;">
                    <!-- Warnings will be populated here -->
                </div>
                
                <div class="confirmation-box" id="confirmationBox">
                    <div style="font-weight: 600; margin-bottom: 8px;">⚠️ TYPE TO CONFIRM</div>
                    <div style="font-size: 13px; color: var(--text-secondary);">
                        To proceed, type the confirmation code below exactly:
                    </div>
                    <div class="confirmation-code" id="confirmCode">----</div>
                    <input type="text" id="confirmInput" placeholder="Enter code" 
                           style="text-align: center; font-size: 18px; letter-spacing: 2px;">
                </div>
            </div>
        </div>
        
        <!-- Step 5: Progress -->
        <div class="step-content" data-step="5">
            <div class="content-card">
                <div class="card-title">🚀 Flashing in Progress</div>
                <div class="progress-container" id="progressContainer">
                    <div class="progress-bar">
                        <div class="progress-fill" id="progressFill" style="width: 0%"></div>
                    </div>
                    <div class="progress-text">
                        <span id="progressStep">Starting...</span>
                        <span id="progressPercent">0%</span>
                    </div>
                </div>
                
                <div class="card-title" style="margin-top: 20px;">📜 Operation Log</div>
                <div class="logs-container" id="logsContainer">
                    <!-- Logs will be populated here -->
                </div>
            </div>
        </div>
        
        <!-- Navigation -->
        <div class="actions">
            <div class="actions-left">
                <button class="btn-secondary" id="prevBtn">← Back</button>
            </div>
            <div class="actions-right">
                <button class="btn-secondary" id="cancelBtn" style="display: none;">Cancel</button>
                <button class="btn-primary" id="nextBtn">Next →</button>
                <button class="btn-danger" id="flashBtn" style="display: none;">🔥 Flash Now</button>
            </div>
        </div>
    </div>
    
    <script nonce="${nonce}">
        const vscode = acquireVsCodeApi();
        
        let state = {
            step: 1,
            imagePath: null,
            selectedDevice: null,
            options: { verify: false, eject: true, dryRun: false },
            confirmationCode: '----',
            isRunning: false,
            progress: { percent: 0 },
            logs: []
        };
        let devices = [];
        
        // DOM Elements
        const stepIndicators = document.querySelectorAll('.step-indicator');
        const stepContents = document.querySelectorAll('.step-content');
        const prevBtn = document.getElementById('prevBtn');
        const nextBtn = document.getElementById('nextBtn');
        const flashBtn = document.getElementById('flashBtn');
        const cancelBtn = document.getElementById('cancelBtn');
        
        // Event Listeners
        document.getElementById('browseBtn').addEventListener('click', () => {
            vscode.postMessage({ command: 'selectImage' });
        });
        
        document.getElementById('refreshBtn').addEventListener('click', () => {
            vscode.postMessage({ command: 'refreshDevices' });
        });
        
        prevBtn.addEventListener('click', () => {
            vscode.postMessage({ command: 'prevStep' });
        });
        
        nextBtn.addEventListener('click', () => {
            vscode.postMessage({ command: 'nextStep' });
        });
        
        flashBtn.addEventListener('click', () => {
            vscode.postMessage({ command: 'startFlash' });
        });
        
        cancelBtn.addEventListener('click', () => {
            vscode.postMessage({ command: 'cancelFlash' });
        });
        
        // Options
        ['optVerify', 'optEject', 'optDryRun'].forEach(id => {
            document.getElementById(id).addEventListener('change', () => {
                vscode.postMessage({ 
                    command: 'updateOptions',
                    options: {
                        verify: document.getElementById('optVerify').checked,
                        eject: document.getElementById('optEject').checked,
                        dryRun: document.getElementById('optDryRun').checked,
                        label: document.getElementById('optLabel').value || undefined
                    }
                });
            });
        });
        
        document.getElementById('confirmInput').addEventListener('input', (e) => {
            vscode.postMessage({ command: 'confirmCode', code: e.target.value });
        });
        
        // Message Handler
        window.addEventListener('message', event => {
            const message = event.data;
            
            if (message.command === 'updateState') {
                state = message.state;
                devices = message.devices;
                render();
            }
        });
        
        function render() {
            // Update stepper
            stepIndicators.forEach((indicator, index) => {
                const stepNum = index + 1;
                indicator.classList.remove('active', 'completed');
                if (stepNum === state.step) {
                    indicator.classList.add('active');
                } else if (stepNum < state.step) {
                    indicator.classList.add('completed');
                    indicator.querySelector('.step-circle').textContent = '✓';
                } else {
                    indicator.querySelector('.step-circle').textContent = stepNum;
                }
            });
            
            // Show active step
            stepContents.forEach(content => {
                const stepNum = parseInt(content.dataset.step);
                content.classList.toggle('active', stepNum === state.step);
            });
            
            // Update navigation
            prevBtn.style.display = state.step > 1 && !state.isRunning ? 'block' : 'none';
            nextBtn.style.display = state.step < 4 ? 'block' : 'none';
            flashBtn.style.display = state.step === 4 && !state.isRunning ? 'block' : 'none';
            cancelBtn.style.display = state.isRunning && state.canCancel ? 'block' : 'none';
            
            // Step-specific rendering
            if (state.imagePath) {
                document.getElementById('imagePath').value = state.imagePath;
            }
            
            // Render devices
            const deviceList = document.getElementById('deviceList');
            deviceList.innerHTML = devices.map(d => \`
                <div class="device-item \${d.id === state.selectedDevice?.id ? 'selected' : ''} \${!d.isSafe ? 'unsafe' : ''}"
                     onclick="\${d.isSafe ? \`selectDevice('\${d.id}')\` : ''}">
                    <div class="device-name">\${d.name}</div>
                    <div class="device-info">
                        \${d.id} • \${d.sizeFormatted} • \${d.busType || 'Unknown bus'}
                        \${d.mountpoint ? \` • Mounted: \${d.mountpoint}\` : ''}
                        \${!d.isSafe ? ' • ⚠️ BLOCKED' : ''}
                    </div>
                </div>
            \`).join('');
            
            // Render plan
            if (state.plan) {
                const planSteps = document.getElementById('planSteps');
                planSteps.innerHTML = state.plan.steps.map(s => \`
                    <div class="plan-step">
                        <div class="step-icon \${s.destructive ? 'destructive' : 'safe'}">
                            \${s.destructive ? '⚠️' : '✓'}
                        </div>
                        <div>
                            <div>\${s.description}</div>
                            <div style="font-size: 11px; color: var(--text-muted); margin-top: 4px;">
                                \${s.command || ''} • \${s.estimatedDuration || ''}
                            </div>
                        </div>
                    </div>
                \`).join('');
                
                // Warnings
                const warningsEl = document.getElementById('warnings');
                if (state.plan.warnings.length > 0) {
                    warningsEl.style.display = 'block';
                    warningsEl.innerHTML = state.plan.warnings.map(w => \`
                        <div class="warning-item">⚠️ \${w}</div>
                    \`).join('');
                } else {
                    warningsEl.style.display = 'none';
                }
            }
            
            // Confirmation
            document.getElementById('confirmCode').textContent = state.confirmationCode || '----';
            document.getElementById('confirmationBox').style.display = 
                state.options.dryRun ? 'none' : 'block';
            
            // Progress
            document.getElementById('progressFill').style.width = \`\${state.progress.percent}%\`;
            document.getElementById('progressPercent').textContent = \`\${state.progress.percent}%\`;
            document.getElementById('progressStep').textContent = state.progress.currentStep || 'Starting...';
            document.getElementById('progressContainer').classList.toggle('running', state.isRunning);
            
            // Logs
            const logsContainer = document.getElementById('logsContainer');
            logsContainer.innerHTML = state.logs.map(log => \`
                <div class="log-entry">\${log}</div>
            \`).join('');
            logsContainer.scrollTop = logsContainer.scrollHeight;
        }
        
        function selectDevice(deviceId) {
            vscode.postMessage({ command: 'selectDevice', deviceId });
        }
        
        // Initial render
        render();
    </script>
</body>
</html>`;
    }

    private _getNonce(): string {
        let text = '';
        const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        for (let i = 0; i < 32; i++) {
            text += possible.charAt(Math.floor(Math.random() * possible.length));
        }
        return text;
    }
}
