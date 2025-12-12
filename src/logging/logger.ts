import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

export interface LogEntry {
    timestamp: string;
    action: string;
    details: string;
    status: 'Success' | 'Failed' | 'Info';
}

export class ActionLogger {
    private logFile: string | undefined;
    private _onLogAdded = new vscode.EventEmitter<LogEntry>();
    public readonly onLogAdded = this._onLogAdded.event;
    private sessionLogs: LogEntry[] = [];

    constructor(workspaceRoot: string | undefined) {
        if (workspaceRoot) {
            const logDir = path.join(workspaceRoot, 'logs');
            if (!fs.existsSync(logDir)) {
                try {
                    fs.mkdirSync(logDir, { recursive: true });
                } catch (e) {
                    console.error('Failed to create log dir', e);
                }
            }
            this.logFile = path.join(logDir, 'audit.log');
        }
    }

    public log(action: string, details: string, status: 'Success' | 'Failed' | 'Info' = 'Info') {
        const entry: LogEntry = {
            timestamp: new Date().toISOString(),
            action,
            details,
            status
        };
        
        this.sessionLogs.unshift(entry); // Newest first
        this._onLogAdded.fire(entry);

        if (this.logFile) {
            const line = `[${entry.timestamp}] [${entry.status}] ${entry.action}: ${entry.details}\n`;
            fs.appendFile(this.logFile, line, err => {
                if (err) console.error('Failed to write log', err);
            });
        }
    }

    public getSessionLogs(): LogEntry[] {
        return this.sessionLogs;
    }
}
