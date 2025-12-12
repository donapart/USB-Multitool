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
exports.CloudInitGenerator = void 0;
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs"));
class CloudInitGenerator {
    async generate(destPath) {
        // Simple Wizard
        const hostname = await vscode.window.showInputBox({ prompt: 'Hostname', placeHolder: 'myserver' });
        if (!hostname)
            return;
        const username = await vscode.window.showInputBox({ prompt: 'Username', placeHolder: 'admin' });
        if (!username)
            return;
        const password = await vscode.window.showInputBox({ prompt: 'Password', password: true });
        if (!password)
            return;
        const sshKey = await vscode.window.showInputBox({ prompt: 'SSH Public Key (Optional)' });
        // Minimal Cloud-Init YAML
        let content = `#cloud-config
hostname: ${hostname}
users:
  - name: ${username}
    sudo: ALL=(ALL) NOPASSWD:ALL
    shell: /bin/bash
    passwd: ${password} # Note: In production, use hashed passwords!
    lock_passwd: false
`;
        if (sshKey) {
            content += `    ssh_authorized_keys:
      - ${sshKey}
`;
        }
        content += `
package_update: true
package_upgrade: true
packages:
  - qemu-guest-agent
  - vim
  - curl

runcmd:
  - echo "Cloud-Init finished"
`;
        fs.writeFileSync(destPath, content);
    }
}
exports.CloudInitGenerator = CloudInitGenerator;
//# sourceMappingURL=cloud-init.js.map