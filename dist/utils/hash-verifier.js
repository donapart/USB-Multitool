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
exports.HashVerifier = void 0;
const fs = __importStar(require("fs"));
const crypto = __importStar(require("crypto"));
const vscode = __importStar(require("vscode"));
class HashVerifier {
    async calculateHash(filePath, algorithm = 'sha256') {
        return new Promise((resolve, reject) => {
            const hash = crypto.createHash(algorithm);
            const stream = fs.createReadStream(filePath);
            stream.on('data', data => hash.update(data));
            stream.on('end', () => resolve(hash.digest('hex')));
            stream.on('error', reject);
        });
    }
    async verifyFlash(sourcePath, devicePath, sourceSize) {
        return vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Verifying Flash...',
            cancellable: false
        }, async (progress) => {
            progress.report({ message: 'Hashing source image...' });
            const sourceHash = await this.calculateHash(sourcePath);
            progress.report({ message: 'Hashing written data on device...' });
            // For device, we need to read only the bytes we wrote (sourceSize)
            const deviceHash = await this.hashDevicePartial(devicePath, sourceSize);
            return {
                valid: sourceHash === deviceHash,
                sourceHash,
                deviceHash
            };
        });
    }
    hashDevicePartial(devicePath, bytesToRead) {
        return new Promise((resolve, reject) => {
            const hash = crypto.createHash('sha256');
            const stream = fs.createReadStream(devicePath, {
                start: 0,
                end: bytesToRead - 1
            });
            stream.on('data', data => hash.update(data));
            stream.on('end', () => resolve(hash.digest('hex')));
            stream.on('error', (err) => {
                // On Windows/Linux reading raw device might need elevation
                // Return error hash to indicate failure
                console.error('Device hash failed:', err);
                resolve('ERROR_READING_DEVICE');
            });
        });
    }
}
exports.HashVerifier = HashVerifier;
//# sourceMappingURL=hash-verifier.js.map