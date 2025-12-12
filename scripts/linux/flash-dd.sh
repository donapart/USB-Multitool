#!/bin/bash
ISO=$1
DEVICE=$2

if [ -z "$ISO" ] || [ -z "$DEVICE" ]; then
    echo "Usage: $0 <iso> <device>"
    exit 1
fi

# Safety checks would go here (already done in Extension, but double check is good)

echo "Flashing $ISO to $DEVICE..."
# dd if="$ISO" of="$DEVICE" bs=4M status=progress oflag=sync
