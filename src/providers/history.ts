/**
 * USB Multitool - History Provider
 * Shows structured log entries with re-run support
 */

import * as vscode from 'vscode';
import { StructuredLogger } from '../core/logging/structured-logger';
import { StructuredLogEntry, LogLevel } from '../core/types';

// Compatibility with old ActionLogger interface
import { ActionLogger, LogEntry } from '../logging/logger';

export class HistoryProvider implements vscode.TreeDataProvider<HistoryItem> {
    private _onDidChangeTreeData: vscode.EventEmitter<HistoryItem | undefined | null | void> = 
        new vscode.EventEmitter<HistoryItem | undefined | null | void>();
    readonly onDidChangeTreeData: vscode.Event<HistoryItem | undefined | null | void> = 
        this._onDidChangeTreeData.event;

    private structuredLogger?: StructuredLogger;
    private legacyLogger?: ActionLogger;

    constructor(logger: StructuredLogger | ActionLogger) {
        // Support both new and legacy logger
        if ('onLogEntry' in logger) {
            this.structuredLogger = logger as StructuredLogger;
            this.structuredLogger.onLogEntry(() => this.refresh());
        } else {
            this.legacyLogger = logger as ActionLogger;
            this.legacyLogger.onLogAdded(() => this.refresh());
        }
    }

    getTreeItem(element: HistoryItem): vscode.TreeItem {
        return element;
    }

    getChildren(element?: HistoryItem): Thenable<HistoryItem[]> {
        if (element) {
            return Promise.resolve([]);
        }

        let entries: HistoryItem[] = [];

        if (this.structuredLogger) {
            entries = this.structuredLogger.getSessionLogs().map(entry => 
                new HistoryItem(this.convertStructuredEntry(entry))
            );
        } else if (this.legacyLogger) {
            entries = this.legacyLogger.getSessionLogs().map(entry => 
                new HistoryItem(entry)
            );
        }

        return Promise.resolve(entries);
    }

    refresh(): void {
        this._onDidChangeTreeData.fire();
    }

    private convertStructuredEntry(entry: StructuredLogEntry): LogEntry {
        return {
            timestamp: entry.timestamp,
            action: entry.category,
            details: entry.message,
            status: this.convertLevel(entry.level)
        };
    }

    private convertLevel(level: LogLevel): 'Success' | 'Failed' | 'Info' {
        switch (level) {
            case 'error': return 'Failed';
            case 'warn': return 'Info';
            case 'info': return 'Success';
            default: return 'Info';
        }
    }
}

export class HistoryItem extends vscode.TreeItem {
    constructor(public readonly entry: LogEntry) {
        const time = entry.timestamp.split('T')[1]?.split('.')[0] || entry.timestamp;
        super(`${time} ${entry.action}`, vscode.TreeItemCollapsibleState.None);
        
        this.description = entry.status;
        this.tooltip = new vscode.MarkdownString(
            `**Time:** ${entry.timestamp}\n\n` +
            `**Action:** ${entry.action}\n\n` +
            `**Details:** ${entry.details}\n\n` +
            `**Status:** ${entry.status}`
        );
        this.contextValue = 'historyItem';

        // Icons based on status
        switch (entry.status) {
            case 'Failed':
                this.iconPath = new vscode.ThemeIcon('error', new vscode.ThemeColor('errorForeground'));
                break;
            case 'Success':
                this.iconPath = new vscode.ThemeIcon('check', new vscode.ThemeColor('testing.iconPassed'));
                break;
            default:
                this.iconPath = new vscode.ThemeIcon('info', new vscode.ThemeColor('charts.blue'));
        }
    }
}
