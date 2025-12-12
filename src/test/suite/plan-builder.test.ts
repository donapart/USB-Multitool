/**
 * USB Multitool - Plan Builder Unit Tests
 */

import * as assert from 'assert';
import { PlanBuilder } from '../../core/safety/plan-builder';
import { ElevationChecker } from '../../core/safety/elevation';
import { DiskInfo } from '../../utils/system';

suite('PlanBuilder Test Suite', () => {
    let planBuilder: PlanBuilder;
    let mockElevationChecker: ElevationChecker;

    setup(() => {
        mockElevationChecker = new ElevationChecker();
        planBuilder = new PlanBuilder(mockElevationChecker);
    });

    const createTestDisk = (overrides?: Partial<DiskInfo>): DiskInfo => ({
        id: '/dev/sdb',
        name: 'Test USB',
        model: 'SanDisk Ultra',
        size: 32 * 1024 * 1024 * 1024,
        isSystem: false,
        busType: 'USB',
        mountpoint: '/media/usb',
        ...overrides
    });

    suite('Flash Plan Generation', () => {
        test('should generate flash plan with correct steps', () => {
            const disk = createTestDisk();
            const plan = planBuilder.buildPlan('flash', disk, {
                imagePath: '/path/to/image.iso',
                verify: false,
                dryRun: false
            });

            assert.strictEqual(plan.operation, 'flash');
            assert.ok(plan.steps.length >= 3);
            
            // Check required steps exist
            const actions = plan.steps.map(s => s.action);
            assert.ok(actions.includes('validate'));
            assert.ok(actions.includes('unmount'));
            assert.ok(actions.includes('write'));
            assert.ok(actions.includes('sync'));
        });

        test('should include verify step when verify=true', () => {
            const disk = createTestDisk();
            const plan = planBuilder.buildPlan('flash', disk, {
                imagePath: '/path/to/image.iso',
                verify: true,
                dryRun: false
            });

            const actions = plan.steps.map(s => s.action);
            assert.ok(actions.includes('verify'));
        });

        test('should mark dry-run plan correctly', () => {
            const disk = createTestDisk();
            const plan = planBuilder.buildPlan('flash', disk, {
                imagePath: '/path/to/image.iso',
                verify: false,
                dryRun: true
            });

            const dryRunStep = plan.steps.find(s => s.action === 'dry-run');
            assert.ok(dryRunStep);
            assert.strictEqual(dryRunStep?.destructive, false);
            assert.ok(plan.warnings.some(w => w.includes('DRY RUN')));
        });

        test('should include eject step when ejectAfter=true', () => {
            const disk = createTestDisk();
            const plan = planBuilder.buildPlan('flash', disk, {
                imagePath: '/path/to/image.iso',
                ejectAfter: true,
                dryRun: false
            });

            const actions = plan.steps.map(s => s.action);
            assert.ok(actions.includes('eject'));
        });
    });

    suite('Wipe Plan Generation', () => {
        test('should generate wipe plan with destructive steps', () => {
            const disk = createTestDisk();
            const plan = planBuilder.buildPlan('wipe', disk, {});

            assert.strictEqual(plan.operation, 'wipe');
            
            // Wipe should have destructive steps
            const destructiveSteps = plan.steps.filter(s => s.destructive);
            assert.ok(destructiveSteps.length >= 2);
            
            // Should have strong warnings
            assert.ok(plan.warnings.some(w => w.includes('PERMANENTLY DESTROYED')));
        });
    });

    suite('Ventoy Plan Generation', () => {
        test('should generate ventoy-init plan', () => {
            const disk = createTestDisk();
            const plan = planBuilder.buildPlan('ventoy-init', disk, {
                ventoyVersion: '1.0.97'
            });

            assert.strictEqual(plan.operation, 'ventoy-init');
            
            const actions = plan.steps.map(s => s.action);
            assert.ok(actions.includes('unmount'));
            assert.ok(actions.includes('ventoy-install'));
            assert.ok(actions.includes('mount'));
        });
    });

    suite('Backup Plan Generation', () => {
        test('should generate non-destructive backup plan', () => {
            const disk = createTestDisk();
            const plan = planBuilder.buildPlan('backup', disk, {
                outputPath: '/path/to/backup.img'
            });

            assert.strictEqual(plan.operation, 'backup');
            
            // Backup should have no destructive steps
            const destructiveSteps = plan.steps.filter(s => s.destructive);
            assert.strictEqual(destructiveSteps.length, 0);
            
            const actions = plan.steps.map(s => s.action);
            assert.ok(actions.includes('check-space'));
            assert.ok(actions.includes('read'));
            assert.ok(actions.includes('checksum'));
        });
    });

    suite('Elevation Requirements', () => {
        test('flash operation should require elevation', () => {
            const disk = createTestDisk();
            const plan = planBuilder.buildPlan('flash', disk, {});
            assert.strictEqual(plan.requiresElevation, true);
        });

        test('wipe operation should require elevation', () => {
            const disk = createTestDisk();
            const plan = planBuilder.buildPlan('wipe', disk, {});
            assert.strictEqual(plan.requiresElevation, true);
        });

        test('download operation should not require elevation', () => {
            const disk = createTestDisk();
            const plan = planBuilder.buildPlan('download', disk, {});
            assert.strictEqual(plan.requiresElevation, false);
        });
    });

    suite('Warnings Generation', () => {
        test('should warn if device is mounted', () => {
            const disk = createTestDisk({ mountpoint: '/media/usb' });
            const plan = planBuilder.buildPlan('flash', disk, {});
            
            assert.ok(plan.warnings.some(w => w.includes('mounted')));
        });

        test('should warn if bus type is not USB', () => {
            const disk = createTestDisk({ busType: 'SATA' });
            const plan = planBuilder.buildPlan('flash', disk, {});
            
            assert.ok(plan.warnings.some(w => w.includes('not be USB')));
        });
    });

    suite('Time Estimation', () => {
        test('should calculate total estimated time', () => {
            const disk = createTestDisk();
            const plan = planBuilder.buildPlan('flash', disk, {
                imagePath: '/path/to/image.iso'
            });

            assert.ok(plan.totalEstimatedTime);
            // Should be a valid time string like "5m" or "1h 30m"
            assert.ok(/\d+(s|m|h)/.test(plan.totalEstimatedTime));
        });
    });

    suite('Step Details', () => {
        test('each step should have required properties', () => {
            const disk = createTestDisk();
            const plan = planBuilder.buildPlan('flash', disk, {
                imagePath: '/path/to/image.iso'
            });

            for (const step of plan.steps) {
                assert.ok(typeof step.order === 'number');
                assert.ok(typeof step.action === 'string');
                assert.ok(typeof step.description === 'string');
                assert.ok(typeof step.destructive === 'boolean');
            }
        });

        test('destructive steps should have target', () => {
            const disk = createTestDisk();
            const plan = planBuilder.buildPlan('flash', disk, {
                imagePath: '/path/to/image.iso',
                dryRun: false
            });

            const destructiveSteps = plan.steps.filter(s => s.destructive);
            for (const step of destructiveSteps) {
                assert.ok(step.target, `Step "${step.action}" should have target`);
            }
        });
    });
});
