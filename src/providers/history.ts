import * as vscode from 'vscode';
import { ActionLogger, LogEntry } from '../logging/logger';

export class HistoryProvider implements vscode.TreeDataProvider<HistoryItem> {
    private _onDidChangeTreeData: vscode.EventEmitter<HistoryItem | undefined | null | void> = new vscode.EventEmitter<HistoryItem | undefined | null | void>();
    readonly onDidChangeTreeData: vscode.Event<HistoryItem | undefined | null | void> = this._onDidChangeTreeData.event;

    constructor(private logger: ActionLogger) {
        this.logger.onLogAdded(() => this.refresh());
    }

    getTreeItem(element: HistoryItem): vscode.TreeItem {
        return element;
    }

    getChildren(element?: HistoryItem): Thenable<HistoryItem[]> {
        if (element) {
            return Promise.resolve([]);
        } else {
            return Promise.resolve(
                this.logger.getSessionLogs().map(entry => new HistoryItem(entry))
            );
        }
    }

    refresh(): void {
        this._onDidChangeTreeData.fire();
    }
}

export class HistoryItem extends vscode.TreeItem {
    constructor(public readonly entry: LogEntry) {
        // Format time HH:MM:SS
        const time = entry.timestamp.split('T')[1].split('.')[0];
        super(`${time} ${entry.action}`, vscode.TreeItemCollapsibleState.None);
        this.description = entry.status;
        this.tooltip = `${entry.timestamp}\nAction: ${entry.action}\nDetails: ${entry.details}`;
        this.contextValue = 'historyItem';
        
        if (entry.status === 'Failed') {
            this.iconPath = new vscode.ThemeIcon('error');
        } else if (entry.status === 'Success') {
            this.iconPath = new vscode.ThemeIcon('check');
        } else {
            this.iconPath = new vscode.ThemeIcon('info');
        }
    }
}
