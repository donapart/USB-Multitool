/**
 * USB Multitool - Confirmation Manager
 * Handles 2-step typed confirmation for destructive operations
 */

import * as vscode from 'vscode';
import { DiskInfo } from '../../utils/system';
import { ConfirmationRequest, ConfirmationResult, OperationType, ExecutionPlan } from '../types';
import { EnhancedSafetyGuard } from './guard';
import { StructuredLogger } from '../logging/structured-logger';

export class ConfirmationManager {
    constructor(
        private safetyGuard: EnhancedSafetyGuard,
        private logger?: StructuredLogger
    ) {}

    /**
     * Request user confirmation for a destructive operation
     * Returns true if user confirms, false otherwise
     */
    public async requestConfirmation(
        device: DiskInfo,
        operation: OperationType,
        plan: ExecutionPlan,
        imagePath?: string
    ): Promise<ConfirmationResult> {
        const confirmationCode = this.safetyGuard.generateConfirmationCode(device);
        
        const request: ConfirmationRequest = {
            title: this.getOperationTitle(operation),
            message: this.buildConfirmationMessage(device, operation, plan, imagePath),
            device,
            operation,
            plan,
            confirmationCode,
            inputPrompt: `Type '${confirmationCode}' to confirm`
        };

        // Step 1: Show warning dialog with plan
        const proceed = await this.showWarningDialog(request);
        if (!proceed) {
            this.logger?.info('Safety', `User declined confirmation dialog for ${operation}`, {
                operation,
                deviceId: device.id
            });
            return { confirmed: false, timestamp: new Date() };
        }

        // Step 2: Typed confirmation
        const userInput = await this.showTypedConfirmation(request);
        if (!userInput) {
            this.logger?.info('Safety', `User canceled typed confirmation for ${operation}`, {
                operation,
                deviceId: device.id
            });
            return { confirmed: false, timestamp: new Date() };
        }

        // Validate input
        const isValid = this.safetyGuard.validateConfirmation(device, userInput);
        
        if (isValid) {
            this.logger?.info('Safety', `Confirmation successful for ${operation}`, {
                operation,
                deviceId: device.id
            });
        } else {
            this.logger?.warn('Safety', `Confirmation code mismatch for ${operation}`, {
                operation,
                deviceId: device.id,
                metadata: { expected: confirmationCode, received: userInput }
            });
            vscode.window.showErrorMessage(
                `Confirmation code mismatch. Expected: ${confirmationCode}`
            );
        }

        return {
            confirmed: isValid,
            userInput,
            timestamp: new Date()
        };
    }

    /**
     * Show quick confirmation for less destructive ops
     */
    public async quickConfirm(
        message: string,
        confirmButton: string = 'Confirm'
    ): Promise<boolean> {
        const result = await vscode.window.showWarningMessage(
            message,
            { modal: true },
            confirmButton
        );
        return result === confirmButton;
    }

    private async showWarningDialog(request: ConfirmationRequest): Promise<boolean> {
        // Build detailed message with plan
        const planSummary = request.plan.steps
            .map(s => `  ${s.destructive ? '⚠️' : '•'} ${s.description}`)
            .join('\n');

        const warningsText = request.plan.warnings.length > 0
            ? `\n\n⚠️ WARNINGS:\n${request.plan.warnings.map(w => `  • ${w}`).join('\n')}`
            : '';

        const fullMessage = `${request.message}

📋 EXECUTION PLAN:
${planSummary}
${warningsText}

${request.plan.requiresElevation ? '🔐 This operation requires administrator privileges.\n' : ''}
⏱️ Estimated time: ${request.plan.totalEstimatedTime || 'Unknown'}`;

        const result = await vscode.window.showWarningMessage(
            fullMessage,
            { modal: true, detail: 'This operation cannot be undone.' },
            'Continue to Confirm'
        );

        return result === 'Continue to Confirm';
    }

    private async showTypedConfirmation(request: ConfirmationRequest): Promise<string | undefined> {
        return await vscode.window.showInputBox({
            title: `Confirm ${request.title}`,
            prompt: request.inputPrompt,
            placeHolder: request.confirmationCode,
            validateInput: (value) => {
                if (!value) return 'Please enter the confirmation code';
                if (value.length < 4) return 'Code must be at least 4 characters';
                return null;
            }
        });
    }

    private getOperationTitle(operation: OperationType): string {
        const titles: Record<OperationType, string> = {
            'flash': 'Flash Image',
            'wipe': 'Wipe Device',
            'restore': 'Restore Image',
            'ventoy-init': 'Install Ventoy',
            'ventoy-copy': 'Copy ISO',
            'backup': 'Backup Device',
            'download': 'Download ISO',
            'qemu-test': 'Test Boot'
        };
        return titles[operation] || operation;
    }

    private buildConfirmationMessage(
        device: DiskInfo,
        operation: OperationType,
        plan: ExecutionPlan,
        imagePath?: string
    ): string {
        const deviceInfo = `
🔌 DEVICE: ${device.name}
   ID: ${device.id}
   Size: ${this.formatSize(device.size)}
   Model: ${device.model || 'Unknown'}
   Mount: ${device.mountpoint || 'Not mounted'}`;

        let sourceInfo = '';
        if (imagePath) {
            sourceInfo = `\n📀 IMAGE: ${imagePath}`;
        }

        return `⚠️ ${this.getOperationTitle(operation).toUpperCase()} - DATA LOSS WARNING

This operation will PERMANENTLY ERASE all data on the selected device.
${deviceInfo}${sourceInfo}`;
    }

    private formatSize(bytes: number): string {
        const units = ['B', 'KB', 'MB', 'GB', 'TB'];
        let i = 0;
        let size = bytes;
        while (size >= 1024 && i < units.length - 1) {
            size /= 1024;
            i++;
        }
        return `${size.toFixed(1)} ${units[i]}`;
    }
}
