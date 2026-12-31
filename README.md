<p align="center"><img src="docs/icon.png" width="96" alt="ApexDrive icon"></p>

<p align="center"><a href="https://github.com/kandalaguruprasad/apexdrive/actions"><img src="https://github.com/kandalaguruprasad/apexdrive/actions/workflows/build.yml/badge.svg" alt="build"></a></p>

<h1 align="center">ApexDrive</h1>

<p align="center">Turn your Android phone into a steering wheel and pedals: your PC sees a virtual Xbox 360 controller.</p>

![ApexDrive showing live steering and throttle](docs/driving.png)

![ApexDrive waiting for a phone](docs/waiting.png)

<sub>Pictures are made from the real app screens with made-up example data.</sub>

## What it does
- Steering, throttle, brake and six buttons from the phone
- A virtual Xbox 360 controller, or "monitor only" to just watch the input
- QR or six-digit pairing, tray app, optional start with Windows

## The phone app

![ApexDrive phone app showing steering, brake and throttle](docs/phone.png)

The phone app showing live steering and throttle. These screenshots were taken while it was not connected to a PC.

## How it works
```mermaid
flowchart LR
  P[Phone: tilt and touch] -- UDP 27990 --> B[PC app]
  B --> C{Code and values valid?}
  C -- yes --> V[ViGEmBus virtual Xbox controller] --> G[Game]
  C -- no --> X[Ignore]
  B -- no packet for 250 ms --> N[Set controller to neutral]
```

## Install
You need the **ViGEmBus** driver for controller output. Its author has [retired it](https://github.com/nefarius/ViGEmBus); install it only if you accept that. Without it the app runs in monitor-only mode.

### Ready-to-use download
1. Download the zip from the [latest release](https://github.com/kandalaguruprasad/apexdrive/releases/latest).
2. Unzip it and run `ApexDrive.exe`.

The app is not code-signed, so Windows may show a "Windows protected your PC" warning.

### From the source code
You need Windows 10 or 11 and [Node.js](https://nodejs.org) (LTS or newer).

```
npm ci
npm start
npm test     # 8 tests; the last one needs ViGEmBus installed
npm run build
```
`npm run build` makes a ready-to-run folder in `dist`. If npm asks you to approve install scripts, approve `electron` and `koffi`.

### Phone app
The folder `android` holds the source of the **v0.2** phone app. It works with the same protocol. Building it needs Android Studio; I have not tested that build from this repository.

## How to use
1. Put the phone and PC on the same private Wi-Fi.
2. Scan the QR code, or type the IP address and six-digit code.
3. Allow firewall access on **Private networks only**.
4. Hold the phone in landscape like a wheel and set up the controls in your game.

## Security
- The six-digit code only filters senders. **The traffic is not encrypted**, so use a network you trust.
- Never forward UDP 27990 to the internet.

## Limits
- Windows only. Not tested with a real phone or a real game in this version.
- No force feedback or vibration from the game.
- Built on Electron 33, which has known security advisories. These apps load only their own local screens, but the version should be updated.

## Other people's code
- `vendor/ViGEmClient.dll`: [ViGEmClient](https://github.com/nefarius/ViGEmClient) by Benjamin Höglinger-Stelzer, MIT. Taken from the [vgamepad](https://github.com/yannbouteiller/vgamepad) 0.1.0 package by Yann Bouteiller, MIT. Both licences are in `vendor`.
- The phone app uses [ZXing](https://github.com/zxing/zxing) (Apache 2.0) to read QR codes. It is downloaded at build time.

## Built with AI
**What I did:** I had the idea, chose what it should do and how it should look, tried it, and asked for changes.

**What Claude (Anthropic's AI) did:** wrote the code for this version, the tests, this README and the pictures.
An earlier version, with a Python PC bridge and the Android app, already existed. The PC app was rebuilt from it and keeps the same protocol.

I am not a programmer. Please read the code and the limits before you rely on it.

## Licence
[MIT](LICENSE).
