/**
 * USB Multitool - Progress Parser
 * Parses dd output to extract progress, speed, and ETA
 */

export interface ProgressInfo {
    bytesWritten: number;
    bytesTotal?: number;
    percent: number;
    speed: string;      // "45.2 MB/s"
    speedBytes: number; // Bytes per second
    eta?: string;       // "2m 30s"
    etaSeconds?: number;
}

export class ProgressParser {
    private static readonly DD_PROGRESS_REGEX = /(\d+)\+(\d+)\s+records\s+in\s+(\d+)\+(\d+)\s+records\s+out\s+(\d+)\s+bytes\s+\(([\d.]+)\s+([KMGT]?B)\/s\)/;
    private static readonly DD_PROGRESS_SIMPLE_REGEX = /(\d+)\s+bytes\s+\(([\d.]+)\s+([KMGT]?B)\/s\)/;
    private static readonly DD_PROGRESS_PERCENT_REGEX = /(\d+)%/;
    
    // Modern dd with status=progress format:
    // 12345678 bytes (12 MB, 12 MiB) copied, 1.23 s, 10.0 MB/s
    // or: 12345678/98765432 bytes (12/98 MB, 12/98 MiB) copied, 1.23 s, 10.0 MB/s
    private static readonly DD_STATUS_PROGRESS_REGEX = /(\d+)\/(\d+)?\s+bytes\s+\(([\d.]+)\/([\d.]+)?\s+([KMGT]?B),\s+([\d.]+)\/([\d.]+)?\s+([KMGT]?B)\)\s+copied,\s+([\d.]+)\s+s,\s+([\d.]+)\s+([KMGT]?B)\/s/;
    private static readonly DD_STATUS_SIMPLE_REGEX = /(\d+)\s+bytes\s+\(([\d.]+)\s+([KMGT]?B),\s+([\d.]+)\s+([KMGT]?B)\)\s+copied,\s+([\d.]+)\s+s,\s+([\d.]+)\s+([KMGT]?B)\/s/;

    /**
     * Parse a line of dd output
     */
    public static parse(line: string, totalBytes?: number): ProgressInfo | null {
        // Try modern status=progress format first
        let match = line.match(this.DD_STATUS_PROGRESS_REGEX);
        if (match) {
            const bytesWritten = parseInt(match[1]);
            const bytesTotal = match[2] ? parseInt(match[2]) : totalBytes;
            const speed = parseFloat(match[10]);
            const speedUnit = match[11];
            const elapsed = parseFloat(match[9]);
            
            const speedBytes = this.toBytes(speed, speedUnit);
            const percent = bytesTotal ? (bytesWritten / bytesTotal) * 100 : 0;
            const remaining = bytesTotal && speedBytes > 0 
                ? (bytesTotal - bytesWritten) / speedBytes 
                : undefined;
            
            return {
                bytesWritten,
                bytesTotal,
                percent: Math.min(100, percent),
                speed: `${speed.toFixed(1)} ${speedUnit}/s`,
                speedBytes,
                eta: remaining !== undefined ? this.formatTime(remaining) : undefined,
                etaSeconds: remaining
            };
        }
        
        // Try simple status=progress format
        match = line.match(this.DD_STATUS_SIMPLE_REGEX);
        if (match) {
            const bytesWritten = parseInt(match[1]);
            const speed = parseFloat(match[7]);
            const speedUnit = match[8];
            const elapsed = parseFloat(match[6]);
            
            const speedBytes = this.toBytes(speed, speedUnit);
            const percent = totalBytes ? (bytesWritten / totalBytes) * 100 : 0;
            const remaining = totalBytes && speedBytes > 0 
                ? (totalBytes - bytesWritten) / speedBytes 
                : undefined;
            
            return {
                bytesWritten,
                bytesTotal: totalBytes,
                percent: Math.min(100, percent),
                speed: `${speed.toFixed(1)} ${speedUnit}/s`,
                speedBytes,
                eta: remaining !== undefined ? this.formatTime(remaining) : undefined,
                etaSeconds: remaining
            };
        }
        
        // Try old-style dd progress
        match = line.match(this.DD_PROGRESS_REGEX);
        if (match) {
            const recordsIn = parseInt(match[1]);
            const recordsOut = parseInt(match[3]);
            const bytes = parseInt(match[5]);
            const speed = parseFloat(match[6]);
            const speedUnit = match[7];
            
            const speedBytes = this.toBytes(speed, speedUnit);
            const percent = totalBytes ? (bytes / totalBytes) * 100 : 0;
            const remaining = totalBytes && speedBytes > 0 
                ? (totalBytes - bytes) / speedBytes 
                : undefined;
            
            return {
                bytesWritten: bytes,
                bytesTotal: totalBytes,
                percent: Math.min(100, percent),
                speed: `${speed.toFixed(1)} ${speedUnit}/s`,
                speedBytes,
                eta: remaining !== undefined ? this.formatTime(remaining) : undefined,
                etaSeconds: remaining
            };
        }
        
        // Try percent-only format
        match = line.match(this.DD_PROGRESS_PERCENT_REGEX);
        if (match && totalBytes) {
            const percent = parseInt(match[1]);
            const bytesWritten = (percent / 100) * totalBytes;
            
            return {
                bytesWritten,
                bytesTotal: totalBytes,
                percent: Math.min(100, percent),
                speed: 'Unknown',
                speedBytes: 0
            };
        }
        
        return null;
    }

    /**
     * Parse multiple lines and return the most recent progress
     */
    public static parseLines(lines: string[], totalBytes?: number): ProgressInfo | null {
        // Process lines in reverse to get the latest progress
        for (let i = lines.length - 1; i >= 0; i--) {
            const progress = this.parse(lines[i], totalBytes);
            if (progress) {
                return progress;
            }
        }
        return null;
    }

    /**
     * Convert size with unit to bytes
     */
    private static toBytes(value: number, unit: string): number {
        const normalized = unit.toUpperCase();
        switch (normalized) {
            case 'B': return value;
            case 'KB': return value * 1024;
            case 'MB': return value * 1024 * 1024;
            case 'GB': return value * 1024 * 1024 * 1024;
            case 'TB': return value * 1024 * 1024 * 1024 * 1024;
            default: return value;
        }
    }

    /**
     * Format seconds to human-readable time
     */
    private static formatTime(seconds: number): string {
        if (seconds < 60) {
            return `${Math.ceil(seconds)}s`;
        } else if (seconds < 3600) {
            const mins = Math.floor(seconds / 60);
            const secs = Math.ceil(seconds % 60);
            return `${mins}m ${secs}s`;
        } else {
            const hours = Math.floor(seconds / 3600);
            const mins = Math.ceil((seconds % 3600) / 60);
            return `${hours}h ${mins}m`;
        }
    }

    /**
     * Extract total size from image file (for progress calculation)
     */
    public static async getImageSize(imagePath: string): Promise<number | undefined> {
        const fs = require('fs');
        try {
            const stats = fs.statSync(imagePath);
            return stats.size;
        } catch {
            return undefined;
        }
    }
}
