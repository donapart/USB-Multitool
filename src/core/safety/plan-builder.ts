/**
 * USB Multitool - Execution Plan Builder
 * Generates detailed execution plans before destructive operations
 */

import { DiskInfo } from '../../utils/system';
import { ExecutionPlan, ExecutionStep, OperationType, JobParams } from '../types';
import { ElevationChecker } from './elevation';

export class PlanBuilder {
    constructor(private elevationChecker: ElevationChecker) {}

    /**
     * Build execution plan for an operation
     */
    public buildPlan(
        operation: OperationType,
        device: DiskInfo,
        params: JobParams
    ): ExecutionPlan {
        const plan: ExecutionPlan = {
            operation,
            device,
            imagePath: params.imagePath,
            steps: [],
            warnings: [],
            requiresElevation: this.requiresElevation(operation)
        };

        switch (operation) {
            case 'flash':
                this.buildFlashPlan(plan, device, params);
                break;
            case 'restore':
                this.buildRestorePlan(plan, device, params);
                break;
            case 'wipe':
                this.buildWipePlan(plan, device);
                break;
            case 'ventoy-init':
                this.buildVentoyPlan(plan, device, params);
                break;
            case 'backup':
                this.buildBackupPlan(plan, device, params);
                break;
            default:
                this.buildGenericPlan(plan, operation);
        }

        // Calculate total estimated time
        plan.totalEstimatedTime = this.calculateTotalTimeFromSteps(plan.steps);

        // Add common warnings
        this.addCommonWarnings(plan, device);

        return plan;
    }

    private buildFlashPlan(plan: ExecutionPlan, device: DiskInfo, params: JobParams): void {
        const isWindows = process.platform === 'win32';
        
        plan.steps = [
            {
                order: 1,
                action: 'validate',
                description: 'Validate image file integrity',
                destructive: false,
                estimatedDuration: '5s'
            },
            {
                order: 2,
                action: 'unmount',
                description: `Unmount all partitions on ${device.id}`,
                target: device.id,
                destructive: false,
                estimatedDuration: '5s',
                command: isWindows 
                    ? `diskpart /s unmount_script.txt`
                    : `umount ${device.mountpoint || device.id}*`
            }
        ];

        if (params.dryRun) {
            plan.steps.push({
                order: 3,
                action: 'dry-run',
                description: '[DRY RUN] Would write image to device (no actual write)',
                target: device.id,
                destructive: false,
                estimatedDuration: '0s',
                command: `[SIMULATED] dd if="${params.imagePath}" of="${device.id}"`
            });
        } else {
            plan.steps.push({
                order: 3,
                action: 'write',
                description: `Write image to ${device.id}`,
                target: device.id,
                destructive: true,
                estimatedDuration: this.estimateWriteTime(device.size),
                command: isWindows
                    ? `PowerShell: Write-Image "${params.imagePath}" to ${device.id}`
                    : `dd if="${params.imagePath}" of="${device.id}" bs=4M status=progress oflag=sync`
            });

            plan.steps.push({
                order: 4,
                action: 'sync',
                description: 'Flush write buffers to disk',
                target: device.id,
                destructive: false,
                estimatedDuration: '10s',
                command: isWindows ? 'Flush file buffers' : 'sync'
            });

            if (params.verify) {
                plan.steps.push({
                    order: 5,
                    action: 'verify',
                    description: 'Verify written data (checksum comparison)',
                    target: device.id,
                    destructive: false,
                    estimatedDuration: this.estimateWriteTime(device.size)
                });
            }

            if (params.ejectAfter) {
                plan.steps.push({
                    order: params.verify ? 6 : 5,
                    action: 'eject',
                    description: 'Safely eject device',
                    target: device.id,
                    destructive: false,
                    estimatedDuration: '5s'
                });
            }
        }

        if (params.dryRun) {
            plan.warnings.push('DRY RUN MODE: No actual data will be written');
        }
    }

    private buildRestorePlan(plan: ExecutionPlan, device: DiskInfo, params: JobParams): void {
        // Similar to flash
        this.buildFlashPlan(plan, device, params);
        // Update descriptions
        plan.steps.forEach(step => {
            if (step.action === 'write') {
                step.description = `Restore backup image to ${device.id}`;
            }
        });
    }

    private buildWipePlan(plan: ExecutionPlan, device: DiskInfo): void {
        const isWindows = process.platform === 'win32';

        plan.steps = [
            {
                order: 1,
                action: 'unmount',
                description: `Unmount all partitions on ${device.id}`,
                target: device.id,
                destructive: false,
                estimatedDuration: '5s'
            },
            {
                order: 2,
                action: 'wipe-partition-table',
                description: 'Wipe partition table (MBR/GPT)',
                target: device.id,
                destructive: true,
                estimatedDuration: '2s',
                command: isWindows
                    ? 'diskpart: clean'
                    : `dd if=/dev/zero of=${device.id} bs=1M count=10`
            },
            {
                order: 3,
                action: 'wipe-end',
                description: 'Wipe backup partition table at end of disk',
                target: device.id,
                destructive: true,
                estimatedDuration: '2s'
            },
            {
                order: 4,
                action: 'create-partition',
                description: 'Create new partition table (GPT)',
                target: device.id,
                destructive: true,
                estimatedDuration: '2s'
            }
        ];

        plan.warnings.push('ALL DATA WILL BE PERMANENTLY DESTROYED');
        plan.warnings.push('No recovery will be possible after this operation');
    }

    private buildVentoyPlan(plan: ExecutionPlan, device: DiskInfo, params: JobParams): void {
        plan.steps = [
            {
                order: 1,
                action: 'unmount',
                description: `Unmount ${device.id}`,
                target: device.id,
                destructive: false,
                estimatedDuration: '5s'
            },
            {
                order: 2,
                action: 'backup-mbr',
                description: 'Backup current partition table (optional)',
                target: device.id,
                destructive: false,
                estimatedDuration: '2s'
            },
            {
                order: 3,
                action: 'ventoy-install',
                description: `Install Ventoy ${params.ventoyVersion || 'latest'} to ${device.id}`,
                target: device.id,
                destructive: true,
                estimatedDuration: '30s',
                command: `Ventoy2Disk.sh -i ${device.id}`
            },
            {
                order: 4,
                action: 'mount',
                description: 'Mount Ventoy data partition',
                target: device.id,
                destructive: false,
                estimatedDuration: '5s'
            }
        ];

        plan.warnings.push('This will install Ventoy and format the device');
        plan.warnings.push('You can add ISO files to the device after installation');
    }

    private buildBackupPlan(plan: ExecutionPlan, device: DiskInfo, params: JobParams): void {
        plan.steps = [
            {
                order: 1,
                action: 'check-space',
                description: `Verify sufficient disk space for backup (${this.formatSize(device.size)})`,
                destructive: false,
                estimatedDuration: '2s'
            },
            {
                order: 2,
                action: 'read',
                description: `Read entire device ${device.id}`,
                target: device.id,
                destructive: false,
                estimatedDuration: this.estimateWriteTime(device.size),
                command: `dd if="${device.id}" of="${params.outputPath}" bs=4M status=progress`
            },
            {
                order: 3,
                action: 'checksum',
                description: 'Calculate backup checksum',
                destructive: false,
                estimatedDuration: '30s'
            }
        ];
    }

    private buildGenericPlan(plan: ExecutionPlan, operation: OperationType): void {
        plan.steps = [
            {
                order: 1,
                action: operation,
                description: `Execute ${operation}`,
                destructive: false,
                estimatedDuration: 'Unknown'
            }
        ];
    }

    private requiresElevation(operation: OperationType): boolean {
        const elevatedOps: OperationType[] = ['flash', 'wipe', 'restore', 'ventoy-init', 'backup'];
        return elevatedOps.includes(operation);
    }

    private addCommonWarnings(plan: ExecutionPlan, device: DiskInfo): void {
        // Check elevation
        if (plan.requiresElevation && !this.elevationChecker.isElevated()) {
            plan.warnings.unshift('⚠️ This operation requires administrator privileges');
        }

        // Device warnings
        if (!device.busType || !device.busType.toLowerCase().includes('usb')) {
            plan.warnings.push('Device may not be USB - verify before proceeding');
        }

        if (device.mountpoint) {
            plan.warnings.push(`Device is currently mounted at ${device.mountpoint}`);
        }
    }

    private estimateWriteTime(sizeBytes: number): string {
        // Assume ~50MB/s average USB write speed
        const seconds = Math.ceil(sizeBytes / (50 * 1024 * 1024));
        if (seconds < 60) {
            return `${seconds}s`;
        } else if (seconds < 3600) {
            return `${Math.ceil(seconds / 60)}m`;
        } else {
            return `${Math.ceil(seconds / 3600)}h ${Math.ceil((seconds % 3600) / 60)}m`;
        }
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

    private calculateTotalTimeFromSteps(steps: ExecutionStep[]): string {
        let totalSeconds = 0;
        
        for (const step of steps) {
            if (step.estimatedDuration) {
                const match = step.estimatedDuration.match(/(\d+)(s|m|h)/);
                if (match) {
                    const value = parseInt(match[1]);
                    switch (match[2]) {
                        case 's': totalSeconds += value; break;
                        case 'm': totalSeconds += value * 60; break;
                        case 'h': totalSeconds += value * 3600; break;
                    }
                }
            }
        }

        if (totalSeconds < 60) {
            return `${totalSeconds}s`;
        } else if (totalSeconds < 3600) {
            return `${Math.ceil(totalSeconds / 60)}m`;
        } else {
            const hours = Math.floor(totalSeconds / 3600);
            const mins = Math.ceil((totalSeconds % 3600) / 60);
            return `${hours}h ${mins}m`;
        }
    }
}
