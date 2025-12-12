/**
 * USB Multitool - macOS Device Discovery
 * Uses diskutil to discover USB devices
 */

import { execAsync, DiskInfo } from '../utils/system';

export class MacOSDiscovery {
    public async scan(): Promise<DiskInfo[]> {
        const disks: DiskInfo[] = [];
        try {
            // Get all disks with detailed info
            // diskutil list -plist external physical
            const { stdout } = await execAsync('diskutil list -plist external physical');
            
            // Parse plist (we'll use a simple parser or plutil if available)
            const plistData = await this.parsePlist(stdout);
            
            if (plistData && plistData.AllDisksAndPartitions) {
                for (const disk of plistData.AllDisksAndPartitions) {
                    // Check if it's a physical disk (not a partition)
                    if (disk.DeviceIdentifier && !disk.Content) {
                        // Get detailed info for this disk
                        const info = await this.getDiskInfo(disk.DeviceIdentifier);
                        
                        if (info && info.Protocol === 'USB') {
                            disks.push({
                                id: `/dev/${disk.DeviceIdentifier}`,
                                name: `${info.DeviceNode || disk.DeviceIdentifier} (${this.formatBytes(info.Size || 0)})`,
                                model: info.Model || info.DeviceNode || 'Unknown',
                                size: info.Size || 0,
                                mountpoint: info.MountPoint || undefined,
                                busType: 'USB',
                                isSystem: this.isSystemDisk(disk.DeviceIdentifier, info),
                                label: info.VolumeName || undefined
                            });
                        }
                    }
                }
            }
        } catch (error) {
            console.error('Error scanning macOS drives:', error);
        }
        return disks;
    }

    private async getDiskInfo(deviceId: string): Promise<any> {
        try {
            // diskutil info -plist /dev/disk2
            const { stdout } = await execAsync(`diskutil info -plist ${deviceId}`);
            return await this.parsePlist(stdout);
        } catch (error) {
            console.error(`Error getting disk info for ${deviceId}:`, error);
            return null;
        }
    }

    private async parsePlist(plistXml: string): Promise<any> {
        try {
            // Try using plutil if available (macOS native)
            // Use echo to pipe input
            const { stdout } = await execAsync(`echo '${plistXml.replace(/'/g, "'\\''")}' | plutil -convert json -o - -`);
            return JSON.parse(stdout);
        } catch (error) {
            // Fallback: Simple XML parsing for basic cases
            // This is a simplified parser - for production, use a proper plist library
            return this.simplePlistParse(plistXml);
        }
    }

    private simplePlistParse(xml: string): any {
        // Very basic parser - extracts key values
        // For production, consider using a library like 'plist' npm package
        const result: any = {};
        
        // Extract Size
        const sizeMatch = xml.match(/<key>Size<\/key>\s*<integer>(\d+)<\/integer>/);
        if (sizeMatch) {
            result.Size = parseInt(sizeMatch[1]);
        }
        
        // Extract Protocol
        const protocolMatch = xml.match(/<key>Protocol<\/key>\s*<string>([^<]+)<\/string>/);
        if (protocolMatch) {
            result.Protocol = protocolMatch[1];
        }
        
        // Extract DeviceNode
        const deviceNodeMatch = xml.match(/<key>DeviceNode<\/key>\s*<string>([^<]+)<\/string>/);
        if (deviceNodeMatch) {
            result.DeviceNode = deviceNodeMatch[1];
        }
        
        // Extract Model
        const modelMatch = xml.match(/<key>Model<\/key>\s*<string>([^<]+)<\/string>/);
        if (modelMatch) {
            result.Model = modelMatch[1];
        }
        
        // Extract MountPoint
        const mountMatch = xml.match(/<key>MountPoint<\/key>\s*<string>([^<]+)<\/string>/);
        if (mountMatch) {
            result.MountPoint = mountMatch[1];
        }
        
        // Extract VolumeName
        const volumeMatch = xml.match(/<key>VolumeName<\/key>\s*<string>([^<]+)<\/string>/);
        if (volumeMatch) {
            result.VolumeName = volumeMatch[1];
        }
        
        return result;
    }

    private isSystemDisk(deviceId: string, info: any): boolean {
        // Check if this is the system disk
        // On macOS, disk0 is usually the system disk
        if (deviceId.startsWith('disk0')) {
            return true;
        }
        
        // Check mountpoint
        if (info.MountPoint) {
            const mp = info.MountPoint.toLowerCase();
            if (mp === '/' || mp.startsWith('/system') || mp.startsWith('/private/var/vm')) {
                return true;
            }
        }
        
        // Check if it's the boot disk
        try {
            // diskutil info / | grep "Device Identifier"
            // System disk is usually mounted at /
            return false; // Conservative: only block if we're sure
        } catch {
            return false;
        }
    }

    private formatBytes(bytes: number, decimals = 2): string {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const dm = decimals < 0 ? 0 : decimals;
        const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
    }
}
