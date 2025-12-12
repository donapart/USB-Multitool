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
exports.IsoDownloader = void 0;
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs"));
const https = __importStar(require("https"));
const crypto = __importStar(require("crypto"));
const path = __importStar(require("path"));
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