/**
 * USB Multitool - Enhanced Safety Guard
 * Comprehensive safety checks before destructive operations
 */

import { DiskInfo } from '../../utils/system';
import { SafetyCheckResult, OperationType } from '../types';
import { StructuredLogger } from '../logging/structured-logger';

export class EnhancedSafetyGuard {
    // Known system disk patterns
    private readonly SYSTEM_DISK_PATTERNS = [
        /^\/dev\/sda$/i,           // First SATA disk (Linux)
        /^\/dev\/nvme0n1$/i,       // First NVMe (Linux)
        /^\/dev\/vda$/i,           // First VirtIO disk
        /^\/dev\/disk0$/i,         // macOS primary disk (exact match)
        /^disk0$/i,                // macOS primary disk (without /dev/)
        /PHYSICALDRIVE0$/i,         // Windows primary disk
    ];

    // Critical mountpoints that should never be touched
    private readonly CRITICAL_MOUNTS = [
        '/', '/boot', '/boot/efi', '/home', '/usr', '/var', '/etc',
        'c:', 'c:\\', 'windows', 
        '/system', '/data',  // Android
        '/System', '/private', '/Library', '/Applications'  // macOS
    ];

    // Valid USB bus types
    private readonly USB_BUS_TYPES = ['usb', 'usb3', 'usb2', 'usb 3.0', 'usb 2.0'];

    constructor(private logger?: StructuredLogger) {}

    /**
     * Perform comprehensive safety check on a device
     */
    public check(disk: DiskInfo, operation: OperationType): SafetyCheckResult {
        const warnings: string[] = [];
        const details = {
            isSystemDisk: false,
            isUSB: false,
            hasOSPartitions: false,
            sizeValid: false,
            serialKnown: false
        };

        // 1. Check if explicitly marked as system
        if (disk.isSystem) {
            details.isSystemDisk = true;
            return this.blocked(`Device is marked as system disk`, details, warnings);
        }

        // 2. Check against system disk patterns
        for (const pattern of this.SYSTEM_DISK_PATTERNS) {
            if (pattern.test(disk.id)) {
                details.isSystemDisk = true;
                return this.blocked(
                    `Device ID matches system disk pattern: ${disk.id}`,
                    details,
                    warnings
                );
            }
        }

        // 3. Check bus type - only allow USB for destructive ops
        if (disk.busType) {
            const busLower = disk.busType.toLowerCase();
            details.isUSB = this.USB_BUS_TYPES.some(t => busLower.includes(t));
            
            if (!details.isUSB) {
                // Non-destructive ops (like qemu-test) might be allowed
                if (this.isDestructiveOperation(operation)) {
                    return this.blocked(
                        `Device is not USB (Bus: ${disk.busType}). Only USB devices allowed for ${operation}.`,
                        details,
                        warnings
                    );
                } else {
                    warnings.push(`Device is not USB (Bus: ${disk.busType})`);
                }
            }
        } else {
            warnings.push('Bus type unknown - cannot verify USB');
        }

        // 4. Check mountpoints for critical paths
        if (disk.mountpoint) {
            const mountLower = disk.mountpoint.toLowerCase();
            for (const critical of this.CRITICAL_MOUNTS) {
                if (mountLower === critical.toLowerCase() || 
                    mountLower.startsWith(critical.toLowerCase() + '/') ||
                    mountLower.startsWith(critical.toLowerCase() + '\\')) {
                    details.hasOSPartitions = true;
                    return this.blocked(
                        `Device contains critical system partition: ${disk.mountpoint}`,
                        details,
                        warnings
                    );
                }
            }
        }

        // 5. Check model name for system disk indicators
        if (disk.model) {
            const modelLower = disk.model.toLowerCase();
            if (modelLower.includes('system') || 
                modelLower.includes('nvme') ||
                modelLower.includes('internal')) {
                warnings.push(`Device model suggests internal disk: ${disk.model}`);
            }
        }

        // 6. Size validation (2GB - 2TB for USB sticks)
        const MIN_SIZE = 2 * 1024 * 1024 * 1024;        // 2 GB
        const MAX_SIZE = 2 * 1024 * 1024 * 1024 * 1024; // 2 TB
        
        if (disk.size < MIN_SIZE) {
            return this.blocked(
                `Device too small (${this.formatSize(disk.size)}). Minimum: 2 GB`,
                details,
                warnings
            );
        }
        
        if (disk.size > MAX_SIZE) {
            warnings.push(`Device unusually large (${this.formatSize(disk.size)}). Verify this is the correct device.`);
        }
        details.sizeValid = disk.size >= MIN_SIZE && disk.size <= MAX_SIZE;

        // 7. Serial number check
        details.serialKnown = !!(disk as any).serial;
        if (!details.serialKnown) {
            warnings.push('Device serial number unknown - extra caution advised');
        }

        // Log result
        this.logger?.logSafetyCheck(disk.id, operation, true);

        return {
            safe: true,
            blocked: false,
            warnings,
            details
        };
    }

    /**
     * Quick check for UI (disable/enable buttons)
     */
    public isSafe(disk: DiskInfo): boolean {
        const result = this.check(disk, 'flash');
        return result.safe && !result.blocked;
    }

    /**
     * Generate confirmation code from device
     * Uses last 4 chars of serial, or generates from ID
     */
    public generateConfirmationCode(disk: DiskInfo): string {
        const serial = (disk as any).serial;
        if (serial && serial.length >= 4) {
            return serial.slice(-4).toUpperCase();
        }
        
        // Fallback: hash of device ID
        const hash = this.simpleHash(disk.id);
        return hash.toString(16).toUpperCase().slice(0, 4);
    }

    /**
     * Validate user-entered confirmation code
     */
    public validateConfirmation(disk: DiskInfo, userInput: string): boolean {
        const expected = this.generateConfirmationCode(disk);
        return userInput.toUpperCase().trim() === expected;
    }

    private isDestructiveOperation(operation: OperationType): boolean {
        return ['flash', 'wipe', 'ventoy-init', 'restore'].includes(operation);
    }

    private blocked(reason: string, details: SafetyCheckResult['details'], warnings: string[]): SafetyCheckResult {
        return {
            safe: false,
            blocked: true,
            reason,
            warnings,
            details
        };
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

    private simpleHash(str: string): number {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32bit integer
        }
        return Math.abs(hash);
    }
}
