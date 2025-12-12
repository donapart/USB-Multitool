"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IsoDownloader = void 0;
const vscode = require("vscode");
const fs = require("fs");
const https = require("https");
const crypto = require("crypto");
const path = require("path");
class IsoDownloader {
    async download(url, destPath, checksum, checksumType = 'sha256') {
        return new Promise((resolve, reject) => {
            const file = fs.createWriteStream(destPath);
            vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: `Downloading ${path.basename(destPath)}...`,
                cancellable: true
            }, (progress, token) => {
                return new Promise((subResolve, subReject) => {
                    const req = https.get(url, (response) => {
                        if (response.statusCode !== 200) {
                            file.close();
                            fs.unlink(destPath, () => { }); // delete partial
                            subReject(new Error(`Failed to download: ${response.statusCode}`));
                            return;
                        }
                        const totalLen = parseInt(response.headers['content-length'] || '0', 10);
                        let curLen = 0;
                        response.pipe(file);
                        response.on('data', (chunk) => {
                            if (token.isCancellationRequested) {
                                req.destroy();
                                file.close();
                                fs.unlink(destPath, () => { });
                                subReject(new Error('Cancelled'));
                                return;
                            }
                            curLen += chunk.length;
                            if (totalLen > 0) {
                                const percentage = (curLen / totalLen) * 100;
                                progress.report({ message: `${percentage.toFixed(1)}%`, increment: 0 });
                            }
                            else {
                                progress.report({ message: `${(curLen / 1024 / 1024).toFixed(1)} MB`, increment: 0 });
                            }
                        });
                        file.on('finish', async () => {
                            file.close();
                            // Verify Checksum if provided
                            if (checksum) {
                                try {
                                    progress.report({ message: 'Verifying Checksum...' });
                                    const valid = await this.verifyChecksum(destPath, checksum, checksumType);
                                    if (!valid) {
                                        subReject(new Error('Checksum Mismatch! File might be corrupted.'));
                                    }
                                    else {
                                        subResolve();
                                    }
                                }
                                catch (e) {
                                    subReject(e);
                                }
                            }
                            else {
                                subResolve();
                            }
                        });
                    });
                    req.on('error', (err) => {
                        fs.unlink(destPath, () => { });
                        subReject(err);
                    });
                });
            }).then(resolve, reject);
        });
    }
    verifyChecksum(filePath, expected, algo) {
        return new Promise((resolve, reject) => {
            const stream = fs.createReadStream(filePath);
            const hash = crypto.createHash(algo);
            stream.on('data', (data) => hash.update(data));
            stream.on('end', () => {
                const calculated = hash.digest('hex');
                if (calculated.toLowerCase() === expected.toLowerCase()) {
                    resolve(true);
                }
                else {
                    console.error(`Checksum mismatch: Expected ${expected}, got ${calculated}`);
                    resolve(false);
                }
            });
            stream.on('error', reject);
        });
    }
}
exports.IsoDownloader = IsoDownloader;
//# sourceMappingURL=downloader.js.map