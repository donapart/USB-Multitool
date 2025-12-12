"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ActionLogger = void 0;
const vscode = require("vscode");
const fs = require("fs");
const path = require("path");
class ActionLogger {
    constructor(workspaceRoot) {
        this._onLogAdded = new vscode.EventEmitter();
        this.onLogAdded = this._onLogAdded.event;
        this.sessionLogs = [];
        if (workspaceRoot) {
            const logDir = path.join(workspaceRoot, 'logs');
            if (!fs.existsSync(logDir)) {
                try {
                    fs.mkdirSync(logDir, { recursive: true });
                }
                catch (e) {
                    console.error('Failed to create log dir', e);
                }
            }
            this.logFile = path.join(logDir, 'audit.log');
        }
    }
    log(action, details, status = 'Info') {
        const entry = {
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
                if (err)
                    console.error('Failed to write log', err);
            });
        }
    }
    getSessionLogs() {
        return this.sessionLogs;
    }
}
exports.ActionLogger = ActionLogger;
//# sourceMappingURL=logger.js.map