"use strict";
/**
 * USB Multitool - History Provider
 * Shows structured log entries with re-run support
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.HistoryItem = exports.HistoryProvider = void 0;
const vscode = __importStar(require("vscode"));
class HistoryProvider {
    constructor(logger) {
        this._onDidChangeTreeData = new vscode.EventEmitter();
        this.onDidChangeTreeData = this._onDidChangeTreeData.event;
        // Support both new and legacy logger
        if ('onLogEntry' in logger) {
            this.structuredLogger = logger;
            this.structuredLogger.onLogEntry(() => this.refresh());
        }
        else {
            this.legacyLogger = logger;
            this.legacyLogger.onLogAdded(() => this.refresh());
        }
    }
    getTreeItem(element) {
        return element;
    }
    getChildren(element) {
        if (element) {
            return Promise.resolve([]);
        }
        let entries = [];
        if (this.structuredLogger) {
            entries = this.structuredLogger.getSessionLogs().map(entry => new HistoryItem(this.convertStructuredEntry(entry)));
        }
        else if (this.legacyLogger) {
            entries = this.legacyLogger.getSessionLogs().map(entry => new HistoryItem(entry));
        }
        return Promise.resolve(entries);
    }
    refresh() {
        this._onDidChangeTreeData.fire();
    }
    convertStructuredEntry(entry) {
        return {
            timestamp: entry.timestamp,
            action: entry.category,
            details: entry.message,
            status: this.convertLevel(entry.level)
        };
    }
    convertLevel(level) {
        switch (level) {
            case 'error': return 'Failed';
            case 'warn': return 'Info';
            case 'info': return 'Success';
            default: return 'Info';
        }
    }
}
exports.HistoryProvider = HistoryProvider;
class HistoryItem extends vscode.TreeItem {
    constructor(entry) {
        const time = entry.timestamp.split('T')[1]?.split('.')[0] || entry.timestamp;
        super(`${time} ${entry.action}`, vscode.TreeItemCollapsibleState.None);
        this.entry = entry;
        this.description = entry.status;
        this.tooltip = new vscode.MarkdownString(`**Time:** ${entry.timestamp}\n\n` +
            `**Action:** ${entry.action}\n\n` +
            `**Details:** ${entry.details}\n\n` +
            `**Status:** ${entry.status}`);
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
exports.HistoryItem = HistoryItem;
//# sourceMappingURL=history.js.map