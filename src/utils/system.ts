import { exec } from 'child_process';
import { promisify } from 'util';

export const execAsync = promisify(exec);

export interface DiskInfo {
    id: string;      // /dev/sdb or \\.\PHYSICALDRIVE1
    name: string;    // Display Name
    model: string;   // SanDisk Ultra
    size: number;    // Bytes
    label?: string;  // Volume Label
    mountpoint?: string; // E: or /mnt/usb
    busType?: string; // USB, SATA
    isSystem: boolean; // Is this the OS drive?
}
