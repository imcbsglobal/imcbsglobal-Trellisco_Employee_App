# TRELLISCO-PRO

## Documentation

- [**Architecture**](ARCHITECTURE.md) — how the app is structured, state & data flow
- [**API Contract**](API-CONTRACT.md) — every backend endpoint, payload, and response field the app uses
- [**Developer Guide**](DEVELOPMENT.md) — setup, run, build, release, "where to change X"
- [**Changelog**](CHANGELOG.md) — version history & known quirks
- [**Contributors**](CONTRIBUTORS.md) — team credits

## Project Overview

**TrellisCo (TaskHRMSPro)** is a production-ready Employee HRMS (Human Resource Management System) mobile application built with **React Native** and **Expo**. It enables employees to manage their daily attendance, breaks, and work-related requests entirely from their mobile device.

### Key Features

- **License-based activation** - multi-tenant app registration using device ID + license key, with support for switching between multiple active licenses and a built-in demo license.
- **Secure authentication** - JWT access/refresh tokens stored via Expo SecureStore, with automatic silent token refresh on expired sessions.
- **Location-based attendance** - geo-fenced check-in / check-out using the device GPS.
- **Break management** - start and end breaks, with live break status and total break-time calculation.
- **Attendance dashboard** - monthly present / half-day / leave / absent statistics with animated circular progress and an interactive monthly attendance calendar.
- **Employee requests** - leave, late arrival, early departure, work-from-home, and salary-advance requests with approval status tracking.
- **Company feed & announcements** - sliding hero banners, announcement feed, and upcoming holidays.
- **Push notifications** - FCM push-token registration and local notifications on punch/break actions.
- **Offline resilience** - cached daily punch state, offline request queue, and network status banner.
- **Update checker** - fetches the latest version from a release server and prompts users to update.
- **Extras** - onboarding tour, Independence Day celebration modal, profile screen with FAQ & password change, and an in-app "Loop" social feed.

### Tech Stack

- React Native 0.81.5 + React 19.1.0
- Expo SDK 54
- TypeScript (strict mode)
- React Navigation (native-stack)
- expo-secure-store, expo-location, expo-notifications, expo-av, react-native-svg, expo-linear-gradient
- AsyncStorage (caching + offline queue)
- EAS Build for Android / iOS packaging

---

## Setup & Configuration Guide

### Prerequisites

- Node.js (>= 18) and npm
- Expo CLI: `npm install -g expo-cli`
- EAS CLI for building: `npm install -g eas-cli`
- Android Studio (with SDK/emulator) for Android development
- Xcode for iOS development (macOS only)
- A device or emulator to run the app

### 1. Install Dependencies

```bash
npm install
```

### 2. Run the App

```bash
npm start        # start the Expo dev server (Metro)
npm run android  # build & launch on Android
npm run ios      # build & launch on iOS
npm run web      # launch web version
```

### 3. Project Configuration

- **`app.json`** - App name, slug, icons, splash, bundle identifier (`com.trellisco.app`), Android versionCode, and Expo plugins (secure-store, notifications, Firebase init, build-properties).
- **`google-services.json`** - Place the Firebase/Google project config file here (required for Android FCM push notifications).
- **`@trellisco__TaskHRMSPro.jks`** - Android release signing keystore used for production builds.
- **`eas.json`** - Build profiles:
  - `preview` -> Android APK (`:app:assembleRelease`)
  - `production` -> Android App Bundle (AAB)
- **`plugins/withFirebaseInit.js`** - custom Expo config plugin that injects Firebase initialization into the native Android project.

### 4. Backend API Endpoints

The app talks to several servers:

- `https://trellisco.in/api` - main HRMS API (login, attendance, breaks, requests, announcements, holidays, settings, FCM token)
- `https://activate.imcbs.com/mobileapp/api/project/trellisco/` - license activation/registration server
- `https://ship.imcbs.com/api/v1/trellisco/` - version/update check server

### 5. Building a Release

```bash
# Android APK (for distribution/testing)
eas build --platform android --profile preview

# Android App Bundle (for Play Store)
eas build --platform android --profile production
```

### 6. Demo Login

- Client ID: `TRELLISCO-DEMO`
- Username: `demo@trellisco.app`
- Password: `demo@2026`

---

## Developer

This project was developed and maintained by **Muhammed Anazil T A** from the starting of the project till, 13-8-25.

