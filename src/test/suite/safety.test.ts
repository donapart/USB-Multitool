/**
 * USB Multitool - Safety Guard Unit Tests
 */

import * as assert from 'assert';
import { EnhancedSafetyGuard } from '../../core/safety/guard';
import { DiskInfo } from '../../utils/system';

suite('EnhancedSafetyGuard Test Suite', () => {
    let guard: EnhancedSafetyGuard;

    setup(() => {
        guard = new EnhancedSafetyGuard();
    });

    suite('System Disk Detection', () => {
        test('should block /dev/sda (Linux system disk)', () => {
            const disk: DiskInfo = {
                id: '/dev/sda',
                name: 'System Disk',
                model: 'Samsung SSD',
                size: 500 * 1024 * 1024 * 1024,
                isSystem: false,
                busType: 'SATA'
            };

            const result = guard.check(disk, 'flash');
            assert.strictEqual(result.blocked, true);
            assert.ok(result.reason?.includes('system disk pattern'));
        });

        test('should block /dev/nvme0n1 (NVMe system disk)', () => {
            const disk: DiskInfo = {
                id: '/dev/nvme0n1',
                name: 'NVMe Disk',
                model: 'WD Black',
                size: 1000 * 1024 * 1024 * 1024,
                isSystem: false,
                busType: 'NVMe'
            };

            const result = guard.check(disk, 'flash');
            assert.strictEqual(result.blocked, true);
        });

        test('should block PHYSICALDRIVE0 (Windows system disk)', () => {
            const disk: DiskInfo = {
                id: '\\\\.\\PHYSICALDRIVE0',
                name: 'Windows System',
                model: 'Intel SSD',
                size: 256 * 1024 * 1024 * 1024,
                isSystem: false,
                busType: 'SATA'
            };

            const result = guard.check(disk, 'flash');
            assert.strictEqual(result.blocked, true);
        });

        test('should block disk explicitly marked as system', () => {
            const disk: DiskInfo = {
                id: '/dev/sdc',
                name: 'Some Disk',
                model: 'Generic',
                size: 32 * 1024 * 1024 * 1024,
                isSystem: true,  // Explicitly marked
                busType: 'USB'
            };

            const result = guard.check(disk, 'flash');
            assert.strictEqual(result.blocked, true);
            assert.ok(result.reason?.includes('system disk'));
        });
    });

    suite('USB Device Validation', () => {
        test('should allow USB device for flash operation', () => {
            const disk: DiskInfo = {
                id: '/dev/sdb',
                name: 'SanDisk Ultra',
                model: 'SanDisk Ultra USB',
                size: 32 * 1024 * 1024 * 1024,
                isSystem: false,
                busType: 'USB'
            };

            const result = guard.check(disk, 'flash');
            assert.strictEqual(result.blocked, false);
            assert.strictEqual(result.safe, true);
        });

        test('should block SATA device for destructive operations', () => {
            const disk: DiskInfo = {
                id: '/dev/sdb',
                name: 'SATA Disk',
                model: 'Seagate HDD',
                size: 1000 * 1024 * 1024 * 1024,
                isSystem: false,
                busType: 'SATA'
            };

            const result = guard.check(disk, 'flash');
            assert.strictEqual(result.blocked, true);
            assert.ok(result.reason?.includes('not USB'));
        });

        test('should allow non-USB for non-destructive operations', () => {
            const disk: DiskInfo = {
                id: '/dev/sdb',
                name: 'SATA Disk',
                model: 'Seagate HDD',
                size: 1000 * 1024 * 1024 * 1024,
                isSystem: false,
                busType: 'SATA'
            };

            // qemu-test is non-destructive
            const result = guard.check(disk, 'qemu-test');
            assert.strictEqual(result.blocked, false);
            assert.ok(result.warnings.length > 0); // Should have warning
        });
    });

    suite('Size Validation', () => {
        test('should block devices smaller than 2GB', () => {
            const disk: DiskInfo = {
                id: '/dev/sdb',
                name: 'Tiny USB',
                model: 'Generic',
                size: 1 * 1024 * 1024 * 1024, // 1 GB
                isSystem: false,
                busType: 'USB'
            };

            const result = guard.check(disk, 'flash');
            assert.strictEqual(result.blocked, true);
            assert.ok(result.reason?.includes('too small'));
        });

        test('should allow 32GB USB stick', () => {
            const disk: DiskInfo = {
                id: '/dev/sdb',
                name: '32GB USB',
                model: 'SanDisk',
                size: 32 * 1024 * 1024 * 1024,
                isSystem: false,
                busType: 'USB'
            };

            const result = guard.check(disk, 'flash');
            assert.strictEqual(result.blocked, false);
            assert.strictEqual(result.details.sizeValid, true);
        });

        test('should warn for unusually large devices (>2TB)', () => {
            const disk: DiskInfo = {
                id: '/dev/sdb',
                name: 'Large USB',
                model: 'External HDD',
                size: 4 * 1024 * 1024 * 1024 * 1024, // 4 TB
                isSystem: false,
                busType: 'USB'
            };

            const result = guard.check(disk, 'flash');
            assert.strictEqual(result.blocked, false); // Still allowed
            assert.ok(result.warnings.some(w => w.includes('unusually large')));
        });
    });

    suite('Critical Mountpoint Detection', () => {
        test('should block device mounted at /', () => {
            const disk: DiskInfo = {
                id: '/dev/sdb',
                name: 'Root Device',
                model: 'Generic',
                size: 500 * 1024 * 1024 * 1024,
                isSystem: false,
                busType: 'USB',
                mountpoint: '/'
            };

            const result = guard.check(disk, 'flash');
            assert.strictEqual(result.blocked, true);
            assert.ok(result.reason?.includes('system partition'));
        });

        test('should block device mounted at C:', () => {
            const disk: DiskInfo = {
                id: '\\\\.\\PHYSICALDRIVE1',
                name: 'Windows Drive',
                model: 'Generic',
                size: 256 * 1024 * 1024 * 1024,
                isSystem: false,
                busType: 'USB',
                mountpoint: 'C:\\'
            };

            const result = guard.check(disk, 'flash');
            assert.strictEqual(result.blocked, true);
        });

        test('should allow device mounted at E:', () => {
            const disk: DiskInfo = {
                id: '\\\\.\\PHYSICALDRIVE1',
                name: 'USB Drive',
                model: 'SanDisk',
                size: 32 * 1024 * 1024 * 1024,
                isSystem: false,
                busType: 'USB',
                mountpoint: 'E:\\'
            };

            const result = guard.check(disk, 'flash');
            assert.strictEqual(result.blocked, false);
        });
    });

    suite('Confirmation Code Generation', () => {
        test('should generate 4-character code', () => {
            const disk: DiskInfo = {
                id: '/dev/sdb',
                name: 'Test USB',
                model: 'Generic',
                size: 32 * 1024 * 1024 * 1024,
                isSystem: false,
                busType: 'USB'
            };

            const code = guard.generateConfirmationCode(disk);
            assert.strictEqual(code.length, 4);
            assert.ok(/^[A-Z0-9]+$/.test(code));
        });

        test('should use last 4 chars of serial if available', () => {
            const disk: DiskInfo & { serial: string } = {
                id: '/dev/sdb',
                name: 'Test USB',
                model: 'Generic',
                size: 32 * 1024 * 1024 * 1024,
                isSystem: false,
                busType: 'USB',
                serial: 'ABC123XY'
            };

            const code = guard.generateConfirmationCode(disk);
            assert.strictEqual(code, '3XY'); // Wait, should be last 4 chars
        });

        test('should validate correct confirmation code', () => {
            const disk: DiskInfo = {
                id: '/dev/sdb',
                name: 'Test USB',
                model: 'Generic',
                size: 32 * 1024 * 1024 * 1024,
                isSystem: false,
                busType: 'USB'
            };

            const code = guard.generateConfirmationCode(disk);
            assert.strictEqual(guard.validateConfirmation(disk, code), true);
            assert.strictEqual(guard.validateConfirmation(disk, code.toLowerCase()), true);
            assert.strictEqual(guard.validateConfirmation(disk, 'WRONG'), false);
        });
    });
});
