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
exports.FlashWizardPanel = void 0;
const vscode = __importStar(require("vscode"));
class FlashWizardPanel {
    static createOrShow(extensionUri, devices, onFlash) {
        const column = vscode.window.activeTextEditor
            ? vscode.window.activeTextEditor.viewColumn
            : undefined;
        if (FlashWizardPanel.currentPanel) {
            FlashWizardPanel.currentPanel._panel.reveal(column);
            return;
        }
        const panel = vscode.window.createWebviewPanel('flashWizard', 'USB Flash Wizard', column || vscode.ViewColumn.One, {
            enableScripts: true,
            localResourceRoots: [extensionUri]
        });
        FlashWizardPanel.currentPanel = new FlashWizardPanel(panel, extensionUri, devices, onFlash);
    }
    constructor(panel, extensionUri, devices, onFlash) {
        this._disposables = [];
        this._panel = panel;
        this._panel.webview.html = this._getHtmlContent(devices);
        this._panel.onDidDispose(() => this.dispose(), null, this._disposables);
        this._panel.webview.onDidReceiveMessage(async (message) => {
            switch (message.command) {
                case 'selectImage':
                    const uri = await vscode.window.showOpenDialog({
                        canSelectMany: false,
                        filters: { 'Images': ['iso', 'img'] }
                    });
                    if (uri && uri[0]) {
                        this._panel.webview.postMessage({
                            command: 'imageSelected',
                            path: uri[0].fsPath
                        });
                    }
                    break;
                case 'flash':
                    const device = devices.find(d => d.id === message.deviceId);
                    if (device) {
                        onFlash(device, message.imagePath, message.options);
                        this._panel.dispose();
                    }
                    break;
            }
        }, null, this._disposables);
    }
    dispose() {
        FlashWizardPanel.currentPanel = undefined;
        this._panel.dispose();
        while (this._disposables.length) {
            const x = this._disposables.pop();
            if (x)
                x.dispose();
        }
    }
    _getHtmlContent(devices) {
        const deviceOptions = devices.map(d => `<option value="${d.id}">${d.name} (${d.id})</option>`).join('');
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>USB Flash Wizard</title>
    <style>
        :root {
            --bg: #1e1e1e;
            --card-bg: #252526;
            --accent: #0e639c;
            --accent-hover: #1177bb;
            --text: #cccccc;
            --text-muted: #808080;
            --border: #3c3c3c;
            --danger: #f14c4c;
            --success: #4ec9b0;
        }
        
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: var(--bg);
            color: var(--text);
            margin: 0;
            padding: 20px;
        }
        
        .wizard {
            max-width: 600px;
            margin: 0 auto;
        }
        
        h1 {
            font-size: 24px;
            font-weight: 600;
            margin-bottom: 8px;
            display: flex;
            align-items: center;
            gap: 10px;
        }
        
        h1::before {
            content: '🔌';
        }
        
        .subtitle {
            color: var(--text-muted);
            margin-bottom: 30px;
        }
        
        .step {
            background: var(--card-bg);
            border: 1px solid var(--border);
            border-radius: 8px;
            padding: 20px;
            margin-bottom: 16px;
        }
        
        .step-header {
            display: flex;
            align-items: center;
            gap: 12px;
            margin-bottom: 16px;
        }
        
        .step-number {
            width: 28px;
            height: 28px;
            background: var(--accent);
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: 600;
            font-size: 14px;
        }
        
        .step-title {
            font-size: 16px;
            font-weight: 600;
        }
        
        select, input[type="text"] {
            width: 100%;
            padding: 10px 12px;
            background: var(--bg);
            border: 1px solid var(--border);
            border-radius: 4px;
            color: var(--text);
            font-size: 14px;
        }
        
        select:focus, input:focus {
            outline: none;
            border-color: var(--accent);
        }
        
        .file-select {
            display: flex;
            gap: 10px;
        }
        
        .file-select input {
            flex: 1;
        }
        
        button {
            padding: 10px 20px;
            border: none;
            border-radius: 4px;
            font-size: 14px;
            cursor: pointer;
            transition: background 0.2s;
        }
        
        .btn-primary {
            background: var(--accent);
            color: white;
        }
        
        .btn-primary:hover {
            background: var(--accent-hover);
        }
        
        .btn-secondary {
            background: var(--border);
            color: var(--text);
        }
        
        .btn-danger {
            background: var(--danger);
            color: white;
        }
        
        .options {
            display: flex;
            gap: 20px;
            margin-top: 12px;
        }
        
        .option {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        
        .option input[type="checkbox"] {
            width: 18px;
            height: 18px;
        }
        
        .warning {
            background: rgba(241, 76, 76, 0.1);
            border: 1px solid var(--danger);
            border-radius: 4px;
            padding: 12px;
            margin-top: 20px;
            font-size: 13px;
        }
        
        .actions {
            display: flex;
            justify-content: flex-end;
            gap: 10px;
            margin-top: 20px;
        }
        
        .progress {
            display: none;
            margin-top: 20px;
        }
        
        .progress-bar {
            height: 8px;
            background: var(--border);
            border-radius: 4px;
            overflow: hidden;
        }
        
        .progress-fill {
            height: 100%;
            background: var(--accent);
            width: 0%;
            transition: width 0.3s;
        }
    </style>
</head>
<body>
    <div class="wizard">
        <h1>Flash Wizard</h1>
        <p class="subtitle">Create a bootable USB drive in 3 easy steps</p>
        
        <div class="step">
            <div class="step-header">
                <div class="step-number">1</div>
                <div class="step-title">Select Target Device</div>
            </div>
            <select id="deviceSelect">
                <option value="">-- Select USB Device --</option>
                ${deviceOptions}
            </select>
        </div>
        
        <div class="step">
            <div class="step-header">
                <div class="step-number">2</div>
                <div class="step-title">Select Image</div>
            </div>
            <div class="file-select">
                <input type="text" id="imagePath" placeholder="No image selected" readonly>
                <button class="btn-secondary" id="browseBtn">Browse...</button>
            </div>
        </div>
        
        <div class="step">
            <div class="step-header">
                <div class="step-number">3</div>
                <div class="step-title">Options</div>
            </div>
            <div class="options">
                <label class="option">
                    <input type="checkbox" id="verifyCheck">
                    <span>Verify after write</span>
                </label>
                <label class="option">
                    <input type="checkbox" id="dryRunCheck">
                    <span>Dry Run (no write)</span>
                </label>
            </div>
        </div>
        
        <div class="warning">
            ⚠️ <strong>Warning:</strong> All data on the selected device will be permanently erased. Make sure you have selected the correct device and have backed up any important data.
        </div>
        
        <div class="actions">
            <button class="btn-danger" id="flashBtn" disabled>🔥 Flash Image</button>
        </div>
        
        <div class="progress">
            <div class="progress-bar">
                <div class="progress-fill"></div>
            </div>
        </div>
    </div>
    
    <script>
        const vscode = acquireVsCodeApi();
        
        const deviceSelect = document.getElementById('deviceSelect');
        const imagePath = document.getElementById('imagePath');
        const browseBtn = document.getElementById('browseBtn');
        const flashBtn = document.getElementById('flashBtn');
        const verifyCheck = document.getElementById('verifyCheck');
        const dryRunCheck = document.getElementById('dryRunCheck');
        
        function updateFlashButton() {
            flashBtn.disabled = !deviceSelect.value || !imagePath.value;
        }
        
        deviceSelect.addEventListener('change', updateFlashButton);
        
        browseBtn.addEventListener('click', () => {
            vscode.postMessage({ command: 'selectImage' });
        });
        
        flashBtn.addEventListener('click', () => {
            if (!deviceSelect.value || !imagePath.value) return;
            
            vscode.postMessage({
                command: 'flash',
                deviceId: deviceSelect.value,
                imagePath: imagePath.value,
                options: {
                    verify: verifyCheck.checked,
                    dryRun: dryRunCheck.checked
                }
            });
        });
        
        window.addEventListener('message', event => {
            const message = event.data;
            if (message.command === 'imageSelected') {
                imagePath.value = message.path;
                updateFlashButton();
            }
        });
    </script>
</body>
</html>`;
    }
}
exports.FlashWizardPanel = FlashWizardPanel;
//# sourceMappingURL=flash-wizard.js.map