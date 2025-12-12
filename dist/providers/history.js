"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HistoryItem = exports.HistoryProvider = void 0;
const vscode = require("vscode");
class HistoryProvider {
    constructor(logger) {
        this.logger = logger;
        this._onDidChangeTreeData = new vscode.EventEmitter();
        this.onDidChangeTreeData = this._onDidChangeTreeData.event;
        this.logger.onLogAdded(() => this.refresh());
    }
    getTreeItem(element) {
        return element;
    }
    getChildren(element) {
        if (element) {
            return Promise.resolve([]);
        }
        else {
            return Promise.resolve(this.logger.getSessionLogs().map(entry => new HistoryItem(entry)));
        }
    }
    refresh() {
        this._onDidChangeTreeData.fire();
    }
}
exports.HistoryProvider = HistoryProvider;
class HistoryItem extends vscode.TreeItem {
    constructor(entry) {
        // Format time HH:MM:SS
        const time = entry.timestamp.split('T')[1].split('.')[0];
        super(`${time} ${entry.action}`, vscode.TreeItemCollapsibleState.None);
        this.entry = entry;
        this.description = entry.status;
        this.tooltip = `${entry.timestamp}\nAction: ${entry.action}\nDetails: ${entry.details}`;
        this.contextValue = 'historyItem';
        if (entry.status === 'Failed') {
            this.iconPath = new vscode.ThemeIcon('error');
        }
        else if (entry.status === 'Success') {
            this.iconPath = new vscode.ThemeIcon('check');
        }
        else {
            this.iconPath = new vscode.ThemeIcon('info');
        }
    }
}
exports.HistoryItem = HistoryItem;
//# sourceMappingURL=history.js.map