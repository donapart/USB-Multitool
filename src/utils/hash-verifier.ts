import * as fs from 'fs';
import * as crypto from 'crypto';
import * as vscode from 'vscode';

export class HashVerifier {
    
    public async calculateHash(filePath: string, algorithm: string = 'sha256'): Promise<string> {
        return new Promise((resolve, reject) => {
            const hash = crypto.createHash(algorithm);
            const stream = fs.createReadStream(filePath);
            
            stream.on('data', data => hash.update(data));
            stream.on('end', () => resolve(hash.digest('hex')));
            stream.on('error', reject);
        });
    }

    public async verifyFlash(
        sourcePath: string, 
        devicePath: string, 
        sourceSize: number
    ): Promise<{ valid: boolean; sourceHash: string; deviceHash: string }> {
        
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

    private hashDevicePartial(devicePath: string, bytesToRead: number): Promise<string> {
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
