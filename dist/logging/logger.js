"use strict";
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
exports.ActionLogger = void 0;
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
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