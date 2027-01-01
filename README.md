<p align="center"><img src="docs/app-icon.png" width="112" alt="ApexDrive icon"></p>

<h1 align="center">ApexDrive</h1>

<p align="center"><b>Turn your Android phone into a steering wheel and pedals for PC racing games.</b></p>

<p align="center">
<a href="https://github.com/kandalaguruprasad/apexdrive/actions/workflows/build.yml"><img src="https://github.com/kandalaguruprasad/apexdrive/actions/workflows/build.yml/badge.svg?branch=main" alt="Build"></a>
<a href="https://github.com/kandalaguruprasad/apexdrive/releases/latest"><img src="https://img.shields.io/github/v/release/kandalaguruprasad/apexdrive?label=download&color=2ea44f" alt="Latest release"></a>
<img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078d4" alt="Windows 10 and 11">
<img src="https://img.shields.io/badge/price-free-2ea44f" alt="Free">
<a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-blue" alt="MIT licence"></a>
</p>

<p align="center">
<a href="https://github.com/kandalaguruprasad/apexdrive/releases/latest"><b>Download</b></a> · <a href="#the-phone-app">The phone app</a> · <a href="#how-it-works">How it works</a> · <a href="#security">Security</a> · <a href="#install">Install</a> · <a href="#limits">Limits</a>
</p>

![The PC app showing live steering and throttle from the phone app](docs/pc-and-phone.png)

<p align="center"><sub>The PC window is the real app with example data. The phone screen is drawn from the phone app's code. The QR code does nothing.</sub></p>

## What it does

- **Steer by tilting the phone.** Brake and throttle are under your thumbs, plus six buttons.
- **Games see an Xbox 360 controller.** No special support in the game is needed.
- **Pair once** with a QR code or a six-digit code.
- **"Monitor only" mode** shows the input without creating a controller.
- **Safe stop.** If the phone goes silent for a quarter of a second, the controller goes back to neutral.

![The PC window waiting for a phone](docs/pc-window.png)

## The phone app

![The phone app with steering angle, brake, throttle and buttons](docs/phone-app.png)

Get `ApexDrive-phone.apk` from the [latest release](https://github.com/kandalaguruprasad/apexdrive/releases/latest). It needs Android 10 or newer. GitHub builds it from the folder `android` in this repository. The app uses the camera only to scan the QR code, and it only talks to your PC.

## How it works

```mermaid
flowchart TD
  P[Phone: tilt and touch] -- Wi-Fi, UDP 27990 --> B[PC app]
  B --> C{Code and values valid?}
  C -- no --> X[Ignore]
  C -- yes --> V[Virtual Xbox 360 controller]
  V --> G[Your game]
```

### Problems it handles

| Problem | What the app does |
|---|---|
| Wi-Fi drops while you accelerate | Back to neutral after 250 milliseconds |
| Messages arrive late or twice | Uses only the newest one |
| Another phone sends at the same time | Stays with the phone that is driving |
| Broken or impossible values | Ignores them |
| The controller driver is missing | Says so, and keeps working in "monitor only" mode |

## Security

- **The connection is not encrypted.** The six-digit code only keeps out phones that don't know it, so use a network you trust.
- Never forward UDP port 27990 to the internet.

## Install

**On the PC**

1. Get `ApexDrive-windows-x64.zip` from the [latest release](https://github.com/kandalaguruprasad/apexdrive/releases/latest).
2. Unzip it into a folder you want to keep.
3. Run `ApexDrive.exe`. There is no installer. To remove the app, switch off "Start with Windows", quit it and delete the folder.

The app is not code-signed, so Windows may show a "Windows protected your PC" warning. To check that your download is complete, compare it with `SHA256SUMS.txt` from the same page (it also covers the phone app):

```powershell
Get-FileHash ApexDrive-windows-x64.zip
```

**On the phone**

1. Open the [latest release](https://github.com/kandalaguruprasad/apexdrive/releases/latest) on your phone and download `ApexDrive-phone.apk`.
2. Open the file. Android asks if your browser may install apps: allow it, and switch it off again afterwards.

The phone app is not in the Play Store, so Android may show a warning. Every version is signed with a new test key. If you already have an ApexDrive phone app, remove it first, or Android will refuse the new one. After that, pair the phone again.

**Controller driver**

To create the virtual controller, the PC needs the [ViGEmBus](https://github.com/nefarius/ViGEmBus) driver. Its author has retired it, so it gets no more updates. Install it only if you accept that. Without it, the app still shows the live input.

## Run from source

You need Windows 10 or 11 and [Node.js](https://nodejs.org) 22.12 or newer.

```powershell
git clone https://github.com/kandalaguruprasad/apexdrive.git
cd apexdrive
npm run setup
npm start
```

`npm run build` makes the finished app in the `dist` folder. To build the phone app yourself, open the folder `android` in [Android Studio](https://developer.android.com/studio).

## Use it

1. Put the phone and the PC on the same private Wi-Fi.
2. When Windows asks about the firewall, allow **private networks only**.
3. In the phone app, scan the QR code, or type the IP address and the six-digit code.
4. Hold the phone sideways like a wheel, press **CENTER**, and choose the controls in your game.

## Tests

```powershell
npm test
npm run test:app
```

`npm test` runs 9 checks with real network messages. Two of them need the ViGEmBus driver; one reads the virtual controller back through Windows, the way a game does. `npm run test:app` opens the real app with a temporary folder and runs 6 checks. GitHub runs everything except the two driver checks on every change, and also starts the finished app.

`test/phone.test.js` tries the phone app. On every change, GitHub installs it on an Android emulator, pairs it with the PC code, holds the throttle and checks that it arrives and goes back to zero.

## Limits

- The PC app is for Windows only, the phone app for Android only.
- The phone app is tested on an Android emulator. Tilting, scanning the QR code and playing a real game are not covered by the tests.
- No vibration or force feedback from the game.

## Where things are

| File | What it does |
|---|---|
| `main.js` | Window, tray menu, settings |
| `bridge.js` | Receives and checks the phone's messages |
| `vigem.js` | The virtual controller |
| `ui` | The window |
| `android` | The phone app |
| `test` | Tests |

## Other people's code

- `vendor/ViGEmClient.dll`: [ViGEmClient](https://github.com/nefarius/ViGEmClient) by Benjamin Höglinger-Stelzer, taken from [vgamepad](https://github.com/yannbouteiller/vgamepad) 0.1.0 by Yann Bouteiller. Both MIT; the licences are in `vendor`.
- PC app: [Electron](https://www.electronjs.org), [Koffi](https://koffi.dev) and [node-qrcode](https://github.com/soldair/node-qrcode), all MIT.
- Phone app: [ZXing](https://github.com/zxing/zxing) reads the QR codes (Apache 2.0).

ApexDrive is not related to Microsoft or Xbox.

## Built with AI

I'm a [Frontend Product Engineer](https://mrkgp.com). I built this project with **Claude**, Anthropic's AI, to get from idea to finished app faster. It shows how I use AI to build and ship a complete application.

- **My part:** the idea, what it should do, how it should look, trying it out, and deciding what had to change.
- **Claude's part:** writing the code for this version, the tests, this page and the pictures under my direction.
- An earlier version, with a PC app in Python and the Android app, already existed. The PC app was rebuilt from it and speaks the same language to the phone.

Every change is tested and built automatically on GitHub before a new version is published.

## Licence

[MIT](LICENSE). Free to use, change and share.
