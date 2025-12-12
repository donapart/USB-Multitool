"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HashVerifier = void 0;
const fs = require("fs");
const crypto = require("crypto");
const vscode = require("vscode");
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