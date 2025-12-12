import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

export class CloudInitGenerator {
    public async generate(destPath: string): Promise<void> {
        // Simple Wizard
        const hostname = await vscode.window.showInputBox({ prompt: 'Hostname', placeHolder: 'myserver' });
        if (!hostname) return;

        const username = await vscode.window.showInputBox({ prompt: 'Username', placeHolder: 'admin' });
        if (!username) return;

        const password = await vscode.window.showInputBox({ prompt: 'Password', password: true });
        if (!password) return;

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
