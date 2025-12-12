export interface FlashOptions {
    dryRun?: boolean;
    verify?: boolean;
}

export interface FlashEngine {
    flash(isoPath: string, devicePath: string, options?: FlashOptions): Promise<void>;
}
