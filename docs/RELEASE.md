For Windows 10 and 11, 64-bit.

1. Download `ApexDrive-windows-x64.zip` below and unzip it.
2. Run `ApexDrive.exe`.

The app is not code-signed, so Windows may show a "Windows protected your PC" warning. `SHA256SUMS.txt` holds the fingerprint of the download.

## What changed
- Switching from "Monitor only" back to "Controller" works again (before: it failed until you restarted the app)
- The "port is already in use" message stays visible
- "Start with Windows" now shows the right tick
- A second copy of the app now stops at once
- Electron updated from 33 to 45, which removes known security problems
- 7 new tests, 6 of them open the real app

The pairing code stays the same. The download has the PC app only.
