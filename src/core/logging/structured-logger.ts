/**
 * USB Multitool - Structured Logger
 * JSON Lines logging with Output Channel integration
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { LogLevel, StructuredLogEntry, OperationType } from '../types';

export interface LogOptions {
    jobId?: string;
    operation?: OperationType;
    deviceId?: string;
    durationMs?: number;
    metadata?: Record<string, unknown>;
}

export class StructuredLogger {
    private outputChannel: vscode.OutputChannel;
    private logFile: string | undefined;
    private sessionLogs: StructuredLogEntry[] = [];
    
    private _onLogEntry = new vscode.EventEmitter<StructuredLogEntry>();
    public readonly onLogEntry = this._onLogEntry.event;

    constructor(
        private workspaceRoot: string | undefined,
        private extensionName: string = 'USB Multitool'
    ) {
        // Create Output Channel
        this.outputChannel = vscode.window.createOutputChannel(extensionName, { log: true });
        
        // Setup log file
        if (workspaceRoot) {
            const logDir = path.join(workspaceRoot, '.usb-multitool', 'logs');
            try {
                fs.mkdirSync(logDir, { recursive: true });
                const date = new Date().toISOString().split('T')[0];
                this.logFile = path.join(logDir, `audit-${date}.jsonl`);
            } catch (e) {
                console.error('Failed to create log directory', e);
            }
        }
    }

    /**
     * Log a message with structured data
     */
    public log(
        level: LogLevel, 
        category: string, 
        message: string, 
        options: LogOptions = {}
    ): void {
        const entry: StructuredLogEntry = {
            timestamp: new Date().toISOString(),
            level,
            category,
            message,
            ...options
        };

        // Store in session
        this.sessionLogs.unshift(entry);
        if (this.sessionLogs.length > 1000) {
            this.sessionLogs.pop(); // Keep max 1000 entries
        }

        // Write to Output Channel
        this.writeToOutputChannel(entry);

        // Write to file (JSON Lines)
        this.writeToFile(entry);

        // Emit event
        this._onLogEntry.fire(entry);
    }

    /**
     * Convenience methods
     */
    public debug(category: string, message: string, options?: LogOptions): void {
        this.log('debug', category, message, options);
    }

    public info(category: string, message: string, options?: LogOptions): void {
        this.log('info', category, message, options);
    }

    public warn(category: string, message: string, options?: LogOptions): void {
        this.log('warn', category, message, options);
    }

    public error(category: string, message: string, options?: LogOptions): void {
        this.log('error', category, message, options);
    }

    /**
     * Log job start
     */
    public logJobStart(jobId: string, operation: OperationType, deviceId?: string): void {
        this.info('Job', `Started: ${operation}`, { jobId, operation, deviceId });
    }

    /**
     * Log job completion
     */
    public logJobComplete(jobId: string, operation: OperationType, durationMs: number): void {
        this.info('Job', `Completed: ${operation}`, { jobId, operation, durationMs });
    }

    /**
     * Log job failure
     */
    public logJobFailed(jobId: string, operation: OperationType, error: string): void {
        this.error('Job', `Failed: ${operation} - ${error}`, { jobId, operation });
    }

    /**
     * Log safety check
     */
    public logSafetyCheck(
        deviceId: string, 
        operation: OperationType, 
        passed: boolean, 
        reason?: string
    ): void {
        if (passed) {
            this.info('Safety', `Check passed for ${deviceId}`, { operation, deviceId });
        } else {
            this.warn('Safety', `Check blocked for ${deviceId}: ${reason}`, { operation, deviceId });
        }
    }

    /**
     * Get session logs
     */
    public getSessionLogs(): StructuredLogEntry[] {
        return [...this.sessionLogs];
    }

    /**
     * Get logs by level
     */
    public getLogsByLevel(level: LogLevel): StructuredLogEntry[] {
        return this.sessionLogs.filter(l => l.level === level);
    }

    /**
     * Get logs for a job
     */
    public getJobLogs(jobId: string): StructuredLogEntry[] {
        return this.sessionLogs.filter(l => l.jobId === jobId);
    }

    /**
     * Show output channel
     */
    public show(): void {
        this.outputChannel.show();
    }

    /**
     * Clear session logs
     */
    public clearSession(): void {
        this.sessionLogs = [];
    }

    private writeToOutputChannel(entry: StructuredLogEntry): void {
        const levelIcon = {
            debug: '🔍',
            info: 'ℹ️',
            warn: '⚠️',
            error: '❌'
        }[entry.level];

        const time = entry.timestamp.split('T')[1].split('.')[0];
        let line = `[${time}] ${levelIcon} [${entry.category}] ${entry.message}`;
        
        if (entry.jobId) {
            line += ` (Job: ${entry.jobId})`;
        }
        if (entry.deviceId) {
            line += ` [Device: ${entry.deviceId}]`;
        }
        if (entry.durationMs) {
            line += ` (${entry.durationMs}ms)`;
        }

        switch (entry.level) {
            case 'debug':
                this.outputChannel.appendLine(line);
                break;
            case 'info':
                this.outputChannel.appendLine(line);
                break;
            case 'warn':
                this.outputChannel.appendLine(line);
                break;
            case 'error':
                this.outputChannel.appendLine(line);
                break;
        }
    }

    private writeToFile(entry: StructuredLogEntry): void {
        if (!this.logFile) return;

        try {
            const line = JSON.stringify(entry) + '\n';
            fs.appendFileSync(this.logFile, line, 'utf8');
        } catch (e) {
            // Silent fail for file logging
            console.error('Failed to write log to file', e);
        }
    }

    /**
     * Read log file entries
     */
    public async readLogFile(): Promise<StructuredLogEntry[]> {
        if (!this.logFile || !fs.existsSync(this.logFile)) {
            return [];
        }

        try {
            const content = fs.readFileSync(this.logFile, 'utf8');
            const lines = content.trim().split('\n').filter(Boolean);
            return lines.map(line => JSON.parse(line) as StructuredLogEntry);
        } catch (e) {
            console.error('Failed to read log file', e);
            return [];
        }
    }

    public dispose(): void {
        this.outputChannel.dispose();
        this._onLogEntry.dispose();
    }
}
