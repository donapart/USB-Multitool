/**
 * USB Multitool - Core Types
 * Zentrale Typdefinitionen für das Job-System und Operationen
 */

import { DiskInfo } from '../utils/system';

// ==================== JOB SYSTEM ====================

export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'canceled';

export type OperationType = 
    | 'flash' 
    | 'backup' 
    | 'restore' 
    | 'ventoy-init' 
    | 'ventoy-copy' 
    | 'wipe' 
    | 'download' 
    | 'qemu-test';

export interface JobProgress {
    percent: number;      // 0-100
    bytesWritten?: number;
    bytesTotal?: number;
    speed?: string;       // "45.2 MB/s"
    eta?: string;         // "2m 30s"
    currentStep?: string; // "Writing partition table..."
}

export interface Job {
    id: string;
    type: OperationType;
    status: JobStatus;
    createdAt: Date;
    startedAt?: Date;
    completedAt?: Date;
    progress: JobProgress;
    
    // Operation-specific params
    params: JobParams;
    
    // Result
    result?: JobResult;
    error?: JobError;
    
    // Cancellation
    cancellationToken?: AbortController;
}

export interface JobParams {
    // Common
    targetDevice?: DiskInfo;
    
    // Flash/Restore
    imagePath?: string;
    verify?: boolean;
    dryRun?: boolean;
    
    // Backup
    outputPath?: string;
    
    // Download
    url?: string;
    checksum?: string;
    checksumType?: 'sha256' | 'sha512' | 'md5';
    
    // Ventoy
    ventoyVersion?: string;
    
    // Label
    label?: string;
    ejectAfter?: boolean;
}

export interface JobResult {
    success: boolean;
    message: string;
    duration?: number;       // ms
    bytesProcessed?: number;
    verificationPassed?: boolean;
    outputPath?: string;     // For backup/download
}

export interface JobError {
    code: string;
    message: string;
    details?: string;
    recoverable: boolean;
    suggestion?: string;     // "Try running as Administrator"
}

// ==================== EXECUTION PLAN ====================

export interface ExecutionStep {
    order: number;
    action: string;           // "unmount", "wipe", "write", "verify"
    description: string;      // Human-readable
    target?: string;          // Device/path affected
    destructive: boolean;
    estimatedDuration?: string;
    command?: string;         // Actual command (for display in dry-run)
}

export interface ExecutionPlan {
    operation: OperationType;
    device: DiskInfo;
    imagePath?: string;
    steps: ExecutionStep[];
    warnings: string[];
    totalEstimatedTime?: string;
    requiresElevation: boolean;
}

// ==================== SAFETY ====================

export interface SafetyCheckResult {
    safe: boolean;
    blocked: boolean;
    reason?: string;
    warnings: string[];
    details: {
        isSystemDisk: boolean;
        isUSB: boolean;
        hasOSPartitions: boolean;
        sizeValid: boolean;
        serialKnown: boolean;
    };
}

export interface ConfirmationRequest {
    title: string;
    message: string;
    device: DiskInfo;
    operation: OperationType;
    plan: ExecutionPlan;
    
    // Typed confirmation
    confirmationCode: string;  // Last 4 chars of serial or generated
    inputPrompt: string;       // "Type 'AB12' to confirm"
}

export interface ConfirmationResult {
    confirmed: boolean;
    userInput?: string;
    timestamp: Date;
}

// ==================== LOGGING ====================

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface StructuredLogEntry {
    timestamp: string;       // ISO 8601
    level: LogLevel;
    category: string;        // "Safety", "Flash", "Job", etc.
    message: string;
    jobId?: string;
    operation?: OperationType;
    deviceId?: string;
    durationMs?: number;
    metadata?: Record<string, unknown>;
}

// ==================== EVENTS ====================

export interface JobEvent {
    type: 'created' | 'started' | 'progress' | 'completed' | 'failed' | 'canceled';
    job: Job;
    timestamp: Date;
}

export interface SafetyEvent {
    type: 'check-passed' | 'check-blocked' | 'confirmation-requested' | 'confirmation-received';
    deviceId: string;
    operation: OperationType;
    result?: SafetyCheckResult;
    timestamp: Date;
}
