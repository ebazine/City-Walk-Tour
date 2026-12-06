# Field Atlas convoy setup

## Put the app on your phones

1. In the [Firebase console](https://console.firebase.google.com/) create a project and register a **Web app**. Save the public web configuration. No service-account key is used by this app.
2. Under Authentication → Sign-in method, enable **Anonymous**. Create a **Realtime Database** in locked mode and copy its HTTPS database URL. If it is missing from the web configuration, add the property `databaseURL`.
3. Extract this package. Install the Firebase CLI with `npm install -g firebase-tools`. From the extracted folder run `firebase login` and then `firebase deploy --only database,hosting --project YOUR_PROJECT_ID`. Use a new, dedicated project. This installs the supplied database rules and publishes the HTML and its offline service worker.
4. Open the printed Hosting URL on each phone. Firebase Hosting supplies the public project configuration at /__/firebase/init.json. If your project needs a manual configuration, enter the same JSON under **Convoy → Group setup** on each phone. In Firebase Authentication settings, authorize the hosting domain if needed. For a separate host, use HTTPS and serve both files from public/ together.
5. For Google road maps, enable Maps JavaScript API, Routes API, and Places API (New) in a billing-enabled Google Cloud project. Allow the deployed hostname in your website-restricted Maps browser key and use **Connect Maps**. The Firebase web key and the Google Maps connection serve different purposes.

## Start the trip

On each phone select **My car**, enter the car name, brand/model, driver, optional passengers and marker color. The host chooses **Create convoy**, sets the common destination, and shares the invitation with the intended cars. Each person opens the app, registers their car and chooses **Join convoy**. One device represents one car.

The host can share a destination name and coordinates. **Use itinerary destination** takes the pin from the calculated route or an entered coordinate. A car with a separate visit enters its own destination and pin under **My car**. A destination without coordinates appears in the roster. The flag appears when coordinates are provided. For Google road guidance to a shared destination, use the directions link in the roster.

Choose **Share my GPS** in each car that wants to be visible. With the app open and sharing enabled, each connected device requests a fresh GPS fix on the interval set by the convoy host. The app labels the age of each received fix. After one reporting interval plus 15 seconds, or a disconnect, it shows the position as last known. **Stop sharing GPS** clears that car’s shared position when connected. Losing signal keeps the last received point. Reloading never resumes sharing without a new opt-in. Mobile browsers can suspend GPS and messages while locked or in the background.

Use **Driving view** for the map and incoming chat banners. Passengers can read the full chat and send short replies. This is foreground group chat. Offline drafts are kept locally and can be sent after reconnecting. The displayed conversation contains the most recent 60 messages.

## Offline use

Visit the hosted app at its root or index.html while online before the trip. Wait for “App available offline on this device” in **Offline trip map**. A downloaded copy of Field_Atlas.html also opens without internet. Keep using the same browser and origin for access to saved data. Some browsers restrict storage and GPS for downloaded files.

The offline position map plots device GPS, coordinate destinations, saved place pins with available coordinates, and the most recently received convoy snapshot. For roads or trails import an appropriately licensed GeoJSON LineString or MultiLineString extract before departure. Fit all, zoom, or follow your car. The map has no Google road tiles or offline turn-by-turn engine. Google-resolved pins with session-only coordinates may need to be restored online after reloading. The app stores entered itinerary text and car details, not Google route geometry. The service worker caches the app shell only. Storage is browser-managed; clearing site data removes the offline copy, records and anonymous identity.

## Access and trip lifecycle

Invitations contain a random 192-bit room secret. Share privately. Anonymous Firebase accounts can join a known, active room, write their own car and GPS, and send chat with their own UID. Members can read the roster, shared positions, trip destination and recent chat. A host can change the group destination or end the convoy. Other users cannot browse the database or read all rooms. Knowing the invite is sufficient to join. These rules do not verify passenger identities. Use nicknames when appropriate.

Rooms have a seven-day access window. **End convoy** removes the entire trip from Firebase. A time limit on access does not automatically erase expired database records. The Firebase project owner can delete expired rooms under Realtime Database → Data → convoys. **Leave convoy** removes the car and position. Old chat messages remain until the room is deleted. A last-known snapshot on an offline phone can persist until it reconnects or is cleared. A snapshot older than 24 hours is discarded when the app next opens. For local cleanup use **Forget offline convoy** after losing access, or clear site data. Deploy rules before inviting drivers.

## Two-phone acceptance check

Use separate devices or browser profiles. Create a room on A and join on B. Share GPS independently; stop it on B and verify its marker disappears on A. Set a different destination pin on B. Send a short chat from B while A has Driving view open. Put B in airplane mode, check its offline map and draft a message. Reconnect, send the draft and check its arrival on A. Finish by ending the test convoy from A. If access is denied, verify the database URL, Anonymous sign-in and deployed rules.

## Local rules test

With Node 18+, Java and the Firebase CLI installed, from this folder run:

```sh
firebase emulators:exec --only auth,database --project demo-field-atlas "node check-rules.mjs"
```

The check uses emulator-only localhost URLs. It exercises two registered members, a third nonmember, unauthorized reads, car/GPS ownership, chat authorship, host controls and removal.

## Road reports

From the planner choose **Report condition**, or tap **Report** in Driving view. Use a fresh device position, request GPS, or enter the coordinates of the actual incident. Select the affected condition, optionally describe the affected lane or direction, and choose the audience. A shared report discloses the selected incident location even when continuous vehicle sharing is off.

Reports appear as triangular markers on both maps and in the Road reports list. Each other convoy car can confirm once. The author or host can clear the incident. Traffic expires after 30 minutes, crashes, hazards and police-directed closures after 60 minutes, and flooding and roadworks after 120 minutes. Expiry removes a report from view; it does not certify that a road has reopened. Drivers in the foreground receive one nearby banner per shared report within 1 km straight-line distance during the session. These are convoy observations and do not change Google routing.

Offline reports stay private to the device. Previously received shared reports can be viewed offline until they expire. The newest 100 shared records are monitored; expired database records disappear when the host ends the convoy. Deploy the updated database rules together with the app using the deployment command above. The emulator check also covers report ownership, confirmations and access.

## Convoy spacing and voice warnings

Before creating a room, open **Convoy spacing** to save defaults for new trips on this device. In a room, every member can inspect the rules and the connected host can edit them. The host can designate a different head car and assign a last car once it joins. Choose one reference car for the group. If that car leaves or stops reporting, the panel shows that distance is unavailable until its GPS returns or the host selects a replacement.

The starting settings are a 1 km early warning, a 2 km limit, GPS every 10 seconds, repeat alerts every 60 seconds, all-member visual alerts and voice off. Choose 5–300 seconds between GPS requests and 15–1,800 seconds between repeated alerts. GPS updates continue when a stationary car receives a fresh fix. An unavailable or late GPS fix is shown separately from a distance breach. No position is extrapolated. Distances are straight-line GPS separations, including for cars on a separate visit, and do not measure distance along a road.

**All convoy members** and **Head car only** control on-screen alert banners. The optional **Spoken warning in every car** switch enables device-generated speech for all members, independently of that visual audience. Each phone needs a compatible browser, media volume and audio permission. Use **Test voice on this device** before setting off. Keep the app in the foreground and GPS sharing enabled. Losing the network pauses live distance alerts. Existing rooms without spacing settings start with the defaults.

For a two-device check, designate phone B as the head, select head-only on-screen alerts and enable speech. Set a warning below the limit. Check the warning, limit and repeat on B, speech on both devices, overdue status after signal loss, and restored distance when fresh fixes return. Select the last car and repeat. Deploy the updated database rules before saving the new room settings.

## Stop suggestions, stopping status and chat

Open **Convoy stops → Suggest a place**, choose **Trip stop** or **Overnight stay**, and enter a place name. Add a town, a note or coordinates, or start from an imported saved place. Suggestions with coordinates appear on the map in the planner and driving view. Each car can select **Add to my route** and recalculate its own itinerary. The author and host can remove a suggestion. The board displays the latest 60 suggestions.

Choose **I’m stopping** on the board or in Driving view. Your car shows a timestamped stopping status in the roster and on its position marker when available. **Back on the road** clears it. Both announcements and new suggestions also appear in convoy chat. Announcing a stop works without sharing GPS. It does not change the spacing rules.

Open **Convoy chat** from the planner or **Chat** in Driving view for messages and quick replies. When chat is closed, a banner and unread count announce incoming messages during the session. Offline, you can read the last received snapshot, review stops and prepare a chat draft. New shared updates require a connection. Publish the included database rules and hosting files together.
