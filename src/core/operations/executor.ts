/**
 * USB Multitool - Operation Executor
 * Orchestrates job execution with safety checks, confirmation, and progress tracking
 */

import * as vscode from 'vscode';
import { JobManager } from '../job-manager';
import { StructuredLogger } from '../logging/structured-logger';
import { EnhancedSafetyGuard, ConfirmationManager, PlanBuilder, ElevationChecker } from '../safety';
import { Job, JobParams, OperationType, ExecutionPlan, JobError } from '../types';
import { DiskInfo } from '../../utils/system';

export interface OperationContext {
    job: Job;
    plan: ExecutionPlan;
    logger: StructuredLogger;
    terminal?: vscode.Terminal;
    cancellationToken: AbortController;
    
    // Callbacks
    onProgress: (percent: number, step?: string) => void;
    onOutput: (message: string) => void;
}

export interface OperationHandler {
    execute(context: OperationContext): Promise<void>;
    cancel?(context: OperationContext): Promise<void>;
}

export class OperationExecutor {
    private handlers: Map<OperationType, OperationHandler> = new Map();

    constructor(
        private jobManager: JobManager,
        private logger: StructuredLogger,
        private safetyGuard: EnhancedSafetyGuard,
        private confirmationManager: ConfirmationManager,
        private planBuilder: PlanBuilder,
        private elevationChecker: ElevationChecker
    ) {}

    /**
     * Register an operation handler
     */
    public registerHandler(type: OperationType, handler: OperationHandler): void {
        this.handlers.set(type, handler);
    }

    /**
     * Execute an operation with full safety flow
     */
    public async execute(
        type: OperationType,
        device: DiskInfo,
        params: JobParams
    ): Promise<Job> {
        // 1. Safety Check
        const safetyResult = this.safetyGuard.check(device, type);
        if (safetyResult.blocked) {
            const error: JobError = {
                code: 'SAFETY_BLOCKED',
                message: safetyResult.reason || 'Operation blocked by safety check',
                recoverable: false,
                suggestion: 'Verify the correct device is selected and it is a USB device'
            };
            
            vscode.window.showErrorMessage(`🛑 BLOCKED: ${safetyResult.reason}`);
            this.logger.error('Safety', `Operation blocked: ${safetyResult.reason}`, {
                operation: type,
                deviceId: device.id
            });

            // Create failed job for history
            const job = this.jobManager.createJob(type, { ...params, targetDevice: device });
            this.jobManager.failJob(job.id, error);
            return job;
        }

        // Show warnings if any
        if (safetyResult.warnings.length > 0) {
            this.logger.warn('Safety', `Warnings for ${device.id}`, {
                operation: type,
                metadata: { warnings: safetyResult.warnings }
            });
        }

        // 2. Build Execution Plan
        const plan = this.planBuilder.buildPlan(type, device, params);

        // 3. Check elevation requirement
        if (plan.requiresElevation && !this.elevationChecker.isElevated()) {
            const proceed = await this.elevationChecker.promptForElevation(
                this.getOperationDisplayName(type)
            );
            if (!proceed && process.platform === 'win32') {
                // Windows needs restart with admin
                const job = this.jobManager.createJob(type, { ...params, targetDevice: device });
                this.jobManager.failJob(job.id, {
                    code: 'ELEVATION_REQUIRED',
                    message: 'Administrator privileges required',
                    recoverable: true,
                    suggestion: 'Restart VS Code as Administrator and try again'
                });
                return job;
            }
        }

        // 4. Request Confirmation (skip for non-destructive or dry-run)
        if (this.isDestructive(type) && !params.dryRun) {
            const confirmation = await this.confirmationManager.requestConfirmation(
                device,
                type,
                plan,
                params.imagePath
            );

            if (!confirmation.confirmed) {
                this.logger.info('Safety', 'User canceled operation', { operation: type, deviceId: device.id });
                vscode.window.showInformationMessage('Operation canceled by user');
                
                // Don't create a failed job for user cancellation before start
                throw new Error('Operation canceled by user');
            }
        }

        // 5. Create Job
        const job = this.jobManager.createJob(type, { ...params, targetDevice: device });

        // 6. Execute
        try {
            await this.executeJob(job, plan, device);
        } catch (e: any) {
            if (job.status === 'running') {
                this.jobManager.failJob(job.id, {
                    code: 'EXECUTION_ERROR',
                    message: e.message,
                    details: e.stack,
                    recoverable: false
                });
            }
        }

        return job;
    }

    /**
     * Execute a job
     */
    private async executeJob(job: Job, plan: ExecutionPlan, device: DiskInfo): Promise<void> {
        const handler = this.handlers.get(job.type);
        if (!handler) {
            throw new Error(`No handler registered for operation: ${job.type}`);
        }

        // Start job
        this.jobManager.startJob(job.id);

        // Create execution context
        const context: OperationContext = {
            job,
            plan,
            logger: this.logger,
            cancellationToken: job.cancellationToken!,
            onProgress: (percent, step) => {
                this.jobManager.updateProgress(job.id, {
                    percent,
                    currentStep: step
                });
            },
            onOutput: (message) => {
                this.logger.debug('Operation', message, { jobId: job.id });
            }
        };

        // Show progress notification
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `${this.getOperationDisplayName(job.type)}: ${device.name}`,
            cancellable: true
        }, async (progress, token) => {
            // Handle cancellation
            token.onCancellationRequested(() => {
                this.jobManager.cancelJob(job.id);
            });

            // Listen to job progress
            const disposable = this.jobManager.onJobEvent(event => {
                if (event.job.id === job.id && event.type === 'progress') {
                    progress.report({
                        increment: event.job.progress.percent - (job.progress.percent || 0),
                        message: event.job.progress.currentStep
                    });
                }
            });

            try {
                await handler.execute(context);

                // Mark complete
                this.jobManager.completeJob(job.id, {
                    success: true,
                    message: 'Operation completed successfully',
                    duration: Date.now() - (job.startedAt?.getTime() || Date.now())
                });

                vscode.window.showInformationMessage(
                    `✅ ${this.getOperationDisplayName(job.type)} completed successfully!`
                );
            } finally {
                disposable.dispose();
            }
        });
    }

    /**
     * Cancel a running operation
     */
    public async cancel(jobId: string): Promise<boolean> {
        return this.jobManager.cancelJob(jobId);
    }

    private isDestructive(type: OperationType): boolean {
        return ['flash', 'wipe', 'restore', 'ventoy-init'].includes(type);
    }

    private getOperationDisplayName(type: OperationType): string {
        const names: Record<OperationType, string> = {
            'flash': 'Flash Image',
            'backup': 'Backup Device',
            'restore': 'Restore Device',
            'wipe': 'Wipe Device',
            'ventoy-init': 'Install Ventoy',
            'ventoy-copy': 'Copy ISO to Ventoy',
            'download': 'Download ISO',
            'qemu-test': 'Test Boot (QEMU)'
        };
        return names[type] || type;
    }
}
